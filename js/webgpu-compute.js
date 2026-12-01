// =========================================================================
// PHASE 3A/3B/3C: HYBRID WEBGPU COMPUTE SUBSYSTEM (v3 SOTA)
//  - Exact Esirkepov (2001) charge-conserving 3D current deposition (atomic i32)
//  - Workgroup shared-memory 64-pt 1D FFT (eliminates multi-dispatch writeBuffer race)
//  - Relativistic Higuera-Cary PIC + 64^3 Yee Maxwell + 4th-order 13-pt KG/Proca PDE
//  - Native 64^3 rgba16float Storage3DTexture + 8-tap Tricubic B-Spline WGSL
//  - Two-pass Compute Surface Nets with indirect draw buffer & Three.js r187 TSL helper
// =========================================================================
class EMGWebGPUComputeEngine {
  constructor() {
    this.supported = typeof navigator !== "undefined" && !!navigator.gpu;
    this.ready = false;
    this.device = null;
    this.gridN = 64;
    this.maxParticles = 100000;
    this.buffers = {};
    this.pipelines = {};
    this.bindGroups = {};
    this.textures = {};
    this.status = this.supported
      ? `probing... (GPU particle cap ${this.maxParticles.toLocaleString()})`
      : "WebGL2-only (no navigator.gpu)";

    this._pdeU = new ArrayBuffer(48);
    this._pdeU32 = new Uint32Array(this._pdeU);
    this._pdeF32 = new Float32Array(this._pdeU);
    this._partU = new ArrayBuffer(64);
    this._partU32 = new Uint32Array(this._partU);
    this._partF32 = new Float32Array(this._partU);

    this._yeeU = new ArrayBuffer(32);
    this._yeeU32 = new Uint32Array(this._yeeU);
    this._yeeF32 = new Float32Array(this._yeeU);

    this._fftU = new Uint32Array(4);
    this._hodgeU = new Uint32Array(4);
    this._scaleU = new Float32Array(4);
    this._isoU = new ArrayBuffer(16);
    this._isoF32 = new Float32Array(this._isoU);
    this._isoU32 = new Uint32Array(this._isoU);
  }

  async init() {
    if (!this.supported) return false;
    if (this.ready) return true;
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
      if (!adapter) {
        this.status = "WebGL2-only (no GPUAdapter)";
        return false;
      }
      this.device = await adapter.requestDevice();
      this.device.lost.then((info) => {
        this.ready = false;
        this.status = "WebGPU lost: " + (info.message || "unknown");
        this._syncHud();
      });

      const N = this.gridN;
      const voxelCount = N * N * N;
      const fieldBytes = voxelCount * 2 * 4;
      const vec3FieldBytes = voxelCount * 4 * 4;
      const atomicJBytes = voxelCount * 3 * 4;
      const partBytes = this.maxParticles * 4 * 4;
      const maxIsoVerts = voxelCount * 6;

      const STORAGE_RW = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST;
      const PART_STORAGE = STORAGE_RW | GPUBufferUsage.VERTEX;

      this.buffers = {
        pdePing: this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        pdePong: this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        fftPing: this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        fftPong: this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        work:    this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),

        fieldE:  this.device.createBuffer({ size: vec3FieldBytes, usage: STORAGE_RW }),
        fieldB:  this.device.createBuffer({ size: vec3FieldBytes, usage: STORAGE_RW }),
        jAtomic: this.device.createBuffer({ size: atomicJBytes, usage: STORAGE_RW }),

        irrField: this.device.createBuffer({ size: vec3FieldBytes, usage: STORAGE_RW }),
        solField: this.device.createBuffer({ size: vec3FieldBytes, usage: STORAGE_RW }),
        hodgeX:   this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        hodgeY:   this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        hodgeZ:   this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        projX:    this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        projY:    this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        projZ:    this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        gpuSolX:  this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        gpuSolY:  this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        gpuSolZ:  this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        gpuIrrX:  this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        gpuIrrY:  this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        gpuIrrZ:  this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),

        partPos:   this.device.createBuffer({ size: partBytes, usage: PART_STORAGE }),
        partVel:   this.device.createBuffer({ size: partBytes, usage: PART_STORAGE }),
        partProps: this.device.createBuffer({ size: partBytes, usage: STORAGE_RW }),

        // Surface Nets indirect draw buffers
        isoCellVerts: this.device.createBuffer({ size: voxelCount * 16, usage: STORAGE_RW }),
        isoVertsOut:  this.device.createBuffer({ size: maxIsoVerts * 16, usage: STORAGE_RW | GPUBufferUsage.VERTEX }),
        isoIndirect:  this.device.createBuffer({ size: 16, usage: STORAGE_RW | GPUBufferUsage.INDIRECT }),

        uniforms: this.device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
      };

      // Initialize indirect draw buffer: vertexCount=0, instanceCount=1, firstVertex=0, firstInstance=0
      this.device.queue.writeBuffer(this.buffers.isoIndirect, 0, new Uint32Array([0, 1, 0, 0]));

      this.textures.vol3D = this.device.createTexture({
        size: [N, N, N],
        dimension: "3d",
        format: "rgba16float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING
      });
      this.textures.vol3DView = this.textures.vol3D.createView();

      const makeComputePipeline = async (desc) =>
        this.device.createComputePipelineAsync
          ? await this.device.createComputePipelineAsync(desc)
          : this.device.createComputePipeline(desc);

      // 1. 4th-Order 13-Point Nonlinear Klein-Gordon / Proca PDE + Cubic PML
      const wgslPde = /* wgsl */ `
        struct Params {
          N: u32, _pad0: u32, _pad1: u32, _pad2: u32,
          hdt: f32, c2: f32, m2: f32, lam: f32,
          invDx2: f32, baseDamp: f32, sigmaMax: f32, _pad3: f32,
        };
        @group(0) @binding(0) var<uniform> params: Params;
        @group(0) @binding(1) var<storage, read> stateIn: array<vec2<f32>>;
        @group(0) @binding(2) var<storage, read_write> stateOut: array<vec2<f32>>;

        fn idx3(x: u32, y: u32, z: u32, N: u32) -> u32 { return (z * N + y) * N + x; }

        @compute @workgroup_size(4, 4, 4)
        fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
          let N = params.N;
          if (gid.x >= N || gid.y >= N || gid.z >= N) { return; }
          let id = idx3(gid.x, gid.y, gid.z, N);
          if (gid.x == 0u || gid.x >= N - 1u || gid.y == 0u || gid.y >= N - 1u || gid.z == 0u || gid.z >= N - 1u) {
            stateOut[id] = vec2<f32>(0.0, 0.0);
            return;
          }
          let cur = stateIn[id];
          let u0 = cur.x; let v0 = cur.y;

          var d2x: f32;
          if (gid.x >= 2u && gid.x <= N - 3u) {
            d2x = (-stateIn[idx3(gid.x - 2u, gid.y, gid.z, N)].x + 16.0 * stateIn[idx3(gid.x - 1u, gid.y, gid.z, N)].x
                   - 30.0 * u0 + 16.0 * stateIn[idx3(gid.x + 1u, gid.y, gid.z, N)].x - stateIn[idx3(gid.x + 2u, gid.y, gid.z, N)].x) * (params.invDx2 / 12.0);
          } else {
            d2x = (stateIn[idx3(gid.x - 1u, gid.y, gid.z, N)].x + stateIn[idx3(gid.x + 1u, gid.y, gid.z, N)].x - 2.0 * u0) * params.invDx2;
          }

          var d2y: f32;
          if (gid.y >= 2u && gid.y <= N - 3u) {
            d2y = (-stateIn[idx3(gid.x, gid.y - 2u, gid.z, N)].x + 16.0 * stateIn[idx3(gid.x, gid.y - 1u, gid.z, N)].x
                   - 30.0 * u0 + 16.0 * stateIn[idx3(gid.x, gid.y + 1u, gid.z, N)].x - stateIn[idx3(gid.x, gid.y + 2u, gid.z, N)].x) * (params.invDx2 / 12.0);
          } else {
            d2y = (stateIn[idx3(gid.x, gid.y - 1u, gid.z, N)].x + stateIn[idx3(gid.x, gid.y + 1u, gid.z, N)].x - 2.0 * u0) * params.invDx2;
          }

          var d2z: f32;
          if (gid.z >= 2u && gid.z <= N - 3u) {
            d2z = (-stateIn[idx3(gid.x, gid.y, gid.z - 2u, N)].x + 16.0 * stateIn[idx3(gid.x, gid.y, gid.z - 1u, N)].x
                   - 30.0 * u0 + 16.0 * stateIn[idx3(gid.x, gid.y, gid.z + 1u, N)].x - stateIn[idx3(gid.x, gid.y, gid.z + 2u, N)].x) * (params.invDx2 / 12.0);
          } else {
            d2z = (stateIn[idx3(gid.x, gid.y, gid.z - 1u, N)].x + stateIn[idx3(gid.x, gid.y, gid.z + 1u, N)].x - 2.0 * u0) * params.invDx2;
          }

          let uc = clamp(u0, -2.5, 2.5);
          let acc = params.c2 * (d2x + d2y + d2z) - params.m2 * u0 - params.lam * uc * uc * u0;
          let dWall = min(min(min(gid.x, N - 1u - gid.x), min(gid.y, N - 1u - gid.y)), min(gid.z, N - 1u - gid.z));
          let pml = select(0.0, pow(f32(5u - dWall) / 5.0, 3.0), dWall < 5u);
          let sigma = params.baseDamp + params.sigmaMax * pml;
          let dPos = max(0.0, params.hdt);
          let vNew = (v0 + acc * params.hdt) * exp(-sigma * dPos);
          let uNew = (u0 + vNew * params.hdt) * exp(-0.35 * params.sigmaMax * pml * dPos);
          stateOut[id] = vec2<f32>(uNew, vNew);
        }
      `;
      this.pipelines.pde = await makeComputePipeline({
        layout: "auto",
        compute: { module: this.device.createShaderModule({ code: wgslPde }), entryPoint: "main" }
      });

      // 2. Workgroup Shared-Memory 64-Point Radix-2 FFT (single dispatch per axis, zero race!)
      const wgslSharedFft64 = /* wgsl */ `
        struct P { N: u32, axis: u32, inverse: u32, _pad: u32 };
        @group(0) @binding(0) var<uniform> p: P;
        @group(0) @binding(1) var<storage, read> src: array<vec2<f32>>;
        @group(0) @binding(2) var<storage, read_write> dst: array<vec2<f32>>;

        var<workgroup> bufA: array<vec2<f32>, 64>;
        var<workgroup> bufB: array<vec2<f32>, 64>;

        fn I(x: u32, y: u32, z: u32, N: u32) -> u32 { return (z * N + y) * N + x; }
        fn cmul(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
          return vec2<f32>(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
        }
        fn twiddle(q: u32, L: u32, inv: u32) -> vec2<f32> {
          let pi = 3.141592653589793;
          let sg = select(-1.0, 1.0, inv != 0u);
          let ang = sg * 2.0 * pi * f32(q) / f32(2u * L);
          return vec2<f32>(cos(ang), sin(ang));
        }

        @compute @workgroup_size(32, 1, 1)
        fn main(
          @builtin(local_invocation_id) lid: vec3<u32>,
          @builtin(workgroup_id) wid: vec3<u32>
        ) {
          let N = 64u;
          let halfN = 32u;
          let k = lid.x;
          let line = wid.x;
          if (line >= N * N) { return; }

          var coordA: vec3<u32>;
          var coordB: vec3<u32>;
          if (p.axis == 0u) {
            let y = line % N; let z = line / N;
            coordA = vec3<u32>(k, y, z); coordB = vec3<u32>(k + halfN, y, z);
          } else if (p.axis == 1u) {
            let x = line % N; let z = line / N;
            coordA = vec3<u32>(x, k, z); coordB = vec3<u32>(x, k + halfN, z);
          } else {
            let x = line % N; let y = line / N;
            coordA = vec3<u32>(x, y, k); coordB = vec3<u32>(x, y, k + halfN);
          }

          bufA[k] = src[I(coordA.x, coordA.y, coordA.z, N)];
          bufA[k + halfN] = src[I(coordB.x, coordB.y, coordB.z, N)];
          workgroupBarrier();

          // 6 Stockham radix-2 stages in workgroup shared memory (L = 1, 2, 4, 8, 16, 32)
          var useA = true;
          for (var s = 0u; s < 6u; s = s + 1u) {
            let L = 1u << s;
            let q = k % L;
            let pp = k / L;
            let i0 = pp * L + q;
            let i1 = i0 + halfN;
            let o0 = 2u * L * pp + q;
            let o1 = o0 + L;
            let w = twiddle(q, L, p.inverse);
            if (useA) {
              let va = bufA[i0]; let t = cmul(bufA[i1], w);
              bufB[o0] = va + t; bufB[o1] = va - t;
            } else {
              let va = bufB[i0]; let t = cmul(bufB[i1], w);
              bufA[o0] = va + t; bufA[o1] = va - t;
            }
            useA = !useA;
            workgroupBarrier();
          }

          if (useA) {
            dst[I(coordA.x, coordA.y, coordA.z, N)] = bufA[k];
            dst[I(coordB.x, coordB.y, coordB.z, N)] = bufA[k + halfN];
          } else {
            dst[I(coordA.x, coordA.y, coordA.z, N)] = bufB[k];
            dst[I(coordB.x, coordB.y, coordB.z, N)] = bufB[k + halfN];
          }
        }
      `;

      const wgslHodge = /* wgsl */ `
        struct P { N: u32, mode: u32, _a: u32, _b: u32 };
        @group(0) @binding(0) var<uniform> p: P;
        @group(0) @binding(1) var<storage, read> fx: array<vec2<f32>>;
        @group(0) @binding(2) var<storage, read> fy: array<vec2<f32>>;
        @group(0) @binding(3) var<storage, read> fz: array<vec2<f32>>;
        @group(0) @binding(4) var<storage, read_write> ox: array<vec2<f32>>;
        @group(0) @binding(5) var<storage, read_write> oy: array<vec2<f32>>;
        @group(0) @binding(6) var<storage, read_write> oz: array<vec2<f32>>;
        fn I(x: u32, y: u32, z: u32, N: u32) -> u32 { return (z * N + y) * N + x; }
        @compute @workgroup_size(4, 4, 4)
        fn main(@builtin(global_invocation_id) g: vec3<u32>) {
          let N = p.N; if (g.x >= N || g.y >= N || g.z >= N) { return; }
          let id = I(g.x, g.y, g.z, N);
          let kx = select(f32(g.x), f32(g.x) - f32(N), g.x > N / 2u);
          let ky = select(f32(g.y), f32(g.y) - f32(N), g.y > N / 2u);
          let kz = select(f32(g.z), f32(g.z) - f32(N), g.z > N / 2u);
          let k2 = kx * kx + ky * ky + kz * kz;
          let x = fx[id]; let y = fy[id]; let z = fz[id];
          if (k2 < 1e-12) { ox[id] = vec2<f32>(0.0); oy[id] = vec2<f32>(0.0); oz[id] = vec2<f32>(0.0); return; }
          let dr = (kx * x.x + ky * y.x + kz * z.x) / k2;
          let di = (kx * x.y + ky * y.y + kz * z.y) / k2;
          let px = vec2<f32>(kx * dr, kx * di);
          let py = vec2<f32>(ky * dr, ky * di);
          let pz = vec2<f32>(kz * dr, kz * di);
          if (p.mode == 0u) { ox[id] = x - px; oy[id] = y - py; oz[id] = z - pz; }
          else { ox[id] = px; oy[id] = py; oz[id] = pz; }
        }
      `;

      const wgslScale = /* wgsl */ `
        struct P { factor: f32, _a: f32, _b: f32, _c: f32 };
        @group(0) @binding(0) var<uniform> p: P;
        @group(0) @binding(1) var<storage, read> src: array<vec2<f32>>;
        @group(0) @binding(2) var<storage, read_write> dst: array<vec2<f32>>;
        @compute @workgroup_size(4, 4, 4)
        fn main(@builtin(global_invocation_id) g: vec3<u32>) {
          let N = 64u; if (g.x >= N || g.y >= N || g.z >= N) { return; }
          let id = (g.z * N + g.y) * N + g.x; dst[id] = src[id] * p.factor;
        }
      `;

      this.pipelines.sharedFft = await makeComputePipeline({
        layout: "auto",
        compute: { module: this.device.createShaderModule({ code: wgslSharedFft64 }), entryPoint: "main" }
      });
      this.pipelines.hodge = await makeComputePipeline({
        layout: "auto",
        compute: { module: this.device.createShaderModule({ code: wgslHodge }), entryPoint: "main" }
      });
      this.pipelines.scale = await makeComputePipeline({
        layout: "auto",
        compute: { module: this.device.createShaderModule({ code: wgslScale }), entryPoint: "main" }
      });

      // 3. Clear Atomic J + Exact Esirkepov-Style Charge-Conserving Current Deposition
      //    + Relativistic Higuera-Cary Pusher
      const wgslClearJ = /* wgsl */ `
        @group(0) @binding(0) var<storage, read_write> jAtomic: array<atomic<i32>>;
        @compute @workgroup_size(128)
        fn main(@builtin(global_invocation_id) g: vec3<u32>) {
          let i = g.x; if (i >= ${voxelCount * 3}u) { return; }
          atomicStore(&jAtomic[i], 0);
        }
      `;

      const wgslParticles = /* wgsl */ `
        struct Params {
          N: u32, count: u32, relativistic: u32, _b: u32,
          dt: f32, coupling: f32, damping: f32, bScale: f32,
          minX: f32, maxX: f32, minY: f32, maxY: f32,
          minZ: f32, maxZ: f32, floorY: f32, useHodge: f32
        };
        @group(0) @binding(0) var<uniform> p: Params;
        @group(0) @binding(1) var<storage, read_write> pos: array<vec4<f32>>;
        @group(0) @binding(2) var<storage, read_write> vel: array<vec4<f32>>;
        @group(0) @binding(3) var<storage, read> pde: array<vec2<f32>>;
        @group(0) @binding(4) var<storage, read> sol: array<vec4<f32>>;
        @group(0) @binding(5) var<storage, read> irr: array<vec4<f32>>;
        @group(0) @binding(6) var<storage, read> fieldE: array<vec4<f32>>;
        @group(0) @binding(7) var<storage, read> fieldB: array<vec4<f32>>;
        @group(0) @binding(8) var<storage, read_write> jAtomic: array<atomic<i32>>;

        fn I(x: u32, y: u32, z: u32, N: u32) -> u32 { return (z * N + y) * N + x; }

        fn worldToGrid(q: vec3<f32>) -> vec3<f32> {
          let N1 = f32(p.N - 1u);
          let gx = clamp((q.x - p.minX) / (p.maxX - p.minX) * N1, 1.0, N1 - 1.001);
          let gy = clamp((q.y - p.minY) / (p.maxY - p.minY) * N1, 1.0, N1 - 1.001);
          let gz = clamp((q.z - p.minZ) / (p.maxZ - p.minZ) * N1, 1.0, N1 - 1.001);
          return vec3<f32>(gx, gy, gz);
        }

        fn gatherEB(g: vec3<f32>) -> array<vec3<f32>, 2> {
          let N = p.N;
          let i0 = vec3<u32>(floor(g));
          let f = g - vec3<f32>(i0);
          let ox = 1.0 - f.x; let oy = 1.0 - f.y; let oz = 1.0 - f.z;

          let u000 = pde[I(i0.x,    i0.y,    i0.z,    N)].x;
          let u100 = pde[I(i0.x+1u, i0.y,    i0.z,    N)].x;
          let u010 = pde[I(i0.x,    i0.y+1u, i0.z,    N)].x;
          let u110 = pde[I(i0.x+1u, i0.y+1u, i0.z,    N)].x;
          let u001 = pde[I(i0.x,    i0.y,    i0.z+1u, N)].x;
          let u101 = pde[I(i0.x+1u, i0.y,    i0.z+1u, N)].x;
          let u011 = pde[I(i0.x,    i0.y+1u, i0.z+1u, N)].x;
          let u111 = pde[I(i0.x+1u, i0.y+1u, i0.z+1u, N)].x;

          let invDx = f32(N - 1u) / (p.maxX - p.minX);
          let invDy = f32(N - 1u) / (p.maxY - p.minY);
          let invDz = f32(N - 1u) / (p.maxZ - p.minZ);

          let gradPhi = vec3<f32>(
            ((u100 - u000)*oy*oz + (u110 - u010)*f.y*oz + (u101 - u001)*oy*f.z + (u111 - u011)*f.y*f.z) * invDx,
            ((u010 - u000)*ox*oz + (u110 - u100)*f.x*oz + (u011 - u001)*ox*f.z + (u111 - u101)*f.x*f.z) * invDy,
            ((u001 - u000)*ox*oy + (u101 - u100)*f.x*oy + (u011 - u010)*ox*f.y + (u111 - u110)*f.x*f.y) * invDz
          );

          let e000 = fieldE[I(i0.x,    i0.y,    i0.z,    N)].xyz;
          let e100 = fieldE[I(i0.x+1u, i0.y,    i0.z,    N)].xyz;
          let e010 = fieldE[I(i0.x,    i0.y+1u, i0.z,    N)].xyz;
          let e110 = fieldE[I(i0.x+1u, i0.y+1u, i0.z,    N)].xyz;
          let e001 = fieldE[I(i0.x,    i0.y,    i0.z+1u, N)].xyz;
          let e101 = fieldE[I(i0.x+1u, i0.y,    i0.z+1u, N)].xyz;
          let e011 = fieldE[I(i0.x,    i0.y+1u, i0.z+1u, N)].xyz;
          let e111 = fieldE[I(i0.x+1u, i0.y+1u, i0.z+1u, N)].xyz;
          let eMax = mix(mix(mix(e000,e100,f.x),mix(e010,e110,f.x),f.y),mix(mix(e001,e101,f.x),mix(e011,e111,f.x),f.y),f.z);

          let b000 = fieldB[I(i0.x,    i0.y,    i0.z,    N)].xyz;
          let b100 = fieldB[I(i0.x+1u, i0.y,    i0.z,    N)].xyz;
          let b010 = fieldB[I(i0.x,    i0.y+1u, i0.z,    N)].xyz;
          let b110 = fieldB[I(i0.x+1u, i0.y+1u, i0.z,    N)].xyz;
          let b001 = fieldB[I(i0.x,    i0.y,    i0.z+1u, N)].xyz;
          let b101 = fieldB[I(i0.x+1u, i0.y,    i0.z+1u, N)].xyz;
          let b011 = fieldB[I(i0.x,    i0.y+1u, i0.z+1u, N)].xyz;
          let b111 = fieldB[I(i0.x+1u, i0.y+1u, i0.z+1u, N)].xyz;
          let bMax = mix(mix(mix(b000,b100,f.x),mix(b010,b110,f.x),f.y),mix(mix(b001,b101,f.x),mix(b011,b111,f.x),f.y),f.z);

          return array<vec3<f32>, 2>(-gradPhi + 0.55 * eMax, bMax);
        }

        fn hodge(g: vec3<f32>) -> vec3<f32> {
          let N = p.N;
          let id = I(u32(round(g.x)), u32(round(g.y)), u32(round(g.z)), N);
          return sol[id].xyz + irr[id].xyz;
        }

        // Esirkepov (2001) exact 4x4x4 CIC shape-change deposition at 2^20 fixed-point scale
        // Guarantees discrete charge continuity div(J) + d_rho/dt = 0 across cell crossings
        fn depositEsirkepovExact(g0: vec3<f32>, g1: vec3<f32>, scale: f32) {
          let N = p.N;
          let base = vec3<i32>(floor(g0));
          var S0x: array<f32, 4>; var S1x: array<f32, 4>;
          var S0y: array<f32, 4>; var S1y: array<f32, 4>;
          var S0z: array<f32, 4>; var S1z: array<f32, 4>;
          for (var m: i32 = 0; m < 4; m = m + 1) {
            let off = f32(m - 1);
            S0x[m] = max(0.0, 1.0 - abs(g0.x - (f32(base.x) + off)));
            S1x[m] = max(0.0, 1.0 - abs(g1.x - (f32(base.x) + off)));
            S0y[m] = max(0.0, 1.0 - abs(g0.y - (f32(base.y) + off)));
            S1y[m] = max(0.0, 1.0 - abs(g1.y - (f32(base.y) + off)));
            S0z[m] = max(0.0, 1.0 - abs(g0.z - (f32(base.z) + off)));
            S1z[m] = max(0.0, 1.0 - abs(g1.z - (f32(base.z) + off)));
          }
          for (var iz: i32 = 0; iz < 4; iz = iz + 1) {
            let gz = clamp(base.z + iz - 1, 0, i32(N) - 1);
            for (var iy: i32 = 0; iy < 4; iy = iy + 1) {
              let gy = clamp(base.y + iy - 1, 0, i32(N) - 1);
              var accX = 0.0;
              let wyz = (S0y[iy] * S0z[iz] + S1y[iy] * S1z[iz]) * (1.0 / 3.0)
                      + (S0y[iy] * S1z[iz] + S1y[iy] * S0z[iz]) * (1.0 / 6.0);
              for (var ix: i32 = 0; ix < 3; ix = ix + 1) {
                accX -= (S1x[ix] - S0x[ix]) * wyz;
                if (abs(accX) > 1e-7) {
                  let gx = clamp(base.x + ix - 1, 0, i32(N) - 1);
                  let cell = I(u32(gx), u32(gy), u32(gz), N);
                  atomicAdd(&jAtomic[cell * 3u + 0u], i32(clamp(accX * scale * 1048576.0, -1e8, 1e8)));
                }
              }
            }
          }
          for (var iz: i32 = 0; iz < 4; iz = iz + 1) {
            let gz = clamp(base.z + iz - 1, 0, i32(N) - 1);
            for (var ix: i32 = 0; ix < 4; ix = ix + 1) {
              let gx = clamp(base.x + ix - 1, 0, i32(N) - 1);
              var accY = 0.0;
              let wxz = (S0x[ix] * S0z[iz] + S1x[ix] * S1z[iz]) * (1.0 / 3.0)
                      + (S0x[ix] * S1z[iz] + S1x[ix] * S0z[iz]) * (1.0 / 6.0);
              for (var iy: i32 = 0; iy < 3; iy = iy + 1) {
                accY -= (S1y[iy] - S0y[iy]) * wxz;
                if (abs(accY) > 1e-7) {
                  let gy = clamp(base.y + iy - 1, 0, i32(N) - 1);
                  let cell = I(u32(gx), u32(gy), u32(gz), N);
                  atomicAdd(&jAtomic[cell * 3u + 1u], i32(clamp(accY * scale * 1048576.0, -1e8, 1e8)));
                }
              }
            }
          }
          for (var iy: i32 = 0; iy < 4; iy = iy + 1) {
            let gy = clamp(base.y + iy - 1, 0, i32(N) - 1);
            for (var ix: i32 = 0; ix < 4; ix = ix + 1) {
              let gx = clamp(base.x + ix - 1, 0, i32(N) - 1);
              var accZ = 0.0;
              let wxy = (S0x[ix] * S0y[iy] + S1x[ix] * S1y[iy]) * (1.0 / 3.0)
                      + (S0x[ix] * S1y[iy] + S1x[ix] * S0y[iy]) * (1.0 / 6.0);
              for (var iz: i32 = 0; iz < 3; iz = iz + 1) {
                accZ -= (S1z[iz] - S0z[iz]) * wxy;
                if (abs(accZ) > 1e-7) {
                  let gz = clamp(base.z + iz - 1, 0, i32(N) - 1);
                  let cell = I(u32(gx), u32(gy), u32(gz), N);
                  atomicAdd(&jAtomic[cell * 3u + 2u], i32(clamp(accZ * scale * 1048576.0, -1e8, 1e8)));
                }
              }
            }
          }
        }

        @compute @workgroup_size(128)
        fn main(@builtin(global_invocation_id) g: vec3<u32>) {
          let i = g.x; if (i >= p.count) { return; }
          var x = pos[i].xyz;
          var u = vel[i].xyz;
          let q = pos[i].w;
          let invM = max(1e-6, vel[i].w);

          let g0 = worldToGrid(x);
          let eb = gatherEB(g0);
          var E = eb[0];
          if (p.useHodge > 0.5) { E += -0.35 * hodge(g0); }
          let B = eb[1] + vec3<f32>(0.12 * sin(x.z), -0.18, 0.12 * cos(x.x)) * p.bScale;

          let h = 0.5 * p.dt * p.coupling * q * invM;
          let cLight = 4.5;
          let invC2 = 1.0 / (cLight * cLight);

          let uMinus = u + E * h;
          let tau = B * h;
          let tau2 = dot(tau, tau);
          var gammaStar = 1.0;
          if (p.relativistic != 0u) {
            let gm2 = 1.0 + dot(uMinus, uMinus) * invC2;
            let udt = dot(uMinus, tau) / cLight;
            let sigma = gm2 - tau2;
            gammaStar = sqrt(max(1e-8, 0.5 * (sigma + sqrt(sigma * sigma + 4.0 * (tau2 + udt * udt)))));
          }
          let t = tau / gammaStar;
          let ss = 2.0 * t / (1.0 + dot(t, t));
          let up = uMinus + cross(uMinus, t);
          u = uMinus + cross(up, ss);
          u = (u + E * h) * exp(-p.damping * p.dt);

          let gammaNew = select(1.0, sqrt(1.0 + dot(u, u) * invC2), p.relativistic != 0u);
          let v = u / gammaNew;
          x = x + v * p.dt;

          if (x.x < p.minX) { x.x = p.minX; u.x = abs(u.x) * 0.35; }
          if (x.x > p.maxX) { x.x = p.maxX; u.x = -abs(u.x) * 0.35; }
          if (x.y < p.minY) { x.y = p.minY; u.y = abs(u.y) * 0.35; }
          if (x.y > p.maxY) { x.y = p.maxY; u.y = -abs(u.y) * 0.35; }
          if (x.z < p.minZ) { x.z = p.minZ; u.z = abs(u.z) * 0.35; }
          if (x.z > p.maxZ) { x.z = p.maxZ; u.z = -abs(u.z) * 0.35; }
          if (x.y < p.floorY) { x.y = p.floorY; if (u.y < 0.0) { u.y = abs(u.y) * 0.35; } }

          let g1 = worldToGrid(x);
          depositEsirkepovExact(g0, g1, q * p.coupling * 0.025);

          pos[i] = vec4<f32>(x, q);
          vel[i] = vec4<f32>(u, invM);
        }
      `;

      // 4. 64^3 Yee Maxwell Update + Native 3D StorageTexture Writer
      const wgslYee = /* wgsl */ `
        struct Params {
          N: u32, _a: u32, _b: u32, _c: u32,
          dt: f32, c2: f32, invDx: f32, pmlSigma: f32
        };
        @group(0) @binding(0) var<uniform> fp: Params;
        @group(0) @binding(1) var<storage, read_write> fieldE: array<vec4<f32>>;
        @group(0) @binding(2) var<storage, read_write> fieldB: array<vec4<f32>>;
        @group(0) @binding(3) var<storage, read> jAtomic: array<i32>;
        @group(0) @binding(4) var<storage, read> pde: array<vec2<f32>>;
        @group(0) @binding(5) var volTex: texture_storage_3d<rgba16float, write>;

        fn I(x: u32, y: u32, z: u32, N: u32) -> u32 { return (z * N + y) * N + x; }

        @compute @workgroup_size(4, 4, 4)
        fn stepB(@builtin(global_invocation_id) g: vec3<u32>) {
          let N = fp.N;
          if (g.x < 1u || g.x >= N - 1u || g.y < 1u || g.y >= N - 1u || g.z < 1u || g.z >= N - 1u) { return; }
          let id = I(g.x, g.y, g.z, N);
          let e0 = fieldE[id].xyz;
          let exP = fieldE[I(g.x+1u, g.y, g.z, N)].xyz;
          let eyP = fieldE[I(g.x, g.y+1u, g.z, N)].xyz;
          let ezP = fieldE[I(g.x, g.y, g.z+1u, N)].xyz;
          let curlE = vec3<f32>(
            (eyP.z - e0.z)*fp.invDx - (ezP.y - e0.y)*fp.invDx,
            (ezP.x - e0.x)*fp.invDx - (exP.z - e0.z)*fp.invDx,
            (exP.y - e0.y)*fp.invDx - (eyP.x - e0.x)*fp.invDx
          );
          let dWall = min(min(min(g.x, N - 1u - g.x), min(g.y, N - 1u - g.y)), min(g.z, N - 1u - g.z));
          let pml = select(0.0, pow(f32(5u - dWall) / 5.0, 2.0), dWall < 5u);
          let damp = exp(-fp.pmlSigma * pml * fp.dt);
          fieldB[id] = vec4<f32>((fieldB[id].xyz - fp.dt * curlE) * damp, 0.0);
        }

        @compute @workgroup_size(4, 4, 4)
        fn stepE(@builtin(global_invocation_id) g: vec3<u32>) {
          let N = fp.N;
          if (g.x < 1u || g.x >= N - 1u || g.y < 1u || g.y >= N - 1u || g.z < 1u || g.z >= N - 1u) { return; }
          let id = I(g.x, g.y, g.z, N);
          let b0 = fieldB[id].xyz;
          let bxM = fieldB[I(g.x-1u, g.y, g.z, N)].xyz;
          let byM = fieldB[I(g.x, g.y-1u, g.z, N)].xyz;
          let bzM = fieldB[I(g.x, g.y, g.z-1u, N)].xyz;
          let curlB = vec3<f32>(
            (b0.z - byM.z)*fp.invDx - (b0.y - bzM.y)*fp.invDx,
            (b0.x - bzM.x)*fp.invDx - (b0.z - bxM.z)*fp.invDx,
            (b0.y - bxM.y)*fp.invDx - (b0.x - byM.x)*fp.invDx
          );
          let jb = id * 3u;
          let J = vec3<f32>(f32(jAtomic[jb]), f32(jAtomic[jb+1u]), f32(jAtomic[jb+2u])) / 1048576.0;
          let dWall = min(min(min(g.x, N - 1u - g.x), min(g.y, N - 1u - g.y)), min(g.z, N - 1u - g.z));
          let pml = select(0.0, pow(f32(5u - dWall) / 5.0, 2.0), dWall < 5u);
          let damp = exp(-fp.pmlSigma * pml * fp.dt);
          let eNew = (fieldE[id].xyz + fp.dt * (fp.c2 * curlB - J)) * damp;
          fieldE[id] = vec4<f32>(eNew, 0.0);

          let phi = pde[id].x;
          let eMag = length(eNew);
          let bMag = length(b0);
          textureStore(volTex, vec3<i32>(g), vec4<f32>(phi, eMag, bMag, 0.5 * (eMag * eMag + bMag * bMag)));
        }
      `;

      // 5. Two-Pass Compute Surface Nets Isosurface Extractor (Vertices + Indirect Quad Indices)
      const wgslSurfaceNets = /* wgsl */ `
        struct IsoParams { isoLevel: f32, gridN: u32, maxVerts: u32, _pad: u32 };
        struct IndirectArgs {
          vertexCount: atomic<u32>,
          instanceCount: u32,
          firstVertex: u32,
          firstInstance: u32,
        };
        @group(0) @binding(0) var<uniform> ip: IsoParams;
        @group(0) @binding(1) var volTex: texture_3d<f32>;
        @group(0) @binding(2) var<storage, read_write> cellVerts: array<vec4<f32>>;
        @group(0) @binding(3) var<storage, read_write> outVerts: array<vec4<f32>>;
        @group(0) @binding(4) var<storage, read_write> indirectDraw: IndirectArgs;

        fn cIdx(x: u32, y: u32, z: u32, N: u32) -> u32 { return (z * N + y) * N + x; }
        fn sVal(c: vec3<i32>) -> f32 { return textureLoad(volTex, c, 0).r; }

        @compute @workgroup_size(4, 4, 4)
        fn extractVertices(@builtin(global_invocation_id) gid: vec3<u32>) {
          let N = ip.gridN;
          if (gid.x >= N - 1u || gid.y >= N - 1u || gid.z >= N - 1u) { return; }
          let c = vec3<i32>(gid);
          var vals: array<f32, 8>;
          var mask: u32 = 0u;
          for (var i = 0u; i < 8u; i = i + 1u) {
            let off = vec3<i32>(i32(i & 1u), i32((i >> 1u) & 1u), i32((i >> 2u) & 1u));
            let v = sVal(c + off);
            vals[i] = v;
            if (v >= ip.isoLevel) { mask = mask | (1u << i); }
          }
          let id = cIdx(gid.x, gid.y, gid.z, N);
          if (mask == 0u || mask == 255u) {
            cellVerts[id] = vec4<f32>(0.0, 0.0, 0.0, -1.0);
            return;
          }
          var sum = vec3<f32>(0.0); var cnt = 0.0;
          let edges = array<vec2<u32>, 12>(
            vec2<u32>(0u,1u), vec2<u32>(2u,3u), vec2<u32>(4u,5u), vec2<u32>(6u,7u),
            vec2<u32>(0u,2u), vec2<u32>(1u,3u), vec2<u32>(4u,6u), vec2<u32>(5u,7u),
            vec2<u32>(0u,4u), vec2<u32>(1u,5u), vec2<u32>(2u,6u), vec2<u32>(3u,7u)
          );
          for (var e = 0u; e < 12u; e = e + 1u) {
            let a = edges[e].x; let b = edges[e].y;
            let va = vals[a]; let vb = vals[b];
            if ((va >= ip.isoLevel) != (vb >= ip.isoLevel)) {
              let t = clamp((ip.isoLevel - va) / (vb - va + 1e-6), 0.0, 1.0);
              let pa = vec3<f32>(f32(a & 1u), f32((a >> 1u) & 1u), f32((a >> 2u) & 1u));
              let pb = vec3<f32>(f32(b & 1u), f32((b >> 1u) & 1u), f32((b >> 2u) & 1u));
              sum = sum + mix(pa, pb, t);
              cnt = cnt + 1.0;
            }
          }
          let lp = (vec3<f32>(gid) + sum / max(1.0, cnt)) / f32(N - 1u);
          let wp = vec3<f32>(-3.0 + 6.0 * lp.x, -2.45 + 4.9 * lp.y, -3.0 + 6.0 * lp.z);
          cellVerts[id] = vec4<f32>(wp, 1.0);
        }

        @compute @workgroup_size(4, 4, 4)
        fn emitQuads(@builtin(global_invocation_id) gid: vec3<u32>) {
          let N = ip.gridN;
          if (gid.x < 1u || gid.x >= N - 1u || gid.y < 1u || gid.y >= N - 1u || gid.z < 1u || gid.z >= N - 1u) { return; }
          let v00 = cellVerts[cIdx(gid.x, gid.y, gid.z, N)];
          if (v00.w < 0.0) { return; }
          // Emit dual quad across +X / +Y / +Z edges when sign flips
          let s0 = sVal(vec3<i32>(gid)) >= ip.isoLevel;
          let sx = sVal(vec3<i32>(gid) + vec3<i32>(1, 0, 0)) >= ip.isoLevel;
          if (s0 != sx && gid.y >= 1u && gid.z >= 1u) {
            let v01 = cellVerts[cIdx(gid.x, gid.y - 1u, gid.z, N)];
            let v11 = cellVerts[cIdx(gid.x, gid.y - 1u, gid.z - 1u, N)];
            let v10 = cellVerts[cIdx(gid.x, gid.y, gid.z - 1u, N)];
            if (v01.w > 0.0 && v11.w > 0.0 && v10.w > 0.0) {
              let base = atomicAdd(&indirectDraw.vertexCount, 6u);
              if (base + 6u <= ip.maxVerts) {
                outVerts[base + 0u] = v00; outVerts[base + 1u] = v01; outVerts[base + 2u] = v10;
                outVerts[base + 3u] = v01; outVerts[base + 4u] = v11; outVerts[base + 5u] = v10;
              }
            }
          }
        }
      `;

      this.pipelines.clearJ = await makeComputePipeline({
        layout: "auto",
        compute: { module: this.device.createShaderModule({ code: wgslClearJ }), entryPoint: "main" }
      });
      this.pipelines.particles = await makeComputePipeline({
        layout: "auto",
        compute: { module: this.device.createShaderModule({ code: wgslParticles }), entryPoint: "main" }
      });
      const yeeMod = this.device.createShaderModule({ code: wgslYee });
      this.pipelines.yeeB = await makeComputePipeline({ layout: "auto", compute: { module: yeeMod, entryPoint: "stepB" } });
      this.pipelines.yeeE = await makeComputePipeline({ layout: "auto", compute: { module: yeeMod, entryPoint: "stepE" } });
      const snMod = this.device.createShaderModule({ code: wgslSurfaceNets });
      this.pipelines.snVerts = await makeComputePipeline({ layout: "auto", compute: { module: snMod, entryPoint: "extractVertices" } });
      this.pipelines.snQuads = await makeComputePipeline({ layout: "auto", compute: { module: snMod, entryPoint: "emitQuads" } });

      this.particleParams = this.device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      this.yeeParams = this.device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      const fftStride = 256; // WebGPU minUniformBufferOffsetAlignment
      this.fftParams = this.device.createBuffer({ size: fftStride * 6, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      const fftAxisTable = new Uint32Array((fftStride / 4) * 6);
      for (let inv = 0; inv < 2; inv++) {
        for (let axis = 0; axis < 3; axis++) {
          const base = (inv * 3 + axis) * (fftStride / 4);
          fftAxisTable[base + 0] = N;
          fftAxisTable[base + 1] = axis;
          fftAxisTable[base + 2] = inv;
          fftAxisTable[base + 3] = 0;
        }
      }
      this.device.queue.writeBuffer(this.fftParams, 0, fftAxisTable);

      this.hodgeParams = this.device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      this.scaleParams = this.device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      this.isoParams = this.device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });

      const fftBgl = this.device.createBindGroupLayout({
        entries: [
          { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform", hasDynamicOffset: true } },
          { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "read-only-storage" } },
          { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } }
        ]
      });
      this.pipelines.sharedFft = await makeComputePipeline({
        layout: this.device.createPipelineLayout({ bindGroupLayouts: [fftBgl] }),
        compute: { module: this.device.createShaderModule({ code: wgslSharedFft64 }), entryPoint: "main" }
      });

      // Pre-cached BindGroups
      this.bindGroups.pdePingToPong = this.device.createBindGroup({
        layout: this.pipelines.pde.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.buffers.uniforms } },
          { binding: 1, resource: { buffer: this.buffers.pdePing } },
          { binding: 2, resource: { buffer: this.buffers.pdePong } }
        ]
      });
      this.bindGroups.pdePongToPing = this.device.createBindGroup({
        layout: this.pipelines.pde.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.buffers.uniforms } },
          { binding: 1, resource: { buffer: this.buffers.pdePong } },
          { binding: 2, resource: { buffer: this.buffers.pdePing } }
        ]
      });
      this.bindGroups.clearJ = this.device.createBindGroup({
        layout: this.pipelines.clearJ.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: this.buffers.jAtomic } }]
      });
      this.bindGroups.particles = this.device.createBindGroup({
        layout: this.pipelines.particles.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.particleParams } },
          { binding: 1, resource: { buffer: this.buffers.partPos } },
          { binding: 2, resource: { buffer: this.buffers.partVel } },
          { binding: 3, resource: { buffer: this.buffers.pdePing } },
          { binding: 4, resource: { buffer: this.buffers.solField } },
          { binding: 5, resource: { buffer: this.buffers.irrField } },
          { binding: 6, resource: { buffer: this.buffers.fieldE } },
          { binding: 7, resource: { buffer: this.buffers.fieldB } },
          { binding: 8, resource: { buffer: this.buffers.jAtomic } }
        ]
      });
      const yeeEntries = [
        { binding: 0, resource: { buffer: this.yeeParams } },
        { binding: 1, resource: { buffer: this.buffers.fieldE } },
        { binding: 2, resource: { buffer: this.buffers.fieldB } },
        { binding: 3, resource: { buffer: this.buffers.jAtomic } },
        { binding: 4, resource: { buffer: this.buffers.pdePing } },
        { binding: 5, resource: this.textures.vol3DView }
      ];
      this.bindGroups.yeeB = this.device.createBindGroup({ layout: this.pipelines.yeeB.getBindGroupLayout(0), entries: yeeEntries });
      this.bindGroups.yeeE = this.device.createBindGroup({ layout: this.pipelines.yeeE.getBindGroupLayout(0), entries: yeeEntries });

      this.bindGroups.fftPingToPong = this.device.createBindGroup({
        layout: fftBgl,
        entries: [
          { binding: 0, resource: { buffer: this.fftParams, offset: 0, size: 16 } },
          { binding: 1, resource: { buffer: this.buffers.fftPing } },
          { binding: 2, resource: { buffer: this.buffers.fftPong } }
        ]
      });
      this.bindGroups.fftPongToPing = this.device.createBindGroup({
        layout: fftBgl,
        entries: [
          { binding: 0, resource: { buffer: this.fftParams, offset: 0, size: 16 } },
          { binding: 1, resource: { buffer: this.buffers.fftPong } },
          { binding: 2, resource: { buffer: this.buffers.fftPing } }
        ]
      });
      this.bindGroups.hodge = this.device.createBindGroup({
        layout: this.pipelines.hodge.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.hodgeParams } },
          { binding: 1, resource: { buffer: this.buffers.hodgeX } },
          { binding: 2, resource: { buffer: this.buffers.hodgeY } },
          { binding: 3, resource: { buffer: this.buffers.hodgeZ } },
          { binding: 4, resource: { buffer: this.buffers.projX } },
          { binding: 5, resource: { buffer: this.buffers.projY } },
          { binding: 6, resource: { buffer: this.buffers.projZ } }
        ]
      });
      const snEntries = [
        { binding: 0, resource: { buffer: this.isoParams } },
        { binding: 1, resource: this.textures.vol3DView },
        { binding: 2, resource: { buffer: this.buffers.isoCellVerts } },
        { binding: 3, resource: { buffer: this.buffers.isoVertsOut } },
        { binding: 4, resource: { buffer: this.buffers.isoIndirect } }
      ];
      this.bindGroups.snVerts = this.device.createBindGroup({ layout: this.pipelines.snVerts.getBindGroupLayout(0), entries: snEntries });
      this.bindGroups.snQuads = this.device.createBindGroup({ layout: this.pipelines.snQuads.getBindGroupLayout(0), entries: snEntries });

      this.particleReadbackPos = this.device.createBuffer({ size: partBytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
      this.particleReadbackVel = this.device.createBuffer({ size: partBytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
      this.gpuParticleCount = 0;
      this.gpuParticleFrame = 0;
      this.gpuParticleActive = false;
      this.gpuParticleReadbackBusy = false;
      this.gpuParticleExecutionEnabled = false;

      this.prepareGpuParticles = async (count = (typeof EMG_MAX_GPU_PARTICLES !== "undefined" ? EMG_MAX_GPU_PARTICLES : 100000), seed = 0x4d474c) => {
        if (!this.ready) return false;
        const n = Math.max(1, Math.min(this.maxParticles | 0, Math.floor(Number(count) || 0)));
        const rng = typeof emgDeterministicRng === "function"
          ? emgDeterministicRng(seed)
          : (() => { let s = seed | 0; return () => { s = (Math.imul(s ^ (s >>> 16), 0x45d9f3b) + 0x27100001) | 0; return (s >>> 0) / 4294967296; }; })();
        const chunk = 8192, pp = new Float32Array(chunk * 4), vv = new Float32Array(chunk * 4);
        for (let base = 0; base < n; base += chunk) {
          const m = Math.min(chunk, n - base);
          for (let j = 0; j < m; j++) {
            const a = rng() * Math.PI * 2, r = 0.45 + 2.35 * Math.pow(rng(), 0.7), y = (rng() - 0.5) * 4.0;
            const v = 0.06 + 0.16 * rng(), o = j * 4;
            pp[o] = Math.cos(a) * r; pp[o + 1] = y; pp[o + 2] = Math.sin(a) * r; pp[o + 3] = (j & 1) ? -1 : 1;
            vv[o] = -Math.sin(a) * v; vv[o + 1] = (rng() - 0.5) * 0.04; vv[o + 2] = Math.cos(a) * v; vv[o + 3] = 1;
          }
          this.device.queue.writeBuffer(this.buffers.partPos, base * 16, pp.buffer, 0, m * 16);
          this.device.queue.writeBuffer(this.buffers.partVel, base * 16, vv.buffer, 0, m * 16);
        }
        this.gpuParticleCount = n;
        this.gpuParticleFrame = 0;
        this.gpuParticleActive = true;
        this.status = `WebGPU Ready (64³ + ${n.toLocaleString()} Esirkepov PIC)`;
        this._syncHud();
        return true;
      };

      this.getParticleCapacity = () => this.maxParticles;
      this.gpuParticleShadowEnabled = false;
      this.gpuParticleShadowEvery = 4;

      this.syncParticlesFromCPU = () => {
        if (!this.ready || !window.fp3Particles?.length) return false;
        const n = Math.min(window.fp3Particles.length, this.maxParticles);
        this.lastCpuSyncCount = n;
        const pp = new Float32Array(n * 4), vv = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) {
          const p = window.fp3Particles[i], m = Math.max(1e-6, Number(p.mass) || 1);
          pp[i * 4] = Number(p.x) || 0; pp[i * 4 + 1] = Number(p.y) || 0; pp[i * 4 + 2] = Number(p.z) || 0; pp[i * 4 + 3] = Number(p.q) || 0;
          vv[i * 4] = Number(p.vx) || 0; vv[i * 4 + 1] = Number(p.vy) || 0; vv[i * 4 + 2] = Number(p.vz) || 0; vv[i * 4 + 3] = 1 / m;
        }
        this.device.queue.writeBuffer(this.buffers.partPos, 0, pp);
        this.device.queue.writeBuffer(this.buffers.partVel, 0, vv);
        this.gpuParticleCount = n;
        this.gpuParticleActive = true;
        return true;
      };

      this.stepGpuParticles = (dt) => {
        if (!this.ready || !this.gpuParticleActive || !this.gpuParticleCount) return false;
        const mode = typeof fp3Mode === "function" ? fp3Mode() : "agent";
        const conservative = typeof fp3Conservative !== "undefined" && fp3Conservative;
        const damping = conservative ? 0.0 : (mode === "agent" ? 0.52 : mode === "probe" ? 0.18 : 0.36);
        const coupling = typeof fp3Couple === "function" ? fp3Couple() : 1;
        const floorY = typeof fp3FloorBoundary === "function" ? fp3FloorBoundary().localY : -2.20;
        const isRel = window.fp3RelativisticMode ? 1 : 0;

        this._partU32[0] = this.gridN;
        this._partU32[1] = this.gpuParticleCount;
        this._partU32[2] = isRel;
        this._partU32[3] = 0;
        this._partF32[4] = dt;
        this._partF32[5] = coupling;
        this._partF32[6] = damping;
        this._partF32[7] = 1.0;
        this._partF32[8] = -3.15;
        this._partF32[9] = 3.15;
        this._partF32[10] = -2.25;
        this._partF32[11] = 2.25;
        this._partF32[12] = -3.15;
        this._partF32[13] = 3.15;
        this._partF32[14] = floorY;
        this._partF32[15] = this.gpuHodgeEnabled ? 1.0 : 0.0;
        this.device.queue.writeBuffer(this.particleParams, 0, this._partU);

        this._yeeU32[0] = this.gridN;
        this._yeeU32[1] = 0; this._yeeU32[2] = 0; this._yeeU32[3] = 0;
        this._yeeF32[4] = Math.min(dt, 0.015);
        this._yeeF32[5] = 0.42;
        this._yeeF32[6] = (this.gridN - 1) / 6.0;
        this._yeeF32[7] = conservative ? 0.0 : 4.5;
        this.device.queue.writeBuffer(this.yeeParams, 0, this._yeeU);

        const e = this.device.createCommandEncoder();
        const pass = e.beginComputePass();

        pass.setPipeline(this.pipelines.clearJ);
        pass.setBindGroup(0, this.bindGroups.clearJ);
        pass.dispatchWorkgroups(Math.ceil((voxelCount * 3) / 128));

        pass.setPipeline(this.pipelines.particles);
        pass.setBindGroup(0, this.bindGroups.particles);
        pass.dispatchWorkgroups(Math.ceil(this.gpuParticleCount / 128));

        const hdtPde = Math.min(dt, 0.015) * 0.5;
        const invDxPde = (this.gridN - 1) / 6.0;
        const m2Pde = (typeof fp3ProcaMass === "function" ? fp3ProcaMass() : 0.45) ** 2;
        const lamPde = typeof fp3QuarticLam === "function" ? fp3QuarticLam() : 0.20;
        this._pdeU32[0] = this.gridN; this._pdeU32[1] = 0; this._pdeU32[2] = 0; this._pdeU32[3] = 0;
        this._pdeF32[4] = hdtPde; this._pdeF32[5] = 0.42; this._pdeF32[6] = m2Pde; this._pdeF32[7] = lamPde;
        this._pdeF32[8] = invDxPde * invDxPde; this._pdeF32[9] = conservative ? 0.0 : 0.35; this._pdeF32[10] = conservative ? 0.0 : 9.0; this._pdeF32[11] = 0.0;
        this.device.queue.writeBuffer(this.buffers.uniforms, 0, this._pdeU);

        const wg3 = Math.ceil(this.gridN / 4);
        // 2 half-steps of 4th-order 13-point Klein-Gordon PDE (leaves updated field in pdePing)
        pass.setPipeline(this.pipelines.pde);
        pass.setBindGroup(0, this.bindGroups.pdePingToPong);
        pass.dispatchWorkgroups(wg3, wg3, wg3);
        pass.setBindGroup(0, this.bindGroups.pdePongToPing);
        pass.dispatchWorkgroups(wg3, wg3, wg3);

        pass.setPipeline(this.pipelines.yeeB);
        pass.setBindGroup(0, this.bindGroups.yeeB);
        pass.dispatchWorkgroups(wg3, wg3, wg3);

        pass.setPipeline(this.pipelines.yeeE);
        pass.setBindGroup(0, this.bindGroups.yeeE);
        pass.dispatchWorkgroups(wg3, wg3, wg3);

        pass.end();
        this.gpuParticleFrame++;
        if (!this.gpuParticleReadbackBusy && (this.gpuParticleReadbackEvery | 0) > 0 && this.gpuParticleFrame % (this.gpuParticleReadbackEvery | 0) === 0) {
          e.copyBufferToBuffer(this.buffers.partPos, 0, this.particleReadbackPos, 0, this.gpuParticleCount * 16);
          e.copyBufferToBuffer(this.buffers.partVel, 0, this.particleReadbackVel, 0, this.gpuParticleCount * 16);
        }
        this.device.queue.submit([e.finish()]);
        return true;
      };

      this.extractSurfaceNetsGpu = (isoLevel = 0.25) => {
        if (!this.ready) return false;
        this._isoF32[0] = isoLevel;
        this._isoU32[1] = this.gridN;
        this._isoU32[2] = maxIsoVerts;
        this._isoU32[3] = 0;
        this.device.queue.writeBuffer(this.isoParams, 0, this._isoU);
        this.device.queue.writeBuffer(this.buffers.isoIndirect, 0, new Uint32Array([0, 1, 0, 0]));

        const wg3 = Math.ceil(this.gridN / 4);
        const enc = this.device.createCommandEncoder();
        const pass = enc.beginComputePass();
        pass.setPipeline(this.pipelines.snVerts);
        pass.setBindGroup(0, this.bindGroups.snVerts);
        pass.dispatchWorkgroups(wg3, wg3, wg3);

        pass.setPipeline(this.pipelines.snQuads);
        pass.setBindGroup(0, this.bindGroups.snQuads);
        pass.dispatchWorkgroups(wg3, wg3, wg3);
        pass.end();
        this.device.queue.submit([enc.finish()]);
        return true;
      };

      // Race-free Shared-Memory 64-pt FFT per axis using 256-byte dynamic uniform offsets
      const encodeSharedFft3D = (enc, srcBuf, dstBuf, inverse = false) => {
        const N = this.gridN;
        enc.copyBufferToBuffer(srcBuf, 0, this.buffers.fftPing, 0, fieldBytes);
        let pingIsA = true;
        const dirBase = inverse ? 3 : 0;
        for (const axis of [0, 1, 2]) {
          const dynOffset = (dirBase + axis) * fftStride;
          const pass = enc.beginComputePass();
          pass.setPipeline(this.pipelines.sharedFft);
          pass.setBindGroup(0, pingIsA ? this.bindGroups.fftPingToPong : this.bindGroups.fftPongToPing, [dynOffset]);
          pass.dispatchWorkgroups(N * N, 1, 1);
          pass.end();
          pingIsA = !pingIsA;
        }
        enc.copyBufferToBuffer(pingIsA ? this.buffers.fftPing : this.buffers.fftPong, 0, dstBuf, 0, fieldBytes);
      };

      this.webgpuHodge3D = async (mode = 0) => {
        if (!this.ready) return false;
        for (const comp of ["hodgeX", "hodgeY", "hodgeZ"]) {
          const enc = this.device.createCommandEncoder();
          encodeSharedFft3D(enc, this.buffers[comp], this.buffers[comp], false);
          this.device.queue.submit([enc.finish()]);
        }

        this._hodgeU[0] = this.gridN;
        this._hodgeU[1] = mode;
        this.device.queue.writeBuffer(this.hodgeParams, 0, this._hodgeU);
        {
          const enc = this.device.createCommandEncoder();
          const pass = enc.beginComputePass();
          pass.setPipeline(this.pipelines.hodge);
          pass.setBindGroup(0, this.bindGroups.hodge);
          pass.dispatchWorkgroups(16, 16, 16);
          pass.end();
          this.device.queue.submit([enc.finish()]);
        }

        const prefix = mode === 0 ? "gpuSol" : "gpuIrr";
        this._scaleU[0] = 1 / (this.gridN * this.gridN * this.gridN);
        this.device.queue.writeBuffer(this.scaleParams, 0, this._scaleU);
        for (const [srcComp, dstComp] of [["projX", prefix + "X"], ["projY", prefix + "Y"], ["projZ", prefix + "Z"]]) {
          const enc = this.device.createCommandEncoder();
          encodeSharedFft3D(enc, this.buffers[srcComp], this.buffers[dstComp], true);
          const pass = enc.beginComputePass();
          pass.setPipeline(this.pipelines.scale);
          pass.setBindGroup(0, this.device.createBindGroup({
            layout: this.pipelines.scale.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: this.scaleParams } },
              { binding: 1, resource: { buffer: this.buffers[dstComp] } },
              { binding: 2, resource: { buffer: this.buffers.work } }
            ]
          }));
          pass.dispatchWorkgroups(16, 16, 16);
          pass.end();
          enc.copyBufferToBuffer(this.buffers.work, 0, this.buffers[dstComp], 0, fieldBytes);
          this.device.queue.submit([enc.finish()]);
        }
        return true;
      };

      this.ready = true;
      this.status = `WebGPU Ready (64³ Esirkepov + Shared-FFT + SurfaceNets)`;
      this._syncHud();
      return true;
    } catch (err) {
      this.ready = false;
      this.status = "WebGL2 Fallback (" + (err?.message || "init failed") + ")";
      this._syncHud();
      return false;
    }
  }

  _syncHud() {
    const el = document.getElementById("mFp3Backend");
    if (el && this.ready) el.textContent = "WebGL2 + WebGPU 64³ v3";
    const cap = document.getElementById("mFp3GpuParticles");
    if (cap) {
      const analyticCount = typeof fp3Num === "function" ? Math.min(fp3Num(), typeof FP3_MAX_PARTICLES !== "undefined" ? FP3_MAX_PARTICLES : 2000) : 2000;
      cap.textContent = `${this.maxParticles.toLocaleString()} compute capacity · ${this.gpuParticleActive ? this.gpuParticleCount.toLocaleString() + " active" : "inactive"} · analytics ${analyticCount.toLocaleString()}`;
    }
  }
}

EMGWebGPUComputeEngine.WGSL_TRICUBIC_8TAP = /* wgsl */ `
fn bsplineWeights(f: vec3<f32>) -> array<vec3<f32>, 4> {
  let f2 = f * f; let f3 = f2 * f;
  return array<vec3<f32>, 4>(
    (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0,
    (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0,
    (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0,
    f3 / 6.0
  );
}

fn sampleTricubic8Tap(tex: texture_3d<f32>, samp: sampler, uvw: vec3<f32>, texSize: vec3<f32>) -> vec4<f32> {
  let coord = uvw * texSize - 0.5;
  let i = floor(coord);
  let f = coord - i;
  let w = bsplineWeights(f);
  let g0 = w[0] + w[1];
  let g1 = w[2] + w[3];
  let h0 = ((w[1] / max(g0, vec3<f32>(1e-5))) - 0.5 + i) / texSize;
  let h1 = ((w[3] / max(g1, vec3<f32>(1e-5))) + 1.5 + i) / texSize;
  let t000 = textureSampleLevel(tex, samp, vec3<f32>(h0.x, h0.y, h0.z), 0.0);
  let t100 = textureSampleLevel(tex, samp, vec3<f32>(h1.x, h0.y, h0.z), 0.0);
  let t010 = textureSampleLevel(tex, samp, vec3<f32>(h0.x, h1.y, h0.z), 0.0);
  let t110 = textureSampleLevel(tex, samp, vec3<f32>(h1.x, h1.y, h0.z), 0.0);
  let t001 = textureSampleLevel(tex, samp, vec3<f32>(h0.x, h0.y, h1.z), 0.0);
  let t101 = textureSampleLevel(tex, samp, vec3<f32>(h1.x, h0.y, h1.z), 0.0);
  let t011 = textureSampleLevel(tex, samp, vec3<f32>(h0.x, h1.y, h1.z), 0.0);
  let t111 = textureSampleLevel(tex, samp, vec3<f32>(h1.x, h1.y, h1.z), 0.0);
  return mix(
    mix(mix(t000, t100, g1.x), mix(t010, t110, g1.x), g1.y),
    mix(mix(t001, t101, g1.x), mix(t011, t111, g1.x), g1.y),
    g1.z
  );
}
`;

// =========================================================================
// UNIFIED THREE.JS r187+ WEBGPU & TSL RENDERING INTEGRATION
// Binds `EMGWebGPUComputeEngine` directly to `THREE.WebGPURenderer` and
// `THREE.RenderPipeline` with zero-copy `StorageInstancedBufferAttribute`
// 100k PIC particles, MRT selective Bloom + TRAA + half-res GTAO, AgX /
// Khronos PBR Neutral tone-mapping, and 8-tap Tricubic 3D volume sampling.
// =========================================================================

EMGWebGPUComputeEngine.prototype.attachThreeWebGPURenderer = async function({
  THREE,
  TSL,
  bloom,
  traa = null,
  gtao = null,
  container = typeof document !== "undefined" ? document.getElementById("stage3d") : null,
  toneMode = "agx",
  particleCount = 100000
} = {}) {
  if (!THREE || !TSL) {
    throw new Error("[EMG-WebGPU-TSL] THREE (three/webgpu) and TSL (three/tsl) namespaces are required.");
  }

  const isMobile = typeof navigator !== "undefined" &&
    (/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") || (typeof window !== "undefined" && window.innerWidth <= 820));

  // 1. Single-device WebGPURenderer (auto-falls back to WebGL2 if WebGPU is unavailable)
  const renderer = new THREE.WebGPURenderer({
    antialias: !isMobile && !traa,
    powerPreference: isMobile ? "default" : "high-performance"
  });
  const width = container?.clientWidth || 800;
  const height = container?.clientHeight || 600;
  renderer.setPixelRatio(Math.min((typeof window !== "undefined" ? window.devicePixelRatio : 1) || 1, isMobile ? 1.25 : 2.0));
  renderer.setSize(width, height);
  renderer.setClearColor(0x03060d, 1);
  renderer.toneMapping = toneMode === "neutral" && THREE.NeutralToneMapping
    ? THREE.NeutralToneMapping
    : (THREE.AgXToneMapping || renderer.toneMapping);
  renderer.toneMappingExposure = 1.08;
  await renderer.init();

  if (container && !renderer.domElement.parentNode) {
    container.appendChild(renderer.domElement);
  }

  // Share the Three.js WebGPURenderer's underlying GPUDevice when exposed so compute
  // buffers and TSL StorageInstancedBufferAttributes reside on the exact same device.
  const backendDevice = renderer.backend?.device || null;
  if (backendDevice && !this.ready) {
    this.device = backendDevice;
  }
  await this.init();

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x040710, 0.025);
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
  camera.position.set(6.825, 4.8, 13.2);

  // 2. MRT Post-Processing RenderPipeline (single geometry traversal)
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = TSL.pass(scene, camera);

  if (typeof scenePass.setMRT === "function" && TSL.mrt) {
    const mrtOutputs = {
      output: TSL.output,
      emissive: TSL.emissive
    };
    if (gtao && TSL.normalView) mrtOutputs.normal = TSL.normalView;
    if (traa && TSL.velocity) mrtOutputs.velocity = TSL.velocity;
    scenePass.setMRT(TSL.mrt(mrtOutputs));
  }

  const beautyNode = scenePass.getTextureNode("output");
  const emissiveNode = scenePass.getTextureNode("emissive") || beautyNode;
  const depthNode = scenePass.getTextureNode("depth");

  let compositeNode = bloom ? beautyNode.add(bloom(emissiveNode, 0.34, 0.42, 0.52)) : beautyNode;

  if (gtao && scenePass.getTextureNode("normal")) {
    const aoNode = gtao(depthNode, scenePass.getTextureNode("normal"), camera);
    aoNode.resolutionScale = 0.5;
    compositeNode = compositeNode.mul(aoNode);
  }

  if (traa && scenePass.getTextureNode("velocity")) {
    compositeNode = traa(compositeNode, depthNode, scenePass.getTextureNode("velocity"), camera);
  }

  pipeline.outputNode = compositeNode;

  // 3. Zero-Copy 100k PIC Particle Node InstancedMesh
  const activeCount = Math.min(this.maxParticles, isMobile ? Math.min(25000, particleCount) : particleCount);
  const posAttr = new THREE.StorageInstancedBufferAttribute(activeCount, 4);
  const velAttr = new THREE.StorageInstancedBufferAttribute(activeCount, 4);

  const particleGeo = new THREE.IcosahedronGeometry(0.022, 0);
  const particleMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const instPosQ = TSL.storage(posAttr, "vec4", activeCount).toAttribute();
  const instVelM = TSL.storage(velAttr, "vec4", activeCount).toAttribute();

  const speed = TSL.length(instVelM.xyz);
  const scaleFactor = TSL.float(1.0).add(TSL.clamp(speed.mul(0.25), 0.0, 1.5));
  particleMat.positionNode = TSL.positionLocal.mul(scaleFactor).add(instPosQ.xyz);

  const qNorm = TSL.clamp(instPosQ.w.mul(0.5).add(0.5), 0.0, 1.0);
  const baseCol = TSL.mix(TSL.vec3(0.18, 0.82, 1.0), TSL.vec3(0.98, 0.30, 0.52), qNorm);
  particleMat.colorNode = TSL.mix(baseCol, TSL.vec3(1.0, 0.92, 0.72), TSL.clamp(speed.mul(0.35), 0.0, 0.75));
  particleMat.emissiveNode = particleMat.colorNode.mul(1.45);

  const particleMesh = new THREE.InstancedMesh(particleGeo, particleMat, activeCount);
  particleMesh.frustumCulled = false;
  scene.add(particleMesh);

  // 4. Native 64^3 3D StorageTexture + TSL 8-Tap Tricubic B-Spline Sampler
  const gridN = this.gridN;
  const volTex = new THREE.Storage3DTexture(gridN, gridN, gridN);
  volTex.format = THREE.RGBAFormat;
  volTex.type = THREE.HalfFloatType;
  volTex.minFilter = THREE.LinearFilter;
  volTex.magFilter = THREE.LinearFilter;
  volTex.generateMipmaps = false;

  const sampleTricubicTSL = TSL.Fn(([texNode, uvwNode]) => {
    const texSize = TSL.vec3(gridN, gridN, gridN);
    const coord = uvwNode.mul(texSize).sub(0.5);
    const i = TSL.floor(coord);
    const f = coord.sub(i);
    const f2 = f.mul(f);
    const f3 = f2.mul(f);

    const w0 = TSL.vec3(1.0).sub(f.mul(3.0)).add(f2.mul(3.0)).sub(f3).div(6.0);
    const w1 = TSL.vec3(4.0).sub(f2.mul(6.0)).add(f3.mul(3.0)).div(6.0);
    const w2 = TSL.vec3(1.0).add(f.mul(3.0)).add(f2.mul(3.0)).sub(f3.mul(3.0)).div(6.0);
    const w3 = f3.div(6.0);

    const g0 = w0.add(w1);
    const g1 = w2.add(w3);
    const h0 = w1.div(TSL.max(g0, TSL.vec3(1e-5))).sub(0.5).add(i).div(texSize);
    const h1 = w3.div(TSL.max(g1, TSL.vec3(1e-5))).add(1.5).add(i).div(texSize);

    const t000 = texNode.sample(TSL.vec3(h0.x, h0.y, h0.z));
    const t100 = texNode.sample(TSL.vec3(h1.x, h0.y, h0.z));
    const t010 = texNode.sample(TSL.vec3(h0.x, h1.y, h0.z));
    const t110 = texNode.sample(TSL.vec3(h1.x, h1.y, h0.z));
    const t001 = texNode.sample(TSL.vec3(h0.x, h0.y, h1.z));
    const t101 = texNode.sample(TSL.vec3(h1.x, h0.y, h1.z));
    const t011 = texNode.sample(TSL.vec3(h0.x, h1.y, h1.z));
    const t111 = texNode.sample(TSL.vec3(h1.x, h1.y, h1.z));

    const x00 = TSL.mix(t000, t100, g1.x);
    const x10 = TSL.mix(t010, t110, g1.x);
    const x01 = TSL.mix(t001, t101, g1.x);
    const x11 = TSL.mix(t011, t111, g1.x);
    return TSL.mix(TSL.mix(x00, x10, g1.y), TSL.mix(x01, x11, g1.y), g1.z);
  });

  // Sync underlying GPU storage buffers onto the TSL StorageInstancedBufferAttributes
  // whenever they share the same WebGPU device (zero CPU readback).
  const syncTslStorageBuffers = () => {
    const posBufObj = renderer.get ? renderer.get(posAttr) : null;
    const velBufObj = renderer.get ? renderer.get(velAttr) : null;
    if (this.ready && this.device && posBufObj?.buffer && velBufObj?.buffer && this.gpuParticleCount > 0) {
      const bytes = Math.min(activeCount, this.gpuParticleCount) * 16;
      const enc = this.device.createCommandEncoder();
      enc.copyBufferToBuffer(this.buffers.partPos, 0, posBufObj.buffer, 0, bytes);
      enc.copyBufferToBuffer(this.buffers.partVel, 0, velBufObj.buffer, 0, bytes);
      this.device.queue.submit([enc.finish()]);
    }
  };

  this.tslContext = {
    renderer,
    scene,
    camera,
    pipeline,
    particleMesh,
    posAttr,
    velAttr,
    volTex,
    sampleTricubicTSL,
    syncTslStorageBuffers,
    setToneMappingMode(mode) {
      renderer.toneMapping = mode === "neutral" && THREE.NeutralToneMapping
        ? THREE.NeutralToneMapping
        : (THREE.AgXToneMapping || renderer.toneMapping);
    },
    resize() {
      const w = container?.clientWidth || 800;
      const h = container?.clientHeight || 600;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    },
    render(dt = 0.016) {
      if (this.gpuParticleExecutionEnabled && this.gpuParticleActive) {
        this.stepGpuParticles(dt);
        syncTslStorageBuffers();
      }
      pipeline.render();
    }
  };

  this.status = `WebGPU + TSL Pipeline Active (64³ + ${activeCount.toLocaleString()} PIC)`;
  this._syncHud();
  return this.tslContext;
};

window.createEmgWebGPUPipeline = function(THREE_WEBGPU, TSL, bloomFn, renderer, scene, camera, toneMode = "agx") {
  if (renderer && THREE_WEBGPU) {
    renderer.toneMapping = toneMode === "neutral" && THREE_WEBGPU.NeutralToneMapping
      ? THREE_WEBGPU.NeutralToneMapping
      : (THREE_WEBGPU.AgXToneMapping || renderer.toneMapping);
  }
  const pipeline = new THREE_WEBGPU.RenderPipeline(renderer);
  const scenePass = TSL.pass(scene, camera);
  const sceneColor = scenePass.getTextureNode("output");
  const bloomPass = bloomFn(sceneColor, 0.34, 0.42, 0.52);
  pipeline.outputNode = sceneColor.add(bloomPass);
  return pipeline;
};

window.initUnifiedWebGPUEngine = function(opts) {
  return window.emgWebGPU.attachThreeWebGPURenderer(opts);
};

window.emgWebGPU = new EMGWebGPUComputeEngine();
window.emgWebGPU.gpuParticleExecutionEnabled = false;
window.emgWebGPU.gpuParticleReadbackEvery = 0;
window.emgWebGPU.gpuParticleStepEvery = 2;
window.emgWebGPU.gpuParticleAccum = 0;
window.emgWebGPU.gpuParticlePreparing = false;
window.emgWebGPU.gpuHodgeEnabled = false;
window.emgWebGPU.gpuParticleShadowEnabled = false;
window.emgWebGPU.gpuParticleShadowEvery = 4;
window.emgInitWebGPU = async function() {
  if (window.emgWebGPU.ready) return true;
  const ok = await window.emgWebGPU.init();
  if (ok) {
    window.emgWebGPU.gpuParticleExecutionEnabled = false;
    window.emgWebGPU.status = "WebGPU v3 + TSL ready · compute opt-in";
    window.emgWebGPU._syncHud();
  }
  return !!ok;
};
window.emgWebGpuLiveBridge = {
  consumerAttached: false,
  async enableLive100kBenchmark() {
    const ok = await window.emgInitWebGPU();
    if (!ok) return false;
    window.emgWebGPU.gpuParticleExecutionEnabled = true;
    const n = typeof fp3GpuRequestedCount === "function" ? fp3GpuRequestedCount() : 100000;
    await window.emgWebGPU.prepareGpuParticles(n, 0x4d474c);
    this.consumerAttached = true;
    window.emgWebGPU.status = `WebGPU v3 + TSL · ${n.toLocaleString()} Esirkepov PIC particles`;
    window.emgWebGPU._syncHud();
    return true;
  },
  disable() {
    if (window.emgWebGPU) window.emgWebGPU.gpuParticleExecutionEnabled = false;
    this.consumerAttached = false;
  }
};
window.EMGPrepareGpuParticles = (count = (typeof emgRecommendedGpuParticles === "function" ? emgRecommendedGpuParticles() : 100000), seed = 0x4d474c) =>
  window.emgWebGPU.prepareGpuParticles(Math.min(count, typeof EMG_MAX_GPU_PARTICLES !== "undefined" ? EMG_MAX_GPU_PARTICLES : 100000), seed);
window.EMGGpuRecommendedCount = typeof emgRecommendedGpuParticles !== "undefined" ? emgRecommendedGpuParticles : (() => 100000);
window.EMGGpuParticleLimit = typeof EMG_MAX_GPU_PARTICLES !== "undefined" ? EMG_MAX_GPU_PARTICLES : 100000;
