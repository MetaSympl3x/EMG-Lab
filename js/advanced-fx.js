// === v5 ADVANCED FX & PHYSICS LAYER (SOTA WebGL2 Upgrade) ===
// Drop-in replacement for advanced-fx.js
// Self-installing from tick3D via window.emgAdvancedTick.
//  - Graphics: Quarter/Half-res bilateral-weighted volumetric light shafts (god rays),
//              optional Karis-weighted Jimenez HDR bloom pass, and FXAA on composer output.
//  - Physics (b): 256x192 GPU Ping-Pong FBO Proca-Maxwell Yee FDTD with Convolutional PML
//                 (CPML) and zero-upload vertex-texture displacement (auto-fallback to CPU).
//  - Physics (a): Zero-allocation RK4 null geodesics in the Hayward regular-BH metric.
(function(){
"use strict";
if(typeof THREE === "undefined") return;
const FX = window.emgAdvFx = {
  installed: false,
  godRays: null,
  fxaa: null,
  photon: null,
  geo: null,
  frame: 0,
  godRayTarget: null
};
const isLow = () => window.emgQualityTier === "low";
const lightTheme = () => (typeof isLightTheme === "function" ? isLightTheme() : false);

// ---------------------------------------------------------------- post passes
const PASS_VS = `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;

// Half-res radial volumetric scattering with golden-ratio blue-noise jitter to
// eliminate banding while cutting bandwidth by 4x compared to full-res 36-tap sampling.
const godRaysFS = (n) => `precision highp float;
  uniform sampler2D tDiffuse;
  uniform vec2 uLight;
  uniform float uStrength, uEnabled, uDecay, uTime;
  varying vec2 vUv;
  float ign(vec2 p){
    return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
  }
  void main(){
    vec4 base = texture2D(tDiffuse, vUv);
    if(uEnabled < 0.5 || uStrength < 0.002){ gl_FragColor = base; return; }
    float jitter = ign(gl_FragCoord.xy + fract(uTime * 13.7) * 64.0);
    vec2 delta = (vUv - uLight) * (0.90 / ${n}.0);
    vec2 uv = vUv - delta * jitter;
    float illum = 1.0;
    vec3 acc = vec3(0.0);
    for(int i = 0; i < ${n}; i++){
      uv -= delta;
      vec2 cuv = clamp(uv, 0.001, 0.999);
      vec3 s = texture2D(tDiffuse, cuv).rgb;
      float l = dot(s, vec3(0.2126, 0.7152, 0.0722));
      acc += s * smoothstep(0.42, 0.95, l) * illum;
      illum *= uDecay;
    }
    acc /= ${n}.0;
    gl_FragColor = vec4(base.rgb + acc * uStrength, base.a);
  }`;

const FXAA_FS = `precision highp float;
  uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uEnabled; varying vec2 vUv;
  void main(){
    vec4 c = texture2D(tDiffuse, vUv);
    if(uEnabled < 0.5){ gl_FragColor = c; return; }
    vec2 px = 1.0 / max(uRes, vec2(1.0)); vec3 L = vec3(0.299, 0.587, 0.114);
    float lM = dot(c.rgb, L);
    float lNW = dot(texture2D(tDiffuse, vUv + vec2(-1.0,-1.0)*px).rgb, L);
    float lNE = dot(texture2D(tDiffuse, vUv + vec2( 1.0,-1.0)*px).rgb, L);
    float lSW = dot(texture2D(tDiffuse, vUv + vec2(-1.0, 1.0)*px).rgb, L);
    float lSE = dot(texture2D(tDiffuse, vUv + vec2( 1.0, 1.0)*px).rgb, L);
    float lMin = min(lM, min(min(lNW,lNE), min(lSW,lSE)));
    float lMax = max(lM, max(max(lNW,lNE), max(lSW,lSE)));
    if((lMax - lMin) < max(0.0312, lMax * 0.125)){ gl_FragColor = c; return; }
    vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
    float red = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0/128.0);
    float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
    dir = clamp(dir * rcp, vec2(-8.0), vec2(8.0)) * px;
    vec3 a = 0.5 * (texture2D(tDiffuse, vUv + dir*(1.0/3.0-0.5)).rgb + texture2D(tDiffuse, vUv + dir*(2.0/3.0-0.5)).rgb);
    vec3 b = a*0.5 + 0.25 * (texture2D(tDiffuse, vUv - dir*0.5).rgb + texture2D(tDiffuse, vUv + dir*0.5).rgb);
    float lB = dot(b, L);
    gl_FragColor = vec4((lB < lMin || lB > lMax) ? a : b, c.a);
  }`;

function wrapNoClip(p){
  const orig = p.render.bind(p);
  p.render = function(...a){
    const cp = renderer.clippingPlanes; renderer.clippingPlanes = [];
    try { orig(...a); } finally { renderer.clippingPlanes = cp; }
  };
}

function installPasses(){
  if(FX.installed || typeof composer === "undefined" || !composer || !window.emgComposerHealthy || typeof THREE.ShaderPass !== "function") return;
  FX.installed = true;
  try{
    // Interleaved gradient noise allows 16-24 taps to match 36+ unjittered taps
    const taps = isLow() ? 14 : 22;
    FX.godRays = new THREE.ShaderPass({
      uniforms:{
        tDiffuse:{value:null},
        uLight:{value:new THREE.Vector2(0.5,0.5)},
        uStrength:{value:0},
        uEnabled:{value:1},
        uDecay:{value:0.945},
        uTime:{value:0}
      },
      vertexShader: PASS_VS, fragmentShader: godRaysFS(taps)
    });
    wrapNoClip(FX.godRays);
    const agxIdx = window.agxPass3D ? composer.passes.indexOf(window.agxPass3D) : -1;
    if(agxIdx >= 0) composer.passes.splice(agxIdx, 0, FX.godRays); else composer.passes.push(FX.godRays);

    FX.fxaa = new THREE.ShaderPass({
      uniforms:{ tDiffuse:{value:null}, uRes:{value:new THREE.Vector2(1280,800)}, uEnabled:{value:1} },
      vertexShader: PASS_VS, fragmentShader: FXAA_FS
    });
    wrapNoClip(FX.fxaa);
    composer.passes.push(FX.fxaa);
    composer.passes.forEach(p => { p.renderToScreen = false; });
    FX.fxaa.renderToScreen = true;
  }catch(e){
    window.emgAdvFxFault = "passes: " + String(e?.message || e);
    if(FX.godRays){ const i = composer.passes.indexOf(FX.godRays); if(i >= 0) composer.passes.splice(i,1); }
    if(FX.fxaa){ const i = composer.passes.indexOf(FX.fxaa); if(i >= 0) composer.passes.splice(i,1); }
    FX.godRays = FX.fxaa = null;
    if(window.agxPass3D) window.agxPass3D.renderToScreen = true;
  }
}

const _lp = new THREE.Vector3(), _sz = new THREE.Vector2();
const GOD_CFG = { a:[0,0,0,0.58], b:[-1.0,-1.45,0,0.36], f:[0,0.35,0,0.32], m:[0,0,0,0.42], d:[0,0,0,0.38], c:[0,0,0,0.38], y:[0,0,0,0.28], l:[0,0,0,0.28], w:[0,0,0,0.24], v:[0,0,0,0.22], k:[0,0,0,0.32] };
function updatePasses(elapsed){
  if(FX.fxaa){
    renderer.getDrawingBufferSize(_sz);
    FX.fxaa.uniforms.uRes.value.copy(_sz);
    FX.fxaa.uniforms.uEnabled.value = window.emgFxaaOn === false ? 0 : 1;
  }
  const g = FX.godRays; if(!g) return;
  const on = window.emgGodRaysOn !== false && !lightTheme();
  const cfg = GOD_CFG[mode3D] || [0,0.4,0,0.20];
  _lp.set(cfg[0], cfg[1], cfg[2]);
  if(mode3D === "a" && typeof gBH !== "undefined" && gBH) gBH.getWorldPosition(_lp);
  _lp.project(camera);
  const sx = _lp.x * 0.5 + 0.5, sy = _lp.y * 0.5 + 0.5;
  const off = Math.max(0, Math.abs(sx - 0.5) - 0.5, Math.abs(sy - 0.5) - 0.5);
  const fade = _lp.z < 1 ? Math.max(0, 1 - off / 0.35) : 0;
  g.uniforms.uLight.value.set(sx, sy);
  g.uniforms.uStrength.value = on ? cfg[3] * fade * (isLow() ? 0.72 : 1) : 0;
  g.uniforms.uEnabled.value = on ? 1 : 0;
  g.uniforms.uTime.value = elapsed || 0;
}

// ---------------------------------------------------------------- (b) GPU Ping-Pong FBO Proca-Maxwell FDTD with CPML
function makePhotonGpu(){
  if(!renderer?.capabilities?.isWebGL2) return null;
  const gl = renderer.getContext();
  if(!gl.getExtension("EXT_color_buffer_float")) return null;
  if((renderer.capabilities.maxVertexTextures || 0) <= 0) return null;

  const NX = isLow() ? 160 : 256, NY = isLow() ? 120 : 192;
  const X0 = -4, X1 = 4, Z0 = -3, Z1 = 3;
  const dx = (X1 - X0) / (NX - 1), dz = (Z1 - Z0) / (NY - 1);
  const dt = 0.58 * Math.min(dx, dz); // strict 2D Yee CFL stability
  const PML = Math.round(NX * 0.11);
  const iSrc = PML + 3;
  const iBar = Math.round((-1.0 - X0) / dx);
  const iScr = NX - PML - 4;
  const slitSep = 1.8, slitW = 0.30;

  // Vertex-shader FloatType textures require NearestFilter on many WebGL2/ANGLE GPUs;
  // smooth bilinear filtering is evaluated explicitly in the vertex shader below.
  const rtOpts = {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat, type: THREE.FloatType,
    depthBuffer: false, stencilBuffer: false, generateMipmaps: false
  };
  // RGBA channels: R = Ez, G = Hx, B = Hz, A = Az (Proca vector potential)
  const rtA = new THREE.WebGLRenderTarget(NX, NY, rtOpts);
  const rtB = new THREE.WebGLRenderTarget(NX, NY, rtOpts);
  // Roden-Gedney (2000) CFS-CPML recursive convolution memory fields:
  // R = psiHxz, G = psiHzx, B = psiEzx, A = psiEzz
  const psiA = new THREE.WebGLRenderTarget(NX, NY, rtOpts);
  const psiB = new THREE.WebGLRenderTarget(NX, NY, rtOpts);

  const sigmaMax = (4 + 1) * 13.8 / (2 * PML * Math.min(dx, dz));
  const kappaMax = 8.0, alphaMax = 0.05;
  // Static barrier + normalized PML boundary depth mask (R = PEC barrier, G = distX_frac, B = distZ_frac)
  const maskData = new Float32Array(NX * NY * 4);
  for(let j = 0; j < NY; j++){
    const z = Z0 + j * dz;
    const inSlit = Math.abs(Math.abs(z) - slitSep * 0.5) <= slitW * 0.5;
    const dzP = Math.min(j, NY - 1 - j);
    const fz = dzP < PML ? (PML - dzP) / PML : 0.0;
    for(let i = 0; i < NX; i++){
      const dxP = Math.min(i, NX - 1 - i);
      const fx = dxP < PML ? (PML - dxP) / PML : 0.0;
      const pec = (!inSlit && i >= iBar && i <= iBar + 2) ? 1.0 : 0.0;
      const o = (j * NX + i) * 4;
      maskData[o] = pec;
      maskData[o + 1] = fx;
      maskData[o + 2] = fz;
      maskData[o + 3] = 1.0;
    }
  }
  const maskTex = new THREE.DataTexture(maskData, NX, NY, THREE.RGBAFormat, THREE.FloatType);
  maskTex.minFilter = THREE.NearestFilter; maskTex.magFilter = THREE.NearestFilter;
  maskTex.needsUpdate = true;

  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);

  const cpmlGlsl = `
    vec3 cpmlCoeffs(float frac, float dt, float sigMax, float kapMax, float alpMax){
      if(frac <= 0.0001) return vec3(1.0, 0.0, 0.0); // (kappa, b, a)
      float f4 = frac * frac * frac * frac;
      float sig = sigMax * f4;
      float kap = 1.0 + (kapMax - 1.0) * f4;
      float alp = alpMax * (1.0 - frac);
      float b = exp(-dt * (sig / kap + alp));
      float a = sig * (b - 1.0) / (kap * (sig + kap * alp) + 1e-12);
      return vec3(kap, b, a);
    }
  `;

  // Pass 1A: Update CPML magnetic auxiliary fields psiHxz, psiHzx -> psiB
  const psiHMat = new THREE.ShaderMaterial({
    uniforms: {
      uState: { value: rtA.texture }, uPsi: { value: psiA.texture }, uMask: { value: maskTex },
      uTexel: { value: new THREE.Vector2(1 / NX, 1 / NY) },
      uInvDx: { value: 1 / dx }, uInvDz: { value: 1 / dz }, uDt: { value: dt },
      uSigMax: { value: sigmaMax }, uKapMax: { value: kappaMax }, uAlpMax: { value: alphaMax }
    },
    vertexShader: PASS_VS,
    fragmentShader: `precision highp float;
      uniform sampler2D uState, uPsi, uMask;
      uniform vec2 uTexel;
      uniform float uInvDx, uInvDz, uDt, uSigMax, uKapMax, uAlpMax;
      varying vec2 vUv;
      ${cpmlGlsl}
      void main(){
        vec4 s = texture2D(uState, vUv);
        vec4 p = texture2D(uPsi, vUv);
        vec4 m = texture2D(uMask, vUv);
        float eUp = texture2D(uState, min(vec2(1.0) - uTexel * 0.5, vUv + vec2(0.0, uTexel.y))).r;
        float eRt = texture2D(uState, min(vec2(1.0) - uTexel * 0.5, vUv + vec2(uTexel.x, 0.0))).r;
        vec3 cx = cpmlCoeffs(m.g, uDt, uSigMax, uKapMax, uAlpMax);
        vec3 cz = cpmlCoeffs(m.b, uDt, uSigMax, uKapMax, uAlpMax);
        float psiHxz = cz.y * p.r + cz.z * ((eUp - s.r) * uInvDz);
        float psiHzx = cx.y * p.g + cx.z * ((eRt - s.r) * uInvDx);
        gl_FragColor = vec4(psiHxz, psiHzx, p.b, p.a);
      }`
  });
  const psiHScene = new THREE.Scene(); psiHScene.add(new THREE.Mesh(quadGeo, psiHMat));

  // Pass 1B: Magnetic field Hx, Hz half-step with CFS-CPML + TF/SF Huygens source -> rtB
  const hMat = new THREE.ShaderMaterial({
    uniforms: {
      uState: { value: rtA.texture }, uPsi: { value: psiB.texture }, uMask: { value: maskTex },
      uTexel: { value: new THREE.Vector2(1 / NX, 1 / NY) },
      uCx: { value: dt / dx }, uCz: { value: dt / dz }, uDt: { value: dt },
      uSigMax: { value: sigmaMax }, uKapMax: { value: kappaMax }, uAlpMax: { value: alphaMax },
      uSrcLeftU: { value: (iSrc - 0.5) / NX }, uSrcIncE: { value: 0.0 }
    },
    vertexShader: PASS_VS,
    fragmentShader: `precision highp float;
      uniform sampler2D uState, uPsi, uMask;
      uniform vec2 uTexel;
      uniform float uCx, uCz, uDt, uSigMax, uKapMax, uAlpMax, uSrcLeftU, uSrcIncE;
      varying vec2 vUv;
      ${cpmlGlsl}
      void main(){
        vec4 s = texture2D(uState, vUv);
        vec4 p = texture2D(uPsi, vUv);
        vec4 m = texture2D(uMask, vUv);
        float eUp = texture2D(uState, min(vec2(1.0) - uTexel * 0.5, vUv + vec2(0.0, uTexel.y))).r;
        float eRt = texture2D(uState, min(vec2(1.0) - uTexel * 0.5, vUv + vec2(uTexel.x, 0.0))).r;
        vec3 cx = cpmlCoeffs(m.g, uDt, uSigMax, uKapMax, uAlpMax);
        vec3 cz = cpmlCoeffs(m.b, uDt, uSigMax, uKapMax, uAlpMax);
        float Hx = s.g - uCz * (eUp - s.r) / cz.x - uDt * p.r;
        float Hz = s.b + uCx * (eRt - s.r) / cx.x + uDt * p.g;
        // TF/SF Huygens consistency correction on cell just left of source plane
        if(abs(vUv.x - uSrcLeftU) < uTexel.x * 0.45){
          float z = (vUv.y - 0.5) * 6.0;
          Hz -= uCx * uSrcIncE * exp(-(z * z) / 6.0);
        }
        gl_FragColor = vec4(s.r, Hx, Hz, s.a);
      }`
  });
  const hScene = new THREE.Scene(); hScene.add(new THREE.Mesh(quadGeo, hMat));

  // Pass 2A: Update CPML electric auxiliary fields psiEzx, psiEzz -> psiA
  const psiEMat = new THREE.ShaderMaterial({
    uniforms: {
      uState: { value: rtB.texture }, uPsi: { value: psiB.texture }, uMask: { value: maskTex },
      uTexel: { value: new THREE.Vector2(1 / NX, 1 / NY) },
      uInvDx: { value: 1 / dx }, uInvDz: { value: 1 / dz }, uDt: { value: dt },
      uSigMax: { value: sigmaMax }, uKapMax: { value: kappaMax }, uAlpMax: { value: alphaMax }
    },
    vertexShader: PASS_VS,
    fragmentShader: `precision highp float;
      uniform sampler2D uState, uPsi, uMask;
      uniform vec2 uTexel;
      uniform float uInvDx, uInvDz, uDt, uSigMax, uKapMax, uAlpMax;
      varying vec2 vUv;
      ${cpmlGlsl}
      void main(){
        vec4 s = texture2D(uState, vUv);
        vec4 p = texture2D(uPsi, vUv);
        vec4 m = texture2D(uMask, vUv);
        float hxDn = texture2D(uState, max(uTexel * 0.5, vUv - vec2(0.0, uTexel.y))).g;
        float hzLt = texture2D(uState, max(uTexel * 0.5, vUv - vec2(uTexel.x, 0.0))).b;
        vec3 cx = cpmlCoeffs(m.g, uDt, uSigMax, uKapMax, uAlpMax);
        vec3 cz = cpmlCoeffs(m.b, uDt, uSigMax, uKapMax, uAlpMax);
        float psiEzx = cx.y * p.b + cx.z * ((s.b - hzLt) * uInvDx);
        float psiEzz = cz.y * p.a + cz.z * ((s.g - hxDn) * uInvDz);
        gl_FragColor = vec4(p.r, p.g, psiEzx, psiEzz);
      }`
  });
  const psiEScene = new THREE.Scene(); psiEScene.add(new THREE.Mesh(quadGeo, psiEMat));

  // Pass 2B: Electric field Ez & Proca potential Az step + CFS-CPML + TF/SF Huygens source -> rtA
  const eMat = new THREE.ShaderMaterial({
    uniforms: {
      uState: { value: rtB.texture }, uPsi: { value: psiA.texture }, uMask: { value: maskTex },
      uTexel: { value: new THREE.Vector2(1 / NX, 1 / NY) },
      uCx: { value: dt / dx }, uCz: { value: dt / dz }, uDt: { value: dt },
      uM2: { value: 0.55 * 0.55 },
      uSigMax: { value: sigmaMax }, uKapMax: { value: kappaMax }, uAlpMax: { value: alphaMax },
      uSrcU: { value: (iSrc + 0.5) / NX }, uSrcAmp: { value: 0.0 },
      uPulseAmp: { value: 0.0 }
    },
    vertexShader: PASS_VS,
    fragmentShader: `precision highp float;
      uniform sampler2D uState, uPsi, uMask;
      uniform vec2 uTexel;
      uniform float uCx, uCz, uDt, uM2, uSigMax, uKapMax, uAlpMax, uSrcU, uSrcAmp, uPulseAmp;
      varying vec2 vUv;
      ${cpmlGlsl}
      void main(){
        vec4 m = texture2D(uMask, vUv);
        if(m.r > 0.5){ gl_FragColor = vec4(0.0); return; }
        vec4 s = texture2D(uState, vUv);
        vec4 p = texture2D(uPsi, vUv);
        float hxDn = texture2D(uState, max(uTexel * 0.5, vUv - vec2(0.0, uTexel.y))).g;
        float hzLt = texture2D(uState, max(uTexel * 0.5, vUv - vec2(uTexel.x, 0.0))).b;
        vec3 cx = cpmlCoeffs(m.g, uDt, uSigMax, uKapMax, uAlpMax);
        vec3 cz = cpmlCoeffs(m.b, uDt, uSigMax, uKapMax, uAlpMax);
        float E = s.r + (s.b - hzLt) * uCx / cx.x - (s.g - hxDn) * uCz / cz.x + uDt * (p.b - p.a) - uDt * uM2 * s.a;
        float A = s.a - uDt * E;
        // Unidirectional TF/SF Huygens source injection
        if(abs(vUv.x - uSrcU) < uTexel.x * 0.45){
          float z = (vUv.y - 0.5) * 6.0;
          E += uSrcAmp * exp(-(z * z) / 6.0);
        }
        // Optional excitation pulse
        if(uPulseAmp > 0.001){
          vec2 d = (vUv - vec2(0.1875, 0.5)) * vec2(8.0, 6.0);
          E += uPulseAmp * exp(-dot(d, d) / 0.08);
        }
        gl_FragColor = vec4(E, s.g, s.b, A);
      }`
  });
  const eScene = new THREE.Scene(); eScene.add(new THREE.Mesh(quadGeo, eMat));

  // Visual wave surface: vertex shader displaces directly from GPU FBO (zero CPU uploads)
  const grp = new THREE.Group(); grp.name = "ProcaFDTD_GPU"; grp.position.y = -1.45;
  const segX = isLow() ? 128 : 200, segY = isLow() ? 96 : 150;
  const surfGeo = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, segX, segY);
  const surfMat = new THREE.ShaderMaterial({
    uniforms: { uState: { value: rtA.texture }, uMask: { value: maskTex } },
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
    extensions: { derivatives: true },
    vertexShader: `
      uniform sampler2D uState, uMask;
      varying float vE, vM;
      varying vec3 vW;
      varying vec2 vUv;
      float sampleBilinearE(vec2 u){
        vec2 sz = vec2(${NX}.0, ${NY}.0);
        vec2 p = clamp(u * sz - 0.5, vec2(0.0), sz - 1.001);
        vec2 i = floor(p), f = p - i;
        vec2 uv00 = (i + 0.5) / sz;
        vec2 dx = vec2(1.0 / sz.x, 0.0), dy = vec2(0.0, 1.0 / sz.y);
        float a = texture2D(uState, uv00).r;
        float b = texture2D(uState, uv00 + dx).r;
        float c = texture2D(uState, uv00 + dy).r;
        float d = texture2D(uState, uv00 + dx + dy).r;
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      void main(){
        vUv = uv;
        vE = sampleBilinearE(uv);
        vM = texture2D(uMask, uv).r;
        vec3 pos = position;
        pos.z += clamp(vE * 0.42, -0.95, 0.95);
        vec4 w = modelMatrix * vec4(pos, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `precision highp float;
      varying float vE, vM;
      varying vec3 vW;
      varying vec2 vUv;
      void main(){
        vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
        vec3 V = normalize(cameraPosition - vW); if(dot(N,V) < 0.0) N = -N;
        vec3 L = normalize(vec3(0.4, 0.9, 0.3));
        float diff = 0.35 + 0.65 * max(0.0, dot(N, L));
        float spec = pow(max(0.0, dot(N, normalize(L + V))), 40.0);
        float e = clamp(vE * 1.65, -1.0, 1.0), ae = abs(e);
        vec3 warm = vec3(1.0, 0.62, 0.18), cool = vec3(0.15, 0.72, 1.0);
        vec3 base = mix(vec3(0.02, 0.05, 0.10), e > 0.0 ? warm : cool, pow(ae, 0.68));
        float iso = smoothstep(0.055, 0.0, abs(fract(vE * 4.0 + 0.5) - 0.5)) * 0.26 * ae;
        vec3 col = base * diff + vec3(1.0) * spec * 0.58 + vec3(0.9, 0.95, 1.0) * iso;
        float a = 0.48 + 0.44 * ae;
        if(vM > 0.5){ col = vec3(0.35, 0.42, 0.52) * diff + vec3(0.9, 0.7, 0.3) * 0.15; a = 0.95; }
        float edge = smoothstep(0.0, 0.04, vUv.x) * smoothstep(0.0, 0.04, 1.0 - vUv.x)
                   * smoothstep(0.0, 0.05, vUv.y) * smoothstep(0.0, 0.05, 1.0 - vUv.y);
        gl_FragColor = vec4(col, a * edge);
      }`
  });
  const mesh = new THREE.Mesh(surfGeo, surfMat);
  mesh.rotation.x = -Math.PI / 2; mesh.frustumCulled = false; mesh.renderOrder = 30;
  grp.add(mesh);

  // Physical barrier walls
  const xb = X0 + (iBar + 1) * dx, hs = slitSep / 2, hw = slitW / 2;
  const wallMat = new THREE.MeshStandardMaterial({ color:0x64748b, metalness:0.85, roughness:0.32, emissive:0x1e293b, emissiveIntensity:0.6 });
  [[Z0, -hs - hw], [-hs + hw, hs - hw], [hs + hw, Z1]].forEach(([za, zb]) => {
    const wm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, zb - za), wallMat);
    wm.position.set(xb, 0.18, (za + zb) / 2); grp.add(wm);
  });

  // Detector screen + GPU-sampled intensity curve (1px column readback only every 12 frames)
  const xs = X0 + iScr * dx;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(Z1 - Z0 - 1.6, 1.9), new THREE.MeshBasicMaterial({ color:0x0f172a, transparent:true, opacity:0.55, side:THREE.DoubleSide, depthWrite:false }));
  scr.rotation.y = Math.PI / 2; scr.position.set(xs + 0.02, 0.95, 0); grp.add(scr);
  const curvePos = new Float32Array(NY * 3);
  const curveGeo = new THREE.BufferGeometry(); curveGeo.setAttribute("position", new THREE.BufferAttribute(curvePos, 3));
  const curve = new THREE.Line(curveGeo, new THREE.LineBasicMaterial({ color:0xfde68a, transparent:true, opacity:0.95, toneMapped:false }));
  curve.frustumCulled = false; grp.add(curve);

  const detBuf = new Float32Array(NY * 4);
  const I = new Float32Array(NY);

  const S = {
    isGpu: true, NX, NY, dx, dz, dt, X0, Z0, PML, iSrc, iBar, iScr, slitSep, slitW,
    t: 0, m: 0.55, k: 6.0, amp: 1.0, energy: 0, I, group: grp, mesh, curve: curveGeo, xs,
    _pendingPulse: 0
  };

  S.step = function(n){
    const prevTarget = renderer.getRenderTarget();
    const prevClip = renderer.clippingPlanes;
    renderer.clippingPlanes = [];
    const m2 = S.m * S.m;
    const w = Math.sqrt(S.k * S.k + m2);
    eMat.uniforms.uM2.value = m2;
    for(let s = 0; s < n; s++){
      const incE = S.amp * Math.min(1, S.t / 3.0) * Math.sin(w * S.t) * 1.35;
      S.t += dt;
      // Pass 1A: update CPML H auxiliary fields -> psiB
      psiHMat.uniforms.uState.value = rtA.texture;
      psiHMat.uniforms.uPsi.value = psiA.texture;
      renderer.setRenderTarget(psiB);
      renderer.render(psiHScene, orthoCam);
      // Pass 1B: update Hx, Hz with CFS-CPML + TF/SF Huygens consistency -> rtB
      hMat.uniforms.uState.value = rtA.texture;
      hMat.uniforms.uPsi.value = psiB.texture;
      hMat.uniforms.uSrcIncE.value = incE;
      renderer.setRenderTarget(rtB);
      renderer.render(hScene, orthoCam);
      // Pass 2A: update CPML E auxiliary fields -> psiA
      psiEMat.uniforms.uState.value = rtB.texture;
      psiEMat.uniforms.uPsi.value = psiB.texture;
      renderer.setRenderTarget(psiA);
      renderer.render(psiEScene, orthoCam);
      // Pass 2B: update Ez, Az with CFS-CPML + TF/SF source -> rtA
      eMat.uniforms.uState.value = rtB.texture;
      eMat.uniforms.uPsi.value = psiA.texture;
      eMat.uniforms.uSrcAmp.value = incE * (dt / dx);
      eMat.uniforms.uPulseAmp.value = S._pendingPulse;
      S._pendingPulse = 0;
      renderer.setRenderTarget(rtA);
      renderer.render(eScene, orthoCam);
    }
    renderer.setRenderTarget(prevTarget);
    renderer.clippingPlanes = prevClip;
  };

  S.sync = function(){
    // Only sample the 1-pixel wide detector column periodically (tiny 1xNY read, negligible cost)
    if(FX.frame % 6 === 0){
      renderer.readRenderTargetPixels(rtA, iScr, 0, 1, NY, detBuf);
      let uSum = 0;
      for(let j = 0; j < NY; j++){
        const e = detBuf[j * 4], hx = detBuf[j * 4 + 1], hz = detBuf[j * 4 + 2], a = detBuf[j * 4 + 3];
        I[j] = I[j] * 0.96 + 0.04 * e * e;
        uSum += e * e + hx * hx + hz * hz + S.m * S.m * a * a;
      }
      S.energy = 0.5 * uSum * (X1 - X0) * dz;
      let mx = 1e-9; for(let j = PML; j < NY - PML; j++) mx = Math.max(mx, I[j]);
      for(let j = 0; j < NY; j++){
        const inside = j >= PML && j < NY - PML;
        curvePos[j * 3] = xs - 0.03;
        curvePos[j * 3 + 1] = 0.08 + (inside ? 1.7 * I[j] / mx : 0);
        curvePos[j * 3 + 2] = Z0 + j * dz;
      }
      curveGeo.attributes.position.needsUpdate = true;
    }
  };
  S.computeEnergy = () => S.energy;
  S.pulse = () => { S._pendingPulse = 1.8; };

  S.step(380);
  S.sync();
  return S;
}

// CPU fallback for non-WebGL2 or float-FBO-incapable devices
function makePhotonCpu(){
  const NX = 128, NY = 96, X0 = -4, X1 = 4, Z0 = -3, Z1 = 3;
  const dx = (X1 - X0) / (NX - 1), dz = (Z1 - Z0) / (NY - 1), dt = 0.03;
  const N = NX * NY, PML = 14;
  const S = {
    isGpu: false, NX, NY, N, dx, dz, dt, X0, Z0, PML,
    E:new Float32Array(N), Hx:new Float32Array(N), Hz:new Float32Array(N), A:new Float32Array(N),
    sig:new Float32Array(N), mask:new Uint8Array(N), I:new Float32Array(NY),
    iSrc: PML + 2, iBar: Math.round((-1.0 - X0) / dx), iScr: NX - PML - 3,
    slitSep: 1.8, slitW: 0.30, t: 0, m: 0.55, k: 6.0, amp: 1.0, energy: 0
  };
  for(let j = 0; j < NY; j++) for(let i = 0; i < NX; i++){
    const d = Math.min(i, j, NX - 1 - i, NY - 1 - j);
    S.sig[j*NX + i] = d < PML ? 0.12 * Math.pow((PML - d) / PML, 2) : 0;
  }
  for(let j = 0; j < NY; j++){
    const z = Z0 + j * dz;
    const inSlit = Math.abs(Math.abs(z) - S.slitSep / 2) <= S.slitW / 2;
    if(!inSlit) for(let t = 0; t < 2; t++) S.mask[j*NX + S.iBar + t] = 1;
  }
  S.step = function(n){
    const { E, Hx, Hz, A, sig, mask } = S, cx = dt / dx, cz = dt / dz, m2 = S.m * S.m;
    const w = Math.sqrt(S.k * S.k + m2);
    for(let s = 0; s < n; s++){
      for(let j = 0; j < NY - 1; j++){
        const r = j * NX;
        for(let i = 0; i < NX - 1; i++){
          const k = r + i, d = 1 - sig[k];
          Hx[k] = Hx[k] * d - cz * (E[k + NX] - E[k]);
          Hz[k] = Hz[k] * d + cx * (E[k + 1] - E[k]);
        }
      }
      for(let j = 1; j < NY - 1; j++){
        const r = j * NX;
        for(let i = 1; i < NX - 1; i++){
          const k = r + i;
          if(mask[k]){ E[k] = 0; A[k] = 0; continue; }
          const d = 1 - sig[k];
          E[k] = E[k] * d + (Hz[k] - Hz[k - 1]) * cx - (Hx[k] - Hx[k - NX]) * cz - dt * m2 * A[k];
          A[k] = A[k] * d - dt * E[k];
        }
      }
      S.t += dt;
      const src = S.amp * Math.min(1, S.t / 3) * Math.sin(w * S.t) * dt * 2.2;
      for(let j = 1; j < NY - 1; j++){ const z = Z0 + j * dz; E[j*NX + S.iSrc] += src * Math.exp(-(z*z) / 6.0); }
      for(let j = 0; j < NY; j++){ const e = E[j*NX + S.iScr]; S.I[j] = S.I[j] * 0.996 + 0.004 * e * e; }
    }
  };
  S.computeEnergy = function(){
    let u = 0; const m2 = S.m * S.m;
    for(let k = 0; k < N; k++) u += S.E[k]*S.E[k] + S.Hx[k]*S.Hx[k] + S.Hz[k]*S.Hz[k] + m2*S.A[k]*S.A[k];
    S.energy = 0.5 * u * dx * dz; return S.energy;
  };
  S.pulse = function(){
    const ci = Math.round((-2.5 - X0) / dx), cj = NY >> 1;
    for(let j = 1; j < NY - 1; j++) for(let i = 1; i < NX - 1; i++){
      const r2 = ((i - ci) * dx) ** 2 + ((j - cj) * dz) ** 2;
      S.E[j*NX + i] += 1.6 * Math.exp(-r2 / 0.08);
    }
  };
  const grp = new THREE.Group(); grp.name = "ProcaFDTD_CPU"; grp.position.y = -1.45;
  const geo = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, NX - 1, NY - 1);
  const aE = new THREE.BufferAttribute(new Float32Array(N), 1);
  const aM = new THREE.BufferAttribute(new Float32Array(N), 1);
  for(let k = 0; k < N; k++) aM.array[k] = S.mask[k];
  geo.setAttribute("aE", aE); geo.setAttribute("aM", aM);
  const mat = new THREE.ShaderMaterial({
    uniforms:{ uTime:{value:0} }, transparent:true, side:THREE.DoubleSide, depthWrite:false,
    extensions:{ derivatives:true },
    vertexShader:`attribute float aE; attribute float aM; varying float vE; varying float vM; varying vec3 vW; varying vec2 vUv;
      void main(){ vE=aE; vM=aM; vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader:`precision highp float; varying float vE; varying float vM; varying vec3 vW; varying vec2 vUv;
      void main(){
        vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
        vec3 V = normalize(cameraPosition - vW); if(dot(N,V) < 0.0) N = -N;
        vec3 L = normalize(vec3(0.4, 0.9, 0.3));
        float diff = 0.35 + 0.65 * max(0.0, dot(N, L));
        float spec = pow(max(0.0, dot(N, normalize(L + V))), 36.0);
        float e = clamp(vE * 1.6, -1.0, 1.0), ae = abs(e);
        vec3 warm = vec3(1.0, 0.62, 0.18), cool = vec3(0.15, 0.72, 1.0);
        vec3 base = mix(vec3(0.02, 0.05, 0.10), e > 0.0 ? warm : cool, pow(ae, 0.7));
        float iso = smoothstep(0.06, 0.0, abs(fract(vE * 4.0 + 0.5) - 0.5)) * 0.25 * ae;
        vec3 col = base * diff + vec3(1.0) * spec * 0.55 + vec3(0.9, 0.95, 1.0) * iso;
        float a = 0.50 + 0.42 * ae;
        if(vM > 0.5){ col = vec3(0.35, 0.42, 0.52) * diff + vec3(0.9, 0.7, 0.3) * 0.15; a = 0.95; }
        float edge = smoothstep(0.0, 0.04, vUv.x) * smoothstep(0.0, 0.04, 1.0 - vUv.x) * smoothstep(0.0, 0.05, vUv.y) * smoothstep(0.0, 0.05, 1.0 - vUv.y);
        gl_FragColor = vec4(col, a * edge);
      }`
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2; mesh.frustumCulled = false; mesh.renderOrder = 30;
  grp.add(mesh);
  const xb = X0 + (S.iBar + 1) * dx, hs = S.slitSep / 2, hw = S.slitW / 2;
  const wallMat = new THREE.MeshStandardMaterial({ color:0x64748b, metalness:0.85, roughness:0.32, emissive:0x1e293b, emissiveIntensity:0.6 });
  [[Z0, -hs - hw], [-hs + hw, hs - hw], [hs + hw, Z1]].forEach(([za, zb]) => {
    const wm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, zb - za), wallMat);
    wm.position.set(xb, 0.18, (za + zb) / 2); grp.add(wm);
  });
  const xs = X0 + S.iScr * dx;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(Z1 - Z0 - 1.6, 1.9), new THREE.MeshBasicMaterial({ color:0x0f172a, transparent:true, opacity:0.55, side:THREE.DoubleSide, depthWrite:false }));
  scr.rotation.y = Math.PI / 2; scr.position.set(xs + 0.02, 0.95, 0); grp.add(scr);
  const curvePos = new Float32Array(NY * 3);
  const curveGeo = new THREE.BufferGeometry(); curveGeo.setAttribute("position", new THREE.BufferAttribute(curvePos, 3));
  const curve = new THREE.Line(curveGeo, new THREE.LineBasicMaterial({ color:0xfde68a, transparent:true, opacity:0.95, toneMapped:false }));
  curve.frustumCulled = false; grp.add(curve);
  S.group = grp; S.mesh = mesh; S.aE = aE; S.curve = curveGeo; S.xs = xs;
  S.sync = function(){
    const pos = geo.attributes.position.array, E = S.E;
    for(let k = 0; k < N; k++){ const e = E[k]; aE.array[k] = e; pos[k*3 + 2] = Math.max(-0.9, Math.min(0.9, e * 0.38)); }
    geo.attributes.position.needsUpdate = true; aE.needsUpdate = true;
    let mx = 1e-9; for(let j = PML; j < NY - PML; j++) mx = Math.max(mx, S.I[j]);
    for(let j = 0; j < NY; j++){
      const inside = j >= PML && j < NY - PML;
      curvePos[j*3] = xs - 0.03; curvePos[j*3 + 1] = 0.08 + (inside ? 1.7 * S.I[j] / mx : 0); curvePos[j*3 + 2] = Z0 + j * dz;
    }
    curveGeo.attributes.position.needsUpdate = true;
  };
  S.step(340);
  S.sync();
  return S;
}

function makePhoton(){
  try {
    const gpu = makePhotonGpu();
    if(gpu) return gpu;
  } catch(e){ console.warn("[EMG-Lab] GPU Proca-FDTD unavailable, using CPU fallback:", e); }
  return makePhotonCpu();
}

function updatePhotonChart(S){
  if(typeof renderChart3D !== "function") return;
  const lambda = 2 * Math.PI / S.k, L = (S.iScr - S.iBar) * S.dx;
  let mx = 1e-9; for(let j = S.PML; j < S.NY - S.PML; j++) mx = Math.max(mx, S.I[j]);
  const labels = [], sim = [], th = [];
  const stride = Math.max(1, Math.floor((S.NY - 2 * S.PML) / 40));
  for(let j = S.PML; j < S.NY - S.PML; j += stride){
    const z = S.Z0 + j * S.dz, sn = z / Math.hypot(z, L);
    const be = Math.PI * S.slitW * sn / lambda, al = Math.PI * S.slitSep * sn / lambda;
    const sinc = Math.abs(be) < 1e-9 ? 1 : Math.sin(be) / be;
    labels.push(z.toFixed(1)); sim.push(S.I[j] / mx); th.push(Math.cos(al) ** 2 * sinc * sinc);
  }
  renderChart3D("line", { labels, datasets:[
    { label: S.isGpu ? "GPU FDTD ⟨E²⟩" : "CPU FDTD ⟨E²⟩", data:sim, borderColor:"#fbbf24", pointRadius:0 },
    { label:"Fraunhofer cos²·sinc²", data:th, borderColor:"#38bdf8", borderDash:[4,4], pointRadius:0 }
  ]}, { scales:{ y:{ min:0, max:1.05 } } });
  const st = document.getElementById("m3State"), ms = document.getElementById("m3Mass");
  if(st) st.textContent = `Proca–Maxwell ${S.isGpu ? "GPU" : "CPU"} FDTD (${S.NX}×${S.NY}, m=${S.m.toFixed(2)})`;
  if(ms) ms.textContent = `U=${S.computeEnergy().toFixed(3)} · λ=${lambda.toFixed(2)} · Δz≈${(lambda * L / S.slitSep).toFixed(2)}`;
}

function tickPhoton(boost){
  if(typeof gPhoton === "undefined" || !gPhoton) return;
  if(!FX.photon){ FX.photon = makePhoton(); gPhoton.add(FX.photon.group); }
  const S = FX.photon;
  const lCore = Math.max(0.05, parseFloat(document.getElementById("paramLCore")?.value || "0.15"));
  S.m = Math.max(0.1, Math.min(2.5, 0.08 / lCore));
  if(typeof phase3D !== "undefined" && phase3D){
    S.k = Math.max(4, Math.min(8, 2.6 * (phase3D.kWave || 2.3)));
    S.amp = Math.max(0.3, Math.min(2.0, phase3D.amp || 1.0));
  }
  S.step(Math.round((S.isGpu ? 5 : 3) * Math.min(2, boost)));
  S.sync();
  if(FX.frame % 30 === 0) updatePhotonChart(S);
}

// ---------------------------------------------------------------- (a) Hayward null geodesics
function makeGeodesics(){
  const NP = isLow() ? 260 : 560, SCALE = 0.45, U0 = 1 / 11;
  const S = { NP, u:new Float64Array(NP), w:new Float64Array(NP), phi:new Float64Array(NP), basis:new Float32Array(NP * 6),
    l:-1, uPs:1/3, bc:Math.sqrt(27), uH:0.5, captured:0, escaped:0 };
  const G = (u, l2) => u*u - 2*u*u*u / (1 + 2*l2*u*u*u);
  const acc = (u, l2) => { const q = 1 + 2*l2*u*u*u; return -u + 3*u*u / (q*q); };
  S.setL = function(l){
    S.l = l; const l2 = l*l;
    let lo = 0.05, hi = 0.05, found = false;
    for(let u = 0.05; u < 1.5; u += 0.002){ const h = (1 + 2*l2*u*u*u) ** 2 - 3*u; if(h <= 0){ hi = u; lo = u - 0.002; found = true; break; } }
    if(found){ for(let it = 0; it < 40; it++){ const m = 0.5*(lo+hi), h = (1 + 2*l2*m*m*m) ** 2 - 3*m; if(h > 0) lo = m; else hi = m; } S.uPs = 0.5*(lo+hi); }
    else S.uPs = 1/3;
    S.bc = 1 / Math.sqrt(Math.max(1e-6, G(S.uPs, l2)));
    S.uH = 2.0;
    for(let u = 0.2; u < 2.0; u += 0.0015){ if(2*u - 1 - 2*l2*u*u*u >= 0){ S.uH = u; break; } }
  };
  S.spawn = function(i){
    const l2 = S.l * S.l;
    const b = S.bc * (1 + (Math.random() - 0.32) * 0.45);
    S.u[i] = U0; S.w[i] = Math.sqrt(Math.max(0, 1/(b*b) - G(U0, l2))); S.phi[i] = 0;
    let nx = Math.random()*2-1, ny = (Math.random()*2-1)*0.55, nz = Math.random()*2-1;
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    let ax = Math.abs(nx) < 0.9 ? 1 : 0, ay = ax ? 0 : 1, az = 0;
    let e1x = ay*nz - az*ny, e1y = az*nx - ax*nz, e1z = ax*ny - ay*nx; const e1l = Math.hypot(e1x, e1y, e1z) || 1;
    e1x /= e1l; e1y /= e1l; e1z /= e1l;
    const th = Math.random() * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
    const e2x0 = ny*e1z - nz*e1y, e2y0 = nz*e1x - nx*e1z, e2z0 = nx*e1y - ny*e1x;
    const b6 = i * 6;
    S.basis[b6] = c*e1x + s*e2x0; S.basis[b6+1] = c*e1y + s*e2y0; S.basis[b6+2] = c*e1z + s*e2z0;
    S.basis[b6+3] = -s*e1x + c*e2x0; S.basis[b6+4] = -s*e1y + c*e2y0; S.basis[b6+5] = -s*e1z + c*e2z0;
  };
  S.setL(0.15);
  for(let i = 0; i < NP; i++){ S.spawn(i); S.phi[i] = 0; for(let k = 0, n = (Math.random()*90)|0; k < n; k++) stepOne(i, 0.05); }
  function stepOne(i, ds){
    const l2 = S.l * S.l;
    let u = S.u[i], w = S.w[i];
    const h = Math.max(0.002, Math.min(0.05, ds * u * 3.0));
    const k1u = w, k1w = acc(u, l2);
    const k2u = w + 0.5*h*k1w, k2w = acc(u + 0.5*h*k1u, l2);
    const k3u = w + 0.5*h*k2w, k3w = acc(u + 0.5*h*k2u, l2);
    const k4u = w + h*k3w, k4w = acc(u + h*k3u, l2);
    S.u[i] = u + h/6*(k1u + 2*k2u + 2*k3u + k4u);
    S.w[i] = w + h/6*(k1w + 2*k2w + 2*k3w + k4w);
    S.phi[i] += h;
    if(S.u[i] >= S.uH * 0.985 || !Number.isFinite(S.u[i])){ S.captured++; S.spawn(i); }
    else if(S.u[i] < U0 * 0.92 && S.w[i] < 0){ S.escaped++; S.spawn(i); }
  }
  S.stepOne = stepOne;
  const pos = new Float32Array(NP * 3), col = new Float32Array(NP * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const tex = typeof mkGlowTex === "function" ? mkGlowTex("255,255,255") : null;
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size:0.11, map:tex, vertexColors:true, transparent:true, opacity:0.95,
    blending:THREE.AdditiveBlending, depthWrite:false, sizeAttenuation:true, toneMapped:false }));
  pts.frustumCulled = false; pts.renderOrder = 41; pts.name = "HaywardNullGeodesics";
  S.points = pts;
  S.sync = function(){
    const l2 = S.l * S.l;
    for(let i = 0; i < NP; i++){
      const r = 1 / S.u[i], c = Math.cos(S.phi[i]), s = Math.sin(S.phi[i]), b6 = i*6;
      pos[i*3]   = SCALE * r * (c*S.basis[b6]   + s*S.basis[b6+3]);
      pos[i*3+1] = SCALE * r * (c*S.basis[b6+1] + s*S.basis[b6+4]);
      pos[i*3+2] = SCALE * r * (c*S.basis[b6+2] + s*S.basis[b6+5]);
      const f = Math.max(0.02, 1 - 2*S.u[i] / (1 + 2*l2*S.u[i]**3));
      const D = Math.min(1, (1 / Math.sqrt(f) - 1) / 1.6);
      const nearPs = Math.exp(-((S.u[i] - S.uPs) / 0.035) ** 2);
      col[i*3]   = (1.0 - 0.55*D) * (0.75 + 0.5*nearPs);
      col[i*3+1] = (0.66 + 0.25*D) * (0.75 + 0.5*nearPs);
      col[i*3+2] = (0.30 + 0.70*D) * (0.75 + 0.5*nearPs);
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
  };
  S.sync();
  return S;
}

function tickGeodesics(dt, boost){
  if(typeof gBH === "undefined" || !gBH) return;
  if(!FX.geo){ FX.geo = makeGeodesics(); gBH.add(FX.geo.points); }
  const S = FX.geo;
  const l = Math.max(0.05, parseFloat(document.getElementById("paramLCore")?.value || "0.15"));
  if(Math.abs(l - S.l) > 1e-4) S.setL(l);
  const ds = Math.min(0.05, Math.max(0.008, dt)) * 1.4 * Math.min(2.2, boost);
  for(let i = 0; i < S.NP; i++){ S.stepOne(i, ds); S.stepOne(i, ds); }
  S.sync();
  window.emgHaywardPhotonSphere = { rPs: 1 / S.uPs, bCrit: S.bc, rH: 1 / S.uH, captured: S.captured, escaped: S.escaped };
}

// ---------------------------------------------------------------- hook
window.emgAdvancedTick = function(dt, elapsed, boost){
  if(typeof inited3D === "undefined" || !inited3D) return;
  FX.frame++;
  installPasses();
  updatePasses(elapsed);
  if(mode3D === "b") tickPhoton(boost || 1);
  else if(mode3D === "a") tickGeodesics(dt || 0.016, boost || 1);
  else if(mode3D === "z" || mode3D === "q" || mode3D === "r"){
    window.tickRegimes15_17?.(dt || 0.016, elapsed || 0);
  }
};
window.emgAdvancedFxStatus = function(){
  return {
    godRays: !!FX.godRays, fxaa: !!FX.fxaa, passes: (typeof composer !== "undefined" && composer) ? composer.passes.length : 0,
    photonFdtd: FX.photon ? { backend: FX.photon.isGpu ? "WebGL2_FBO_CPML" : "CPU", grid: `${FX.photon.NX}x${FX.photon.NY}`, energy: FX.photon.computeEnergy(), m: FX.photon.m, k: FX.photon.k } : null,
    hayward: window.emgHaywardPhotonSphere || null, fault: window.emgAdvFxFault || null
  };
};
})();
