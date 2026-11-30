// Extended Physics Regimes (l = Hall-MHD, w = Dirac Spinor, v = Vlasov-Poisson, y = Hopfion LLG)
let _mhdStreamLines = null, _mhdFluxCage = null;
let _diracRibbonUp = null, _diracRibbonDn = null, _diracHelixLine = null, _diracBarrierMesh = null;
let _vlasovSurface = null, _vlasovERibbon = null;
let _hopfionCones = null, _hopfionFibers = null, _hopfionRefTorus = null;
const _hopfUp = typeof THREE !== "undefined" ? new THREE.Vector3(0, 1, 0) : null, _hopfDir = typeof THREE !== "undefined" ? new THREE.Vector3() : null, _hopfQuat = typeof THREE !== "undefined" ? new THREE.Quaternion() : null;
const _hopfMat4 = typeof THREE !== "undefined" ? new THREE.Matrix4() : null, _hopfPos = typeof THREE !== "undefined" ? new THREE.Vector3() : null, _hopfScale = typeof THREE !== "undefined" ? new THREE.Vector3() : null, _hopfCol = typeof THREE !== "undefined" ? new THREE.Color() : null;

function _regFft1D(re, im, invert = false){
  if(typeof fp3Fft1D === "function") return fp3Fft1D(re, im, invert);
  const n = re.length;
  for(let i = 1, j = 0; i < n; i++){
    let bit = n >> 1;
    for(; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if(i < j){
      const tr = re[i]; re[i] = re[j]; re[j] = tr;
      const ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
  }
  for(let len = 2; len <= n; len <<= 1){
    const ang = ((invert ? 2 : -2) * Math.PI) / len, wRe = Math.cos(ang), wIm = Math.sin(ang), half = len >> 1;
    for(let i = 0; i < n; i += len){
      let curRe = 1.0, curIm = 0.0;
      for(let j = 0; j < half; j++){
        const i0 = i + j, i1 = i0 + half, uRe = re[i0], uIm = im[i0];
        const vRe = re[i1] * curRe - im[i1] * curIm, vIm = re[i1] * curIm + im[i1] * curRe;
        re[i0] = uRe + vRe; im[i0] = uIm + vIm;
        re[i1] = uRe - vRe; im[i1] = uIm - vIm;
        const nxtRe = curRe * wRe - curIm * wIm; curIm = curRe * wIm + curIm * wRe; curRe = nxtRe;
      }
    }
  }
  if(invert){ const invN = 1.0 / n; for(let i = 0; i < n; i++){ re[i] *= invN; im[i] *= invN; } }
}

function _initDiracPacket(sW, p1 = 0.65){
  const n = sW.n, c = 1.1, M = Math.max(0.05, p1) * c * c, k0 = 3.2, x0 = -1.65, sig = 0.42;
  const E0 = Math.sqrt(c * c * k0 * k0 + M * M), ratio = (c * k0) / (E0 + M);
  sW.ampRe.fill(0); sW.ampIm.fill(0);
  let norm = 0;
  for(let i = 0; i < n; i++){
    const x = -3.2 + (6.4 * i) / n;
    const env = Math.exp(-0.5 * ((x - x0) / sig) ** 2);
    const ph = k0 * x, cP = Math.cos(ph), sP = Math.sin(ph);
    sW.ampRe[i*4 + 0] = env * cP;
    sW.ampIm[i*4 + 0] = env * sP;
    sW.ampRe[i*4 + 2] = env * ratio * cP;
    sW.ampIm[i*4 + 2] = env * ratio * sP;
    norm += env * env * (1 + ratio * ratio);
  }
  const dx = 6.4 / n, invN = 1 / Math.sqrt(Math.max(1e-12, norm * dx));
  for(let k = 0; k < n * 4; k++){ sW.ampRe[k] *= invN; sW.ampIm[k] *= invN; }
  sW.t = 0;
}

function resetNewRegime3D(){
  const p1 = +($("sNewP1")?.value || 0.65), p2 = +($("sNewP2")?.value || 1.20);
  // l: 3D Hall-MHD 12^3 grid + Lagrangian plasma tracers
  const sL = _newRegimeState.l, gn = sL.gn, gn2 = gn * gn, gN3 = gn * gn * gn;
  sL.n = window.emgQualityTier === "low" ? 480 : 900;
  if(!sL.pos || sL.pos.length !== sL.n * 3){
    sL.pos = new Float32Array(sL.n * 3); sL.vel = new Float32Array(sL.n * 3); sL.mag = new Float32Array(sL.n * 3);
  }
  if(!sL.gVx){
    ["gVx","gVy","gVz","gBx","gBy","gBz","gJx","gJy","gJz","eX","eY","eZ","nVx","nVy","nVz","nBx","nBy","nBz","divB"]
      .forEach(k => { sL[k] = new Float32Array(gN3); });
  }
  const TWO_PI = Math.PI * 2;
  for(let iz = 0; iz < gn; iz++) for(let iy = 0; iy < gn; iy++) for(let ix = 0; ix < gn; ix++){
    const id = iz * gn2 + iy * gn + ix;
    const tx = (TWO_PI * ix) / gn, ty = (TWO_PI * iy) / gn, tz = (TWO_PI * iz) / gn;
    sL.gBx[id] = 0.65 * Math.sin(tz) + 0.45 * Math.cos(ty) + 0.25 * Math.sin(tx) * Math.cos(ty);
    sL.gBy[id] = 0.65 * Math.sin(tx) + 0.45 * Math.cos(tz) - 0.25 * Math.cos(tx) * Math.sin(ty);
    sL.gBz[id] = 0.65 * Math.sin(ty) + 0.45 * Math.cos(tx) + 0.18 * Math.cos(tz);
    sL.gVx[id] = -0.35 * Math.sin(tx) * Math.cos(ty) + 0.28 * Math.sin(tz);
    sL.gVy[id] = 0.35 * Math.cos(tx) * Math.sin(ty) + 0.28 * Math.cos(tx);
    sL.gVz[id] = 0.25 * Math.sin(ty);
  }
  for(let i = 0; i < sL.n; i++){
    const a = (i * 2.3999632) % TWO_PI, th = (i * 1.6180339 * TWO_PI) % TWO_PI;
    const minor = 0.12 + 0.64 * Math.sqrt((i + 0.5) / sL.n), Rmaj = 1.75 + minor * Math.cos(th);
    sL.pos[i*3] = Math.cos(a) * Rmaj; sL.pos[i*3+1] = minor * Math.sin(th); sL.pos[i*3+2] = Math.sin(a) * Rmaj;
    sL.vel[i*3] = -Math.sin(a) * 0.6; sL.vel[i*3+1] = 0; sL.vel[i*3+2] = Math.cos(a) * 0.6;
  }
  sL.t = 0;

  // w: 4-Component Relativistic Dirac Bispinor (N = 128)
  const sW = _newRegimeState.w;
  if(!sW.ampRe || sW.ampRe.length !== sW.n * 4){
    sW.ampRe = new Float64Array(sW.n * 4); sW.ampIm = new Float64Array(sW.n * 4);
    sW.cRe = Array.from({length: 4}, () => new Float64Array(sW.n));
    sW.cIm = Array.from({length: 4}, () => new Float64Array(sW.n));
  }
  _initDiracPacket(sW, mode3D === "w" ? p1 : 0.65);

  // v: Symplectic Semi-Lagrangian Vlasov-Poisson (64 x 64)
  const sV = _newRegimeState.v, totV = sV.nx * sV.nv;
  if(!sV.f || sV.f.length !== totV){
    sV.f = new Float64Array(totV); sV.fNext = new Float64Array(totV); sV.fTmp = new Float64Array(totV);
    sV.rho = new Float64Array(sV.nx); sV.eField = new Float64Array(sV.nx); sV.phi = new Float64Array(sV.nx);
    sV.rRe = new Float64Array(sV.nx); sV.rIm = new Float64Array(sV.nx);
    sV.eRe = new Float64Array(sV.nx); sV.eIm = new Float64Array(sV.nx);
    sV.pRe = new Float64Array(sV.nx); sV.pIm = new Float64Array(sV.nx);
  }
  const vb = 0.6 + 1.1 * (mode3D === "v" ? p1 : 0.65), sigV = 0.48, epsV = 0.08 + 0.14 * (mode3D === "v" ? p2 : 1.20);
  const dvV = 6.8 / (sV.nv - 1);
  let meanMass = 0;
  for(let iv = 0; iv < sV.nv; iv++){
    const v = -3.4 + iv * dvV;
    const beam = 0.5 * (Math.exp(-0.5 * ((v - vb) / sigV) ** 2) + Math.exp(-0.5 * ((v + vb) / sigV) ** 2));
    for(let ix = 0; ix < sV.nx; ix++){
      const x = -Math.PI + (TWO_PI * ix) / sV.nx;
      const val = beam * (1.0 + epsV * Math.cos(x) + 0.04 * epsV * Math.cos(2.0 * x));
      sV.f[iv * sV.nx + ix] = val;
      meanMass += val * dvV;
    }
  }
  meanMass /= sV.nx;
  const invMass = 1 / Math.max(1e-9, meanMass);
  for(let i = 0; i < totV; i++) sV.f[i] *= invMass;
  sV.histT.length = 0; sV.histE.length = 0; sV.histS.length = 0; sV.t = 0;

  // y: Exact Q_H = 1 Stereographic Hopfion on 18^3 Lattice
  const sY = _newRegimeState.y, nY = sY.n, m3 = nY * nY * nY;
  if(!sY.spinX || sY.spinX.length !== m3){
    sY.spinX = new Float32Array(m3); sY.spinY = new Float32Array(m3); sY.spinZ = new Float32Array(m3);
    sY.nX = new Float32Array(m3); sY.nY = new Float32Array(m3); sY.nZ = new Float32Array(m3);
  }
  let idx = 0;
  for(let iz = 0; iz < nY; iz++) for(let iy = 0; iy < nY; iy++) for(let ix = 0; ix < nY; ix++){
    const x = (-2.2 + (4.4 * ix) / (nY - 1)) / 1.05;
    const y = (-1.8 + (3.6 * iy) / (nY - 1)) / 0.85;
    const z = (-2.2 + (4.4 * iz) / (nY - 1)) / 1.05;
    const r = Math.hypot(x, y, z);
    const eta = Math.PI * Math.exp(-0.55 * r * r);
    const c = Math.cos(eta), s = r > 1e-6 ? Math.sin(eta) / r : 0.0;
    const z1r = x * s, z1i = z * s, z2r = c, z2i = y * s;
    const mx = 2.0 * (z1r * z2r + z1i * z2i);
    const my = (z2r * z2r + z2i * z2i) - (z1r * z1r + z1i * z1i);
    const mz = 2.0 * (z1i * z2r - z1r * z2i);
    const len = Math.hypot(mx, my, mz) || 1;
    sY.spinX[idx] = mx / len; sY.spinY[idx] = my / len; sY.spinZ[idx] = mz / len;
    idx++;
  }
  sY.t = 0;
}

function initNewRegimes3D(){
  if(gHallMhd) return;
  resetNewRegime3D();
  gHallMhd = new THREE.Group(); gDiracSpinor = new THREE.Group(); gVlasov2D2V = new THREE.Group(); gHopfion3D = new THREE.Group();
  gHallMhd.visible = gDiracSpinor.visible = gVlasov2D2V.visible = gHopfion3D.visible = false;
  scene.add(gHallMhd, gDiracSpinor, gVlasov2D2V, gHopfion3D);

  // Regime l: Hall-MHD Particles + Live B-Field Streamlines + Helical Flux Cage
  const sL = _newRegimeState.l;
  const geoL = new THREE.BufferGeometry();
  geoL.setAttribute("position", new THREE.BufferAttribute(sL.pos, 3));
  const colL = new Float32Array(sL.n * 3);
  for(let i = 0; i < sL.n; i++){ colL[i*3] = 0.22; colL[i*3+1] = 0.82; colL[i*3+2] = 0.98; }
  geoL.setAttribute("color", new THREE.BufferAttribute(colL, 3));
  _newRegimePtsL = new THREE.Points(geoL, new THREE.PointsMaterial({
    size: 0.16, map: mkGlowTex("180,235,255"), vertexColors: true, transparent: true, opacity: 0.92,
    blending: THREE.AdditiveBlending, depthWrite: false
  }));
  _mhdStreamLines = new THREE.LineSegments(
    (() => {
      const g = new THREE.BufferGeometry();
      const segs = 10 * 28;
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(segs * 6), 3));
      g.setAttribute("aFlow", new THREE.BufferAttribute(new Float32Array(segs * 2), 1));
      return g;
    })(),
    new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uDi: { value: 0.65 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aFlow; varying float vFlow; void main(){ vFlow = aFlow; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime, uDi; varying float vFlow; void main(){
        float p = pow(0.5 + 0.5 * sin(vFlow * 18.0 - uTime * (3.2 + 2.5 * uDi)), 4.0);
        vec3 col = mix(vec3(0.14, 0.72, 1.0), vec3(0.99, 0.78, 0.25), p);
        gl_FragColor = vec4(col, 0.22 + 0.70 * p);
      }`
    })
  );
  _mhdFluxCage = new THREE.Mesh(
    new THREE.TorusGeometry(1.75, 0.78, 24, 64),
    new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; varying vec3 vNormalV, vViewDir; void main(){
        vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal); vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vNormalV, vViewDir; void main(){
        float fres = pow(1.0 - abs(dot(normalize(vNormalV), normalize(vViewDir))), 2.2);
        float twist = smoothstep(0.055, 0.0, abs(fract(vUv.x * 16.0 - vUv.y * 5.0 - uTime * 0.18) - 0.5));
        float pol = smoothstep(0.04, 0.0, abs(fract(vUv.y * 8.0) - 0.5)) * 0.4;
        vec3 col = mix(vec3(0.12, 0.58, 0.96), vec3(0.45, 0.92, 1.0), twist);
        gl_FragColor = vec4(col, clamp(0.03 + 0.16 * fres + 0.22 * twist + 0.10 * pol, 0.0, 0.45));
      }`
    })
  );
  _mhdFluxCage.rotation.x = Math.PI * 0.5;
  gHallMhd.add(_newRegimePtsL, _mhdStreamLines, _mhdFluxCage);

  // Regime w: Upper + Lower Spinor Ribbons, 3D Complex Phase Curve, Refractive Klein Barrier
  const sW = _newRegimeState.w;
  const mkRibbon = (colHex) => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(sW.n * 2 * 3), uvs = new Float32Array(sW.n * 2 * 2), idx = [];
    for(let i = 0; i < sW.n; i++){
      const x = -3.2 + (6.4 * i) / (sW.n - 1);
      pos[i*6+0] = x; pos[i*6+1] = -0.9; pos[i*6+2] = 0;
      pos[i*6+3] = x; pos[i*6+4] = -0.9; pos[i*6+5] = 0;
      uvs[i*4+0] = i / (sW.n - 1); uvs[i*4+1] = 0;
      uvs[i*4+2] = i / (sW.n - 1); uvs[i*4+3] = 1;
      if(i < sW.n - 1){
        const a = i*2, b = a+1, c = a+2, d = a+3;
        idx.push(a, c, b, b, c, d);
      }
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    g.setIndex(idx);
    return new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(colHex) }, uGlow: { value: 1.0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uGlow; varying vec2 vUv; void main(){
        float crest = pow(vUv.y, 1.8);
        vec3 col = mix(uColor * 0.65, vec3(1.0), crest * 0.45) * uGlow;
        gl_FragColor = vec4(col, clamp(0.10 + 0.78 * vUv.y, 0.0, 0.94));
      }`
    }));
  };
  _diracRibbonUp = mkRibbon(0x22d3ee); _diracRibbonUp.position.z = -0.14;
  _diracRibbonDn = mkRibbon(0xf43f5e); _diracRibbonDn.position.z = 0.22;
  const hGeo = new THREE.BufferGeometry();
  hGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(sW.n * 3), 3));
  _diracHelixLine = new THREE.Line(hGeo, new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.92 }));
  _diracBarrierMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.30, 1.0, 2.2),
    new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uKlein: { value: 0.4 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `varying vec3 vNormalV, vViewDir, vLocal; void main(){
        vLocal = position; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal); vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
      fragmentShader: `uniform float uTime, uKlein; varying vec3 vNormalV, vViewDir, vLocal; void main(){
        float fres = pow(1.0 - abs(dot(normalize(vNormalV), normalize(vViewDir))), 2.2);
        float scan = smoothstep(0.05, 0.0, abs(fract(vLocal.y * 5.0 - uTime * 0.8) - 0.5)) * 0.25;
        vec3 cSub = vec3(0.22, 0.74, 0.97), cKlein = vec3(0.96, 0.24, 0.42);
        vec3 col = mix(cSub, cKlein, uKlein) * (0.55 + 0.85 * fres + scan);
        gl_FragColor = vec4(col, clamp(0.10 + 0.42 * fres + scan * 0.4, 0.0, 0.72));
      }`
    })
  );
  _diracBarrierMesh.position.set(0.80, 0.25, 0);
  const posW = new Float32Array(sW.n * 3), colW = new Float32Array(sW.n * 3);
  for(let i = 0; i < sW.n; i++){ posW[i*3] = -3.2 + (6.4 * i) / (sW.n - 1); colW[i*3] = 0.22; colW[i*3+1] = 0.88; colW[i*3+2] = 0.98; }
  const geoW = new THREE.BufferGeometry(); geoW.setAttribute("position", new THREE.BufferAttribute(posW, 3)); geoW.setAttribute("color", new THREE.BufferAttribute(colW, 3));
  _newRegimePtsW = new THREE.Points(geoW, new THREE.PointsMaterial({ size: 0.08, vertexColors: true, transparent: true, opacity: 0.55 }));
  gDiracSpinor.add(_diracBarrierMesh, _diracRibbonUp, _diracRibbonDn, _diracHelixLine, _newRegimePtsW);

  // Regime v: 64x64 Lit 3D Phase-Space Sheet + E(x) Field Ribbon
  const sV = _newRegimeState.v, nxV = sV.nx, nvV = sV.nv, totV = nxV * nvV;
  const vGeo = new THREE.PlaneGeometry(5.8, 5.8, nxV - 1, nvV - 1);
  vGeo.rotateX(-Math.PI * 0.5);
  vGeo.setAttribute("aDens", new THREE.BufferAttribute(new Float32Array(totV), 1));
  _vlasovSurface = new THREE.Mesh(vGeo, new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    transparent: true, side: THREE.DoubleSide,
    vertexShader: `attribute float aDens; varying float vDens; varying vec3 vNormalV, vViewDir; void main(){
      vDens = aDens; vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vNormalV = normalize(normalMatrix * normal); vViewDir = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
    fragmentShader: `varying float vDens; varying vec3 vNormalV, vViewDir; void main(){
      vec3 N = normalize(vNormalV), V = normalize(vViewDir);
      vec3 L = normalize(vec3(0.45, 0.85, 0.55));
      float diff = 0.42 + 0.58 * max(0.0, dot(N, L));
      float fres = pow(1.0 - abs(dot(N, V)), 2.2);
      float spec = pow(max(0.0, dot(N, normalize(L + V))), 28.0);
      float q = clamp(vDens, 0.0, 1.0);
      vec3 col = mix(vec3(0.04, 0.14, 0.34), vec3(0.11, 0.72, 0.82), smoothstep(0.02, 0.40, q));
      col = mix(col, vec3(0.98, 0.74, 0.18), smoothstep(0.38, 0.78, q));
      col = mix(col, vec3(1.00, 0.96, 0.86), smoothstep(0.75, 1.0, q));
      float contour = smoothstep(0.045, 0.0, abs(fract(q * 7.0) - 0.5)) * 0.32;
      col = col * diff + vec3(0.35, 0.88, 1.0) * fres * 0.35 + vec3(1.0) * (spec * 0.45 + contour);
      gl_FragColor = vec4(col, clamp(0.28 + 0.68 * smoothstep(0.01, 0.25, q) + fres * 0.15, 0.0, 0.96));
    }`
  }));
  const eGeo = new THREE.BufferGeometry();
  eGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array((nxV - 1) * 2 * 3), 3));
  _vlasovERibbon = new THREE.LineSegments(eGeo, new THREE.LineBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.9 }));
  const posV = new Float32Array(totV * 3), colV = new Float32Array(totV * 3);
  for(let iv = 0; iv < nvV; iv++) for(let ix = 0; ix < nxV; ix++){
    const k = iv * nxV + ix; posV[k*3] = -2.9 + (5.8 * ix)/(nxV-1); posV[k*3+2] = -2.9 + (5.8 * iv)/(nvV-1);
    colV[k*3] = 0.18; colV[k*3+1] = 0.83; colV[k*3+2] = 0.75;
  }
  const geoV = new THREE.BufferGeometry(); geoV.setAttribute("position", new THREE.BufferAttribute(posV, 3)); geoV.setAttribute("color", new THREE.BufferAttribute(colV, 3));
  _newRegimePtsV = new THREE.Points(geoV, new THREE.PointsMaterial({ size: 0.06, vertexColors: true, transparent: true, opacity: 0.4 }));
  _newRegimePtsV.visible = false;
  gVlasov2D2V.add(_vlasovSurface, _vlasovERibbon, _newRegimePtsV);

  // Regime y: Oriented 3D Spin Cones + Hopf Preimage Fiber Loci
  const sY = _newRegimeState.y, nY = sY.n, m3 = nY * nY * nY;
  _hopfionCones = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.056, 0.22, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.26, metalness: 0.35 }),
    m3
  );
  _hopfionCones.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  _hopfionCones.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m3 * 3), 3);
  _hopfionCones.frustumCulled = false;

  const fGeo = new THREE.BufferGeometry();
  fGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(m3 * 3), 3));
  fGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(m3 * 3), 3));
  _hopfionFibers = new THREE.Points(fGeo, new THREE.PointsMaterial({
    size: 0.16, map: mkGlowTex("255,255,255"), vertexColors: true, transparent: true, opacity: 0.86,
    blending: THREE.AdditiveBlending, depthWrite: false
  }));
  _hopfionFibers.frustumCulled = false;

  _hopfionRefTorus = new THREE.Mesh(
    new THREE.TorusGeometry(1.12, 0.03, 10, 48),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.26 })
  );
  _hopfionRefTorus.rotation.x = Math.PI * 0.5;

  const posY = new Float32Array(m3 * 3), colY = new Float32Array(m3 * 3);
  for(let k = 0; k < m3 * 3; k++){ posY[k] = 0; colY[k] = 0.8; }
  const geoY = new THREE.BufferGeometry(); geoY.setAttribute("position", new THREE.BufferAttribute(posY, 3)); geoY.setAttribute("color", new THREE.BufferAttribute(colY, 3));
  _newRegimePtsY = new THREE.Points(geoY, new THREE.PointsMaterial({ size: 0.05, vertexColors: true }));
  _newRegimePtsY.visible = false;
  gHopfion3D.add(_hopfionCones, _hopfionFibers, _hopfionRefTorus, _newRegimePtsY);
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

function _samplePeriodic3(arr, x, y, z, gn){
  const gn2 = gn * gn;
  const u = ((((x + 3.0) / 6.0) % 1 + 1) % 1) * gn;
  const v = ((((y + 3.0) / 6.0) % 1 + 1) % 1) * gn;
  const w = ((((z + 3.0) / 6.0) % 1 + 1) % 1) * gn;
  const i0 = Math.floor(u) % gn, i1 = (i0 + 1) % gn, tx = u - Math.floor(u);
  const j0 = Math.floor(v) % gn, j1 = (j0 + 1) % gn, ty = v - Math.floor(v);
  const k0 = Math.floor(w) % gn, k1 = (k0 + 1) % gn, tz = w - Math.floor(w);
  const c000 = arr[k0*gn2+j0*gn+i0], c100 = arr[k0*gn2+j0*gn+i1];
  const c010 = arr[k0*gn2+j1*gn+i0], c110 = arr[k0*gn2+j1*gn+i1];
  const c001 = arr[k1*gn2+j0*gn+i0], c101 = arr[k1*gn2+j0*gn+i1];
  const c011 = arr[k1*gn2+j1*gn+i0], c111 = arr[k1*gn2+j1*gn+i1];
  const a00 = c000 + (c100 - c000) * tx, a10 = c010 + (c110 - c010) * tx;
  const a01 = c001 + (c101 - c001) * tx, a11 = c011 + (c111 - c011) * tx;
  const b0 = a00 + (a10 - a00) * ty, b1 = a01 + (a11 - a01) * ty;
  return b0 + (b1 - b0) * tz;
}

function _catmullSamplePeriodic(getFn, pos, n){
  const p = ((pos % n) + n) % n, i1 = Math.floor(p), f = p - i1;
  const p0 = getFn((i1 - 1 + n) % n), p1 = getFn(i1), p2 = getFn((i1 + 1) % n), p3 = getFn((i1 + 2) % n);
  const f2 = f * f, f3 = f2 * f;
  const val = 0.5 * ((2*p1) + (-p0 + p2)*f + (2*p0 - 5*p1 + 4*p2 - p3)*f2 + (-p0 + 3*p1 - 3*p2 + p3)*f3);
  return Math.max(0.0, val);
}

function _catmullSampleZero(getFn, pos, n){
  if(pos < 0 || pos > n - 1) return 0.0;
  const i1 = Math.min(n - 2, Math.max(0, Math.floor(pos))), f = pos - i1;
  const p0 = i1 > 0 ? getFn(i1 - 1) : 0.0, p1 = getFn(i1), p2 = getFn(i1 + 1), p3 = i1 + 2 < n ? getFn(i1 + 2) : 0.0;
  const f2 = f * f, f3 = f2 * f;
  const val = 0.5 * ((2*p1) + (-p0 + p2)*f + (2*p0 - 5*p1 + 4*p2 - p3)*f2 + (-p0 + 3*p1 - 3*p2 + p3)*f3);
  return Math.max(0.0, val);
}

function stepAndRenderNewRegimes3D(dt, elapsed, boost){
  if(!gHallMhd) initNewRegimes3D();
  const p1 = +($("sNewP1")?.value || 0.65), p2 = +($("sNewP2")?.value || 1.20), hdt = Math.min(dt, 0.025);
  const TWO_PI = Math.PI * 2;

  if(mode3D === "l"){
    const s = _newRegimeState.l, gn = s.gn, gn2 = gn * gn, gN3 = gn * gn * gn;
    s.t += hdt * boost;
    const inv2h = 1.0, invH2 = 4.0, di = p1 * 0.45, eta = 0.028, nu = 0.042, subDt = Math.min(0.012, hdt * 0.45 * boost);
    const { gVx, gVy, gVz, gBx, gBy, gBz, gJx, gJy, gJz, eX, eY, eZ, nVx, nVy, nVz, nBx, nBy, nBz, divB } = s;

    // 1. Curl J = curl(B) and Hall generalized Ohm law ue x B
    for(let iz = 0; iz < gn; iz++){
      const zm = ((iz + gn - 1) % gn) * gn2, zp = ((iz + 1) % gn) * gn2, z0 = iz * gn2;
      for(let iy = 0; iy < gn; iy++){
        const ym = ((iy + gn - 1) % gn) * gn, yp = ((iy + 1) % gn) * gn, y0 = iy * gn;
        for(let ix = 0; ix < gn; ix++){
          const xm = (ix + gn - 1) % gn, xp = (ix + 1) % gn, id = z0 + y0 + ix;
          const jx = ((gBz[z0+yp+ix] - gBz[z0+ym+ix]) - (gBy[zp+y0+ix] - gBy[zm+y0+ix])) * inv2h;
          const jy = ((gBx[zp+y0+ix] - gBx[zm+y0+ix]) - (gBz[z0+y0+xp] - gBz[z0+y0+xm])) * inv2h;
          const jz = ((gBy[z0+y0+xp] - gBy[z0+y0+xm]) - (gBx[z0+yp+ix] - gBx[z0+ym+ix])) * inv2h;
          gJx[id] = jx; gJy[id] = jy; gJz[id] = jz;
          const uex = gVx[id] - di * jx, uey = gVy[id] - di * jy, uez = gVz[id] - di * jz;
          const bx = gBx[id], by = gBy[id], bz = gBz[id];
          eX[id] = uey * bz - uez * by;
          eY[id] = uez * bx - uex * bz;
          eZ[id] = uex * by - uey * bx;
        }
      }
    }

    // 2. Advance B & v with curl(ue x B), J x B, helical stir & diffusion
    let magE = 0, kinE = 0, maxJ = 0;
    const shellsB = new Float64Array(6), shellsK = new Float64Array(6);
    for(let iz = 0; iz < gn; iz++){
      const zm = ((iz + gn - 1) % gn) * gn2, zp = ((iz + 1) % gn) * gn2, z0 = iz * gn2;
      const tz = (TWO_PI * iz) / gn;
      for(let iy = 0; iy < gn; iy++){
        const ym = ((iy + gn - 1) % gn) * gn, yp = ((iy + 1) % gn) * gn, y0 = iy * gn;
        const ty = (TWO_PI * iy) / gn;
        for(let ix = 0; ix < gn; ix++){
          const xm = (ix + gn - 1) % gn, xp = (ix + 1) % gn, id = z0 + y0 + ix;
          const tx = (TWO_PI * ix) / gn;
          const cEx = ((eZ[z0+yp+ix] - eZ[z0+ym+ix]) - (eY[zp+y0+ix] - eY[zm+y0+ix])) * inv2h;
          const cEy = ((eX[zp+y0+ix] - eX[zm+y0+ix]) - (eZ[z0+y0+xp] - eZ[z0+y0+xm])) * inv2h;
          const cEz = ((eY[z0+y0+xp] - eY[z0+y0+xm]) - (eX[z0+yp+ix] - eX[z0+ym+ix])) * inv2h;
          const lapBx = (gBx[z0+y0+xp] + gBx[z0+y0+xm] + gBx[z0+yp+ix] + gBx[z0+ym+ix] + gBx[zp+y0+ix] + gBx[zm+y0+ix] - 6*gBx[id]) * invH2;
          const lapBy = (gBy[z0+y0+xp] + gBy[z0+y0+xm] + gBy[z0+yp+ix] + gBy[z0+ym+ix] + gBy[zp+y0+ix] + gBy[zm+y0+ix] - 6*gBy[id]) * invH2;
          const lapBz = (gBz[z0+y0+xp] + gBz[z0+y0+xm] + gBz[z0+yp+ix] + gBz[z0+ym+ix] + gBz[zp+y0+ix] + gBz[zm+y0+ix] - 6*gBz[id]) * invH2;
          const jx = gJx[id], jy = gJy[id], jz = gJz[id], bx = gBx[id], by = gBy[id], bz = gBz[id];
          const jcbX = jy * bz - jz * by, jcbY = jz * bx - jx * bz, jcbZ = jx * by - jy * bx;
          const stirX = 0.28 * p2 * Math.sin(ty + tz + s.t * 1.1);
          const stirY = 0.28 * p2 * Math.sin(tz + tx - s.t * 0.9);
          const stirZ = 0.28 * p2 * Math.sin(tx + ty + s.t * 0.7);
          nBx[id] = Math.max(-2.6, Math.min(2.6, bx + subDt * (cEx + eta * lapBx + 0.12 * stirZ)));
          nBy[id] = Math.max(-2.6, Math.min(2.6, by + subDt * (cEy + eta * lapBy + 0.12 * stirX)));
          nBz[id] = Math.max(-2.6, Math.min(2.6, bz + subDt * (cEz + eta * lapBz + 0.12 * stirY)));
          const vx = gVx[id], vy = gVy[id], vz = gVz[id];
          nVx[id] = Math.max(-2.4, Math.min(2.4, vx * (1 - nu * subDt) + subDt * (jcbX * 0.35 + stirX)));
          nVy[id] = Math.max(-2.4, Math.min(2.4, vy * (1 - nu * subDt) + subDt * (jcbY * 0.35 + stirY)));
          nVz[id] = Math.max(-2.4, Math.min(2.4, vz * (1 - nu * subDt) + subDt * (jcbZ * 0.35 + stirZ)));
          const b2 = nBx[id]*nBx[id] + nBy[id]*nBy[id] + nBz[id]*nBz[id];
          const v2 = nVx[id]*nVx[id] + nVy[id]*nVy[id] + nVz[id]*nVz[id];
          const jm = Math.hypot(jx, jy, jz);
          if(jm > maxJ) maxJ = jm;
          magE += 0.5 * b2 / gN3; kinE += 0.5 * v2 / gN3;
          const sh = Math.min(5, Math.floor((Math.hypot(ix - 5.5, iy - 5.5, iz - 5.5) / 9.6) * 6));
          shellsB[sh] += 0.5 * b2; shellsK[sh] += 0.5 * v2;
        }
      }
    }

    // 3. Divergence cleaning projection B <- B + 0.16 * grad(div B)
    for(let iz = 0; iz < gn; iz++){
      const zm = ((iz + gn - 1) % gn) * gn2, zp = ((iz + 1) % gn) * gn2, z0 = iz * gn2;
      for(let iy = 0; iy < gn; iy++){
        const ym = ((iy + gn - 1) % gn) * gn, yp = ((iy + 1) % gn) * gn, y0 = iy * gn;
        for(let ix = 0; ix < gn; ix++){
          const xm = (ix + gn - 1) % gn, xp = (ix + 1) % gn, id = z0 + y0 + ix;
          divB[id] = ((nBx[z0+y0+xp] - nBx[z0+y0+xm]) + (nBy[z0+yp+ix] - nBy[z0+ym+ix]) + (nBz[zp+y0+ix] - nBz[zm+y0+ix])) * inv2h;
        }
      }
    }
    for(let iz = 0; iz < gn; iz++){
      const zm = ((iz + gn - 1) % gn) * gn2, zp = ((iz + 1) % gn) * gn2, z0 = iz * gn2;
      for(let iy = 0; iy < gn; iy++){
        const ym = ((iy + gn - 1) % gn) * gn, yp = ((iy + 1) % gn) * gn, y0 = iy * gn;
        for(let ix = 0; ix < gn; ix++){
          const xm = (ix + gn - 1) % gn, xp = (ix + 1) % gn, id = z0 + y0 + ix;
          gBx[id] = nBx[id] + 0.14 * (divB[z0+y0+xp] - divB[z0+y0+xm]);
          gBy[id] = nBy[id] + 0.14 * (divB[z0+yp+ix] - divB[z0+ym+ix]);
          gBz[id] = nBz[id] + 0.14 * (divB[zp+y0+ix] - divB[zm+y0+ix]);
        }
      }
    }
    gVx.set(nVx); gVy.set(nVy); gVz.set(nVz);

    // 4. Advect plasma tracers inside toroidal Tokamak confinement + Hall J drift
    const pos = s.pos, vel = s.vel, col = _newRegimePtsL.geometry.attributes.color.array;
    for(let i = 0; i < s.n; i++){
      const o = i * 3, x = pos[o], y = pos[o+1], z = pos[o+2];
      const vx = _samplePeriodic3(gVx, x, y, z, gn), vy = _samplePeriodic3(gVy, x, y, z, gn), vz = _samplePeriodic3(gVz, x, y, z, gn);
      const jx = _samplePeriodic3(gJx, x, y, z, gn), jy = _samplePeriodic3(gJy, x, y, z, gn), jz = _samplePeriodic3(gJz, x, y, z, gn);
      const Rmaj = Math.hypot(x, z) + 1e-4, ux = x / Rmaj, uz = z / Rmaj;
      const dR = Rmaj - 1.75, rMinor2 = dR * dR + y * y;
      const conf = rMinor2 > 0.49 ? -2.4 * (rMinor2 - 0.49) : 0;
      const fx = vx + 0.35 * p1 * jx - uz * 0.72 + conf * dR * ux;
      const fy = vy + 0.35 * p1 * jy + conf * y;
      const fz = vz + 0.35 * p1 * jz + ux * 0.72 + conf * dR * uz;
      vel[o] = fx; vel[o+1] = fy; vel[o+2] = fz;
      pos[o] = x + fx * hdt * boost; pos[o+1] = y + fy * hdt * boost; pos[o+2] = z + fz * hdt * boost;
      const rNow = Math.hypot(pos[o], pos[o+1], pos[o+2]);
      if(rNow > 3.1 || !Number.isFinite(rNow)){
        const a = (i * 2.3999632) % TWO_PI; pos[o] = Math.cos(a) * 1.75; pos[o+1] = 0; pos[o+2] = Math.sin(a) * 1.75;
      }
      const jNorm = Math.min(1, Math.hypot(jx, jy, jz) * 0.45);
      col[o] = 0.14 + 0.85 * jNorm; col[o+1] = 0.82 - 0.25 * jNorm * jNorm; col[o+2] = 0.98 - 0.65 * jNorm;
    }
    _newRegimePtsL.geometry.attributes.position.needsUpdate = true;
    _newRegimePtsL.geometry.attributes.color.needsUpdate = true;

    // 5. Update 10 live 3D B-field streamlines inside the toroidal pinch
    if(_mhdStreamLines){
      const slPos = _mhdStreamLines.geometry.attributes.position.array;
      const slFlow = _mhdStreamLines.geometry.attributes.aFlow.array;
      const steps = 28, ds = 0.14;
      for(let l = 0; l < 10; l++){
        const a0 = (l / 10) * TWO_PI + elapsed * 0.08, th0 = l * 1.25;
        let x = (1.75 + 0.38 * Math.cos(th0)) * Math.cos(a0);
        let y = 0.38 * Math.sin(th0);
        let z = (1.75 + 0.38 * Math.cos(th0)) * Math.sin(a0);
        for(let st = 0; st < steps; st++){
          const p0x = x, p0y = y, p0z = z;
          const bx1 = _samplePeriodic3(gBx, x, y, z, gn), by1 = _samplePeriodic3(gBy, x, y, z, gn), bz1 = _samplePeriodic3(gBz, x, y, z, gn);
          const Rm = Math.hypot(x, z) + 1e-4;
          const btx = bx1 - (z / Rm) * 0.85, bty = by1, btz = bz1 + (x / Rm) * 0.85;
          const invL = ds / (Math.hypot(btx, bty, btz) + 1e-5);
          x += btx * invL; y += bty * invL; z += btz * invL;
          const segIdx = (l * steps + st);
          slPos[segIdx*6+0] = p0x; slPos[segIdx*6+1] = p0y; slPos[segIdx*6+2] = p0z;
          slPos[segIdx*6+3] = x;   slPos[segIdx*6+4] = y;   slPos[segIdx*6+5] = z;
          slFlow[segIdx*2+0] = st / steps; slFlow[segIdx*2+1] = (st + 1) / steps;
        }
      }
      _mhdStreamLines.geometry.attributes.position.needsUpdate = true;
      _mhdStreamLines.geometry.attributes.aFlow.needsUpdate = true;
      _mhdStreamLines.material.uniforms.uTime.value = elapsed;
      _mhdStreamLines.material.uniforms.uDi.value = p1;
    }
    if(_mhdFluxCage) _mhdFluxCage.material.uniforms.uTime.value = elapsed;
    if($("m3State")) $("m3State").textContent = `Hall-MHD d_i=${p1.toFixed(2)} (J_max=${maxJ.toFixed(2)})`;
    if($("m3Mass")) $("m3Mass").textContent = `E_B=${magE.toFixed(3)} · E_K=${kinE.toFixed(3)}`;
    if(fp3Frame % 6 === 0){
      const sb = Array.from(shellsB, v => Number((v / gN3 * 6).toFixed(4)));
      const sk = Array.from(shellsK, v => Number((v / gN3 * 6).toFixed(4)));
      renderChart3D("line", {
        labels: ["k1","k2","k3","k4","k5","k6"],
        datasets: [
          { label: "Magnetic E_B(k)", data: sb, borderColor: "#38bdf8", pointRadius: 2, borderWidth: 1.8 },
          { label: "Kinetic E_K(k)", data: sk, borderColor: "#fbbf24", pointRadius: 2, borderWidth: 1.6 }
        ]
      }, { animation: false });
    }
  } else if(mode3D === "w"){
    const s = _newRegimeState.w, n = s.n, dx = 6.4 / n, c = 1.1, M = Math.max(0.05, p1) * c * c, V0 = p2 * 3.6;
    const subDt = Math.min(0.014, hdt * 0.55 * boost), halfDt = 0.5 * subDt;
    const re = s.ampRe, im = s.ampIm, { cRe, cIm } = s;

    // 2 Unitary Strang Split-Step substeps per frame
    for(let sub = 0; sub < 2; sub++){
      s.t += subDt;
      // Step 1: Half Potential unitary phase rotation exp(-i V(x) dt/2)
      for(let i = 0; i < n; i++){
        const x = -3.2 + i * dx;
        const Vx = 0.5 * V0 * (Math.tanh(6.0 * (x - 0.15)) - Math.tanh(6.0 * (x - 1.45)));
        const th = -Vx * halfDt, cT = Math.cos(th), sT = Math.sin(th);
        for(let q = 0; q < 4; q++){
          const idx = i * 4 + q, xr = re[idx], xi = im[idx];
          re[idx] = xr * cT - xi * sT; im[idx] = xr * sT + xi * cT;
        }
      }
      // Step 2: FFT -> exact 4x4 Free Dirac propagator -> iFFT
      for(let q = 0; q < 4; q++){
        for(let i = 0; i < n; i++){ cRe[q][i] = re[i*4 + q]; cIm[q][i] = im[i*4 + q]; }
        _regFft1D(cRe[q], cIm[q], false);
      }
      for(let m = 0; m < n; m++){
        const km = TWO_PI * (m <= n / 2 ? m : m - n) / 6.4;
        const ck = c * km, w = Math.sqrt(ck * ck + M * M) + 1e-12;
        const cosW = Math.cos(w * subDt), sinW = Math.sin(w * subDt) / w;
        const r0 = cRe[0][m], i0 = cIm[0][m], r1 = cRe[1][m], i1 = cIm[1][m];
        const r2 = cRe[2][m], i2 = cIm[2][m], r3 = cRe[3][m], i3 = cIm[3][m];
        // H0 = c*k*alpha_z + M*beta: H(0)=M*0 + ck*2, H(1)=M*1 - ck*3, H(2)=ck*0 - M*2, H(3)=-ck*1 - M*3
        cRe[0][m] = cosW * r0 + sinW * (M * i0 + ck * i2);
        cIm[0][m] = cosW * i0 - sinW * (M * r0 + ck * r2);
        cRe[1][m] = cosW * r1 + sinW * (M * i1 - ck * i3);
        cIm[1][m] = cosW * i1 - sinW * (M * r1 - ck * r3);
        cRe[2][m] = cosW * r2 + sinW * (ck * i0 - M * i2);
        cIm[2][m] = cosW * i2 - sinW * (ck * r0 - M * r2);
        cRe[3][m] = cosW * r3 + sinW * (-ck * i1 - M * i3);
        cIm[3][m] = cosW * i3 - sinW * (-ck * r1 - M * r3);
      }
      for(let q = 0; q < 4; q++){
        _regFft1D(cRe[q], cIm[q], true);
        for(let i = 0; i < n; i++){ re[i*4 + q] = cRe[q][i]; im[i*4 + q] = cIm[q][i]; }
      }
      // Step 3: Second Half Potential rotation
      for(let i = 0; i < n; i++){
        const x = -3.2 + i * dx;
        const Vx = 0.5 * V0 * (Math.tanh(6.0 * (x - 0.15)) - Math.tanh(6.0 * (x - 1.45)));
        const th = -Vx * halfDt, cT = Math.cos(th), sT = Math.sin(th);
        for(let q = 0; q < 4; q++){
          const idx = i * 4 + q, xr = re[idx], xi = im[idx];
          re[idx] = xr * cT - xi * sT; im[idx] = xr * sT + xi * cT;
        }
      }
    }
    if(s.t > 5.0) _initDiracPacket(s, p1);

    let normTot = 0, transProb = 0, kleinProb = 0;
    const upPos = _diracRibbonUp.geometry.attributes.position.array;
    const dnPos = _diracRibbonDn.geometry.attributes.position.array;
    const hlPos = _diracHelixLine.geometry.attributes.position.array;
    const ptPos = _newRegimePtsW.geometry.attributes.position.array;
    const pUpArr = [], pDnArr = [], vArr = [], xLabels = [];
    for(let i = 0; i < n; i++){
      const o = i * 4, x = -3.2 + i * dx;
      const dUp = re[o]*re[o] + im[o]*im[o] + re[o+1]*re[o+1] + im[o+1]*im[o+1];
      const dDn = re[o+2]*re[o+2] + im[o+2]*im[o+2] + re[o+3]*re[o+3] + im[o+3]*im[o+3];
      const dTot = dUp + dDn;
      normTot += dTot * dx;
      if(x > 1.45) transProb += dTot * dx;
      kleinProb += dDn * dx;
      const yUp = -0.9 + Math.min(2.8, dUp * 1.85), yDn = -0.9 + Math.min(2.8, dDn * 2.4);
      upPos[i*6 + 4] = yUp; dnPos[i*6 + 4] = yDn;
      hlPos[i*3 + 0] = x; hlPos[i*3 + 1] = -0.2 + re[o] * 1.35; hlPos[i*3 + 2] = im[o] * 1.35;
      ptPos[i*3 + 0] = x; ptPos[i*3 + 1] = Math.max(yUp, yDn) + 0.04; ptPos[i*3 + 2] = 0;
      if(i % 4 === 0){
        const Vx = 0.5 * V0 * (Math.tanh(6.0 * (x - 0.15)) - Math.tanh(6.0 * (x - 1.45)));
        xLabels.push(x.toFixed(1)); pUpArr.push(Number(dUp.toFixed(3))); pDnArr.push(Number(dDn.toFixed(3))); vArr.push(Number((Vx * 0.25).toFixed(3)));
      }
    }
    _diracRibbonUp.geometry.attributes.position.needsUpdate = true;
    _diracRibbonDn.geometry.attributes.position.needsUpdate = true;
    _diracHelixLine.geometry.attributes.position.needsUpdate = true;
    _newRegimePtsW.geometry.attributes.position.needsUpdate = true;

    const E0 = Math.sqrt(c * c * 3.2 * 3.2 + M * M);
    const kleinFrac = Math.max(0, Math.min(1, (V0 - (E0 - M)) / Math.max(0.25, 2.0 * M)));
    _diracBarrierMesh.scale.y = 0.55 + 0.36 * V0;
    _diracBarrierMesh.position.y = -0.9 + 0.5 * _diracBarrierMesh.scale.y;
    _diracBarrierMesh.material.uniforms.uTime.value = elapsed;
    _diracBarrierMesh.material.uniforms.uKlein.value = kleinFrac;
    if($("m3State")) $("m3State").textContent = kleinFrac > 0.85 ? `Klein Supercritical (T=${(transProb*100).toFixed(0)}%)` : `Dirac Barrier (T=${(transProb*100).toFixed(0)}%)`;
    if($("m3Mass")) $("m3Mass").textContent = `‖ψ‖²=${normTot.toFixed(4)} · P₋=${(kleinProb*100).toFixed(1)}%`;
    if(fp3Frame % 6 === 0){
      renderChart3D("line", {
        labels: xLabels,
        datasets: [
          { label: "|ψ₊|² Particle", data: pUpArr, borderColor: "#22d3ee", pointRadius: 0, borderWidth: 1.8 },
          { label: "|ψ₋|² Klein", data: pDnArr, borderColor: "#f43f5e", pointRadius: 0, borderWidth: 1.6 },
          { label: "Barrier V(x)/4", data: vArr, borderColor: "#fbbf24", borderDash: [4,4], pointRadius: 0, borderWidth: 1.2 }
        ]
      }, { animation: false });
    }
  } else if(mode3D === "v"){
    const s = _newRegimeState.v, nx = s.nx, nv = s.nv, dx = TWO_PI / nx, dv = 6.8 / (nv - 1);
    const subDt = Math.min(0.025, hdt * 0.75 * boost);
    s.t += subDt;

    const advectX = (halfStepDt) => {
      for(let iv = 0; iv < nv; iv++){
        const v = -3.4 + iv * dv, row = iv * nx;
        const shiftIdx = (v * halfStepDt) / dx;
        for(let ix = 0; ix < nx; ix++){
          s.fTmp[row + ix] = _catmullSamplePeriodic(k => s.f[row + k], ix - shiftIdx, nx);
        }
      }
      s.f.set(s.fTmp);
    };
    const solvePoisson = () => {
      let meanR = 0;
      for(let ix = 0; ix < nx; ix++){
        let sum = 0; for(let iv = 0; iv < nv; iv++) sum += s.f[iv * nx + ix] * dv;
        s.rho[ix] = sum; meanR += sum;
      }
      meanR /= nx;
      for(let ix = 0; ix < nx; ix++){ s.rRe[ix] = s.rho[ix] - meanR; s.rIm[ix] = 0; }
      _regFft1D(s.rRe, s.rIm, false);
      s.eRe[0] = s.eIm[0] = s.pRe[0] = s.pIm[0] = 0;
      for(let m = 1; m < nx; m++){
        const k = m <= nx / 2 ? m : m - nx;
        // dE/dx = rho - 1 -> i*k*E_hat = rho_hat -> E_hat = rho_hat / (i*k) = (-i*rho_hat) / k
        s.eRe[m] = s.rIm[m] / k;
        s.eIm[m] = -s.rRe[m] / k;
        s.pRe[m] = -s.rRe[m] / (k * k);
        s.pIm[m] = -s.rIm[m] / (k * k);
      }
      _regFft1D(s.eRe, s.eIm, true);
      _regFft1D(s.pRe, s.pIm, true);
      for(let ix = 0; ix < nx; ix++){ s.eField[ix] = s.eRe[ix]; s.phi[ix] = s.pRe[ix]; }
    };

    // Cheng-Knorr Symplectic Semi-Lagrangian: X(dt/2) -> V(dt) -> X(dt/2)
    advectX(0.5 * subDt);
    solvePoisson();
    for(let ix = 0; ix < nx; ix++){
      const shiftV = (s.eField[ix] * subDt) / dv;
      for(let iv = 0; iv < nv; iv++){
        s.fNext[iv * nx + ix] = _catmullSampleZero(k => s.f[k * nx + ix], iv - shiftV, nv);
      }
    }
    s.f.set(s.fNext);
    advectX(0.5 * subDt);
    solvePoisson();

    let fieldU = 0, casimirL2 = 0, fMax = 0.05;
    for(let ix = 0; ix < nx; ix++) fieldU += 0.5 * s.eField[ix] * s.eField[ix] * dx;
    for(let i = 0; i < nx * nv; i++){ casimirL2 += s.f[i] * s.f[i] * dx * dv; if(s.f[i] > fMax) fMax = s.f[i]; }

    // Update 64x64 3D lit heightfield + analytical normals + E(x) ribbon
    const vGeo = _vlasovSurface.geometry;
    const posAttr = vGeo.attributes.position, normAttr = vGeo.attributes.normal, densAttr = vGeo.attributes.aDens;
    const pArr = posAttr.array, nArr = normAttr.array, dArr = densAttr.array;
    const scaleH = 2.35 / Math.max(0.6, fMax);
    for(let iv = 0; iv < nv; iv++){
      for(let ix = 0; ix < nx; ix++){
        const k = iv * nx + ix, val = s.f[k];
        pArr[k*3 + 1] = -1.1 + Math.min(2.6, val * scaleH);
        dArr[k] = Math.min(1, val / Math.max(0.45, fMax * 0.92));
      }
    }
    const dStepX = 5.8 / (nx - 1), dStepZ = 5.8 / (nv - 1);
    for(let iv = 0; iv < nv; iv++){
      const ivm = Math.max(0, iv - 1), ivp = Math.min(nv - 1, iv + 1);
      for(let ix = 0; ix < nx; ix++){
        const ixm = (ix - 1 + nx) % nx, ixp = (ix + 1) % nx, k = iv * nx + ix;
        const dhdx = (pArr[(iv*nx+ixp)*3+1] - pArr[(iv*nx+ixm)*3+1]) / (2 * dStepX);
        const dhdz = (pArr[(ivp*nx+ix)*3+1] - pArr[(ivm*nx+ix)*3+1]) / (2 * dStepZ);
        const invN = 1 / Math.hypot(-dhdx, 1, -dhdz);
        nArr[k*3+0] = -dhdx * invN; nArr[k*3+1] = invN; nArr[k*3+2] = -dhdz * invN;
      }
    }
    posAttr.needsUpdate = true; normAttr.needsUpdate = true; densAttr.needsUpdate = true;

    const ePos = _vlasovERibbon.geometry.attributes.position.array;
    for(let ix = 0; ix < nx - 1; ix++){
      const x0 = -2.9 + (5.8 * ix) / (nx - 1), x1 = -2.9 + (5.8 * (ix + 1)) / (nx - 1);
      const y0 = 0.65 + s.eField[ix] * 1.4, y1 = 0.65 + s.eField[ix + 1] * 1.4;
      ePos[ix*6+0] = x0; ePos[ix*6+1] = y0; ePos[ix*6+2] = 3.08;
      ePos[ix*6+3] = x1; ePos[ix*6+4] = y1; ePos[ix*6+5] = 3.08;
    }
    _vlasovERibbon.geometry.attributes.position.needsUpdate = true;

    if(fp3Frame % 6 === 0){
      s.histT.push(s.t.toFixed(1)); s.histE.push(Number(fieldU.toFixed(4))); s.histS.push(Number(casimirL2.toFixed(3)));
      if(s.histT.length > 44){ s.histT.shift(); s.histE.shift(); s.histS.shift(); }
      renderChart3D("line", {
        labels: s.histT,
        datasets: [
          { label: "Field Energy ∫½E²dx", data: s.histE, borderColor: "#f43f5e", pointRadius: 0, borderWidth: 1.8 },
          { label: "Casimir ∫f² dxdv", data: s.histS, borderColor: "#2dd4bf", pointRadius: 0, borderWidth: 1.4, borderDash: [4,4] }
        ]
      }, { animation: false });
    }
    if($("m3State")) $("m3State").textContent = `Vlasov–Poisson (BGK 64×64)`;
    if($("m3Mass")) $("m3Mass").textContent = `U_E=${fieldU.toFixed(4)} · L²=${casimirL2.toFixed(3)}`;
  } else if(mode3D === "y"){
    const s = _newRegimeState.y, n = s.n, n2 = n * n, m3 = n * n2;
    const subDt = Math.min(0.014, hdt * 0.6 * boost), jEx = 0.65, dDmi = 0.35 + 0.55 * p1, bz = 0.16, alphaG = 0.08, sTorque = 0.24 * p2;
    s.t += subDt;

    let dmiEnergy = 0, activeSpins = 0, fiberCount = 0;
    const fPos = _hopfionFibers.geometry.attributes.position.array, fCol = _hopfionFibers.geometry.attributes.color.array;
    const { spinX, spinY, spinZ, nX, nY, nZ } = s;

    // 1. Interior LLG + true curl(m) Bulk DMI + Gilbert damping + SOT precession
    nX.set(spinX); nY.set(spinY); nZ.set(spinZ);
    for(let iz = 1; iz < n - 1; iz++) for(let iy = 1; iy < n - 1; iy++) for(let ix = 1; ix < n - 1; ix++){
      const i = iz * n2 + iy * n + ix;
      const mx = spinX[i], my = spinY[i], mz = spinZ[i];
      const lx = spinX[i-1] + spinX[i+1] + spinX[i-n] + spinX[i+n] + spinX[i-n2] + spinX[i+n2] - 6 * mx;
      const ly = spinY[i-1] + spinY[i+1] + spinY[i-n] + spinY[i+n] + spinY[i-n2] + spinY[i+n2] - 6 * my;
      const lz = spinZ[i-1] + spinZ[i+1] + spinZ[i-n] + spinZ[i+n] + spinZ[i-n2] + spinZ[i+n2] - 6 * mz;
      const cx = 0.5 * ((spinZ[i+n] - spinZ[i-n]) - (spinY[i+n2] - spinY[i-n2]));
      const cy = 0.5 * ((spinX[i+n2] - spinX[i-n2]) - (spinZ[i+1] - spinZ[i-1]));
      const cz = 0.5 * ((spinY[i+1] - spinY[i-1]) - (spinX[i+n] - spinX[i-n]));
      dmiEnergy += -(mx * cx + my * cy + mz * cz) * dDmi * 0.01;
      const hx = jEx * lx - dDmi * cx, hy = jEx * ly - dDmi * cy + bz, hz = jEx * lz - dDmi * cz;
      // -m x H + alpha*(H - (m.H)*m) + SOT azimuthal drive
      const mdh = mx * hx + my * hy + mz * hz;
      const px = -(my * hz - mz * hy), py = -(mz * hx - mx * hz), pz = -(mx * hy - my * hx);
      const dx = alphaG * (hx - mdh * mx), dy = alphaG * (hy - mdh * my), dz = alphaG * (hz - mdh * mz);
      const nxV = mx + subDt * (px + dx - sTorque * mz);
      const nyV = my + subDt * (py + dy);
      const nzV = mz + subDt * (pz + dz + sTorque * mx);
      const invL = 1 / (Math.hypot(nxV, nyV, nzV) || 1);
      nX[i] = nxV * invL; nY[i] = nyV * invL; nZ[i] = nzV * invL;
    }
    spinX.set(nX); spinY.set(nY); spinZ.set(nZ);

    // 2. Render oriented 3D Spin Cones + Hopf Preimage Fiber Loci
    for(let iz = 0; iz < n; iz++){
      const wz = -2.2 + (4.4 * iz) / (n - 1);
      for(let iy = 0; iy < n; iy++){
        const wy = -1.8 + (3.6 * iy) / (n - 1);
        for(let ix = 0; ix < n; ix++){
          const i = iz * n2 + iy * n + ix, wx = -2.2 + (4.4 * ix) / (n - 1);
          const mx = spinX[i], my = spinY[i], mz = spinZ[i];
          const tilt = Math.sqrt(Math.max(0, 1.0 - my));
          if(tilt > 0.22){
            const idxCone = activeSpins++;
            const sc = Math.min(1.15, tilt * 1.15);
            _hopfPos.set(wx, wy, wz);
            _hopfDir.set(mx, my, mz).normalize();
            _hopfQuat.setFromUnitVectors(_hopfUp, _hopfDir);
            _hopfScale.set(sc, sc, sc);
            _hopfMat4.compose(_hopfPos, _hopfQuat, _hopfScale);
            _hopfionCones.setMatrixAt(idxCone, _hopfMat4);
            const hue = ((Math.atan2(mz, mx) / TWO_PI) % 1 + 1) % 1;
            _hopfCol.setHSL(hue, 0.90, 0.54 - 0.16 * my);
            _hopfionCones.setColorAt(idxCone, _hopfCol);

            if(mx > 0.72 || mx < -0.72 || my < -0.58){
              fPos[fiberCount*3+0] = wx; fPos[fiberCount*3+1] = wy; fPos[fiberCount*3+2] = wz;
              if(my < -0.58){ fCol[fiberCount*3+0] = 0.99; fCol[fiberCount*3+1] = 0.78; fCol[fiberCount*3+2] = 0.18; }
              else if(mx > 0.72){ fCol[fiberCount*3+0] = 0.18; fCol[fiberCount*3+1] = 0.88; fCol[fiberCount*3+2] = 0.98; }
              else { fCol[fiberCount*3+0] = 0.96; fCol[fiberCount*3+1] = 0.28; fCol[fiberCount*3+2] = 0.52; }
              fiberCount++;
            }
          }
        }
      }
    }
    _hopfionCones.count = activeSpins;
    _hopfionCones.instanceMatrix.needsUpdate = true;
    if(_hopfionCones.instanceColor) _hopfionCones.instanceColor.needsUpdate = true;
    _hopfionFibers.geometry.attributes.position.needsUpdate = true;
    _hopfionFibers.geometry.attributes.color.needsUpdate = true;
    _hopfionFibers.geometry.setDrawRange(0, fiberCount);

    if($("m3State")) $("m3State").textContent = `Hopfion Q_H=1 (${activeSpins} core spins)`;
    if($("m3Mass")) $("m3Mass").textContent = `E_DMI=${dmiEnergy.toFixed(2)} · D/J=${p1.toFixed(2)}`;
    if(fp3Frame % 8 === 0){
      renderChart3D("bar", {
        labels: ["Core Spins", "Fiber Points", "DMI/Exch"],
        datasets: [{ label: "Hopfion Topology", data: [activeSpins / 100, fiberCount / 20, Math.abs(dmiEnergy)], backgroundColor: ["#22d3ee", "#f43f5e", "#fbbf24"] }]
      }, { animation: false });
    }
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
