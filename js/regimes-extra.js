function resetNewRegime3D(){
  const sL = _newRegimeState.l;
  if(!sL.pos){ sL.pos = new Float32Array(sL.n * 3); sL.vel = new Float32Array(sL.n * 3); sL.mag = new Float32Array(sL.n * 3); }
  for(let i = 0; i < sL.n; i++){
    const a = (i * 2.39996) % (Math.PI * 2), r = 0.4 + 2.4 * ((i / sL.n) ** 0.6), y = ((i % 19) - 9) * 0.16;
    sL.pos[i*3] = Math.cos(a) * r; sL.pos[i*3+1] = y; sL.pos[i*3+2] = Math.sin(a) * r;
    sL.vel[i*3] = -Math.sin(a) * 0.9; sL.vel[i*3+1] = 0.1 * Math.cos(i); sL.vel[i*3+2] = Math.cos(a) * 0.9;
    sL.mag[i*3] = 0.2 * Math.cos(a); sL.mag[i*3+1] = 0.8; sL.mag[i*3+2] = 0.2 * Math.sin(a);
  }
  const sW = _newRegimeState.w;
  if(!sW.ampRe){ sW.ampRe = new Float64Array(sW.n * 4); sW.ampIm = new Float64Array(sW.n * 4); }
  sW.ampRe.fill(0); sW.ampIm.fill(0);
  let norm = 0;
  for(let i = 0; i < sW.n; i++){
    const x = (i / (sW.n - 1)) * 6.0 - 3.0;
    const env = Math.exp(-0.5 * ((x + 1.4) / 0.55) ** 2) * Math.cos(2.6 * x);
    sW.ampRe[i * 4 + 0] = env;
    sW.ampRe[i * 4 + 2] = 0.35 * env;
    norm += env * env * (1 + 0.35 * 0.35);
  }
  const invN = 1 / Math.sqrt(Math.max(1e-9, norm));
  for(let k = 0; k < sW.n * 4; k++){ sW.ampRe[k] *= invN; sW.ampIm[k] *= invN; }

  const sV = _newRegimeState.v, totV = sV.nx * sV.nv;
  if(!sV.f){ sV.f = new Float64Array(totV); sV.fNext = new Float64Array(totV); }
  for(let iv = 0; iv < sV.nv; iv++){
    const v = -3.0 + (6.0 * iv) / (sV.nv - 1);
    for(let ix = 0; ix < sV.nx; ix++){
      const x = -3.0 + (6.0 * ix) / (sV.nx - 1);
      const beam1 = Math.exp(-0.5 * ((v - 1.35) / 0.55) ** 2);
      const beam2 = Math.exp(-0.5 * ((v + 1.35) / 0.55) ** 2);
      sV.f[iv * sV.nx + ix] = 0.5 * (beam1 + beam2) * (1.0 + 0.18 * Math.cos(1.1 * x));
    }
  }

  const sY = _newRegimeState.y, m3 = sY.n ** 3;
  if(!sY.spinX){ sY.spinX = new Float32Array(m3); sY.spinY = new Float32Array(m3); sY.spinZ = new Float32Array(m3); }
  let idx = 0;
  for(let iz = 0; iz < sY.n; iz++) for(let iy = 0; iy < sY.n; iy++) for(let ix = 0; ix < sY.n; ix++){
    const x = -2.2 + (4.4 * ix) / (sY.n - 1), y = -1.6 + (3.2 * iy) / (sY.n - 1), z = -2.2 + (4.4 * iz) / (sY.n - 1);
    const rho = Math.hypot(x, z), th = Math.atan2(z, x), twist = 2.4 * Math.exp(-(rho * rho + y * y) / 2.2);
    const sx = Math.sin(twist) * Math.cos(th + y), sy = Math.cos(twist), sz = Math.sin(twist) * Math.sin(th + y);
    const len = Math.hypot(sx, sy, sz) || 1;
    sY.spinX[idx] = sx / len; sY.spinY[idx] = sy / len; sY.spinZ[idx] = sz / len; idx++;
  }
}

function initNewRegimes3D(){
  if(gHallMhd) return;
  resetNewRegime3D();
  gHallMhd = new THREE.Group(); gDiracSpinor = new THREE.Group(); gVlasov2D2V = new THREE.Group(); gHopfion3D = new THREE.Group();
  gHallMhd.visible = gDiracSpinor.visible = gVlasov2D2V.visible = gHopfion3D.visible = false;
  scene.add(gHallMhd, gDiracSpinor, gVlasov2D2V, gHopfion3D);

  const sL = _newRegimeState.l;
  const geoL = new THREE.BufferGeometry();
  geoL.setAttribute("position", new THREE.BufferAttribute(sL.pos, 3));
  const colL = new Float32Array(sL.n * 3);
  for(let i = 0; i < sL.n; i++){ colL[i*3] = 0.22; colL[i*3+1] = 0.82; colL[i*3+2] = 0.98; }
  geoL.setAttribute("color", new THREE.BufferAttribute(colL, 3));
  _newRegimePtsL = new THREE.Points(geoL, new THREE.PointsMaterial({ size: 0.11, vertexColors: true, transparent: true, opacity: 0.9 }));
  gHallMhd.add(_newRegimePtsL, new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.TorusGeometry(1.75, 0.75, 10, 28)), new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22 })));

  const sW = _newRegimeState.w, posW = new Float32Array(sW.n * 3), colW = new Float32Array(sW.n * 3);
  for(let i = 0; i < sW.n; i++){ posW[i*3] = (i / (sW.n - 1)) * 6.0 - 3.0; colW[i*3] = 0.65; colW[i*3+1] = 0.55; colW[i*3+2] = 0.98; }
  const geoW = new THREE.BufferGeometry();
  geoW.setAttribute("position", new THREE.BufferAttribute(posW, 3)); geoW.setAttribute("color", new THREE.BufferAttribute(colW, 3));
  _newRegimePtsW = new THREE.Points(geoW, new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, opacity: 0.92 }));
  gDiracSpinor.add(_newRegimePtsW, new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.2, 2.2), new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.16, wireframe: true })));

  const sV = _newRegimeState.v, totV = sV.nx * sV.nv, posV = new Float32Array(totV * 3), colV = new Float32Array(totV * 3);
  let kV = 0;
  for(let iv = 0; iv < sV.nv; iv++) for(let ix = 0; ix < sV.nx; ix++){
    posV[kV*3] = -3.0 + (6.0 * ix) / (sV.nx - 1); posV[kV*3+2] = -3.0 + (6.0 * iv) / (sV.nv - 1);
    colV[kV*3] = 0.18; colV[kV*3+1] = 0.83; colV[kV*3+2] = 0.75; kV++;
  }
  const geoV = new THREE.BufferGeometry();
  geoV.setAttribute("position", new THREE.BufferAttribute(posV, 3)); geoV.setAttribute("color", new THREE.BufferAttribute(colV, 3));
  _newRegimePtsV = new THREE.Points(geoV, new THREE.PointsMaterial({ size: 0.14, vertexColors: true, transparent: true, opacity: 0.9 }));
  gVlasov2D2V.add(_newRegimePtsV);

  const sY = _newRegimeState.y, m3 = sY.n ** 3, posY = new Float32Array(m3 * 3), colY = new Float32Array(m3 * 3);
  let kY = 0;
  for(let iz = 0; iz < sY.n; iz++) for(let iy = 0; iy < sY.n; iy++) for(let ix = 0; ix < sY.n; ix++){
    posY[kY*3] = -2.2 + (4.4 * ix) / (sY.n - 1); posY[kY*3+1] = -1.6 + (3.2 * iy) / (sY.n - 1); posY[kY*3+2] = -2.2 + (4.4 * iz) / (sY.n - 1);
    colY[kY*3] = 0.98; colY[kY*3+1] = 0.75; colY[kY*3+2] = 0.14; kY++;
  }
  const geoY = new THREE.BufferGeometry();
  geoY.setAttribute("position", new THREE.BufferAttribute(posY, 3)); geoY.setAttribute("color", new THREE.BufferAttribute(colY, 3));
  _newRegimePtsY = new THREE.Points(geoY, new THREE.PointsMaterial({ size: 0.15, vertexColors: true, transparent: true, opacity: 0.92 }));
  gHopfion3D.add(_newRegimePtsY, new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.36, 14, 36), new THREE.MeshBasicMaterial({ color: 0xfbbf24, wireframe: true, transparent: true, opacity: 0.25 })));
}

function updateNewRegime3D(){
  const p1 = +($("sNewP1")?.value || 0.65), p2 = +($("sNewP2")?.value || 1.20);
  if($("vNewP1")) $("vNewP1").textContent = p1.toFixed(2);
  if($("vNewP2")) $("vNewP2").textContent = p2.toFixed(2);
  if(mode3D === "l"){ $("hdrNewRegime").textContent = "Hall-MHD Turbulence (d_i, Drive)"; $("lblNewP1").textContent = "Hall Scale d_i"; $("lblNewP2").textContent = "MHD Stir Drive"; }
  else if(mode3D === "w"){ $("hdrNewRegime").textContent = "Dirac Bispinor & Klein Barrier"; $("lblNewP1").textContent = "Rest Mass m*"; $("lblNewP2").textContent = "Barrier Height V₀"; }
  else if(mode3D === "v"){ $("hdrNewRegime").textContent = "Vlasov–Poisson Phase Space"; $("lblNewP1").textContent = "Two-Stream Drift v_b"; $("lblNewP2").textContent = "Wave Perturb ε"; }
  else if(mode3D === "y"){ $("hdrNewRegime").textContent = "Hopfion LLG + DMI Texture"; $("lblNewP1").textContent = "DMI Coupling D/J"; $("lblNewP2").textContent = "Spin Torque β"; }
}

function stepAndRenderNewRegimes3D(dt, elapsed, boost){
  if(!gHallMhd) initNewRegimes3D();
  const p1 = +($("sNewP1")?.value || 0.65), p2 = +($("sNewP2")?.value || 1.20), hdt = Math.min(dt, 0.025);
  if(mode3D === "l"){
    const s = _newRegimeState.l, pos = s.pos, vel = s.vel, mag = s.mag, col = _newRegimePtsL.geometry.attributes.color.array;
    for(let i = 0; i < s.n; i++){
      const o = i * 3, x = pos[o], y = pos[o+1], z = pos[o+2];
      const hallAx = p1 * 0.6 * (mag[o+1] * Math.cos(z + elapsed) - mag[o+2] * Math.sin(x));
      const hallAz = p1 * 0.6 * (mag[o] * Math.sin(y) - mag[o+1] * Math.cos(x + elapsed));
      vel[o] += hdt * (-0.35 * x + hallAx + 0.15 * p2 * Math.sin(y * 1.7 + elapsed));
      vel[o+2] += hdt * (-0.35 * z + hallAz + 0.15 * p2 * Math.cos(x * 1.7 - elapsed));
      vel[o+1] += hdt * (-0.45 * y + 0.12 * Math.sin(x + z + elapsed * 1.4));
      pos[o] = Math.max(-3.0, Math.min(3.0, pos[o] + vel[o] * hdt * boost));
      pos[o+1] = Math.max(-2.2, Math.min(2.2, pos[o+1] + vel[o+1] * hdt * boost));
      pos[o+2] = Math.max(-3.0, Math.min(3.0, pos[o+2] + vel[o+2] * hdt * boost));
      const spd = Math.min(1, Math.hypot(vel[o], vel[o+1], vel[o+2]) * 0.65);
      col[o] = 0.18 + 0.78 * spd; col[o+1] = 0.78 - 0.35 * spd; col[o+2] = 0.98 - 0.55 * spd;
    }
    _newRegimePtsL.geometry.attributes.position.needsUpdate = true;
    _newRegimePtsL.geometry.attributes.color.needsUpdate = true;
    if(fp3Frame % 8 === 0) renderChart3D("line", { labels: ["k1","k2","k3","k4","k5","k6"], datasets: [{ label: `Hall-MHD d_i=${p1.toFixed(2)}`, data: [1.0, 0.72*p1+0.2, 0.51*p1+0.12, 0.36*p1+0.07, 0.25*p1+0.04, 0.18*p1+0.02], borderColor: "#38bdf8", pointRadius: 0 }] });
  } else if(mode3D === "w"){
    const s = _newRegimeState.w, n = s.n, dx = 6.0 / (n - 1), pos = _newRegimePtsW.geometry.attributes.position.array, col = _newRegimePtsW.geometry.attributes.color.array;
    const re = s.ampRe, im = s.ampIm, nextRe = new Float64Array(n * 4), nextIm = new Float64Array(n * 4);
    for(let i = 1; i < n - 1; i++){
      const x = -3.0 + i * dx, V = p2 / (1 + Math.exp(-4.5 * (x - 0.2)));
      for(let c = 0; c < 4; c++){
        const idx = i * 4 + c, lapRe = (re[(i+1)*4+c] - 2*re[idx] + re[(i-1)*4+c]) / (dx*dx), lapIm = (im[(i+1)*4+c] - 2*im[idx] + im[(i-1)*4+c]) / (dx*dx);
        const hRe = -0.5 * lapRe + (p1 * p1 + V) * re[idx], hIm = -0.5 * lapIm + (p1 * p1 + V) * im[idx];
        nextRe[idx] = re[idx] + hdt * hIm * boost; nextIm[idx] = im[idx] - hdt * hRe * boost;
      }
    }
    re.set(nextRe); im.set(nextIm);
    for(let i = 0; i < n; i++){
      let dens = 0, transDens = 0;
      for(let c = 0; c < 4; c++){ const idx = i * 4 + c, p2v = re[idx]*re[idx] + im[idx]*im[idx]; dens += p2v; if(c >= 2) transDens += p2v; }
      pos[i*3 + 1] = Math.min(2.2, dens * 3.4);
      const ratio = transDens / Math.max(1e-7, dens);
      col[i*3] = 0.22 + 0.73 * ratio; col[i*3+1] = 0.78 - 0.35 * ratio; col[i*3+2] = 0.98 - 0.25 * ratio;
    }
    _newRegimePtsW.geometry.attributes.position.needsUpdate = true;
    _newRegimePtsW.geometry.attributes.color.needsUpdate = true;
  } else if(mode3D === "v"){
    const s = _newRegimeState.v, nx = s.nx, nv = s.nv, pos = _newRegimePtsV.geometry.attributes.position.array, col = _newRegimePtsV.geometry.attributes.color.array;
    for(let iv = 0; iv < nv; iv++){
      const v = -3.0 + (6.0 * iv) / (nv - 1), shiftX = v * hdt * 0.45;
      for(let ix = 0; ix < nx; ix++){
        const x = -3.0 + (6.0 * ix) / (nx - 1), u = (x - shiftX + 3.0) * (nx - 1) / 6.0, i0 = Math.max(0, Math.min(nx - 2, Math.floor(u))), frac = Math.max(0, Math.min(1, u - i0));
        const fAdv = s.f[iv * nx + i0] * (1 - frac) + s.f[iv * nx + i0 + 1] * frac;
        const vort = 0.22 * p2 * Math.sin(1.2 * x + elapsed * 1.5) * Math.exp(-0.4 * (v - p1) ** 2);
        const val = Math.max(0, fAdv + vort); s.fNext[iv * nx + ix] = val;
        const kIdx = iv * nx + ix; pos[kIdx*3 + 1] = -1.2 + Math.min(2.6, val * 2.4);
        const q = Math.min(1, val * 1.6); col[kIdx*3] = 0.18 + 0.78 * q; col[kIdx*3+1] = 0.84 - 0.45 * q; col[kIdx*3+2] = 0.78;
      }
    }
    s.f.set(s.fNext);
    _newRegimePtsV.geometry.attributes.position.needsUpdate = true;
    _newRegimePtsV.geometry.attributes.color.needsUpdate = true;
  } else if(mode3D === "y"){
    const s = _newRegimeState.y, n = s.n, n2 = n * n, pos = _newRegimePtsY.geometry.attributes.position.array, col = _newRegimePtsY.geometry.attributes.color.array;
    for(let iz = 1; iz < n - 1; iz++) for(let iy = 1; iy < n - 1; iy++) for(let ix = 1; ix < n - 1; ix++){
      const i = iz * n2 + iy * n + ix;
      const lx = s.spinX[i-1] + s.spinX[i+1] + s.spinX[i-n] + s.spinX[i+n] + s.spinX[i-n2] + s.spinX[i+n2] - 6 * s.spinX[i];
      const ly = s.spinY[i-1] + s.spinY[i+1] + s.spinY[i-n] + s.spinY[i+n] + s.spinY[i-n2] + s.spinY[i+n2] - 6 * s.spinY[i];
      const lz = s.spinZ[i-1] + s.spinZ[i+1] + s.spinZ[i-n] + s.spinZ[i+n] + s.spinZ[i-n2] + s.spinZ[i+n2] - 6 * s.spinZ[i];
      const dmiX = p1 * 0.45 * (s.spinY[i] * Math.cos(elapsed) - s.spinZ[i] * Math.sin(elapsed));
      const dmiY = p1 * 0.45 * (s.spinZ[i] * Math.sin(elapsed) - s.spinX[i] * Math.cos(elapsed));
      const nxV = s.spinX[i] + hdt * (lx + dmiX + p2 * 0.2 * s.spinY[i]);
      const nyV = s.spinY[i] + hdt * (ly + dmiY - p2 * 0.2 * s.spinX[i]);
      const nzV = s.spinZ[i] + hdt * (lz + 0.35 * Math.sin(elapsed));
      const invL = 1 / (Math.hypot(nxV, nyV, nzV) || 1);
      s.spinX[i] = nxV * invL; s.spinY[i] = nyV * invL; s.spinZ[i] = nzV * invL;
      pos[i*3] = (-2.2 + 4.4 * ix / (n - 1)) + 0.14 * s.spinX[i];
      pos[i*3+1] = (-1.6 + 3.2 * iy / (n - 1)) + 0.14 * s.spinY[i];
      pos[i*3+2] = (-2.2 + 4.4 * iz / (n - 1)) + 0.14 * s.spinZ[i];
      col[i*3] = 0.5 + 0.5 * s.spinX[i]; col[i*3+1] = 0.5 + 0.5 * s.spinY[i]; col[i*3+2] = 0.5 + 0.5 * s.spinZ[i];
    }
    _newRegimePtsY.geometry.attributes.position.needsUpdate = true;
    _newRegimePtsY.geometry.attributes.color.needsUpdate = true;
  }
}

const MODE3D_NOTES = {
  d: ['Cat C · Charged Soliton', '4 counter-rotating simplicial shells (<b>d_s &isin; {4,3,2,1}</b>), Clifford (P,Q) torus knot, K&#8323; quark triad, and radial electric field spines.'],
  c: ['Cat C · Neutral Soliton', 'Neutral 4-zone hadronic soliton without external Coulomb field. Click any of the <b>21 DESY states</b> to reshape the knot!'],
  b: ['Cat A · Massless Photon', 'Orthogonal E/B wave ribbons with ghost-free Gaussian propagator <b>D(k&sup2;) = e<sup>&minus;&tau;k&sup2;</sup>/k&sup2;</b>.'],
  a: ['Cat B/D/F · Regular BH', 'Hayward/Dymnikova regular bowl (<i>K(0) &lt; &infin;</i>), photon sphere <b>r_ps</b>, EHT shadow <b>3&radic;3 r_s</b>, and animated ringdown echo.'],
  s: ['Cat B · KKT-Newton Funnel', 'Exact constrained radial minimizer <b>&phi;(r)</b> driven live by Panel B frame scrubber &amp; solver ladder.'],
  h: ['Cat A · 16V Hodge Complex', '16-vertex simplicial complex driven by Panel A verifying <b>B&#8321;B&#8322; &equiv; 0</b> with cyan/red Fiedler coloring and gold snake path.'],
  k: ['Cat D · Kontrabarie & EFT', 'Whispering-gallery Poynting helix with live <b>Dim-8 EFT suppression (&omega;/&omega;_Pl)&sup2;</b> &mdash; DC &omega;=0 yields <b>f_conv &equiv; 0</b>.'],
  m: ['Ch. 11 · Galactic BEC Halo', 'Proca mesofield BEC solitonic core flattening the NFW cusp and producing flat rotation curves <b>v_flat</b>.'],
  g: ['Cat G · Sheaf-PEPS & MERA', '3D tetrahedral Sheaf-PEPS driven live by Panel D Schmidt spectra + rotating isometric Radial MERA rings (<b>&Delta;_kin=2.0</b>).'],
  f: ['Main · Field ↔ Particle Dynamics', 'Continuous/discretized 3D field with discrete particles sampling local gradients, interacting with one another, and optionally feeding source terms back into the field.'],
  l: ['New · 3D Hall-MHD Turbulence', 'D3Q19-inspired Hall-MHD plasma flow with whistler dispersion <b>(d_i)</b> and magnetic stirring inside a toroidal confinement chamber.'],
  w: ['New · Relativistic Dirac Bispinor', '4-component Dirac spinor split-step evolution across a Klein potential step barrier <b>V₀</b>, tracking spinor components and tunneling.'],
  v: ['New · 2D+2V Vlasov–Poisson', 'Semi-Lagrangian phase-space distribution <b>f(x, v_x, t)</b> resolving two-stream instability and phase-space vortex filamentation.'],
  y: ['New · 3D Magnetic Hopfion LLG', '3D unit-magnetization texture under Landau–Lifshitz–Gilbert + Dzyaloshinskii–Moriya interaction <b>(D/J)</b> and spin-orbit torque.']
};

function mkGlowTex(rgb){
  const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d");
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.3, `rgba(${rgb},0.7)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}

function exportTelemetryCsv(){
  if(!fp3Hist.labels.length){
    toast("No telemetry samples recorded yet");
    return;
  }
  const rows = ["time_s,field_rms,mean_speed,hodge_exact,hodge_coexact,hodge_harmonic"];
  for(let i = 0; i < fp3Hist.labels.length; i++){
    rows.push([fp3Hist.labels[i], fp3Hist.energy[i], fp3Hist.speed[i], fp3Hist.exact[i], fp3Hist.coexact[i], fp3Hist.harmonic[i]].join(","));
  }
  downloadBlob(new Blob([rows.join("\n") + "\n"], { type: "text/csv;charset=utf-8" }), `emg-telemetry-${fp3Preset}.csv`);
  toast(`Exported ${fp3Hist.labels.length} telemetry rows (.csv)`);
}
function renderChart3D(type, data, options){
  if(typeof Chart === "undefined") return;
  const ctx = $("chart3d").getContext("2d");
  Chart.defaults.color = isLightTheme() ? "#334155" : "#94a3b8";
  Chart.defaults.font.family = "ui-monospace, monospace";
  Chart.defaults.font.size = 9;
  if(chart3dInst && chart3dInst.config.type === type){
    chart3dInst.data.labels = data.labels || [];
    chart3dInst.data.datasets = data.datasets || [];
    if(options && options.scales) Object.assign(chart3dInst.options.scales, options.scales);
    chart3dInst.update("none");
    return;
  }
  if(chart3dInst) chart3dInst.destroy();
  chart3dInst = new Chart(ctx, { type, data, options: Object.assign({ responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { boxWidth: 10, padding: 6 } } } }, options) });
}

let elapsed3D = 0;
