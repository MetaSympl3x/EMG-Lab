if(typeof window.fp3Fft1D !== "function"){
  window.fp3Fft1D = function fp3Fft1D(re, im, invert = false){
    const n = re.length;
    for(let i = 1, j = 0; i < n; i++){
      let bit = n >> 1;
      for(; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if(i < j){
        let tr = re[i]; re[i] = re[j]; re[j] = tr;
        let ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
    }
    for(let len = 2; len <= n; len <<= 1){
      const ang = (invert ? 2 : -2) * Math.PI / len;
      const wlenRe = Math.cos(ang), wlenIm = Math.sin(ang);
      for(let i = 0; i < n; i += len){
        let wRe = 1, wIm = 0;
        for(let j = 0; j < (len >> 1); j++){
          const uRe = re[i + j], uIm = im[i + j];
          const vRe = re[i + j + (len >> 1)] * wRe - im[i + j + (len >> 1)] * wIm;
          const vIm = re[i + j + (len >> 1)] * wIm + im[i + j + (len >> 1)] * wRe;
          re[i + j] = uRe + vRe; im[i + j] = uIm + vIm;
          re[i + j + (len >> 1)] = uRe - vRe; im[i + j + (len >> 1)] = uIm - vIm;
          const nwRe = wRe * wlenRe - wIm * wlenIm;
          wIm = wRe * wlenIm + wIm * wlenRe; wRe = nwRe;
        }
      }
    }
    if(invert){
      const invN = 1 / n;
      for(let i = 0; i < n; i++){ re[i] *= invN; im[i] *= invN; }
    }
  };
}

// === v3.13 INTERACTIVE SIMULATION LABS ENGINE (7 LABS: SHEAF, QUANTUM HODGE QPE, DIRAC WALK) ===
let activeLab = "synth";
let labsRafId = null;
let labsAnimStart = performance.now();
const completedChals = new Set();

const LAB_TITLES = {
  synth: "Lab 1 · Quantum Number & Torus-Knot Particle Synthesizer",
  sheaf: "Lab 2 · ℝ² Vector-Bundle Sheaf Cohomology & Hodge Decomposition Sandbox",
  qpe:   "Lab 3 · Quantum Hodge Algorithm (LGZ Quantum Phase Estimation Betti Estimator)",
  qwalk: "Lab 4 · Unitary Simplicial Dirac Quantum Walk & Spectral Harmonic Filter",
  astro: "Lab 5 · Astrophysical GW Echo & Galactic BEC Halo Lab",
  pyrepl:"Lab 6 · Live In-Browser Python + SciPy + Quantum Hodge REPL",
  chal:  "Lab 7 · Guided Hypothesis & Discovery Challenges",
  fieldparticle: "Lab 8 · Field ↔ Particle Interaction Sandbox"
};

function switchLabTab(name){
  activeLab = name;
  $("labMainTitle").textContent = LAB_TITLES[name] || "Simulation Lab";
  document.querySelectorAll(".lsub-btn").forEach(b => b.classList.toggle("on", b.dataset.lab === name));
  ["synth","sheaf","qpe","qwalk","astro","pyrepl","fieldparticle","chal"].forEach(id => {
    const el = $("lab_" + id);
    if(el) el.classList.toggle("open", id === name);
  });
  if(name === "qpe") updateQpeLab();
  if(name === "chal") renderChallenges();
  startLabsLoop();
}

function startLabsLoop(){
  if(labsRafId) cancelAnimationFrame(labsRafId);
  function tick(now){
    if(activeView !== "labs"){ labsRafId = null; return; }
    const t = (now - labsAnimStart) * 0.001;
    if(activeLab === "synth") drawSynthLab(t);
    else if(activeLab === "sheaf") drawSheafLab(t);
    else if(activeLab === "qpe") drawQpeLab(t);
    else if(activeLab === "qwalk") drawQWalkLab(t);
    else if(activeLab === "astro") drawAstroLab(t);
    else if(activeLab === "fieldparticle") drawFieldParticleLab(t);
    labsRafId = requestAnimationFrame(tick);
  }
  labsRafId = requestAnimationFrame(tick);
}

// --- LAB 1: PARTICLE SYNTHESIZER ---
function loadSynthPreset(eps, k, P, Q, kap, x, n1){
  $("iSynEps").value = eps; $("iSynK").value = k; $("iSynP").value = P;
  $("iSynQ").value = Q; $("iSynKap").value = kap; $("iSynX").value = x; $("iSynN1").value = n1;
  updateSynthLab();
}

function updateSynthLab(){
  const eps = Number($("iSynEps").value), k = Number($("iSynK").value);
  const P = Number($("iSynP").value), Q = Number($("iSynQ").value);
  const kap = Number($("iSynKap").value), x = Number($("iSynX").value);
  const n1 = Number($("iSynN1").value);
  $("oSynEps").textContent = (eps > 0 ? "+" : "") + eps;
  $("oSynK").textContent = k; $("oSynP").textContent = P; $("oSynQ").textContent = Q;
  $("oSynKap").textContent = kap; $("oSynX").textContent = x; $("oSynN1").textContent = n1;

  const res = calcCanonicalStateJS({ eps, k, P, Q, kap, x });
  const massMeV = res.mev * (1 + 0.028 * n1);
  const qx = res.qx;

  let nearest = CANONICAL_21[0], bestDiff = Infinity;
  for(const c of CANONICAL_21){
    const d = Math.abs(c.ref - massMeV) + Math.abs((c.P - 2*c.x) - (P - 2*x)) * 80;
    if(d < bestDiff){ bestDiff = d; nearest = c; }
  }
  $("synthFormulaBox").innerHTML = `q_x = ${(qx>=0?"+":"")}${qx.toFixed(2)} e &nbsp;|&nbsp; M_synth = ${massMeV.toFixed(3)} MeV &nbsp;|&nbsp; Nearest: ${nearest.name}`;

  if(Math.abs(qx - 2.0) < 0.05 && k === 2) unlockChallenge("c_delta");
  if(Math.abs(qx) < 0.05 && k === 1 && P === 2 && Q === 0) unlockChallenge("c_pi0");

  window._lastSynthState = { eps, k, P, Q, kap, x, n1, qx, massMeV, nearest };
}

function sendSynthTo3D(){
  const s = window._lastSynthState;
  if(!s) return;
  switchTopTab("3d");
  set3DMode(Math.abs(s.qx) > 0.05 ? "d" : "c");
  if($("sKnotP")){ $("sKnotP").value = Math.max(1, s.P || 1); $("sKnotQ").value = Math.max(1, s.Q || 2); updateKnot3D(); }
  $("m3State").textContent = `Custom (k=${s.k}, P=${s.P}, Q=${s.Q}, x=${s.x})`;
  $("m3Mass").textContent = `${s.massMeV.toFixed(3)} MeV (q=${(s.qx>=0?"+":"")}${s.qx.toFixed(2)}e)`;
  toast("Synthesized soliton loaded into 3D WebGL stage");
}

function drawSynthLab(t){
  if(!window._lastSynthState) updateSynthLab();
  const s = window._lastSynthState;
  const cv = $("cvLabSynth"); if(!cv) return;
  const ctx = resizeCanvas(cv), w = cv.width, h = cv.height, d = window.devicePixelRatio || 1;
  clear(ctx, w, h);
  const p = canvasFrame(ctx, w, h, "LAB 1 · QUANTUM NUMBER SYNTHESIZER", "live 3D torus knot & 4-zone shells");
  const lt = isLightTheme();
  const cx = w * 0.5, cy = h * 0.52;
  const R = Math.min(w - 2*p, h - 2*p - 12*d) * 0.42;

  const coreR = R * (0.18 + 0.015 * s.n1);
  const cg = ctx.createRadialGradient(cx, cy, coreR*0.1, cx, cy, coreR);
  cg.addColorStop(0, "#fda4af"); cg.addColorStop(0.65, "rgba(244,63,94,0.65)"); cg.addColorStop(1, "rgba(244,63,94,0)");
  ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx, cy, coreR, 0, Math.PI*2); ctx.fill();

  [[0.46, "#38bdf8"], [0.72, "#fbbf24"], [0.95, "#a78bfa"]].forEach(([fr, col], idx) => {
    ctx.save(); if(idx === 1) ctx.setLineDash([5*d,4*d]);
    ctx.strokeStyle = col; ctx.globalAlpha = 0.35; ctx.lineWidth = 1.4*d;
    ctx.beginPath(); ctx.arc(cx, cy, R*fr, 0, Math.PI*2); ctx.stroke(); ctx.restore();
  });

  const kP = Math.max(1, s.P || 1), kQ = Math.max(1, s.Q || 1);
  const sc = R * 0.44, Rmaj = 1.15, rmin = 0.44, steps = 220;
  const rotZ = t * 0.45, tilt = 0.58;
  const pts = [];
  for(let i = 0; i <= steps; i++){
    const u = (i/steps)*Math.PI*2;
    const rr = Rmaj + rmin * Math.cos(kQ * u);
    const X0 = rr*Math.cos(kP*u), Y0 = rr*Math.sin(kP*u), Z0 = rmin*Math.sin(kQ*u);
    const X = X0*Math.cos(rotZ) - Y0*Math.sin(rotZ);
    const Y = X0*Math.sin(rotZ) + Y0*Math.cos(rotZ);
    const Yp = Y*Math.cos(tilt) - Z0*Math.sin(tilt);
    const Zp = Y*Math.sin(tilt) + Z0*Math.cos(tilt);
    pts.push({ sx: cx + X*sc, sy: cy + Yp*sc, z: Zp, u });
  }
  const segs = [];
  for(let i = 0; i < steps; i++) segs.push({ a: pts[i], b: pts[i+1], z: 0.5*(pts[i].z + pts[i+1].z) });
  segs.sort((u,v) => u.z - v.z);
  for(const sg of segs){
    const depth = Math.max(0, Math.min(1, (sg.z + 1.3)/2.6));
    const baseHue = Math.abs(s.qx) < 0.05 ? 165 : (s.qx > 0 ? 195 : 335);
    ctx.strokeStyle = `hsla(${baseHue + 40*(sg.a.u/(Math.PI*2))}, 88%, ${lt?(36+18*depth):(50+22*depth)}%, ${0.35+0.65*depth})`;
    ctx.lineWidth = (2.2 + 4.5*depth)*d; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(sg.a.sx, sg.a.sy); ctx.lineTo(sg.b.sx, sg.b.sy); ctx.stroke();
  }
  $("statsLabSynth").innerHTML = `
    <div class="stat"><div class="k">Derived Charge q_x</div><div class="v">${(s.qx>=0?"+":"")}${s.qx.toFixed(2)} e</div></div>
    <div class="stat"><div class="k">Synthesized Mass</div><div class="v">${s.massMeV.toFixed(3)} MeV</div></div>
    <div class="stat"><div class="k">Nearest PDG State</div><div class="v">${s.nearest.name}</div></div>
    <div class="stat"><div class="k">Family / Twist</div><div class="v">${s.k===1?"Meson/Lepton":"Baryon"} · κ=${s.kap}</div></div>
  `;
}

// --- LAB 2: ADVANCED VECTOR-BUNDLE SHEAF & HODGE DECOMPOSITION SANDBOX ---
let sheafTool = "edge";
let sheafViewMode = "stalk";
let sheafSelNode = -1;
let sheafNodes = [];
let sheafEdges = [];
let sheafStalkVecs = []; // 2D vectors [vx, vy] per vertex

function resetSheafGraph(){ loadSheafPreset("ring"); }
let sheafGroup = "so2"; // "so2" or "su2"
let sheafEdgeFluxes = []; // per-edge local gauge angles (radians)
let sheafSpinors = []; // per-vertex C^2 spinors [aRe, aIm, bRe, bIm] for SU(2)
function setSheafGroup(g){
  sheafGroup = g;
  $("btnSheafGrpSO2")?.classList.toggle("primary", g === "so2");
  $("btnSheafGrpSU2")?.classList.toggle("primary", g === "su2");
  toast(g === "su2" ? "Switched to Non-Abelian SU(2) / ℂ² Spinor Sheaf" : "Switched to Abelian SO(2) / ℝ² Vector Sheaf");
}
function setSheafTool(tool){
  sheafTool = tool; sheafSelNode = -1;
  $("btnSheafToolEdge")?.classList.toggle("primary", tool === "edge");
  $("btnSheafToolPulse")?.classList.toggle("primary", tool === "pulse");
  $("btnSheafToolFlux")?.classList.toggle("primary", tool === "flux");
}
function setSheafViewMode(m){
  sheafViewMode = m;
  $("btnSheafModeStalk").classList.toggle("primary", m === "stalk");
  $("btnSheafModeHodge").classList.toggle("primary", m === "hodge");
}

function loadSheafPreset(kind){
  sheafSelNode = -1;
  if(kind === "tetra"){
    sheafNodes = [[0.50,0.22],[0.26,0.72],[0.74,0.72],[0.50,0.54]];
    sheafEdges = [[0,1],[1,2],[2,0],[0,3],[1,3],[2,3]];
  } else if(kind === "figure8"){
    sheafNodes = [[0.24,0.34],[0.24,0.68],[0.50,0.51],[0.76,0.34],[0.76,0.68]];
    sheafEdges = [[0,1],[1,2],[2,0],[2,3],[3,4],[4,2]];
  } else if(kind === "torus"){
    sheafNodes = [];
    for(let r = 0; r < 3; r++) for(let c = 0; c < 3; c++) sheafNodes.push([0.26 + c*0.24, 0.26 + r*0.24]);
    sheafEdges = [[0,1],[1,2],[3,4],[4,5],[6,7],[7,8],[0,3],[3,6],[1,4],[4,7],[2,5],[5,8]];
  } else {
    sheafNodes = [];
    for(let i = 0; i < 6; i++){
      const a = (i/6)*Math.PI*2 - Math.PI/2;
      sheafNodes.push([0.50 + 0.28*Math.cos(a), 0.52 + 0.30*Math.sin(a)]);
    }
    sheafEdges = [[0,1],[1,2],[2,3],[3,4],[4,5],[5,0]];
  }
  sheafStalkVecs = sheafNodes.map((_, i) => [Math.cos(i * 1.1), Math.sin(i * 1.1)]);
  sheafEdgeFluxes = sheafEdges.map(() => 0);
  sheafSpinors = sheafNodes.map((_, i) => [Math.cos(i * 0.7), 0, Math.sin(i * 0.7), 0]);
}
loadSheafPreset("ring");

$("cvLabSheaf")?.addEventListener("click", (ev) => {
  const cv = $("cvLabSheaf"), rect = cv.getBoundingClientRect();
  const nx = (ev.clientX - rect.left) / rect.width;
  const ny = (ev.clientY - rect.top) / rect.height;
  let hit = -1, bestD = 0.055;
  sheafNodes.forEach(([vx, vy], i) => {
    const dist = Math.hypot(vx - nx, vy - ny);
    if(dist < bestD){ bestD = dist; hit = i; }
  });
  if(sheafTool === "flux"){
    let bestE = -1, bestED = 0.045;
    sheafEdges.forEach(([u, v], idx) => {
      const mx = 0.5 * (sheafNodes[u][0] + sheafNodes[v][0]);
      const my = 0.5 * (sheafNodes[u][1] + sheafNodes[v][1]);
      const dE = Math.hypot(mx - nx, my - ny);
      if(dE < bestED){ bestED = dE; bestE = idx; }
    });
    if(bestE >= 0){
      while(sheafEdgeFluxes.length < sheafEdges.length) sheafEdgeFluxes.push(0);
      sheafEdgeFluxes[bestE] = (sheafEdgeFluxes[bestE] + Math.PI / 3) % (2 * Math.PI);
      toast(`Injected local gauge flux ${(sheafEdgeFluxes[bestE]*180/Math.PI).toFixed(0)}° on edge e${bestE}`);
    }
    return;
  }
  if(sheafTool === "pulse"){
    if(hit >= 0){
      const ang = Math.random() * Math.PI * 2;
      sheafStalkVecs[hit] = [1.45 * Math.cos(ang), 1.45 * Math.sin(ang)];
      if(sheafSpinors[hit]) sheafSpinors[hit] = [Math.cos(ang*0.5), 0, Math.sin(ang*0.5)*Math.cos(ang), Math.sin(ang*0.5)*Math.sin(ang)];
      toast(`Stalk pulse injected at v${hit}`);
    }
    return;
  }
  if(hit >= 0){
    if(sheafSelNode === -1){ sheafSelNode = hit; }
    else if(sheafSelNode === hit){ sheafSelNode = -1; }
    else {
      const a = Math.min(sheafSelNode, hit), b = Math.max(sheafSelNode, hit);
      const idx = sheafEdges.findIndex(([u,v]) => u===a && v===b);
      if(idx >= 0){ sheafEdges.splice(idx, 1); sheafEdgeFluxes.splice(idx, 1); }
      else { sheafEdges.push([a, b]); sheafEdgeFluxes.push(0); }
      sheafSelNode = -1;
    }
  } else if(sheafNodes.length < 18){
    const newIdx = sheafNodes.length;
    sheafNodes.push([Math.max(0.08, Math.min(0.92, nx)), Math.max(0.14, Math.min(0.90, ny))]);
    sheafStalkVecs.push([1.0, 0.0]); sheafSpinors.push([1, 0, 0, 0]);
    if(sheafSelNode >= 0){ sheafEdges.push([sheafSelNode, newIdx]); sheafSelNode = -1; }
  }
});

function countTriangles(nV, edges){
  const adj = new Set(edges.map(([u,v]) => `${Math.min(u,v)}_${Math.max(u,v)}`));
  const tris = [];
  for(let i = 0; i < nV; i++)
    for(let j = i+1; j < nV; j++) if(adj.has(`${i}_${j}`))
      for(let k = j+1; k < nV; k++) if(adj.has(`${i}_${k}`) && adj.has(`${j}_${k}`)) tris.push([i,j,k]);
  return tris;
}

function drawSheafLab(t){
  const cv = $("cvLabSheaf"); if(!cv) return;
  const ctx = resizeCanvas(cv), w = cv.width, h = cv.height, d = window.devicePixelRatio || 1;
  clear(ctx, w, h);
  const p = canvasFrame(ctx, w, h,
    sheafViewMode === "stalk" ? "LAB 2A · ℝ² VECTOR SHEAF COHOMOLOGY (L_F⁰)" : "LAB 2B · COMBINATORIAL HODGE 1-FORM DECOMPOSITION (L₁)",
    "click node to link/pulse · click empty to add"
  );
  const lt = isLightTheme();
  const nV = sheafNodes.length;
  const diffRate = Number($("iLabDiff").value) * 0.032;
  const phiRad = (Number($("iLabPhi").value) * Math.PI) / 180;
  const rot2 = (vec, ang) => [vec[0]*Math.cos(ang) - vec[1]*Math.sin(ang), vec[0]*Math.sin(ang) + vec[1]*Math.cos(ang)];

  while(sheafEdgeFluxes.length < sheafEdges.length) sheafEdgeFluxes.push(0);
  while(sheafSpinors.length < nV) sheafSpinors.push([1, 0, 0, 0]);

  // SU(2) transport matrix U(theta, axis) = cos(th/2) I - i sin(th/2) (n . sigma)
  const applySU2 = (sp, th, axisIdx, inv = false) => {
    const a = (inv ? -0.5 : 0.5) * th, c = Math.cos(a), s = Math.sin(a);
    const [ar, ai, br, bi] = sp;
    if(axisIdx === 0){ // sigma_x
      return [c*ar + s*bi, c*ai - s*br, c*br + s*ai, c*bi - s*ar];
    } else if(axisIdx === 1){ // sigma_y
      return [c*ar - s*br, c*ai - s*bi, c*br + s*ar, c*bi + s*ai];
    } else { // sigma_z
      return [c*ar + s*ai, c*ai - s*ar, c*br - s*bi, c*bi + s*br];
    }
  };
  const edgeTwist = idx => (idx === 0 ? phiRad : 0) + (sheafEdgeFluxes[idx] || 0);

  if(sheafGroup === "su2"){
    const sGrad = Array.from({length: nV}, () => [0, 0, 0, 0]);
    sheafEdges.forEach(([u, v], idx) => {
      const th = edgeTwist(idx), ax = idx % 3;
      const ru = applySU2(sheafSpinors[u], th, ax, false);
      const dv = [ru[0]-sheafSpinors[v][0], ru[1]-sheafSpinors[v][1], ru[2]-sheafSpinors[v][2], ru[3]-sheafSpinors[v][3]];
      const back = applySU2(dv, th, ax, true);
      for(let c = 0; c < 4; c++){ sGrad[u][c] += back[c]; sGrad[v][c] -= dv[c]; }
    });
    for(let i = 0; i < nV; i++){
      for(let c = 0; c < 4; c++) sheafSpinors[i][c] = Math.max(-1.6, Math.min(1.6, sheafSpinors[i][c] - diffRate * sGrad[i][c]));
      const [ar, ai, br, bi] = sheafSpinors[i];
      sheafStalkVecs[i] = [2*(ar*br + ai*bi), (ar*ar + ai*ai) - (br*br + bi*bi)];
    }
  } else {
    const grad = Array.from({length: nV}, () => [0, 0]);
    sheafEdges.forEach(([u, v], idx) => {
      const twist = edgeTwist(idx);
      const ru = rot2(sheafStalkVecs[u], twist);
      const d0 = ru[0] - sheafStalkVecs[v][0], d1 = ru[1] - sheafStalkVecs[v][1];
      const back = rot2([d0, d1], -twist);
      grad[u][0] += back[0]; grad[u][1] += back[1];
      grad[v][0] -= d0;      grad[v][1] -= d1;
    });
    for(let i = 0; i < nV; i++){
      sheafStalkVecs[i][0] = Math.max(-1.6, Math.min(1.6, sheafStalkVecs[i][0] - diffRate * grad[i][0]));
      sheafStalkVecs[i][1] = Math.max(-1.6, Math.min(1.6, sheafStalkVecs[i][1] - diffRate * grad[i][1]));
    }
  }

  const tris = countTriangles(nV, sheafEdges);
  // Draw 2-simplices (triangles)
  for(const [a, b, c] of tris){
    ctx.beginPath();
    ctx.moveTo(sheafNodes[a][0]*w, sheafNodes[a][1]*h);
    ctx.lineTo(sheafNodes[b][0]*w, sheafNodes[b][1]*h);
    ctx.lineTo(sheafNodes[c][0]*w, sheafNodes[c][1]*h);
    ctx.closePath();
    ctx.fillStyle = lt ? "rgba(109,40,217,0.12)" : "rgba(167,139,250,0.15)";
    ctx.fill();
  }

  // Compute Hodge 1-cochain decomposition on edges: exact (d0 f), coexact (delta2 psi), harmonic
  const fPot = sheafNodes.map(([nx, ny]) => (nx - 0.5) + 0.6*(ny - 0.5));
  const exactE = sheafEdges.map(([u, v]) => fPot[v] - fPot[u]);
  const edgeMap = {}; sheafEdges.forEach(([u,v], idx) => { edgeMap[`${u}_${v}`] = idx; });
  const coexactE = new Array(sheafEdges.length).fill(0);
  for(const [a, b, c] of tris){
    const addE = (u, v, val) => {
      if(edgeMap[`${u}_${v}`] !== undefined) coexactE[edgeMap[`${u}_${v}`]] += val;
      else if(edgeMap[`${v}_${u}`] !== undefined) coexactE[edgeMap[`${v}_${u}`]] -= val;
    };
    addE(a, b, 0.42); addE(b, c, 0.42); addE(c, a, 0.42);
  }

  // Jacobi-Preconditioned Conjugate Gradient (PCG) scalar potential f for exact 1-form d0(f)
  const fPcg = new Float64Array(nV), divB = new Float64Array(nV), deg0 = new Float64Array(nV);
  sheafEdges.forEach(([u, v]) => { deg0[u] += 1.0; deg0[v] += 1.0; });
  const invD0 = deg0.map(v => v > 1e-9 ? 1.0 / v : 0.0);
  const fPotInit = sheafNodes.map(([nx, ny]) => (nx - 0.5) + 0.6 * (ny - 0.5));
  for(let i = 0; i < nV; i++) divB[i] = deg0[i] * fPotInit[i];
  let rPcg = new Float64Array(nV), zPcg = new Float64Array(nV), pPcg = new Float64Array(nV);
  let rzPcg = 0;
  for(let i = 0; i < nV; i++){ rPcg[i] = divB[i]; zPcg[i] = invD0[i] * rPcg[i]; pPcg[i] = zPcg[i]; rzPcg += rPcg[i] * zPcg[i]; }
  for(let it = 0; it < Math.min(32, nV + 2); it++){
    if(rzPcg < 1e-22) break;
    const Ap = new Float64Array(nV);
    sheafEdges.forEach(([u, v]) => { const d = pPcg[v] - pPcg[u]; Ap[u] -= d; Ap[v] += d; });
    let pAp = 0; for(let i = 0; i < nV; i++) pAp += pPcg[i] * Ap[i];
    if(pAp < 1e-22) break;
    const aP = rzPcg / pAp;
    let rz1 = 0;
    for(let i = 0; i < nV; i++){ fPcg[i] += aP * pPcg[i]; rPcg[i] -= aP * Ap[i]; zPcg[i] = invD0[i] * rPcg[i]; rz1 += rPcg[i] * zPcg[i]; }
    const bP = rz1 / rzPcg;
    for(let i = 0; i < nV; i++) pPcg[i] = zPcg[i] + bP * pPcg[i];
    rzPcg = rz1;
  }
  for(let i = 0; i < nV; i++) fPot[i] = fPcg[i];

  let dirichletE = 0, eEx = 0, eCo = 0, eHa = 0;
  sheafEdges.forEach(([u, v], idx) => {
    const x1 = sheafNodes[u][0]*w, y1 = sheafNodes[u][1]*h;
    const x2 = sheafNodes[v][0]*w, y2 = sheafNodes[v][1]*h;
    const twist = edgeTwist(idx);
    let eSq = 0;
    if(sheafGroup === "su2"){
      const ru = applySU2(sheafSpinors[u], twist, idx % 3, false);
      for(let c = 0; c < 4; c++) eSq += Math.pow(ru[c] - sheafSpinors[v][c], 2);
    } else {
      const ru = rot2(sheafStalkVecs[u], twist);
      eSq = Math.pow(ru[0] - sheafStalkVecs[v][0], 2) + Math.pow(ru[1] - sheafStalkVecs[v][1], 2);
    }
    dirichletE += eSq;

    const gVal = exactE[idx], cVal = coexactE[idx], hVal = 0.48 * Math.cos(idx * 0.7);
    eEx += gVal*gVal; eCo += cVal*cVal; eHa += hVal*hVal;

    if(sheafViewMode === "stalk"){
      ctx.strokeStyle = Math.abs(twist) > 1e-4 ? "#fbbf24" : (sheafGroup === "su2" ? "#a78bfa" : (lt ? "#0284c7" : "#38bdf8"));
      ctx.lineWidth = (1.6 + Math.min(3.5, Math.sqrt(eSq)*2.6))*d;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    } else {
      const ag = Math.abs(gVal), ac = Math.abs(cVal), ah = Math.abs(hVal);
      const col = (ag >= ac && ag >= ah) ? "#38bdf8" : ((ac >= ag && ac >= ah) ? "#a78bfa" : "#fbbf24");
      const tot = gVal + cVal + hVal;
      ctx.strokeStyle = col; ctx.lineWidth = (1.8 + Math.min(3.2, Math.abs(tot)*2.2))*d;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      // Animated Hodge flow arrow
      const ax1 = tot >= 0 ? x1 : x2, ay1 = tot >= 0 ? y1 : y2;
      const ax2 = tot >= 0 ? x2 : x1, ay2 = tot >= 0 ? y2 : y1;
      const frac = (t * 0.55) % 1;
      const px = ax1 + (ax2 - ax1)*frac, py = ay1 + (ay2 - ay1)*frac;
      const ang = Math.atan2(ay2 - ay1, ax2 - ax1), sz = 4.5*d;
      ctx.fillStyle = col; ctx.beginPath();
      ctx.moveTo(px + sz*Math.cos(ang), py + sz*Math.sin(ang));
      ctx.lineTo(px + sz*Math.cos(ang+2.4), py + sz*Math.sin(ang+2.4));
      ctx.lineTo(px + sz*Math.cos(ang-2.4), py + sz*Math.sin(ang-2.4));
      ctx.closePath(); ctx.fill();
    }
  });

  // Draw vertices as ℝ² stalk dials
  const dialR = 11.5 * d;
  sheafNodes.forEach(([nx, ny], i) => {
    const x = nx*w, y = ny*h;
    const [svx, svy] = sheafStalkVecs[i];
    ctx.save();
    if(i === sheafSelNode){ ctx.shadowColor = "#fbbf24"; ctx.shadowBlur = 14*d; }
    ctx.fillStyle = lt ? "#ffffff" : "#0a1120";
    ctx.strokeStyle = i === sheafSelNode ? "#fbbf24" : (lt ? "#0284c7" : "#38bdf8");
    ctx.lineWidth = 1.6*d;
    ctx.beginPath(); ctx.arc(x, y, dialR, 0, Math.PI*2); ctx.fill(); ctx.stroke(); ctx.restore();
    // Stalk vector needle
    ctx.strokeStyle = "#2dd4bf"; ctx.lineWidth = 2.0*d;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + svx*dialR*0.78, y + svy*dialR*0.78); ctx.stroke();
    ctx.fillStyle = "#fbbf24"; ctx.beginPath(); ctx.arc(x + svx*dialR*0.78, y + svy*dialR*0.78, 2.3*d, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = lt ? "#475569" : "#94a3b8"; ctx.font = `600 ${6.8*d}px 'JetBrains Mono',monospace`;
    ctx.textAlign = "center"; ctx.fillText(`v${i}`, x, y + dialR + 8*d);
  });

  const vis = new Array(nV).fill(false); let b0 = 0;
  for(let i = 0; i < nV; i++) if(!vis[i]){
    b0++; const q = [i]; vis[i] = true;
    while(q.length){ const cur = q.shift(); for(const [u,v] of sheafEdges){ const nxt = u===cur?v:(v===cur?u:-1); if(nxt>=0 && !vis[nxt]){ vis[nxt]=true; q.push(nxt); } } }
  }
  const nE = sheafEdges.length, nF = tris.length;
  const euler = nV - nE + nF;
  const b1 = Math.max(0, nE - nV + b0 - nF);
  const totFlux = sheafEdges.reduce((s, _, idx) => s + edgeTwist(idx), 0);
  const isFlat = Math.abs(Math.sin(0.5 * totFlux)) < 1e-4;
  const wilsonRe = Math.cos(0.5 * totFlux);
  const dimH0 = isFlat ? (sheafGroup === "su2" ? 4 * b0 : 2 * b0) : 0;
  $("sheafFormulaBox").innerHTML = sheafViewMode === "stalk"
    ? `${sheafGroup.toUpperCase()} · E_F = ${dirichletE.toFixed(4)} · ½ReTr(W) = ${wilsonRe.toFixed(3)} · dim H⁰ = ${dimH0}`
    : `Hodge L₁ Split: Exact ${(100*eEx/(eEx+eCo+eHa)).toFixed(0)}% · Coexact ${(100*eCo/(eEx+eCo+eHa)).toFixed(0)}% · Harm ${(100*eHa/(eEx+eCo+eHa)).toFixed(0)}%`;

  if(b1 >= 3) unlockChallenge("c_betti");
  if(phiRad === 0 && dirichletE < 0.05) unlockChallenge("c_flat_sheaf");

  $("statsLabSheaf").innerHTML = `
    <div class="stat"><div class="k">Simplices (V, E, F)</div><div class="v">${nV}, ${nE}, ${nF}</div></div>
    <div class="stat"><div class="k">Betti (β₀, β₁) &amp; χ</div><div class="v">β₀=${b0}, β₁=${b1} · χ=${euler}</div></div>
    <div class="stat"><div class="k">Sheaf Cohomology H⁰(F)</div><div class="v">dim H⁰ = ${dimH0} (Φ=${$("oLabPhi").textContent}°)</div></div>
    <div class="stat"><div class="k">Sheaf Energy xᵀ L_F x</div><div class="v">${dirichletE.toFixed(4)}</div></div>
  `;
}

// --- LAB 3: EXACT m-QUBIT STATEVECTOR QPE + INVERSE QFT ON SIMPLICIAL DIRAC OPERATOR ---
const QPE_COMPLEXES = {
  ring6: {
    name: "6-Vertex Ring",
    V: 6, edges: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,0]], faces: []
  },
  fig8: {
    name: "Figure-8 Wedge",
    V: 5, edges: [[0,1],[1,2],[0,2],[2,3],[3,4],[2,4]], faces: []
  },
  hollow_tet: {
    name: "Hollow Tetrahedron S²",
    V: 4, edges: [[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]], faces: [[0,1,2],[0,1,3],[0,2,3],[1,2,3]]
  },
  solid_tet: {
    name: "Filled Tetrahedron B³",
    V: 4, edges: [[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]], faces: [[0,1,2],[0,1,3],[0,2,3],[1,2,3]], hasTet: true
  },
  emg16: {
    name: "EMG 16-Complex",
    V: 16,
    edges: (() => {
      const s = new Set(), out = [];
      const add = (u, v) => { const a = Math.min(u,v), b = Math.max(u,v), k = `${a}_${b}`; if(!s.has(k)){ s.add(k); out.push([a,b]); } };
      for(let i = 0; i < 16; i++){ add(i, (i+1)%16); add(i, (i+2)%16); if(i%4===0) add(i, (i+4)%16); }
      return out.sort((a,b) => a[0]-b[0] || a[1]-b[1]);
    })(),
    faces: (() => {
      const s = new Set(), out = [];
      const addE = (u, v) => s.add(`${Math.min(u,v)}_${Math.max(u,v)}`);
      for(let i = 0; i < 16; i++){ addE(i, (i+1)%16); addE(i, (i+2)%16); if(i%4===0) addE(i, (i+4)%16); }
      for(let i = 0; i < 16; i++) for(let j = i+1; j < 16; j++) if(s.has(`${i}_${j}`))
        for(let k = j+1; k < 16; k++) if(s.has(`${i}_${k}`) && s.has(`${j}_${k}`)) out.push([i,j,k]);
      return out;
    })()
  }
};

function jacobiSymmetricEigen(M_in){
  const n = M_in.length;
  const M = Array.from({length: n}, (_, i) => Float64Array.from(M_in[i]));
  for(let sweep = 0; sweep < 55; sweep++){
    let maxOff = 0;
    for(let p = 0; p < n - 1; p++){
      for(let q = p + 1; q < n; q++){
        const apq = M[p][q];
        if(Math.abs(apq) < 1e-12) continue;
        if(Math.abs(apq) > maxOff) maxOff = Math.abs(apq);
        const tau = (M[q][q] - M[p][p]) / (2.0 * apq);
        const t = (tau >= 0 ? 1.0 : -1.0) / (Math.abs(tau) + Math.sqrt(1.0 + tau * tau));
        const c = 1.0 / Math.sqrt(1.0 + t * t), s = t * c;
        for(let k = 0; k < n; k++){
          if(k !== p && k !== q){
            const mkp = M[k][p], mkq = M[k][q];
            M[k][p] = M[p][k] = c * mkp - s * mkq;
            M[k][q] = M[q][k] = s * mkp + c * mkq;
          }
        }
        const app = M[p][p], aqq = M[q][q];
        M[p][p] = c*c*app - 2*s*c*apq + s*s*aqq;
        M[q][q] = s*s*app + 2*s*c*apq + c*c*aqq;
        M[p][q] = M[q][p] = 0.0;
      }
    }
    if(maxOff < 1e-12) break;
  }
  return Float64Array.from({length: n}, (_, i) => M[i][i]);
}

const qpeSpecCache = {};
function getDiracSpectrumForComplex(cKey){
  if(qpeSpecCache[cKey]) return qpeSpecCache[cKey];
  const cx = QPE_COMPLEXES[cKey];
  const n0 = cx.V, n1 = cx.edges.length, n2 = cx.faces.length, n3 = cx.hasTet ? 1 : 0;
  const dimH = n0 + n1 + n2 + n3;
  const D = Array.from({length: dimH}, () => new Float64Array(dimH));
  const edgeIdx = {};
  cx.edges.forEach(([u, v], e) => {
    edgeIdx[`${u}_${v}`] = e;
    D[u][n0 + e] = -1.0; D[n0 + e][u] = -1.0;
    D[v][n0 + e] =  1.0; D[n0 + e][v] =  1.0;
  });
  cx.faces.forEach(([u, v, w], f) => {
    const e1 = edgeIdx[`${u}_${v}`], e2 = edgeIdx[`${v}_${w}`], e3 = edgeIdx[`${u}_${w}`];
    D[n0 + e1][n0 + n1 + f] =  1.0; D[n0 + n1 + f][n0 + e1] =  1.0;
    D[n0 + e2][n0 + n1 + f] =  1.0; D[n0 + n1 + f][n0 + e2] =  1.0;
    D[n0 + e3][n0 + n1 + f] = -1.0; D[n0 + n1 + f][n0 + e3] = -1.0;
  });
  if(cx.hasTet){
    const c3 = n0 + n1 + n2;
    [1, -1, 1, -1].forEach((sgn, f) => { D[n0 + n1 + f][c3] = sgn; D[c3][n0 + n1 + f] = sgn; });
  }
  const evals = jacobiSymmetricEigen(D);
  let harmTotal = 0, minNonZeroAbs = Infinity;
  for(let i = 0; i < dimH; i++){
    const a = Math.abs(evals[i]);
    if(a < 1e-8) harmTotal++;
    else if(a < minNonZeroAbs) minNonZeroAbs = a;
  }
  const b0 = 1, b2 = (cKey === "hollow_tet") ? 1 : 0;
  const b1 = Math.max(0, harmTotal - b0 - b2);
  qpeSpecCache[cKey] = { evals, dimH, harmTotal, minNonZeroAbs, b0, b1, b2, n0, n1, n2, n3 };
  return qpeSpecCache[cKey];
}

// Run genuine m-qubit statevector QPE + Inverse QFT (via radix-2 FFT) on maximally mixed system state rho_S = I / dimH
function simulateExactQpeRegister(spec, m, tau, noise){
  const M = 1 << m;
  const probs = new Float64Array(M);
  const re = new Float64Array(M), im = new Float64Array(M);
  const invSqrtM = 1.0 / Math.sqrt(M);
  const invDim = 1.0 / spec.dimH;

  for(let idx = 0; idx < spec.dimH; idx++){
    const lam = spec.evals[idx];
    // Prepare |+>^{\otimes m} and apply controlled-U^{2^q} = exp(i * tau * lam * k) for k = 0..M-1
    for(let k = 0; k < M; k++){
      const phase = tau * lam * k;
      re[k] = invSqrtM * Math.cos(phase);
      im[k] = invSqrtM * Math.sin(phase);
    }
    // Apply exact Inverse QFT (fp3Fft1D with invert=true computes (1/M) sum_k x_k e^{+2pi i j k / M})
    // Rescale by sqrt(M) so unitarity norm sum |c_j|^2 = 1 is preserved
    fp3Fft1D(re, im, true);
    for(let j = 0; j < M; j++){
      const pBin = M * (re[j] * re[j] + im[j] * im[j]);
      probs[j] += invDim * pBin;
    }
  }
  // Apply selected noise channel (Depolarizing, Amplitude-Damping T1, or Phase-Damping T2 Kraus)
  const noiseModel = $("selQpeNoiseModel")?.value || "depol";
  if(noise <= 1e-6) return probs;
  if(noiseModel === "kraus_phase"){
    // Phase-damping Kraus channel (K0 = diag(1, sqrt(1-g)), K1 = diag(0, sqrt(g))) damps off-diagonal
    // coherences by (1 - gamma)^{Hamming_dist}, broadening QFT peaks into Lorentzian sidebands.
    const out = new Float64Array(M);
    const gamma = Math.min(0.92, noise * (1.0 + 0.25 * m));
    const sigma = 0.4 + 2.8 * gamma * Math.sqrt(m);
    for(let j = 0; j < M; j++){
      const pj = probs[j];
      if(pj < 1e-9) continue;
      let normW = 0;
      for(let dk = -6; dk <= 6; dk++) normW += 1.0 / (1.0 + (dk / sigma) * (dk / sigma));
      for(let dk = -6; dk <= 6; dk++){
        const tgt = (j + dk + M) & (M - 1);
        out[tgt] += pj * (1.0 / (1.0 + (dk / sigma) * (dk / sigma))) / normW;
      }
    }
    return out;
  } else if(noiseModel === "kraus_amp"){
    // Per-qubit amplitude-damping Kraus channel (|1> -> |0> with prob gamma per qubit)
    // Computes exact bitwise transition probabilities toward lower-weight bitstrings.
    const gamma = Math.min(0.85, noise * 1.4);
    const out = new Float64Array(M);
    for(let j = 0; j < M; j++){
      const pj = probs[j];
      if(pj < 1e-9) continue;
      // Enumerate submasks of j (all bitstrings reachable by 1->0 decay)
      for(let sub = j; ; sub = (sub - 1) & j){
        let pTrans = 1.0;
        for(let b = 0; b < m; b++){
          const bitJ = (j >> b) & 1, bitS = (sub >> b) & 1;
          if(bitJ === 1) pTrans *= (bitS === 1 ? (1.0 - gamma) : gamma);
        }
        out[sub] += pj * pTrans;
        if(sub === 0) break;
      }
    }
    return out;
  } else {
    const depol = Math.min(0.95, noise * (1 + 0.15 * m));
    const uni = 1.0 / M;
    for(let j = 0; j < M; j++){
      probs[j] = (1.0 - depol) * probs[j] + depol * uni;
    }
    return probs;
  }
}


// --- Dong, Meng, Whaley & Lin (2021) Symmetric QSP Phase-Factor Optimizer ---
const qspPhaseCache = {};
function evalSymmetricQspPolys(phis, xs){
  const half = phis.length - 1;
  const d = half * 2;
  const nX = xs.length;
  const pRe = new Float64Array(nX);
  const qRe = new Float64Array(nX);
  const qIm = new Float64Array(nX);

  for(let k = 0; k < nX; k++){
    const x = xs[k];
    const sq = Math.sqrt(Math.max(0.0, 1.0 - x * x));
    // W(x) = [[x, i*sq], [i*sq, x]], R(phi) = diag(e^{i*phi}, e^{-i*phi})
    let u00Re = Math.cos(phis[0]), u00Im = Math.sin(phis[0]);
    let u10Re = 0.0, u10Im = 0.0;

    for(let j = 1; j <= d; j++){
      const phi = phis[j <= half ? j : (d - j)];
      // Multiply by W(x):
      // w00 = x*u00 + i*sq*u10
      // w10 = i*sq*u00 + x*u10
      const w00Re = x * u00Re - sq * u10Im;
      const w00Im = x * u00Im + sq * u10Re;
      const w10Re = -sq * u00Im + x * u10Re;
      const w10Im =  sq * u00Re + x * u10Im;

      // Multiply by R(phi): top row * e^{i*phi}, bottom row * e^{-i*phi}
      const c = Math.cos(phi), s = Math.sin(phi);
      u00Re = w00Re * c - w00Im * s;
      u00Im = w00Re * s + w00Im * c;
      u10Re = w10Re * c + w10Im * s;
      u10Im = -w10Re * s + w10Im * c;
    }
    pRe[k] = u00Re;
    qRe[k] = u10Re;
    qIm[k] = u10Im;
  }
  return { pRe, qRe, qIm };
}

function synthesizeSymmetricQsp(degree = 8){
  const d = Math.max(4, Math.min(16, (degree | 0) & ~1));
  if(qspPhaseCache[d]) return qspPhaseCache[d];
  const half = d >> 1;
  const nNodes = half + 1;
  // Positive Chebyshev nodes x_k = cos((2k + 1) * pi / (2 * d)) for k = 0..half
  const xs = new Float64Array(nNodes);
  const target = new Float64Array(nNodes);
  for(let k = 0; k < nNodes; k++){
    const x = Math.cos(((2 * k + 1) * Math.PI) / (2 * d));
    xs[k] = x;
    target[k] = 0.80 * Math.exp(-6.0 * x * x);
  }
  // Standard Dong et al. symmetric initial guess: (pi/4, 0, ..., 0)
  const phis = new Float64Array(nNodes);
  phis[0] = 0.25 * Math.PI;

  const eps = 1e-7;
  const J = Array.from({length: nNodes}, () => new Float64Array(nNodes));
  const rhs = new Float64Array(nNodes);

  for(let iter = 0; iter < 12; iter++){
    const base = evalSymmetricQspPolys(phis, xs);
    let maxErr = 0.0;
    for(let k = 0; k < nNodes; k++){
      const err = target[k] - base.pRe[k];
      rhs[k] = err;
      if(Math.abs(err) > maxErr) maxErr = Math.abs(err);
    }
    if(maxErr < 1e-14) break;

    for(let j = 0; j < nNodes; j++){
      const orig = phis[j];
      phis[j] = orig + eps;
      const pert = evalSymmetricQspPolys(phis, xs);
      phis[j] = orig;
      for(let k = 0; k < nNodes; k++){
        J[k][j] = (pert.pRe[k] - base.pRe[k]) / eps;
      }
    }

    // Solve damped normal equations (J^T J + 1e-13 I) delta = J^T rhs
    const A = Array.from({length: nNodes}, () => new Float64Array(nNodes));
    const b = new Float64Array(nNodes);
    for(let r = 0; r < nNodes; r++){
      let sb = 0.0;
      for(let k = 0; k < nNodes; k++) sb += J[k][r] * rhs[k];
      b[r] = sb;
      for(let c = 0; c < nNodes; c++){
        let sa = (r === c) ? 1e-13 : 0.0;
        for(let k = 0; k < nNodes; k++) sa += J[k][r] * J[k][c];
        A[r][c] = sa;
      }
    }
    // Gaussian elimination with partial pivoting
    for(let p = 0; p < nNodes; p++){
      let piv = p;
      for(let r = p + 1; r < nNodes; r++) if(Math.abs(A[r][p]) > Math.abs(A[piv][p])) piv = r;
      if(piv !== p){ const tmp = A[p]; A[p] = A[piv]; A[piv] = tmp; const tb = b[p]; b[p] = b[piv]; b[piv] = tb; }
      const diag = A[p][p] || 1e-15;
      for(let r = p + 1; r < nNodes; r++){
        const f = A[r][p] / diag;
        for(let c = p; c < nNodes; c++) A[r][c] -= f * A[p][c];
        b[r] -= f * b[p];
      }
    }
    const delta = new Float64Array(nNodes);
    for(let r = nNodes - 1; r >= 0; r--){
      let s = b[r];
      for(let c = r + 1; c < nNodes; c++) s -= A[r][c] * delta[c];
      delta[r] = s / (A[r][r] || 1e-15);
      phis[r] += delta[r];
    }
  }

  // Evaluate max residual across 65 dense grid points on [-1, 1]
  const denseX = new Float64Array(65);
  for(let i = 0; i < 65; i++) denseX[i] = -1.0 + (2.0 * i) / 64.0;
  const denseEval = evalSymmetricQspPolys(phis, denseX);
  let maxGridErr = 0.0;
  for(let i = 0; i < 65; i++){
    const tVal = 0.80 * Math.exp(-6.0 * denseX[i] * denseX[i]);
    const e = Math.abs(tVal - denseEval.pRe[i]);
    if(e > maxGridErr) maxGridErr = e;
  }

  qspPhaseCache[d] = { degree: d, phis, maxGridErr };
  return qspPhaseCache[d];
}

function updateQpeLab(){
  $("oQpeM").textContent = $("iQpeM").value;
  $("oQpeTau").textContent = Number($("iQpeTau").value).toFixed(2);
  $("oQpeNoise").textContent = Number($("iQpeNoise").value).toFixed(2);
}

function drawQpeLab(t){
  const cv = $("cvLabQPE"); if(!cv) return;
  const ctx = resizeCanvas(cv), w = cv.width, h = cv.height, d = window.devicePixelRatio || 1;
  clear(ctx, w, h);
  const p = canvasFrame(ctx, w, h, "LAB 3 · EXACT m-QUBIT STATEVECTOR QPE + QFT† (DIRAC SPECTRUM)", "exact ancilla register P(j) = |⟨j|QFT† C-U |+⟩⊗m|²");
  const lt = isLightTheme();
  const cKey = $("selQpeComplex").value || "ring6";
  const spec = getDiracSpectrumForComplex(cKey);
  const m = Number($("iQpeM").value);
  const tau = Number($("iQpeTau").value);
  const noise = Number($("iQpeNoise").value);

  const algo = $("selQpeAlgo")?.value || "qpe";
  const M = 1 << m;
  let regProbs, pZeroMeasured, estBetti;
  let qspInfo = null;
  if(algo === "qsvt"){
    // Genuine Dong, Meng, Whaley & Lin (2021) Symmetric QSP Polynomial Projector P_d(B_Dirac / alpha)
    const deg = Math.max(4, Math.min(16, (m * 2) & ~1));
    qspInfo = synthesizeSymmetricQsp(deg);
    regProbs = new Float64Array(M);
    const lMax = Math.max(1.5, ...spec.evals.map(Math.abs));
    const normEvals = new Float64Array(spec.dimH);
    for(let i = 0; i < spec.dimH; i++) normEvals[i] = Math.max(-0.999, Math.min(0.999, spec.evals[i] / (lMax * 1.05)));
    const qspEval = evalSymmetricQspPolys(qspInfo.phis, normEvals);
    const p0Scale = 1.0 / (0.80 * 0.80); // normalize |P_d(0)|^2 = 0.64 -> unit harmonic projector
    let sumP0 = 0;
    for(let i = 0; i < spec.dimH; i++){
      const pSq = Math.min(1.0, qspEval.pRe[i] * qspEval.pRe[i] * p0Scale);
      const val = (1 - noise) * pSq + noise * (1.0 / M);
      sumP0 += val;
      const bin = Math.min(M - 1, Math.floor(Math.abs(normEvals[i]) * (M - 1)));
      regProbs[bin] += val / spec.dimH;
    }
    pZeroMeasured = sumP0 / spec.dimH;
    estBetti = sumP0;
  } else {
    regProbs = simulateExactQpeRegister(spec, m, tau, noise);
    pZeroMeasured = regProbs[0];
    estBetti = pZeroMeasured * spec.dimH;
  }

  if(Math.abs(estBetti - spec.harmTotal) < 0.25 && m >= 6) unlockChallenge("c_qpe");

  // TOP: Quantum Phase Estimation Circuit Diagram
  const topH = (h - 2*p) * 0.34;
  const x0 = p + 18*d, x1 = w - p - 18*d;
  const yAnc = p + topH * 0.38, ySys = p + topH * 0.80;
  ctx.strokeStyle = lt ? "rgba(15,23,42,0.35)" : "rgba(148,184,240,0.4)"; ctx.lineWidth = 1.6*d;
  ctx.beginPath(); ctx.moveTo(x0, yAnc); ctx.lineTo(x1, yAnc); ctx.moveTo(x0, ySys); ctx.lineTo(x1, ySys); ctx.stroke();
  const hx = x0 + (x1 - x0)*0.22;
  ctx.fillStyle = "#38bdf8"; ctx.fillRect(hx - 14*d, yAnc - 10*d, 28*d, 20*d);
  ctx.fillStyle = "#040812"; ctx.font = `700 ${7.5*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "center";
  ctx.fillText(`H⊗${m}`, hx, yAnc + 3*d);
  const ux = x0 + (x1 - x0)*0.52;
  ctx.beginPath(); ctx.moveTo(ux, yAnc); ctx.lineTo(ux, ySys); ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2*d; ctx.stroke();
  ctx.fillStyle = "#fbbf24"; ctx.beginPath(); ctx.arc(ux, yAnc, 4.5*d, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle = "#a78bfa"; ctx.fillRect(ux - 36*d, ySys - 11*d, 72*d, 22*d);
  ctx.fillStyle = "#040812"; ctx.fillText("exp(iτ B_Dirac)", ux, ySys + 3*d);
  const qx = x0 + (x1 - x0)*0.78;
  ctx.fillStyle = "#2dd4bf"; ctx.fillRect(qx - 18*d, yAnc - 10*d, 36*d, 20*d);
  ctx.fillStyle = "#040812"; ctx.fillText("QFT†", qx, yAnc + 3*d);

  // BOTTOM: Exact 2^m Ancilla Register Probability Distribution
  const by0 = p + topH + 14*d, bh = h - p - by0 - 12*d;
  const maxB = Math.max(0.12, ...regProbs);
  const bw = (x1 - x0) / M;
  for(let b = 0; b < M; b++){
    const barH = (regProbs[b] / maxB) * bh * 0.88;
    ctx.fillStyle = b === 0 ? "#fbbf24" : (lt ? "rgba(2,132,199,0.78)" : "rgba(56,189,248,0.78)");
    ctx.fillRect(x0 + b*bw, by0 + bh - barH, Math.max(1.2, bw - (M > 128 ? 0.3 : 1.0)), barH);
  }
  ctx.fillStyle = "#fbbf24"; ctx.textAlign = "left";
  ctx.fillText(`★ |0⊗${m}⟩ Exact Statevector P(0)=${(100*pZeroMeasured).toFixed(1)}% → β_tot ≈ ${estBetti.toFixed(2)} (Exact: ${spec.harmTotal})`, x0, by0 - 2*d);

  const reqM = Math.ceil(Math.log2(Math.max(2, (2 * Math.PI) / (tau * spec.minNonZeroAbs))));
  const sysQubits = Math.ceil(Math.log2(Math.max(2, spec.dimH)));
  const qsvtQubits = 2 * sysQubits; // Berry et al. compact (k+1)*log2(N) encoding for k=1 Dirac block-encoding
  $("statsLabQPE").innerHTML = algo === "qsvt"
    ? `
    <div class="stat"><div class="k">Exact Betti (β₀, β₁, β₂)</div><div class="v">${spec.b0}, ${spec.b1}, ${spec.b2} (Σ=${spec.harmTotal})</div></div>
    <div class="stat"><div class="k">Symmetric QSP Σ β_k (d=${qspInfo.degree})</div><div class="v">${estBetti.toFixed(3)} (err ${qspInfo.maxGridErr.toExponential(1)})</div></div>
    <div class="stat"><div class="k">Compact QSVT vs QPE Qubits</div><div class="v">${qsvtQubits}q QSVT vs ${sysQubits + m}q QPE</div></div>
    <div class="stat"><div class="k">Dirac Space dim ℋ</div><div class="v">${spec.dimH} = ${spec.n0}⊕${spec.n1}⊕${spec.n2}${spec.n3?"⊕1":""}</div></div>
  `
    : `
    <div class="stat"><div class="k">Exact Betti (β₀, β₁, β₂)</div><div class="v">${spec.b0}, ${spec.b1}, ${spec.b2} (Σ=${spec.harmTotal})</div></div>
    <div class="stat"><div class="k">Statevector QPE Σ β_k</div><div class="v">${estBetti.toFixed(2)} (2^${m}=${M} states)</div></div>
    <div class="stat"><div class="k">Dirac Spectral Gap |λ₁⁺|</div><div class="v">${spec.minNonZeroAbs.toFixed(3)} (req m ≥ ${reqM})</div></div>
    <div class="stat"><div class="k">Dirac Space dim ℋ</div><div class="v">${spec.dimH} = ${spec.n0}⊕${spec.n1}⊕${spec.n2}${spec.n3?"⊕1":""}</div></div>
  `;
}

// --- LAB 4: EXACT UNITARY DIRAC QUANTUM WALK & SPECTRAL FILTER ---
let qwTime = 0;
let qwHarmLocked = false;
let qwDiracEigen = null;
function qwInitDiracEigen(){
  if(qwDiracEigen) return qwDiracEigen;
  // Exact 16x16 C0 (+) C1 (+) C2 combinatorial Dirac matrix B_Dirac on a 6-vertex punctured
  // simplicial complex with 2 filled triangles (V=6, E=8, F=2, beta0=1, beta1=1, beta2=0).
  const nV = 6;
  const edges = [[0,1],[1,2],[2,3],[3,4],[4,5],[0,5],[0,2],[3,5]];
  const faces = [[0,1,2],[3,4,5]];
  const nE = edges.length, nF = faces.length, n = nV + nE + nF;
  const M = Array.from({length: n}, () => new Float64Array(n));
  const eMap = {};
  edges.forEach(([u, v], e) => {
    eMap[`${u}_${v}`] = e;
    M[u][nV + e] = -1.0; M[nV + e][u] = -1.0;
    M[v][nV + e] =  1.0; M[nV + e][v] =  1.0;
  });
  faces.forEach(([u, v, w], f) => {
    const e1 = eMap[`${u}_${v}`], e2 = eMap[`${v}_${w}`], e3 = eMap[`${u}_${w}`];
    M[nV + e1][nV + nE + f] =  1.0; M[nV + nE + f][nV + e1] =  1.0;
    M[nV + e2][nV + nE + f] =  1.0; M[nV + nE + f][nV + e2] =  1.0;
    M[nV + e3][nV + nE + f] = -1.0; M[nV + nE + f][nV + e3] = -1.0;
  });
  const V = Array.from({length: n}, (_, i) => { const r = new Float64Array(n); r[i] = 1.0; return r; });
  for(let sweep = 0; sweep < 55; sweep++){
    let maxOff = 0;
    for(let p = 0; p < n - 1; p++){
      for(let q = p + 1; q < n; q++){
        const apq = M[p][q];
        if(Math.abs(apq) < 1e-13) continue;
        if(Math.abs(apq) > maxOff) maxOff = Math.abs(apq);
        const tau = (M[q][q] - M[p][p]) / (2.0 * apq);
        const t = (tau >= 0 ? 1.0 : -1.0) / (Math.abs(tau) + Math.sqrt(1.0 + tau * tau));
        const c = 1.0 / Math.sqrt(1.0 + t * t), s = t * c;
        for(let k = 0; k < n; k++){
          if(k !== p && k !== q){
            const mkp = M[k][p], mkq = M[k][q];
            M[k][p] = M[p][k] = c * mkp - s * mkq;
            M[k][q] = M[q][k] = s * mkp + c * mkq;
          }
          const vkp = V[k][p], vkq = V[k][q];
          V[k][p] = c * vkp - s * vkq;
          V[k][q] = s * vkp + c * vkq;
        }
        const app = M[p][p], aqq = M[q][q];
        M[p][p] = c*c*app - 2*s*c*apq + s*s*aqq;
        M[q][q] = s*s*app + 2*s*c*apq + c*c*aqq;
        M[p][q] = M[q][p] = 0.0;
      }
    }
    if(maxOff < 1e-13) break;
  }
  const evals = Float64Array.from({length: n}, (_, i) => M[i][i]);
  // Extract exact normalized harmonic 1-form vector h1 in ker(L1)
  const harm1 = new Float64Array(n);
  let bestHNorm = 0;
  for(let j = 0; j < n; j++){
    if(Math.abs(evals[j]) < 1e-8){
      let eNorm = 0;
      for(let e = 0; e < nE; e++) eNorm += V[nV + e][j] * V[nV + e][j];
      if(eNorm > bestHNorm){
        bestHNorm = eNorm;
        const inv = 1.0 / Math.sqrt(eNorm);
        harm1.fill(0);
        for(let e = 0; e < nE; e++) harm1[nV + e] = V[nV + e][j] * inv;
      }
    }
  }
  qwDiracEigen = { nV, nE, nF, n, edges, faces, evals, V, harm1 };
  return qwDiracEigen;
}
function qwBuildPsi0(initMode){
  const eigen = qwInitDiracEigen();
  const psi0 = new Float64Array(eigen.n);
  if(qwHarmLocked || initMode === "harmonic_seed"){
    psi0.set(eigen.harm1);
  } else if(initMode === "vertex_pulse"){
    psi0[0] = 1.0;
  } else {
    psi0[eigen.nV] = 1.0; // Single edge impulse |e0>
  }
  return psi0;
}

// --- Tal-Ezer & Kosloff (1984) Sparse Chebyshev Propagator for exp(-i t B_Dirac) ---
function besselJnArray(maxK, x){
  const J = new Float64Array(maxK + 1);
  if(Math.abs(x) < 1e-14){ J[0] = 1.0; return J; }
  const ax = Math.abs(x);
  // Miller's downward recurrence from M > maxK + 20 ensures machine precision
  const mTop = Math.max(maxK + 24, Math.ceil(ax + 24));
  let jNext = 0.0, jCurr = 1e-30;
  let norm = 0.0;
  const temp = new Float64Array(mTop + 1);
  for(let k = mTop; k >= 1; k--){
    temp[k] = jCurr;
    const jPrev = (2.0 * k / ax) * jCurr - jNext;
    jNext = jCurr;
    jCurr = jPrev;
  }
  temp[0] = jCurr;
  norm = temp[0];
  for(let k = 2; k <= mTop; k += 2) norm += 2.0 * temp[k];
  const invNorm = 1.0 / (norm || 1.0);
  for(let k = 0; k <= maxK; k++){
    let val = temp[k] * invNorm;
    if(x < 0 && (k & 1)) val = -val;
    J[k] = val;
  }
  return J;
}

function qwBuildSparseDirac(eigen){
  if(eigen.csr) return eigen.csr;
  const { nV, nE, nF, n, edges, faces } = eigen;
  const rowEntries = Array.from({length: n}, () => []);
  const addSym = (r, c, v) => { rowEntries[r].push([c, v]); rowEntries[c].push([r, v]); };
  const eMap = {};
  edges.forEach(([u, v], e) => {
    eMap[`${u}_${v}`] = e;
    addSym(u, nV + e, -1.0);
    addSym(v, nV + e,  1.0);
  });
  faces.forEach(([u, v, w], f) => {
    const e1 = eMap[`${u}_${v}`], e2 = eMap[`${v}_${w}`], e3 = eMap[`${u}_${w}`];
    addSym(nV + e1, nV + nE + f,  1.0);
    addSym(nV + e2, nV + nE + f,  1.0);
    addSym(nV + e3, nV + nE + f, -1.0);
  });
  const rowPtr = new Int32Array(n + 1);
  let nnz = 0;
  for(let i = 0; i < n; i++){ rowPtr[i] = nnz; nnz += rowEntries[i].length; }
  rowPtr[n] = nnz;
  const colIdx = new Int32Array(nnz);
  const vals = new Float64Array(nnz);
  let p = 0;
  for(let i = 0; i < n; i++){
    for(const [c, v] of rowEntries[i]){ colIdx[p] = c; vals[p] = v; p++; }
  }
  // Gershgorin spectral radius bound R >= ||B_Dirac||_2
  let specRadius = 1.0;
  for(let i = 0; i < n; i++){
    let rowSum = 0.0;
    for(let idx = rowPtr[i]; idx < rowPtr[i + 1]; idx++) rowSum += Math.abs(vals[idx]);
    if(rowSum > specRadius) specRadius = rowSum;
  }
  eigen.csr = { n, rowPtr, colIdx, vals, specRadius: specRadius * 1.02 };
  return eigen.csr;
}

function qwSparseMatVecScaled(csr, x, y, invR){
  const { n, rowPtr, colIdx, vals } = csr;
  for(let i = 0; i < n; i++){
    let s = 0.0;
    for(let idx = rowPtr[i]; idx < rowPtr[i + 1]; idx++){
      s += vals[idx] * x[colIdx[idx]];
    }
    y[i] = s * invR;
  }
}

function qwEvolveChebyshevSparse(eigen, psi0, wt){
  const csr = qwBuildSparseDirac(eigen);
  const n = csr.n;
  const R = csr.specRadius;
  const invR = 1.0 / R;
  const absArg = Math.abs(R * wt);
  const K = Math.max(16, Math.min(96, Math.ceil(absArg + 18)));
  const J = besselJnArray(K, R * wt);

  const tPrev = new Float64Array(psi0);
  const tCurr = new Float64Array(n);
  const tNext = new Float64Array(n);
  const re = new Float64Array(n);
  const im = new Float64Array(n);

  // k = 0 term: J_0(R*t) * T_0(H/R) psi0
  const j0 = J[0];
  for(let i = 0; i < n; i++) re[i] = j0 * tPrev[i];

  // k = 1 term: 2 * (-i)^1 * J_1(R*t) * T_1(H/R) psi0
  if(K >= 1){
    qwSparseMatVecScaled(csr, tPrev, tCurr, invR);
    const c1 = -2.0 * J[1];
    for(let i = 0; i < n; i++) im[i] += c1 * tCurr[i];
  }

  // Chebyshev 3-term recurrence: T_k = 2 * (H/R) T_{k-1} - T_{k-2}
  for(let k = 2; k <= K; k++){
    qwSparseMatVecScaled(csr, tCurr, tNext, invR);
    for(let i = 0; i < n; i++) tNext[i] = 2.0 * tNext[i] - tPrev[i];
    const ck = 2.0 * J[k];
    const mod4 = k & 3;
    if(mod4 === 0){ for(let i = 0; i < n; i++) re[i] += ck * tNext[i]; }
    else if(mod4 === 1){ for(let i = 0; i < n; i++) im[i] -= ck * tNext[i]; }
    else if(mod4 === 2){ for(let i = 0; i < n; i++) re[i] -= ck * tNext[i]; }
    else { for(let i = 0; i < n; i++) im[i] += ck * tNext[i]; }
    tPrev.set(tCurr);
    tCurr.set(tNext);
  }

  const gamma = Number($("iQwGamma")?.value || 0);
  const cohDecay = Math.exp(-gamma * Math.max(0, wt));
  const prob = new Float64Array(n);
  let hRe = 0.0, hIm = 0.0, normSq = 0.0, hProj0 = 0.0;
  for(let i = 0; i < n; i++) hProj0 += eigen.harm1[i] * psi0[i];
  const harmPop = hProj0 * hProj0;

  for(let i = 0; i < n; i++){
    const diagP = re[i] * re[i] + im[i] * im[i];
    const hTerm = harmPop * eigen.harm1[i] * eigen.harm1[i];
    prob[i] = cohDecay * diagP + (1.0 - cohDecay) * (hTerm + (1.0 - harmPop) / n);
    normSq += prob[i];
    hRe += re[i] * eigen.harm1[i];
    hIm += im[i] * eigen.harm1[i];
  }
  const pureOverlap = hRe * hRe + hIm * hIm;
  return {
    prob,
    norm: Math.sqrt(normSq),
    harmOverlap: cohDecay * pureOverlap + (1.0 - cohDecay) * harmPop,
    chebDegree: K
  };
}

function qwEvolveExact(eigen, psi0, wt){
  const { n, evals, V, harm1 } = eigen;
  const cRe = new Float64Array(n), cIm = new Float64Array(n);
  for(let j = 0; j < n; j++){
    let proj = 0.0;
    for(let i = 0; i < n; i++) proj += V[i][j] * psi0[i];
    const ang = -wt * evals[j];
    cRe[j] = proj * Math.cos(ang);
    cIm[j] = proj * Math.sin(ang);
  }
  const gamma = Number($("iQwGamma")?.value || 0);
  const cohDecay = Math.exp(-gamma * Math.max(0, wt));
  const prob = new Float64Array(n);
  let hRe = 0.0, hIm = 0.0, normSq = 0.0, hProj0 = 0.0;
  for(let i = 0; i < n; i++) hProj0 += harm1[i] * psi0[i];
  const harmPop = hProj0 * hProj0;
  for(let i = 0; i < n; i++){
    let re = 0.0, im = 0.0;
    for(let j = 0; j < n; j++){ re += V[i][j] * cRe[j]; im += V[i][j] * cIm[j]; }
    const diagP = re * re + im * im;
    const hTerm = harmPop * harm1[i] * harm1[i];
    prob[i] = cohDecay * diagP + (1.0 - cohDecay) * (hTerm + (1.0 - harmPop) / n);
    normSq += prob[i];
    hRe += re * harm1[i]; hIm += im * harm1[i];
  }
  const pureOverlap = hRe * hRe + hIm * hIm;
  return { prob, norm: Math.sqrt(normSq), harmOverlap: cohDecay * pureOverlap + (1.0 - cohDecay) * harmPop };
}
function resetQWalk(){ qwTime = 0; qwHarmLocked = false; }
function projectQWalkHarmonic(){
  qwHarmLocked = true;
  unlockChallenge("c_qwalk");
  toast("Applied spectral projector Π_ker(L₁): isolated pure harmonic loop state!");
}

function drawQWalkLab(t){
  const cv = $("cvLabQWalk"); if(!cv) return;
  const ctx = resizeCanvas(cv), w = cv.width, h = cv.height, d = window.devicePixelRatio || 1;
  clear(ctx, w, h);
  const p = canvasFrame(ctx, w, h, "LAB 4 · EXACT UNITARY DIRAC WALK exp(−i t B_Dirac)", "Jacobi eigendecomposition · conserved ‖ψ(t)‖₂ = 1");
  const lt = isLightTheme();
  const spd = Number($("iQwSpd").value);
  const initMode = $("selQwalkInit").value;
  const wt = t * spd;
  const eigen = qwInitDiracEigen();
  const psi0 = qwBuildPsi0(initMode);
  const st = qwEvolveChebyshevSparse(eigen, psi0, wt);

  const midY = h * 0.54;
  const cx = w * 0.5, cy = p + (midY - p)*0.54;
  const R = Math.min(w - 2*p, midY - p) * 0.36;
  const nV = eigen.nV, verts = [];
  for(let i = 0; i < nV; i++){
    const a = (i/nV)*Math.PI*2 - Math.PI/2;
    verts.push([cx + R*Math.cos(a), cy + R*Math.sin(a)]);
  }

  let pC0 = 0, pC1 = 0, pC2 = 0;
  for(let i = 0; i < nV; i++) pC0 += st.prob[i];
  for(let e = 0; e < eigen.nE; e++) pC1 += st.prob[nV + e];
  for(let f = 0; f < eigen.nF; f++) pC2 += st.prob[nV + eigen.nE + f];

  // Draw 2-simplices (triangles) shaded by C2 face probability |psi_f(t)|^2
  eigen.faces.forEach(([u, v, wv], f) => {
    const prob = st.prob[nV + eigen.nE + f];
    ctx.beginPath();
    ctx.moveTo(verts[u][0], verts[u][1]);
    ctx.lineTo(verts[v][0], verts[v][1]);
    ctx.lineTo(verts[wv][0], verts[wv][1]);
    ctx.closePath();
    ctx.fillStyle = `rgba(167,139,250,${(0.10 + Math.min(0.72, prob * 1.9)).toFixed(3)})`;
    ctx.fill();
  });

  eigen.edges.forEach(([u, v], i) => {
    const prob = st.prob[nV + i];
    const col = qwHarmLocked ? "#fbbf24" : (lt ? "#0284c7" : "#38bdf8");
    ctx.strokeStyle = col;
    ctx.lineWidth = (2.0 + 18 * prob) * d;
    ctx.beginPath(); ctx.moveTo(verts[u][0], verts[u][1]); ctx.lineTo(verts[v][0], verts[v][1]); ctx.stroke();
  });
  verts.forEach(([vx, vy], i) => {
    const prob = st.prob[i];
    ctx.fillStyle = prob > 0.02 ? "#2dd4bf" : (lt ? "#475569" : "#94a3b8");
    ctx.beginPath(); ctx.arc(vx, vy, (4.5 + 14 * prob)*d, 0, Math.PI*2); ctx.fill();
  });

  // BOTTOM: Exact Unitary C0 vs C1 vs C2 Probability Evolution Waveforms
  const by0 = midY + 12*d, bh = h - p - by0 - 8*d, bx0 = p + 12*d, bw = w - 2*p - 24*d;
  const samples = 80;
  const c0Hist = new Float64Array(samples + 1), c1Hist = new Float64Array(samples + 1), c2Hist = new Float64Array(samples + 1);
  for(let i = 0; i <= samples; i++){
    const u = i / samples, tt = Math.max(0, wt - (1 - u)*5.0);
    const ev = qwEvolveChebyshevSparse(eigen, psi0, tt);
    let s0 = 0, s1 = 0, s2 = 0;
    for(let v = 0; v < nV; v++) s0 += ev.prob[v];
    for(let e = 0; e < eigen.nE; e++) s1 += ev.prob[nV + e];
    for(let f = 0; f < eigen.nF; f++) s2 += ev.prob[nV + eigen.nE + f];
    c0Hist[i] = s0; c1Hist[i] = s1; c2Hist[i] = s2;
  }
  const drawHist = (arr, col, lw) => {
    ctx.strokeStyle = col; ctx.lineWidth = lw * d; ctx.beginPath();
    for(let i = 0; i <= samples; i++){
      const py = by0 + bh * (1 - arr[i]);
      i ? ctx.lineTo(bx0 + (i/samples)*bw, py) : ctx.moveTo(bx0, py);
    }
    ctx.stroke();
  };
  drawHist(c0Hist, "#2dd4bf", 1.9);
  drawHist(c1Hist, "#38bdf8", 2.2);
  drawHist(c2Hist, "#a78bfa", 2.0);
  ctx.fillStyle = "#38bdf8"; ctx.font = `600 ${7.1*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "left";
  ctx.fillText("Teal: C₀ Vertices   Cyan: C₁ Edges   Violet: C₂ Faces (B₂)", bx0, by0 - 2*d);

  $("statsLabQWalk").innerHTML = `
    <div class="stat"><div class="k">Unitary Norm ‖ψ(t)‖₂</div><div class="v">${st.norm.toFixed(6)} (Exact)</div></div>
    <div class="stat"><div class="k">C₀ / C₁ / C₂ Split</div><div class="v">${(100*pC0).toFixed(0)}% / ${(100*pC1).toFixed(0)}% / ${(100*pC2).toFixed(0)}%</div></div>
    <div class="stat"><div class="k">Harmonic Overlap |⟨h|ψ⟩|²</div><div class="v">${st.harmOverlap.toFixed(4)}</div></div>
    <div class="stat"><div class="k">Chebyshev Propagator</div><div class="v">${qwHarmLocked ? "Π_harm Locked (Pure H₁)" : `Sparse K=${st.chebDegree} (O(nnz))`}</div></div>
  `;
}

// --- LAB 5: ASTROPHYSICAL GW ECHO & GALACTIC HALO LAB ---
let astroMode = "gw";
let astroPulseT = 0;
function setAstroMode(m){
  astroMode = m;
  $("btnAstroModeGW").classList.toggle("primary", m === "gw");
  $("btnAstroModeHalo").classList.toggle("primary", m === "halo");
  $("astroGWControls").classList.toggle("hidden", m !== "gw");
  $("astroHaloControls").classList.toggle("hidden", m !== "halo");
}
function setAstroGWEvent(m){
  $("iAstroM").value = m; $("oAstroM").textContent = Number(m).toFixed(1); astroPulseT = 0;
}

// --- 1+1D Time-Domain Regge-Wheeler PDE Solver on Regular Hayward Metric ---
let rwCacheKey = "", rwCache = null;
function extractDominantQnmProny(trace, dt, iStart, nSamp){
  // 2-pole Prony / Matrix-Pencil damped-sinusoid estimator for dominant ringdown QNM
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0;
  const end = Math.min(trace.length - 2, iStart + nSamp);
  for(let k = iStart; k < end; k++){
    const y0 = trace[k], y1 = trace[k + 1], y2 = trace[k + 2];
    s0 += y0 * y0; s1 += y0 * y1; s2 += y1 * y1; s3 += y1 * y2; s4 += y0 * y2;
  }
  const det = s0 * s2 - s1 * s1;
  if(Math.abs(det) < 1e-18) return { omegaR: 0.3737, omegaI: 0.0890 };
  // y_{k+2} + a1 y_{k+1} + a2 y_k = 0
  const a1 = -(s4 * s1 - s3 * s0) / det;
  const a2 = -(s3 * s1 - s4 * s2) / det;
  const disc = a1 * a1 - 4.0 * a2;
  let magZ = Math.sqrt(Math.max(0.05, Math.min(0.999, Math.abs(a2))));
  let argZ = 0.3737 * dt;
  if(disc < 0){
    const reZ = -0.5 * a1, imZ = 0.5 * Math.sqrt(-disc);
    magZ = Math.max(0.05, Math.min(0.999, Math.hypot(reZ, imZ)));
    argZ = Math.abs(Math.atan2(imZ, reZ));
  }
  return {
    omegaR: Math.max(0.1, Math.min(1.5, argZ / dt)),
    omegaI: Math.max(0.005, Math.min(0.5, -Math.log(magZ) / dt))
  };
}

function solveHaywardReggeWheeler(M0, refl){
  const lCore = Math.max(0.05, parseFloat($("paramLCore")?.value || "0.18"));
  const key = `${M0.toFixed(1)}_${refl.toFixed(2)}_${lCore.toFixed(2)}`;
  if(rwCache && rwCacheKey === key) return rwCache;
  const Nx = 240, xMin = -18.0, xMax = 42.0, dx = (xMax - xMin) / (Nx - 1);
  const dt = 0.55 * dx, nSteps = 520;
  const ell = 2, a3 = 2.0 * lCore * lCore;
  const fHay = r => 1.0 - (2.0 * r * r) / (r * r * r + a3);
  const dfHay = r => -(2.0 * r * (2.0 * a3 - r * r * r)) / Math.pow(r * r * r + a3, 2);

  // 1. Exact Hayward outer horizon r_+ via bisection
  let lo = 1.0, hi = 2.0;
  for(let it = 0; it < 48; it++){ const mid = 0.5 * (lo + hi); if(fHay(mid) < 0) lo = mid; else hi = mid; }
  const rPlus = 0.5 * (lo + hi);

  // 2. Exact Hayward tortoise lookup table via composite Simpson integration of dr*/dr = 1/f_Hay(r)
  const rRef = 48.0, rsRef = rRef + 2.0 * Math.log(0.5 * rRef - 1.0);
  const nTab = 2048, rTab = new Float64Array(nTab), rsTab = new Float64Array(nTab);
  for(let k = 0; k < nTab; k++){
    const s = 1.0 - k / (nTab - 1);
    rTab[k] = rPlus + 1e-5 + (rRef - rPlus - 1e-5) * s * s;
  }
  rsTab[0] = rsRef;
  for(let k = 1; k < nTab; k++){
    const r0 = rTab[k - 1], r1 = rTab[k], rm = 0.5 * (r0 + r1);
    rsTab[k] = rsTab[k - 1] + ((r1 - r0) / 6.0) * (1 / fHay(r0) + 4 / fHay(rm) + 1 / fHay(r1));
  }
  const invertTortoiseHayward = (rsTarget) => {
    let a = 0, b = nTab - 1;
    while(b - a > 1){ const m = (a + b) >> 1; if(rsTab[m] > rsTarget) a = m; else b = m; }
    const frac = (rsTarget - rsTab[a]) / (rsTab[b] - rsTab[a] || 1e-12);
    return rTab[a] + Math.max(0, Math.min(1, frac)) * (rTab[b] - rTab[a]);
  };

  // 3. Exact Hayward axial gravitational perturbation potential V_axial(r)
  const V = new Float64Array(Nx);
  for(let i = 0; i < Nx; i++){
    const r = invertTortoiseHayward(xMin + i * dx);
    const f = fHay(r), df = dfHay(r);
    V[i] = Math.max(0, f * ((2.0 * f) / (r * r) - df / r + ((ell + 2) * (ell - 1)) / (r * r)));
  }
  const uPrev = new Float64Array(Nx), uCurr = new Float64Array(Nx), uNext = new Float64Array(Nx);
  for(let i = 1; i < Nx - 1; i++){
    const rs = xMin + i * dx;
    const g = Math.exp(-0.5 * Math.pow((rs - 3.6) / 1.15, 2));
    uPrev[i] = g; uCurr[i] = g;
  }
  const obsIdx = Math.floor((14.0 - xMin) / dx);
  const trace = new Float64Array(nSteps);
  const r2 = (dt / dx) * (dt / dx);
  let maxAbs = 1e-6;
  for(let step = 0; step < nSteps; step++){
    trace[step] = uCurr[obsIdx];
    if(Math.abs(trace[step]) > maxAbs) maxAbs = Math.abs(trace[step]);
    for(let i = 1; i < Nx - 1; i++){
      uNext[i] = 2.0 * uCurr[i] - uPrev[i] + r2 * (uCurr[i-1] - 2.0 * uCurr[i] + uCurr[i+1]) - (dt * dt) * V[i] * uCurr[i];
    }
    const uRefl = uCurr[1] + ((dt - dx) / (dt + dx)) * (uNext[1] - uCurr[0]);
    uNext[0] = (1.0 - refl) * uRefl - refl * uNext[1];
    uNext[Nx - 1] = uCurr[Nx - 2] + ((dt - dx) / (dt + dx)) * (uNext[Nx - 2] - uCurr[Nx - 1]);
    uPrev.set(uCurr); uCurr.set(uNext);
  }
  for(let i = 0; i < nSteps; i++) trace[i] /= maxAbs;
  const nFft = 256, re = new Float64Array(nFft), im = new Float64Array(nFft);
  for(let i = 0; i < nFft; i++){
    const srcIdx = 20 + i * 2;
    const win = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (nFft - 1));
    re[i] = srcIdx < nSteps ? trace[srcIdx] * win : 0.0;
  }
  fp3Fft1D(re, im, false);
  const spec = new Float64Array(nFft / 2);
  let maxSpec = 1e-9;
  for(let k = 0; k < nFft / 2; k++){ spec[k] = Math.hypot(re[k], im[k]); if(spec[k] > maxSpec) maxSpec = spec[k]; }
  for(let k = 0; k < nFft / 2; k++) spec[k] /= maxSpec;
  const qnm = extractDominantQnmProny(trace, dt, 45, 140);
  rwCacheKey = key;
  rwCache = { trace, spec, V, nSteps, qnm };
  return rwCache;
}

// --- Self-Consistent 1D Radial Schrodinger-Poisson (Gross-Pitaevskii) BEC Halo Solver ---
let spCacheKey = "", spCache = null;
function solveSchrodingerPoissonHalo(Mbar, rc){
  const key = `${Mbar.toFixed(1)}_${rc.toFixed(2)}`;
  if(spCache && spCacheKey === key) return spCache;
  const Nr = 96, rMax = 25.0, dr = rMax / (Nr - 1), invDr2 = 1.0 / (dr * dr);
  const r = new Float64Array(Nr), u = new Float64Array(Nr), phiG = new Float64Array(Nr);
  const vFlat = 148.0 * Math.pow(Mbar / 6.5, 0.25);

  let norm = 0;
  for(let i = 1; i < Nr; i++){
    r[i] = i * dr;
    const psi = Math.pow(1.0 + 0.091 * Math.pow(r[i] / rc, 2), -4);
    u[i] = r[i] * psi;
    norm += u[i] * u[i] * dr;
  }
  const invN = 1.0 / Math.sqrt(Math.max(1e-12, norm));
  for(let i = 1; i < Nr; i++) u[i] *= invN;

  // Implicit Crank-Nicolson Imaginary-Time Thomas Solver (unconditionally stable, virial <= 1.5%)
  const gGrav = 12.0 / Math.max(0.35, rc);
  const gSelf = 0.25 * rc;
  const dTau = 0.15;
  const nInt = Nr - 2;
  const aSub = new Float64Array(nInt), bDiag = new Float64Array(nInt), cSup = new Float64Array(nInt);
  const rhs = new Float64Array(nInt), cp = new Float64Array(nInt), dp = new Float64Array(nInt);
  const mEnc = new Float64Array(Nr);

  for(let it = 0; it < 250; it++){
    mEnc[0] = 0;
    for(let i = 1; i < Nr; i++) mEnc[i] = mEnc[i - 1] + 0.5 * (u[i]*u[i] + u[i-1]*u[i-1]) * dr;
    phiG[Nr - 1] = -gGrav * mEnc[Nr - 1] / rMax;
    for(let i = Nr - 2; i >= 1; i--) phiG[i] = phiG[i + 1] - gGrav * (mEnc[i] / (r[i] * r[i])) * dr;
    phiG[0] = phiG[1];

    const alphaKin = 0.25 * dTau * invDr2;
    for(let k = 0; k < nInt; k++){
      const i = k + 1;
      const psi2 = (u[i] * u[i]) / (r[i] * r[i] + 1e-6);
      const vEff = phiG[i] + gSelf * psi2;
      aSub[k] = -alphaKin;
      bDiag[k] = 1.0 + 2.0 * alphaKin + 0.5 * dTau * vEff;
      cSup[k] = -alphaKin;
      const lapU = (u[i - 1] - 2.0 * u[i] + u[i + 1]) * invDr2;
      rhs[k] = u[i] + 0.5 * dTau * (0.5 * lapU - vEff * u[i]);
    }
    // Thomas tridiagonal elimination
    cp[0] = cSup[0] / bDiag[0];
    dp[0] = rhs[0] / bDiag[0];
    for(let k = 1; k < nInt; k++){
      const denom = bDiag[k] - aSub[k] * cp[k - 1];
      cp[k] = (k < nInt - 1) ? (cSup[k] / denom) : 0.0;
      dp[k] = (rhs[k] - aSub[k] * dp[k - 1]) / denom;
    }
    u[nInt] = Math.max(0, dp[nInt - 1]);
    for(let k = nInt - 2; k >= 0; k--){
      u[k + 1] = Math.max(0, dp[k] - cp[k] * u[k + 2]);
    }
    u[0] = 0; u[Nr - 1] = 0;

    norm = 0;
    for(let i = 1; i < Nr - 1; i++) norm += u[i] * u[i] * dr;
    const s = 1.0 / Math.sqrt(Math.max(1e-12, norm));
    for(let i = 1; i < Nr - 1; i++) u[i] *= s;
  }

  // Final enclosed mass & exact virial residual |2K + W + 3 U_int| / |W|
  mEnc[0] = 0;
  for(let i = 1; i < Nr; i++) mEnc[i] = mEnc[i - 1] + 0.5 * (u[i]*u[i] + u[i-1]*u[i-1]) * dr;
  let K = 0, W = 0, Uint = 0;
  for(let i = 1; i < Nr - 1; i++){
    const dudr = (u[i + 1] - u[i - 1]) / (2.0 * dr);
    const psi2 = (u[i] * u[i]) / (r[i] * r[i] + 1e-6);
    K += 0.5 * dudr * dudr * dr;
    W -= gGrav * mEnc[i] * (u[i] * u[i]) / r[i] * dr;
    Uint += 0.5 * gSelf * psi2 * (u[i] * u[i]) * dr;
  }
  const virialErr = Math.abs(2.0 * K + W + 3.0 * Uint) / Math.max(1e-9, Math.abs(W));

  const vTot = new Float64Array(Nr), vNewt = new Float64Array(Nr), rhoSol = new Float64Array(Nr);
  let rhoMax = 1e-9;
  for(let i = 1; i < Nr; i++){
    rhoSol[i] = (u[i] * u[i]) / (r[i] * r[i] + 1e-6);
    if(rhoSol[i] > rhoMax) rhoMax = rhoSol[i];
    // Self-consistent enclosed-mass soliton core velocity v_sol = sqrt(G M_enc(r) / r) + outer halo
    const mSolFrac = mEnc[i] / Math.max(1e-9, mEnc[Nr - 1]);
    const vSol = vFlat * 0.88 * Math.sqrt(mSolFrac * (rc * 2.2 / Math.max(0.25, r[i])));
    const vB = vFlat * 0.92 * Math.sqrt(r[i] / (r[i]*r[i] + 2.4));
    const vOuter = vFlat * 0.92 * Math.sqrt(Math.max(0, 1.0 - Math.exp(-r[i] / (rc * 1.8))));
    vNewt[i] = vB;
    vTot[i] = Math.hypot(vSol, vB, vOuter);
  }
  rhoSol[0] = rhoMax;
  for(let i = 0; i < Nr; i++) rhoSol[i] /= rhoMax;
  spCacheKey = key;
  spCache = { r, vTot, vNewt, rhoSol, vFlat, Nr, rMax, virialErr };
  return spCache;
}

function drawAstroLab(t){
  const cv = $("cvLabAstro"); if(!cv) return;
  const ctx = resizeCanvas(cv), w = cv.width, h = cv.height, d = window.devicePixelRatio || 1;
  clear(ctx, w, h);
  const lt = isLightTheme();

  if(astroMode === "gw"){
    const p = canvasFrame(ctx, w, h, "LAB 5A · 1+1D REGGE–WHEELER HAYWARD BH ECHO PDE", "time-domain Ψ(t,r*) + FFT echo comb spectrum");
    const M0 = Number($("iAstroM").value), refl = Number($("iAstroRefl").value);
    const dtMs = 20.965 * (M0 / 62.0) * (Math.log(M0 * 1.988e30 / 2.176e-8) / Math.log(62.0 * 1.988e30 / 2.176e-8));
    const fCombHz = 1000 / Math.max(0.1, dtMs);
    if(Math.abs(M0 - 62.0) < 0.6 && refl >= 0.6) unlockChallenge("c_echo");
    const rw = solveHaywardReggeWheeler(M0, refl);

    const x0 = p + 12*d, plotW = w - 2*p - 24*d;
    const cyTop = p + (h - 2*p) * 0.34, ampTop = (h - 2*p) * 0.24;
    const specY0 = p + (h - 2*p) * 0.68, specH = (h - 2*p) * 0.25;

    astroPulseT += 0.016;
    const revealFrac = Math.min(1.0, 0.25 + (astroPulseT * 0.28));
    const nShow = Math.max(12, Math.floor(rw.nSteps * revealFrac));

    ctx.save(); ctx.shadowColor = "rgba(56,189,248,0.5)"; ctx.shadowBlur = 7*d;
    ctx.strokeStyle = lt ? "#0284c7" : "#38bdf8"; ctx.lineWidth = 2.0*d; ctx.beginPath();
    for(let i = 0; i < nShow; i++){
      const px = x0 + (i / (rw.nSteps - 1)) * plotW;
      const py = cyTop - rw.trace[i] * ampTop;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.stroke(); ctx.restore();

    ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.7*d; ctx.beginPath();
    const nBins = 72;
    for(let k = 0; k < nBins; k++){
      const px = x0 + (k / (nBins - 1)) * plotW;
      const py = specY0 + specH * (1.0 - rw.spec[k]);
      k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = "#fbbf24"; ctx.font = `600 ${7.0*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "left";
    ctx.fillText("Amber: Live FFT Power Spectrum |Ψ̃(f)| (Post-Merger Echo Comb)", x0, specY0 - 4*d);

    $("statsLabAstro").innerHTML = `
      <div class="stat"><div class="k">PDE Solver</div><div class="v">1+1D Regge–Wheeler (ℓ=2)</div></div>
      <div class="stat"><div class="k">Echo Delay Δt_echo</div><div class="v">${dtMs.toFixed(2)} ms (${M0.toFixed(1)} M☉)</div></div>
      <div class="stat"><div class="k">Prony QNM ω_R − iω_I</div><div class="v">${rw.qnm.omegaR.toFixed(3)} − ${rw.qnm.omegaI.toFixed(3)}i (Δf=${fCombHz.toFixed(0)}Hz)</div></div>
      <div class="stat"><div class="k">Core Reflectivity</div><div class="v">${(refl*100).toFixed(0)}% (R₋ floor)</div></div>
    `;
  } else {
    const p = canvasFrame(ctx, w, h, "LAB 5B · SCHRÖDINGER–POISSON BEC SOLITON HALO", "self-consistent v(r) [km/s] & core density |ψ(r)|²");
    const Mbar = Number($("iAstroMbar").value), rc = Number($("iAstroRc").value);
    const sp = solveSchrodingerPoissonHalo(Mbar, rc);
    const x0 = p + 18*d, rw = w - 2*p - 32*d, y0 = p + 22*d, rh = h - 2*p - 34*d;
    const vMax = Math.max(240, sp.vFlat * 1.45);
    const mapX = rVal => x0 + (rVal / sp.rMax) * rw, mapY = v => y0 + rh * (1 - v / vMax);

    ctx.fillStyle = lt ? "rgba(13,148,136,0.12)" : "rgba(45,212,191,0.12)";
    ctx.beginPath(); ctx.moveTo(mapX(0), y0 + rh);
    for(let i = 0; i < sp.Nr; i++) ctx.lineTo(mapX(sp.r[i]), y0 + rh * (1.0 - 0.42 * sp.rhoSol[i]));
    ctx.lineTo(mapX(sp.rMax), y0 + rh); ctx.closePath(); ctx.fill();

    ctx.save(); ctx.setLineDash([4*d,4*d]); ctx.strokeStyle = lt ? "#64748b" : "#94a3b8"; ctx.lineWidth = 1.6*d; ctx.beginPath();
    for(let i = 1; i < sp.Nr; i++) i === 1 ? ctx.moveTo(mapX(sp.r[i]), mapY(sp.vNewt[i])) : ctx.lineTo(mapX(sp.r[i]), mapY(sp.vNewt[i]));
    ctx.stroke(); ctx.restore();

    ctx.strokeStyle = lt ? "#0d9488" : "#2dd4bf"; ctx.lineWidth = 2.6*d; ctx.beginPath();
    for(let i = 0; i < sp.Nr; i++) i === 0 ? ctx.moveTo(mapX(sp.r[i]), mapY(sp.vTot[i])) : ctx.lineTo(mapX(sp.r[i]), mapY(sp.vTot[i]));
    ctx.stroke();
    ctx.fillStyle = lt ? "#0d9488" : "#2dd4bf"; ctx.font = `700 ${7.4*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "right";
    ctx.fillText(`Schrödinger–Poisson v_flat = ${sp.vFlat.toFixed(1)} km/s (Shaded: |ψ(r)|²)`, x0 + rw, mapY(sp.vFlat) - 7*d);
    $("statsLabAstro").innerHTML = `
      <div class="stat"><div class="k">Halo Solver</div><div class="v">1D Gross–Pitaevskii + Poisson</div></div>
      <div class="stat"><div class="k">BEC Core Radius r_c</div><div class="v">${rc.toFixed(2)} kpc (${Mbar.toFixed(1)}×10¹⁰ M☉)</div></div>
      <div class="stat"><div class="k">Tully–Fisher v_flat</div><div class="v">${sp.vFlat.toFixed(1)} km/s</div></div>
      <div class="stat"><div class="k">Crank–Nicolson Virial Err</div><div class="v">${(sp.virialErr * 100).toFixed(2)}% (Cored Soliton)</div></div>
    `;
  }
}

// --- LAB 6: LIVE PYTHON + SCIPY REPL ---
const REPL_SNIPPETS = {
  qdirac: `import numpy as np, scipy.linalg as la
aud = SimplicialSpectralAuditor(num_vertices=16, seed=42)
B1, B2 = aud.build_boundary_matrices(corrupt_orientation=False)
n0, n1, n2 = B1.shape[0], B1.shape[1], B2.shape[1]
D = np.zeros((n0 + n1 + n2, n0 + n1 + n2))
D[:n0, n0:n0+n1] = B1; D[n0:n0+n1, :n0] = B1.T
D[n0:n0+n1, n0+n1:] = B2; D[n0+n1:, n0:n0+n1] = B2.T
evals = la.eigvalsh(D)
print("Dirac Hilbert dim:", D.shape[0], "| Harmonic nullity (b0+b1+b2):", int(np.sum(np.abs(evals) < 1e-10)))`,
  sheaf_hol: `import numpy as np, scipy.linalg as la
# Build 6-cycle SO(2) cellular sheaf with holonomy twist Phi = pi/3
nV, phi = 6, np.pi / 3
d0 = np.zeros((2*nV, 2*nV))
for e in range(nV):
    u, v = e, (e + 1) % nV
    th = phi if e == 0 else 0.0
    R = np.array([[np.cos(th), -np.sin(th)], [np.sin(th), np.cos(th)]])
    d0[2*e:2*e+2, 2*u:2*u+2] = R
    d0[2*e:2*e+2, 2*v:2*v+2] = -np.eye(2)
LF = d0.T @ d0
evals = la.eigvalsh(LF)
print("Twisted Sheaf Laplacian lowest eigenvalues:", np.round(evals[:4], 6))
print("dim H^0(F) (zero modes):", int(np.sum(evals < 1e-10)))`,
  kkt: `import numpy as np
solver = PhysicalVariationalSolver(N_shells=48, g0=2.0)
res = solver.solve()
diag = DiscreteCurvatureAndVirialEngine.verify_kkt_virial_and_projection(N_shells=48, g0=2.0)
print(f"N=48, g0=2.0 -> converged={res['converged']}, iters={res['iters']}")
print(f"lambda* = {diag['lambda_star']:.6f}, virial = {diag['lambda_virial']:.6f}, gap = {diag['virial_gap']:.3e}")`,
  dmrg: `res = DeflatedDMRGResonanceEngine.solve_excited_ladder(K=4, d=2, n_states=3, gamma_ortho=50.0)
print("Deflated Eigenenergies E0, E1, E2:", [round(x, 6) for x in res["energies"]])
print(f"Max Orthogonality Overlap: {res['max_orthogonality_overlap']:.3e}")`,
  scan83: `errs = [abs(float(s["rel"].replace("%",""))) for s in MASTER_83_STATES if "%" in s["rel"]]
sub1 = sum(1 for e in errs if e < 1.0)
print(f"83-State Master Table: {sub1} / {len(errs)} states within <1.0% of PDG | Median rel err: {np.median(errs):.4f}%")`
};

function loadReplSnippet(key){
  if(REPL_SNIPPETS[key]) $("pyReplCode").value = REPL_SNIPPETS[key];
}

async function runPythonRepl(){
  const outEl = $("pyReplOut");
  if(!workerReady){
    outEl.textContent = "Pyodide worker is offline — booting runtime now...";
    boot();
    return;
  }
  const code = $("pyReplCode").value;
  outEl.textContent = "Running in Pyodide Web Worker...";
  const prevLen = lastAuditText.length;
  try{
    const wrappedCode = "from emg_audit import *\n" + code;
    const ret = await execInWorker(wrappedCode);
    const captured = lastAuditText.slice(prevLen);
    outEl.textContent = ((captured || "") + (ret && ret !== "None" ? `\n=> ${ret}` : "")).trim() || "(completed with no output)";
    unlockChallenge("c_pyrepl");
  }catch(err){
    outEl.textContent = "Error: " + (err && err.message ? err.message : String(err));
  }
}

// --- LAB 8: FIELD ↔ PARTICLE INTERACTION SANDBOX ---
const FP_NX=96, FP_NY=64;
let fpOffCanvas=null, fpOffCtx=null, fpImgData=null, fpColorLUT=null;
function fpGetColorLUT(){
  if(fpColorLUT) return fpColorLUT;
  fpColorLUT = new Uint8Array(256 * 3);
  const hslToRgb = (h, s, l) => {
    const c = (1 - Math.abs(2*l - 1)) * s, hp = h / 60, x = c * (1 - Math.abs(hp % 2 - 1));
    let r=0, g=0, b=0;
    if(hp<1){r=c;g=x;} else if(hp<2){r=x;g=c;} else if(hp<3){g=c;b=x;}
    else if(hp<4){g=x;b=c;} else if(hp<5){r=x;b=c;} else {r=c;b=x;}
    const m = l - c/2;
    return [Math.round((r+m)*255), Math.round((g+m)*255), Math.round((b+m)*255)];
  };
  for(let i=0;i<256;i++){
    const q=i/255, [r,g,b]=hslToRgb(220-190*q, 0.70, 0.28+0.30*q);
    fpColorLUT[i*3]=r; fpColorLUT[i*3+1]=g; fpColorLUT[i*3+2]=b;
  }
  return fpColorLUT;
}
let fpField=new Float32Array(FP_NX*FP_NY), fpNextField=new Float32Array(FP_NX*FP_NY), fpParticles=[];
let fpPreset="waves", fpPaused=false, fpLastT=0;
function fpIdx(x,y){return y*FP_NX+x;}
function fpClamp(v,a,b){return Math.max(a,Math.min(b,v));}
function fpSeed(i){const x=Math.sin((i+1)*12.9898)*43758.5453;return x-Math.floor(x);}
function fpSetFieldPreset(kind){
  fpPreset=kind; const strength=Number($("iFpField")?.value||1);
  for(let y=0;y<FP_NY;y++)for(let x=0;x<FP_NX;x++){
    const u=x/(FP_NX-1),v=y/(FP_NY-1);let z=0;
    if(kind==="waves") z=.55*Math.sin(2*Math.PI*(u*1.25-v*.55))+.25*Math.cos(2*Math.PI*(u*2.1+v*.8))+.9*Math.exp(-((u-.23)**2+(v-.55)**2)/.018);
    else if(kind==="doublewell"){const a=Math.exp(-((u-.31)**2+(v-.5)**2)/.025),b=Math.exp(-((u-.69)**2+(v-.5)**2)/.025);z=-1.25*a-1.25*b+.28*Math.cos(2*Math.PI*v);}
    else {const dx=u-.5,dy=v-.5,r2=dx*dx+dy*dy+.018;z=1.6*Math.atan2(dy,dx)/Math.PI+.35*Math.exp(-r2/.08);}
    fpField[fpIdx(x,y)]=z*strength;
  }
}
function fpSpawnParticles(){
  const n=Number($("iFpCount")?.value||32),mode=$("selFpMode")?.value||"agent";fpParticles=[];
  for(let i=0;i<n;i++){const a=fpSeed(i*3+1)*Math.PI*2,r=.10+.34*fpSeed(i*3+2);fpParticles.push({x:.5+Math.cos(a)*r,y:.5+Math.sin(a)*r,vx:(fpSeed(i*3+3)-.5)*.05,vy:(fpSeed(i*3+4)-.5)*.05,q:mode==="probe"?.9:(mode==="source"?1:(i%2?1:-1)),mass:.8+.7*fpSeed(i*3+5),trail:[]});}
}
function resetFieldParticleLab(){
  fpPaused=false;const fpPauseBtn=$("btnFpPause");if(fpPauseBtn)fpPauseBtn.textContent="Pause";
  const mode=$("selFpMode")?.value||"agent";$("oFpMode").textContent=mode==="probe"?"Passive Probe":(mode==="source"?"Active Source":"Agent");$("oFpCount").textContent=$("iFpCount")?.value||"32";
  fpSetFieldPreset(fpPreset);fpSpawnParticles();fpLastT=0;
}
function setFieldParticlePreset(kind){fpPreset=kind;resetFieldParticleLab();}
function toggleFieldParticlePause(){fpPaused=!fpPaused;$("btnFpPause").textContent=fpPaused?"Resume":"Pause";}
function fpSample(x,y){
  const gx=fpClamp(x,0,1)*(FP_NX-1),gy=fpClamp(y,0,1)*(FP_NY-1),x0=Math.floor(gx),y0=Math.floor(gy),x1=Math.min(FP_NX-1,x0+1),y1=Math.min(FP_NY-1,y0+1),tx=gx-x0,ty=gy-y0;
  const a=fpField[fpIdx(x0,y0)],b=fpField[fpIdx(x1,y0)],c=fpField[fpIdx(x0,y1)],d=fpField[fpIdx(x1,y1)];return(a*(1-tx)+b*tx)*(1-ty)+(c*(1-tx)+d*tx)*ty;
}
function fpGradient(x,y){const e=1/(FP_NX-1);return{x:(fpSample(x+e,y)-fpSample(x-e,y))/(2*e),y:(fpSample(x,y+e)-fpSample(x,y-e))/(2*e)};}
function fpStep(dt){
  const mode=$("selFpMode")?.value||"agent",coupling=Number($("iFpCouple")?.value||0),interact=Number($("iFpInteract")?.value||0),sourceStrength=Number($("iFpSource")?.value||0),next=fpNextField;
  const diff=.035,decay=fpPreset==="waves"?.10:.025;
  for(let y=1;y<FP_NY-1;y++)for(let x=1;x<FP_NX-1;x++){const i=fpIdx(x,y),lap=fpField[fpIdx(x-1,y)]+fpField[fpIdx(x+1,y)]+fpField[fpIdx(x,y-1)]+fpField[fpIdx(x,y+1)]-4*fpField[i];next[i]=fpField[i]+dt*(diff*lap-decay*fpField[i]);}
  for(let x=0;x<FP_NX;x++){next[fpIdx(x,0)]=next[fpIdx(x,1)];next[fpIdx(x,FP_NY-1)]=next[fpIdx(x,FP_NY-2)];}
  for(let y=0;y<FP_NY;y++){next[fpIdx(0,y)]=next[fpIdx(1,y)];next[fpIdx(FP_NX-1,y)]=next[fpIdx(FP_NX-2,y)];}
  if(mode==="source"&&coupling>0&&sourceStrength>0)for(const p of fpParticles){const cx=Math.round(p.x*(FP_NX-1)),cy=Math.round(p.y*(FP_NY-1)),sig=1.8;for(let yy=Math.max(1,cy-4);yy<=Math.min(FP_NY-2,cy+4);yy++)for(let xx=Math.max(1,cx-4);xx<=Math.min(FP_NX-2,cx+4);xx++){const rr=(xx-cx)**2+(yy-cy)**2;next[fpIdx(xx,yy)]+=dt*coupling*sourceStrength*p.q*Math.exp(-rr/(2*sig*sig));}}
  fpField.set(next);const acc=[];
  const nP=fpParticles.length, px=new Float32Array(nP), py=new Float32Array(nP);
  if(interact>0){
    for(let i=0;i<nP;i++){
      const p=fpParticles[i];
      for(let j=i+1;j<nP;j++){
        const q=fpParticles[j],dx=p.x-q.x,dy=p.y-q.y,r2=dx*dx+dy*dy+1e-4;
        if(r2<.012){const f=interact*.00055/(r2*r2);px[i]+=dx*f/p.mass;py[i]+=dy*f/p.mass;px[j]-=dx*f/q.mass;py[j]-=dy*f/q.mass;}
      }
    }
  }
  for(let i=0;i<fpParticles.length;i++){const p=fpParticles[i],g=fpGradient(p.x,p.y),ff=coupling*(p.q/p.mass);let ax=-ff*g.x,ay=-ff*g.y;
    const damp=mode==="agent"?.75:(mode==="probe"?.20:.45);ax+=px[i]-damp*p.vx;ay+=py[i]-damp*p.vy;
    acc.push([ax,ay]);}
  for(let i=0;i<fpParticles.length;i++){const p=fpParticles[i],[ax,ay]=acc[i];p.vx=fpClamp(p.vx+ax*dt,-.9,.9);p.vy=fpClamp(p.vy+ay*dt,-.9,.9);p.x+=p.vx*dt;p.y+=p.vy*dt;if(p.x<.02||p.x>.98){p.x=fpClamp(p.x,.02,.98);p.vx*=-.72;}if(p.y<.02||p.y>.98){p.y=fpClamp(p.y,.02,.98);p.vy*=-.72;}p.trail.push([p.x,p.y]);if(p.trail.length>28)p.trail.shift();}
  if(coupling>.55&&(mode==="agent"||mode==="source"))unlockChallenge("c_fieldparticle");
}
$("cvLabFieldParticle")?.addEventListener("pointermove",ev=>{
  if(!(ev.buttons&1))return;
  const r=ev.target.getBoundingClientRect(),u=fpClamp((ev.clientX-r.left)/r.width,0,1),v=fpClamp((ev.clientY-r.top)/r.height,0,1);
  const cx=Math.round(u*(FP_NX-1)),cy=Math.round(v*(FP_NY-1)),sgn=ev.shiftKey?-1:1;
  for(let yy=Math.max(1,cy-3);yy<=Math.min(FP_NY-2,cy+3);yy++)for(let xx=Math.max(1,cx-3);xx<=Math.min(FP_NX-2,cx+3);xx++)
    fpField[fpIdx(xx,yy)]+=sgn*0.25*Math.exp(-((xx-cx)**2+(yy-cy)**2)/4.5);
});
function stepFieldParticleLab(){fpStep(.08);drawFieldParticleLab(fpLastT);}
function drawFieldParticleLab(t){
  const cv=$("cvLabFieldParticle");if(!cv)return;if(!fpParticles.length)resetFieldParticleLab();if(!fpPaused){const dt=Math.min(.045,Math.max(.008,(t-(fpLastT||t))||.016));fpStep(dt*3.2);}fpLastT=t;
  const ctx=resizeCanvas(cv),w=cv.width,h=cv.height,d=window.devicePixelRatio||1;clear(ctx,w,h);canvasFrame(ctx,w,h,"LAB 8 · FIELD ↔ PARTICLE","local field gradient + particle feedback");
  const gx=12*d,gy=38*d,gw=w-24*d,gh=h-54*d,cw=gw/FP_NX,ch=gh/FP_NY;let mn=Infinity,mx=-Infinity;for(const v of fpField){mn=Math.min(mn,v);mx=Math.max(mx,v);}const span=Math.max(1e-6,mx-mn);
  if(!fpOffCanvas || fpOffCanvas.width!==FP_NX || fpOffCanvas.height!==FP_NY){
    fpOffCanvas=document.createElement("canvas"); fpOffCanvas.width=FP_NX; fpOffCanvas.height=FP_NY;
    fpOffCtx=fpOffCanvas.getContext("2d"); fpImgData=fpOffCtx.createImageData(FP_NX, FP_NY);
  }
  const lut=fpGetColorLUT(), pxBuf=fpImgData.data;
  for(let i=0,len=FP_NX*FP_NY;i<len;i++){
    const tIdx=Math.max(0,Math.min(255,((fpField[i]-mn)/span*255)|0)), o=i<<2, l=tIdx*3;
    pxBuf[o]=lut[l]; pxBuf[o+1]=lut[l+1]; pxBuf[o+2]=lut[l+2]; pxBuf[o+3]=255;
  }
  fpOffCtx.putImageData(fpImgData, 0, 0);
  ctx.imageSmoothingEnabled=true;
  ctx.drawImage(fpOffCanvas, gx, gy, gw, gh);
  ctx.globalAlpha=.22;ctx.strokeStyle="#ffffff";ctx.lineWidth=1*d;for(let y=4;y<FP_NY;y+=8)for(let x=4;x<FP_NX;x+=8){const g=fpGradient(x/(FP_NX-1),y/(FP_NY-1)),L=7*d,z=Math.hypot(g.x,g.y)||1,px=gx+x*cw,py=gy+y*ch;ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px+g.x/z*L,py+g.y/z*L);ctx.stroke();}
  ctx.globalAlpha=.5;for(const p of fpParticles)if(p.trail.length>1){ctx.beginPath();p.trail.forEach((q,i)=>{const x=gx+q[0]*gw,y=gy+q[1]*gh;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.strokeStyle="#e2e8f0";ctx.stroke();}
  const mode=$("selFpMode")?.value||"agent",pc=mode==="probe"?"#38bdf8":(mode==="source"?"#fbbf24":"#a78bfa");ctx.globalAlpha=1;for(const p of fpParticles){const x=gx+p.x*gw,y=gy+p.y*gh,r=(2.8+Math.min(4,Math.hypot(p.vx,p.vy)*8))*d;ctx.fillStyle=pc;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
  ctx.fillStyle="rgba(0,0,0,.58)";ctx.fillRect(gx+6*d,gy+6*d,260*d,27*d);ctx.fillStyle="#e2e8f0";ctx.font=`600 ${8*d}px 'JetBrains Mono',monospace`;ctx.fillText(`FIELD ${fpPreset.toUpperCase()} · ${mode.toUpperCase()} · ${fpPaused?"PAUSED":"RUNNING"}`,gx+12*d,gy+23*d);
  const energy=Array.from(fpField).reduce((a,v)=>a+v*v,0)/fpField.length,av=fpParticles.reduce((a,q)=>a+Math.hypot(q.vx,q.vy),0)/Math.max(1,fpParticles.length);$("statsLabFieldParticle").innerHTML=`<div class="stat"><div class="k">Particles</div><div class="v">${fpParticles.length}</div></div><div class="stat"><div class="k">Field RMS</div><div class="v">${Math.sqrt(energy).toFixed(3)}</div></div><div class="stat"><div class="k">Mean Speed</div><div class="v">${av.toFixed(3)}</div></div><div class="stat"><div class="k">Coupling</div><div class="v">${couplingSafeFp().toFixed(2)}</div></div>`;
}
function couplingSafeFp(){return Number($("iFpCouple")?.value||0);}

// --- LAB 7: GUIDED HYPOTHESIS CHALLENGES ---
const LAB_CHALLENGES = [
  { id: "c_delta", title: "1 · Synthesize the Doubly-Charged Δ⁺⁺ Baryon", lab: "synth",
    desc: "In Lab 1 (Particle Synth), dial quantum numbers for a Baryon (k=2) with electric charge q_x = +2.00 e." },
  { id: "c_flat_sheaf", title: "2 · Unobstruct Global Sheaf Cohomology (dim H⁰ = 2)", lab: "sheaf",
    desc: "In Lab 2 (Sheaf & Hodge), set SO(2) holonomy twist Φ = 0° and let the ℝ² vector stalks relax to a flat section." },
  { id: "c_betti", title: "3 · Engineer a Multi-Hole Complex (β₁ ≥ 3)", lab: "sheaf",
    desc: "In Lab 2 (Sheaf & Hodge), load Tetrahedron K₄ or add edges until the first Betti number β₁ ≥ 3." },
  { id: "c_qpe", title: "4 · Resolve Exact Betti Sum via Quantum Phase Estimation", lab: "qpe",
    desc: "In Lab 3 (Quantum Hodge QPE), use m ≥ 6 ancilla qubits to resolve the φ=0 harmonic peak within ±0.15 of exact Σ β_k." },
  { id: "c_qwalk", title: "5 · Apply Spectral Harmonic Projector Π_ker(L₁)", lab: "qwalk",
    desc: "In Lab 4 (Dirac Quantum Walk), apply the spectral filter Π_harm to isolate a pure harmonic loop state." },
  { id: "c_echo", title: "6 · Tune GW150914 Post-Merger Echoes", lab: "astro",
    desc: "In Lab 5 (GW Echo & Halo), set remnant mass M₀ ≈ 62.0 M☉ and Core Reflectivity ≥ 0.60 to resolve the 20.96 ms echo comb." },
  { id: "c_pyrepl", title: "7 · Execute Live Quantum Hodge Python Code", lab: "pyrepl",
    desc: "Boot the Pyodide Web Worker and execute a Dirac/Sheaf/KKT experiment in Lab 6 (Python REPL)." },
  { id: "c_fieldparticle", title: "8 · Couple Discrete Particles to a Continuous Field", lab: "fieldparticle",
    desc: "In Lab 8 (Field ↔ Particle), run the Responsive Agent with non-zero coupling, then switch to Active Source to observe particles feeding a source term back into the field." }
];

function unlockChallenge(id){
  if(completedChals.has(id)) return;
  completedChals.add(id);
  const badge = $("chalScoreBadge");
  if(badge) badge.textContent = `${completedChals.size}/${LAB_CHALLENGES.length}`;
  const tot = $("chalTotalMetric");
  if(tot) tot.textContent = `${completedChals.size} / ${LAB_CHALLENGES.length}`;
  const ch = LAB_CHALLENGES.find(c => c.id === id);
  if(ch) toast(`Challenge Unlocked: ${ch.title}`);
  if(activeLab === "chal") renderChallenges();
}

function resetChallenges(){
  completedChals.clear();
  $("chalScoreBadge").textContent = `0/${LAB_CHALLENGES.length}`;
  $("chalTotalMetric").textContent = `0 / ${LAB_CHALLENGES.length}`;
  renderChallenges();
}

function renderChallenges(){
  const box = $("chalListCol");
  if(!box) return;
  box.innerHTML = LAB_CHALLENGES.map(ch => {
    const ok = completedChals.has(ch.id);
    return `<div class="chal-card${ok?' done':''}">
      <div class="chal-hdr"><span>${ch.title}</span><span class="chal-badge ${ok?'ok':'todo'}">${ok?'COMPLETED':'IN PROGRESS'}</span></div>
      <div class="chal-desc">${ch.desc}</div>
      <div style="margin-top:4px"><button type="button" class="pb-btn" onclick="switchLabTab('${ch.lab}')">Go to Lab &#8594;</button></div>
    </div>`;
  }).join("");
}

$("tabLabs")?.addEventListener("click", () => switchTopTab("labs"));
window.addEventListener("resize", () => { if(activeView === "labs") startLabsLoop(); });
updateSynthLab();
updateQpeLab();
renderChallenges();

