/* =====================================================================
   PORTED FULL 3D WEBGL LABORATORY (9 REGIMES + BLOOM + CHART.JS),
   INSTANT JS 7-TIER AUDIT (21 STATES), & MOBILE DRAWER
   ===================================================================== */

// 1. Mobile Drawer + Backdrop
function toggleMobileHud(open){
  const hud = $("hud"), bd = $("mobileBackdrop");
  const isOpen = open === undefined ? !hud.classList.contains("open") : open;
  hud.classList.toggle("open", isOpen);
  if(bd) bd.classList.toggle("show", isOpen);
  document.body.classList.toggle("hud-open", isOpen);
}
$("mobileHudBtn").onclick = () => toggleMobileHud();

// 2. Canonical 21-State Engine + Instant JS Audit
const TWO_PI_JS = Math.PI * 2;
const combJS = (n, k) => {
  if(k < 0 || k > n) return 0;
  if(k === 0 || k === n) return 1;
  let r = 1; for(let i = 1; i <= k; i++) r = (r * (n - i + 1)) / i;
  return Math.round(r);
};
const CANONICAL_21 = [
  { sym:"p", name:"Proton (p⁺)", mode:"d", eps:1, k:2, P:1, Q:1, kap:0, x:0, knotP:1, knotQ:3, ref: 938.25167338, zones:[24,31,34,15] },
  { sym:"n", name:"Neutron (n⁰)", mode:"c", eps:1, k:2, P:1, Q:1, kap:0, x:1, knotP:1, knotQ:3, ref: 939.54540401, zones:[24,31,32,32] },
  { sym:"e-", name:"Electron (e⁻)", mode:"d", eps:1, k:1, P:1, Q:1, kap:0, x:1, knotP:1, knotQ:2, ref: 0.51098822, zones:[1,1,1,1] },
  { sym:"e0", name:"Leptoneutrino (e₀)", mode:"c", eps:1, k:1, P:1, Q:1, kap:0, x:0, knotP:1, knotQ:2, ref: 0.51615513, zones:[1,1,1,1] },
  { sym:"mu-", name:"Muon (μ⁻)", mode:"d", eps:1, k:1, P:1, Q:1, kap:1, x:0, knotP:2, knotQ:3, ref: 105.65634128, zones:[14,9,13,7] },
  { sym:"pi+", name:"Pion (π⁺)", mode:"d", eps:1, k:1, P:2, Q:0, kap:0, x:0, knotP:2, knotQ:1, ref: 139.56421834, zones:[15,12,4,4] },
  { sym:"pi0", name:"Pion (π⁰)", mode:"c", eps:1, k:1, P:2, Q:0, kap:0, x:1, knotP:2, knotQ:1, ref: 134.95602561, zones:[15,6,8,5] },
  { sym:"K+", name:"Kaon (K⁺)", mode:"d", eps:1, k:1, P:1, Q:0, kap:1, x:0, knotP:2, knotQ:5, ref: 493.69956168, zones:[20,29,32,19] },
  { sym:"K0", name:"Kaon (K⁰)", mode:"c", eps:1, k:1, P:1, Q:0, kap:1, x:1, knotP:2, knotQ:5, ref: 497.70819066, zones:[21,8,7,3] },
  { sym:"eta", name:"Eta (η⁰)", mode:"c", eps:1, k:1, P:0, Q:0, kap:0, x:0, knotP:3, knotQ:2, ref: 548.78369542, zones:[21,25,19,17] },
  { sym:"Lambda", name:"Lambda (Λ⁰)", mode:"c", eps:1, k:2, P:0, Q:1, kap:0, x:0, knotP:2, knotQ:3, ref: 1115.56659651, zones:[25,34,34,4] },
  { sym:"Sigma+", name:"Sigma (Σ⁺)", mode:"d", eps:1, k:2, P:2, Q:1, kap:0, x:0, knotP:2, knotQ:5, ref: 1189.33870868, zones:[26,24,22,24] },
  { sym:"Sigma0", name:"Sigma (Σ⁰)", mode:"c", eps:1, k:2, P:2, Q:1, kap:0, x:1, knotP:2, knotQ:5, ref: 1192.44246612, zones:[26,24,20,13] },
  { sym:"Sigma-", name:"Sigma (Σ⁻)", mode:"d", eps:1, k:2, P:2, Q:1, kap:0, x:2, knotP:2, knotQ:5, ref: 1197.26880554, zones:[26,25,29,10] },
  { sym:"Xi0", name:"Xi (Ξ⁰)", mode:"c", eps:1, k:2, P:1, Q:1, kap:1, x:0, knotP:3, knotQ:4, ref: 1314.86293703, zones:[26,37,33,21] },
  { sym:"Xi-", name:"Xi (Ξ⁻)", mode:"d", eps:1, k:2, P:1, Q:1, kap:1, x:1, knotP:3, knotQ:4, ref: 1321.25394409, zones:[26,38,17,16] },
  { sym:"Omega-", name:"Omega (Ω⁻)", mode:"d", eps:1, k:2, P:0, Q:3, kap:0, x:0, knotP:3, knotQ:7, ref: 1672.12543330, zones:[28,35,32,30] },
  { sym:"Delta++", name:"Delta (Δ⁺⁺)", mode:"d", eps:1, k:2, P:3, Q:3, kap:0, x:0, knotP:3, knotQ:5, ref: 1234.44239668, zones:[26,32,39,16] },
  { sym:"Delta+", name:"Delta (Δ⁺)", mode:"d", eps:1, k:2, P:3, Q:3, kap:0, x:1, knotP:3, knotQ:5, ref: 1234.57307449, zones:[26,30,12,11] },
  { sym:"Delta0", name:"Delta (Δ⁰)", mode:"c", eps:1, k:2, P:3, Q:3, kap:0, x:2, knotP:3, knotQ:5, ref: 1235.13841791, zones:[26,29,34,6] },
  { sym:"Delta-", name:"Delta (Δ⁻)", mode:"d", eps:1, k:2, P:3, Q:3, kap:0, x:3, knotP:3, knotQ:5, ref: 1229.95869976, zones:[26,30,33,6] },
];

// Populate 3D particle dropdown
{
  const p3dSel = $("p3dSel");
  CANONICAL_21.forEach(p => {
    const o = document.createElement("option");
    o.value = p.sym; o.textContent = `${p.name} [${p.ref.toFixed(2)} MeV]`;
    if(p.sym === "p") o.selected = true;
    p3dSel.appendChild(o);
  });
}

function getMetroConstants(){
  const mode = $("metroMode")?.value || "MODERN_CODATA_BENCHMARK";
  const G = mode === "DESY_1982_CALIBRATION" ? 6.672131e-11 : (mode === "HEIM_1989_CANONICAL" ? 6.6732e-11 : 6.67430e-11);
  const H = mode === "DESY_1982_CALIBRATION" ? 6.626173e-34 : (mode === "HEIM_1989_CANONICAL" ? 6.6260755e-34 : 6.62607015e-34);
  const E = mode === "DESY_1982_CALIBRATION" ? 1.602188e-19 : (mode === "HEIM_1989_CANONICAL" ? 1.60217733e-19 : 1.602176634e-19);
  const C = 299792458.0, HBAR = H / TWO_PI_JS, KG_TO_MEV = (C * C) / (E * 1e6);
  const L_PL = Math.sqrt(HBAR * G / (C ** 3)), M_PL = Math.sqrt(HBAR * C / G), OMEGA_PL = C / L_PL;
  return { mode, G, H, E, C, HBAR, KG_TO_MEV, L_PL, M_PL, OMEGA_PL };
}

function calcCanonicalStateJS(st){
  const { G, C, HBAR, KG_TO_MEV } = getMetroConstants();
  const etaF = (q, k) => Math.pow(Math.PI**4 / (Math.PI**4 + (4 + k) * (q**4)), 0.25);
  const thetaF = ev => 5*ev + 2*Math.sqrt(ev) + 1;
  const apF = (ev, th) => Math.pow(ev, -11/6) * (1 - th * Math.sqrt(2*ev) * Math.pow((2*(1 - Math.sqrt(ev))) / (ev*(1 + Math.sqrt(ev))), 2)) - 1;
  const amF = (ev, th) => ev * (apF(ev, th) + 1) - 1;

  const { eps, k, P, Q, kap, x } = st;
  const aP = Math.PI * Q * (kap + combJS(P, 2)), aQ = Math.PI * Q * (Q*(k - 1) + combJS(P, 2));
  const Cterm = 2 * (eps * Math.cos(aP) * P + eps * Math.cos(aQ) * Q) * (k + kap - 1) / (k * (1 + kap));
  const qx = ((P - 2*x) * (1 - Q*kap*(2 - k)) + eps * (k - 1 - Q*(1 + kap)*(2 - k)) + Cterm) / 2;
  const q = Math.abs(qx);

  const e00 = etaF(1,0), e11 = etaF(1,1), e12 = etaF(1,2), th = thetaF(e00);
  const a1s = Math.sqrt(e11)*(1 - Math.sqrt(e11))/(1 + Math.sqrt(e11)), a2s = Math.sqrt(e12)*(1 - Math.sqrt(e12))/(1 + Math.sqrt(e12));
  const cst = 9 * th * (1 - a1s*a2s) / Math.pow(TWO_PI_JS, 5);
  const alpha = Math.sqrt(0.5 * (1 - Math.sqrt(1 - 4*cst*cst)));

  const ap = apF(e00, th), am = amF(e00, th);
  const mu = Math.pow(Math.PI, 0.25) * Math.pow(3*Math.PI*G*HBAR, 1/3) * Math.sqrt(HBAR / (3*C*G));
  const z = 1 << (k*k), I = [(3*z)>>1, 2*z - 1, 2*(z + (k%2 ? -1 : 1)), z - 1];
  const Hsum = I[0] + I[1] + I[2] + I[3], zf = Math.pow(2, k*k), u = TWO_PI_JS * Math.E;
  const e1k = etaF(1,k), eq1 = etaF(q,1), eqk = etaF(q,k), thq1 = thetaF(eq1);
  const I1 = Hsum + 0.5*zf*k*(k%2 ? -1 : 1), I2 = Hsum - 2*k - 1, D = (8/e00)*(1 - am/ap)*(1 - 0.75*e00);
  const N1 = 0.5*(1 + Math.sqrt(eqk)), N2 = 2/(3*eqk);
  const expo = (k - 1)*(1 - Math.PI*((1 - eqk)/(1 + Math.sqrt(eq1)))*(1 - u*(eq1/thq1)*(1 - am/ap)*Math.pow(1 - Math.sqrt(e00), 2))) -
    (4/(3*u)*Math.pow(1 - Math.sqrt(e00), 2)*((1.5*u*u/th)*(1 + Math.sqrt(eq1))/(1 - e00) - 1)*q);
  const N3 = Math.exp(expo)*(2/k), N4 = 4*(1 + q*(k - 1))/k;
  const N5 = D + k*(k - 1)*8*zf*I1*Math.pow(D*(1 - Math.sqrt(eqk))/(1 + Math.sqrt(eqk)), 2);
  const N6 = ((64*k*e00*I[3])/(u*th)*(1 - am/ap)*Math.pow((1 - Math.sqrt(e00))/(1 + Math.sqrt(e00)), 2) *
    (Math.sqrt(k)*(k*k - 1)*I1/Math.sqrt(e1k)*(q - (1 - q)*I2/(I[0]*Math.sqrt(e1k))) + ((k + 1)%2 ? -1 : 1)));
  const B = 3*Hsum/(k*k*(2*k - 1)), P2 = combJS(P, 2), P3 = combJS(P, 3), Q3 = combJS(Q, 3);
  const a1 = (1 + B + k*(Q*Q + 1)*Q3 - kap*((B - 1)*(2 - k) - 3*(P - Q)*(Hsum - 2*(1 + q)) + 1) -
    (1 - kap)*((2 - k)*(3*(2 - q)*P2 - Q*(3*(P + Q) + q)) + (k - 1)*(k*(P + 1)*P2 + (1 + (B/k)*(k + P - Q))*(1 - P2)*(1 - Q3) - q*(1 - q)*Q3)));
  const a2 = (B*(1 - Q3*(1 - P3)) + (6/k) - kap*(0.5*Q*(B - 7*k) - (3*q - 1)*(k - 1) + 0.5*(P - Q)*(4 + (B + 1)*(1 - q))) -
    (1 - kap)*((2 - k)*(P*(0.5*B + q + 2) - Q*(0.5*B + 1 - 4*(1 + 4*q))) + (k - 1)*(1 - Q3)*(0.25*(B - 2)*(1 + 1.5*(P - Q)) -
    0.5*B*(1 - q) - P2*((2 - eps*qx)*(0.5*(B + q - eps*qx) + 3*eps*qx) - 0.25*(B + 2)*(1 - q))) -
    P3*(2*(1 + eps*qx) + 0.5*(2 - q)*(3*(1 - q) + eps*qx - q) - 0.25*q*(1 - q)*(B - 4) - 0.25*(B - 2) + 0.5*B*(1 - q))));
  const y1 = (Math.sqrt(e00)/k)*(4*(2 - Math.sqrt(e00)) - Math.PI*Math.E*Math.sqrt(e00)*(1 - e00))*(k + Math.E*Math.sqrt(e00)*(k - 1)) + 5*(1 - q)*(4*B + P + Q)/(2*k + (k%2 ? -1 : 1));
  const y20 = (P - 1)*(P - 2)*(2/(k*k)*(Hsum + 2) + 0.5*(2 - k)/Math.PI);
  const y21 = P2*(1 - Q3)*(0.5*q*B*(B + 2*(P - Q)) + (k - 1)*(P*(P + 2)*B + (P + 1)**2 - q*(1 + eps*qx)*(k*(P*P + 1)*(B + 2) + 0.25*(P*P + P + 1)) - q*(1 - eps*qx)*(B + P*P + 1)));
  const y22 = ((P - Q)*(Hsum + 2) + P*(5*B*(1 + q)*Q + k*(k - 1)*(k*(P + Q)**2*(Hsum + 3*k + 1)*(1 - q) - 0.5*(B + 6*k))))*(1 - P2)*(1 - Q3);
  const y23 = P3*(2 - q)*Q*(eps*qx*(B + 2*Q + 1) + (0.5*q/k)*(1 - eps*qx)*(2*k + 1) + (1 - q)*(Q*Q + 2*B + 1));
  const Y = 0.5*(kap*y1 + (1 - kap)*(y20 + y21 + y22 + y23))/B, a3 = (4*B*Y/(Y + 1)) - (1/(B + 4));
  const g = I[0]**3 + I[1]**2 + I[2]*Math.exp(k - 1)/k + Math.exp((1 - 2*k)/3) - (k - 1)*Hsum;
  const A = 8*g*Hsum/(2 - k + 8*Hsum*(k - 1)), X = (2 - k)*(1 - Q - P2) + (a1 + (k**3)*(a2 + a3/(4*B))/(4*Hsum))/(4*B);
  const W = A*Math.exp(X)*Math.pow(1 - e00, Q*(1 - kap)*(2 - k)) + Math.SQRT2*(P - Q)*(1 - P2)*(1 - Q3)*Math.pow(1 - Math.sqrt(e00), 2);
  const K0 = Math.floor(Math.pow(W/N1, 1/3) + 1e-6), w1 = W - N1*(K0**3);
  const K1 = Math.floor(Math.sqrt(Math.max(0, w1/(N2*1.5))) + 1e-6), w2 = w1 - N2*1.5*(K1**2);
  let K2 = Math.floor(Math.max(0, w2/(N3*0.5)) + 1e-6), w3 = w2 - N3*0.5*K2, K3;
  if(w3 <= 0) K3 = Math.floor(N3*0.5*K2 + 1e-6);
  else if(w3 > 1){ K3 = Math.floor(-3*I[3]*Math.log(w3)/(2*k - 1) + 1e-6); K2 -= 1; K3 += Math.floor(N3*0.5*K2 + 1e-6); }
  else K3 = Math.floor(-3*I[3]*Math.log(w3)/(2*k - 1) + 1e-6);
  const n = [K0 - I[0], K1 - I[1], K2 - I[2], K3 - I[3]];
  const U = (P*P + 1.5*(P - Q) + P*(1 - q) + (1 - Q)*4*kap*B/(3 - 2*q) + (k - 1)*(P + 2*Q - (4*Math.PI/Math.pow(2,0.25))*(P - Q)*(1 - q)))*Math.pow(2, k + P + Q + kap)/(eqk*eqk);
  const phiVal = ((n[2]*n[2]*N4)/(1 + n[2]*n[2])*(n[3] + I[3])/Math.sqrt(1 + n[3]*n[3])*(Math.pow(2,0.25) - 4*B*U/W) -
    (P + 1)*Q3/alpha + P*(P - 2)**2*(I[1] - I[0])*Math.sqrt(e12)*(1 + kap*(1 - q)/(2*alpha*th))*((Math.PI/Math.E)**2));
  const Kv = (n[0]*(n[0] + 1))**2*N1 + n[1]*(2*n[1]*n[1] + 3*n[1] + 1)*N2 + n[2]*(n[2] + 1)*N3 + 4*n[3];
  const Sv = (I[0]*(I[0] + 1))**2*N1 + I[1]*(2*I[1]*I[1] + 3*I[1] + 1)*N2 + I[2]*(I[2] + 1)*N3 + 4*I[3];
  const Fv = 2*n[0]*I[0]*(1 + 3*(n[0] + I[0] + n[0]*I[0]) + 2*(n[0]*n[0] + I[0]*I[0]))*N1 + 6*n[1]*I[1]*(1 + n[1] + I[1])*N2 + 2*n[2]*I[2]*N3 + phiVal;
  const PHI = P*((P + Q)%2 ? -1 : 1)*(P + Q)*N5 + Q*(P + 1)*N6;
  return { mev: (mu*ap*(Kv + Sv + Fv + PHI) + 4*q*mu*am)*KG_TO_MEV, qx, n, aInv: 1/alpha };
}

function renderInstantJsAudit(){
  const { mode, G, C, M_PL } = getMetroConstants();
  const rows = CANONICAL_21.map(st => ({ ...st, ...calcCanonicalStateJS(st) }));
  const aInv = rows[0].aInv;
  const aPpm = Math.abs(aInv - 137.035999177) / 137.035999177 * 1e6;
  const M62 = 62 * 1.98847e30;
  const tEchoMs = ((3 * G * M62) / (4 * C**3)) * Math.log(M62 / M_PL) * 1e3;
  const frB = DATA?.panel_b?.frames?.[Math.min(pbState.frame, (DATA?.panel_b?.frames?.length||1)-1)];
  const frD = DATA?.panel_d?.frames?.[Math.min(pbState.frame, (DATA?.panel_d?.frames?.length||1)-1)];
  const tag = ok => ok ? '<span class="pass">[PASS]</span>' : '<span class="fail">[CHECK]</span>';
  const row = (l, v, ok) => `<div class="audit-line"><span>${l}</span><span>${v} ${ok!==undefined?tag(ok):""}</span></div>`;

  let p21 = `<table class="p21"><thead><tr><th>21 Canonical States (Click to Inspect in 3D)</th><th>DESY Ref</th><th>Calc [MeV]</th><th>Δ</th><th>Winding n</th><th>OK</th></tr></thead><tbody>`;
  for(const r of rows){
    const d = r.mev - r.ref, ok = Math.abs(d) < 0.05;
    p21 += `<tr class="p-row" onclick="stageParticle3D('${r.sym}')"><td><b>${r.sym}</b> (q=${r.qx})</td><td>${r.ref.toFixed(4)}</td><td>${r.mev.toFixed(4)}</td><td>${d>=0?"+":""}${d.toFixed(4)}</td><td>(${r.n.join(",")})</td><td>${tag(ok)}</td></tr>`;
  }
  p21 += `</tbody></table>`;

  $("auditJsBody").innerHTML = `
    <div class="tier-sec">
      <div class="tier-title"><span>Instant JS Verification · ${mode}</span>${tag(aPpm < 1 && rows.every(r => Math.abs(r.mev - r.ref) < 0.05))}</div>
      ${row("Secular α⁻¹ (CODATA 137.035999)", `${aInv.toFixed(8)} (${aPpm.toFixed(3)} ppm)`, aPpm < 1)}
      ${row("GW150914 Echo Delay Formula (62 M☉)", `${tEchoMs.toFixed(6)} ms`, Math.abs(tEchoMs - 20.965393) < 0.02)}
      ${row("Panel A · Fiedler λ₂ / Cutwidth", `${DATA?.panel_a?.lambda_2_fiedler?.toFixed(5) ?? "—"} / ${DATA?.panel_a?.cutwidth_fiedler ?? "—"}`)}
      ${row("Panel B · KKT ‖R_EL‖∞ (Active Frame)", frB ? `N=${frB.N} · ${frB.res_EL_inf.toExponential(2)}` : "—", frB ? frB.res_EL_inf < 1e-10 : undefined)}
      ${row("Panel C · DMRG Energy / Sweeps", DATA?.panel_c ? `${DATA.panel_c.energy.toFixed(6)} (${DATA.panel_c.sweeps} sw)` : "—")}
      ${row("Panel D · Sheaf-PEPS S_cut", frD ? `${frD.cut_entropy.toFixed(4)} (χ=${frD.chi})` : "—")}
    </div>
    <div class="tier-sec">
      <div class="tier-title"><span>Category C — 21-State Canonical DESY Regression</span>${tag(rows.every(r => Math.abs(r.mev - r.ref) < 0.05))}</div>
      ${p21}
    </div>`;
}

function setAuditTab(tab){
  $("auditJsBody").style.display = tab === "js" ? "block" : "none";
  $("audit83Body").style.display = tab === "83" ? "block" : "none";
  $("auditModalBody").style.display = tab === "py" ? "block" : "none";
  if(tab === "js") renderInstantJsAudit();
  if(tab === "83") render83StateTable($("search83")?.value || "");
}
$("btnTabAuditJs").onclick = () => setAuditTab("js");
$("btnTabAudit83").onclick = () => setAuditTab("83");
$("btnTabAuditPy").onclick = () => setAuditTab("py");

const MASTER_83_JS = [{"no": 1, "name": "nu_e (Electron Neutrino)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [-3, -3, -2, -1], "emg_mev": 2.003e-06, "pdg": "< 0.8 e-6", "rel": "Sub-eV Bound"}, {"no": 2, "name": "nu_mu (Muon Neutrino)", "k": 1, "P": 1, "Q": 1, "kap": 1, "C": 0, "qx": 0, "N_order": 0, "n": [-3, -3, -2, -1], "emg_mev": 0.011288, "pdg": "< 0.19", "rel": "Sub-MeV Bound"}, {"no": 3, "name": "nu_tau (Tau Neutrino)", "k": 1, "P": 2, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [-3, -3, -2, -1], "emg_mev": 0.001442, "pdg": "< 18.2", "rel": "Sub-MeV Bound"}, {"no": 4, "name": "nu_beta (Beta-Decay Neutrino)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [-3, -3, -2, -1], "emg_mev": 4.006e-06, "pdg": "Oscillating", "rel": "Mixed State"}, {"no": 5, "name": "e_0 (Neutral Base Lepton)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [0, 0, 0, 0], "emg_mev": 0.506883, "pdg": "Hypothesized", "rel": "Uncharged Base"}, {"no": 6, "name": "nu_P (Isoneutrino)", "k": 1, "P": 0, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [-3, -3, -2, -1], "emg_mev": 2.0299999999999996e-06, "pdg": "Oscillating", "rel": "Transfinite State"}, {"no": 7, "name": "e^- (Electron)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": -1, "N_order": 0, "n": [0, 0, 0, 0], "emg_mev": 0.5109991, "pdg": "0.51099895", "rel": "+0.000039%"}, {"no": 8, "name": "mu^- (Muon)", "k": 1, "P": 1, "Q": 1, "kap": 1, "C": 0, "qx": -1, "N_order": 0, "n": [11, 6, 11, 6], "emg_mev": 105.6586, "pdg": "105.658375", "rel": "+0.000218%"}, {"no": 9, "name": "tau^- (Tau Lepton)", "k": 1, "P": 1, "Q": 1, "kap": 1, "C": 0, "qx": -1, "N_order": 2, "n": [11, 6, 11, 6], "emg_mev": 1783.43, "pdg": "1776.86 \u00b1 0.12", "rel": "+0.369767%"}, {"no": 10, "name": "pi^0 (Neutral Pion)", "k": 1, "P": 2, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [12, 3, 6, 4], "emg_mev": 134.9616, "pdg": "134.9768 \u00b1 0.0005", "rel": "-0.011261%"}, {"no": 11, "name": "pi^pm (Charged Pion)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [12, 9, 2, 3], "emg_mev": 139.5659, "pdg": "139.57039 \u00b1 0.00018", "rel": "-0.003217%"}, {"no": 12, "name": "K^pm (Charged Kaon)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [17, 26, 30, 18], "emg_mev": 493.7991, "pdg": "493.677 \u00b1 0.016", "rel": "+0.024733%"}, {"no": 13, "name": "K^0 (Neutral Kaon)", "k": 1, "P": 1, "Q": 0, "kap": 1, "C": 1, "qx": 0, "N_order": 0, "n": [18, 5, 5, 2], "emg_mev": 497.7604, "pdg": "497.611 \u00b1 0.013", "rel": "+0.030023%"}, {"no": 14, "name": "eta (Eta Meson)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [18, 22, 17, 16], "emg_mev": 548.8123, "pdg": "547.862 \u00b1 0.017", "rel": "+0.173456%"}, {"no": 15, "name": "rho(770)^0 (Rho Vector)", "k": 1, "P": 2, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 2, "n": [13, 14, 8, 5], "emg_mev": 776.493, "pdg": "775.26 \u00b1 0.23", "rel": "+0.159043%"}, {"no": 16, "name": "rho(770)^pm (Rho Vector)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [13, 15, 7, 6], "emg_mev": 775.231, "pdg": "775.26 \u00b1 0.23", "rel": "-0.003740%"}, {"no": 17, "name": "omega(782) (Omega Vector)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 2, "n": [20, 14, 11, 8], "emg_mev": 782.371, "pdg": "782.66 \u00b1 0.13", "rel": "-0.036925%"}, {"no": 18, "name": "K^*(892)^pm (Vector Kaon)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [21, 15, 12, 6], "emg_mev": 892.916, "pdg": "891.67 \u00b1 0.26", "rel": "+0.139737%"}, {"no": 19, "name": "K^*(892)^0 (Vector Kaon)", "k": 1, "P": 1, "Q": 0, "kap": 1, "C": 1, "qx": 0, "N_order": 2, "n": [21, 16, 10, 8], "emg_mev": 891.394, "pdg": "895.55 \u00b1 0.20", "rel": "-0.464072%"}, {"no": 20, "name": "eta'(958) (Eta-Prime)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 6, "n": [22, 11, 8, 4], "emg_mev": 956.83, "pdg": "957.78 \u00b1 0.06", "rel": "-0.099187%"}, {"no": 21, "name": "f_0(980) (Scalar Meson)", "k": 1, "P": 2, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 9, "n": [22, 13, 7, 2], "emg_mev": 981.023, "pdg": "990.0 \u00b1 20.0", "rel": "-0.906767%"}, {"no": 22, "name": "phi(1020) (Phi Vector)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 12, "n": [23, 7, 10, 5], "emg_mev": 1019.537, "pdg": "1019.461 \u00b1 0.016", "rel": "+0.007454%"}, {"no": 23, "name": "h_1(1170) (Axial Vector)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 21, "n": [24, 18, 6, 3], "emg_mev": 1196.644, "pdg": "1166.0 \u00b1 6.0", "rel": "+2.628130%"}, {"no": 24, "name": "a_1(1260) (Axial Vector)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [25, 12, 8, 4], "emg_mev": 1267.802, "pdg": "1230.0 \u00b1 40.0", "rel": "+3.073333%"}, {"no": 25, "name": "f_2(1270) (Tensor Meson)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 36, "n": [25, 14, 5, 2], "emg_mev": 1282.662, "pdg": "1275.5 \u00b1 0.8", "rel": "+0.561505%"}, {"no": 26, "name": "K_1(1270) (Axial Kaon)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [25, 16, 4, 1], "emg_mev": 1350.302, "pdg": "1272.0 \u00b1 7.0", "rel": "+6.155817%"}, {"no": 27, "name": "pi(1300) (Radial Pion)", "k": 1, "P": 2, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 37, "n": [25, 18, 6, 3], "emg_mev": 1297.725, "pdg": "1300.0 \u00b1 100.0", "rel": "-0.175000%"}, {"no": 28, "name": "a_2(1320) (Tensor Meson)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [25, 21, 3, 2], "emg_mev": 1318.468, "pdg": "1318.2 \u00b1 0.6", "rel": "+0.020330%"}, {"no": 29, "name": "K^*(1410) (Vector Kaon)", "k": 1, "P": 1, "Q": 0, "kap": 1, "C": 1, "qx": 0, "N_order": 28, "n": [26, 12, 6, 2], "emg_mev": 1406.359, "pdg": "1414.0 \u00b1 15.0", "rel": "-0.540381%"}, {"no": 30, "name": "K_0^*(1430) (Scalar Kaon)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [26, 14, 5, 1], "emg_mev": 1419.573, "pdg": "1425.0 \u00b1 50.0", "rel": "-0.380842%"}, {"no": 31, "name": "eta(1440) (Pseudoscalar)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 57, "n": [26, 17, 3, 1], "emg_mev": 1447.565, "pdg": "1440.0 \u00b1 10.0", "rel": "+0.525347%"}, {"no": 32, "name": "f_0(1500) (Scalar Glueball)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 62, "n": [27, 8, 4, 2], "emg_mev": 1518.788, "pdg": "1506.0 \u00b1 6.0", "rel": "+0.849136%"}, {"no": 33, "name": "f_2'(1525) (Tensor Meson)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 71, "n": [27, 11, 2, 1], "emg_mev": 1534.019, "pdg": "1517.4 \u00b1 2.5", "rel": "+1.095228%"}, {"no": 34, "name": "pi(1580) (Pion Resonance)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [27, 18, 5, 2], "emg_mev": 1587.855, "pdg": "1580.0 \u00b1 40.0", "rel": "+0.497151%"}, {"no": 35, "name": "omega(1650) (Vector Meson)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 70, "n": [28, 9, 3, 2], "emg_mev": 1670.578, "pdg": "1670.0 \u00b1 30.0", "rel": "+0.034610%"}, {"no": 36, "name": "omega_3(1670) (Spin-3 Meson)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 84, "n": [28, 10, 2, 1], "emg_mev": 1671.906, "pdg": "1667.0 \u00b1 4.0", "rel": "+0.294301%"}, {"no": 37, "name": "pi_2(1670) (Tensor Pion)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [28, 12, 4, 1], "emg_mev": 1685.825, "pdg": "1672.2 \u00b1 3.0", "rel": "+0.814794%"}, {"no": 38, "name": "phi(1680) (Vector Meson)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 85, "n": [28, 14, 1, 0], "emg_mev": 1689.793, "pdg": "1680.0 \u00b1 20.0", "rel": "+0.582916%"}, {"no": 39, "name": "K_2(1770) (Tensor Kaon)", "k": 1, "P": 1, "Q": 0, "kap": 1, "C": 1, "qx": 0, "N_order": 76, "n": [29, 6, 3, 1], "emg_mev": 1779.314, "pdg": "1773.0 \u00b1 8.0", "rel": "+0.356119%"}, {"no": 40, "name": "K_3^*(1780) (Spin-3 Kaon)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [29, 7, 2, 0], "emg_mev": 1782.046, "pdg": "1779.0 \u00b1 8.0", "rel": "+0.171220%"}, {"no": 41, "name": "phi_3(1850) (Spin-3 Meson)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 108, "n": [29, 15, 2, 1], "emg_mev": 1858.039, "pdg": "1854.0 \u00b1 7.0", "rel": "+0.217853%"}, {"no": 42, "name": "D^0 (Charmed Meson)", "k": 1, "P": 1, "Q": 0, "kap": 1, "C": 1, "qx": 0, "N_order": 103, "n": [29, 17, 3, 2], "emg_mev": 1863.641, "pdg": "1864.84 \u00b1 0.05", "rel": "-0.064295%"}, {"no": 43, "name": "D^pm (Charmed Meson)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [29, 18, 2, 1], "emg_mev": 1869.265, "pdg": "1869.66 \u00b1 0.05", "rel": "-0.021126%"}, {"no": 44, "name": "D^*(2007)^0 (Vector Charmed)", "k": 1, "P": 1, "Q": 0, "kap": 1, "C": 1, "qx": 0, "N_order": 116, "n": [30, 8, 2, 1], "emg_mev": 2006.329, "pdg": "2006.85 \u00b1 0.05", "rel": "-0.025961%"}, {"no": 45, "name": "D^*(2010)^pm (Vector Charmed)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [30, 9, 1, 0], "emg_mev": 2008.041, "pdg": "2010.26 \u00b1 0.05", "rel": "-0.110383%"}, {"no": 46, "name": "f_4(2050) (Spin-4 Meson)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 130, "n": [30, 11, 2, 1], "emg_mev": 2024.828, "pdg": "2018.0 \u00b1 11.0", "rel": "+0.338354%"}, {"no": 47, "name": "eta_c(1S) (Pseudoscalar Charm)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 235, "n": [34, 9, 2, 1], "emg_mev": 2979.308, "pdg": "2984.3 \u00b1 0.6", "rel": "-0.167275%"}, {"no": 48, "name": "J/psi(1S) (Charmonium Ground)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 244, "n": [34, 15, 3, 2], "emg_mev": 3097.033, "pdg": "3096.900 \u00b1 0.006", "rel": "+0.004294%"}, {"no": 49, "name": "chi_{c0}(1P) (Scalar Charm)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 279, "n": [35, 12, 1, 0], "emg_mev": 3413.057, "pdg": "3414.71 \u00b1 0.30", "rel": "-0.048408%"}, {"no": 50, "name": "chi_{c1}(1P) (Axial Charm)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 285, "n": [35, 17, 2, 1], "emg_mev": 3510.516, "pdg": "3510.67 \u00b1 0.05", "rel": "-0.004386%"}, {"no": 51, "name": "chi_{c2}(1P) (Tensor Charm)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 287, "n": [35, 20, 1, 0], "emg_mev": 3549.922, "pdg": "3556.17 \u00b1 0.07", "rel": "-0.175694%"}, {"no": 52, "name": "psi(2S) (Radial Charmonium)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 307, "n": [36, 11, 2, 1], "emg_mev": 3686.592, "pdg": "3686.10 \u00b1 0.06", "rel": "+0.013347%"}, {"no": 53, "name": "psi(3770) (Vector Charm)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 317, "n": [36, 16, 1, 0], "emg_mev": 3774.142, "pdg": "3773.7 \u00b1 0.4", "rel": "+0.011712%"}, {"no": 54, "name": "psi(4040) (Excited Charm)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 333, "n": [37, 10, 2, 1], "emg_mev": 4039.635, "pdg": "4039.0 \u00b1 1.0", "rel": "+0.015721%"}, {"no": 55, "name": "psi(4160) (Excited Charm)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 355, "n": [37, 16, 1, 0], "emg_mev": 4153.663, "pdg": "4191.0 \u00b1 5.0", "rel": "-0.890885%"}, {"no": 56, "name": "psi(4415) (Excited Charm)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 373, "n": [38, 8, 2, 1], "emg_mev": 4414.214, "pdg": "4421.0 \u00b1 4.0", "rel": "-0.153494%"}, {"no": 57, "name": "B^pm (Bottom Meson)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [40, 18, 3, 1], "emg_mev": 5266.139, "pdg": "5279.34 \u00b1 0.12", "rel": "-0.250050%"}, {"no": 58, "name": "B^0 (Bottom Meson)", "k": 1, "P": 1, "Q": 0, "kap": 1, "C": 1, "qx": 0, "N_order": 591, "n": [40, 19, 2, 0], "emg_mev": 5275.751, "pdg": "5279.66 \u00b1 0.12", "rel": "-0.074038%"}, {"no": 59, "name": "Upsilon(1S) (Bottomonium Ground)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 814, "n": [48, 12, 2, 1], "emg_mev": 9468.845, "pdg": "9460.30 \u00b1 0.26", "rel": "+0.090324%"}, {"no": 60, "name": "Upsilon(2S) (Radial Bottomonium)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 838, "n": [49, 14, 1, 0], "emg_mev": 10024.11, "pdg": "10023.26 \u00b1 0.31", "rel": "+0.008480%"}, {"no": 61, "name": "Upsilon(3S) (Radial Bottomonium)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 845, "n": [50, 7, 2, 1], "emg_mev": 10254.49, "pdg": "10355.2 \u00b1 0.5", "rel": "-0.972554%"}, {"no": 62, "name": "p^+ (Proton)", "k": 2, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 1, "N_order": 0, "n": [0, 0, 0, 0], "emg_mev": 938.2719, "pdg": "938.272088", "rel": "-0.000019%"}, {"no": 63, "name": "n^0 (Neutron)", "k": 2, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [0, 0, -2, 17], "emg_mev": 939.5653, "pdg": "939.565420", "rel": "-0.000013%"}, {"no": 64, "name": "Delta(1232)^{++} (Delta Resonance)", "k": 2, "P": 3, "Q": 3, "kap": 0, "C": 0, "qx": 2, "N_order": 0, "n": [2, 1, 5, 1], "emg_mev": 1230.878, "pdg": "1232.0 \u00b1 2.0", "rel": "-0.091071%"}, {"no": 65, "name": "Delta(1232)^+ (Delta Resonance)", "k": 2, "P": 3, "Q": 3, "kap": 0, "C": 0, "qx": 1, "N_order": 0, "n": [2, -1, -22, -4], "emg_mev": 1230.183, "pdg": "1232.0 \u00b1 2.0", "rel": "-0.147483%"}, {"no": 66, "name": "Delta(1232)^0 (Delta Resonance)", "k": 2, "P": 3, "Q": 3, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [2, -2, 0, -9], "emg_mev": 1231.233, "pdg": "1232.0 \u00b1 2.0", "rel": "-0.062256%"}, {"no": 67, "name": "Delta(1232)^- (Delta Resonance)", "k": 2, "P": 3, "Q": 3, "kap": 0, "C": 0, "qx": -1, "N_order": 0, "n": [2, -1, -1, -9], "emg_mev": 1235.966, "pdg": "1232.0 \u00b1 2.0", "rel": "+0.321915%"}, {"no": 68, "name": "Lambda^0 (Lambda Hyperon)", "k": 2, "P": 0, "Q": 1, "kap": 0, "C": -1, "qx": 0, "N_order": 0, "n": [1, 3, 0, -11], "emg_mev": 1115.609, "pdg": "1115.683 \u00b1 0.006", "rel": "-0.006633%"}, {"no": 69, "name": "Sigma^+ (Sigma Hyperon)", "k": 2, "P": 2, "Q": 1, "kap": 0, "C": -1, "qx": 1, "N_order": 0, "n": [2, -7, -12, 9], "emg_mev": 1188.702, "pdg": "1189.37 \u00b1 0.07", "rel": "-0.056164%"}, {"no": 70, "name": "Sigma^0 (Sigma Hyperon)", "k": 2, "P": 2, "Q": 1, "kap": 0, "C": -1, "qx": 0, "N_order": 0, "n": [2, -7, -14, -2], "emg_mev": 1192.61, "pdg": "1192.642 \u00b1 0.024", "rel": "-0.002683%"}, {"no": 71, "name": "Sigma^- (Sigma Hyperon)", "k": 2, "P": 2, "Q": 1, "kap": 0, "C": -1, "qx": -1, "N_order": 0, "n": [2, -6, -5, -5], "emg_mev": 1196.144, "pdg": "1197.449 \u00b1 0.030", "rel": "-0.108982%"}, {"no": 72, "name": "Xi^0 (Cascade Hyperon)", "k": 2, "P": 1, "Q": 1, "kap": 1, "C": -2, "qx": 0, "N_order": 0, "n": [2, 6, -1, 6], "emg_mev": 1314.692, "pdg": "1314.86 \u00b1 0.20", "rel": "-0.012777%"}, {"no": 73, "name": "Xi^- (Cascade Hyperon)", "k": 2, "P": 1, "Q": 1, "kap": 1, "C": -2, "qx": -1, "N_order": 0, "n": [2, 7, -17, 1], "emg_mev": 1320.811, "pdg": "1321.71 \u00b1 0.07", "rel": "-0.068018%"}, {"no": 74, "name": "Omega^- (Omega Hyperon)", "k": 2, "P": 0, "Q": 3, "kap": 0, "C": -3, "qx": -1, "N_order": 0, "n": [4, 4, -2, 15], "emg_mev": 1670.891, "pdg": "1672.45 \u00b1 0.29", "rel": "-0.093217%"}, {"no": 75, "name": "Sigma(1385)^+ (Sigma Resonance)", "k": 2, "P": 2, "Q": 1, "kap": 0, "C": -1, "qx": 1, "N_order": 2, "n": [3, -10, -19, -9], "emg_mev": 1381.95, "pdg": "1382.80 \u00b1 0.35", "rel": "-0.061469%"}, {"no": 76, "name": "Sigma(1385)^0 (Sigma Resonance)", "k": 2, "P": 2, "Q": 1, "kap": 0, "C": -1, "qx": 0, "N_order": 2, "n": [3, -10, -20, -10], "emg_mev": 1381.446, "pdg": "1383.7 \u00b1 1.0", "rel": "-0.162896%"}, {"no": 77, "name": "Sigma(1385)^- (Sigma Resonance)", "k": 2, "P": 2, "Q": 1, "kap": 0, "C": -1, "qx": -1, "N_order": 2, "n": [3, -9, -17, -8], "emg_mev": 1387.391, "pdg": "1387.2 \u00b1 0.5", "rel": "+0.013768%"}, {"no": 78, "name": "Lambda(1405) (Chiral Lambda)", "k": 2, "P": 0, "Q": 1, "kap": 0, "C": -1, "qx": 0, "N_order": 3, "n": [3, -9, -22, -12], "emg_mev": 1404.871, "pdg": "1405.1 \u00b1 4.0", "rel": "-0.016300%"}, {"no": 79, "name": "Lambda(1520) (Spin-3/2 Lambda)", "k": 2, "P": 0, "Q": 1, "kap": 0, "C": -1, "qx": 0, "N_order": 4, "n": [4, -16, -25, -13], "emg_mev": 1523.089, "pdg": "1519.5 \u00b1 1.0", "rel": "+0.236196%"}, {"no": 80, "name": "Xi(1530)^0 (Cascade Resonance)", "k": 2, "P": 1, "Q": 1, "kap": 1, "C": -2, "qx": 0, "N_order": 2, "n": [4, -15, -22, -11], "emg_mev": 1531.807, "pdg": "1531.80 \u00b1 0.32", "rel": "+0.000456%"}, {"no": 81, "name": "W^pm (Charged Weak Boson)", "k": 1, "P": 1, "Q": 1, "kap": 0, "C": 0, "qx": 0, "N_order": 0, "n": [75, 126, 94, 47], "emg_mev": 80385.12, "pdg": "80377 \u00b1 12", "rel": "+0.010102%"}, {"no": 82, "name": "Z^0 (Neutral Weak Boson)", "k": 1, "P": 2, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 8091, "n": [75, 95, 119, 75], "emg_mev": 91187.62, "pdg": "91187.6 \u00b1 2.1", "rel": "+0.000022%"}, {"no": 83, "name": "H^0 (Higgs Scalar Singlet)", "k": 1, "P": 0, "Q": 0, "kap": 0, "C": 0, "qx": 0, "N_order": 11420, "n": [82, 69, 15, 14], "emg_mev": 125250.01, "pdg": "125250 \u00b1 170", "rel": "+0.000004%"}];

function render83StateTable(filterText=""){
  const q = String(filterText || "").toLowerCase();
  const rows = MASTER_83_JS.filter(r => !q || r.name.toLowerCase().includes(q) || String(r.no) === q);
  let h = `<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">
    <input type="text" id="search83" placeholder="Filter 83 states (e.g. Higgs, J/psi, Omega, Delta, nu_e)..." value="${filterText.replace(/"/g,'&quot;')}" oninput="render83StateTable(this.value)" style="max-width:340px"/>
    <span style="color:var(--mut);font-size:8.5px">Showing ${rows.length} / 83 states (Metron-Physics.tex Table A.2)</span>
  </div>`;
  h += `<table class="p21"><thead><tr><th>#</th><th>State</th><th>Bracket [k P Q κ] C (q)</th><th>Winding n</th><th>EMG [MeV]</th><th>PDG Ref</th><th>Rel Err</th></tr></thead><tbody>`;
  for(const r of rows){
    h += `<tr class="p-row" onclick="stage83In3D(${r.no})">
      <td>${r.no}</td><td><b>${r.name}</b></td>
      <td>[${r.k} ${r.P} ${r.Q} ${r.kap}] ${r.C} (${r.qx})${r.N_order ? ' N='+r.N_order : ''}</td>
      <td>(${r.n.join(",")})</td>
      <td>${r.emg_mev < 0.01 ? r.emg_mev.toExponential(3) : r.emg_mev.toFixed(4)}</td>
      <td>${r.pdg}</td><td>${r.rel}</td></tr>`;
  }
  h += `</tbody></table>`;
  $("audit83Body").innerHTML = h;
}

function stage83In3D(no){
  const st = MASTER_83_JS.find(r => r.no === no);
  if(!st) return;
  closeAuditModal(); toggleMobileHud(false);
  switchTopTab("3d");
  set3DMode(st.qx !== 0 ? "d" : "c");
  const P = Math.max(1, Math.min(5, st.P || 1)), Q = Math.max(1, Math.min(7, st.Q || 3));
  $("sKnotP").value = P; $("sKnotQ").value = Q;
  $("vKnotP").textContent = P; $("vKnotQ").textContent = Q;
  rebuildKnot3D(P, Q);
  $("m3State").textContent = `${st.name} (q=${st.qx})`;
  $("m3Mass").textContent = `${st.emg_mev < 0.01 ? st.emg_mev.toExponential(3) : st.emg_mev.toFixed(4)} MeV`;
  toast(`3D Staged #${st.no} ${st.name}`);
}

$("btnExtTheory").onclick = async () => {
  openAuditModal();
  setAuditTab("py");
  $("auditModalBody").textContent = "Running Extended Theory Suite (Modules 11–15: Forman-Ricci, Spectral Zeta, KKT Virial, Deflated DMRG, 83-State, Horizonless Core, Cosmogenesis, H8/M12, BEC/Binet)…\n";
  lastAuditText = "";
  const rawJson = await runJob("extended-theory-ch1-14", `
import contextlib, io, json
_buf = io.StringIO()
with contextlib.redirect_stdout(_buf), contextlib.redirect_stderr(_buf):
    session = emg.UnifiedAuditSession()
    res = emg.run_extended_theory_suite(session=session)
json.dumps({"stdout": _buf.getvalue(), "claims": res["claims"], "summary": res["claims_summary"]}, default=str)
`);
  if(rawJson){
    try{
      const parsed = JSON.parse(String(rawJson));
      lastAuditText = parsed.stdout || "(completed)";
      $("auditModalBody").textContent = lastAuditText;
      const existing = Array.isArray(DATA.claims) ? DATA.claims.filter(c => !/^MOD1[1-5]\./.test(String(c.claim_id))) : [];
      DATA.claims = existing.concat(parsed.claims || []);
      updateMetrics();
      toast(`Modules 11–15 complete (${(parsed.claims||[]).length} claims passed)`);
    }catch(e){
      lastAuditText = String(rawJson);
      $("auditModalBody").textContent = lastAuditText;
    }
  }
};

$("btnAudit").disabled = false;
$("btnAudit").onclick = () => { openAuditModal(); setAuditTab(lastAuditText ? "py" : "js"); };
$("metroMode").onchange = () => {
  toast("Metrology → " + $("metroMode").value);
  if($("auditModal").classList.contains("open")) renderInstantJsAudit();
  if(inited3D && (mode3D === "d" || mode3D === "c")) select3DParticle(sym3D);
};


let baselineData = null;
let selectedHodgeVertex = null, selectedPepsEdge = null, selectedPepsNode = null;
let auditClaimFilter = "all";
let clipPlane3D = null, raycaster3D = null, mouse3D = null;

function togglePinBaseline(){
  const btn = $("btnPinBaseline");
  if(baselineData){
    baselineData = null;
    btn.classList.remove("on");
    btn.textContent = "Pin Baseline";
    toast("Cleared pinned baseline overlay");
  } else {
    baselineData = JSON.parse(JSON.stringify(DATA));
    btn.classList.add("on");
    btn.textContent = "Unpin Baseline";
    toast("Pinned current trajectories as dashed baseline");
  }
  renderAll();
}

function applySolverPreset(kind){
  if(kind === "fast"){
    $("nLadder").value = "12,16,24"; $("outLadder").textContent = "12,16,24";
    $("paramG0").value = "1.0"; $("outG0").textContent = "1.0";
    $("paramLCore").value = "0.15"; $("outLCore").textContent = "0.15";
    $("dmrgSweeps").value = "1"; $("outSweeps").textContent = "1";
    $("paramChiDmrg").value = "8"; $("outChiDmrg").textContent = "8";
    $("paramKinetic").checked = false;
    $("paramChiPeps").value = "4"; $("outChiPeps").textContent = "4";
    $("paramPepsSteps").value = "3"; $("outPepsSteps").textContent = "3";
    toast("Preset: Fast Preview (N=12,16,24)");
  } else if(kind === "hiladder"){
    $("nLadder").value = "24,48,72,96"; $("outLadder").textContent = "24,48,72,96";
    $("paramG0").value = "1.4"; $("outG0").textContent = "1.4";
    $("paramLCore").value = "0.10"; $("outLCore").textContent = "0.10";
    $("dmrgSweeps").value = "2"; $("outSweeps").textContent = "2";
    $("paramChiDmrg").value = "8"; $("outChiDmrg").textContent = "8";
    $("paramKinetic").checked = false;
    $("paramChiPeps").value = "4"; $("outChiPeps").textContent = "4";
    $("paramPepsSteps").value = "4"; $("outPepsSteps").textContent = "4";
    toast("Preset: High-Res KKT Ladder (24..96)");
  } else if(kind === "quantum"){
    $("nLadder").value = "16,24,32"; $("outLadder").textContent = "16,24,32";
    $("paramG0").value = "1.2"; $("outG0").textContent = "1.2";
    $("paramLCore").value = "0.15"; $("outLCore").textContent = "0.15";
    $("dmrgSweeps").value = "4"; $("outSweeps").textContent = "4";
    $("paramChiDmrg").value = "12"; $("outChiDmrg").textContent = "12";
    $("paramKinetic").checked = true;
    $("paramChiPeps").value = "6"; $("outChiPeps").textContent = "6";
    $("paramPepsSteps").value = "5"; $("outPepsSteps").textContent = "5";
    toast("Preset: Entangled Quantum Chain (Kinetic ON)");
  }
  syncUrlHash();
  if(workerReady && !running) $("btnViz").click();
}

function syncUrlHash(){
  try{
    const p = new URLSearchParams();
    p.set("view", activeView);
    p.set("mode", mode3D);
    p.set("state", sym3D);
    p.set("metro", $("metroMode")?.value || "MODERN_CODATA_BENCHMARK");
    p.set("ladder", $("nLadder")?.value || "12,16,24");
    p.set("g0", $("paramG0")?.value || "1.0");
    p.set("lcore", $("paramLCore")?.value || "0.15");
    p.set("sw", $("dmrgSweeps")?.value || "1");
    p.set("chid", $("paramChiDmrg")?.value || "8");
    p.set("kin", $("paramKinetic")?.checked ? "1" : "0");
    p.set("chip", $("paramChiPeps")?.value || "4");
    p.set("psteps", $("paramPepsSteps")?.value || "3");
    history.replaceState(null, "", "#" + p.toString());
  }catch(_){}
}

function applyUrlHash(){
  try{
    const raw = (location.hash || "").replace(/^#/, "");
    if(!raw) return;
    const p = new URLSearchParams(raw);
    if(p.get("metro") && $("metroMode")) $("metroMode").value = p.get("metro");
    if(p.get("ladder")){ $("nLadder").value = p.get("ladder"); $("outLadder").textContent = p.get("ladder"); }
    if(p.get("g0")){ $("paramG0").value = p.get("g0"); $("outG0").textContent = Number(p.get("g0")).toFixed(1); }
    if(p.get("lcore")){ $("paramLCore").value = p.get("lcore"); $("outLCore").textContent = Number(p.get("lcore")).toFixed(2); }
    if(p.get("sw")){ $("dmrgSweeps").value = p.get("sw"); $("outSweeps").textContent = p.get("sw"); }
    if(p.get("chid")){ $("paramChiDmrg").value = p.get("chid"); $("outChiDmrg").textContent = p.get("chid"); }
    if(p.get("kin")) $("paramKinetic").checked = (p.get("kin") === "1");
    if(p.get("chip")){ $("paramChiPeps").value = p.get("chip"); $("outChiPeps").textContent = p.get("chip"); }
    if(p.get("psteps")){ $("paramPepsSteps").value = p.get("psteps"); $("outPepsSteps").textContent = p.get("psteps"); }
    if(p.get("state")) sym3D = p.get("state");
    if(p.get("mode")) mode3D = p.get("mode");
    if(p.get("view") === "3d") switchTopTab("3d");
    else if(p.get("view") === "log") switchTopTab("log");
  }catch(_){}
}

function copyShareUrl(){
  syncUrlHash();
  const url = location.href;
  if(navigator.clipboard?.writeText){
    navigator.clipboard.writeText(url).then(() => toast("Copied deep link")).catch(() => toast(url));
  } else {
    toast(url);
  }
}

function updateSel3DBanner(){
  const b = $("sel3dBanner"), t = $("sel3dText");
  if(!b || !t) return;
  const parts = [];
  if(selectedHodgeVertex !== null) parts.push("Hodge V#" + selectedHodgeVertex);
  if(selectedPepsNode !== null) parts.push("PEPS Node #" + selectedPepsNode);
  if(selectedPepsEdge !== null) parts.push("Simplex Cut #" + selectedPepsEdge);
  if(parts.length){
    t.textContent = "Pinned Selection: " + parts.join(" · ");
    b.classList.add("show");
  } else {
    b.classList.remove("show");
  }
}

function clearSelectionSync(){
  selectedHodgeVertex = null;
  selectedPepsEdge = null;
  selectedPepsNode = null;
  updateSel3DBanner();
  if(inited3D) sync3DFromData();
  renderAll();
}

function setAuditClaimFilter(filter, btn){
  auditClaimFilter = filter;
  document.querySelectorAll("#auditFilterBar .af-btn").forEach(b => b.classList.toggle("on", b === btn));
  renderClaimSummary(DATA?.claims);
  renderInstantJsAudit();
  if(lastAuditText){
    const lines = lastAuditText.split("\n");
    if(filter === "all") $("auditModalBody").textContent = lastAuditText;
    else if(filter === "attention") $("auditModalBody").textContent = lines.filter(l => l.indexOf("[FAIL]") >= 0 || l.indexOf("[CHECK]") >= 0 || l.indexOf("OUT_OF_TOLERANCE") >= 0 || l.startsWith("---") || l.startsWith("===")).join("\n");
    else $("auditModalBody").textContent = lines.filter(l => l.indexOf("[PASS]") >= 0 || l.indexOf("PASSED") >= 0 || l.indexOf("PROVED") >= 0 || l.startsWith("---") || l.startsWith("===")).join("\n");
  }
}

function copyAuditMarkdown(){
  const { mode } = getMetroConstants();
  const rows = CANONICAL_21.map(st => ({ ...st, ...calcCanonicalStateJS(st) }));
  let md = `# EMG Metronic Lab — 7-Tier Verification Summary (${mode})\n\n`;
  md += `- **Secular α⁻¹:** ${rows[0].aInv.toFixed(8)} (CODATA 137.035999177)\n`;
  if(DATA?.panel_a) md += `- **Panel A Fiedler λ₂:** ${DATA.panel_a.lambda_2_fiedler.toFixed(6)} | Cutwidth: ${DATA.panel_a.cutwidth_fiedler}\n`;
  if(DATA?.panel_c) md += `- **Panel C DMRG Energy:** ${DATA.panel_c.energy.toFixed(8)} (${DATA.panel_c.sweeps} sweeps)\n`;
  md += `\n| State | q | DESY Ref [MeV] | Calc [MeV] | Δ [MeV] | Winding n |\n|---|---:|---:|---:|---:|---|\n`;
  for(const r of rows){
    md += `| ${r.sym} | ${r.qx} | ${r.ref.toFixed(4)} | ${r.mev.toFixed(4)} | ${(r.mev - r.ref).toFixed(4)} | (${r.n.join(",")}) |\n`;
  }
  if(navigator.clipboard?.writeText){
    navigator.clipboard.writeText(md).then(() => toast("Copied Markdown audit report")).catch(() => toast("Clipboard blocked"));
  }
}

function updateSlice3D(val){
  const v = +val;
  if(!inited3D || !renderer || !clipPlane3D) return;
  if(v >= 35){
    // Keep local clipping enabled for floor-intersecting decorative rings.
    renderer.localClippingEnabled = true;
    clipPlane3D.constant = 3.5;
    if(window.solitonSliceUniform) window.solitonSliceUniform.value = 99.0;
    $("vSliceY").textContent = "Off";
  } else {
    renderer.localClippingEnabled = true;
    clipPlane3D.constant = v / 10;
    if(window.solitonSliceUniform) window.solitonSliceUniform.value = v / 10;
    $("vSliceY").textContent = "y ≤ " + (v/10).toFixed(1);
  }
}

