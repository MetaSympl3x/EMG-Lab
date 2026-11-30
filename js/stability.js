// 3. Full 3D WebGL Laboratory Engine (All 9 Regimes + UnrealBloomPass + Chart.js)
let scene, camera, renderer, composer, orbit;
let gCorpuscle, gPhoton, gBH, gKKT, gHodge, gKontra, gHalo, gPEPS;
let zoneSpheres = [], knotMesh = null, quarkGrp, fluxCyls = [], streamPts, eFieldGrp, eSpines = [];
let eRibG, bRibG, wSeg = 220, wLen = 8.0, bhGrid, R_MIN = 0.45, R_PS = 1.35, echoRing, kktGrid;
let fp3EnergyRibbons=null, fp3EnergyRibbonGlow=null, fp3Phase3LastFrame=-9999, fp3Phase3RibbonsReady=false;
let phase3EnergyRibbons=true, phase3BHLensing=true;
window.bhLensingPass3D=null;
let pTube, kCav, kThrust, becSphere, galPts, pepsNodes = [], pepsEdges = [], meraRings = [], coreLight, gFieldParticle;
let camTrans = false, camGoalPos, camGoalLook;
let mode3D = "f", sym3D = "p", spd3D = 1.0, op3D = 0.28, pulse3DEnergy = 0, inited3D = false, activeView = "3d";
const vis3D = { knot: true, flux: true, quarks: true, shells: true };
const phase3D = { kWave: 2.2, omega: 5.5, amp: 1.05, envWidth: 2.8 };

// === EMG-Lab stability layer =================================================
// Stability-first GPU layer. Selected GPU compute paths are enabled when
// WebGPU is available, but devices use the full GPU particle capacity when WebGPU is available
// and the existing WebGL2 renderer remains authoritative for presentation.
const EMG_MAX_GPU_PARTICLES = 100000;
const EMG_GPU_PARTICLE_BYTES = EMG_MAX_GPU_PARTICLES * 16;
const EMG_SIM_DOMAIN = Object.freeze({
  minX:-3.15,maxX:3.15,minY:-2.25,maxY:2.25,minZ:-3.15,maxZ:3.15,floorY:-2.20,ceilingY:2.25
});
const EMG_MOBILE_GPU_PARTICLES = 100000;
const EMG_DESKTOP_GPU_PARTICLES = 100000;
function emgIsMobile(){
  try { return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent||"") || Math.min(screen?.width||9999,screen?.height||9999)<700; } catch(_){ return false; }
}
function emgRecommendedGpuParticles(){ return EMG_MAX_GPU_PARTICLES; }
const emgDiagnostics = window.EMGDiagnostics = {
  version:"32.0-stable-systems",
  frame:0, frameMs:0, gpuMs:null, lastMode:null,
  quality:{auto:false,level:"High",recommendation:"High"},
  solver:{field:"Yee_CPU",particle:"FP3_CPU",hodge:"Hodge_CPU",bec:"GPE_GPU",gpuParticle:"disabled"},
  boundaries:{type:"reflective-floor + bounded-volume",reflection:0.35,loss:0.65},
  checksums:[], events:[],
  fixedClock:{step:1/60,accum:0,last:0,maxSubsteps:4},
};
function emgDeterministicRng(seed=0x4d474c){
  let x=(seed>>>0)||1;
  return ()=>{ x^=x<<13; x^=x>>>17; x^=x<<5; x>>>=0; return x/4294967296; };
}
function emgChecksum(arr){
  let h=2166136261>>>0;
  const n=Math.min(arr?.length||0,4096);
  for(let i=0;i<n;i++){
    const v=Math.fround(arr[i]||0), u=new Uint32Array(new Float32Array([v]).buffer)[0];
    h^=u; h=Math.imul(h,16777619);
  }
  return (h>>>0).toString(16).padStart(8,"0");
}
function emgRecordChecksum(){
  const p=window.fp3Particles;
  if(!p?.length)return null;
  const sample=p.slice(0,64).flatMap(x=>[x.x,x.y,x.z,x.vx,x.vy,x.vz]);
  const c=emgChecksum(sample);
  emgDiagnostics.checksums.push({frame:emgDiagnostics.frame,particle:c});
  if(emgDiagnostics.checksums.length>32)emgDiagnostics.checksums.shift();
  return c;
}
function emgFixedStep(now,stepFn,step=1/60){
  const c=emgDiagnostics.fixedClock;
  if(!Number.isFinite(c.last))c.last=now;
  const dt=Math.min(.25,Math.max(0,(now-c.last)/1000)); c.last=now; c.accum+=dt;
  let n=0; while(c.accum>=step && n<c.maxSubsteps){stepFn(step);c.accum-=step;n++;}
  if(n===c.maxSubsteps)c.accum=Math.min(c.accum,step);
  return n;
}
function emgDomainClamp(x,y,z){return {
  x:Math.min(EMG_SIM_DOMAIN.maxX,Math.max(EMG_SIM_DOMAIN.minX,x)),
  y:Math.min(EMG_SIM_DOMAIN.maxY,Math.max(EMG_SIM_DOMAIN.minY,Math.max(EMG_SIM_DOMAIN.floorY,y))),
  z:Math.min(EMG_SIM_DOMAIN.maxZ,Math.max(EMG_SIM_DOMAIN.minZ,z))
};}
function emgRecommendQuality(gpuMs,frameMs){
  const g=Number(gpuMs), f=Number(frameMs);
  const ms=Number.isFinite(g)?g:(Number.isFinite(f)?f:16.7);
  return ms>33.3?"Emergency":ms>22?"Performance":ms>16.7?"Balanced":ms>12?"High":"Ultra";
}
const emgResourceRegistry=window.EMGResourceRegistry={
  geometries:new Set(),materials:new Set(),textures:new Set(),targets:new Set(),
  track(type,obj){if(obj)this[type]?.add(obj);return obj;},
  untrack(type,obj){if(obj)this[type]?.delete(obj);},
  dispose(type,obj){if(!obj)return;try{obj.dispose?.();}catch(_){}this.untrack(type,obj);},
  disposeAll(){
    for(const [type,set] of [["geometries",this.geometries],["materials",this.materials],["textures",this.textures],["targets",this.targets]]){
      for(const obj of set){try{obj.dispose?.();}catch(_){} } set.clear();
    }
  },
  counts(){return {geometries:this.geometries.size,materials:this.materials.size,textures:this.textures.size,targets:this.targets.size};}
};
const emgBoundaryModel=window.EMGBoundaryModel={
  type:"reflective-floor",
  min:[EMG_SIM_DOMAIN.minX,EMG_SIM_DOMAIN.minY,EMG_SIM_DOMAIN.minZ],
  max:[EMG_SIM_DOMAIN.maxX,EMG_SIM_DOMAIN.maxY,EMG_SIM_DOMAIN.maxZ],
  floorY:EMG_SIM_DOMAIN.floorY,
  coefficient:0.35,
  describe(){return {type:this.type,min:this.min.slice(),max:this.max.slice(),floorY:this.floorY,coefficient:this.coefficient};},
  set(type,coefficient){this.type=String(type||"reflective-floor");if(Number.isFinite(coefficient))this.coefficient=Math.max(0,Math.min(1,coefficient));return this.describe();}
};
window.EMGVerifyAll=()=>({
  frame:emgDiagnostics.frame,frameMs:emgDiagnostics.frameMs,gpuMs:emgDiagnostics.gpuMs,
  authority:{...emgDiagnostics.solver},domain:emgBoundaryModel.describe(),quality:{...emgDiagnostics.quality},
  renderer:renderer?{contextLost:renderer.getContext()?.isContextLost?.()||false,memory:{...renderer.info.memory},render:{...renderer.info.render}}:null,
  resources:emgResourceRegistry.counts(),checksums:emgDiagnostics.checksums.slice(-8)
});
window.EMGSolverChecks={
  fp3(){
    const p=window.fp3Particles||[]; let finite=0,energy=0,maxSpeed=0;
    for(const x of p){const vals=[x.x,x.y,x.z,x.vx,x.vy,x.vz];if(vals.every(Number.isFinite))finite++;const v2=x.vx*x.vx+x.vy*x.vy+x.vz*x.vz;energy+=0.5*(Number(x.mass)||1)*v2;maxSpeed=Math.max(maxSpeed,Math.sqrt(v2));}
    return {particles:p.length,finiteRatio:p.length?finite/p.length:1,kineticEnergy:energy,maxSpeed};
  },
  hodge(){
    const h=window.fp3VolHodge; if(!h)return {available:false};
    const exact=h.exact||[],coexact=h.coexact||[],harmonic=h.harmonic||[];
    const norm=a=>{let s=0;for(const v of a||[])s+=v*v;return Math.sqrt(s);};
    return {available:true,exactNorm:norm(exact),coexactNorm:norm(coexact),harmonicNorm:norm(harmonic)};
  },
  bec(){
    const g=window.gpeGpu; return {available:!!g,ping:g?.ping??null};
  },
  boundary(){return {...emgBoundaryModel.describe(),reflectionLoss:1-emgBoundaryModel.coefficient};
  }
};
window.EMGSetQualityAuto=(enabled)=>{emgDiagnostics.quality.auto=!!enabled;return emgDiagnostics.quality.auto;};
window.EMGGetQualityRecommendation=()=>emgDiagnostics.quality.recommendation;
window.EMGFixedStep=emgFixedStep;
window.EMGDomain=emgBoundaryModel;
window.EMGForceContextTest=()=>{const gl=renderer?.getContext();const ext=gl?.getExtension("WEBGL_lose_context");if(!ext)return false;ext.loseContext();setTimeout(()=>ext.restoreContext(),750);return true;};
window.emgGpuProfiler={
  active:false,inFlight:false,ext:null,query:null,lastNs:null,
  enable(){this.active=true;return true;},
  disable(){this.active=false;if(this.inFlight){try{renderer?.getContext()?.endQuery(this.ext?.TIME_ELAPSED_EXT);}catch(_){}}this.inFlight=false;return true;},
  begin(){const gl=renderer?.getContext();this.ext=gl?.getExtension("EXT_disjoint_timer_query_webgl2");if(!this.ext||!this.active||this.inFlight)return false;this.query=gl.createQuery();gl.beginQuery(this.ext.TIME_ELAPSED_EXT,this.query);this.inFlight=true;return true;},
  end(){const gl=renderer?.getContext();if(!this.inFlight||!gl||!this.ext)return;gl.endQuery(this.ext.TIME_ELAPSED_EXT);this.inFlight=false;},
  poll(){const gl=renderer?.getContext();if(!this.query||!this.ext||!gl)return this.lastNs; if(gl.getQueryParameter(this.query,gl.QUERY_RESULT_AVAILABLE)){if(!gl.getParameter(this.ext.GPU_DISJOINT_EXT))this.lastNs=gl.getQueryParameter(this.query,gl.QUERY_RESULT);gl.deleteQuery(this.query);this.query=null;}return this.lastNs;}
};
let chart3dInst = null, clock3D = null, fps3DCount = 0, lastFps3DT = performance.now();
let emgFrameT0 = performance.now();


let gHallMhd, gDiracSpinor, gVlasov2D2V, gHopfion3D;
let _newRegimePtsL, _newRegimePtsW, _newRegimePtsV, _newRegimePtsY;
const _newRegimeState = {
  l: { n: 900, gn: 12, pos: null, vel: null, mag: null, gVx: null, gVy: null, gVz: null, gBx: null, gBy: null, gBz: null, t: 0 },
  w: { n: 128, ampRe: null, ampIm: null, kRe: null, kIm: null, t: 0 },
  v: { nx: 64, nv: 64, f: null, fNext: null, fTmp: null, eField: null, phi: null, histT: [], histE: [], histS: [], t: 0 },
  y: { n: 18, spinX: null, spinY: null, spinZ: null, nX: null, nY: null, nZ: null, t: 0 }
};

