// === v3.7 THEME TOGGLE & 3D POST-PROCESSING CONTROLS ===
function apply3DThemeAndPostFX(){
  if(!inited3D || !renderer || !scene) return;
  const lt = isLightTheme();
  const bgHex = lt ? 0xf1f5f9 : 0x03060d;
  renderer.setClearColor(bgHex, 1);
  if(scene.fog) scene.fog.color.setHex(bgHex);
  if(window.starPoints3D) window.starPoints3D.visible = !lt;
  updatePostFX3D();
}

function updatePostFX3D(){
  const enabled = $("chkBloom3D") ? $("chkBloom3D").checked : true;
  const str = $("sBloomStr") ? Number($("sBloomStr").value) / 100 : 0.24;
  const rad = $("sBloomRad") ? Number($("sBloomRad").value) / 100 : 0.32;
  const thr = $("sBloomThr") ? Number($("sBloomThr").value) / 100 : 0.48;
  const exp = $("sToneExp") ? Number($("sToneExp").value) / 100 : 1.06;
  if($("vBloomStr")) $("vBloomStr").textContent = str.toFixed(2);
  if($("vBloomRad")) $("vBloomRad").textContent = rad.toFixed(2);
  if($("vBloomThr")) $("vBloomThr").textContent = thr.toFixed(2);
  if($("vToneExp")) $("vToneExp").textContent = exp.toFixed(2);
  if(window.bloomPass3D){
    window.bloomPass3D.enabled = enabled && !isLightTheme();
    window.bloomPass3D.strength = str;
    window.bloomPass3D.radius = rad;
    window.bloomPass3D.threshold = thr;
  }
  if(window.agxPass3D){
    window.agxPass3D.uniforms.uExposure.value = exp;
    window.agxPass3D.uniforms.uEnabled.value = ($("chkAgx3D")?.checked && !isLightTheme()) ? 1.0 : 0.0;
  }
  if(window.bhLensingPass3D){
    const active=phase3BHLensing && mode3D==="a" && !isLightTheme() && !!window.emgComposerHealthy;
    window.bhLensingPass3D.enabled=active;
    window.bhLensingPass3D.uniforms.uEnabled.value=active?1:0;
  }
  if(renderer){
    renderer.toneMappingExposure = exp;
  }
}
function updateAdvancedVolumeGraphics(){
  const on=$("chkStbn3D")?.checked !== false;
  if(fp3VolUniforms?.uUseStbn) fp3VolUniforms.uUseStbn.value=on && window.emgStbnTex ? 1.0 : 0.0;
  if(fp3VolUniforms?.uStbnTex) fp3VolUniforms.uStbnTex.value=window.emgStbnTex||null;
}


function resetPostFX3D(){
  if($("chkBloom3D")) $("chkBloom3D").checked = true;
  if($("sBloomStr")) $("sBloomStr").value = 24;
  if($("sBloomRad")) $("sBloomRad").value = 32;
  if($("sBloomThr")) $("sBloomThr").value = 48;
  if($("sToneExp")) $("sToneExp").value = 106;
  updatePostFX3D();
  toast("3D Post-FX reset to defaults");
}

function applyTheme(light){
  document.body.classList.toggle("light-theme", !!light);
  const btn = $("btnTheme");
  if(btn) btn.innerHTML = light ? "&#9790; Dark" : "&#9728; Light";
  try{ localStorage.setItem("emg_theme", light ? "light" : "dark"); }catch(_){}
  renderAll();
  if(activeView === "guide") drawGuideCanvas();
  apply3DThemeAndPostFX();
  if(activeView === "3d" && typeof refresh3DChart === "function") refresh3DChart();
}

function toggleTheme(){
  const next = !isLightTheme();
  applyTheme(next);
  toast(next ? "Light Paper theme enabled" : "Obsidian Dark theme enabled");
}

// Restore saved theme on load
(function(){
  try{
    if(localStorage.getItem("emg_theme") === "light") applyTheme(true);
  }catch(_){}
})();


