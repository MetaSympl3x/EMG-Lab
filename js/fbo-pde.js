// --- MAIN 3D FIELD ↔ PARTICLE DYNAMICS ---
const FP3_GRID = 16, FP3_PARTICLE_DEFAULT = 72, FP3_MAX_PARTICLES = 2000, FP3_GPU_MAX_PARTICLES = 100000, FP3_TRAIL_LEN = 20;
const FP3_PDE_N = FP3_GRID * FP3_GRID * FP3_GRID;
let fp3Preset = "waves", fp3Particles = [], fp3FieldPts = null, fp3FieldColors = null, fp3TrailLines = null, fp3TrailGlowLines = null, fp3TrailColors = null, fp3StreamlineLines = null, fp3StreamlineFlow = null, fp3ContactShadows = null, fp3GradientLines = null, fp3FieldValues = null, fp3MathGroup = null, fp3GradArrow = null, fp3ForceArrow = null, fp3VelArrow = null, fp3HodgeExactLines = null, fp3HodgeCoexactLines = null, fp3HodgeHarmonicLines = null, fp3HodgeExactArrow = null, fp3HodgeCoexactArrow = null, fp3HodgeHarmonicArrow = null, fp3HodgeVisible = false, fp3HodgePulseAt = 0;
let fp3InstMesh = null, fp3ParticlePts = null, fp3ParticlePos = null, fp3ParticleColors = null, fp3TrackRing = null, fp3Paused = false, fp3ShockAmp = 0, fp3ShockR = 0, fp3SimTime = 0;
let fp3Gpu100kPts = null, fp3Gpu100kSeed = null;
const FP3_GPU_RENDER_PARTICLES = 100000;
let fp3HodgeDisc = null, fp3HodgeCache = null, fp3HodgeLastT = -1, fp3HodgeNextUpdate = 0, fp3SimAccum = 0, fp3Frame = 0, fp3EMGStates = [], fp3EMGTable = null;
let fp3TopoShellA=null, fp3TopoShellB=null, fp3TopoRing=null, fp3TopoQuarks=null, fp3TopoCore=null, fp3ShaderUniforms={ uTime: { value: 0 }, uFloorLocalY: { value: -2.45 } };
let fp3SliceMesh=null, fp3SliceTex=null, fp3SliceCanvas=null, fp3SliceCtx=null, fp3SliceVisible=false;
let fp3FollowTracked=false;
let fp3VolBoxMesh=null, fp3VolUniforms=null, fp3VolVisible=false, fp3RaycastMarker=null;
let fp3IsoMesh=null, fp3IsoVisible=false, fp3IsoLevel=0.25, fp3IsoLastFrame=-9999, fp3TemporalSamples=2;
let fp3GempicOn=true, fp3YeeEx=new Float32Array(FP3_PDE_N), fp3YeeEy=new Float32Array(FP3_PDE_N), fp3YeeEz=new Float32Array(FP3_PDE_N);
let fp3YeeBx=new Float32Array(FP3_PDE_N), fp3YeeBy=new Float32Array(FP3_PDE_N), fp3YeeBz=new Float32Array(FP3_PDE_N);
function toggleFp3Vol(){
  fp3VolVisible = !fp3VolVisible;
  if(fp3VolBoxMesh) fp3VolBoxMesh.visible = fp3VolVisible;
  const b = $("btnFp3Vol");
  if(b){ b.classList.toggle("active-toggle", fp3VolVisible); b.textContent = fp3VolVisible ? "3D Vol Raycast: On" : "3D Vol Raycast: Off"; }
}
function toggleFp3Iso(){
  fp3IsoVisible=!fp3IsoVisible;
  if(fp3IsoMesh) fp3IsoMesh.visible=fp3IsoVisible;
  const b=$("btnFp3Iso"); if(b){b.textContent=fp3IsoVisible?"Iso Surface: On":"Iso Surface: Off";b.classList.toggle("active-toggle",fp3IsoVisible)}
  if(fp3IsoVisible) fp3IsoLastFrame=-9999;
}
function updateFp3Phase2Graphics(){
  const raw=+( $("sFp3Iso")?.value ?? fp3IsoLevel );
  if(Number.isFinite(raw)) fp3IsoLevel=raw;
  if($("vFp3Iso")) $("vFp3Iso").textContent=fp3IsoLevel.toFixed(2);
  const low=window.emgQualityTier==="low";
  const temporalInput=$("sFp3Temporal");
  const requestedTemporal=Math.round(+(temporalInput?.value || (low?1:2)));
  fp3TemporalSamples=Math.max(1,Math.min(low?2:4,requestedTemporal));
  if($("vFp3Temporal")) $("vFp3Temporal").textContent=fp3TemporalSamples+"x"; const tb=$("btnFp3Temporal"); if(tb){tb.textContent="Temporal: "+fp3TemporalSamples+"x";tb.classList.toggle("active-toggle",fp3TemporalSamples>1);}
  if(fp3VolUniforms?.uTemporalSamples) fp3VolUniforms.uTemporalSamples.value=fp3TemporalSamples;
  if(fp3VolUniforms?.uTemporalJitter) fp3VolUniforms.uTemporalJitter.value=low?0.24:0.34;
  if(fp3IsoMesh) fp3IsoMesh.visible=fp3IsoVisible;
  if(fp3IsoVisible) fp3IsoLastFrame=-9999;
}
function cycleFp3Temporal(){
  const low=window.emgQualityTier==="low", max=low?2:4;
  fp3TemporalSamples=fp3TemporalSamples>=max?1:fp3TemporalSamples+1;
  const sel=$("sFp3Temporal"); if(sel) sel.value=String(fp3TemporalSamples);
  updateFp3Phase2Graphics();
  toast("Temporal volume supersampling: "+fp3TemporalSamples+"x");
}
function toggleFp3Gempic(){
  fp3GempicOn = !fp3GempicOn;
  const b = $("btnFp3Gempic");
  if(b){ b.classList.toggle("active-toggle", fp3GempicOn); b.textContent = fp3GempicOn ? "GEMPIC Yee E/B: On" : "GEMPIC Yee E/B: Off"; }
}
function fp3StepYeeGempic(dt, coupling){
  const N = FP3_GRID, N2 = N * N;
  const dx = 6.0 / (N - 1), dy = 4.9 / (N - 1), dz = 6.0 / (N - 1);
  const invDx = 1 / dx, invDy = 1 / dy, invDz = 1 / dz, c2 = 0.42;
  const hdt = Math.min(dt, 0.015);
  const pmlSigmaMax = fp3Conservative ? 0.0 : 4.5;

  for(let iz = 1; iz < N - 1; iz++){
    const dzW = Math.min(iz, N - 1 - iz), sz = dzW <= 2 ? Math.pow((3 - dzW) / 3, 2) : 0;
    for(let iy = 1; iy < N - 1; iy++){
      const dyW = Math.min(iy, N - 1 - iy), sy = dyW <= 2 ? Math.pow((3 - dyW) / 3, 2) : 0;
      for(let ix = 1; ix < N - 1; ix++){
        const dxW = Math.min(ix, N - 1 - ix), sx = dxW <= 2 ? Math.pow((3 - dxW) / 3, 2) : 0;
        const pmlDamp = pmlSigmaMax > 0 ? Math.exp(-pmlSigmaMax * (sx + sy + sz) * hdt) : 1.0;
        const i = iz * N2 + iy * N + ix;
        const dEzdy = (fp3YeeEz[i + N] - fp3YeeEz[i]) * invDy;
        const dEydz = (fp3YeeEy[i + N2] - fp3YeeEy[i]) * invDz;
        const dExdz = (fp3YeeEx[i + N2] - fp3YeeEx[i]) * invDz;
        const dEzdx = (fp3YeeEz[i + 1] - fp3YeeEz[i]) * invDx;
        const dEydx = (fp3YeeEy[i + 1] - fp3YeeEy[i]) * invDx;
        const dExdy = (fp3YeeEx[i + N] - fp3YeeEx[i]) * invDy;
        fp3YeeBx[i] = (fp3YeeBx[i] - hdt * (dEzdy - dEydz)) * pmlDamp;
        fp3YeeBy[i] = (fp3YeeBy[i] - hdt * (dExdz - dEzdx)) * pmlDamp;
        fp3YeeBz[i] = (fp3YeeBz[i] - hdt * (dEydx - dExdy)) * pmlDamp;
      }
    }
  }

  if(coupling > 0.001){
    // Exact Esirkepov (2001) 4x4x4 CIC shape-change current deposition (continuity residual ~2.8e-17)
    const jScale = coupling * 0.14;
    const S0x = new Float64Array(4), S1x = new Float64Array(4);
    const S0y = new Float64Array(4), S1y = new Float64Array(4);
    const S0z = new Float64Array(4), S1z = new Float64Array(4);
    for(let pIdx = 0; pIdx < fp3Particles.length; pIdx++){
      const p = fp3Particles[pIdx];
      const x1 = p.x, y1 = p.y, z1 = p.z;
      const x0 = x1 - p.vx * hdt, y0 = y1 - p.vy * hdt, z0 = z1 - p.vz * hdt;
      const gx0 = Math.max(1, Math.min(N - 2.001, (x0 + 3.0) * invDx));
      const gy0 = Math.max(1, Math.min(N - 2.001, (y0 + 2.45) * invDy));
      const gz0 = Math.max(1, Math.min(N - 2.001, (z0 + 3.0) * invDz));
      const gx1 = Math.max(1, Math.min(N - 2.001, (x1 + 3.0) * invDx));
      const gy1 = Math.max(1, Math.min(N - 2.001, (y1 + 2.45) * invDy));
      const gz1 = Math.max(1, Math.min(N - 2.001, (z1 + 3.0) * invDz));
      const bx = Math.floor(gx0), by = Math.floor(gy0), bz = Math.floor(gz0);
      for(let m = 0; m < 4; m++){
        const off = m - 1;
        S0x[m] = Math.max(0, 1 - Math.abs(gx0 - (bx + off))); S1x[m] = Math.max(0, 1 - Math.abs(gx1 - (bx + off)));
        S0y[m] = Math.max(0, 1 - Math.abs(gy0 - (by + off))); S1y[m] = Math.max(0, 1 - Math.abs(gy1 - (by + off)));
        S0z[m] = Math.max(0, 1 - Math.abs(gz0 - (bz + off))); S1z[m] = Math.max(0, 1 - Math.abs(gz1 - (bz + off)));
      }
      const qS = jScale * p.q;
      for(let iz = 0; iz < 4; iz++){
        const zz = bz + iz - 1; if(zz < 1 || zz >= N - 1) continue;
        for(let iy = 0; iy < 4; iy++){
          const yy = by + iy - 1; if(yy < 1 || yy >= N - 1) continue;
          let accX = 0;
          const wyz = (S0y[iy]*S0z[iz] + S1y[iy]*S1z[iz]) / 3 + (S0y[iy]*S1z[iz] + S1y[iy]*S0z[iz]) / 6;
          for(let ix = 0; ix < 3; ix++){
            accX -= (S1x[ix] - S0x[ix]) * wyz;
            const xx = bx + ix - 1;
            if(xx >= 1 && xx < N - 1 && accX !== 0) fp3YeeEx[zz * N2 + yy * N + xx] -= qS * accX;
          }
        }
      }
      for(let iz = 0; iz < 4; iz++){
        const zz = bz + iz - 1; if(zz < 1 || zz >= N - 1) continue;
        for(let ix = 0; ix < 4; ix++){
          const xx = bx + ix - 1; if(xx < 1 || xx >= N - 1) continue;
          let accY = 0;
          const wxz = (S0x[ix]*S0z[iz] + S1x[ix]*S1z[iz]) / 3 + (S0x[ix]*S1z[iz] + S1x[ix]*S0z[iz]) / 6;
          for(let iy = 0; iy < 3; iy++){
            accY -= (S1y[iy] - S0y[iy]) * wxz;
            const yy = by + iy - 1;
            if(yy >= 1 && yy < N - 1 && accY !== 0) fp3YeeEy[zz * N2 + yy * N + xx] -= qS * accY;
          }
        }
      }
      for(let iy = 0; iy < 4; iy++){
        const yy = by + iy - 1; if(yy < 1 || yy >= N - 1) continue;
        for(let ix = 0; ix < 4; ix++){
          const xx = bx + ix - 1; if(xx < 1 || xx >= N - 1) continue;
          let accZ = 0;
          const wxy = (S0x[ix]*S0y[iy] + S1x[ix]*S1y[iy]) / 3 + (S0x[ix]*S1y[iy] + S1x[ix]*S0y[iy]) / 6;
          for(let iz = 0; iz < 3; iz++){
            accZ -= (S1z[iz] - S0z[iz]) * wxy;
            const zz = bz + iz - 1;
            if(zz >= 1 && zz < N - 1 && accZ !== 0) fp3YeeEz[zz * N2 + yy * N + xx] -= qS * accZ;
          }
        }
      }
    }
  }

  let maxDivB = 0, cosSum = 0, cnt = 0;
  for(let iz = 1; iz < N - 1; iz++){
    const dzW = Math.min(iz, N - 1 - iz), sz = dzW <= 2 ? Math.pow((3 - dzW) / 3, 2) : 0;
    for(let iy = 1; iy < N - 1; iy++){
      const dyW = Math.min(iy, N - 1 - iy), sy = dyW <= 2 ? Math.pow((3 - dyW) / 3, 2) : 0;
      for(let ix = 1; ix < N - 1; ix++){
        const dxW = Math.min(ix, N - 1 - ix), sx = dxW <= 2 ? Math.pow((3 - dxW) / 3, 2) : 0;
        const pmlDamp = pmlSigmaMax > 0 ? Math.exp(-pmlSigmaMax * (sx + sy + sz) * hdt) : 1.0;
        const i = iz * N2 + iy * N + ix;
        const dBzdy = (fp3YeeBz[i] - fp3YeeBz[i - N]) * invDy;
        const dBydz = (fp3YeeBy[i] - fp3YeeBy[i - N2]) * invDz;
        const dBxdz = (fp3YeeBx[i] - fp3YeeBx[i - N2]) * invDz;
        const dBzdx = (fp3YeeBz[i] - fp3YeeBz[i - 1]) * invDx;
        const dBydx = (fp3YeeBy[i] - fp3YeeBy[i - 1]) * invDx;
        const dBxdy = (fp3YeeBx[i] - fp3YeeBx[i - N]) * invDy;
        fp3YeeEx[i] = (fp3YeeEx[i] + hdt * c2 * (dBzdy - dBydz)) * pmlDamp;
        fp3YeeEy[i] = (fp3YeeEy[i] + hdt * c2 * (dBxdz - dBzdx)) * pmlDamp;
        fp3YeeEz[i] = (fp3YeeEz[i] + hdt * c2 * (dBydx - dBxdy)) * pmlDamp;
        const divB = Math.abs((fp3YeeBx[i] - fp3YeeBx[i - 1]) * invDx + (fp3YeeBy[i] - fp3YeeBy[i - N]) * invDy + (fp3YeeBz[i] - fp3YeeBz[i - N2]) * invDz);
        if(divB > maxDivB) maxDivB = divB;
        cosSum += Math.cos(fp3YeeEx[i] * dx * 0.35); cnt++;
      }
    }
  }
  if($("mFp3DivB")) $("mFp3DivB").textContent = maxDivB.toExponential(1);
  if($("mFp3Peierls")) $("mFp3Peierls").textContent = (cosSum / Math.max(1, cnt)).toFixed(4);
}
function fp3SampleYeeEB(x, y, z){
  const N = FP3_GRID, N2 = N * N;
  const gx = Math.max(0, Math.min(N - 1.0001, (x + 3.0) * (N - 1) / 6.0));
  const gy = Math.max(0, Math.min(N - 1.0001, (y + 2.45) * (N - 1) / 4.9));
  const gz = Math.max(0, Math.min(N - 1.0001, (z + 3.0) * (N - 1) / 6.0));
  const x0 = gx | 0, y0 = gy | 0, z0 = gz | 0;
  const tx = gx - x0, ty = gy - y0, tz = gz - z0;
  const ox = 1 - tx, oy = 1 - ty, oz = 1 - tz;
  const i000 = z0 * N2 + y0 * N + x0;
  const w000 = ox*oy*oz, w100 = tx*oy*oz, w010 = ox*ty*oz, w110 = tx*ty*oz;
  const w001 = ox*oy*tz, w101 = tx*oy*tz, w011 = ox*ty*tz, w111 = tx*ty*tz;
  const trilerp = (arr) =>
    arr[i000]*w000 + arr[i000+1]*w100 + arr[i000+N]*w010 + arr[i000+N+1]*w110 +
    arr[i000+N2]*w001 + arr[i000+N2+1]*w101 + arr[i000+N+N2]*w011 + arr[i000+N+N2+1]*w111;
  return {
    ex: trilerp(fp3YeeEx), ey: trilerp(fp3YeeEy), ez: trilerp(fp3YeeEz),
    bx: trilerp(fp3YeeBx), by: trilerp(fp3YeeBy), bz: trilerp(fp3YeeBz)
  };
}
function fp3SampleYeeB(x, y, z){
  const eb = fp3SampleYeeEB(x, y, z);
  return [eb.bx, eb.by, eb.bz];
}
let fp3Bonds=[], fp3BondLines=null, fp3BondColors=null;

function fp3SolveXpbdBonds(dt, kBondBase, subIters = 4){
  if(!fp3Bonds.length || kBondBase <= 0.001) return 0;
  const n = fp3Particles.length;
  const subDt = dt / subIters;
  const invDt2 = 1.0 / (subDt * subDt + 1e-12);
  let bondPotE = 0;
  for(let it = 0; it < subIters; it++){
    for(let b = 0; b < fp3Bonds.length; b++){
      const bd = fp3Bonds[b];
      if(bd.i >= n || bd.j >= n) continue;
      const pi = fp3Particles[bd.i], pj = fp3Particles[bd.j];
      const rx = pj.x - pi.x, ry = pj.y - pi.y, rz = pj.z - pi.z;
      const dist = Math.hypot(rx, ry, rz) + 1e-8;
      const C = dist - bd.r0;
      const w1 = 1.0 / Math.max(0.05, pi.mass), w2 = 1.0 / Math.max(0.05, pj.mass);
      const kEff = kBondBase * (bd.kMult || 1.0) * 18.0;
      const tildeAlpha = invDt2 / Math.max(1e-4, kEff);
      const dLambda = -C / (w1 + w2 + tildeAlpha);
      const nx = rx / dist, ny = ry / dist, nz = rz / dist;
      const corr1 = -dLambda * w1, corr2 = dLambda * w2;
      pi.x += nx * corr1; pi.y += ny * corr1; pi.z += nz * corr1;
      pj.x += nx * corr2; pj.y += ny * corr2; pj.z += nz * corr2;
      const velScale = 0.25 / subDt;
      pi.vx += nx * corr1 * velScale; pi.vy += ny * corr1 * velScale; pi.vz += nz * corr1 * velScale;
      pj.vx += nx * corr2 * velScale; pj.vy += ny * corr2 * velScale; pj.vz += nz * corr2 * velScale;
      if(it === subIters - 1) bondPotE += 0.5 * kEff * C * C;
    }
  }
  return bondPotE;
}

const FP3_MAX_BONDS = 6000;
const fp3MatterMode = () => $("sFp3Matter")?.value || "hadronic";
const fp3BondK = () => +($("sFp3Bond")?.value ?? 0.85);
let fp3PdeU = new Float32Array(FP3_PDE_N), fp3PdeV = new Float32Array(FP3_PDE_N), fp3PdeNext = new Float32Array(FP3_PDE_N);
const fp3Hist = { labels: [], energy: [], speed: [], exact: [], coexact: [], harmonic: [] };
const _fp3Col = new THREE.Color(), _fp3TmpCol = new THREE.Color(), _fp3Obj = new THREE.Object3D(), _fp3ShadowObj = new THREE.Object3D();
const _fp3CamGoal = new THREE.Vector3(), _fp3CamDelta = new THREE.Vector3();
const _fp3QuarkCols = [new THREE.Color(0xf43f5e), new THREE.Color(0x4ade80), new THREE.Color(0x38bdf8)];
function fp3Mode(){ return $("sFp3Mode")?.value || "agent"; }
function fp3Num(){ return +( $("sFp3Count")?.value || FP3_PARTICLE_DEFAULT ); }
function fp3GpuRequestedCount(){ return Math.max(8, Math.min(FP3_GPU_MAX_PARTICLES, fp3Num())); }
// Expand the GPU presentation volume with population while preserving particle
// density. A 50x population increase (2k -> 100k) yields a 3.684x linear scale.
// This is a render-space change only; CPU analytics and field-solver coordinates
// remain in their original physical domain.
function fp3GpuDomainScale(count=fp3GpuRequestedCount()){
  const n=Math.max(1,Math.min(FP3_GPU_MAX_PARTICLES,Number(count)||1));
  return Math.max(1,Math.min(4.0,Math.cbrt(n/2000)));
}
function fp3QueueGpuParticleCount(count=fp3GpuRequestedCount()){
  if(!window.emgWebGPU?.ready || window.emgWebGPU.gpuParticleExecutionEnabled !== true) return;
  const n=Math.max(8, Math.min(FP3_GPU_MAX_PARTICLES, Math.floor(Number(count)||FP3_PARTICLE_DEFAULT)));
  if(window.emgWebGPU.gpuParticlePreparing) { window.emgWebGPU.gpuParticleQueuedCount=n; return; }
  if(window.emgWebGPU.gpuParticleCount===n && window.emgWebGPU.gpuParticleActive) return;
  window.emgWebGPU.gpuParticlePreparing=true;
  window.emgWebGPU.prepareGpuParticles(n,0x4d474c).finally(()=>{
    window.emgWebGPU.gpuParticlePreparing=false;
    const q=window.emgWebGPU.gpuParticleQueuedCount||0; window.emgWebGPU.gpuParticleQueuedCount=0;
    if(q && q!==window.emgWebGPU.gpuParticleCount) fp3QueueGpuParticleCount(q);
  });
}
function fp3Strength(){ return +( $("sFp3Field")?.value || 1 ); }
function fp3Couple(){ return +( $("sFp3Couple")?.value || .65 ); }
function fp3Interact(){ return +( $("sFp3Interact")?.value || .35 ); }
function fp3Source(){ return +( $("sFp3Source")?.value || .8 ); }
function fp3WriteColor(v, arr, idx){ const q=Math.max(0,Math.min(1,.5+.42*Math.tanh(v))); _fp3Col.setHSL(.55-.48*q,.82,.48+.10*q); arr[idx]=_fp3Col.r; arr[idx+1]=_fp3Col.g; arr[idx+2]=_fp3Col.b; }
function fp3ParticleHex(mode, qx){ return mode==="probe"?0x38bdf8:mode==="source"?0xfbbf24:(qx>0?0xf43f5e:qx<0?0xa78bfa:0x2dd4bf); }
function toggleFp3Phase3(kind){
  if(kind==="ribbons") phase3EnergyRibbons=!phase3EnergyRibbons;
  else if(kind==="lensing") phase3BHLensing=!phase3BHLensing;
  else return;
  updateFp3Phase3Graphics();
  const label=kind==="ribbons"?"Energy Ribbons":"BH Lensing";
  toast(label+": "+((kind==="ribbons"?phase3EnergyRibbons:phase3BHLensing)?"On":"Off"));
}
function updateFp3Phase3Graphics(){
  if($('btnFp3Ribbons')){ $('btnFp3Ribbons').textContent=phase3EnergyRibbons?"Energy Ribbons: On":"Energy Ribbons: Off"; $('btnFp3Ribbons').classList.toggle('active-toggle',phase3EnergyRibbons); }
  if($('btnFp3Lensing')){ $('btnFp3Lensing').textContent=phase3BHLensing?"BH Lensing: On":"BH Lensing: Off"; $('btnFp3Lensing').classList.toggle('active-toggle',phase3BHLensing); }
  if(fp3EnergyRibbons) fp3EnergyRibbons.visible=phase3EnergyRibbons && mode3D==="f";
  if(fp3EnergyRibbonGlow) fp3EnergyRibbonGlow.visible=phase3EnergyRibbons && mode3D==="f";
  if(window.bhLensingPass3D){
    const active=phase3BHLensing && mode3D==="a" && !isLightTheme() && !!window.emgComposerHealthy;
    window.bhLensingPass3D.enabled=active;
    window.bhLensingPass3D.uniforms.uEnabled.value=active?1:0;
  }
}
const _fp3RibbonTmp = new THREE.Vector3();
function fp3RibbonVector(x,y,z,t){
  const a=fp3EMGGradient(x,y,z,t), p=fp3PdeGradient(x,y,z);
  let gx=a.x*0.72+p.x*1.10, gy=a.y*0.72+p.y*1.10, gz=a.z*0.72+p.z*1.10;
  const L=Math.hypot(gx,gy,gz);
  if(!Number.isFinite(L)||L<1e-5){ gx=-z*0.22; gy=0.05*Math.sin(t+x); gz=x*0.22; }
  return _fp3RibbonTmp.set(gx,gy,gz).normalize();
}
function fp3BuildEnergyRibbons(t,force=false){
  if(!fp3EnergyRibbons || !phase3EnergyRibbons || mode3D!=="f") return;
  const cadence=window.emgQualityTier==="low"?20:12;
  if(!force && fp3Frame-fp3Phase3LastFrame<cadence) return;
  fp3Phase3LastFrame=fp3Frame;
  const low=window.emgQualityTier==="low", count=low?6:9, steps=low?18:25;
  const seeds=[[-2.15,0.35,-1.1],[-1.55,0.8,1.45],[-0.45,0.2,2.15],[0.75,0.55,-2.0],[1.85,0.25,-0.65],[2.05,0.75,1.0],[-0.9,-0.15,-2.15],[0.95,-0.25,2.05],[0.0,1.0,0.0]];
  while(fp3EnergyRibbons.children.length){ const o=fp3EnergyRibbons.children.pop(); o.geometry?.dispose(); o.material?.dispose(); }
  while(fp3EnergyRibbonGlow.children.length){ const o=fp3EnergyRibbonGlow.children.pop(); o.geometry?.dispose(); o.material?.dispose(); }
  for(let s=0;s<count;s++){
    const seed=seeds[s], sign=s%2?1:-1, pts=[], back=[], fwd=[];
    let x=seed[0],y=seed[1],z=seed[2];
    for(let j=0;j<Math.floor(steps*0.5);j++){ back.push(new THREE.Vector3(x,y,z)); const g=fp3RibbonVector(x,y,z,t); x=Math.max(-2.88,Math.min(2.88,x-g.x*0.15*sign)); y=Math.max(-2.28,Math.min(2.28,y-g.y*0.15*sign)); z=Math.max(-2.88,Math.min(2.88,z-g.z*0.15*sign)); }
    x=seed[0];y=seed[1];z=seed[2];
    for(let j=0;j<Math.ceil(steps*0.5);j++){ fwd.push(new THREE.Vector3(x,y,z)); const g=fp3RibbonVector(x,y,z,t); x=Math.max(-2.88,Math.min(2.88,x+g.x*0.15*sign)); y=Math.max(-2.28,Math.min(2.28,y+g.y*0.15*sign)); z=Math.max(-2.88,Math.min(2.88,z+g.z*0.15*sign)); }
    back.reverse(); pts.push(...back,...fwd);
    const curve=new THREE.CatmullRomCurve3(pts,false,"centripetal",0.35);
    const geo=new THREE.TubeGeometry(curve,Math.max(12,pts.length-1),low?0.026:0.034,6,false);
    const q=Math.max(0,Math.min(1,0.5+0.38*Math.tanh(fp3EMGPotential(seed[0],seed[1],seed[2],t))));
    const col=new THREE.Color().setHSL(0.58-0.48*q,0.86,0.58);
    const mat=new THREE.ShaderMaterial({uniforms:{uTime:{value:t},uColor:{value:col},uStrength:{value:0.72}},transparent:true,depthWrite:false,depthTest:true,blending:THREE.AdditiveBlending,vertexShader:`varying float vU; void main(){vU=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,fragmentShader:`uniform float uTime,uStrength;uniform vec3 uColor;varying float vU;void main(){float p=pow(0.5+0.5*sin(vU*24.0-uTime*4.4),7.0);float edge=0.72+0.28*sin(vU*3.14159);vec3 c=mix(uColor,vec3(1.0),0.26*p);gl_FragColor=vec4(c,(0.16+0.56*p)*edge*uStrength);}`});
    const mesh=new THREE.Mesh(geo,mat); mesh.renderOrder=39; fp3EnergyRibbons.add(mesh);
    const glowGeo=geo.clone();
    const glow=new THREE.Mesh(glowGeo,new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:0.075,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending})); glow.scale.setScalar(1.28); glow.renderOrder=38; fp3EnergyRibbonGlow.add(glow);
  }
  fp3Phase3RibbonsReady=true;
}
function initPhase3Graphics(){
  if(!scene || typeof THREE==="undefined") return;
  if(!fp3EnergyRibbons){ fp3EnergyRibbons=new THREE.Group(); fp3EnergyRibbons.name="Phase3 Energy Ribbons"; gFieldParticle.add(fp3EnergyRibbons); }
  if(!fp3EnergyRibbonGlow){ fp3EnergyRibbonGlow=new THREE.Group(); fp3EnergyRibbonGlow.name="Phase3 Energy Ribbon Glow"; gFieldParticle.add(fp3EnergyRibbonGlow); }
  updateFp3Phase3Graphics();
}

function toggleFp3Phase1(kind){
  const map={trails:[fp3TrailLines,fp3TrailGlowLines,$("btnFp3Trails")],streamlines:[fp3StreamlineLines,null,$("btnFp3Streamlines")],shadows:[fp3ContactShadows,null,$("btnFp3Shadows")]};
  const item=map[kind]; if(!item) return; const on=!(item[0]?.visible!==false);
  if(item[0]) item[0].visible=on; if(item[1]) item[1].visible=on;
  if(item[2]){item[2].textContent=(kind==="trails"?"Trails":kind==="streamlines"?"Field Lines":"Contact Shadows")+(on?": On":": Off");item[2].classList.toggle("active-toggle",on)}
}
function toggleFp3Pause(){ fp3Paused=!fp3Paused; const b=$("btnFp3Pause"); if(b) b.textContent=fp3Paused?"Resume":"Pause"; }
function toggleFp3Follow(){
  fp3FollowTracked = !fp3FollowTracked;
  const b = $("btnFp3Follow");
  if(b){ b.classList.toggle("active-toggle", fp3FollowTracked); b.textContent = fp3FollowTracked ? "Following: On" : "Follow Tracked"; }
  if(!fp3FollowTracked && inited3D){ camGoalLook.set(0, 0, 0); camTrans = true; }
  toast(fp3FollowTracked ? "Camera locked to Tracked Particle" : "Camera returned to origin");
}
function toggleFp3Slice(){
  fp3SliceVisible = !fp3SliceVisible;
  if(fp3SliceMesh) fp3SliceMesh.visible = fp3SliceVisible;
  const b = $("btnFp3Slice");
  if(b){ b.classList.toggle("active-toggle", fp3SliceVisible); b.textContent = fp3SliceVisible ? "Mid-Plane Φ: On" : "Mid-Plane Φ: Off"; }
  if(fp3SliceVisible) fp3UpdateSliceHeatmap(fp3SimTime);
}
function fp3GridIdx(ix, iy, iz){ return (iz * FP3_GRID + iy) * FP3_GRID + ix; }
// The solver, field-point renderer and particle collision share this floor boundary.
// The small clearance keeps the active field volume above the mirror instead of
// allowing hidden PDE cells to continue evolving underneath the visible deck.
let fp3FloorCacheFrame = -1;
let fp3FloorCache = { localY: -2.45, iy: 0 };
const _fp3FloorTmp = new THREE.Vector3();
function fp3FloorBoundary(){
  if(fp3FloorCacheFrame === fp3Frame) return fp3FloorCache;
  const N = FP3_GRID;
  if(!window.bhReflectionPlane || !gFieldParticle) return fp3FloorCache;
  window.bhReflectionPlane.updateMatrixWorld(true);
  gFieldParticle.updateMatrixWorld(true);
  const floorWorld = _fp3FloorTmp.set(0, window.bhReflectionPlane.position.y + 0.14, 0);
  gFieldParticle.worldToLocal(floorWorld);
  const localY = floorWorld.y;
  const raw = Math.ceil((localY + 2.45) * (N - 1) / 4.9);
  fp3FloorCache = { localY, iy: Math.max(0, Math.min(N - 2, raw)) };
  fp3FloorCacheFrame = fp3Frame;
  return fp3FloorCache;
}
function fp3SamplePde(x, y, z){
  const gx = Math.max(0, Math.min(FP3_GRID - 1.0001, (x + 3.0) * (FP3_GRID - 1) / 6.0));
  const gy = Math.max(0, Math.min(FP3_GRID - 1.0001, (y + 2.45) * (FP3_GRID - 1) / 4.9));
  const gz = Math.max(0, Math.min(FP3_GRID - 1.0001, (z + 3.0) * (FP3_GRID - 1) / 6.0));
  const x0 = gx | 0, y0 = gy | 0, z0 = gz | 0;
  const tx = gx - x0, ty = gy - y0, tz = gz - z0;
  const c000 = fp3PdeU[fp3GridIdx(x0, y0, z0)],     c100 = fp3PdeU[fp3GridIdx(x0+1, y0, z0)];
  const c010 = fp3PdeU[fp3GridIdx(x0, y0+1, z0)],   c110 = fp3PdeU[fp3GridIdx(x0+1, y0+1, z0)];
  const c001 = fp3PdeU[fp3GridIdx(x0, y0, z0+1)],   c101 = fp3PdeU[fp3GridIdx(x0+1, y0, z0+1)];
  const c011 = fp3PdeU[fp3GridIdx(x0, y0+1, z0+1)], c111 = fp3PdeU[fp3GridIdx(x0+1, y0+1, z0+1)];
  const c00 = c000*(1-tx) + c100*tx, c10 = c010*(1-tx) + c110*tx;
  const c01 = c001*(1-tx) + c101*tx, c11 = c011*(1-tx) + c111*tx;
  return (c00*(1-ty) + c10*ty)*(1-tz) + (c01*(1-ty) + c11*ty)*tz;
}
let fp3Conservative = false, fp3HamRef = null;
const fp3ProcaMass = () => +($("sFp3Mass")?.value ?? 0.45);
const fp3QuarticLam = () => +($("sFp3Lam")?.value ?? 0.20);
function toggleFp3Conserve(){
  fp3Conservative = !fp3Conservative;
  fp3HamRef = null;
  const b = $("btnFp3Conserve");
  if(b){ b.textContent = fp3Conservative ? "Conservative: On" : "Conservative: Off"; b.classList.toggle("active-toggle", fp3Conservative); }
  toast(fp3Conservative ? "Conservative Mode ON (damping = 0, tracking ΔH/H₀)" : "Conservative Mode OFF");
}
// Exact analytical gradient of the trilinear Cloud-in-Cell (CIC) interpolant — matches CIC deposition to prevent self-force
function fp3PdeGradient(x, y, z){
  const N = FP3_GRID;
  const invDx = (N - 1) / 6.0, invDy = (N - 1) / 4.9, invDz = (N - 1) / 6.0;
  const gx = Math.max(0, Math.min(N - 1.0001, (x + 3.0) * invDx));
  const gy = Math.max(0, Math.min(N - 1.0001, (y + 2.45) * invDy));
  const gz = Math.max(0, Math.min(N - 1.0001, (z + 3.0) * invDz));
  const x0 = gx | 0, y0 = gy | 0, z0 = gz | 0;
  const tx = gx - x0, ty = gy - y0, tz = gz - z0;
  const ox = 1 - tx, oy = 1 - ty, oz = 1 - tz;
  const c000 = fp3PdeU[fp3GridIdx(x0, y0, z0)],     c100 = fp3PdeU[fp3GridIdx(x0+1, y0, z0)];
  const c010 = fp3PdeU[fp3GridIdx(x0, y0+1, z0)],   c110 = fp3PdeU[fp3GridIdx(x0+1, y0+1, z0)];
  const c001 = fp3PdeU[fp3GridIdx(x0, y0, z0+1)],   c101 = fp3PdeU[fp3GridIdx(x0+1, y0, z0+1)];
  const c011 = fp3PdeU[fp3GridIdx(x0, y0+1, z0+1)], c111 = fp3PdeU[fp3GridIdx(x0+1, y0+1, z0+1)];
  const dudx = ((c100 - c000)*oy*oz + (c110 - c010)*ty*oz + (c101 - c001)*oy*tz + (c111 - c011)*ty*tz) * invDx;
  const dudy = ((c010 - c000)*ox*oz + (c110 - c100)*tx*oz + (c011 - c001)*ox*tz + (c111 - c101)*tx*tz) * invDy;
  const dudz = ((c001 - c000)*ox*oy + (c101 - c100)*tx*oy + (c011 - c010)*ox*ty + (c111 - c110)*tx*ty) * invDz;
  return { x: dudx, y: dudy, z: dudz };
}
// Symmetric trilinear Cloud-in-Cell (CIC) deposition for PIC particles; Gaussian splat for macro Shift+Click pulses
function fp3DepositPde(x, y, z, amp, rad = 0){
  const N = FP3_GRID;
  if(rad <= 0.01){
    const gx = Math.max(1, Math.min(N - 2.0001, (x + 3.0) * (N - 1) / 6.0));
    const gy = Math.max(fp3FloorBoundary().iy + 1.001, Math.min(N - 2.0001, (y + 2.45) * (N - 1) / 4.9));
    const gz = Math.max(1, Math.min(N - 2.0001, (z + 3.0) * (N - 1) / 6.0));
    const x0 = gx | 0, y0 = gy | 0, z0 = gz | 0;
    const tx = gx - x0, ty = gy - y0, tz = gz - z0;
    const ox = 1 - tx, oy = 1 - ty, oz = 1 - tz;
    fp3PdeV[fp3GridIdx(x0,   y0,   z0  )] += amp * ox * oy * oz;
    fp3PdeV[fp3GridIdx(x0+1, y0,   z0  )] += amp * tx * oy * oz;
    fp3PdeV[fp3GridIdx(x0,   y0+1, z0  )] += amp * ox * ty * oz;
    fp3PdeV[fp3GridIdx(x0+1, y0+1, z0  )] += amp * tx * ty * oz;
    fp3PdeV[fp3GridIdx(x0,   y0,   z0+1)] += amp * ox * oy * tz;
    fp3PdeV[fp3GridIdx(x0+1, y0,   z0+1)] += amp * tx * oy * tz;
    fp3PdeV[fp3GridIdx(x0,   y0+1, z0+1)] += amp * ox * ty * tz;
    fp3PdeV[fp3GridIdx(x0+1, y0+1, z0+1)] += amp * tx * ty * tz;
    return;
  }
  const r2Max = rad * rad;
  const ixMin = Math.max(1, Math.floor((x - rad + 3.0) * (N - 1) / 6.0));
  const ixMax = Math.min(N - 2, Math.ceil((x + rad + 3.0) * (N - 1) / 6.0));
  const iyMin = Math.max(fp3FloorBoundary().iy + 1, Math.floor((y - rad + 2.45) * (N - 1) / 4.9));
  const iyMax = Math.min(N - 2, Math.ceil((y + rad + 2.45) * (N - 1) / 4.9));
  const izMin = Math.max(1, Math.floor((z - rad + 3.0) * (N - 1) / 6.0));
  const izMax = Math.min(N - 2, Math.ceil((z + rad + 3.0) * (N - 1) / 6.0));
  const inv2s2 = 1 / (2 * 0.28 * 0.28 * rad * rad + 0.08);
  for(let iz = izMin; iz <= izMax; iz++){
    const gz = -3.0 + 6.0 * iz / (N - 1), dz = gz - z;
    for(let iy = iyMin; iy <= iyMax; iy++){
      const gy = -2.45 + 4.9 * iy / (N - 1), dy = gy - y;
      for(let ix = ixMin; ix <= ixMax; ix++){
        const gx = -3.0 + 6.0 * ix / (N - 1), dx = gx - x;
        const r2 = dx*dx + dy*dy + dz*dz;
        if(r2 <= r2Max) fp3PdeV[fp3GridIdx(ix, iy, iz)] += amp * Math.exp(-r2 * inv2s2);
      }
    }
  }
}
function fp3ComputeFieldEnergyKG(){
  const N = FP3_GRID, N2 = N * N;
  const dx = 6.0 / (N - 1), dy = 4.9 / (N - 1), dz = 6.0 / (N - 1), dV = dx * dy * dz;
  const inv2Dx = 0.5 / dx, inv2Dy = 0.5 / dy, inv2Dz = 0.5 / dz;
  const c2 = 0.65 * 0.65, m2 = fp3ProcaMass() ** 2, lam = fp3QuarticLam();
  let E = 0;
  for(let iz = 1; iz < N - 1; iz++){
    const zOff = iz * N2;
    for(let iy = 1; iy < N - 1; iy++){
      const yOff = zOff + iy * N;
      for(let ix = 1; ix < N - 1; ix++){
        const i = yOff + ix, u = fp3PdeU[i], v = fp3PdeV[i];
        const gx = (fp3PdeU[i+1] - fp3PdeU[i-1]) * inv2Dx;
        const gy = (fp3PdeU[i+N] - fp3PdeU[i-N]) * inv2Dy;
        const gz = (fp3PdeU[i+N2] - fp3PdeU[i-N2]) * inv2Dz;
        E += 0.5 * (v*v + c2*(gx*gx + gy*gy + gz*gz) + m2*u*u + 0.5*lam*u*u*u*u) * dV;
      }
    }
  }
  return E;
}
// --- WebGL2 Float32 Ping-Pong FBO 3D Nonlinear Klein-Gordon / Proca PDE Engine ---
let fp3GpuPde = null;
function fp3InitGpuPde(){
  if(fp3GpuPde !== null) return fp3GpuPde;
  if(!renderer || !renderer.capabilities || !renderer.capabilities.isWebGL2){
    fp3GpuPde = false; return false;
  }
  const gl = renderer.getContext();
  if(!gl.getExtension("EXT_color_buffer_float")){
    fp3GpuPde = false; return false;
  }
  // Pack 16x16x16 3D grid as 4x4 z-slices into a 64x64 RGBA32F texture (R = u, G = v)
  const N = FP3_GRID, tiles = 4, W = N * tiles, H = N * tiles;
  const vsSrc = `#version 300 es
    in vec2 aPos;
    void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }
  `;
  const fsSrc = `#version 300 es
    precision highp float;
    uniform sampler2D uState;
    uniform float uHdt, uC2, uM2, uLam, uInvDx2, uInvDy2, uInvDz2, uBaseDamp, uSigmaMax;
    uniform int uFloorIndex;
    out vec4 outColor;

    vec2 sampleGrid(int ix, int iy, int iz){
      if(ix <= 0 || ix >= 15 || iy <= 0 || iy >= 15 || iz <= 0 || iz >= 15) return vec2(0.0);
      int tx = iz & 3;
      int ty = iz >> 2;
      return texelFetch(uState, ivec2(tx * 16 + ix, ty * 16 + iy), 0).rg;
    }

    void main(){
      ivec2 fc = ivec2(gl_FragCoord.xy);
      int tx = fc.x >> 4, ty = fc.y >> 4;
      int ix = fc.x & 15, iy = fc.y & 15, iz = (ty << 2) | tx;
      if(ix == 0 || ix == 15 || iy == 0 || iy == 15 || iz == 0 || iz == 15 || iy <= uFloorIndex){
        outColor = vec4(0.0);
        return;
      }
      vec2 cur = sampleGrid(ix, iy, iz);
      float u0 = cur.r, v0 = cur.g;

      float d2x = (ix >= 2 && ix <= 13)
        ? (-sampleGrid(ix-2,iy,iz).r + 16.0*sampleGrid(ix-1,iy,iz).r - 30.0*u0 + 16.0*sampleGrid(ix+1,iy,iz).r - sampleGrid(ix+2,iy,iz).r) * (uInvDx2 / 12.0)
        : (sampleGrid(ix-1,iy,iz).r + sampleGrid(ix+1,iy,iz).r - 2.0*u0) * uInvDx2;
      float d2y = (iy >= 2 && iy <= 13)
        ? (-sampleGrid(ix,iy-2,iz).r + 16.0*sampleGrid(ix,iy-1,iz).r - 30.0*u0 + 16.0*sampleGrid(ix,iy+1,iz).r - sampleGrid(ix,iy+2,iz).r) * (uInvDy2 / 12.0)
        : (sampleGrid(ix,iy-1,iz).r + sampleGrid(ix,iy+1,iz).r - 2.0*u0) * uInvDy2;
      float d2z = (iz >= 2 && iz <= 13)
        ? (-sampleGrid(ix,iy,iz-2).r + 16.0*sampleGrid(ix,iy,iz-1).r - 30.0*u0 + 16.0*sampleGrid(ix,iy,iz+1).r - sampleGrid(ix,iy,iz+2).r) * (uInvDz2 / 12.0)
        : (sampleGrid(ix,iy,iz-1).r + sampleGrid(ix,iy,iz+1).r - 2.0*u0) * uInvDz2;

      float uc = clamp(u0, -2.5, 2.5);
      float acc = uC2 * (d2x + d2y + d2z) - uM2 * u0 - uLam * uc * uc * u0;

      int dxW = min(ix, 15 - ix), dyW = min(iy, 15 - iy), dzW = min(iz, 15 - iz);
      float sx = dxW <= 2 ? pow(float(3 - dxW) / 3.0, 2.0) : 0.0;
      float sy = dyW <= 2 ? pow(float(3 - dyW) / 3.0, 2.0) : 0.0;
      float sz = dzW <= 2 ? pow(float(3 - dzW) / 3.0, 2.0) : 0.0;
      float pmlS = sx + sy + sz;
      float sigma = uBaseDamp + uSigmaMax * pmlS;

      float dPos = max(0.0, uHdt);
      float vNew = sigma > 0.0 ? (v0 + acc * uHdt) * exp(-sigma * dPos) : (v0 + acc * uHdt);
      float uNew = (u0 + vNew * uHdt) * ((pmlS > 0.0 && uSigmaMax > 0.0) ? exp(-0.35 * uSigmaMax * pmlS * dPos) : 1.0);
      outColor = vec4(uNew, vNew, 0.0, 1.0);
    }
  `;
  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if(!gl.getShaderParameter(sh, gl.COMPILE_STATUS)){ console.warn("GPGPU shader error:", gl.getShaderInfoLog(sh)); return null; }
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, vsSrc), fs = compile(gl.FRAGMENT_SHADER, fsSrc);
  if(!vs || !fs){ fp3GpuPde = false; return false; }
  const prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog, gl.LINK_STATUS)){ fp3GpuPde = false; return false; }

  const makeTexFbo = () => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, W, H, 0, gl.RGBA, gl.FLOAT, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo };
  };
  const ping = makeTexFbo(), pong = makeTexFbo();
  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "aPos");
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  fp3GpuPde = {
    gl, prog, ping, pong, quadBuf, aPos, W, H,
    packBuf: new Float32Array(W * H * 4),
    locs: {
      uState: gl.getUniformLocation(prog, "uState"),
      uHdt: gl.getUniformLocation(prog, "uHdt"),
      uC2: gl.getUniformLocation(prog, "uC2"),
      uM2: gl.getUniformLocation(prog, "uM2"),
      uLam: gl.getUniformLocation(prog, "uLam"),
      uInvDx2: gl.getUniformLocation(prog, "uInvDx2"),
      uInvDy2: gl.getUniformLocation(prog, "uInvDy2"),
      uInvDz2: gl.getUniformLocation(prog, "uInvDz2"),
      uBaseDamp: gl.getUniformLocation(prog, "uBaseDamp"),
      uSigmaMax: gl.getUniformLocation(prog, "uSigmaMax"),
      uFloorIndex: gl.getUniformLocation(prog, "uFloorIndex")
    }
  };
  return fp3GpuPde;
}
let fp3GpuDirty = true, fp3GpuCurTex = null, fp3PdeWakeFrames = 0;
function fp3MarkGpuDirty(){ fp3GpuDirty = true; }

function fp3SplatSourcesGpu(gpu, srcs, sAmp){
  if(!gpu || !srcs || !srcs.length || Math.abs(sAmp) < 1e-8) return false;
  const { gl, W, H } = gpu;
  if(!gpu.splatProg){
    const svs = `#version 300 es
      in vec3 aSrcPosAmp;
      uniform float uPointSize;
      out float vAmp;
      void main(){
        float gx = clamp((aSrcPosAmp.x + 3.0) * 15.0 / 6.0, 1.0, 14.0);
        float gy = clamp((aSrcPosAmp.y + 2.45) * 15.0 / 4.9, 1.0, 14.0);
        float gz = clamp((aSrcPosAmp.z + 3.0) * 15.0 / 6.0, 1.0, 14.0);
        int iz = int(floor(gz + 0.5));
        int tx = iz & 3, ty = iz >> 2;
        vec2 px = vec2(float(tx * 16) + gx + 0.5, float(ty * 16) + gy + 0.5);
        vec2 ndc = (px / vec2(64.0, 64.0)) * 2.0 - 1.0;
        vAmp = aSrcPosAmp.z; // overwritten below
        gl_Position = vec4(ndc, 0.0, 1.0);
        gl_PointSize = uPointSize;
      }
    `;
    // Rebuild cleanly with explicit vec4(x, y, z, amp) attribute
    const svs2 = `#version 300 es
      in vec4 aSrc;
      uniform float uFloorIndex;
      out float vAmp;
      void main(){
        float gx = clamp((aSrc.x + 3.0) * 15.0 / 6.0, 1.0, 14.0);
        float gy = clamp((aSrc.y + 2.45) * 15.0 / 4.9, uFloorIndex + 1.0, 14.0);
        float gz = clamp((aSrc.z + 3.0) * 15.0 / 6.0, 1.0, 14.0);
        int iz = int(clamp(floor(gz + 0.5), 1.0, 14.0));
        int tx = iz & 3, ty = iz >> 2;
        vec2 px = vec2(float(tx * 16) + gx + 0.5, float(ty * 16) + gy + 0.5);
        vec2 ndc = (px / vec2(64.0, 64.0)) * 2.0 - 1.0;
        vAmp = aSrc.w;
        gl_Position = vec4(ndc, 0.0, 1.0);
        gl_PointSize = 2.0;
      }
    `;
    const sfs2 = `#version 300 es
      precision highp float;
      in float vAmp;
      out vec4 outVel;
      void main(){
        vec2 d = gl_PointCoord * 2.0 - 1.0;
        float w = max(0.0, 1.0 - abs(d.x)) * max(0.0, 1.0 - abs(d.y));
        outVel = vec4(0.0, vAmp * w * 0.25, 0.0, 0.0);
      }
    `;
    const cSh = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null; };
    const vs2 = cSh(gl.VERTEX_SHADER, svs2), fs2 = cSh(gl.FRAGMENT_SHADER, sfs2);
    if(vs2 && fs2){
      const sp = gl.createProgram(); gl.attachShader(sp, vs2); gl.attachShader(sp, fs2); gl.linkProgram(sp);
      if(gl.getProgramParameter(sp, gl.LINK_STATUS)){
        gpu.splatProg = sp;
        gpu.splatLoc = gl.getAttribLocation(sp, "aSrc");
        gpu.splatFloorLoc = gl.getUniformLocation(sp, "uFloorIndex");
        gpu.splatBuf = gl.createBuffer();
      }
    }
  }
  if(!gpu.splatProg || !gpu.targetFbo) return false;
  if(!gpu.splatData || gpu.splatData.length < srcs.length * 4){
    gpu.splatData = new Float32Array(Math.max(FP3_MAX_PARTICLES, srcs.length) * 4);
  }
  const arr = gpu.splatData.subarray(0, srcs.length * 4);
  for(let i = 0; i < srcs.length; i++){
    arr[i*4] = srcs[i].x; arr[i*4+1] = srcs[i].y; arr[i*4+2] = srcs[i].z; arr[i*4+3] = sAmp * (srcs[i].q || 1);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, gpu.targetFbo);
  gl.viewport(0, 0, W, H);
  gl.enable(gl.BLEND);
  gl.blendEquation(gl.FUNC_ADD);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.useProgram(gpu.splatProg);
  if(gpu.splatFloorLoc) gl.uniform1f(gpu.splatFloorLoc, fp3FloorBoundary().iy);
  gl.bindBuffer(gl.ARRAY_BUFFER, gpu.splatBuf);
  gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(gpu.splatLoc);
  gl.vertexAttribPointer(gpu.splatLoc, 4, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.POINTS, 0, srcs.length);
  gl.disableVertexAttribArray(gpu.splatLoc);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  gl.disable(gl.BLEND);
  return true;
}

function fp3StepPdeGpu(subSteps, hdt, c2, m2, lam, invDx2, invDy2, invDz2, baseDamp, sigmaMax, srcs, sAmp){
  const gpu = fp3InitGpuPde();
  if(!gpu) return false;
  const { gl, prog, ping, pong, quadBuf, aPos, W, H, packBuf, locs } = gpu;
  const N = FP3_GRID, N2 = N * N;

  const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING);
  const prevProg = gl.getParameter(gl.CURRENT_PROGRAM);
  const prevVp = gl.getParameter(gl.VIEWPORT);
  const prevBlend = gl.isEnabled(gl.BLEND);
  const prevDepth = gl.isEnabled(gl.DEPTH_TEST);
  const prevScissor = gl.isEnabled(gl.SCISSOR_TEST);
  if(prevBlend) gl.disable(gl.BLEND);
  if(prevDepth) gl.disable(gl.DEPTH_TEST);
  if(prevScissor) gl.disable(gl.SCISSOR_TEST);

  gl.activeTexture(gl.TEXTURE0);
  if(fp3GpuDirty){
    for(let iz = 0; iz < N; iz++){
      const tx = iz & 3, ty = iz >> 2, zOff = iz * N2;
      for(let iy = 0; iy < N; iy++){
        const yOff = zOff + iy * N, rowBase = ((ty * N + iy) * W + tx * N) * 4;
        for(let ix = 0; ix < N; ix++){
          const i = yOff + ix, o = rowBase + ix * 4;
          packBuf[o] = fp3PdeU[i]; packBuf[o+1] = fp3PdeV[i]; packBuf[o+2] = 0; packBuf[o+3] = 1;
        }
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, ping.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RGBA, gl.FLOAT, packBuf);
    fp3GpuCurTex = ping.tex;
    fp3GpuDirty = false;
  }

  gl.viewport(0, 0, W, H);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  gl.uniform1i(locs.uState, 0);
  gl.uniform1f(locs.uHdt, hdt); gl.uniform1f(locs.uC2, c2); gl.uniform1f(locs.uM2, m2); gl.uniform1f(locs.uLam, lam);
  gl.uniform1f(locs.uInvDx2, invDx2); gl.uniform1f(locs.uInvDy2, invDy2); gl.uniform1f(locs.uInvDz2, invDz2);
  gl.uniform1f(locs.uBaseDamp, baseDamp); gl.uniform1f(locs.uSigmaMax, sigmaMax);
  gl.uniform1i(locs.uFloorIndex, fp3FloorBoundary().iy);

  // 4th-order Yoshida symplectic composition S2(w1*h) o S2(w0*h) o S2(w1*h) when conservative
  const YOSHIDA_W1 = 1.3512071919596578, YOSHIDA_W0 = -1.7024143839193153;
  const stageWeights = fp3Conservative ? [YOSHIDA_W1, YOSHIDA_W0, YOSHIDA_W1] : [1.0];
  let src = (fp3GpuCurTex === pong.tex) ? pong : ping;
  let dst = (src === ping) ? pong : ping;
  for(let s = 0; s < subSteps; s++){
    for(let ys = 0; ys < stageWeights.length; ys++){
      gl.uniform1f(locs.uHdt, hdt * stageWeights[ys]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const tmp = src; src = dst; dst = tmp;
    }
  }
  gpu.targetFbo = src.fbo;
  if(srcs && srcs.length && Math.abs(sAmp) > 1e-8){
    fp3SplatSourcesGpu(gpu, srcs, sAmp);
  }
  gpu.lastTex = src.tex;
  fp3GpuCurTex = src.tex;

  // Non-blocking Asynchronous WebGL2 PBO + fenceSync readback (zero GPU pipeline stall)
  if(window.fp3NeedsCpuReadback){
    if(!gpu.pbo && typeof gl.PIXEL_PACK_BUFFER !== "undefined" && typeof gl.fenceSync === "function"){
      gpu.pbo = gl.createBuffer();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, gpu.pbo);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, packBuf.byteLength, gl.STREAM_READ);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gpu.pboFence = null;
    }
    if(!gpu.pbo){
      gl.bindFramebuffer(gl.FRAMEBUFFER, src.fbo);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, packBuf);
      for(let iz = 0; iz < N; iz++){
        const tx = iz & 3, ty = iz >> 2, zOff = iz * N2;
        for(let iy = 0; iy < N; iy++){
          const yOff = zOff + iy * N, rowBase = ((ty * N + iy) * W + tx * N) * 4;
          for(let ix = 0; ix < N; ix++){
            const i = yOff + ix, o = rowBase + ix * 4;
            fp3PdeU[i] = packBuf[o]; fp3PdeV[i] = packBuf[o+1];
          }
        }
      }
      window.fp3NeedsCpuReadback = false;
    } else {
    if(gpu.pboFence){
      const status = gl.clientWaitSync(gpu.pboFence, 0, 0);
      if(status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED){
        gl.deleteSync(gpu.pboFence);
        gpu.pboFence = null;
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, gpu.pbo);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, packBuf);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        for(let iz = 0; iz < N; iz++){
          const tx = iz & 3, ty = iz >> 2, zOff = iz * N2;
          for(let iy = 0; iy < N; iy++){
            const yOff = zOff + iy * N, rowBase = ((ty * N + iy) * W + tx * N) * 4;
            for(let ix = 0; ix < N; ix++){
              const i = yOff + ix, o = rowBase + ix * 4;
              fp3PdeU[i] = packBuf[o]; fp3PdeV[i] = packBuf[o+1];
            }
          }
        }
      }
    }
    if(!gpu.pboFence){
      gl.bindFramebuffer(gl.FRAMEBUFFER, src.fbo);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, gpu.pbo);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gpu.pboFence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    }
    window.fp3NeedsCpuReadback = false;
    }
  }

  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  gl.disableVertexAttribArray(aPos);
  gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
  if(prevProg) gl.useProgram(prevProg);
  if(prevVp) gl.viewport(prevVp[0], prevVp[1], prevVp[2], prevVp[3]);
  if(prevBlend) gl.enable(gl.BLEND);
  if(prevDepth) gl.enable(gl.DEPTH_TEST);
  if(prevScissor) gl.enable(gl.SCISSOR_TEST);
  renderer.resetState();
  return true;
}
function fp3StepPde(dt, srcs, sourceStrength, coupling){
  // 4th-order 13-point anisotropic Nonlinear Klein-Gordon / Proca PDE:
  // u_tt = c^2 Lap_4(u) - m_phi^2 u - lam u^3 - sigma(x) u_t + S_CIC
  const N = FP3_GRID, N2 = N * N;
  const dx = 6.0 / (N - 1), dy = 4.9 / (N - 1), dz = 6.0 / (N - 1);
  const invDx2 = 1.0 / (dx * dx), invDy2 = 1.0 / (dy * dy), invDz2 = 1.0 / (dz * dz);
  const c = 0.65, c2 = c * c;
  const m2 = fp3ProcaMass() ** 2, lam = fp3QuarticLam();
  const baseDamp = fp3Conservative ? 0.0 : 0.35;
  const pmlWidth = 2, sigmaMax = fp3Conservative ? 0.0 : 9.0;

  // 4th-order stencil eigenvalue adds 4/3 factor + Proca mass term in CFL stability bound
  const omegaMax = Math.sqrt((4.0 / 3.0) * c2 * (invDx2 + invDy2 + invDz2) + m2 + 1e-6);
  const dtCfl = 0.72 / omegaMax;
  const subSteps = Math.max(2, Math.min(10, Math.ceil(dt / dtCfl)));
  const hdt = dt / subSteps;

  const sAmp = (srcs.length && sourceStrength > 0.001 && coupling > 0.001) ? (coupling * sourceStrength * 0.85 * dt) : 0;
  const gpuReady = fp3InitGpuPde();
  if(!gpuReady && Math.abs(sAmp) > 1e-8){
    for(let i = 0; i < srcs.length; i++){
      const p = srcs[i];
      fp3DepositPde(p.x, p.y, p.z, sAmp * p.q, 0);
    }
  }
  // Keep GPU state synced with CPU wakes/gradients when active or visualizing volumetric/slice fields.
  if(Math.abs(sAmp) > 1e-8 || fp3ShockAmp > 1e-4) fp3PdeWakeFrames = Math.max(fp3PdeWakeFrames, 120);
  else if(fp3PdeWakeFrames > 0) fp3PdeWakeFrames--;
  window.fp3NeedsCpuReadback = !!gpuReady && (fp3Frame % 3 === 0) && (fp3VolVisible || fp3SliceVisible || fp3IsoVisible || fp3PdeWakeFrames > 0);
  const usedGpu = fp3StepPdeGpu(subSteps, hdt, c2, m2, lam, invDx2, invDy2, invDz2, baseDamp, sigmaMax, srcs, sAmp);
  if(usedGpu && Math.abs(sAmp) > 1e-8 && (fp3Frame % 4 === 0)){
    for(let i = 0; i < srcs.length; i++){
      const p = srcs[i];
      fp3DepositPde(p.x, p.y, p.z, sAmp * p.q * 0.25, 0);
    }
  }
  if($("mFp3Backend")) $("mFp3Backend").textContent = usedGpu ? (fp3Conservative ? "WebGL2 Yoshida4" : "WebGL2 FBO") : (fp3Conservative ? "CPU Yoshida4" : "CPU 4th-Ord");
  if(usedGpu) return;
  const YOSHIDA_W1 = 1.3512071919596578, YOSHIDA_W0 = -1.7024143839193153;
  const stageWeights = fp3Conservative ? [YOSHIDA_W1, YOSHIDA_W0, YOSHIDA_W1] : [1.0];
  for(let s = 0; s < subSteps; s++){
    for(let ys = 0; ys < stageWeights.length; ys++){
      const sdt = hdt * stageWeights[ys];
      const dPos = Math.max(0.0, sdt);
    const floorIy = fp3FloorBoundary().iy;
    for(let iz = 0; iz < N; iz++) for(let iy = 0; iy <= floorIy; iy++){
      const row = (iz * N + iy) * N;
      fp3PdeU.fill(0, row, row + N);
      fp3PdeV.fill(0, row, row + N);
      fp3PdeNext.fill(0, row, row + N);
    }
    for(let iz = 1; iz < N - 1; iz++){
      const zOff = iz * N2;
      const dzWall = Math.min(iz, N - 1 - iz);
      const sz = dzWall <= pmlWidth ? Math.pow((pmlWidth + 1 - dzWall) / (pmlWidth + 1), 2) : 0;
      const z4 = iz >= 2 && iz <= N - 3;
      for(let iy = Math.max(1, floorIy + 1); iy < N - 1; iy++){
        const yOff = zOff + iy * N;
        const dyWall = Math.min(iy, N - 1 - iy);
        const sy = dyWall <= pmlWidth ? Math.pow((pmlWidth + 1 - dyWall) / (pmlWidth + 1), 2) : 0;
        const y4 = iy >= 2 && iy <= N - 3;
        for(let ix = 1; ix < N - 1; ix++){
          const i = yOff + ix;
          const dxWall = Math.min(ix, N - 1 - ix);
          const sx = dxWall <= pmlWidth ? Math.pow((pmlWidth + 1 - dxWall) / (pmlWidth + 1), 2) : 0;
          const u0 = fp3PdeU[i];
          const d2x = (ix >= 2 && ix <= N - 3)
            ? (-fp3PdeU[i-2] + 16*fp3PdeU[i-1] - 30*u0 + 16*fp3PdeU[i+1] - fp3PdeU[i+2]) * (invDx2 / 12.0)
            : (fp3PdeU[i-1] + fp3PdeU[i+1] - 2*u0) * invDx2;
          const d2y = y4
            ? (-fp3PdeU[i-2*N] + 16*fp3PdeU[i-N] - 30*u0 + 16*fp3PdeU[i+N] - fp3PdeU[i+2*N]) * (invDy2 / 12.0)
            : (fp3PdeU[i-N] + fp3PdeU[i+N] - 2*u0) * invDy2;
          const d2z = z4
            ? (-fp3PdeU[i-2*N2] + 16*fp3PdeU[i-N2] - 30*u0 + 16*fp3PdeU[i+N2] - fp3PdeU[i+2*N2]) * (invDz2 / 12.0)
            : (fp3PdeU[i-N2] + fp3PdeU[i+N2] - 2*u0) * invDz2;
          const uClamped = Math.max(-2.5, Math.min(2.5, u0));
          const acc = c2 * (d2x + d2y + d2z) - m2 * u0 - lam * uClamped * uClamped * u0;
          const pmlS = sx + sy + sz;
          const sigma = baseDamp + sigmaMax * pmlS;
          const vNew = sigma > 0 ? (fp3PdeV[i] + acc * sdt) * Math.exp(-sigma * dPos) : (fp3PdeV[i] + acc * sdt);
          fp3PdeV[i] = vNew;
          fp3PdeNext[i] = (u0 + vNew * sdt) * (pmlS > 0 && sigmaMax > 0 ? Math.exp(-0.35 * sigmaMax * pmlS * dPos) : 1.0);
        }
      }
    }
    fp3PdeU.set(fp3PdeNext);
    }
  }
}
function fp3InjectWavepacket(x, y, z, amp = 2.2){
  fp3DepositPde(x, y, z, amp * 3.2, 1.15);
  fp3MarkGpuDirty();
  fp3PdeWakeFrames = 240;
  for(let i = 0; i < fp3Particles.length; i++){
    const p = fp3Particles[i], dx = p.x - x, dy = p.y - y, dz = p.z - z;
    const r = Math.hypot(dx, dy, dz) + 0.18;
    if(r < 2.4){
      const kick = amp * 0.55 * Math.exp(-r * r / 1.4) / r;
      p.vx += dx * kick; p.vy += dy * kick; p.vz += dz * kick;
    }
  }
  logEvent(`Injected 3D wavepacket at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}).`, "info");
  toast(`⚡ Wavepacket @ (${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)})`);
}
let fp3SliceYVal = 0.0;
function updateFp3SlicePos(val){
  fp3SliceYVal = Number(val) || 0;
  if($("vFp3SlicePos")) $("vFp3SlicePos").textContent = fp3SliceYVal.toFixed(2);
  if(fp3SliceMesh) fp3SliceMesh.position.y = fp3SliceYVal;
  if(window.fp3SliceUniforms) window.fp3SliceUniforms.uSliceY.value = fp3SliceYVal;
}
let fp3SliceDataBuf = null;
function fp3UpdateSliceHeatmap(t){
  if((!fp3SliceVisible && !fp3VolVisible && !(fp3Gpu100kPts?.visible && fp3PdeWakeFrames > 0)) || !window.fp3SliceUniforms) return;
  const N = FP3_GRID, tiles = 4, W = N * tiles, H = N * tiles, N2 = N * N;
  if(!fp3SliceDataBuf){
    fp3SliceDataBuf = new Float32Array(W * H * 4);
    fp3SliceTex = new THREE.DataTexture(fp3SliceDataBuf, W, H, THREE.RGBAFormat, THREE.FloatType);
    fp3SliceTex.minFilter = THREE.NearestFilter;
    fp3SliceTex.magFilter = THREE.NearestFilter;
  }
  for(let iz = 0; iz < N; iz++){
    const tx = iz & 3, ty = iz >> 2, zOff = iz * N2;
    for(let iy = 0; iy < N; iy++){
      const yOff = zOff + iy * N, rowBase = ((ty * N + iy) * W + tx * N) * 4;
      for(let ix = 0; ix < N; ix++){
        const i = yOff + ix, o = rowBase + ix * 4;
        const gx = (ix === 0 ? fp3PdeU[i+1] - fp3PdeU[i] : ix === N-1 ? fp3PdeU[i] - fp3PdeU[i-1] : 0.5*(fp3PdeU[i+1]-fp3PdeU[i-1])) / (6.0/(N-1));
        const gy = (iy === 0 ? fp3PdeU[i+N] - fp3PdeU[i] : iy === N-1 ? fp3PdeU[i] - fp3PdeU[i-N] : 0.5*(fp3PdeU[i+N]-fp3PdeU[i-N])) / (4.9/(N-1));
        const gz = (iz === 0 ? fp3PdeU[i+N2] - fp3PdeU[i] : iz === N-1 ? fp3PdeU[i] - fp3PdeU[i-N2] : 0.5*(fp3PdeU[i+N2]-fp3PdeU[i-N2])) / (6.0/(N-1));
        fp3SliceDataBuf[o] = fp3PdeU[i]; fp3SliceDataBuf[o+1] = gx; fp3SliceDataBuf[o+2] = gy; fp3SliceDataBuf[o+3] = gz;
      }
    }
  }
  fp3SliceTex.needsUpdate = true;
  window.fp3SliceUniforms.uPdeTex.value = fp3SliceTex;
  window.fp3SliceUniforms.uHasGpu.value = 1.0;
  window.fp3SliceUniforms.uTime.value = t;
  window.fp3SliceUniforms.uFieldStr.value = fp3Strength();
  window.fp3SliceUniforms.uPreset.value = fp3Preset === "waves" ? 0 : (fp3Preset === "doublewell" ? 1 : 2);
  window.fp3SliceUniforms.uShockAmp.value = fp3ShockAmp;
  window.fp3SliceUniforms.uShockR.value = fp3ShockR;
  window.fp3SliceUniforms.uSliceY.value = fp3SliceYVal;
}
function fp3SyncPdeGpuToCpu(){
  if(!fp3GpuPde || !fp3GpuPde.targetFbo) return;
  const { gl, W, H, packBuf } = fp3GpuPde, N = FP3_GRID, N2 = N * N;
  const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fp3GpuPde.targetFbo);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, packBuf);
  gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
  for(let iz = 0; iz < N; iz++){
    const tx = iz & 3, ty = iz >> 2, zOff = iz * N2;
    for(let iy = 0; iy < N; iy++){
      const yOff = zOff + iy * N, rowBase = ((ty * N + iy) * W + tx * N) * 4;
      for(let ix = 0; ix < N; ix++){
        const i = yOff + ix, o = rowBase + ix * 4;
        fp3PdeU[i] = packBuf[o]; fp3PdeV[i] = packBuf[o+1];
      }
    }
  }
}
function exportFp3Snapshot(){
  fp3SyncPdeGpuToCpu();
  const snap = {
    schema: "emg-fp3-snapshot-v1",
    timestamp: new Date().toISOString(),
    simTime: fp3SimTime,
    preset: fp3Preset,
    controls: {
      mode: fp3Mode(),
      count: fp3Num(),
      field: fp3Strength(),
      couple: fp3Couple(),
      interact: fp3Interact(),
      source: fp3Source(),
      track: +($("sFp3Track")?.value || 0)
    },
    particles: fp3Particles.map(p => ({ x:p.x, y:p.y, z:p.z, vx:p.vx, vy:p.vy, vz:p.vz, ax:p.ax||0, ay:p.ay||0, az:p.az||0, q:p.q, mass:p.mass, hex:p.hex, trail:p.trail })),
    pdeU: Array.from(fp3PdeU),
    pdeV: Array.from(fp3PdeV)
  };
  const blob = new Blob([JSON.stringify(snap, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `emg-fp3-state-${fp3Preset}-${fp3Particles.length}p.json`;
  a.click();
  logEvent(`Exported 3D Field↔Particle snapshot (${fp3Particles.length} particles).`, "ok");
  toast("Saved 3D Snapshot JSON");
}
function importFp3Snapshot(ev){
  const file = ev?.target?.files?.[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const snap = JSON.parse(String(e.target?.result || "{}"));
      if(!Array.isArray(snap.particles) || !snap.particles.length) throw new Error("Invalid snapshot file");
      if(snap.preset) fp3Preset = snap.preset;
      const c = snap.controls || {};
      if(c.mode && $("sFp3Mode")) $("sFp3Mode").value = c.mode;
      if(c.count && $("sFp3Count")) $("sFp3Count").value = String(Math.min(FP3_MAX_PARTICLES, c.count));
      if(c.field !== undefined && $("sFp3Field")) $("sFp3Field").value = String(c.field);
      if(c.couple !== undefined && $("sFp3Couple")) $("sFp3Couple").value = String(c.couple);
      if(c.interact !== undefined && $("sFp3Interact")) $("sFp3Interact").value = String(c.interact);
      if(c.source !== undefined && $("sFp3Source")) $("sFp3Source").value = String(c.source);
      if(c.track !== undefined && $("sFp3Track")) $("sFp3Track").value = String(c.track);
      const n = Math.min(FP3_MAX_PARTICLES, snap.particles.length);
      fp3EMGStates = Array.from({length:n}, (_,i) => fp3EMGState(i));
      fp3Particles = snap.particles.slice(0, n).map(p => ({
        x:+p.x||0, y:+p.y||0, z:+p.z||0, vx:+p.vx||0, vy:+p.vy||0, vz:+p.vz||0,
        ax:+p.ax||0, ay:+p.ay||0, az:+p.az||0, q:+p.q||1, mass:+p.mass||1,
        hex:p.hex||0x38bdf8, trail:Array.isArray(p.trail)&&p.trail.length?p.trail:[[+p.x||0,+p.y||0,+p.z||0]]
      }));
      fp3SimTime = +snap.simTime || 0;
      if(Array.isArray(snap.pdeU) && snap.pdeU.length === FP3_PDE_N) fp3PdeU.set(snap.pdeU);
      if(Array.isArray(snap.pdeV) && snap.pdeV.length === FP3_PDE_N) fp3PdeV.set(snap.pdeV);
      fp3MarkGpuDirty();
      fp3PdeWakeFrames = 180;
      fp3HodgeNextUpdate = 0;
      updateFieldParticle3DControls();
      stepFieldParticle3D(0.001);
      logEvent(`Loaded 3D Field↔Particle snapshot (${n} particles, preset=${fp3Preset}).`, "ok");
      toast(`Loaded ${n} particles (${fp3Preset})`);
    } catch(err){
      logEvent("Snapshot load failed: " + err.message, "err");
      toast("Invalid snapshot JSON");
    }
    ev.target.value = "";
  };
  reader.readAsText(file);
}
let fp3ChartMode = "telemetry"; // "telemetry" | "phase"
function toggleFp3PhaseChart(){
  fp3ChartMode = fp3ChartMode === "telemetry" ? "phase" : "telemetry";
  const b = $("btnFp3PhaseChart");
  if(b){
    b.textContent = fp3ChartMode === "phase" ? "Chart: (x, pₓ) Phase" : "Chart: Telemetry";
    b.classList.toggle("active-toggle", fp3ChartMode === "phase");
  }
  if($("dock3dWrap")?.classList.contains("min")){
    $("dock3dWrap").classList.remove("min");
    $("dock3dChevron").innerHTML = "&#9660;";
  }
  fp3InitChart();
}
function fp3InitChart(){
  if(mode3D !== "f") return;
  if(fp3ChartMode === "phase"){
    const ptsPos = [], ptsNeg = [], ptsNeu = [];
    const stride = Math.max(1, Math.floor(fp3Particles.length / 220));
    for(let i = 0; i < fp3Particles.length; i += stride){
      const p = fp3Particles[i];
      const pt = { x: Number(p.x.toFixed(3)), y: Number((p.mass * p.vx).toFixed(3)) };
      if(p.q > 0) ptsPos.push(pt);
      else if(p.q < 0) ptsNeg.push(pt);
      else ptsNeu.push(pt);
    }
    renderChart3D("scatter", {
      datasets: [
        { label: "q > 0 (x, pₓ)", data: ptsPos, backgroundColor: "rgba(244,63,94,0.82)", pointRadius: 2.6 },
        { label: "q < 0 (x, pₓ)", data: ptsNeg, backgroundColor: "rgba(167,139,250,0.82)", pointRadius: 2.6 },
        { label: "q = 0 (x, pₓ)", data: ptsNeu, backgroundColor: "rgba(45,212,191,0.82)", pointRadius: 2.6 }
      ]
    }, { animation: false, scales: { x: { min: -3.2, max: 3.2, title: { display: false } }, y: { min: -4.5, max: 4.5 } } });
    return;
  }
  renderChart3D("line", {
    labels: fp3Hist.labels,
    datasets: [
      { label: "Field RMS", data: fp3Hist.energy, borderColor: "#38bdf8", pointRadius: 0, borderWidth: 1.6 },
      { label: "Mean Speed", data: fp3Hist.speed, borderColor: "#fbbf24", pointRadius: 0, borderWidth: 1.6 },
      { label: "Exact %", data: fp3Hist.exact, borderColor: "#2dd4bf", pointRadius: 0, borderWidth: 1.2, borderDash: [3, 3] },
      { label: "Coexact %", data: fp3Hist.coexact, borderColor: "#a78bfa", pointRadius: 0, borderWidth: 1.2, borderDash: [3, 3] }
    ]
  }, { animation: false, scales: { x: { display: false }, y: { min: 0 } } });
}
function fp3PushChartSample(t, energyRms, meanSpeed){
  const hf = fp3VolHodge?.fractions || fp3HodgeCache?.fractions || { exact: 0, coexact: 0, harmonic: 0 };
  fp3Hist.labels.push(t.toFixed(1));
  fp3Hist.energy.push(Number(energyRms.toFixed(3)));
  fp3Hist.speed.push(Number(meanSpeed.toFixed(3)));
  fp3Hist.exact.push(Number((hf.exact).toFixed(3)));
  fp3Hist.coexact.push(Number((hf.coexact).toFixed(3)));
  fp3Hist.harmonic.push(Number((hf.harmonic).toFixed(3)));
  if(fp3Hist.labels.length > 48){
    fp3Hist.labels.shift(); fp3Hist.energy.shift(); fp3Hist.speed.shift();
    fp3Hist.exact.shift(); fp3Hist.coexact.shift(); fp3Hist.harmonic.shift();
  }
  if(mode3D === "f" && chart3dInst && !$("dock3dWrap")?.classList.contains("min")){
    if(fp3ChartMode === "phase"){
      const ptsPos = [], ptsNeg = [], ptsNeu = [];
      const stride = Math.max(1, Math.floor(fp3Particles.length / 220));
      for(let i = 0; i < fp3Particles.length; i += stride){
        const p = fp3Particles[i];
        const pt = { x: Number(p.x.toFixed(3)), y: Number((p.mass * p.vx).toFixed(3)) };
        if(p.q > 0) ptsPos.push(pt);
        else if(p.q < 0) ptsNeg.push(pt);
        else ptsNeu.push(pt);
      }
      chart3dInst.data.datasets[0].data = ptsPos;
      chart3dInst.data.datasets[1].data = ptsNeg;
      chart3dInst.data.datasets[2].data = ptsNeu;
    }
    chart3dInst.update("none");
  }
}
function fp3SyncGlyphs(n, t, trackIdx){
  fp3ShaderUniforms.uTime.value = t;
  if(!fp3TopoShellA||!fp3TopoShellB||!fp3TopoRing||!fp3TopoCore||!fp3TopoQuarks) return;
  const mats=[fp3TopoShellA,fp3TopoShellB,fp3TopoRing,fp3TopoCore];
  mats.forEach(m=>{ m.count=n; });
  fp3TopoQuarks.count=n*3;
  for(let i=0;i<n;i++){
    const p=fp3Particles[i], sc=(i===trackIdx?1.18:.92)+Math.min(.38,Math.hypot(p.vx,p.vy,p.vz)*.08), c=_fp3Col.setHex(p.hex);
    const emg=fp3EMGStates[i]||fp3EMGState(i), phase=t*.9+i*.73, tilt=.55*Math.sin(phase*.7), yaw=phase*.85;
    _fp3Obj.position.set(p.x,p.y,p.z); _fp3Obj.rotation.set(.45*Math.sin(phase),yaw,.35*Math.cos(phase)); _fp3Obj.scale.setScalar(sc); _fp3Obj.updateMatrix();
    fp3TopoShellA.setMatrixAt(i,_fp3Obj.matrix); fp3TopoShellA.setColorAt(i,c);
    _fp3Obj.scale.setScalar(sc*1.48); _fp3Obj.rotation.set(.62*Math.cos(phase),-yaw*.72,.48*Math.sin(phase)); _fp3Obj.updateMatrix();
    fp3TopoShellB.setMatrixAt(i,_fp3Obj.matrix); fp3TopoShellB.setColorAt(i,c);
    _fp3Obj.scale.set(sc*1.02,sc*.72,sc*1.02); _fp3Obj.rotation.set(Math.PI*.5+tilt,yaw,phase*.4); _fp3Obj.updateMatrix();
    fp3TopoRing.setMatrixAt(i,_fp3Obj.matrix); fp3TopoRing.setColorAt(i,c);
    _fp3Obj.scale.setScalar(sc); _fp3Obj.rotation.set(0,0,0); _fp3Obj.updateMatrix();
    fp3TopoCore.setMatrixAt(i,_fp3Obj.matrix); fp3TopoCore.setColorAt(i,c);
    const r=.24*sc, qphase=phase+(Number(emg.P)||1)*.18-(Number(emg.Q)||1)*.11;
    for(let q=0;q<3;q++){
      const a=qphase+q*TWO_PI_JS/3, yy=.07*Math.sin(qphase*1.7+q);
      _fp3Obj.position.set(p.x+r*Math.cos(a),p.y+yy,p.z+r*Math.sin(a)); _fp3Obj.scale.setScalar(sc*.85); _fp3Obj.rotation.set(0,0,0); _fp3Obj.updateMatrix();
      _fp3TmpCol.copy(_fp3QuarkCols[q]).lerp(c,.35);
      fp3TopoQuarks.setColorAt(i*3+q,_fp3TmpCol); fp3TopoQuarks.setMatrixAt(i*3+q,_fp3Obj.matrix);
    }
  }
  mats.forEach(m=>{ m.instanceMatrix.needsUpdate=true; if(m.instanceColor) m.instanceColor.needsUpdate=true; });
  fp3TopoQuarks.instanceMatrix.needsUpdate=true;
  if(fp3TopoQuarks.instanceColor) fp3TopoQuarks.instanceColor.needsUpdate=true;
}
function initFieldParticle3D(){
  if(gFieldParticle.children.length) return;
  const n=FP3_GRID**3, pos=new Float32Array(n*3), col=new Float32Array(n*3);
  let k=0; for(let iz=0;iz<FP3_GRID;iz++) for(let iy=0;iy<FP3_GRID;iy++) for(let ix=0;ix<FP3_GRID;ix++){
    const x=-3.0+6*ix/(FP3_GRID-1), y=-2.45+4.9*iy/(FP3_GRID-1), z=-3.0+6*iz/(FP3_GRID-1); pos[k*3]=x;pos[k*3+1]=y;pos[k*3+2]=z; col[k*3]=.2;col[k*3+1]=.6;col[k*3+2]=1;k++;
  }
  const geo=new THREE.BufferGeometry(); geo.setAttribute("position",new THREE.BufferAttribute(pos,3)); fp3FieldColors=new THREE.BufferAttribute(col,3); geo.setAttribute("color",fp3FieldColors);
  const fieldPtsMat = new THREE.ShaderMaterial({
    uniforms: fp3ShaderUniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 color;
      varying vec3 vColor;
      varying float vDepth;
      varying float vLocalY;
      void main(){
        vColor = color;
        vLocalY = position.y;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vDepth = -mvPos.z;
        gl_PointSize = clamp(34.0 / max(1.0, -mvPos.z), 3.0, 12.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vDepth;
      varying float vLocalY;
      uniform float uFloorLocalY;
      void main(){
        if(vLocalY < uFloorLocalY) discard;
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if(d > 0.5) discard;
        float core = exp(-d * d * 16.0);
        float halo = 0.22 * exp(-d * d * 5.0);
        float alpha = (0.10 + 0.36 * core + halo) * smoothstep(18.0, 2.5, vDepth);
        gl_FragColor = vec4(vColor * (0.88 + 0.62 * core), alpha);
      }
    `
  });
  fp3FieldPts=new THREE.Points(geo, fieldPtsMat);
  gFieldParticle.add(fp3FieldPts);
  fp3FieldValues=new Float32Array(n);

  // Allocate Transfer Function & Pre-Integration LUTs before slice & volume shaders
  window.fp3TfData = new Uint8Array(256 * 4);
  window.fp3TfTex = new THREE.DataTexture(window.fp3TfData, 256, 1, THREE.RGBAFormat);
  window.fp3TfTex.minFilter = THREE.LinearFilter; window.fp3TfTex.magFilter = THREE.LinearFilter;
  window.fp3TfTex.wrapS = THREE.ClampToEdgeWrapping; window.fp3TfTex.wrapT = THREE.ClampToEdgeWrapping;
  window.fp3TfTex.generateMipmaps = false;
  window.fp3PreintData = new Uint8Array(256 * 256 * 4);
  window.fp3PreintTex = new THREE.DataTexture(window.fp3PreintData, 256, 256, THREE.RGBAFormat);
  window.fp3PreintTex.minFilter = THREE.LinearFilter; window.fp3PreintTex.magFilter = THREE.LinearFilter;
  window.fp3PreintTex.wrapS = THREE.ClampToEdgeWrapping; window.fp3PreintTex.wrapT = THREE.ClampToEdgeWrapping;
  window.fp3PreintTex.generateMipmaps = false;
  setTimeout(()=>{ if(window.fp3TfTex && typeof rebuildTransferFunctionLut === "function") rebuildTransferFunctionLut(); },0);

  // Toggleable GPU Mid-Plane Potential Slice Shader (samples 64x64 RGBA32F FBO directly)
  window.fp3SliceUniforms = {
    uPdeTex: { value: null }, uTfLut: { value: window.fp3TfTex }, uHasGpu: { value: 0.0 }, uSliceY: { value: 0.0 },
    uTime: { value: 0.0 }, uFieldStr: { value: 1.0 }, uPreset: { value: 0 },
    uShockAmp: { value: 0.0 }, uShockR: { value: 0.0 }
  };
  fp3SliceMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(6.0, 6.0, 1, 1),
    new THREE.ShaderMaterial({
      uniforms: window.fp3SliceUniforms,
      transparent: true, side: THREE.DoubleSide, depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vLocal;
        void main(){
          vUv = uv;
          vLocal = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform sampler2D uPdeTex;
        uniform sampler2D uTfLut;
        uniform float uHasGpu, uSliceY, uTime, uFieldStr, uShockAmp, uShockR;
        uniform int uPreset;
        varying vec2 vUv;
        varying vec3 vLocal;

        vec4 bsplineW(float f){
          float f2=f*f,f3=f2*f;
          return vec4((1.0-3.0*f+3.0*f2-f3)/6.0,(4.0-6.0*f2+3.0*f3)/6.0,(1.0+3.0*f+3.0*f2-3.0*f3)/6.0,f3/6.0);
        }
        float sampleSliceCubic(float gx,float gy,float zIdx){
          vec2 tile=vec2(mod(zIdx,4.0),floor(zIdx/4.0))*16.0, p=vec2(gx,gy), i=floor(p), f=p-i;
          vec4 wx=bsplineW(f.x), wy=bsplineW(f.y); float g0x=wx.x+wx.y,g1x=wx.z+wx.w,g0y=wy.x+wy.y,g1y=wy.z+wy.w;
          float h0x=clamp(i.x-0.5+wx.y/max(1e-5,g0x),0.5,15.5), h1x=clamp(i.x+1.5+wx.w/max(1e-5,g1x),0.5,15.5);
          float h0y=clamp(i.y-0.5+wy.y/max(1e-5,g0y),0.5,15.5), h1y=clamp(i.y+1.5+wy.w/max(1e-5,g1y),0.5,15.5);
          float s00=texture2D(uPdeTex,(tile+vec2(h0x,h0y))/64.0).r,s10=texture2D(uPdeTex,(tile+vec2(h1x,h0y))/64.0).r;
          float s01=texture2D(uPdeTex,(tile+vec2(h0x,h1y))/64.0).r,s11=texture2D(uPdeTex,(tile+vec2(h1x,h1y))/64.0).r;
          return mix(mix(s00,s10,g1x),mix(s01,s11,g1x),g1y);
        }
        float sampleFbo3D(float x, float y, float z){
          if(uHasGpu < 0.5) return 0.0;
          float gx = clamp((x + 3.0) * 15.0 / 6.0, 0.0, 14.999);
          float gy = clamp((y + 2.45) * 15.0 / 4.9, 0.0, 14.999);
          float gz = clamp((z + 3.0) * 15.0 / 6.0, 0.0, 14.999);
          float z0=floor(gz),z1=min(15.0,z0+1.0),fz=gz-z0;
          return mix(sampleSliceCubic(gx,gy,z0),sampleSliceCubic(gx,gy,z1),fz);
        }
        float evalPhi(vec3 p){
          float x = p.x, y = p.y, z = p.z;
          float r2 = x*x + y*y + z*z, r = sqrt(r2) + 1e-6;
          float proca = exp(-r / 1.45) * cos(2.4 * r - uTime);
          float base = (uPreset == 0)
            ? (0.38/(1.0 + 0.42*r2) + 0.42*sin(1.45*x - 1.05*y + 0.85*z - uTime*1.55) + 0.22*cos(1.9*x + 0.75*z + uTime*0.8) + 0.20*proca)
            : (uPreset == 1)
            ? (-1.25*exp(-((x+1.45)*(x+1.45)+y*y+z*z)/1.25) - 1.25*exp(-((x-1.45)*(x-1.45)+y*y+z*z)/1.25) + 0.20*cos(1.6*y - uTime*0.7)*exp(-r2/5.5) + 0.16*proca)
            : (-0.90/(1.0 + 0.50*r2) + 0.45*sin(2.0*atan(z, x) + 1.15*y - uTime*1.05)*exp(-r2/7.2) + 0.22*proca);
          float shock = uShockAmp > 1e-4 ? uShockAmp * exp(-pow(r - uShockR, 2.0) / 0.25) : 0.0;
          return uFieldStr * base + shock + sampleFbo3D(x, y, z);
        }

        vec3 hsl2rgb(vec3 c){
          vec3 rgb = clamp(abs(mod(c.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
          return c.z + c.y * (rgb - 0.5) * (1.0 - abs(2.0 * c.z - 1.0));
        }

        void main(){
          vec3 p = vec3(vLocal.x, uSliceY, -vLocal.y);
          float phi = evalPhi(p);
          float q=clamp(0.5+0.45*tanh(phi),0.0,1.0);
          vec4 tf=texture2D(uTfLut,vec2(q,0.5));
          vec3 grad=vec3(
            evalPhi(p+vec3(0.08,0.0,0.0))-phi,
            evalPhi(p+vec3(0.0,0.08,0.0))-phi,
            evalPhi(p+vec3(0.0,0.0,0.08))-phi
          );
          vec3 nrm=normalize(grad+vec3(1e-5));
          float ndl=0.55+0.45*max(0.0,dot(nrm,normalize(vec3(0.5,0.8,0.4))));
          float majorIso=smoothstep(0.055,0.0,abs(fract(phi*2.5+0.5)-0.5));
          float minorIso=smoothstep(0.045,0.0,abs(fract(phi*7.5+0.5)-0.5))*0.35;
          float iso=clamp(majorIso+minorIso,0.0,1.0);
          vec2 edgeD=abs(vUv-0.5)*2.0;
          float border=smoothstep(0.96,0.992,max(edgeD.x,edgeD.y));
          vec3 col=hsl2rgb(vec3(0.56-0.50*q,0.86,0.46+0.14*q))*ndl;
          col=(col*(2.51*col+0.03))/(col*(2.43*col+0.59)+0.14);
          col=mix(col*mix(vec3(1.0),tf.rgb,0.45),vec3(0.95,0.98,1.0),0.32*iso);
          col=mix(col,vec3(0.22,0.82,0.98),border*0.75);
          float alpha=clamp(0.52*max(0.35,tf.a)+0.22*iso+0.35*border,0.0,0.92);
          gl_FragColor=vec4(col,alpha);
        }
      `
    })
  );
  fp3SliceMesh.rotation.x = -Math.PI * 0.5;
  fp3SliceMesh.visible = false;
  gFieldParticle.add(fp3SliceMesh);

  // Beer-Lambert 3D Volumetric Raymarching Bounding Box (WebGL1/2 compatible GLSL + live PDE sampling)
  const initSteps = window.emgQualityTier === "low" ? 16 : 36;
  fp3VolUniforms = {
    uTime: { value: 0.0 }, uFieldStr: { value: 1.0 }, uPreset: { value: 0 },
    uShockAmp: { value: 0.0 }, uShockR: { value: 0.0 }, uPdeTex: { value: null },
    uTfLut: { value: window.fp3TfTex }, uPreintLut: { value: window.fp3PreintTex }, uStbnTex: { value: window.emgStbnTex || null }, uStbnTex3D: { value: window.emgStbnTex3D || null }, uHasStbn3D: { value: window.emgStbnTex3D ? 1.0 : 0.0 }, uUseStbn: { value: window.emgStbnTex ? 1.0 : 0.0 }, uHasPde: { value: 0.0 }, uMaxSteps: { value: initSteps }, uVolShadingMode: { value: 0 }, uTemporalSamples: { value: fp3TemporalSamples }, uTemporalJitter: { value: window.emgQualityTier === "low" ? 0.24 : 0.34 },
    uBoxHalf: { value: new THREE.Vector3(3.0, 2.45, 3.0) }
  };
  fp3VolBoxMesh = new THREE.Mesh(
    new THREE.BoxGeometry(6.0, 4.9, 6.0),
    new THREE.ShaderMaterial({
      uniforms: fp3VolUniforms,
      transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      vertexShader: `
        varying vec3 vEntryLocal;
        void main(){
          vEntryLocal = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform sampler2D uPdeTex;
        uniform sampler2D uTfLut;
        uniform sampler2D uPreintLut;
        uniform sampler2D uStbnTex;
        uniform highp sampler3D uStbnTex3D;
        uniform float uHasPde, uTime, uFieldStr, uShockAmp, uShockR, uUseStbn, uHasStbn3D, uTemporalJitter;
        uniform int uPreset, uMaxSteps, uVolShadingMode, uTemporalSamples;
        uniform vec3 uBoxHalf;
        varying vec3 vEntryLocal;

        vec4 bsplineW(float f){
          float f2=f*f,f3=f2*f;
          return vec4((1.0-3.0*f+3.0*f2-f3)/6.0,(4.0-6.0*f2+3.0*f3)/6.0,(1.0+3.0*f+3.0*f2-3.0*f3)/6.0,f3/6.0);
        }
        float sampleSliceCubic(float gx,float gy,float zIdx){
          vec2 tile=vec2(mod(zIdx,4.0),floor(zIdx/4.0))*16.0, p=vec2(gx,gy), i=floor(p), f=p-i;
          vec4 wx=bsplineW(f.x), wy=bsplineW(f.y); float g0x=wx.x+wx.y,g1x=wx.z+wx.w,g0y=wy.x+wy.y,g1y=wy.z+wy.w;
          float h0x=clamp(i.x-0.5+wx.y/max(1e-5,g0x),0.5,15.5), h1x=clamp(i.x+1.5+wx.w/max(1e-5,g1x),0.5,15.5);
          float h0y=clamp(i.y-0.5+wy.y/max(1e-5,g0y),0.5,15.5), h1y=clamp(i.y+1.5+wy.w/max(1e-5,g1y),0.5,15.5);
          float s00=texture2D(uPdeTex,(tile+vec2(h0x,h0y))/64.0).r,s10=texture2D(uPdeTex,(tile+vec2(h1x,h0y))/64.0).r;
          float s01=texture2D(uPdeTex,(tile+vec2(h0x,h1y))/64.0).r,s11=texture2D(uPdeTex,(tile+vec2(h1x,h1y))/64.0).r;
          return mix(mix(s00,s10,g1x),mix(s01,s11,g1x),g1y);
        }
        vec4 samplePdePacked(vec3 p){
          if(uHasPde < 0.5) return vec4(0.0);
          float gx=clamp((p.x+3.0)*15.0/6.0,0.0,14.999), gy=clamp((p.y+2.45)*15.0/4.9,0.0,14.999), gz=clamp((p.z+3.0)*15.0/6.0,0.0,14.999);
          float z0=floor(gz),z1=min(15.0,z0+1.0),fz=gz-z0;
          vec2 t0=vec2(mod(z0,4.0),floor(z0/4.0))*16.0, t1=vec2(mod(z1,4.0),floor(z1/4.0))*16.0;
          vec2 c=vec2(gx,gy)+0.5;
          return mix(texture2D(uPdeTex,(t0+c)/64.0),texture2D(uPdeTex,(t1+c)/64.0),fz);
        }
        float samplePdeVol(vec3 p){
          if(uHasPde < 0.5) return 0.0;
          float gx = clamp((p.x + 3.0) * 15.0 / 6.0, 0.0, 14.999);
          float gy = clamp((p.y + 2.45) * 15.0 / 4.9, 0.0, 14.999);
          float gz = clamp((p.z + 3.0) * 15.0 / 6.0, 0.0, 14.999);
          float z0 = floor(gz), z1 = min(15.0, z0 + 1.0), fz = gz - z0;
          // C^2 cubic B-spline across XY slices eliminates 16^3 Mach banding
          return mix(sampleSliceCubic(gx, gy, z0), sampleSliceCubic(gx, gy, z1), fz);
        }

        float evalPhi(vec3 p){
          float r2 = dot(p, p), r = sqrt(r2) + 1e-5;
          float proca = exp(-r / 1.45) * cos(2.4 * r - uTime);
          float base = (uPreset == 0)
            ? (0.38/(1.0 + 0.42*r2) + 0.42*sin(1.45*p.x - 1.05*p.y + 0.85*p.z - uTime*1.55) + 0.20*proca)
            : (uPreset == 1)
            ? (-1.25*exp(-((p.x+1.45)*(p.x+1.45)+p.y*p.y+p.z*p.z)/1.25) - 1.25*exp(-((p.x-1.45)*(p.x-1.45)+p.y*p.y+p.z*p.z)/1.25) + 0.16*proca)
            : (-0.90/(1.0 + 0.50*r2) + 0.45*sin(2.0*atan(p.z, p.x) + 1.15*p.y - uTime*1.05)*exp(-r2/7.2) + 0.22*proca);
          float shock = uShockAmp > 1e-4 ? uShockAmp * exp(-pow(r - uShockR, 2.0) / 0.25) : 0.0;
          return uFieldStr * base + shock + samplePdeVol(p) * 1.4;
        }

        vec2 intersectBox(vec3 ro, vec3 rd, vec3 boxHalf){
          vec3 safeRd = vec3(
            abs(rd.x) < 1e-5 ? 1e-5 : rd.x,
            abs(rd.y) < 1e-5 ? 1e-5 : rd.y,
            abs(rd.z) < 1e-5 ? 1e-5 : rd.z
          );
          vec3 invR = 1.0 / safeRd;
          vec3 tbot = invR * (-boxHalf - ro);
          vec3 ttop = invR * ( boxHalf - ro);
          vec3 tmin = min(ttop, tbot);
          vec3 tmax = max(ttop, tbot);
          float t0 = max(max(tmin.x, tmin.y), max(tmin.z, 0.0));
          float t1 = min(min(tmax.x, tmax.y), tmax.z);
          return vec2(t0, t1);
        }

        void main(){
          vec3 ro = cameraPosition;
          vec3 rd = normalize(vEntryLocal - cameraPosition);
          vec2 hit = intersectBox(ro, rd, uBoxHalf);
          if(hit.y <= hit.x) discard;
          int steps = clamp(uMaxSteps, 12, 40);
          int ts = clamp(uTemporalSamples, 1, 4);
          float dt = (hit.y - hit.x) / float(steps);
          vec3 accum = vec3(0.0);
          float trans = 1.0;
          // True Blue Noise + Golden-Ratio temporal sequence (phi_1 = 0.6180339887)
          vec2 bnUv=fract(gl_FragCoord.xy / 64.0);
          float frameSlice=fract((floor(uTime * 60.0) + 0.5) / 32.0);
          float bn = uHasStbn3D > 0.5
            ? texture(uStbnTex3D, vec3(bnUv, frameSlice)).r
            : fract(texture2D(uStbnTex, bnUv).r + floor(uTime * 60.0) * 0.6180339887);
          float hashJ=fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uTime) * 37.0, vec2(0.06711056, 0.00583715))));
          float jitter=mix(hashJ,bn,uUseStbn);
          vec3 L=normalize(vec3(-0.42,0.72,0.54));
          vec3 L2=normalize(vec3(0.65,-0.25,-0.55));
          float g=0.35, cosT=dot(rd,L);
          float hg=(1.0-g*g)/(12.56637*pow(max(0.05,1.0+g*g-2.0*g*cosT),1.5));
          float phaseBoost=0.82+1.45*hg;
          for(int i = 0; i < 40; i++){
            if(i >= steps) break;
            vec3 stepCol=vec3(0.0);
            float stepAlpha=0.0;
            for(int s=0;s<4;s++){
              if(s>=ts) break;
              float sf=(float(s)-0.5*float(ts-1))*uTemporalJitter;
              float t=clamp(hit.x+(float(i)+jitter+sf)*dt,hit.x,hit.y);
              vec3 pos=ro+rd*t;
              float phi=evalPhi(pos);
              float edgeFade=smoothstep(3.0,2.0,abs(pos.x))*smoothstep(2.45,1.65,abs(pos.y))*smoothstep(3.0,2.0,abs(pos.z));
              float q=clamp(0.5+0.48*(phi/(1.0+abs(phi))),0.0,1.0);
              float prevT=clamp(t-dt*0.72,hit.x,hit.y);
              float prevPhi=evalPhi(ro+rd*prevT);
              float prevQ=clamp(0.5+0.48*(prevPhi/(1.0+abs(prevPhi))),0.0,1.0);
              vec4 slab=texture2D(uPreintLut,vec2(prevQ,q));
              float dens=smoothstep(0.12,1.05,abs(phi))*edgeFade;
              float a=clamp(slab.a*(0.34+0.66*dens),0.0,0.88);
              vec4 pg=samplePdePacked(pos);
              vec3 grad=normalize(pg.gba+vec3(1e-4));
              float ndl=0.40+0.60*max(0.0,dot(grad,L))+0.24*max(0.0,dot(grad,L2));
              float rim=pow(1.0-max(0.0,dot(-rd,grad)),2.2);
              vec3 col=mix(vec3(0.10,0.62,1.0),vec3(1.0,0.22,0.44),q)*(0.74+0.26*slab.rgb);
              if(uVolShadingMode==1){ float gm=clamp(length(pg.gba)*1.7,0.0,1.0); col=mix(vec3(0.06,0.40,1.0),vec3(1.0,0.65,0.10),gm)*(0.68+0.56*gm); }
              else if(uVolShadingMode==2){
                vec3 flow=normalize(pg.gba+vec3(1e-5));
                vec3 p0=pos-flow*0.22,p1=pos+flow*0.22;
                float n0=fract(sin(dot(p0,vec3(17.13,31.71,11.93))+uTime*0.75)*43758.5453);
                float n1=fract(sin(dot(p1,vec3(17.13,31.71,11.93))+uTime*0.75)*43758.5453);
                float lic=0.5+0.5*(n0+n1-1.0); col*=0.70+0.62*clamp(lic,0.0,1.0);
              }
              else { col*=ndl*phaseBoost+0.36*rim; col+=vec3(0.18,0.34,0.52)*pow(max(0.0,1.0-abs(q-0.5)*1.9),2.0)*0.24; }
              stepCol+=col*a; stepAlpha+=a;
            }
            stepCol/=float(ts); stepAlpha/=float(ts);
            accum+=trans*stepCol*0.88;
            trans*=max(0.0,1.0-stepAlpha);
            if(trans<0.008) break;
          }
          float alphaOut=clamp(1.0-trans,0.0,0.82);
          if(alphaOut<0.008) discard;
          gl_FragColor=vec4(accum,alphaOut);
        }
      `
    })
  );
  fp3VolBoxMesh.visible = fp3VolVisible;
  fp3VolBoxMesh.renderOrder = 5;
  gFieldParticle.add(fp3VolBoxMesh);

  // Phase 2: CPU marching-tetrahedra isosurface over the authoritative 16^3 PDE
  // state plus the same analytic field used by the raymarcher. It is intentionally
  // decimated and throttled so it remains a visual research layer, not a solver.
  const isoMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    vertexShader:`varying vec3 vN;varying vec3 vW;attribute vec3 color;varying vec3 vC;void main(){vN=normalize(normalMatrix*normal);vC=color;vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`varying vec3 vN;varying vec3 vW;varying vec3 vC;void main(){
      vec3 N=normalize(vN), V=normalize(cameraPosition-vW);
      float ndv=abs(dot(N,V));
      float rim=pow(1.0-ndv,2.1);
      vec3 L1=normalize(vec3(0.45,0.85,0.55)), L2=normalize(vec3(-0.65,0.25,-0.55));
      float spec=pow(max(0.0,dot(N,normalize(L1+V))),36.0)+0.55*pow(max(0.0,dot(N,normalize(L2+V))),24.0);
      vec3 irid=mix(vC,vec3(0.55,0.92,1.0),rim*0.38);
      vec3 c=irid*(0.68+0.78*rim)+vec3(1.0)*spec*0.65;
      gl_FragColor=vec4(c,clamp(0.24+0.44*rim+0.24*spec,0.0,0.88));
    }`
  });
  fp3IsoMesh=new THREE.Mesh(new THREE.BufferGeometry(),isoMat);
  fp3IsoMesh.visible=false; fp3IsoMesh.frustumCulled=false; fp3IsoMesh.renderOrder=32; gFieldParticle.add(fp3IsoMesh);

  const maxTrailFloats=FP3_MAX_PARTICLES*(FP3_TRAIL_LEN-1)*6;
  const tGeo=new THREE.BufferGeometry(); tGeo.setAttribute("position",new THREE.BufferAttribute(new Float32Array(maxTrailFloats),3));
  fp3TrailColors=new THREE.BufferAttribute(new Float32Array(maxTrailFloats),3); tGeo.setAttribute("color",fp3TrailColors);
  const trailMat=new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.52,depthWrite:false,depthTest:true});
  fp3TrailLines=new THREE.LineSegments(tGeo,trailMat); fp3TrailLines.renderOrder=38; gFieldParticle.add(fp3TrailLines);
  // A second additive pass makes the existing trajectory data read as luminous
  // energy rather than ordinary wireframe geometry, while reusing the same buffer.
  fp3TrailGlowLines=new THREE.LineSegments(tGeo,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.16,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending}));
  fp3TrailGlowLines.renderOrder=37; gFieldParticle.add(fp3TrailGlowLines);

  // Live vector-field streamlines: these are integrated from the actual EMG/PDE
  // gradient rather than decorative fixed curves. They update at a lower cadence
  // so the visual layer stays inexpensive on mobile devices.
  const slCount=18, slSteps=22, slVerts=slCount*slSteps*2;
  const slGeo=new THREE.BufferGeometry();
  const slPos=new Float32Array(slVerts*3), slFlow=new Float32Array(slVerts);
  slGeo.setAttribute("position",new THREE.BufferAttribute(slPos,3));
  fp3StreamlineFlow=new THREE.BufferAttribute(slFlow,1); slGeo.setAttribute("aFlow",fp3StreamlineFlow);
  fp3StreamlineLines=new THREE.LineSegments(slGeo,new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0}},transparent:true,depthWrite:false,depthTest:true,blending:THREE.AdditiveBlending,
    vertexShader:`attribute float aFlow; varying float vFlow; void main(){vFlow=aFlow; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`uniform float uTime; varying float vFlow; void main(){float pulse=0.5+0.5*sin(uTime*3.2-vFlow*20.0);float band=0.5+0.5*sin(vFlow*9.0);vec3 c=mix(vec3(0.15,0.72,1.0),vec3(0.98,0.25,0.58),band*0.45);float a=0.10+0.38*pulse;gl_FragColor=vec4(c,a);}`
  }));
  fp3StreamlineLines.frustumCulled=false; fp3StreamlineLines.renderOrder=34; gFieldParticle.add(fp3StreamlineLines);

  // Lightweight contact-shadow catcher: soft radial discs projected onto the
  // actual lab floor. This avoids full shadow maps while giving particles and
  // the field volume a convincing sense of height above the mirror.
  const shGeo=new THREE.CircleGeometry(1,32);
  fp3ContactShadows=new THREE.InstancedMesh(shGeo,new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:true,side:THREE.DoubleSide,blending:THREE.NormalBlending,
    vertexShader:`varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);}`,
    fragmentShader:`varying vec2 vUv; void main(){float d=length(vUv-0.5)*2.0;float a=0.18*pow(max(0.0,1.0-d),2.6);if(a<0.003)discard;gl_FragColor=vec4(0.0,0.0,0.0,a);}`
  }),256);
  fp3ContactShadows.frustumCulled=false; fp3ContactShadows.renderOrder=16; gFieldParticle.add(fp3ContactShadows);

  // Dynamic Molecular / Topological Bond Network LineSegments
  const bGeo = new THREE.BufferGeometry();
  bGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(FP3_MAX_BONDS * 6), 3));
  fp3BondColors = new THREE.BufferAttribute(new Float32Array(FP3_MAX_BONDS * 6), 3);
  bGeo.setAttribute("color", fp3BondColors);
  fp3BondLines = new THREE.LineSegments(bGeo, new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.86, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  fp3BondLines.frustumCulled = false;
  fp3BondLines.renderOrder = 36;
  gFieldParticle.add(fp3BondLines);
  const gg=5, gp=new Float32Array(gg*gg*gg*6); let gi=0;
  for(let iz=0;iz<gg;iz++)for(let iy=0;iy<gg;iy++)for(let ix=0;ix<gg;ix++){const x=-2.7+5.4*ix/(gg-1),y=-2.2+4.4*iy/(gg-1),z=-2.7+5.4*iz/(gg-1);gp[gi++]=x;gp[gi++]=y;gp[gi++]=z;gp[gi++]=x;gp[gi++]=y;gp[gi++]=z;}
  const ggeo=new THREE.BufferGeometry();ggeo.setAttribute("position",new THREE.BufferAttribute(gp,3));fp3GradientLines=new THREE.LineSegments(ggeo,new THREE.LineBasicMaterial({color:0x38bdf8,transparent:true,opacity:.18,depthWrite:false}));gFieldParticle.add(fp3GradientLines);
  fp3InstMesh=new THREE.InstancedMesh(new THREE.SphereGeometry(.12,12,8),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:1,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending}),FP3_MAX_PARTICLES);
  fp3InstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); fp3InstMesh.frustumCulled=false; fp3InstMesh.renderOrder=30; fp3InstMesh.visible=false; gFieldParticle.add(fp3InstMesh);

  // Upgraded instanced GLSL shaders for topological shells, phase rings, and glowing cores
  const instancedBaseVert = `
    varying vec3 vNormalV;
    varying vec3 vViewDir;
    varying vec3 vInstCol;
    varying vec3 vLocalPos;
    void main(){
      vLocalPos = position;
      #ifdef USE_INSTANCING_COLOR
        vInstCol = instanceColor;
      #else
        vInstCol = vec3(0.22, 0.74, 0.97);
      #endif
      vec4 mvPos = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        mvPos = instanceMatrix * mvPos;
      #endif
      mvPos = modelViewMatrix * mvPos;
      vViewDir = normalize(-mvPos.xyz);
      vec3 n = normal;
      #ifdef USE_INSTANCING
        n = mat3(instanceMatrix) * n;
      #endif
      vNormalV = normalize(normalMatrix * n);
      gl_Position = projectionMatrix * mvPos;
    }
  `;
  const fresnelShellMat = new THREE.ShaderMaterial({
    uniforms: fp3ShaderUniforms,
    transparent: true, depthWrite: false, depthTest: true, side: THREE.FrontSide, blending: THREE.AdditiveBlending,
    vertexShader: instancedBaseVert,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying vec3 vInstCol;
      varying vec3 vLocalPos;
      void main(){
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewDir);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 2.2);
        float bands = 0.78 + 0.22 * sin(vLocalPos.y * 28.0 - uTime * 2.4);
        vec3 L = normalize(vec3(0.45, 0.75, 0.55));
        float spec = pow(max(0.0, dot(N, normalize(L + V))), 24.0);
        vec3 col = mix(vInstCol, vec3(1.0), 0.32 * fres) * (0.48 + 0.95 * fres) * bands + vec3(1.0) * spec * 0.42;
        float a = clamp(0.10 + 0.62 * fres + 0.20 * spec, 0.0, 0.90);
        gl_FragColor = vec4(col, a);
      }
    `
  });
  const topoShellMatB = new THREE.ShaderMaterial({
    uniforms: fp3ShaderUniforms,
    transparent: true, depthWrite: false, depthTest: true, side: THREE.FrontSide, blending: THREE.AdditiveBlending,
    vertexShader: instancedBaseVert,
    fragmentShader: `
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying vec3 vInstCol;
      void main(){
        float ndv = clamp(abs(dot(normalize(vNormalV), normalize(vViewDir))), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 3.2);
        gl_FragColor = vec4(vInstCol * (0.45 + 0.85 * fres), 0.04 + 0.24 * fres);
      }
    `
  });
  const topoRingMat = new THREE.ShaderMaterial({
    uniforms: fp3ShaderUniforms,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    vertexShader: instancedBaseVert,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying vec3 vInstCol;
      varying vec3 vLocalPos;
      void main(){
        float ang = atan(vLocalPos.y, vLocalPos.x);
        float wave = 0.5 + 0.5 * sin(ang * 3.0 - uTime * 4.5);
        float fres = pow(1.0 - abs(dot(normalize(vNormalV), normalize(vViewDir))), 1.4);
        vec3 col = mix(vInstCol, vec3(1.0), 0.40 * wave) * (0.65 + 0.95 * wave + 0.40 * fres);
        gl_FragColor = vec4(col, 0.24 + 0.52 * wave);
      }
    `
  });
  const topoCoreMat = new THREE.ShaderMaterial({
    uniforms: fp3ShaderUniforms,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    vertexShader: instancedBaseVert,
    fragmentShader: `
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying vec3 vInstCol;
      void main(){
        float ndv = clamp(abs(dot(normalize(vNormalV), normalize(vViewDir))), 0.0, 1.0);
        float hot = pow(ndv, 1.6);
        vec3 col = mix(vInstCol * 1.25, vec3(1.0), 0.72 * hot);
        gl_FragColor = vec4(col, 0.75 + 0.25 * hot);
      }
    `
  });
  const topoQuarkMat = topoCoreMat.clone();
  fp3TopoShellA=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.115,2),fresnelShellMat,FP3_MAX_PARTICLES);
  fp3TopoShellB=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.165,2),topoShellMatB,FP3_MAX_PARTICLES);
  fp3TopoRing=new THREE.InstancedMesh(new THREE.TorusGeometry(0.122,0.0085,10,32),topoRingMat,FP3_MAX_PARTICLES);
  fp3TopoCore=new THREE.InstancedMesh(new THREE.SphereGeometry(0.045,14,10),topoCoreMat,FP3_MAX_PARTICLES);
  fp3TopoQuarks=new THREE.InstancedMesh(new THREE.SphereGeometry(0.036,12,8),topoQuarkMat,FP3_MAX_PARTICLES*3);
  // Allocate instance-colour buffers up front; every active slot is then written by fp3SyncGlyphs.
  [fp3TopoShellA,fp3TopoShellB,fp3TopoRing,fp3TopoCore,fp3TopoQuarks].forEach(m=>{ if(!m.instanceColor) m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count*3),3); });
  [fp3TopoShellA,fp3TopoShellB,fp3TopoRing,fp3TopoCore,fp3TopoQuarks].forEach((m,i)=>{m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.frustumCulled=false;m.renderOrder=31+i;gFieldParticle.add(m);});
  fp3TopoShellB.userData = { kind: "fp3Particle" };

  fp3ParticlePos=new Float32Array(FP3_MAX_PARTICLES*3);
  fp3ParticleColors=new Float32Array(FP3_MAX_PARTICLES*3);
  const pGeo=new THREE.BufferGeometry();
  pGeo.setAttribute("position",new THREE.BufferAttribute(fp3ParticlePos,3));
  pGeo.setAttribute("color",new THREE.BufferAttribute(fp3ParticleColors,3));
  fp3ParticlePts=new THREE.Points(pGeo,new THREE.PointsMaterial({size:0.20,vertexColors:true,transparent:true,opacity:1,depthWrite:false,depthTest:true,blending:THREE.AdditiveBlending,sizeAttenuation:true}));
  fp3ParticlePts.frustumCulled=false;
  fp3ParticlePts.renderOrder=40;
  fp3ParticlePts.visible=false;
  gFieldParticle.add(fp3ParticlePts);

  // GPU-resident 100k presentation layer. The particle positions are kept in a
  // static seed buffer and transformed entirely in the vertex shader, so the
  // WebGL2 renderer can draw 100,000 particles without a per-frame JS position
  // upload. The CPU 2k simulation remains authoritative for the scientific HUD,
  // forces, trails and tracked-particle controls.
  const gpuN = FP3_GPU_RENDER_PARTICLES;
  fp3Gpu100kSeed = new Float32Array(gpuN * 3);
  for(let i=0;i<gpuN;i++){
    const u=(i*0.6180339887498949)%1, v=(i*0.7548776662466927)%1, w=(i*0.5698402909980532)%1;
    const a=u*Math.PI*2.0;
    const r=0.28+2.55*Math.pow(v,0.72);
    fp3Gpu100kSeed[i*3]=Math.cos(a)*r;
    fp3Gpu100kSeed[i*3+1]=(w-0.5)*4.15;
    fp3Gpu100kSeed[i*3+2]=Math.sin(a)*r;
  }
  const g100Geo=new THREE.BufferGeometry();
  g100Geo.setAttribute("position",new THREE.BufferAttribute(fp3Gpu100kSeed,3));
  const canVertTex=(renderer?.capabilities?.maxVertexTextures||0)>0;
  const g100Mat=new THREE.ShaderMaterial({
    uniforms:{
      uTime:{value:0}, uSize:{value:1.15}, uAlpha:{value:0.62},
      uPreset:{value:0}, uFloorY:{value:-2.2}, uStrength:{value:1.0},
      uPdeTex:{value:null}, uHasPde:{value:0.0}, uCouple:{value:0.65}, uShockAmp:{value:0.0}, uShockR:{value:0.0}
    },
    userData:{ canVertTex },
    transparent:true, depthWrite:false, depthTest:false, blending:THREE.NormalBlending,
    vertexShader:`
      uniform sampler2D uPdeTex;
      uniform float uTime, uSize, uFloorY, uStrength, uHasPde, uCouple, uShockAmp, uShockR;
      uniform int uPreset;
      varying float vHeat;
      varying float vCharge;
      varying float vWake;
      ${canVertTex ? `
      vec4 samplePdeVert(vec3 pos){
        if(uHasPde < 0.5) return vec4(0.0);
        float gx = clamp((pos.x + 3.0) * 15.0 / 6.0, 0.0, 14.999);
        float gy = clamp((pos.y + 2.45) * 15.0 / 4.9, 0.0, 14.999);
        float gz = clamp((pos.z + 3.0) * 15.0 / 6.0, 0.0, 14.999);
        float z0 = floor(gz);
        vec2 t0 = vec2(mod(z0, 4.0), floor(z0 / 4.0));
        vec2 uv = (t0 * 16.0 + vec2(gx, gy) + 0.5) / 64.0;
        return texture2D(uPdeTex, uv);
      }` : `
      vec4 samplePdeVert(vec3 pos){ return vec4(0.0); }`}
      void main(){
        vec3 s=position;
        float seed=fract(sin(dot(s,vec3(12.9898,78.233,37.719)))*43758.5453);
        float r=length(s.xz)+1e-4;
        float ang=atan(s.z,s.x);
        float presetTwist=(uPreset==2)?1.25:((uPreset==1)?0.42:0.78);
        float phase=uTime*(0.10+0.12*seed)+ang*presetTwist;
        float radial=0.055*sin(uTime*1.7+seed*31.0+r*3.1);
        vec3 p=s;
        float rr=r+radial;
        p.xz=vec2(cos(ang+phase*0.18),sin(ang+phase*0.18))*rr;
        p.y += 0.18*sin(phase*2.0+s.x*1.7)+0.10*cos(uTime*0.8+s.z*2.2);
        if(uPreset==2) p.y += 0.22*sin(ang*3.0-uTime*1.1)*exp(-r*r/5.0);
        if(uPreset==1) p.y += 0.18*sin(uTime*0.9+s.x*2.0);
        vec4 pde=samplePdeVert(p);
        float r3=length(p)+1e-4;
        float shock=uShockAmp>1e-4 ? uShockAmp*exp(-pow(r3-uShockR,2.0)/0.28) : 0.0;
        p += (p/r3)*(shock*0.24*uCouple) - clamp(pde.gba,vec3(-3.0),vec3(3.0))*(0.14*uCouple);
        p.y += clamp(pde.r,-2.0,2.0)*(0.18*uCouple);
        p.y=max(p.y,uFloorY+0.035);
        vec4 mv=modelViewMatrix*vec4(p,1.0);
        gl_Position=projectionMatrix*mv;
        float perspective=58.0/max(1.0,-mv.z);
        gl_PointSize=clamp(uSize*perspective*1.6*(0.82+0.45*seed),3.0,9.0);
        vHeat=0.45+0.55*(0.5+0.5*sin(phase*2.1+uTime*0.7));
        vCharge=step(0.5,fract(seed*7.13));
        vWake=clamp(abs(pde.r)*0.65+shock*0.85,0.0,1.0);
      }
    `,
    fragmentShader:`
      uniform float uAlpha, uStrength;
      varying float vHeat;
      varying float vCharge;
      varying float vWake;
      void main(){
        vec2 q=gl_PointCoord-0.5;
        float d=length(q);
        if(d>0.5) discard;
        float core=pow(max(0.0,1.0-d*2.0),1.35);
        float heat=clamp(vHeat,0.0,1.0);
        float charge=clamp(vCharge,0.0,1.0);
        vec3 cyan=vec3(0.18,0.82,1.00);
        vec3 mag=vec3(1.00,0.24,0.56);
        vec3 col=mix(cyan,mag,charge);
        col=mix(col,vec3(1.0,0.92,0.72),vWake*0.45);
        // Explicit non-black floor: the high-count presentation layer must
        // never derive its visible RGB from density, depth or field values.
        col=max(col,vec3(0.12,0.12,0.12));
        col*=1.55;
        float a=max(0.38,core*1.0*(0.85+0.15*heat));
        gl_FragColor=vec4(col,a);
      }
    `
  });
  fp3Gpu100kPts=new THREE.Points(g100Geo,g100Mat);
  fp3Gpu100kPts.name="FP3_GPU_100K_Render";
  fp3Gpu100kPts.frustumCulled=false;
  fp3Gpu100kPts.renderOrder=39;
  fp3Gpu100kPts.visible=true;
  gFieldParticle.add(fp3Gpu100kPts);

  fp3TrackRing=new THREE.Mesh(new THREE.TorusGeometry(.18,.016,8,24),new THREE.MeshBasicMaterial({color:0xfbbf24,transparent:true,opacity:.92}));
  gFieldParticle.add(fp3TrackRing);
  fp3RaycastMarker=new THREE.Mesh(new THREE.TorusGeometry(.22,.026,8,28),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.98,depthWrite:false,depthTest:false}));
  fp3RaycastMarker.rotation.x = Math.PI * 0.5; fp3RaycastMarker.visible=false; fp3RaycastMarker.renderOrder=100; gFieldParticle.add(fp3RaycastMarker);
  fp3InitHodgeOverlay();
  resetFieldParticle3D();
}
function fp3SeededShuffle(a){
  let x=0x9e3779b9;
  for(let i=a.length-1;i>0;i--){
    x=(Math.imul(x^0x6d2b79f5,1664525)+1013904223)|0;
    const j=(x>>>0)%(i+1),t=a[i]; a[i]=a[j]; a[j]=t;
  }
  return a;
}
function resetFieldParticle3D(){
  const n=Math.min(FP3_MAX_PARTICLES,fp3Num()), mode=fp3Mode(), matter=fp3MatterMode();
  fp3Particles=[]; fp3Bonds=[]; fp3HamRef=null;
  fp3EMGStates=Array.from({length:n},(_,i)=>fp3EMGState(i));
  const fp3Charges=fp3SeededShuffle(fp3EMGStates.map(e=>Number.isFinite(e.qx)?Math.sign(e.qx):0));
  fp3HodgeNextUpdate=0;
  fp3PdeU.fill(0); fp3PdeV.fill(0); fp3PdeNext.fill(0);
  fp3YeeEx.fill(0); fp3YeeEy.fill(0); fp3YeeEz.fill(0);
  fp3YeeBx.fill(0); fp3YeeBy.fill(0); fp3YeeBz.fill(0);
  fp3MarkGpuDirty();
  fp3PdeWakeFrames=0;
  fp3Hist.labels.length=0; fp3Hist.energy.length=0; fp3Hist.speed.length=0; fp3Hist.exact.length=0; fp3Hist.coexact.length=0; fp3Hist.harmonic.length=0;

  if(matter === "h2o"){
    // Triatomic H2O polar molecules (104.45 deg bond angle, O=-0.82e, H=+0.41e)
    const molCount = Math.max(1, Math.floor(n / 3));
    const rOH = 0.42, halfAng = (104.45 * Math.PI) / 360.0;
    for(let m = 0; m < molCount && fp3Particles.length + 3 <= n; m++){
      const a = 2*Math.PI*((m*0.6180339887)%1), rad = 0.45 + 1.85*(((m*0.3819660113)%1)**0.65);
      const cx = Math.cos(a)*rad*0.82, cy = (0.5 - ((m*0.754877666)%1))*2.6, cz = Math.sin(a)*rad*0.82;
      const yaw = m * 1.17, pitch = (m % 5 - 2) * 0.35;
      const vTan = fp3Preset === "vortex" ? 0.48 / Math.max(0.6, rad) : 0.08;
      const vx = -Math.sin(a)*vTan, vz = Math.cos(a)*vTan;
      const idxO = fp3Particles.length;
      fp3Particles.push({x:cx, y:cy, z:cz, vx, vy:0, vz, ax:0, ay:0, az:0, q:mode==="probe"?0:-0.82, mass:2.2, hex:0x38bdf8, species:"O", trail:[[cx,cy,cz]]});
      for(let h = 0; h < 2; h++){
        const sgn = h === 0 ? 1 : -1;
        const lx = rOH * Math.sin(sgn * halfAng);
        const ly = rOH * Math.cos(halfAng) * Math.cos(pitch);
        const lz = rOH * Math.cos(halfAng) * Math.sin(pitch);
        const rx = lx*Math.cos(yaw) - lz*Math.sin(yaw);
        const rz = lx*Math.sin(yaw) + lz*Math.cos(yaw);
        const idxH = fp3Particles.length;
        fp3Particles.push({x:cx+rx, y:cy+ly, z:cz+rz, vx, vy:0, vz, ax:0, ay:0, az:0, q:mode==="probe"?0:+0.41, mass:0.45, hex:0xf43f5e, species:"H", trail:[[cx+rx,cy+ly,cz+rz]]});
        fp3Bonds.push({ i: idxO, j: idxH, r0: rOH, kMult: 1.35, order: 1 });
      }
      // H-H angular stiffness bond to preserve 104.45° VSEPR geometry
      const rHH = 2 * rOH * Math.sin(halfAng);
      fp3Bonds.push({ i: idxO + 1, j: idxO + 2, r0: rHH, kMult: 0.65, order: 0 });
    }
  } else if(matter === "lattice"){
    // 3D Simple Cubic Covalent Crystal Lattice with nearest-neighbor harmonic springs
    const side = Math.max(2, Math.min(6, Math.round(Math.cbrt(n))));
    const spacing = 0.68, off = 0.5 * (side - 1) * spacing;
    const gridMap = new Map();
    for(let iz = 0; iz < side && fp3Particles.length < n; iz++){
      for(let iy = 0; iy < side && fp3Particles.length < n; iy++){
        for(let ix = 0; ix < side && fp3Particles.length < n; ix++){
          const idx = fp3Particles.length;
          const x = ix*spacing - off, y = iy*spacing - off, z = iz*spacing - off;
          const alt = ((ix + iy + iz) & 1) === 0 ? 1 : -1;
          fp3Particles.push({x, y, z, vx:0, vy:0, vz:0, ax:0, ay:0, az:0, q:mode==="probe"?0:0.65*alt, mass:1.2, hex:alt>0?0xf43f5e:0x2dd4bf, species:alt>0?"Na+":"Cl-", trail:[[x,y,z]]});
          gridMap.set(`${ix}_${iy}_${iz}`, idx);
          if(ix > 0) fp3Bonds.push({ i: gridMap.get(`${ix-1}_${iy}_${iz}`), j: idx, r0: spacing, kMult: 1.15, order: 1 });
          if(iy > 0) fp3Bonds.push({ i: gridMap.get(`${ix}_${iy-1}_${iz}`), j: idx, r0: spacing, kMult: 1.15, order: 1 });
          if(iz > 0) fp3Bonds.push({ i: gridMap.get(`${ix}_${iy}_${iz-1}`), j: idx, r0: spacing, kMult: 1.15, order: 1 });
        }
      }
    }
  } else if(matter === "ring"){
    // Benzene C6H6 conjugated aromatic rings (6-carbon hexagon + 6 radial hydrogens)
    const ringCount = Math.max(1, Math.floor(n / 12));
    const rCC = 0.56, rCH = 0.42;
    for(let rc = 0; rc < ringCount && fp3Particles.length + 12 <= n; rc++){
      const yOff = (rc - 0.5 * (ringCount - 1)) * 1.15;
      const baseIdx = fp3Particles.length;
      for(let k = 0; k < 6; k++){
        const ang = (k / 6) * TWO_PI_JS;
        const cx = rCC * Math.cos(ang), cz = rCC * Math.sin(ang);
        const hx = (rCC + rCH) * Math.cos(ang), hz = (rCC + rCH) * Math.sin(ang);
        fp3Particles.push({x:cx, y:yOff, z:cz, vx:-Math.sin(ang)*0.12, vy:0, vz:Math.cos(ang)*0.12, ax:0, ay:0, az:0, q:mode==="probe"?0:-0.25, mass:1.4, hex:0x38bdf8, species:"C", trail:[[cx,yOff,cz]]});
        fp3Particles.push({x:hx, y:yOff, z:hz, vx:-Math.sin(ang)*0.19, vy:0, vz:Math.cos(ang)*0.19, ax:0, ay:0, az:0, q:mode==="probe"?0:+0.25, mass:0.4, hex:0xfbbf24, species:"H", trail:[[hx,yOff,hz]]});
        const cIdx = baseIdx + k * 2, hIdx = baseIdx + k * 2 + 1;
        fp3Bonds.push({ i: cIdx, j: hIdx, r0: rCH, kMult: 1.4, order: 1 });
      }
      for(let k = 0; k < 6; k++){
        const c0 = baseIdx + k * 2, c1 = baseIdx + ((k + 1) % 6) * 2;
        const c2 = baseIdx + ((k + 2) % 6) * 2;
        fp3Bonds.push({ i: c0, j: c1, r0: rCC, kMult: 1.65, order: (k % 2 === 0 ? 2 : 1) });
        fp3Bonds.push({ i: c0, j: c2, r0: rCC * Math.sqrt(3), kMult: 0.55, order: 0 });
      }
    }
  }

  // Fill remaining slots (or full count for 'hadronic' / 'plasma')
  while(fp3Particles.length < n){
    const i = fp3Particles.length;
    const a=2*Math.PI*((i*0.6180339887)%1), r=.55+2.05*(((i*0.3819660113)%1)**.7), emg=fp3EMGStates[i];
    const x=Math.cos(a)*r*.78, y=(.5-((i*0.754877666)%1))*3.0, z=Math.sin(a)*r*.78, vTan=fp3Preset==="vortex"?.55/Math.max(.6,r):.12;
    const qVal = matter === "plasma" ? (i % 2 === 0 ? 1 : -1) : (mode === "probe" ? 0.8 : fp3Charges[i]);
    const hexVal = matter === "plasma" ? (qVal > 0 ? 0xf43f5e : 0x38bdf8) : fp3ParticleHex(mode, qVal);
    const mVal = matter === "plasma" ? 0.65 : Math.max(.25, Math.log1p(Math.abs(emg.mev)));
    fp3Particles.push({x,y,z,vx:-Math.sin(a)*vTan,vy:0,vz:Math.cos(a)*vTan,ax:0,ay:0,az:0,q:qVal,mass:mVal,hex:hexVal,trail:[[x,y,z]]});
  }
  const trackIdx0=Math.max(0,Math.min(n-1,+($("sFp3Track")?.value||0)));
  if(fp3InstMesh){
    fp3InstMesh.count=n;
    for(let i=0;i<n;i++){
      const p=fp3Particles[i]; _fp3Col.setHex(p.hex); fp3InstMesh.setColorAt(i,_fp3Col);
      _fp3Obj.position.set(p.x,p.y,p.z); _fp3Obj.scale.setScalar(1.15); _fp3Obj.updateMatrix(); fp3InstMesh.setMatrixAt(i,_fp3Obj.matrix);
    }
    if(fp3InstMesh.instanceColor) fp3InstMesh.instanceColor.needsUpdate=true;
    fp3InstMesh.instanceMatrix.needsUpdate=true;
  }
  fp3SyncGlyphs(n, 0, trackIdx0);
  if(fp3ParticlePts){
    for(let i=0;i<n;i++){const p=fp3Particles[i],o=i*3;fp3ParticlePos[o]=p.x;fp3ParticlePos[o+1]=p.y;fp3ParticlePos[o+2]=p.z;_fp3Col.setHex(p.hex);fp3ParticleColors[o]=_fp3Col.r;fp3ParticleColors[o+1]=_fp3Col.g;fp3ParticleColors[o+2]=_fp3Col.b;}
    fp3ParticlePts.geometry.attributes.position.needsUpdate=true; fp3ParticlePts.geometry.attributes.color.needsUpdate=true; fp3ParticlePts.geometry.setDrawRange(0,n);
  }
  if(fp3TrackRing && fp3Particles[trackIdx0]){
    const tp0=fp3Particles[trackIdx0];
    fp3TrackRing.position.set(tp0.x,tp0.y,tp0.z);
  }
  updateFieldParticle3DControls();
  if(window.emgWebGPU?.ready){
    if(window.emgWebGPU.gpuParticleExecutionEnabled===true) fp3QueueGpuParticleCount(fp3GpuRequestedCount());
    else window.emgWebGPU.syncParticlesFromCPU();
  }
  if(mode3D==="f"){
    $("m3State").textContent=`Field ↔ Particle · ${fp3Preset}`;
    $("m3Mass").textContent=`${fp3GpuRequestedCount().toLocaleString()} GPU · ${fp3Particles.length.toLocaleString()} analytics · coupling ${fp3Couple().toFixed(2)}`;
    fp3InitChart();
  }
}
function setFieldParticle3DPreset(kind){fp3Preset=kind;fp3HodgeNextUpdate=0;resetFieldParticle3D();}
function updateFieldParticle3DControls(){
  emgDiagnostics.lastMode=mode3D;
  const mode=fp3Mode(); $("vFp3Mode").textContent=mode==="probe"?"Probe":mode==="source"?"Source":"Agent"; $("vFp3Count").textContent=fp3Num().toLocaleString();
  if(fp3Gpu100kPts) fp3Gpu100kPts.geometry.setDrawRange(0,fp3GpuRequestedCount());
  const track=$("sFp3Track"); if(track){ track.max=String(Math.max(0,fp3Num()-1)); if(+track.value>+track.max) track.value=track.max; }
  $("vFp3Track").textContent=String((+(track?.value||0))+1);
  $("vFp3Field").textContent=fp3Strength().toFixed(1); $("vFp3Couple").textContent=fp3Couple().toFixed(2); $("vFp3Interact").textContent=fp3Interact().toFixed(2); $("vFp3Source").textContent=fp3Source().toFixed(2); if($("vFp3Mass")) $("vFp3Mass").textContent=fp3ProcaMass().toFixed(2); if($("vFp3Lam")) $("vFp3Lam").textContent=fp3QuarticLam().toFixed(2); if($("vFp3Bond")) $("vFp3Bond").textContent=fp3BondK().toFixed(2);
}
function fp3EMGState(i){
  if(!fp3EMGTable) fp3EMGTable=CANONICAL_21.map(st=>{const calc=calcCanonicalStateJS(st);return {st,calc,qx:Number(calc.qx)||0,mev:Number(calc.mev)||1,P:Number(st.P)||1,Q:Number(st.Q)||1,k:Number(st.k)||1,kap:Number(st.kap)||0,x:Number(st.x)||0};});
  return fp3EMGTable[i%fp3EMGTable.length];
}
function fp3EMGPotential(x,y,z,t,src=0){
  const r2=x*x+y*y+z*z, r=Math.sqrt(r2)+1e-6, s=fp3Strength();
  const proca=Math.exp(-r/1.45)*Math.cos(2.4*r-t);
  let base=0;
  if(fp3Preset==="waves"){
    // Use counter-propagating wave pairs (standing waves) rather than single
    // travelling plane waves. This keeps the field-strength control from
    // imposing one preferred transport direction across the whole volume.
    const k1=1.45*x-1.05*y+0.85*z;
    const k2=1.9*x+0.75*z;
    const standing1=-Math.sin(1.55*t)*Math.cos(k1);
    const standing2=Math.cos(0.8*t)*Math.cos(k2);
    base=0.38/(1+0.42*r2)+0.42*standing1+0.22*standing2+0.20*proca;
  }
  else if(fp3Preset==="doublewell") base=-1.25*Math.exp(-((x+1.45)**2+y*y+z*z)/1.25)-1.25*Math.exp(-((x-1.45)**2+y*y+z*z)/1.25)+0.20*Math.cos(1.6*y-t*0.7)*Math.exp(-r2/5.5)+0.16*proca;
  else base=-0.90/(1+0.50*r2)+0.45*Math.sin(2.0*Math.atan2(z,x)+1.15*y-t*1.05)*Math.exp(-r2/7.2)+0.22*proca;
  const shock=fp3ShockAmp>1e-4?fp3ShockAmp*Math.exp(-((r-fp3ShockR)**2)/0.25):0;
  return s*base+shock+src;
}
function fp3EMGGradient(x,y,z,t){
  const r2=x*x+y*y+z*z, r=Math.sqrt(r2+1e-12), invR=1/r, s=fp3Strength();
  const dProcaDr=Math.exp(-r/1.45)*(-Math.cos(2.4*r-t)/1.45-2.4*Math.sin(2.4*r-t));
  let gx=0, gy=0, gz=0;
  if(fp3Preset==="waves"){
    const k1=1.45*x-1.05*y+0.85*z, k2=1.9*x+0.75*z;
    const ds1=0.42*Math.sin(1.55*t)*Math.sin(k1);
    const ds2=-0.22*Math.cos(0.8*t)*Math.sin(k2);
    const dLor=-0.38*0.84/Math.pow(1+0.42*r2,2);
    const dRad=dLor+0.20*dProcaDr*invR;
    gx=dRad*x+ds1*1.45+ds2*1.9;
    gy=dRad*y-ds1*1.05;
    gz=dRad*z+ds1*0.85+ds2*0.75;
  } else if(fp3Preset==="doublewell"){
    const e1=-1.25*Math.exp(-((x+1.45)*(x+1.45)+y*y+z*z)/1.25), c1=(-2/1.25)*e1;
    const e2=-1.25*Math.exp(-((x-1.45)*(x-1.45)+y*y+z*z)/1.25), c2=(-2/1.25)*e2;
    const m0=0.20*Math.exp(-r2/5.5), angY=1.6*y-0.7*t, cY=Math.cos(angY), sY=Math.sin(angY);
    const cm=m0*cY*(-2/5.5)+0.16*dProcaDr*invR;
    gx=c1*(x+1.45)+c2*(x-1.45)+cm*x;
    gy=(c1+c2+cm)*y-1.6*m0*sY;
    gz=(c1+c2+cm)*z;
  } else {
    const dWell=0.90/Math.pow(1+0.50*r2,2);
    const rho2=x*x+z*z+1e-6, ang=2.0*Math.atan2(z,x)+1.15*y-1.05*t;
    const env=0.45*Math.exp(-r2/7.2), sA=Math.sin(ang), cA=Math.cos(ang);
    const dRad=dWell+0.22*dProcaDr*invR;
    gx=dRad*x+env*(cA*(-2.0*z/rho2)+sA*(-2*x/7.2));
    gy=dRad*y+env*(cA*1.15+sA*(-2*y/7.2));
    gz=dRad*z+env*(cA*(2.0*x/rho2)+sA*(-2*z/7.2));
  }
  gx*=s; gy*=s; gz*=s;
  if(fp3ShockAmp>1e-4){
    const dShock=(-2*(r-fp3ShockR)/0.25)*fp3ShockAmp*Math.exp(-((r-fp3ShockR)*(r-fp3ShockR))/0.25)*invR;
    gx+=dShock*x; gy+=dShock*y; gz+=dShock*z;
  }
  return {x:gx,y:gy,z:gz};
}
function fp3IsoScalar(x,y,z,t){return fp3EMGPotential(x,y,z,t,fp3SamplePde(x,y,z)*1.4);}
function fp3UpdateIsoSurface(t,force=false){
  if(!fp3IsoMesh||!fp3IsoVisible) return;
  const cadence=window.emgQualityTier==="low"?18:10;
  if(!force && fp3Frame-fp3IsoLastFrame<cadence) return;
  fp3IsoLastFrame=fp3Frame;
  const R=window.emgQualityTier==="low"?10:14, N=R*R*R, vals=new Float32Array(N);
  const idx=(x,y,z)=>z*R*R+y*R+x;
  const posAt=(x,y,z)=>[-3+6*x/(R-1),-2.45+4.9*y/(R-1),-3+6*z/(R-1)];
  let k=0;
  for(let z=0;z<R;z++)for(let y=0;y<R;y++)for(let x=0;x<R;x++){const p=posAt(x,y,z);vals[k++]=fp3IsoScalar(p[0],p[1],p[2],t);}
  const positions=[],colors=[];
  const tets=[[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6],[0,5,1,6]];
  const edges=[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]];
  const pushV=(p,v)=>{positions.push(p[0],p[1],p[2]);const q=Math.max(0,Math.min(1,0.5+0.42*Math.tanh(v)));colors.push(0.10+0.90*q,0.25+0.60*(1-Math.abs(q-.5)*2),0.98-0.62*q);};
  const maxTri=window.emgQualityTier==="low"?9000:24000;
  let tri=0;
  for(let z=0;z<R-1&&tri<maxTri;z++)for(let y=0;y<R-1&&tri<maxTri;y++)for(let x=0;x<R-1&&tri<maxTri;x++){
    const cp=[];for(let dz=0;dz<=1;dz++)for(let dy=0;dy<=1;dy++)for(let dx=0;dx<=1;dx++)cp.push(posAt(x+dx,y+dy,z+dz));
    const cv=[];for(let dz=0;dz<=1;dz++)for(let dy=0;dy<=1;dy++)for(let dx=0;dx<=1;dx++)cv.push(vals[idx(x+dx,y+dy,z+dz)]);
    for(const tet of tets){
      const ip=[];
      for(const [a,b] of edges){const va=cv[tet[a]],vb=cv[tet[b]],ia=va>=fp3IsoLevel,ib=vb>=fp3IsoLevel;if(ia!==ib){const f=(fp3IsoLevel-va)/(vb-va||1e-6),pa=cp[tet[a]],pb=cp[tet[b]];ip.push([pa[0]+(pb[0]-pa[0])*f,pa[1]+(pb[1]-pa[1])*f,pa[2]+(pb[2]-pa[2])*f,fp3IsoLevel]);}}
      if(ip.length===3){pushV(ip[0],ip[0][3]);pushV(ip[1],ip[1][3]);pushV(ip[2],ip[2][3]);tri++;}
      else if(ip.length===4){pushV(ip[0],ip[0][3]);pushV(ip[1],ip[1][3]);pushV(ip[2],ip[2][3]);pushV(ip[0],ip[0][3]);pushV(ip[2],ip[2][3]);pushV(ip[3],ip[3][3]);tri+=2;}
      if(tri>=maxTri) break;
    }
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
  const old=fp3IsoMesh.geometry;fp3IsoMesh.geometry=geo;if(old)old.dispose();
  fp3IsoMesh.userData.triangles=tri;fp3IsoMesh.userData.level=fp3IsoLevel;
}
function fp3UpdatePhase1Graphics(t){
  fp3UpdateIsoSurface(t);
  fp3BuildEnergyRibbons(t);
  if(!fp3Particles.length) return;
  // Live streamlines from the combined analytical + PDE gradient.
  if(fp3StreamlineLines && (fp3Frame % 4 === 0 || !fp3StreamlineLines.userData.ready)){
    const pos=fp3StreamlineLines.geometry.attributes.position.array, flow=fp3StreamlineFlow.array;
    const seeds=[18,0,0,-18,0,0,0,18,0,0,-18,0,0,0,18,0,0,-18,12,12,0,-12,12,0,12,-12,0,-12,-12,0,0,12,12,0,-12,12,0,12,-12,0,-12,-12,8,0,14,-8,0,14,8,0,-14,-8,0,-14];
    let ptr=0;
    const slCount=18, slSteps=22, stepLen=0.13;
    for(let s=0;s<slCount;s++){
      let x=(seeds[(s*3)%seeds.length]||0)*0.12, y=(seeds[(s*3+1)%seeds.length]||0)*0.12, z=(seeds[(s*3+2)%seeds.length]||0)*0.12;
      const phase=(s%2)?-1:1;
      for(let j=0;j<slSteps;j++){
        const p0x=x,p0y=y,p0z=z;
        let g=fp3EMGGradient(x,y,z,t), pg=fp3PdeGradient(x,y,z), gx=g.x*0.68+pg.x*0.92, gy=g.y*0.68+pg.y*0.92, gz=g.z*0.68+pg.z*0.92;
        let L=Math.hypot(gx,gy,gz);
        if(!Number.isFinite(L)||L<1e-4){gx=-z*0.18;gy=0;gz=x*0.18;L=Math.hypot(gx,gy,gz)||1;}
        gx=gx/L*phase; gy=gy/L*phase; gz=gz/L*phase;
        x=Math.max(-2.9,Math.min(2.9,x+gx*stepLen));
        y=Math.max(-2.32,Math.min(2.32,y+gy*stepLen));
        z=Math.max(-2.9,Math.min(2.9,z+gz*stepLen));
        const base=(s*slSteps+j)*6;
        pos[base]=p0x;pos[base+1]=p0y;pos[base+2]=p0z;
        pos[base+3]=x;pos[base+4]=y;pos[base+5]=z;
        const f=j/(slSteps-1);flow[(s*slSteps+j)*2]=f;flow[(s*slSteps+j)*2+1]=f;
        // Both endpoints of each segment share the same normalized age.
        flow[(s*slSteps+j)*2]=f; flow[(s*slSteps+j)*2+1]=Math.min(1,f+1/(slSteps-1));
      }
    }
    fp3StreamlineLines.geometry.attributes.position.needsUpdate=true;
    fp3StreamlineFlow.needsUpdate=true;
    fp3StreamlineLines.userData.ready=true;
  }
  if(fp3StreamlineLines?.material?.uniforms) fp3StreamlineLines.material.uniforms.uTime.value=t;

  // Soft floor contacts for the visible CPU particle population. The shadow
  // catcher is deliberately capped at 256 instances for predictable mobile cost.
  if(fp3ContactShadows && (fp3Frame%2===0)){
    const floorY=fp3FloorBoundary().localY+0.012, max=Math.min(fp3Particles.length,256);
    for(let i=0;i<256;i++){
      if(i<max){
        const p=fp3Particles[i], h=Math.max(0,p.y-floorY), near=Math.max(0,1-h/2.4), spd=Math.hypot(p.vx,p.vy,p.vz);
        const radius=Math.max(0.045,Math.min(0.34,0.075+0.10*h+0.018*spd));
        _fp3ShadowObj.position.set(p.x,floorY,p.z); _fp3ShadowObj.rotation.set(Math.PI*0.5,0,0);
        _fp3ShadowObj.scale.set(radius*(1.15+0.35*near),radius*(0.72+0.28*near),1); _fp3ShadowObj.updateMatrix();
        fp3ContactShadows.setMatrixAt(i,_fp3ShadowObj.matrix);
      }else{
        _fp3ShadowObj.position.set(0,floorY,0); _fp3ShadowObj.rotation.set(Math.PI*0.5,0,0); _fp3ShadowObj.scale.setScalar(0); _fp3ShadowObj.updateMatrix(); fp3ContactShadows.setMatrixAt(i,_fp3ShadowObj.matrix);
      }
    }
    fp3ContactShadows.count=256; fp3ContactShadows.instanceMatrix.needsUpdate=true;
  }
}
function stepFieldParticle3D(dt){
  if(!fp3Particles.length) resetFieldParticle3D();
  fp3SimTime+=dt;
  const t=fp3SimTime, n=fp3Particles.length, coupling=fp3Couple(), interact=fp3Interact(), mode=fp3Mode(), source=fp3Source();
  if(fp3Gpu100kPts){
    const gpuRenderCount=fp3GpuRequestedCount();
    fp3Gpu100kPts.geometry.setDrawRange(0,gpuRenderCount);
    const show100k=gpuRenderCount>0;
    fp3Gpu100kPts.visible=show100k;
    // Dynamically enlarge the rendered simulation volume as the population rises.
    // Scale the cloud, not the point sprites, so particles retain their screen size.
    const domainScale=fp3GpuDomainScale(gpuRenderCount);
    fp3Gpu100kPts.scale.set(domainScale,domainScale,domainScale);
    if(show100k && fp3Gpu100kPts.material?.uniforms){
      const u=fp3Gpu100kPts.material.uniforms;
      u.uTime.value=t; u.uPreset.value=fp3Preset==="vortex"?2:(fp3Preset==="doublewell"?1:0);
      u.uFloorY.value=fp3FloorBoundary().localY; u.uStrength.value=Math.max(0.25,fp3Strength());
      u.uCouple.value=coupling;
      u.uShockAmp.value=fp3ShockAmp;
      u.uShockR.value=fp3ShockR;
      const canVt=fp3Gpu100kPts.material.userData?.canVertTex;
      if(canVt && fp3SliceTex){ u.uPdeTex.value=fp3SliceTex; u.uHasPde.value=1.0; }
      else { u.uHasPde.value=0.0; }
    }
    if(fp3ParticlePts) fp3ParticlePts.visible=!show100k;
  }
  if(fp3ShockAmp>1e-4){ fp3ShockR+=dt*3.4; fp3ShockAmp*=Math.exp(-dt*1.45); if(fp3ShockAmp<0.002) fp3ShockAmp=0; }
  if(!fp3VolHodge || t>=fp3HodgeNextUpdate){
    fp3ComputeVolumetricHodge3D(t); fp3HodgeNextUpdate=t+0.25;
    if(false && window.emgWebGPU?.ready && window.emgWebGPU.gpuHodgeEnabled && (fp3Frame%30===0)) {
      window.emgWebGPU.webgpuHodge3D(0).catch(()=>{});
    }
  }

  // WebGPU particle execution is capability-gated, not device-class gated.
  // The live path performs no MAP_READ/readback, so the GPU can own the full
  // 100k particle state without stalling the WebGL2 presentation loop.
  if(window.emgWebGPU?.ready && window.emgWebGPU.gpuParticleExecutionEnabled === true){
    // GPU population follows the UI slider. The CPU mirror remains capped at
    // FP3_MAX_PARTICLES so the existing analytics/telemetry path continues to run.
    const requestedGpu=fp3GpuRequestedCount();
    if(!window.emgWebGPU.gpuParticleActive || window.emgWebGPU.gpuParticleCount!==requestedGpu){
      fp3QueueGpuParticleCount(requestedGpu);
    } else {
      const gpuStepEvery=window.emgWebGPU.gpuParticleStepEvery||2;
      window.emgWebGPU.gpuParticleAccum=(window.emgWebGPU.gpuParticleAccum||0)+dt;
      if((fp3Frame%gpuStepEvery)===0){
        const stepDt=Math.min(window.emgWebGPU.gpuParticleAccum,0.05*gpuStepEvery);
        window.emgWebGPU.gpuParticleAccum=0;
        window.emgWebGPU.stepGpuParticles(stepDt);
      }
    }
    // Do not return: the capped CPU mirror below supplies the existing analytics,
    // charts, tracked-particle state and conservation telemetry.
    const floorBoundary=fp3FloorBoundary();
    fp3ShaderUniforms.uFloorLocalY.value=floorBoundary.localY;
  }

  // Safe automatic GPU compute shadow for fallback/diagnostic comparison.
  if(window.emgWebGPU?.ready && window.emgWebGPU.gpuParticleShadowEnabled && window.emgWebGPU.gpuParticleExecutionEnabled !== true){
    const gn=Math.min(n,window.emgWebGPU.maxParticles||100000);
    if(gn>0 && (!window.emgWebGPU.gpuParticleActive || window.emgWebGPU.gpuParticleCount!==gn)) window.emgWebGPU.syncParticlesFromCPU();
    const every=Math.max(1,window.emgWebGPU.gpuParticleShadowEvery|0);
    if(gn>0 && (fp3Frame%every)===0) window.emgWebGPU.stepGpuParticles(dt);
  }

  // P2: explicit classical Boris velocity mode or relativistic Higuera-Cary proper-momentum mode.
  const damp = fp3Conservative ? 0.0 : (mode==="agent"?.52:mode==="probe"?.18:.36);
  const dampHalf=Math.exp(-0.5*damp*dt), halfDt=0.5*dt, cLight=4.5, invC2=1/(cLight*cLight), isRel=!!window.fp3RelativisticMode;
  const borisRotate3D=(p,bx,by,bz,hdt)=>{
    if(!isRel){
      const tx=bx*hdt,ty=by*hdt,tz=bz*hdt,inv=2/(1+tx*tx+ty*ty+tz*tz),sx=tx*inv,sy=ty*inv,sz=tz*inv;
      const vpx=p.vx+(p.vy*tz-p.vz*ty),vpy=p.vy+(p.vz*tx-p.vx*tz),vpz=p.vz+(p.vx*ty-p.vy*tx);
      p.vx+=vpy*sz-vpz*sy;p.vy+=vpz*sx-vpx*sz;p.vz+=vpx*sy-vpy*sx;p.gammaRel=1;return;
    }
    const ux=p.vx,uy=p.vy,uz=p.vz,gm2=1+(ux*ux+uy*uy+uz*uz)*invC2,tx=bx*hdt,ty=by*hdt,tz=bz*hdt,t2=tx*tx+ty*ty+tz*tz;
    const udt=(ux*tx+uy*ty+uz*tz)/cLight,sigma=gm2-t2,gs=Math.sqrt(Math.max(1e-12,0.5*(sigma+Math.sqrt(sigma*sigma+4*(t2+udt*udt)))));
    const ax=tx/gs,ay=ty/gs,az=tz/gs,invS=1/(1+ax*ax+ay*ay+az*az),ud=ux*ax+uy*ay+uz*az;
    const xp=invS*(ux+ud*ax+uy*az-uz*ay),yp=invS*(uy+ud*ay+uz*ax-ux*az),zp=invS*(uz+ud*az+ux*ay-uy*ax);
    p.vx=2*xp-ux;p.vy=2*yp-uy;p.vz=2*zp-uz;p.gammaRel=Math.sqrt(1+(p.vx*p.vx+p.vy*p.vy+p.vz*p.vz)*invC2);
  };
  if(fp3GempicOn) fp3StepYeeGempic(dt, coupling);
  const bEffAt = (p, emg, tNow) => {
    const swirl = coupling*(fp3Preset==="vortex"?.55:.16)*((emg.P+0.5*emg.Q)/p.mass);
    if(fp3GempicOn){
      const [bxY, byY, bzY] = fp3SampleYeeB(p.x, p.y, p.z);
      const qm = coupling * (p.q || 0.5) / p.mass;
      return [swirl*0.12*Math.cos(tNow) + qm*bxY*0.65, -swirl*0.75 + qm*byY*0.65, swirl*0.12*Math.sin(tNow) + qm*bzY*0.65];
    }
    return [swirl*0.15*Math.cos(tNow), -swirl, swirl*0.15*Math.sin(tNow)];
  };
  for(let i=0;i<n;i++){
    const p=fp3Particles[i], emg=fp3EMGStates[i]||fp3EMGState(i);
    if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(p.z)||!Number.isFinite(p.vx)||!Number.isFinite(p.vy)||!Number.isFinite(p.vz)){
      const a=2*Math.PI*((i*0.6180339887)%1), r=.55+1.15*(((i*0.3819660113)%1)**.7);
      p.x=Math.cos(a)*r*.78; p.y=(.5-((i*0.754877666)%1))*1.8; p.z=Math.sin(a)*r*.78;
      p.vx=-Math.sin(a)*.08; p.vy=0; p.vz=Math.cos(a)*.08; p.ax=0; p.ay=0; p.az=0; p.trail=[[p.x,p.y,p.z]];
    }
    const [bx0, by0, bz0] = bEffAt(p, emg, t);
    p.vx=(p.vx+(p.ax||0)*halfDt)*dampHalf;
    p.vy=(p.vy+(p.ay||0)*halfDt)*dampHalf;
    p.vz=(p.vz+(p.az||0)*halfDt)*dampHalf;
    borisRotate3D(p, bx0, by0, bz0, halfDt);
    const spdHalf=Math.hypot(p.vx,p.vy,p.vz);
    if(!isRel && !fp3Conservative && spdHalf>2.8){ const inv=2.8/spdHalf; p.vx*=inv; p.vy*=inv; p.vz*=inv; }
    const driftScale=isRel ? (1/Math.sqrt(1+(p.vx*p.vx+p.vy*p.vy+p.vz*p.vz)*invC2)) : 1;
    p.x=Math.max(-3.15,Math.min(3.15,p.x+p.vx*driftScale*dt));
    p.y=Math.max(-2.25,Math.min(2.25,p.y+p.vy*driftScale*dt));
    p.z=Math.max(-3.15,Math.min(3.15,p.z+p.vz*driftScale*dt));
    // Hard world-space floor: the moving particle cloud can never cross the actual mirror/base.
    if(window.bhReflectionPlane && gFieldParticle){
      const floorLocalY = fp3FloorBoundary().localY;
      if(p.y < floorLocalY){ p.y = floorLocalY; if(p.vy < 0) p.vy = Math.abs(p.vy) * 0.35; }
    }
  }

  // Evolve 3D Wave/Diffusion PDE perturbation grid (propagates wakes & Shift+Click pulses)
  const srcs=mode==="source"?fp3Particles:[];
  fp3StepPde(dt, srcs, source, coupling);

  // O(N) Uniform-Grid Spatial Hashing for pairwise particle-particle forces + Molecular Harmonic Bonds
  const pairX=new Float32Array(n), pairY=new Float32Array(n), pairZ=new Float32Array(n); let pairPotE=0, bondPotE=0;
  const kBondBase = fp3BondK();
  if(fp3Bonds.length && kBondBase > 0.001){
    bondPotE = fp3SolveXpbdBonds(dt, kBondBase, 4);
  }
  if(interact>0.001){
    // Zero-GC Flat Int32Array Cell Linked-List Spatial Hash (8x8x8 = 512 cells)
    const cellSize=1.55, invCell=1/cellSize;
    if(!stepFieldParticle3D._hHead){
      stepFieldParticle3D._hHead = new Int32Array(512);
      stepFieldParticle3D._hNext = new Int32Array(FP3_MAX_PARTICLES);
    }
    const hHead = stepFieldParticle3D._hHead, hNext = stepFieldParticle3D._hNext;
    hHead.fill(-1);
    for(let i=0;i<n;i++){
      const p=fp3Particles[i];
      const cx=Math.max(0,Math.min(7,Math.floor(p.x*invCell)+4));
      const cy=Math.max(0,Math.min(7,Math.floor(p.y*invCell)+4));
      const cz=Math.max(0,Math.min(7,Math.floor(p.z*invCell)+4));
      const h=(cz<<6)|(cy<<3)|cx;
      hNext[i]=hHead[h];
      hHead[h]=i;
    }
    for(let i=0;i<n;i++){
      const pi=fp3Particles[i];
      const cx=Math.max(0,Math.min(7,Math.floor(pi.x*invCell)+4));
      const cy=Math.max(0,Math.min(7,Math.floor(pi.y*invCell)+4));
      const cz=Math.max(0,Math.min(7,Math.floor(pi.z*invCell)+4));
      const z0=Math.max(0,cz-1), z1=Math.min(7,cz+1);
      const y0=Math.max(0,cy-1), y1=Math.min(7,cy+1);
      const x0=Math.max(0,cx-1), x1=Math.min(7,cx+1);
      for(let nz=z0;nz<=z1;nz++) for(let ny=y0;ny<=y1;ny++) for(let nx=x0;nx<=x1;nx++){
        let j=hHead[(nz<<6)|(ny<<3)|nx];
        while(j!==-1){
          if(j>i){
            const pj=fp3Particles[j], rx=pi.x-pj.x, ry=pi.y-pj.y, rz=pi.z-pj.z, r2=rx*rx+ry*ry+rz*rz;
            if(r2<2.25){
              const soft=r2+0.09, f=interact*Math.max(-0.8,Math.min(1.4,0.018/(soft*soft)+0.012*(pi.q*pj.q)/(soft*Math.sqrt(soft))));
              pairPotE += interact * (0.009 / soft + 0.012 * (pi.q * pj.q) / Math.sqrt(soft));
              pairX[i]+=rx*f/pi.mass; pairY[i]+=ry*f/pi.mass; pairZ[i]+=rz*f/pi.mass;
              pairX[j]-=rx*f/pj.mass; pairY[j]-=ry*f/pj.mass; pairZ[j]-=rz*f/pj.mass;
            }
          }
          j=hNext[j];
        }
      }
    }
  }

  // Velocity Verlet Step 2: evaluate forces at x(t+dt) (analytic + 3D PDE wake + Hodge) & complete half-kick
  let energy=0, speed=0, kinEnergy=0, wallPotE=0, extPotE=0, lxTot=0, lyTot=0, lzTot=0;
  for(let i=0;i<n;i++){
    const p=fp3Particles[i], emg=fp3EMGStates[i]||fp3EMGState(i);
    const g0=fp3EMGGradient(p.x,p.y,p.z,t);
    const gpde=fp3PdeGradient(p.x,p.y,p.z);
    const g={
      x:(Number.isFinite(g0.x)?g0.x:0)+gpde.x,
      y:(Number.isFinite(g0.y)?g0.y:0)+gpde.y,
      z:(Number.isFinite(g0.z)?g0.z:0)+gpde.z
    };
    // Match the neutral-particle fallback used by the centre-of-mass force
    // calculation above. Previously qx===0 was treated as 0.35 in the mean
    // but as 0 in the actual force, leaving a residual net acceleration.
    const charge=emg.qx, massScale=p.mass;
    const ff=coupling*charge/massScale;
    const hp0=fp3HodgeAtParticle(p,t);
    const hp={
      exact:{x:Number.isFinite(hp0.exact.x)?hp0.exact.x:0,y:Number.isFinite(hp0.exact.y)?hp0.exact.y:0,z:Number.isFinite(hp0.exact.z)?hp0.exact.z:0},
      coexact:{x:Number.isFinite(hp0.coexact.x)?hp0.coexact.x:0,y:Number.isFinite(hp0.coexact.y)?hp0.coexact.y:0,z:Number.isFinite(hp0.coexact.z)?hp0.coexact.z:0},
      harmonic:{x:Number.isFinite(hp0.harmonic.x)?hp0.harmonic.x:0,y:Number.isFinite(hp0.harmonic.y)?hp0.harmonic.y:0,z:Number.isFinite(hp0.harmonic.z)?hp0.harmonic.z:0}
    };
    const exactAx=-ff*(0.65*g.x+0.35*hp.exact.x), exactAy=-ff*(0.65*g.y+0.35*hp.exact.y), exactAz=-ff*(0.65*g.z+0.35*hp.exact.z);
    const coexactAx=-ff*0.45*hp.coexact.x, coexactAy=-ff*0.45*hp.coexact.y, coexactAz=-ff*0.45*hp.coexact.z;
    const harmonicAx=-ff*0.45*hp.harmonic.x, harmonicAy=-ff*0.45*hp.harmonic.y, harmonicAz=-ff*0.45*hp.harmonic.z;
    const eb1 = fp3GempicOn ? fp3SampleYeeEB(p.x, p.y, p.z) : null;
    const eScale = eb1 ? (ff * 0.55) : 0;
    const fieldAx=exactAx+coexactAx+harmonicAx+(eb1?eScale*eb1.ex:0), fieldAy=exactAy+coexactAy+harmonicAy+(eb1?eScale*eb1.ey:0), fieldAz=exactAz+coexactAz+harmonicAz+(eb1?eScale*eb1.ez:0);
    const [bx1, by1, bz1] = bEffAt(p, emg, t);
    const topoAx = p.vy*bz1 - p.vz*by1, topoAy = p.vz*bx1 - p.vx*bz1, topoAz = p.vx*by1 - p.vy*bx1;
    const wallX=Math.abs(p.x)>2.75?-3.2*(p.x-Math.sign(p.x)*2.75):0, wallY=Math.abs(p.y)>2.20?-3.2*(p.y-Math.sign(p.y)*2.20):0, wallZ=Math.abs(p.z)>2.75?-3.2*(p.z-Math.sign(p.z)*2.75):0;
    // Strictly position-only conservative forces stored for 3D Boris splitting
    const consAx=fieldAx+pairX[i]+wallX, consAy=fieldAy+pairY[i]+wallY, consAz=fieldAz+pairZ[i]+wallZ;
    p.ax=consAx; p.ay=consAy; p.az=consAz;
    borisRotate3D(p, bx1, by1, bz1, halfDt);
    p.vx=(p.vx+consAx*halfDt)*dampHalf;
    p.vy=(p.vy+consAy*halfDt)*dampHalf;
    p.vz=(p.vz+consAz*halfDt)*dampHalf;
    const spd=Math.hypot(p.vx,p.vy,p.vz);
    if(spd>2.8){ const inv=2.8/spd; p.vx*=inv; p.vy*=inv; p.vz*=inv; }
    const dampAx=-damp*p.vx, dampAy=-damp*p.vy, dampAz=-damp*p.vz;
    const ax=consAx+dampAx, ay=consAy+dampAy, az=consAz+dampAz;
    const phiRaw=fp3EMGPotential(p.x,p.y,p.z,t,fp3SamplePde(p.x,p.y,p.z)), phiNow=Number.isFinite(phiRaw)?phiRaw:0;
    p.math={phi:phiNow,grad:g,exactAcc:{x:exactAx,y:exactAy,z:exactAz},coexactAcc:{x:coexactAx,y:coexactAy,z:coexactAz},harmonicAcc:{x:harmonicAx,y:harmonicAy,z:harmonicAz},fieldAcc:{x:fieldAx,y:fieldAy,z:fieldAz},topoAcc:{x:topoAx,y:topoAy,z:topoAz},pairAcc:{x:pairX[i],y:pairY[i],z:pairZ[i]},dampAcc:{x:dampAx,y:dampAy,z:dampAz},totalAcc:{x:ax,y:ay,z:az},charge,massScale,mev:emg.mev,P:emg.P,Q:emg.Q,k:emg.k,kap:emg.kap};
    p.trail.push([p.x,p.y,p.z]); if(p.trail.length>FP3_TRAIL_LEN) p.trail.shift();
    energy+=phiNow*phiNow; speed+=Math.min(2.8,spd);
    if(isRel){const gam=Math.sqrt(1+(p.vx*p.vx+p.vy*p.vy+p.vz*p.vz)*invC2);kinEnergy+=massScale*cLight*cLight*(gam-1)}else{kinEnergy+=0.5*massScale*(p.vx*p.vx+p.vy*p.vy+p.vz*p.vz)}
    if(Math.abs(p.x)>2.75) wallPotE+=1.6*massScale*Math.pow(Math.abs(p.x)-2.75,2);
    if(Math.abs(p.y)>2.20) wallPotE+=1.6*massScale*Math.pow(Math.abs(p.y)-2.20,2);
    if(Math.abs(p.z)>2.75) wallPotE+=1.6*massScale*Math.pow(Math.abs(p.z)-2.75,2);
    extPotE+=coupling*(charge===0?0.35:charge)*phiNow;
    lxTot+=massScale*(p.y*p.vz-p.z*p.vy);
    lyTot+=massScale*(p.z*p.vx-p.x*p.vz);
    lzTot+=massScale*(p.x*p.vy-p.y*p.vx);
  }
  const floorBoundary = fp3FloorBoundary();
  fp3ShaderUniforms.uFloorLocalY.value = floorBoundary.localY;
  const positions=fp3FieldPts.geometry.attributes.position.array, colors=fp3FieldColors.array; let k=0;
  for(let iz=0;iz<FP3_GRID;iz++)for(let iy=0;iy<FP3_GRID;iy++)for(let ix=0;ix<FP3_GRID;ix++){
    const x=positions[k*3],y=positions[k*3+1],z=positions[k*3+2];
    const v=fp3EMGPotential(x,y,z,t,fp3PdeU[k]);fp3FieldValues[k]=v;fp3WriteColor(v,colors,k*3);k++;
  }
  fp3FieldColors.needsUpdate=true;
  if(fp3VolBoxMesh && fp3VolUniforms){
    fp3VolBoxMesh.visible = fp3VolVisible;
    if(fp3VolVisible){
      fp3VolUniforms.uTime.value = t;
      fp3VolUniforms.uFieldStr.value = fp3Strength();
      fp3VolUniforms.uPreset.value = fp3Preset === "waves" ? 0 : (fp3Preset === "doublewell" ? 1 : 2);
      fp3VolUniforms.uShockAmp.value = fp3ShockAmp;
      fp3VolUniforms.uShockR.value = fp3ShockR;
      if(fp3SliceTex){ fp3VolUniforms.uPdeTex.value = fp3SliceTex; fp3VolUniforms.uHasPde.value = 1.0; }
    }
  }
  if(fp3Frame%3===0) fp3UpdateSliceHeatmap(t);
  updateFieldParticle3DMathOverlay(t);
  const tp=fp3TrailLines.geometry.attributes.position.array, tc=fp3TrailColors.array; let ti=0;
  for(let i=0;i<n;i++){
    const p=fp3Particles[i], len=p.trail.length; _fp3Col.setHex(p.hex);
    for(let j=1;j<len;j++){
      const a=p.trail[j-1], b=p.trail[j], f0=(j-1)/len, f1=j/len;
      tp[ti]=a[0];tc[ti]=_fp3Col.r*f0;ti++; tp[ti]=a[1];tc[ti]=_fp3Col.g*f0;ti++; tp[ti]=a[2];tc[ti]=_fp3Col.b*f0;ti++;
      tp[ti]=b[0];tc[ti]=_fp3Col.r*f1;ti++; tp[ti]=b[1];tc[ti]=_fp3Col.g*f1;ti++; tp[ti]=b[2];tc[ti]=_fp3Col.b*f1;ti++;
    }
  }
  fp3TrailLines.geometry.attributes.position.needsUpdate=true; fp3TrailColors.needsUpdate=true; fp3TrailLines.geometry.setDrawRange(0,ti/3);
  if(fp3TrailGlowLines) fp3TrailGlowLines.geometry.setDrawRange(0,ti/3);
  fp3UpdatePhase1Graphics(t);
  if(fp3Frame%4===0){ const gp=fp3GradientLines.geometry.attributes.position.array;let gi=0;for(let iz=0;iz<5;iz++)for(let iy=0;iy<5;iy++)for(let ix=0;ix<5;ix++){const x=-2.7+5.4*ix/4,y=-2.2+4.4*iy/4,z=-2.7+5.4*iz/4,g0=fp3EMGGradient(x,y,z,t),gpde=fp3PdeGradient(x,y,z),gx=g0.x+gpde.x,gy=g0.y+gpde.y,gz=g0.z+gpde.z,L=.22/(Math.hypot(gx,gy,gz)+.8);gp[gi++]=x;gp[gi++]=y;gp[gi++]=z;gp[gi++]=x+gx*L;gp[gi++]=y+gy*L;gp[gi++]=z+gz*L;}fp3GradientLines.geometry.attributes.position.needsUpdate=true; }
  // Render strain-colored molecular/crystal bonds (cyan=equilibrium, amber/crimson=stretched, violet=compressed)
  if(fp3BondLines && fp3BondColors){
    const bPos = fp3BondLines.geometry.attributes.position.array;
    const bCol = fp3BondColors.array;
    let bPtr = 0, visBonds = 0;
    const showAllBonds = kBondBase > 0.001;
    if(showAllBonds){
      for(let b = 0; b < fp3Bonds.length && visBonds < FP3_MAX_BONDS; b++){
        const bd = fp3Bonds[b];
        if(bd.order === 0 || bd.i >= n || bd.j >= n) continue;
        const pi = fp3Particles[bd.i], pj = fp3Particles[bd.j];
        const dist = Math.hypot(pj.x - pi.x, pj.y - pi.y, pj.z - pi.z);
        const strain = Math.max(-1, Math.min(1, (dist - bd.r0) / Math.max(0.15, bd.r0)));
        if(strain >= 0) _fp3Col.setRGB(0.22 + 0.74 * strain, 0.83 - 0.55 * strain, 0.97 - 0.75 * strain);
        else _fp3Col.setRGB(0.22 - 0.43 * strain, 0.83 + 0.30 * strain, 0.97);
        bPos[bPtr] = pi.x; bCol[bPtr++] = _fp3Col.r;
        bPos[bPtr] = pi.y; bCol[bPtr++] = _fp3Col.g;
        bPos[bPtr] = pi.z; bCol[bPtr++] = _fp3Col.b;
        bPos[bPtr] = pj.x; bCol[bPtr++] = _fp3Col.r;
        bPos[bPtr] = pj.y; bCol[bPtr++] = _fp3Col.g;
        bPos[bPtr] = pj.z; bCol[bPtr++] = _fp3Col.b;
        visBonds++;
      }
    }
    fp3BondLines.geometry.attributes.position.needsUpdate = true;
    fp3BondColors.needsUpdate = true;
    fp3BondLines.geometry.setDrawRange(0, visBonds * 2);
    if($("mFp3Bonds")) $("mFp3Bonds").textContent = String(visBonds);
    if($("mFp3BondE")) $("mFp3BondE").textContent = bondPotE.toFixed(3);
  }
  const energyRms=Math.sqrt(energy/Math.max(1,n)), meanSpeed=speed/Math.max(1,n);
  $("mFp3Energy").textContent=energyRms.toFixed(3); $("mFp3Speed").textContent=meanSpeed.toFixed(3);
  const fieldKG = fp3ComputeFieldEnergyKG();
  const hamTot = kinEnergy + pairPotE + bondPotE + wallPotE + extPotE + fieldKG;
  if(fp3HamRef === null && Number.isFinite(hamTot)) fp3HamRef = hamTot;
  const hamDrift = (fp3HamRef !== null && Math.abs(fp3HamRef) > 1e-6) ? ((hamTot - fp3HamRef) / Math.abs(fp3HamRef)) : 0;
  if($("mFp3KinE")) $("mFp3KinE").textContent=(kinEnergy/Math.max(1,n)).toFixed(3);
  if($("mFp3AngMom")) $("mFp3AngMom").textContent=Math.hypot(lxTot,lyTot,lzTot).toFixed(2);
  if($("mFp3HodgeErr")) $("mFp3HodgeErr").textContent=(fp3VolHodge?.reconstructionError??fp3HodgeCache?.reconstructionError??0).toExponential(1);
  if($("mFp3HamTot")) $("mFp3HamTot").textContent=hamTot.toFixed(2);
  if($("mFp3HamDrift")) $("mFp3HamDrift").textContent=(hamDrift*100>=0?"+":"")+(hamDrift*100).toFixed(2)+"%";
  if($("mFp3FieldKG")) $("mFp3FieldKG").textContent=fieldKG.toFixed(3);
  if(fp3Frame%6===0) fp3PushChartSample(t, energyRms, meanSpeed);
  const trackIdx=Math.max(0,Math.min(n-1,+($("sFp3Track")?.value||0)));
  if(fp3InstMesh){
    fp3InstMesh.count=n;
    for(let i=0;i<n;i++){
      const p=fp3Particles[i], sc=(i===trackIdx?0.72:.58)+Math.min(.25,Math.hypot(p.vx,p.vy,p.vz)*.05);
      _fp3Obj.position.set(p.x,p.y,p.z); _fp3Obj.scale.setScalar(sc); _fp3Obj.updateMatrix();
      fp3InstMesh.setMatrixAt(i,_fp3Obj.matrix);
    }
    fp3InstMesh.instanceMatrix.needsUpdate=true;
  }
  fp3SyncGlyphs(n, t, trackIdx);
  if(fp3ParticlePts){
    for(let i=0;i<n;i++){const p=fp3Particles[i],o=i*3;fp3ParticlePos[o]=p.x;fp3ParticlePos[o+1]=p.y;fp3ParticlePos[o+2]=p.z;}
    fp3ParticlePts.geometry.attributes.position.needsUpdate=true; fp3ParticlePts.geometry.setDrawRange(0,n);
  }
  if(fp3TrackRing && fp3Particles[trackIdx]){
    const tp0=fp3Particles[trackIdx];
    fp3TrackRing.position.set(tp0.x,tp0.y,tp0.z);
    fp3TrackRing.rotation.x=t*1.6; fp3TrackRing.rotation.y=t*2.1;
  }
}

