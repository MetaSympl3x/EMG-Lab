// =========================================================================
// PHASE 3A: HYBRID WEBGPU COMPUTE SUBSYSTEM (64^3 GRID + 100K PARTICLES)
// Runs alongside existing WebGL2 renderer without touching ShaderMaterials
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
    this.status = this.supported ? `probing... (GPU particle cap ${this.maxParticles.toLocaleString()})` : "WebGL2-only (no navigator.gpu)";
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
      const partBytes = this.maxParticles * 4 * 4;

      const STORAGE_RW = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST;
      this.buffers = {
        pdePing: this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        pdePong: this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        fftPing: this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        fftPong: this.device.createBuffer({ size: fieldBytes, usage: STORAGE_RW }),
        irrField: this.device.createBuffer({ size: vec3FieldBytes, usage: STORAGE_RW }),
        solField: this.device.createBuffer({ size: vec3FieldBytes, usage: STORAGE_RW }),
        partPos: this.device.createBuffer({ size: partBytes, usage: STORAGE_RW }),
        partVel: this.device.createBuffer({ size: partBytes, usage: STORAGE_RW }),
        partProps: this.device.createBuffer({ size: partBytes, usage: STORAGE_RW }),
        uniforms: this.device.createBuffer({
          size: 64,
          usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
        })
      };

      // Phase 3A/3B: 64^3 Klein-Gordon / Proca compute scaffold.
      // Uses a 6-point second-order spatial Laplacian.
      const wgslPde = /* wgsl */ `
        struct Params {
          N: u32,
          _pad0: u32,
          _pad1: u32,
          _pad2: u32,
          hdt: f32,
          c2: f32,
          m2: f32,
          lam: f32,
          invDx2: f32,
          baseDamp: f32,
          sigmaMax: f32,
          _pad3: f32,
        };
        @group(0) @binding(0) var<uniform> params: Params;
        @group(0) @binding(1) var<storage, read> stateIn: array<vec2<f32>>;
        @group(0) @binding(2) var<storage, read_write> stateOut: array<vec2<f32>>;

        fn idx3(x: u32, y: u32, z: u32, N: u32) -> u32 {
          return (z * N + y) * N + x;
        }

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
          let u0 = cur.x;
          let v0 = cur.y;

          let lap = (
            stateIn[idx3(gid.x - 1u, gid.y, gid.z, N)].x + stateIn[idx3(gid.x + 1u, gid.y, gid.z, N)].x +
            stateIn[idx3(gid.x, gid.y - 1u, gid.z, N)].x + stateIn[idx3(gid.x, gid.y + 1u, gid.z, N)].x +
            stateIn[idx3(gid.x, gid.y, gid.z - 1u, N)].x + stateIn[idx3(gid.x, gid.y, gid.z + 1u, N)].x -
            6.0 * u0
          ) * params.invDx2;

          let uc = clamp(u0, -2.5, 2.5);
          let acc = params.c2 * lap - params.m2 * u0 - params.lam * uc * uc * u0;
          let vNew = (v0 + acc * params.hdt) * exp(-params.baseDamp * max(0.0, params.hdt));
          let uNew = u0 + vNew * params.hdt;
          stateOut[id] = vec2<f32>(uNew, vNew);
        }
      `;

      const makeComputePipeline = async(desc) => this.device.createComputePipelineAsync ? await this.device.createComputePipelineAsync(desc) : this.device.createComputePipeline(desc);
      const pdeModule = this.device.createShaderModule({ code: wgslPde });
      this.pipelines.pde = await makeComputePipeline({
        layout: "auto",
        compute: { module: pdeModule, entryPoint: "main" }
      });


      // Phase 3B/3C: radix-2 Stockham 3D FFT + Helmholtz-Hodge projection.
      // The transform is fully GPU-resident: no readback is performed by this path.
      const wgslFft = /* wgsl */ `
        struct P { N:u32, halfSpan:u32, axis:u32, inverse:u32 };
        @group(0) @binding(0) var<uniform> p:P;
        @group(0) @binding(1) var<storage,read> src:array<vec2<f32>>;
        @group(0) @binding(2) var<storage,read_write> dst:array<vec2<f32>>;
        fn I(x:u32,y:u32,z:u32,N:u32)->u32{return(z*N+y)*N+x;}
        fn mul(a:vec2<f32>,b:vec2<f32>)->vec2<f32>{return vec2<f32>(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
        fn W(q:u32,L:u32,inv:u32)->vec2<f32>{
          let pi=3.141592653589793; let sg=select(-1.0,1.0,inv!=0u);
          let a=sg*2.0*pi*f32(q)/f32(2u*L); return vec2<f32>(cos(a),sin(a));
        }
        @compute @workgroup_size(64)
        fn main(@builtin(global_invocation_id) g:vec3<u32>){
          let N=p.N;let halfN=N>>1;let k=g.x;let line=g.y;if(k>=halfN||line>=N*N){return;}
          let L=p.halfSpan;let q=k%L;let pp=k/L;let a=2u*L*pp+q;let b=a+L;
          var va:vec2<f32>;var vb:vec2<f32>;
          if(p.axis==0u){let y=line%N;let z=line/N;va=src[I(a,y,z,N)];vb=src[I(b,y,z,N)];}
          else if(p.axis==1u){let x=line%N;let z=line/N;va=src[I(x,a,z,N)];vb=src[I(x,b,z,N)];}
          else {let x=line%N;let y=line/N;va=src[I(x,y,a,N)];vb=src[I(x,y,b,N)];}
          let t=mul(vb,W(q,L,p.inverse));let o0=va+t;let o1=va-t;
          if(p.axis==0u){let y=line%N;let z=line/N;dst[I(k,y,z,N)]=o0;dst[I(k+halfN,y,z,N)]=o1;}
          else if(p.axis==1u){let x=line%N;let z=line/N;dst[I(x,k,z,N)]=o0;dst[I(x,k+halfN,z,N)]=o1;}
          else {let x=line%N;let y=line/N;dst[I(x,y,k,N)]=o0;dst[I(x,y,k+halfN,N)]=o1;}
        }
      `;
      const wgslHodge = /* wgsl */ `
        struct P { N:u32, mode:u32, _a:u32, _b:u32 };
        @group(0) @binding(0) var<uniform> p:P;
        @group(0) @binding(1) var<storage,read> fx:array<vec2<f32>>;
        @group(0) @binding(2) var<storage,read> fy:array<vec2<f32>>;
        @group(0) @binding(3) var<storage,read> fz:array<vec2<f32>>;
        @group(0) @binding(4) var<storage,read_write> ox:array<vec2<f32>>;
        @group(0) @binding(5) var<storage,read_write> oy:array<vec2<f32>>;
        @group(0) @binding(6) var<storage,read_write> oz:array<vec2<f32>>;
        fn I(x:u32,y:u32,z:u32,N:u32)->u32{return(z*N+y)*N+x;}
        @compute @workgroup_size(4,4,4)
        fn main(@builtin(global_invocation_id) g:vec3<u32>){
          let N=p.N;if(g.x>=N||g.y>=N||g.z>=N){return;}let id=I(g.x,g.y,g.z,N);
          let kx=select(f32(g.x),f32(g.x)-f32(N),g.x>N/2u);let ky=select(f32(g.y),f32(g.y)-f32(N),g.y>N/2u);let kz=select(f32(g.z),f32(g.z)-f32(N),g.z>N/2u);
          let k2=kx*kx+ky*ky+kz*kz;let x=fx[id];let y=fy[id];let z=fz[id];
          if(k2<1e-12){ox[id]=vec2<f32>(0.0);oy[id]=vec2<f32>(0.0);oz[id]=vec2<f32>(0.0);return;}
          let dr=(kx*x.x+ky*y.x+kz*z.x)/k2;let di=(kx*x.y+ky*y.y+kz*z.y)/k2;
          let px=vec2<f32>(kx*dr,kx*di);let py=vec2<f32>(ky*dr,ky*di);let pz=vec2<f32>(kz*dr,kz*di);
          if(p.mode==0u){ox[id]=x-px;oy[id]=y-py;oz[id]=z-pz;}else{ox[id]=px;oy[id]=py;oz[id]=pz;}
        }
      `;
      const fftModule=this.device.createShaderModule({code:wgslFft});
      const hodgeModule=this.device.createShaderModule({code:wgslHodge});
      this.pipelines.stockham=await makeComputePipeline({layout:"auto",compute:{module:fftModule,entryPoint:"main"}});
      this.pipelines.hodge=await makeComputePipeline({layout:"auto",compute:{module:hodgeModule,entryPoint:"main"}});
      // Phase 3D: GPU particle advection + field coupling.
      // Position stores xyz+charge; velocity stores vx/vy/vz+inverse mass.
      // This is a transitional GPU-authoritative physics path: WebGL2 remains
      // the renderer, so presentation is mirrored back at a throttled cadence.
      const wgslParticles = /* wgsl */ `
        struct Params {
          N:u32, count:u32, _a:u32, _b:u32,
          dt:f32, coupling:f32, damping:f32, bScale:f32,
          minX:f32, maxX:f32, minY:f32, maxY:f32,
          minZ:f32, maxZ:f32, floorY:f32, useHodge:f32
        };
        @group(0) @binding(0) var<uniform> p:Params;
        @group(0) @binding(1) var<storage,read_write> pos:array<vec4<f32>>;
        @group(0) @binding(2) var<storage,read_write> vel:array<vec4<f32>>;
        @group(0) @binding(3) var<storage,read> pde:array<vec2<f32>>;
        @group(0) @binding(4) var<storage,read> sol:array<vec4<f32>>;
        @group(0) @binding(5) var<storage,read> irr:array<vec4<f32>>;
        fn I(x:i32,y:i32,z:i32,N:u32)->u32 {
          let xx=u32(clamp(x,0,i32(N)-1));
          let yy=u32(clamp(y,0,i32(N)-1));
          let zz=u32(clamp(z,0,i32(N)-1));
          return (zz*N+yy)*N+xx;
        }
        fn pdeGrad(q:vec3<f32>)->vec3<f32>{
          let N=p.N;
          let sx=(q.x-p.minX)/(p.maxX-p.minX)*f32(N-1u);
          let sy=(q.y-p.minY)/(p.maxY-p.minY)*f32(N-1u);
          let sz=(q.z-p.minZ)/(p.maxZ-p.minZ)*f32(N-1u);
          let x=i32(round(sx)); let y=i32(round(sy)); let z=i32(round(sz));
          let dx=(p.maxX-p.minX)/f32(N-1u);
          let dy=(p.maxY-p.minY)/f32(N-1u);
          let dz=(p.maxZ-p.minZ)/f32(N-1u);
          return vec3<f32>(
            (pde[I(x+1,y,z,N)].x-pde[I(x-1,y,z,N)].x)/(2.0*dx),
            (pde[I(x,y+1,z,N)].x-pde[I(x,y-1,z,N)].x)/(2.0*dy),
            (pde[I(x,y,z+1,N)].x-pde[I(x,y,z-1,N)].x)/(2.0*dz)
          );
        }
        fn hodge(q:vec3<f32>)->vec3<f32>{
          let N=p.N;
          let sx=(q.x-p.minX)/(p.maxX-p.minX)*f32(N-1u);
          let sy=(q.y-p.minY)/(p.maxY-p.minY)*f32(N-1u);
          let sz=(q.z-p.minZ)/(p.maxZ-p.minZ)*f32(N-1u);
          let id=I(i32(round(sx)),i32(round(sy)),i32(round(sz)),N);
          return sol[id].xyz+irr[id].xyz;
        }
        @compute @workgroup_size(128)
        fn main(@builtin(global_invocation_id) g:vec3<u32>){
          let i=g.x; if(i>=p.count){return;}
          var x=pos[i].xyz; var v=vel[i].xyz;
          let q=pos[i].w; let invM=max(1e-6,vel[i].w);
          var f=-p.coupling*q*pdeGrad(x);
          if(p.useHodge>0.5){f += -0.35*p.coupling*q*hodge(x);}
          let h=0.5*p.dt;
          v += f*invM*h;
          let B=vec3<f32>(0.12*sin(x.z),-0.18,0.12*cos(x.x))*p.bScale;
          let t=B*(q*invM*h);
          let ss=2.0*t/(1.0+dot(t,t));
          let vp=v+cross(v,t);
          v += cross(vp,ss);
          v += f*invM*h;
          v *= exp(-p.damping*p.dt);
          x += v*p.dt;
          if(x.x<p.minX){x.x=p.minX;v.x=abs(v.x)*0.35;}
          if(x.x>p.maxX){x.x=p.maxX;v.x=-abs(v.x)*0.35;}
          if(x.y<p.minY){x.y=p.minY;v.y=abs(v.y)*0.35;}
          if(x.y>p.maxY){x.y=p.maxY;v.y=-abs(v.y)*0.35;}
          if(x.z<p.minZ){x.z=p.minZ;v.z=abs(v.z)*0.35;}
          if(x.z>p.maxZ){x.z=p.maxZ;v.z=-abs(v.z)*0.35;}
          if(x.y<p.floorY){x.y=p.floorY;if(v.y<0.0){v.y=abs(v.y)*0.35;}}
          pos[i]=vec4<f32>(x,q); vel[i]=vec4<f32>(v,invM);
        }
      `;
      const particleModule=this.device.createShaderModule({code:wgslParticles});
      this.pipelines.particles=await makeComputePipeline({layout:"auto",compute:{module:particleModule,entryPoint:"main"}});
      this.particleParams=this.device.createBuffer({size:64,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
      this.particleReadbackPos=this.device.createBuffer({size:partBytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
      this.particleReadbackVel=this.device.createBuffer({size:partBytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
      this.gpuParticleCount=0; this.gpuParticleFrame=0; this.gpuParticleActive=false; this.gpuParticleReadbackBusy=false;
      this.gpuParticleExecutionEnabled=false;

      this.prepareGpuParticles=async(count=EMG_MAX_GPU_PARTICLES,seed=0x4d474c)=>{
        if(!this.ready)return false;
        const n=Math.max(1,Math.min(this.maxParticles|0,Math.floor(Number(count)||0)));
        const rng=emgDeterministicRng(seed);
        // Fill in chunks so the 100k-capacity path never requires a giant temporary object array.
        const chunk=8192, pp=new Float32Array(chunk*4), vv=new Float32Array(chunk*4);
        for(let base=0;base<n;base+=chunk){
          const m=Math.min(chunk,n-base);
          for(let j=0;j<m;j++){
            const i=base+j,a=rng()*Math.PI*2,r=.45+2.35*Math.pow(rng(),.7),y=(rng()-.5)*4.0;
            const x=Math.cos(a)*r,z=Math.sin(a)*r,v=.06+.16*rng();
            const o=j*4;pp[o]=x;pp[o+1]=y;pp[o+2]=z;pp[o+3]=(j&1)?-1:1;
            vv[o]=-Math.sin(a)*v;vv[o+1]=(rng()-.5)*.04;vv[o+2]=Math.cos(a)*v;vv[o+3]=1;
          }
          this.device.queue.writeBuffer(this.buffers.partPos,base*16,pp.buffer,0,m*16);
          this.device.queue.writeBuffer(this.buffers.partVel,base*16,vv.buffer,0,m*16);
        }
        this.gpuParticleCount=n;this.gpuParticleFrame=0;this.gpuParticleActive=true;
        this.status=`WebGPU Ready (64³ + ${n.toLocaleString()} particles)`;this._syncHud();
        return true;
      };

      this.getParticleCapacity=()=>this.maxParticles;
      // Safe GPU acceleration mode: GPU particles run as a no-readback shadow compute path.
      // The CPU integrator remains authoritative so WebGPU cannot stall the live simulation.
      this.gpuParticleShadowEnabled=false;
      this.gpuParticleShadowEvery=4;

      this.syncParticlesFromCPU=()=>{
        if(!this.ready||!window.fp3Particles?.length)return false;
        const n=Math.min(window.fp3Particles.length,this.maxParticles);
        this.lastCpuSyncCount=n;
        const pp=new Float32Array(n*4),vv=new Float32Array(n*4);
        for(let i=0;i<n;i++){
          const p=window.fp3Particles[i],m=Math.max(1e-6,Number(p.mass)||1);
          pp[i*4]=Number(p.x)||0;pp[i*4+1]=Number(p.y)||0;pp[i*4+2]=Number(p.z)||0;pp[i*4+3]=Number(p.q)||0;
          vv[i*4]=Number(p.vx)||0;vv[i*4+1]=Number(p.vy)||0;vv[i*4+2]=Number(p.vz)||0;vv[i*4+3]=1/m;
        }
        this.device.queue.writeBuffer(this.buffers.partPos,0,pp);
        this.device.queue.writeBuffer(this.buffers.partVel,0,vv);
        this.gpuParticleCount=n;this.gpuParticleActive=true;return true;
      };
      this.stepGpuParticles=(dt)=>{
        if(!this.ready||!this.gpuParticleActive||!this.gpuParticleCount)return false;
        const mode=typeof fp3Mode==='function'?fp3Mode():"agent";
        const damping=mode==="agent"?.52:mode==="probe"?.18:.36;
        const coupling=typeof fp3Couple==='function'?fp3Couple():1;
        const floorY=typeof fp3FloorBoundary==='function'?fp3FloorBoundary().localY:-2.20;
        this.device.queue.writeBuffer(this.particleParams,0,new Float32Array([this.gridN,this.gpuParticleCount,0,0,dt,coupling,damping,1,-3.15,3.15,-2.25,2.25,-3.15,3.15,floorY,0]));
        const e=this.device.createCommandEncoder(),pass=e.beginComputePass();
        pass.setPipeline(this.pipelines.particles);
        pass.setBindGroup(0,this.device.createBindGroup({layout:this.pipelines.particles.getBindGroupLayout(0),entries:[
          {binding:0,resource:{buffer:this.particleParams}},{binding:1,resource:{buffer:this.buffers.partPos}},
          {binding:2,resource:{buffer:this.buffers.partVel}},{binding:3,resource:{buffer:this.buffers.pdePing}},
          {binding:4,resource:{buffer:this.buffers.solField}},{binding:5,resource:{buffer:this.buffers.irrField}}
        ]}));
        pass.dispatchWorkgroups(Math.ceil(this.gpuParticleCount/128));pass.end();
        this.gpuParticleFrame++;
        if((this.gpuParticleReadbackEvery|0)>0 && this.gpuParticleFrame%(this.gpuParticleReadbackEvery|0)===0){
          e.copyBufferToBuffer(this.buffers.partPos,0,this.particleReadbackPos,0,this.gpuParticleCount*16);
          e.copyBufferToBuffer(this.buffers.partVel,0,this.particleReadbackVel,0,this.gpuParticleCount*16);
        }
        this.device.queue.submit([e.finish()]);return true;
      };
      this.pullParticleMirror=async()=>{
        if(!this.ready||!this.gpuParticleActive||this.gpuParticleReadbackBusy||(this.gpuParticleReadbackEvery|0)<=0||this.gpuParticleFrame%(this.gpuParticleReadbackEvery|0)!==0)return false;
        this.gpuParticleReadbackBusy=true;
        try{
          await Promise.all([this.particleReadbackPos.mapAsync(GPUMapMode.READ),this.particleReadbackVel.mapAsync(GPUMapMode.READ)]);
          const pp=new Float32Array(this.particleReadbackPos.getMappedRange().slice(0));
          const vv=new Float32Array(this.particleReadbackVel.getMappedRange().slice(0));
          this.particleReadbackPos.unmap();this.particleReadbackVel.unmap();
          const n=Math.min(this.gpuParticleCount,window.fp3Particles?.length||0);
          for(let i=0;i<n;i++){const p=window.fp3Particles[i];p.x=pp[i*4];p.y=pp[i*4+1];p.z=pp[i*4+2];p.vx=vv[i*4];p.vy=vv[i*4+1];p.vz=vv[i*4+2];}
          return true;
        }catch(_){return false;} finally { this.gpuParticleReadbackBusy=false; }
      };

      const wgslScale=/* wgsl */ `
        struct P { factor:f32, _a:f32, _b:f32, _c:f32 };
        @group(0) @binding(0) var<uniform> p:P;
        @group(0) @binding(1) var<storage,read> src:array<vec2<f32>>;
        @group(0) @binding(2) var<storage,read_write> dst:array<vec2<f32>>;
        @compute @workgroup_size(4,4,4)
        fn main(@builtin(global_invocation_id) g:vec3<u32>){let N=64u;if(g.x>=N||g.y>=N||g.z>=N){return;}let id=(g.z*N+g.y)*N+g.x;dst[id]=src[id]*p.factor;}
      `;
      const scaleModule=this.device.createShaderModule({code:wgslScale});
      this.pipelines.scale=await makeComputePipeline({layout:"auto",compute:{module:scaleModule,entryPoint:"main"}});
      this.fftParams=this.device.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
      this.hodgeParams=this.device.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
      this.scaleParams=this.device.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});

      const fftOne=async(srcName,dstName,inverse=false)=>{
        const N=this.gridN, srcBuf=this.buffers[srcName], dstBuf=this.buffers[dstName];
        const enc=this.device.createCommandEncoder();
        enc.copyBufferToBuffer(srcBuf,0,this.buffers.fftPing,0,fieldBytes);
        this.device.queue.submit([enc.finish()]);
        let ping="fftPing", pong="fftPong";
        for(const axis of [0,1,2]){
          for(let L=1;L<N;L<<=1){
            this.device.queue.writeBuffer(this.fftParams,0,new Uint32Array([N,L,axis,inverse?1:0]));
            const e=this.device.createCommandEncoder(); const pass=e.beginComputePass();
            pass.setPipeline(this.pipelines.stockham);
            pass.setBindGroup(0,this.device.createBindGroup({layout:this.pipelines.stockham.getBindGroupLayout(0),entries:[
              {binding:0,resource:{buffer:this.fftParams}},{binding:1,resource:{buffer:this.buffers[ping]}},{binding:2,resource:{buffer:this.buffers[pong]}}
            ]}));
            pass.dispatchWorkgroups(Math.ceil((N>>1)/64),N*N,1);pass.end();this.device.queue.submit([e.finish()]);
            [ping,pong]=[pong,ping];
          }
        }
        const e=this.device.createCommandEncoder();e.copyBufferToBuffer(this.buffers[ping],0,dstBuf,0,fieldBytes);this.device.queue.submit([e.finish()]);
      };
      this.webgpuHodge3D=async(mode=0)=>{
        if(!this.ready)return false;
        // Phase 3B/3C pipeline is installed and callable; particle physics remains on CPU.
        // Inputs are expected in hodgeX/Y/Z as complex field components.
        const runComponent=async(srcName,dstName)=>fftOne(srcName,dstName,false);
        await runComponent("hodgeX","hodgeX");await runComponent("hodgeY","hodgeY");await runComponent("hodgeZ","hodgeZ");
        this.device.queue.writeBuffer(this.hodgeParams,0,new Uint32Array([this.gridN,mode,0,0]));
        const e=this.device.createCommandEncoder();const pass=e.beginComputePass();pass.setPipeline(this.pipelines.hodge);
        pass.setBindGroup(0,this.device.createBindGroup({layout:this.pipelines.hodge.getBindGroupLayout(0),entries:[
          {binding:0,resource:{buffer:this.hodgeParams}},{binding:1,resource:{buffer:this.buffers.hodgeX}},{binding:2,resource:{buffer:this.buffers.hodgeY}},{binding:3,resource:{buffer:this.buffers.hodgeZ}},
          {binding:4,resource:{buffer:this.buffers.projX}},{binding:5,resource:{buffer:this.buffers.projY}},{binding:6,resource:{buffer:this.buffers.projZ}}
        ]}));pass.dispatchWorkgroups(16,16,16);pass.end();this.device.queue.submit([e.finish()]);
        // Inverse-transform the projected vector field. Each 1D inverse is unnormalised;
        // the final 3D scale is therefore 1/N^3 = 1/262144 for N=64.
        const inverseAndScale=async(srcName,dstName)=>{
          await fftOne(srcName,dstName,true);
          this.device.queue.writeBuffer(this.scaleParams,0,new Float32Array([1/(this.gridN*this.gridN*this.gridN),0,0,0]));
          const se=this.device.createCommandEncoder();const sp=se.beginComputePass();sp.setPipeline(this.pipelines.scale);
          sp.setBindGroup(0,this.device.createBindGroup({layout:this.pipelines.scale.getBindGroupLayout(0),entries:[
            {binding:0,resource:{buffer:this.scaleParams}},{binding:1,resource:{buffer:this.buffers[dstName]}},{binding:2,resource:{buffer:this.buffers.work}}
          ]}));sp.dispatchWorkgroups(16,16,16);sp.end();
          se.copyBufferToBuffer(this.buffers.work,0,this.buffers[dstName],0,fieldBytes);this.device.queue.submit([se.finish()]);
        };
        const prefix=mode===0?"gpuSol":"gpuIrr";
        await inverseAndScale("projX",prefix+"X");await inverseAndScale("projY",prefix+"Y");await inverseAndScale("projZ",prefix+"Z");
        return true;
      };
      this.ready = true;
      this.status = `WebGPU Ready (64³ + 100k)`;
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
    if (el && this.ready) el.textContent = "WebGL2 + WebGPU 64³";
    const cap = document.getElementById("mFp3GpuParticles");
    if(cap) cap.textContent = `${this.maxParticles.toLocaleString()} compute capacity · ${this.gpuParticleActive ? this.gpuParticleCount.toLocaleString()+" active" : "inactive"} · analytics ${Math.min(fp3Num(),FP3_MAX_PARTICLES).toLocaleString()}`;
  }
}

window.emgWebGPU = new EMGWebGPUComputeEngine();
window.emgWebGPU.gpuParticleExecutionEnabled = false;
window.emgWebGPU.gpuParticleReadbackEvery = 0;
window.emgWebGPU.gpuParticleStepEvery = 2;
window.emgWebGPU.gpuParticleAccum = 0;
window.emgWebGPU.gpuParticlePreparing = false;
window.emgWebGPU.gpuHodgeEnabled = false;
window.emgWebGPU.gpuParticleShadowEnabled = false;
window.emgWebGPU.gpuParticleShadowEvery = 4;
window.emgInitWebGPU = async function(){
  if(window.emgWebGPU.ready) return true;
  const ok = await window.emgWebGPU.init();
  if(ok){ window.emgWebGPU.gpuParticleExecutionEnabled = false; window.emgWebGPU.status = "WebGPU ready · compute opt-in"; window.emgWebGPU._syncHud(); }
  return !!ok;
};
window.emgWebGpuLiveBridge = {
  consumerAttached:false,
  async enableLive100kBenchmark(){
    const ok = await window.emgInitWebGPU();
    if(!ok) return false;
    window.emgWebGPU.gpuParticleExecutionEnabled = true;
    const n = fp3GpuRequestedCount();
    await window.emgWebGPU.prepareGpuParticles(n,0x4d474c);
    this.consumerAttached = true;
    window.emgWebGPU.status = `WebGPU benchmark · ${n.toLocaleString()} compute particles · presentation bridge not live`;
    window.emgWebGPU._syncHud();
    return true;
  },
  disable(){ if(window.emgWebGPU) window.emgWebGPU.gpuParticleExecutionEnabled=false; this.consumerAttached=false; }
};
window.EMGPrepareGpuParticles=(count=emgRecommendedGpuParticles(),seed=0x4d474c)=>window.emgWebGPU.prepareGpuParticles(Math.min(count,EMG_MAX_GPU_PARTICLES),seed);
window.EMGGpuRecommendedCount=emgRecommendedGpuParticles;
window.EMGGpuParticleLimit=EMG_MAX_GPU_PARTICLES;


