/* ---- Playback & Scrubber Controls ---- */
function syncPlaybackBounds(jumpToEnd=false){
  const lenB = DATA?.panel_b?.frames?.length || 1;
  const lenD = DATA?.panel_d?.frames?.length || 1;
  pbState.maxFrame = Math.max(0, Math.max(lenB, lenD) - 1);
  if(jumpToEnd || pbState.frame > pbState.maxFrame){
    pbState.frame = pbState.maxFrame;
  }
  const sl = $("frameScrubber");
  sl.max = pbState.maxFrame;
  sl.value = pbState.frame;
  $("frameReadout").textContent = `${pbState.frame + 1} / ${pbState.maxFrame + 1}`;
}

function startPlayback(){
  if(pbState.playing) return;
  pbState.playing = true;
  const btn = $("btnPlay");
  btn.textContent = "Pause";
  btn.classList.add("playing");
  pbState.timer = setInterval(() => {
    pbState.frame = (pbState.frame + 1) % (pbState.maxFrame + 1);
    syncPlaybackBounds(false);
    renderAll();
  }, 750);
}

function stopPlayback(){
  pbState.playing = false;
  const btn = $("btnPlay");
  btn.textContent = "Play";
  btn.classList.remove("playing");
  if(pbState.timer){ clearInterval(pbState.timer); pbState.timer = null; }
}

function stepPlayback(delta){
  stopPlayback();
  pbState.frame = Math.max(0, Math.min(pbState.maxFrame, pbState.frame + delta));
  syncPlaybackBounds(false);
  renderAll();
}

$("btnPlay").onclick = () => pbState.playing ? stopPlayback() : startPlayback();
$("btnStepPrev").onclick = () => stepPlayback(-1);
$("btnStepNext").onclick = () => stepPlayback(1);
$("frameScrubber").oninput = (e) => {
  stopPlayback();
  pbState.frame = parseInt(e.target.value, 10) || 0;
  syncPlaybackBounds(false);
  renderAll();
};

function openAuditModal(){
  $("auditModal").classList.add("open");
  if(lastAuditText) $("auditModalBody").textContent = lastAuditText;
}
function closeAuditModal(){ $("auditModal").classList.remove("open"); }

function showVisual(){
  $("tabViz").classList.add("on");
  $("tabLog").classList.remove("on");
  $("logView").classList.remove("open");
  $("stage").style.display="";
}
function showLog(){
  $("tabLog").classList.add("on");
  $("tabViz").classList.remove("on");
  $("stage").style.display="none";
  $("logView").classList.add("open");
  renderLogLedger();
}

$("tabViz").onclick = showVisual;
$("tabLog").onclick = showLog;
$("mobileHudBtn").onclick = () => $("hud").classList.toggle("open");

/* ---- Canvas Renderers with Hit-Testing State ---- */
function resizeCanvas(cv){
  const dpr=window.devicePixelRatio||1;
  const rect=cv.getBoundingClientRect();
  cv.width=Math.max(1,Math.floor(rect.width*dpr));
  cv.height=Math.max(1,Math.floor(rect.height*dpr));
  return cv.getContext("2d");
}
function isLightTheme(){ return document.body.classList.contains("light-theme"); }

function clear(ctx,w,h){
  if(isLightTheme()){
    ctx.fillStyle="#ffffff";
    ctx.fillRect(0,0,w,h);
    return;
  }
  const g=ctx.createRadialGradient(w*0.5,h*0.42,Math.min(w,h)*0.05,w*0.5,h*0.5,Math.max(w,h)*0.75);
  g.addColorStop(0,"#0a1324");
  g.addColorStop(1,"#03060c");
  ctx.fillStyle=g;
  ctx.fillRect(0,0,w,h);
}

function canvasFrame(ctx,w,h,title,subtitle){
  const d=window.devicePixelRatio||1, p=20*d;
  ctx.save();
  const lt = isLightTheme();
  ctx.strokeStyle = lt ? "rgba(15,23,42,.08)" : "rgba(148,184,240,.09)";
  ctx.lineWidth=1*d;
  ctx.setLineDash([2*d,4*d]);
  for(let i=1;i<5;i++){ const y=p+(h-2*p)*i/5; ctx.beginPath();ctx.moveTo(p,y);ctx.lineTo(w-p,y);ctx.stroke(); }
  for(let i=1;i<6;i++){ const x=p+(w-2*p)*i/6; ctx.beginPath();ctx.moveTo(x,p);ctx.lineTo(x,h-p);ctx.stroke(); }
  ctx.setLineDash([]);
  ctx.strokeStyle = lt ? "rgba(15,23,42,.18)" : "rgba(148,184,240,.16)";
  ctx.strokeRect(p,p,w-2*p,h-2*p);
  ctx.fillStyle = lt ? "#0f172a" : "rgba(226,232,240,.84)";
  ctx.font=`600 ${8*d}px 'JetBrains Mono',ui-monospace,monospace`;
  ctx.textAlign="left";
  ctx.fillText(title,p,13*d);
  if(subtitle){
    ctx.fillStyle = lt ? "#475569" : "rgba(148,163,184,.78)";
    ctx.font=`400 ${7.5*d}px 'JetBrains Mono',ui-monospace,monospace`;
    ctx.textAlign="right";
    ctx.fillText(subtitle,w-p,13*d);
  }
  ctx.restore();
  return p;
}

function drawPanelA(){
  if(!DATA.panel_a) return;
  const cv=$("cvA"),ctx=resizeCanvas(cv),w=cv.width,h=cv.height;clear(ctx,w,h);
  const A=DATA.panel_a,n=A.n_vertices,perm=A.fiedler_permutation||[],d=window.devicePixelRatio||1;
  const p=canvasFrame(ctx,w,h,"SPECTRAL GRAPH","Fiedler ordering");
  const R=Math.min(w,h)*.34,cy=h*.54,pos={};
  hitState.panelA = [];
  const deg = new Array(n).fill(0);
  for(const [u,v] of A.edges||[]){ if(u<n) deg[u]++; if(v<n) deg[v]++; }

  for(let rank=0;rank<n;rank++){
    const node=perm[rank]??rank;
    const x=p+(w-2*p)*(rank/Math.max(1,n-1));
    const y=cy+Math.sin(rank/(Math.max(1,n-1))*Math.PI*2)*R*.18;
    pos[node]=[x,y];
    hitState.panelA.push({node, rank, deg: deg[node]||0, x: x/d, y: y/d});
  }
  const rankOf = {}; perm.forEach((nd,rk)=>rankOf[nd]=rk);
  for(const [u,v] of A.edges||[]){
    if(!pos[u]||!pos[v])continue;
    const [x1,y1]=pos[u], [x2,y2]=pos[v];
    const span=Math.abs((rankOf[u]??0)-(rankOf[v]??0))/Math.max(1,n-1);
    const isAdj=(selectedHodgeVertex===u||selectedHodgeVertex===v);
    const mx=(x1+x2)*0.5, arcDir=((u+v)%2===0?-1:1);
    const my=(y1+y2)*0.5 + arcDir*Math.min(h*0.26, Math.abs(x2-x1)*0.28 + 10*d);
    ctx.lineWidth=(isAdj?2.0:(1.0+span*0.6))*d;
    ctx.strokeStyle=isAdj?"rgba(251,191,36,.78)":(span>0.35?"rgba(167,139,250,.28)":"rgba(56,189,248,.24)");
    ctx.beginPath();ctx.moveTo(x1,y1);ctx.quadraticCurveTo(mx,my,x2,y2);ctx.stroke();
  }
  perm.forEach((node,rank)=>{
    const [x,y]=pos[node],t=rank/Math.max(1,n-1);
    const isSel = selectedHodgeVertex === node;
    const rad = (isSel ? 9 : 5.5+2*(1-Math.abs(t-.5)*2))*d;
    const col = isSel ? "#fbbf24" : `rgb(${Math.round(56+140*t)},${Math.round(210-70*t)},248)`;
    ctx.save();
    ctx.shadowColor = col; ctx.shadowBlur = (isSel ? 16 : 8)*d;
    ctx.fillStyle = col;
    ctx.beginPath();ctx.arc(x,y,rad,0,Math.PI*2);ctx.fill();
    ctx.restore();
    if(isSel){
      ctx.strokeStyle="#fff"; ctx.lineWidth=1.8*d; ctx.beginPath(); ctx.arc(x,y,rad+2.5*d,0,Math.PI*2); ctx.stroke();
    }
    ctx.fillStyle=isSel?(isLightTheme()?"#b45309":"#fef08a"):(isLightTheme()?"#0f172a":"rgba(226,232,240,.85)");
    ctx.font=`600 ${7*d}px 'JetBrains Mono',ui-monospace,monospace`;
    ctx.fillText(String(node),x+6.5*d,y-5.5*d);
  });
  ctx.strokeStyle="rgba(56,189,248,.55)";ctx.beginPath();ctx.moveTo(p,h-p);ctx.lineTo(w-p,h-p);ctx.stroke();
  ctx.fillStyle="rgba(123,132,152,.85)";ctx.font=`${7*d}px ui-monospace,monospace`;ctx.fillText("spectral rank →",p,h-5*d);ctx.fillText(`edges ${A.edges?.length||0}`,w-p-65*d,h-5*d);
  $("statsA").innerHTML=`<div class="stat"><div class="k">λ₂ Fiedler</div><div class="v">${A.lambda_2_fiedler.toFixed(5)}</div></div><div class="stat"><div class="k">cutwidth</div><div class="v">${A.cutwidth_fiedler} (rand ${A.mean_random_cutwidth.toFixed(1)})</div></div>`;
}

function drawPanelB(){
  if(!DATA.panel_b?.frames?.length)return;
  const cv=$("cvB"),ctx=resizeCanvas(cv),w=cv.width,h=cv.height;clear(ctx,w,h);
  const d=window.devicePixelRatio||1,p=canvasFrame(ctx,w,h,"KKT FIELD & SHAPE PROXY","φ (cyan) · |φ - mean(φ)| (amber)");
  const frames=DATA.panel_b.frames;
  const idx = Math.min(pbState.frame, frames.length - 1);
  const fr=frames[idx], phi=fr.phi||[];
  const proxy=fr.shape_proxy || fr.residual_profile || [];
  let lo=Infinity,hi=-Infinity;frames.forEach(f=>(f.phi||[]).forEach(v=>{lo=Math.min(lo,v);hi=Math.max(hi,v)}));
  const range=Math.max(1e-12,hi-lo),ph=(w-2*p),pv=h-2*p-8*d;
  hitState.panelB = { p: p/d, ph: ph/d, pv: pv/d, lo, range, phi, proxy, N: fr.N };

  ctx.lineWidth=1*d;
  for(let j=0;j<=idx;j++){
    const f=frames[j],a=j===idx?0.95:(0.14+0.35*(j+1)/frames.length);
    ctx.strokeStyle=`rgba(45,212,191,${a})`;ctx.beginPath();
    (f.phi||[]).forEach((v,i)=>{const x=p+ph*i/Math.max(1,f.phi.length-1),y=p+pv*(1-(v-lo)/range);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});
    ctx.stroke();
  }
  if(baselineData && baselineData.panel_b && baselineData.panel_b.frames && baselineData.panel_b.frames.length){
    const bFr = baselineData.panel_b.frames[Math.min(pbState.frame, baselineData.panel_b.frames.length - 1)];
    if(bFr && bFr.phi && bFr.phi.length){
      ctx.save(); ctx.setLineDash([4*d, 4*d]); ctx.strokeStyle="rgba(244,63,94,0.75)"; ctx.lineWidth=1.6*d; ctx.beginPath();
      bFr.phi.forEach((v,i)=>{const x=p+ph*i/Math.max(1,bFr.phi.length-1),y=p+pv*(1-(v-lo)/range);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});
      ctx.stroke(); ctx.restore();
    }
  }
  if(phi.length>1){
    ctx.save();
    const areaG=ctx.createLinearGradient(0,p,0,p+pv);
    areaG.addColorStop(0,"rgba(56,189,248,0.28)");
    areaG.addColorStop(1,"rgba(56,189,248,0.01)");
    ctx.fillStyle=areaG;
    ctx.beginPath();
    phi.forEach((v,i)=>{const x=p+ph*i/(phi.length-1),y=p+pv*(1-(v-lo)/range);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});
    ctx.lineTo(p+ph,p+pv);ctx.lineTo(p,p+pv);ctx.closePath();ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.shadowColor="rgba(103,232,249,0.75)";ctx.shadowBlur=9*d;
  ctx.strokeStyle=isLightTheme()?"#0284c7":"#67e8f9";ctx.lineWidth=2.4*d;ctx.beginPath();
  phi.forEach((v,i)=>{const x=p+ph*i/Math.max(1,phi.length-1),y=p+pv*(1-(v-lo)/range);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});
  ctx.stroke();
  ctx.restore();
  if(proxy.length){
    const pMax=Math.max(1e-12,...proxy);
    ctx.strokeStyle="rgba(251,191,36,0.85)";ctx.lineWidth=1.5*d;ctx.beginPath();
    proxy.forEach((v,i)=>{const x=p+ph*i/Math.max(1,proxy.length-1),y=p+pv*(1-(v/pMax));i?ctx.lineTo(x,y):ctx.moveTo(x,y)});
    ctx.stroke();
  }
  ctx.fillStyle="#67e8f9";ctx.font=`${7*d}px ui-monospace,monospace`;ctx.fillText(`N=${fr.N} (frame ${idx+1}/${frames.length})`,p,h-5*d);ctx.fillText(`r₊=${(fr.r_plus||0).toFixed(3)}`,w-p-75*d,h-5*d);
  $("subB").textContent = `N=${fr.N} (${idx+1}/${frames.length})`;
    const tl = (DATA.panel_b.transfer_losses || []).find(t => t.source === "N_" + fr.N);
  const tlStr = tl ? (" · Δ_tr=" + tl.relative_loss.toExponential(1)) : "";
  $("statsB").innerHTML=`<div class="stat"><div class="k">N / iters${tl?" / loss":""}</div><div class="v">${fr.N} / ${fr.iters}${tlStr}</div></div><div class="stat"><div class="k">‖R‖∞</div><div class="v">${fr.res_EL_inf.toExponential(1)}</div></div>`;
}

function drawPanelC(){
  if(!DATA.panel_c)return;
  const C=DATA.panel_c,S=(C.bond_entropies||[]).map(v=>Math.max(0,v)),cv=$("cvC"),ctx=resizeCanvas(cv),w=cv.width,h=cv.height,d=window.devicePixelRatio||1;
  const isKin = Boolean(C.include_kinetic);
  const subtitle = isKin ? "with off-diagonal kinetic term" : "bond entropy = 0 · no kinetic term";
  const p=canvasFrame(ctx,w,h,isKin ? "QUANTUM CHAIN (WITH KINETIC)" : "CLASSICAL PRODUCTION CHAIN", subtitle);
  const maxS=Math.max(1e-9,...S),bw=(w-2*p)/Math.max(1,S.length);
  hitState.panelC = [];
  const barGrad=ctx.createLinearGradient(0,p,0,h-p);
  if(isKin){ barGrad.addColorStop(0,"rgba(167,139,250,.92)"); barGrad.addColorStop(1,"rgba(56,189,248,.22)"); }
  else { barGrad.addColorStop(0,"rgba(56,189,248,.85)"); barGrad.addColorStop(1,"rgba(45,212,191,.18)"); }
  S.forEach((v,i)=>{
    const bh=Math.max(2*d,(v/maxS)*(h-2*p)*.72);
    const bx=p+i*bw+bw*.18, by=h-p-bh, bwidth=bw*.64;
    ctx.fillStyle=barGrad;
    ctx.fillRect(bx,by,bwidth,bh);
    ctx.fillStyle=isKin?"#c4b5fd":"#7dd3fc";
    ctx.fillRect(bx,by,bwidth,2*d);
    hitState.panelC.push({ bond: i, entropy: v, x0: bx/d, x1: (bx+bwidth)/d });
  });
  ctx.strokeStyle="rgba(167,139,250,.85)";ctx.lineWidth=1.4*d;ctx.beginPath();S.forEach((v,i)=>{const x=p+i*bw+bw*.5,y=h-p-(v/maxS)*(h-2*p)*.72;i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.stroke();
  if(baselineData && baselineData.panel_c && baselineData.panel_c.bond_entropies && baselineData.panel_c.bond_entropies.length){
    const bS = baselineData.panel_c.bond_entropies.map(v=>Math.max(0,v));
    const bMax = Math.max(maxS, ...bS);
    const bBw = (w-2*p)/Math.max(1,bS.length);
    ctx.save(); ctx.setLineDash([4*d, 4*d]); ctx.strokeStyle="rgba(251,191,36,0.88)"; ctx.lineWidth=1.6*d; ctx.beginPath();
    bS.forEach((v,i)=>{const x=p+i*bBw+bBw*.5,y=h-p-(v/bMax)*(h-2*p)*.72;i?ctx.lineTo(x,y):ctx.moveTo(x,y)});
    ctx.stroke(); ctx.restore();
  }
  ctx.fillStyle="rgba(123,132,152,.85)";ctx.font=`${7*d}px ui-monospace,monospace`;ctx.fillText(`χ=${C.chi} · K=${C.K} · d=${C.d}`,p,h-5*d);ctx.fillText(isKin ? "ENTANGLED · KINETIC ON" : "CLASSICAL · PRODUCT STATE",w-p-135*d,h-5*d);
  $("subC").textContent = isKin ? "Panel C · kinetic ON" : "Panel C · classical";
  const maxBondS = S.length ? Math.max(...S) : 0;
  $("statsC").innerHTML=`<div class="stat"><div class="k">E (${C.sweeps} sw)</div><div class="v">${C.energy.toFixed(5)}</div></div><div class="stat"><div class="k">max bond S</div><div class="v">${maxBondS > 1e-12 ? maxBondS.toFixed(4) : "0 (product state)"}</div></div>`;
}

function drawPanelD(){
  if(!DATA.panel_d?.frames?.length)return;
  const cv=$("cvD"),ctx=resizeCanvas(cv),w=cv.width,h=cv.height,d=window.devicePixelRatio||1,p=canvasFrame(ctx,w,h,"SHEAF–PEPS SPECTRA","singular-value flow");
  const frames=DATA.panel_d.frames;
  const idx = Math.min(pbState.frame, frames.length - 1);
  const fr=frames[idx],spectra=fr.lambda_spectra||[];
  const cols=spectra.length||1,colW=(w-2*p)/cols;
  hitState.panelD = [];

  for(let fi=0;fi<=idx;fi++){
    const ff=frames[fi];
    const alpha=fi===idx?0.92:(0.12+0.32*(fi+1)/frames.length);
    (ff.lambda_spectra||[]).forEach((spec,ei)=>{
      const maxL=Math.max(1e-9,...spec);
      spec.forEach((v,j)=>{
        const bh=(v/maxL)*(h-2*p)*.72;
        const bx=p+ei*colW+j*(colW/spec.length);
        const by=h-p-bh;
        const bwBar=Math.max(1,(colW/spec.length)-1);
        const isEdgeSel = (fi===idx && selectedPepsEdge === ei);
        ctx.fillStyle = isEdgeSel ? `rgba(251,191,36,${0.65+.35*v/maxL})` : `rgba(74,222,128,${alpha*(.55+.45*v/maxL)})`;
        ctx.fillRect(bx,by,bwBar,bh);
        if(fi===idx){
          hitState.panelD.push({ edge: ei, schmidtIdx: j, val: v, x0: bx/d, x1: (bx+bwBar)/d });
        }
      });
    });
  }
  ctx.fillStyle="#86efac";ctx.font=`${7*d}px ui-monospace,monospace`;ctx.fillText(`step ${fr.step}/${frames.length} · ${spectra.length} cuts`,p,h-5*d);
  $("subD").textContent = `step ${fr.step}/${frames.length}`;
  $("statsD").innerHTML=`<div class="stat"><div class="k">step / χ</div><div class="v">${fr.step} / ${fr.chi}</div></div><div class="stat"><div class="k">S_cut</div><div class="v">${fr.cut_entropy.toFixed(3)}</div></div>`;
}

/* ---- Hover Telemetry Listeners ---- */
function showTip(ev, html){
  const tip = $("vizTooltip");
  tip.innerHTML = html;
  tip.style.display = "block";
  const x = Math.min(window.innerWidth - 260, ev.clientX + 14);
  const y = Math.min(window.innerHeight - 90, ev.clientY + 14);
  tip.style.left = Math.max(8, x) + "px";
  tip.style.top = Math.max(8, y) + "px";
}
function hideTip(){ $("vizTooltip").style.display = "none"; }

$("cvA").addEventListener("pointermove", ev => {
  const rect = ev.target.getBoundingClientRect();
  const mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
  let best = null, bestDist = 18;
  for(const item of hitState.panelA){
    const dist = Math.hypot(mx - item.x, my - item.y);
    if(dist < bestDist){ bestDist = dist; best = item; }
  }
  if(best){
    showTip(ev, `<div class="tt-hdr">Vertex #${best.node}</div>Spectral rank: <span class="tt-val">${best.rank}</span><br/>Degree: <span class="tt-val">${best.deg}</span>`);
  }else hideTip();
});
$("cvA").addEventListener("pointerleave", hideTip);

$("cvB").addEventListener("pointermove", ev => {
  const st = hitState.panelB;
  if(!st || !st.phi?.length) return;
  const rect = ev.target.getBoundingClientRect();
  const mx = ev.clientX - rect.left;
  const t = Math.max(0, Math.min(1, (mx - st.p) / Math.max(1, st.ph)));
  const i = Math.round(t * (st.phi.length - 1));
  const val = st.phi[i];
  const prx = st.proxy[i] ?? 0;
  showTip(ev, `<div class="tt-hdr">KKT Shell i=${i} / ${st.N}</div>r/r_max: <span class="tt-val">${(i/st.N).toFixed(3)}</span><br/>φ(r): <span class="tt-val">${val.toFixed(5)}</span><br/>Shape proxy: <span class="tt-val">${prx.toFixed(4)}</span>`);
});
$("cvB").addEventListener("pointerleave", hideTip);

$("cvC").addEventListener("pointermove", ev => {
  const rect = ev.target.getBoundingClientRect();
  const mx = ev.clientX - rect.left;
  const hit = hitState.panelC.find(b => mx >= b.x0 - 4 && mx <= b.x1 + 4);
  if(hit){
    showTip(ev, `<div class="tt-hdr">MPO Bond (${hit.bond}, ${hit.bond+1})</div>Von Neumann S: <span class="tt-val">${hit.entropy.toExponential(3)}</span>`);
  }else hideTip();
});
$("cvC").addEventListener("pointerleave", hideTip);

$("cvD").addEventListener("pointermove", ev => {
  const rect = ev.target.getBoundingClientRect();
  const mx = ev.clientX - rect.left;
  const hit = hitState.panelD.find(b => mx >= b.x0 - 1 && mx <= b.x1 + 1);
  if(hit){
    showTip(ev, `<div class="tt-hdr">Simplex Cut #${hit.edge} · λ_${hit.schmidtIdx}</div>Singular weight: <span class="tt-val">${hit.val.toFixed(5)}</span>`);
  }else hideTip();
});
$("cvD").addEventListener("pointerleave", hideTip);
$("cvA").addEventListener("click", ev => {
  const rect = ev.target.getBoundingClientRect();
  const mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
  let best = null, bestDist = 18;
  for(const item of hitState.panelA){
    const dist = Math.hypot(mx - item.x, my - item.y);
    if(dist < bestDist){ bestDist = dist; best = item; }
  }
  if(best){
    selectedHodgeVertex = (selectedHodgeVertex === best.node) ? null : best.node;
    updateSel3DBanner(); renderAll();
    if(selectedHodgeVertex !== null) toast("Selected Vertex #" + best.node + " (Synced to 3D Hodge)");
  }
});
$("cvD").addEventListener("click", ev => {
  const rect = ev.target.getBoundingClientRect();
  const mx = ev.clientX - rect.left;
  const hit = hitState.panelD.find(b => mx >= b.x0 - 1 && mx <= b.x1 + 1);
  if(hit){
    selectedPepsEdge = (selectedPepsEdge === hit.edge) ? null : hit.edge;
    updateSel3DBanner(); renderAll();
    if(selectedPepsEdge !== null) toast("Selected Simplex Cut #" + hit.edge + " (Synced to 3D PEPS)");
  }
});

function markRuntimeLoaded(panelsUpdated=true){
  runtimeLive = true;
  const banner = $("cachedBanner");
  if(panelsUpdated){
    document.body.classList.add("runtime-live");
    document.querySelectorAll(".panel-card").forEach(c => c.classList.add("live"));
  }else if(banner){
    banner.innerHTML = 'WORKER READY <span>· PRELOADED PANELS (CLICK VISUALIZE FOR LIVE)</span>';
  }
}

function classifyClaimStratum(id){
  const s = String(id || "");
  if(s.startsWith("MOD1.") || s === "MASTER.assert.02") return { cls: "strat-reg", tag: "REG" };
  if(s.startsWith("MOD3.") || s.startsWith("MOD6.") || s.startsWith("MOD9.") || s === "VIS.fiedler_cutwidth" || s === "MASTER.assert.06" || s === "MASTER.assert.16" || s === "MASTER.assert.17" || s === "MASTER.assert.18") return { cls: "strat-alg", tag: "ALG" };
  if(s.startsWith("MOD11.bochner") || s.startsWith("MOD11.spectral") || s.startsWith("MOD12.variance") || s.startsWith("MOD13.master_83") || s.startsWith("MOD14.hawking") || s.startsWith("MOD15.septic") || s.startsWith("MOD15.diophantine")) return { cls: "strat-alg", tag: "ALG" };
  if(s.startsWith("MOD5.") || s.startsWith("MOD7.") || s.startsWith("MOD15.mercury") || ["MASTER.assert.12","MASTER.assert.14","MASTER.assert.21","MASTER.assert.22","MASTER.assert.23"].includes(s)) return { cls: "strat-emp", tag: "EMP" };
  return { cls: "strat-num", tag: "NUM" };
}

function jumpToClaimTarget(claimId){
  const id = String(claimId || "");
  if(id.includes("fiedler") || id.startsWith("MOD6.") || id === "MASTER.assert.16"){
    if(activeView === "3d") set3DMode("h"); else switchTopTab("viz");
    toast("Focused Fiedler / Hodge Complex");
    return;
  }
  if(id.includes("kkt.N_")){
    const nVal = parseInt(id.split("kkt.N_")[1], 10);
    const frames = DATA?.panel_b?.frames || [];
    const fIdx = frames.findIndex(f => f.N === nVal);
    if(fIdx >= 0){
      stopPlayback();
      pbState.frame = fIdx;
      syncPlaybackBounds(false);
      renderAll();
      toast(`Jumped to KKT Frame N=${nVal}`);
    }
    return;
  }
  if(id.startsWith("MOD2.")){
    if(activeView === "3d") set3DMode("s"); else switchTopTab("viz");
    toast("Focused KKT Soliton Solver");
    return;
  }
  if(id.includes("dmrg") || id.startsWith("MASTER.assert.0")){
    switchTopTab("viz");
    toast("Focused DMRG Production Chain (Panel C)");
    return;
  }
  if(id.startsWith("MOD9.") || id === "MASTER.assert.25" || id === "MASTER.assert.26" || id === "MASTER.assert.28"){
    switchTopTab("3d"); set3DMode("g");
    toast("Focused 3D Sheaf-PEPS & MERA");
    return;
  }
  if(id.startsWith("MOD1.")){
    const sym = id.split("mass_regression.")[1];
    if(sym) stageParticle3D(sym);
  }
}

function renderClaimSummary(claims){
  const box=$("claimSummary"); if(!box) return;
  const rawList = Array.isArray(claims) ? claims : (Array.isArray(DATA?.claims) ? DATA.claims : []);
  const list = auditClaimFilter === "all" ? rawList : (auditClaimFilter === "passed" ? rawList.filter(c => c.status === "PASSED" || c.status === "PROVED") : rawList.filter(c => c.status !== "PASSED" && c.status !== "PROVED"));
  if(!list.length){ box.innerHTML='<div class="claim-total">No runtime claims loaded</div>'; return; }
  const counts={}; list.forEach(c=>counts[c.status]=(counts[c.status]||0)+1);
  const order=["FAILED","OUT_OF_TOLERANCE","INCONCLUSIVE","UNTESTED","PASSED","PROVED"];
  const total=list.length;
  const summary=order.filter(k=>counts[k]).map(k=>`${k}: ${counts[k]}`).join(" · ");
  box.innerHTML=`<div class="claim-total">${total} claims · ${summary}</div>`+list.map(c=>{
    const st = classifyClaimStratum(c.claim_id);
    return `<div class="claim-row" onclick="jumpToClaimTarget('${c.claim_id.replace(/'/g,"")}')" title="Click to inspect target · ${String(c.message||c.claim_id).replace(/"/g,'&quot;')}"><span class="claim-id"><span class="strat-pill ${st.cls}">${st.tag}</span>${c.claim_id}</span><span class="claim-status ${c.status}">${c.status}</span></div>`;
  }).join("");
}

function fmtDelta(curr, base, exp=false){
  if(base === undefined || base === null || !Number.isFinite(curr) || !Number.isFinite(base)) return "";
  const d = curr - base;
  if(Math.abs(d) < 1e-15) return '<span class="diff-tag">(Δ0)</span>';
  const s = exp ? d.toExponential(1) : d.toFixed(4);
  return `<span class="diff-tag">(Δ${d >= 0 ? "+" : ""}${s})</span>`;
}

function updateMetrics(){
  renderClaimSummary(DATA?.claims);
  if(DATA.panel_a){
    const bFied = baselineData?.panel_a?.lambda_2_fiedler;
    $("mFied").innerHTML = DATA.panel_a.lambda_2_fiedler.toFixed(4) + fmtDelta(DATA.panel_a.lambda_2_fiedler, bFied);
  }
  if(DATA.panel_b?.frames?.length){
    const idx = Math.min(pbState.frame, DATA.panel_b.frames.length - 1);
    const fr=DATA.panel_b.frames[idx];
    const bFr = baselineData?.panel_b?.frames?.[Math.min(pbState.frame, (baselineData?.panel_b?.frames?.length||1)-1)];
    $("mRes").innerHTML = fr.res_EL_inf.toExponential(2) + fmtDelta(fr.res_EL_inf, bFr?.res_EL_inf, true);
  }
  if(DATA.panel_c){
    const bE = baselineData?.panel_c?.energy;
    $("mE").innerHTML = DATA.panel_c.energy.toFixed(5) + fmtDelta(DATA.panel_c.energy, bE);
  }
  if(DATA.panel_d?.frames?.length){
    const idx = Math.min(pbState.frame, DATA.panel_d.frames.length - 1);
    const frD = DATA.panel_d.frames[idx];
    const bFrD = baselineData?.panel_d?.frames?.[Math.min(pbState.frame, (baselineData?.panel_d?.frames?.length||1)-1)];
    $("mScut").innerHTML = frD.cut_entropy.toFixed(3) + fmtDelta(frD.cut_entropy, bFrD?.cut_entropy);
  }
  if(DATA.meta?.claims_summary){
    const s=DATA.meta.claims_summary;
    const passed = (s.PASSED||0) + (s.PROVED||0);
    const total = Object.values(s).reduce((a,b)=>a+b,0);
    $("mClaims").textContent = passed + " / " + total;
  }else if(Array.isArray(DATA?.claims)){
    const passed = DATA.claims.filter(c=>c.status==="PASSED"||c.status==="PROVED").length;
    $("mClaims").textContent = passed + " / " + DATA.claims.length;
  }
}

function renderAll(){ drawPanelA(); drawPanelB(); drawPanelC(); drawPanelD(); updateMetrics(); }
window.addEventListener("resize", renderAll);

// Keyboard shortcuts
window.addEventListener("keydown", e=>{
  if(e.target.tagName==="INPUT"||e.target.tagName==="SELECT") return;
  if(e.key==="a"||e.key==="A") openAuditModal();
  if(e.key==="Escape") closeAuditModal();
  if(e.key==="v"||e.key==="V") $("btnViz").click();
  if(e.code==="Space"){ e.preventDefault(); pbState.playing ? stopPlayback() : startPlayback(); }
  if(e.code==="ArrowLeft") stepPlayback(-1);
  if(e.code==="ArrowRight") stepPlayback(1);
  if(activeView==="3d" && mode3D==="f"){
    if(e.key==="p"||e.key==="P") toggleFp3Pause();
    if(e.key==="f"||e.key==="F") toggleFp3Follow();
    if(e.key==="m"||e.key==="M") toggleFp3Slice();
    if(e.key==="h"||e.key==="H") toggleFp3Hodge();
    if(e.key==="c"||e.key==="C") toggleFp3Conserve();
    if(e.key==="b"||e.key==="B"){
      const sel = $("sFp3Matter");
      if(sel){ sel.selectedIndex = (sel.selectedIndex + 1) % sel.options.length; resetFieldParticle3D(); toast("Ensemble: " + sel.options[sel.selectedIndex].text); }
    }
  }
});


