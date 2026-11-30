// --- Navigation command palette (Ctrl/Cmd+K) ---
(function initEMGCommandPalette(){
  const modes=[
    ["f","Field ↔ Particle"],["d","Charged Soliton"],["c","Neutral Soliton"],["b","Massless Photon"],
    ["a","Hayward Regular BH"],["s","KKT Funnel"],["h","Hodge Complex"],["k","Kontrabarie Cavity"],
    ["m","BEC / GPE Halo"],["g","Sheaf-PEPS / MERA"],["l","Hall-MHD Turbulence"],
    ["w","Dirac / Klein Tunnelling"],["v","Vlasov–Poisson"],["y","Magnetic Hopfion"]
  ];
  const overlay=document.createElement("div");
  overlay.id="emgCommandPalette";
  overlay.innerHTML='<div class="emg-cp-panel" role="dialog" aria-modal="true" aria-label="EMG command palette"><div class="emg-cp-head"><input id="emgCpSearch" type="search" autocomplete="off" placeholder="Jump to regime, view, or lab…"><span class="emg-cp-hint">ESC close</span></div><div class="emg-cp-list" id="emgCpList"></div></div>';
  document.body.appendChild(overlay);
  const input=overlay.querySelector("#emgCpSearch"), list=overlay.querySelector("#emgCpList");
  const entries=[
    ["2D Panels",()=>switchTopTab("viz")],["3D Laboratory",()=>switchTopTab("3d")],
    ["Math Guide",()=>switchTopTab("guide")],["Sim Labs",()=>switchTopTab("labs")],["Log",()=>switchTopTab("log")],
    ...modes.map(([key,name])=>[`${name} [${key}]`,()=>{switchTopTab("3d");set3DMode(key);}])
  ];
  function render(q=""){
    list.innerHTML="";
    entries.filter(([name])=>name.toLowerCase().includes(q.toLowerCase())).forEach(([name,fn])=>{
      const b=document.createElement("button"); b.type="button"; b.className="emg-cp-item"; b.textContent=name;
      b.onclick=()=>{fn();overlay.classList.remove("show");input.value="";};
      list.appendChild(b);
    });
    list.querySelector("button")?.focus();
  }
  function close(){overlay.classList.remove("show");input.value="";}
  function open(){overlay.classList.add("show");render();setTimeout(()=>input.focus(),0);}
  input.addEventListener("input",()=>render(input.value));
  overlay.addEventListener("click",e=>{if(e.target===overlay)close();});
  document.addEventListener("keydown",e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();open();}
    else if(e.key==="Escape"&&overlay.classList.contains("show")){e.preventDefault();close();}
  });
  window.emgOpenCommandPalette=open;
})();

// Keep the telemetry chart responsive when the HUD/viewport changes size.
(function initEMGDockObserver(){
  const dock=document.getElementById("dock3dWrap");
  if(!dock || typeof ResizeObserver==="undefined") return;
  const ro=new ResizeObserver(()=>{
    if(window.chart3dInst && typeof window.chart3dInst.resize==="function") window.chart3dInst.resize();
  });
  ro.observe(dock);
})();

// --- P3 r128 static-scene optimization ---
window.emgAdvancedGraphicsStatus=function(){
  return {
    renderer:"WebGL2 / Three.js r128",
    proceduralPBR:typeof THREE!="undefined" && typeof THREE.MeshPhysicalMaterial==="function",
    studioIBL:!!scene?.environment,
    planarReflection:!!window.bhReflectionTarget,
    preIntegratedVolume:!!window.fp3PreintTex,
    tricubicAtlasSampling:true,
    temporalBlueNoise:!!window.emgStbnTex,
    agxLikePass:!!window.agxPass3D,
    phase1ParticleTrails:!!fp3TrailLines,
    phase1Streamlines:!!fp3StreamlineLines,
    phase1ContactShadows:!!fp3ContactShadows,
    phase2IsoSurface:!!fp3IsoMesh,
    phase2IsoVisible:!!fp3IsoVisible,
    phase2TemporalSamples:fp3TemporalSamples,
    phase2VolumetricResearch:true,
    enhancedPBR:true,
    liveWebGPUPresentation:false
  };
};

window.optimizeStaticLabR128=function(){
  if(!scene||!renderer)return null;
  let frozen=0;
  scene.traverse(o=>{if(o.isMesh&&o.userData?.staticLabFixture){o.updateMatrix();o.matrixAutoUpdate=false;frozen++}});
  return {frozenStaticMeshes:frozen,drawCalls:renderer.info.render.calls,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures};
};

// --- Priority P2 runtime controls ---
window.fp3RelativisticMode=false;
function toggleFp3Relativistic(){
  const next=!window.fp3RelativisticMode;
  for(const p of (window.fp3Particles||[])){const v=Math.hypot(p.vx,p.vy,p.vz),c=4.5,g=Math.sqrt(1+v*v/(c*c));if(next){p.vx*=g;p.vy*=g;p.vz*=g}else{p.vx/=Math.max(1,g);p.vy/=Math.max(1,g);p.vz/=Math.max(1,g)}}
  window.fp3RelativisticMode=next; const b=$("btnFp3RelMode"); if(b)b.textContent=next?"Integrator: Relativistic (HC)":"Integrator: Classical (Boris)"; toast(next?"Relativistic Higuera-Cary: u-space":"Classical Boris: v-space");
}
function cycleFp3VolShading(){if(!fp3VolUniforms?.uVolShadingMode)return;const n=(fp3VolUniforms.uVolShadingMode.value+1)%3;fp3VolUniforms.uVolShadingMode.value=n;const b=$("btnFp3VolShade");if(b)b.textContent="Vol Shade: "+["PreInt","Gradient","3D LIC"][n]}
window.createHalfResVolumeTarget=function(){if(!renderer)return null;const w=Math.max(64,Math.floor(renderer.domElement.width*.5)),h=Math.max(64,Math.floor(renderer.domElement.height*.5));return window.fp3HalfResVol=new THREE.WebGLRenderTarget(w,h,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,depthBuffer:false,stencilBuffer:false,generateMipmaps:false})};

// === NEXT-GEN RESEARCH RUNTIME ===
window.fp3TfCurve=new Float32Array(256); window.fp3TfMode="plasma";
function rebuildTransferFunctionLut(){const d=window.fp3TfData,c=window.fp3TfCurve;if(!d)return;for(let i=0;i<256;i++){const t=i/255;let r,g,b;if(window.fp3TfMode==="diverging"){r=t<.5?.12+1.4*t:.98;g=t<.5?.68+.5*t:1.17-.8*t;b=t<.5?.98:1.2-.6*t}else if(window.fp3TfMode==="isoshell"){const z=Math.exp(-(((t-.25)/.06)**2))+Math.exp(-(((t-.75)/.06)**2));r=.2+.8*t;g=.2+.75*z;b=.98-.5*t}else if(window.fp3TfMode==="xray"){r=g=b=.15+.85*t}else{r=Math.min(1,.12+1.35*t);g=Math.min(1,.18+.85*Math.sin(Math.PI*t));b=Math.max(0,.95-.72*t)}d[i*4]=Math.round(Math.max(0,Math.min(1,r))*255);d[i*4+1]=Math.round(Math.max(0,Math.min(1,g))*255);d[i*4+2]=Math.round(Math.max(0,Math.min(1,b))*255);d[i*4+3]=Math.round(Math.max(0,Math.min(1,c[i]))*255)}window.fp3TfTex.needsUpdate=true;drawTransferFunctionCanvas();if(window.fp3PreintData){const P=window.fp3PreintData;const cr=new Float32Array(257),cg=new Float32Array(257),cb=new Float32Array(257),ca=new Float32Array(257);for(let i=0;i<256;i++){const a=d[i*4+3]/255*.38;cr[i+1]=cr[i]+d[i*4]/255*a;cg[i+1]=cg[i]+d[i*4+1]/255*a;cb[i+1]=cb[i]+d[i*4+2]/255*a;ca[i+1]=ca[i]+a}for(let y=0;y<256;y++)for(let x=0;x<256;x++){const lo=Math.min(x,y),hi=Math.max(x,y),span=Math.max(1,hi-lo),tau=(ca[hi+1]-ca[lo])/span,alpha=1-Math.exp(-tau*2.2),inv=tau>1e-6?1/(tau*span):0,o=(y*256+x)*4;P[o]=Math.round(Math.min(1,(cr[hi+1]-cr[lo])*inv)*255);P[o+1]=Math.round(Math.min(1,(cg[hi+1]-cg[lo])*inv)*255);P[o+2]=Math.round(Math.min(1,(cb[hi+1]-cb[lo])*inv)*255);P[o+3]=Math.round(Math.min(1,alpha)*255)}window.fp3PreintTex.needsUpdate=true}drawTransferFunctionCanvas()}
function setTransferPreset(name){window.fp3TfMode=name;const l=$("tfPresetLabel");if(l)l.textContent=name[0].toUpperCase()+name.slice(1);for(let i=0;i<256;i++){const t=i/255;window.fp3TfCurve[i]=name==="isoshell"?Math.min(1,.1+.9*(Math.exp(-(((t-.25)/.07)**2))+Math.exp(-(((t-.75)/.07)**2)))):name==="xray"?.15+.75*Math.abs(t-.5)*2:name==="diverging"?Math.abs(t-.5)*2:.08+.92*Math.abs(t-.5)**1.15}rebuildTransferFunctionLut()}
function drawTransferFunctionCanvas(){const c=$("tfEditorCanvas");if(!c||!window.fp3TfData)return;const x=c.getContext("2d"),W=c.width,H=c.height;x.clearRect(0,0,W,H);for(let i=0;i<W;i++){const j=Math.min(255,Math.floor(i/W*256)),a=window.fp3TfCurve[j];x.fillStyle=`rgba(${window.fp3TfData[j*4]},${window.fp3TfData[j*4+1]},${window.fp3TfData[j*4+2]},${.18+.65*a})`;x.fillRect(i,H*(1-a),1,H*a)}x.strokeStyle="#f8fafc";x.beginPath();for(let i=0;i<W;i++){const j=Math.min(255,Math.floor(i/W*256)),y=H*(1-window.fp3TfCurve[j]);i?x.lineTo(i,y):x.moveTo(i,y)}x.stroke()}
(()=>{const c=$("tfEditorCanvas");if(!c)return;let down=false;const paint=e=>{const r=c.getBoundingClientRect(),u=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),v=Math.max(.02,Math.min(1,1-(e.clientY-r.top)/r.height)),m=Math.round(255*u);for(let d=-10;d<=10;d++){const i=m+d;if(i>=0&&i<256){const w=Math.exp(-d*d/28);window.fp3TfCurve[i]=window.fp3TfCurve[i]*(1-w)+v*w}}rebuildTransferFunctionLut()};c.addEventListener("pointerdown",e=>{down=true;c.setPointerCapture(e.pointerId);paint(e)});c.addEventListener("pointermove",e=>{if(down)paint(e)});c.addEventListener("pointerup",()=>down=false);setTransferPreset("plasma")})();
setTimeout(()=>{try{if(window.emgQualityTier==="low"&&$("sFp3Temporal"))$("sFp3Temporal").value="1";updateFp3Phase2Graphics();updateFp3Phase3Graphics()}catch(e){}},120);
async function copyCompressedStateUrl(){try{const st={m:mode3D,p:fp3Preset,tf:window.fp3TfMode,cnt:+($("sFp3Count")?.value||72),fld:+($("sFp3Field")?.value||1),cpl:+($("sFp3Couple")?.value||.65),lc:parseFloat($("paramLCore")?.value||".24"),iso:fp3IsoLevel,ts:fp3TemporalSamples,p3r:phase3EnergyRibbons?1:0,p3l:phase3BHLensing?1:0,cam:camera?[camera.position.x,camera.position.y,camera.position.z].map(v=>+v.toFixed(2)):null};const raw=new TextEncoder().encode(JSON.stringify(st));let out=raw;if(typeof CompressionStream!=="undefined"){const cs=new CompressionStream("deflate-raw"),w=cs.writable.getWriter();await w.write(raw);await w.close();out=new Uint8Array(await new Response(cs.readable).arrayBuffer())}const b64=btoa(String.fromCharCode(...out)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,'');history.replaceState(null,"","#s="+b64);await navigator.clipboard?.writeText(location.href);toast("Compressed experiment link copied (#s=...)")}catch(e){if(typeof copyShareUrl==="function")copyShareUrl()}}
(async()=>{if(!location.hash.startsWith("#s="))return;try{const raw=location.hash.slice(3).replace(/-/g,"+").replace(/_/g,"/");const bin=atob(raw),bytes=Uint8Array.from(bin,c=>c.charCodeAt(0));let txt;if(typeof DecompressionStream!=="undefined"){const ds=new DecompressionStream("deflate-raw"),w=ds.writable.getWriter();await w.write(bytes);await w.close();txt=await new Response(ds.readable).text()}else txt=new TextDecoder().decode(bytes);const st=JSON.parse(txt);setTimeout(()=>{if(st.m){switchTopTab("3d");set3DMode(st.m)}if(st.tf)setTransferPreset(st.tf);if(st.iso!==undefined&&$("sFp3Iso"))$("sFp3Iso").value=String(st.iso);if(st.ts!==undefined&&$("sFp3Temporal"))$("sFp3Temporal").value=String(st.ts);if(st.p3r!==undefined)phase3EnergyRibbons=!!st.p3r;if(st.p3l!==undefined)phase3BHLensing=!!st.p3l;updateFp3Phase2Graphics();updateFp3Phase3Graphics();if(st.cam&&camera)camera.position.set(...st.cam)},350)}catch(e){}})();
// Add research-grade GPU staging/timestamp resources to the existing WebGPU engine without replacing the stable WebGL2 renderer.
window.emgWebGPUResearch=async function(){const g=window.emgWebGPU;if(!g?.ready)return false;try{const d=g.device;g.ringBuffers=g.ringBuffers||[];for(let i=0;i<3;i++)g.ringBuffers[i]||(g.ringBuffers[i]=d.createBuffer({size:32,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ}));if(!g.jAtomic)g.jAtomic=d.createBuffer({size:64*64*64*16,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST});if(!g.buffers.lbmA)g.buffers.lbmA=d.createBuffer({size:32*32*32*19*4,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST});if(g.hasTimestamp===undefined)g.hasTimestamp=!!d.features?.has?.("timestamp-query");return true}catch(e){return false}};

// Default landing view: the 3D field ↔ particle simulation is the main visual.
requestAnimationFrame(() => { switchTopTab("3d"); set3DMode("f"); });

