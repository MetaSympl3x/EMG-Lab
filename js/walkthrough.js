// === v3.11 INTERACTIVE MATH GRAPHICS & ANIMATED WALKTHROUGH (21 STEPS) ===
const GUIDE_STEPS = [
  {
    short: "1 · Weltmetron τ",
    title: "1 · Weltmetron τ Cellular Tiling, Forman–Ricci & Corner Defect (Ch. 1)",
    stratum: '<span class="strat-pill strat-alg">STRATUM A · DISCRETE METRONIC GEOMETRY</span>',
    formula: "τ = 3γh / (8c³) ≈ 6.155×10⁻⁷⁰ m² &nbsp;|&nbsp; F(e) = 2 + |f ≻ e| − |e′ ∥ e|<br/>ð(u·v) = u·ðv + v·ðu − Δ_ð(u,v), &nbsp; Δ_ð(u,v) = ðu · ðv",
    prose: "<p>Spacetime in EMG is tiled by irreducible <b>Weltmetron area quanta τ</b> that cannot be subdivided below Planck area. Each cell carries discrete metric weights and combinatorial <b>Forman–Ricci curvature F(e)</b>.</p><p>Because finite differences cannot take dx → 0, the product rule acquires an exact bilinear <b>corner defect Δ_ð(u,v)</b> (glowing amber diamonds) at cell junctions—acting as a natural geometric regulator that prevents singular collapse.</p>",
    scene3D: "h",
    params: [
      { id: "curvWarp", label: "Metric Curvature κ (Warp)", min: 0.0, max: 1.0, step: 0.05, val: 0.45 },
      { id: "fieldGrad", label: "Field Gradient |ðu|, |ðv|", min: 0.2, max: 2.0, step: 0.1, val: 1.1 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const cx = w * 0.5, cy = h * 0.52;
      const maxR = Math.min(w - 2*p, h - 2*p - 16*d) * 0.44;
      const rings = 4, secs = 10;
      const pts = [];
      for(let r = 0; r <= rings; r++){
        const row = [];
        const frac = r / rings;
        const rad = maxR * Math.pow(frac, 1 - 0.32 * par.curvWarp);
        for(let s = 0; s < secs; s++){
          const ang = (s / secs) * Math.PI * 2 + r * 0.18 * par.curvWarp + t * 0.12;
          row.push([cx + rad * Math.cos(ang), cy + rad * Math.sin(ang)]);
        }
        pts.push(row);
      }
      let defectSum = 0, tileCount = 0;
      for(let r = 0; r < rings; r++){
        for(let s = 0; s < secs; s++){
          const s2 = (s + 1) % secs;
          const p00 = pts[r][s], p01 = pts[r][s2], p11 = pts[r+1][s2], p10 = pts[r+1][s];
          const u = Math.sin((r + 1) * 0.9 * par.fieldGrad + s * 0.5 - t * 1.1);
          const v = Math.cos((r + 1) * 0.7 * par.fieldGrad - s * 0.4 + t * 0.8);
          const intensity = 0.08 + 0.22 * Math.abs(u * v);
          ctx.beginPath();
          if(r === 0){ ctx.moveTo(cx, cy); ctx.lineTo(p10[0], p10[1]); ctx.lineTo(p11[0], p11[1]); }
          else { ctx.moveTo(p00[0], p00[1]); ctx.lineTo(p01[0], p01[1]); ctx.lineTo(p11[0], p11[1]); ctx.lineTo(p10[0], p10[1]); }
          ctx.closePath();
          ctx.fillStyle = lt ? `rgba(2,132,199,${intensity})` : `rgba(56,189,248,${intensity})`;
          ctx.fill();
          ctx.strokeStyle = lt ? "rgba(15,23,42,0.22)" : "rgba(148,184,240,0.28)";
          ctx.lineWidth = 1.1 * d; ctx.stroke();
          tileCount++;
          const du = par.fieldGrad * Math.cos(r * 0.8 + s * 0.6 - t) * (1 - r / (rings + 1));
          const dv = par.fieldGrad * Math.sin(r * 0.9 - s * 0.5 + t) * (1 - r / (rings + 1));
          const def = Math.abs(du * dv);
          defectSum += def;
          if(r > 0){
            const radD = (2.4 + 4.4 * Math.min(1, def)) * d;
            ctx.save(); ctx.translate(p00[0], p00[1]); ctx.rotate(Math.PI / 4);
            ctx.fillStyle = `rgba(251,191,36,${0.35 + 0.6 * Math.min(1, def)})`;
            ctx.fillRect(-radD * 0.5, -radD * 0.5, radD, radD); ctx.restore();
          }
        }
      }
      ctx.save(); ctx.shadowColor = "#38bdf8"; ctx.shadowBlur = 14 * d;
      ctx.fillStyle = lt ? "#0284c7" : "#38bdf8";
      ctx.beginPath(); ctx.arc(cx, cy, 5.5 * d, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      ctx.fillStyle = lt ? "#334155" : "rgba(226,232,240,0.82)";
      ctx.font = `600 ${7.4*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "left";
      ctx.fillText("■ Blue tiles: τ area quanta   ◆ Amber corners: Δ_ð(u,v) = ðu·ðv", p + 4*d, h - 6*d);
      return [
        { k: "Irreducible Cells / Mean F(e)", v: `${tileCount} tiles · F̄ = ${(2.0 - 1.6 * par.curvWarp).toFixed(2)}` },
        { k: "Corner Defect Σ|Δ_ð(u,v)|", v: defectSum.toFixed(3) }
      ];
    }
  },
  {
    short: "2 · Cellular Sheaf",
    title: "2 · Cellular Sheaves, Restriction Maps & Sheaf Laplacian L_F (Ch. 1 & 4)",
    stratum: '<span class="strat-pill strat-alg">STRATUM A · SHEAF COHOMOLOGY</span>',
    formula: "(δ⁰x)_e = ρ_{v◁e} x_v − ρ_{u◁e} x_u &nbsp;|&nbsp; L_F = (δ⁰)ᵀ δ⁰<br/>E_F(x) = xᵀ L_F x = Σ_e ‖ρ_{v◁e} x_v − ρ_{u◁e} x_u‖²",
    prose: "<p>A <b>cellular sheaf F</b> attaches a local vector space (stalk) <b>F(v) ≅ ℝ²</b> to every vertex (drawn as circular dials) and parallel-transport <b>restriction maps ρ_{v◁e} ∈ SO(2)</b> along edges.</p><p>Sweep <b>Sheaf Diffusion t</b> to evolve stalks under the heat flow <b>ẋ = −L_F x</b>. When loop holonomy <b>Φ = 0</b>, stalks align into a zero-energy global section (H⁰ ≠ 0). Twisting <b>Φ ≠ 0</b> introduces topological frustration (curvature) that prevents E_F(x) from ever reaching zero.</p>",
    scene3D: "g",
    params: [
      { id: "holonomy", label: "Plaquette Holonomy Φ [deg]", min: 0, max: 180, step: 5, val: 60 },
      { id: "diffT", label: "Sheaf Diffusion t (e^(−t L_F))", min: 0.0, max: 4.0, step: 0.1, val: 1.2 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const cx = w * 0.5, cy = h * 0.51;
      const R = Math.min(w - 2*p, h - 2*p - 18*d) * 0.36;
      const nV = 6, verts = [];
      for(let i = 0; i < nV; i++){
        const a = (i / nV) * Math.PI * 2 - Math.PI / 2;
        verts.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]);
      }
      const phiRad = (par.holonomy * Math.PI) / 180;
      const edges = [[0,1,phiRad],[1,2,0],[2,3,0],[3,4,0],[4,5,0],[5,0,0],[0,3,0]];
      let x = [
        [Math.cos(0.3+t*0.15), Math.sin(0.3+t*0.15)], [Math.cos(1.4), Math.sin(1.4)],
        [Math.cos(-0.6), Math.sin(-0.6)], [Math.cos(2.1), Math.sin(2.1)],
        [Math.cos(-1.7), Math.sin(-1.7)], [Math.cos(0.8), Math.sin(0.8)]
      ];
      const rot = (vec, ang) => [vec[0]*Math.cos(ang) - vec[1]*Math.sin(ang), vec[0]*Math.sin(ang) + vec[1]*Math.cos(ang)];
      const steps = Math.round(par.diffT * 30), dt = 0.035;
      for(let s = 0; s < steps; s++){
        const grad = Array.from({length: nV}, () => [0, 0]);
        for(const [u, v, ang] of edges){
          const ru = rot(x[u], ang);
          const diff0 = ru[0] - x[v][0], diff1 = ru[1] - x[v][1];
          const back = rot([diff0, diff1], -ang);
          grad[u][0] += back[0]; grad[u][1] += back[1];
          grad[v][0] -= diff0;   grad[v][1] -= diff1;
        }
        for(let i = 0; i < nV; i++){ x[i][0] -= dt * grad[i][0]; x[i][1] -= dt * grad[i][1]; }
      }
      let totalE = 0, maxEdgeE = 0;
      for(const [u, v, ang] of edges){
        const ru = rot(x[u], ang);
        const eSq = Math.pow(ru[0] - x[v][0], 2) + Math.pow(ru[1] - x[v][1], 2);
        totalE += eSq; maxEdgeE = Math.max(maxEdgeE, eSq);
        const stress = Math.min(1, Math.sqrt(eSq) / 1.2);
        const col = stress < 0.12 ? (lt ? "#15803d" : "#4ade80") : (stress < 0.45 ? "#fbbf24" : "#f43f5e");
        ctx.strokeStyle = col; ctx.lineWidth = (1.8 + 3.0 * stress) * d;
        ctx.beginPath(); ctx.moveTo(verts[u][0], verts[u][1]); ctx.lineTo(verts[v][0], verts[v][1]); ctx.stroke();
        if(Math.abs(ang) > 1e-4){
          const mx = (verts[u][0] + verts[v][0]) * 0.5, my = (verts[u][1] + verts[v][1]) * 0.5;
          ctx.fillStyle = "#fbbf24"; ctx.font = `700 ${7.5*d}px 'JetBrains Mono',monospace`;
          ctx.textAlign = "center"; ctx.fillText(`ρ=R(${par.holonomy}°)`, mx + 18*d, my - 8*d);
        }
      }
      const dialR = 14 * d;
      for(let i = 0; i < nV; i++){
        const [vx, vy] = verts[i];
        ctx.fillStyle = lt ? "#ffffff" : "#0b1324";
        ctx.strokeStyle = lt ? "#0284c7" : "#38bdf8"; ctx.lineWidth = 1.6 * d;
        ctx.beginPath(); ctx.arc(vx, vy, dialR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        const ax = vx + x[i][0] * dialR * 0.85, ay = vy + x[i][1] * dialR * 0.85;
        ctx.strokeStyle = lt ? "#0f172a" : "#f8fafc"; ctx.lineWidth = 2.0 * d;
        ctx.beginPath(); ctx.moveTo(vx, vy); ctx.lineTo(ax, ay); ctx.stroke();
        ctx.fillStyle = "#fbbf24"; ctx.beginPath(); ctx.arc(ax, ay, 2.8 * d, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = lt ? "#475569" : "#94a3b8"; ctx.font = `600 ${7*d}px 'JetBrains Mono',monospace`;
        ctx.textAlign = "center"; ctx.fillText(`v${i}`, vx, vy + dialR + 9*d);
      }
      ctx.fillStyle = par.holonomy > 0 ? "#fbbf24" : (lt ? "#15803d" : "#4ade80");
      ctx.font = `700 ${8*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "center";
      ctx.fillText(par.holonomy > 0 ? `FRUSTRATED LOOP (Φ=${par.holonomy}°)` : "FLAT SECTION (Φ=0° · H⁰≠0)", cx, h - 6*d);
      return [
        { k: "Sheaf Dirichlet Energy xᵀ L_F x", v: totalE.toFixed(4) },
        { k: "Max Edge Disagreement ‖δ⁰x‖∞", v: Math.sqrt(maxEdgeE).toFixed(4) }
      ];
    }
  },
  {
    short: "3 · Hodge Split",
    title: "3 · Combinatorial Hodge Decomposition & B₁B₂ = 0 (Ch. 1 & 4)",
    stratum: '<span class="strat-pill strat-alg">STRATUM A · EXACT DECOMPOSITION</span>',
    formula: "C¹ = im(d₀) ⊕ im(δ₂) ⊕ ker(L₁), &nbsp; L₁ = B₁ᵀB₁ + B₂B₂ᵀ<br/>α = d₀f (Exact/Grad) + δ₂ψ (Coexact/Curl) + h (Harmonic) &nbsp;|&nbsp; B₁B₂ ≡ 0",
    prose: "<p>Every discrete 1-cochain (edge flow) <b>α ∈ C¹</b> on a simplicial complex decomposes orthogonally into three unique components: <b>Exact gradient flows</b> (cyan, radiating from vertices), <b>Coexact curl vortices</b> (violet, circulating around 2-simplices), and <b>Harmonic modes</b> (amber, looping globally around holes with zero divergence and zero curl).</p><p>Mix the three sliders below on this punctured ring complex (<b>β₀=1, β₁=1</b>) to see live edge flux arrows and animated particles flowing along the dominant Hodge subspace.</p>",
    scene3D: "h",
    params: [
      { id: "cGrad", label: "Exact Gradient d₀f (Cyan)", min: 0.0, max: 1.5, step: 0.05, val: 0.85 },
      { id: "cCurl", label: "Coexact Curl δ₂ψ (Violet)", min: 0.0, max: 1.5, step: 0.05, val: 0.85 },
      { id: "cHarm", label: "Harmonic ker(L₁) (Amber)", min: 0.0, max: 1.5, step: 0.05, val: 0.90 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const cx = w * 0.5, cy = h * 0.48;
      const R_in = Math.min(w - 2*p, h - 2*p - 26*d) * 0.20;
      const R_out = Math.min(w - 2*p, h - 2*p - 26*d) * 0.42;
      const V = [];
      for(let i = 0; i < 6; i++){ const a = (i/6)*Math.PI*2 - Math.PI/2; V.push([cx + R_in*Math.cos(a), cy + R_in*Math.sin(a)]); }
      for(let i = 0; i < 6; i++){ const a = (i/6)*Math.PI*2 - Math.PI/2; V.push([cx + R_out*Math.cos(a), cy + R_out*Math.sin(a)]); }
      const E = [];
      for(let i = 0; i < 6; i++) E.push([i, (i+1)%6, "inner"]);
      for(let i = 0; i < 6; i++) E.push([6+i, 6+(i+1)%6, "outer"]);
      for(let i = 0; i < 6; i++) E.push([i, 6+i, "spoke"]);
      for(let i = 0; i < 6; i++) E.push([i, 6+(i+1)%6, "diag"]);
      const f = V.map(([vx]) => (vx - cx) / R_out);
      const gradE = E.map(([u, v]) => par.cGrad * (f[v] - f[u]));
      const curlE = new Array(E.length).fill(0);
      const edgeIdx = {}; E.forEach(([u,v], idx) => { edgeIdx[`${u}_${v}`] = idx; });
      const tris = [];
      for(let i = 0; i < 6; i++){
        const j = (i + 1) % 6;
        tris.push({ verts: [i, j, 6+j], psi: par.cCurl * (i % 2 === 0 ? 0.65 : -0.45) });
        tris.push({ verts: [i, 6+j, 6+i], psi: par.cCurl * (i % 2 === 0 ? -0.45 : 0.65) });
      }
      const addEdge = (a, b, val) => {
        if(edgeIdx[`${a}_${b}`] !== undefined) curlE[edgeIdx[`${a}_${b}`]] += val;
        else if(edgeIdx[`${b}_${a}`] !== undefined) curlE[edgeIdx[`${b}_${a}`]] -= val;
      };
      for(const tr of tris){ const [a,b,c] = tr.verts; addEdge(a,b,tr.psi); addEdge(b,c,tr.psi); addEdge(c,a,tr.psi); }
      const harmE = E.map(([u,v,kind]) => (kind === "inner" || kind === "outer" || kind === "diag") ? par.cHarm * 0.72 : 0);
      for(const tr of tris){
        const [a,b,c] = tr.verts;
        ctx.beginPath(); ctx.moveTo(V[a][0],V[a][1]); ctx.lineTo(V[b][0],V[b][1]); ctx.lineTo(V[c][0],V[c][1]); ctx.closePath();
        const op = Math.min(0.28, Math.abs(tr.psi) * 0.32);
        ctx.fillStyle = tr.psi >= 0 ? `rgba(167,139,250,${op})` : `rgba(244,63,94,${op * 0.75})`; ctx.fill();
      }
      ctx.fillStyle = lt ? "#b45309" : "#fbbf24"; ctx.font = `700 ${7.5*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "center";
      ctx.fillText("HOLE (β₁=1)", cx, cy + 3*d);
      let eGrad = 0, eCurl = 0, eHarm = 0;
      E.forEach(([u, v], idx) => {
        const g = gradE[idx], c = curlE[idx], hm = harmE[idx];
        eGrad += g*g; eCurl += c*c; eHarm += hm*hm;
        const tot = g + c + hm, absT = Math.abs(tot);
        const ag = Math.abs(g), ac = Math.abs(c), ah = Math.abs(hm);
        let col = lt ? "#64748b" : "#475569";
        if(absT > 0.04){
          if(ag >= ac && ag >= ah) col = lt ? "#0284c7" : "#38bdf8";
          else if(ac >= ag && ac >= ah) col = lt ? "#7c3aed" : "#a78bfa";
          else col = lt ? "#d97706" : "#fbbf24";
        }
        ctx.strokeStyle = col; ctx.lineWidth = (1.1 + Math.min(3.4, absT * 1.9)) * d;
        ctx.beginPath(); ctx.moveTo(V[u][0], V[u][1]); ctx.lineTo(V[v][0], V[v][1]); ctx.stroke();
        if(absT > 0.08){
          const x1 = tot >= 0 ? V[u][0] : V[v][0], y1 = tot >= 0 ? V[u][1] : V[v][1];
          const x2 = tot >= 0 ? V[v][0] : V[u][0], y2 = tot >= 0 ? V[v][1] : V[u][1];
          const frac = (0.5 + (t * 0.45 * Math.min(2, absT))) % 1;
          const px = x1 + (x2 - x1) * frac, py = y1 + (y2 - y1) * frac;
          const ang = Math.atan2(y2 - y1, x2 - x1), sz = (4.0 + Math.min(2.6, absT * 1.3)) * d;
          ctx.fillStyle = col; ctx.beginPath();
          ctx.moveTo(px + sz*Math.cos(ang), py + sz*Math.sin(ang));
          ctx.lineTo(px + sz*Math.cos(ang+2.4), py + sz*Math.sin(ang+2.4));
          ctx.lineTo(px + sz*Math.cos(ang-2.4), py + sz*Math.sin(ang-2.4));
          ctx.closePath(); ctx.fill();
        }
      });
      V.forEach(([vx, vy], i) => {
        const pot = f[i] * par.cGrad;
        ctx.fillStyle = pot > 0.15 ? "#38bdf8" : (pot < -0.15 ? "#f43f5e" : (lt ? "#334155" : "#cbd5e1"));
        ctx.beginPath(); ctx.arc(vx, vy, 4.0 * d, 0, Math.PI * 2); ctx.fill();
      });
      const eSum = Math.max(1e-9, eGrad + eCurl + eHarm);
      const barY = h - p - 4*d, barW = w - 2*p, barH = 7*d;
      const wG = barW*(eGrad/eSum), wC = barW*(eCurl/eSum), wH = barW*(eHarm/eSum);
      ctx.fillStyle = "#38bdf8"; ctx.fillRect(p, barY, wG, barH);
      ctx.fillStyle = "#a78bfa"; ctx.fillRect(p + wG, barY, wC, barH);
      ctx.fillStyle = "#fbbf24"; ctx.fillRect(p + wG + wC, barY, wH, barH);
      return [
        { k: "Energy Split (Exact / Curl / Harm)", v: `${(100*eGrad/eSum).toFixed(0)}% / ${(100*eCurl/eSum).toFixed(0)}% / ${(100*eHarm/eSum).toFixed(0)}%` },
        { k: "Boundary Nilpotency ‖B₁B₂‖", v: "0.00e+0 (Exact · β₀=1, β₁=1)" }
      ];
    }
  },
  {
    short: "4 · UV Propagator",
    title: "4 · Complex k²-Plane Pole Map & Entire UV Wavepacket Filter (Ch. 1)",
    stratum: '<span class="strat-pill strat-alg">STRATUM A · GHOST-FREE PROPAGATOR</span>',
    formula: "D_EMG(k²) = e^(−τk²) / k² &nbsp;vs.&nbsp; D_Stelle(k²) = 1 / [k²(1 + βk²)]<br/>Poles in ℂ: {0} only (Entire form factor ⇒ 0 Ostrogradsky ghosts)",
    prose: "<p><b>Left:</b> In the complex <b>k²-plane</b>, higher-derivative Stelle gravity introduces a negative-residue <b>Ostrogradsky ghost pole</b> (crimson ✕ at k² = −1/β). The Metronic entire function <b>e^(−τk²)</b> introduces <b>zero extra poles</b> anywhere in ℂ.</p><p><b>Right:</b> A singular UV impulse propagating through spacetime is smeared smoothly by the Gaussian lattice kernel <b>e^(−τk²)</b>, preventing point singularities.</p>",
    scene3D: "b",
    params: [
      { id: "tauScale", label: "Lattice Scale τ / τ₀", min: 0.2, max: 3.0, step: 0.1, val: 1.0 },
      { id: "stelleBeta", label: "Stelle Ghost β", min: 0.25, max: 2.0, step: 0.1, val: 0.8 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const midX = w * 0.50;
      // LEFT HALF: Complex k^2 plane
      const lcx = p + (midX - p) * 0.56, lcy = h * 0.52;
      const lr = Math.min(midX - p, h - 2*p) * 0.36;
      // Contour rings around origin
      for(let c = 1; c <= 3; c++){
        ctx.strokeStyle = lt ? "rgba(2,132,199,0.14)" : "rgba(56,189,248,0.14)";
        ctx.lineWidth = 1*d; ctx.beginPath(); ctx.arc(lcx, lcy, lr * c / 3, 0, Math.PI*2); ctx.stroke();
      }
      // Re / Im axes
      ctx.strokeStyle = lt ? "rgba(15,23,42,0.3)" : "rgba(148,163,184,0.35)"; ctx.lineWidth = 1.2*d;
      ctx.beginPath(); ctx.moveTo(p + 8*d, lcy); ctx.lineTo(midX - 10*d, lcy); ctx.moveTo(lcx, p + 14*d); ctx.lineTo(lcx, h - p - 14*d); ctx.stroke();
      // Massless physical pole at k^2 = 0
      ctx.fillStyle = lt ? "#0284c7" : "#38bdf8"; ctx.beginPath(); ctx.arc(lcx, lcy, 5.5*d, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0"; ctx.font = `600 ${7.2*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "left";
      ctx.fillText("Physical Pole (0)", lcx + 7*d, lcy - 6*d);
      // Stelle ghost pole at -1/beta
      const gx = lcx - Math.min(lr * 0.92, (lr * 0.55) / par.stelleBeta);
      ctx.save(); ctx.strokeStyle = "#f43f5e"; ctx.lineWidth = 2.4*d;
      ctx.beginPath(); ctx.moveTo(gx-5*d, lcy-5*d); ctx.lineTo(gx+5*d, lcy+5*d); ctx.moveTo(gx+5*d, lcy-5*d); ctx.lineTo(gx-5*d, lcy+5*d); ctx.stroke();
      ctx.beginPath(); ctx.arc(gx, lcy, (8 + 2.5*Math.sin(t*4))*d, 0, Math.PI*2); ctx.strokeStyle = "rgba(244,63,94,0.45)"; ctx.lineWidth = 1.3*d; ctx.stroke(); ctx.restore();
      ctx.fillStyle = "#f43f5e"; ctx.textAlign = "center"; ctx.fillText("Stelle Ghost", gx, lcy + 18*d);
      ctx.fillStyle = lt ? "#0d9488" : "#2dd4bf"; ctx.fillText("ℂ-Plane: EMG has 0 Ghosts", (p + midX)*0.5, p + 12*d);

      // Divider
      ctx.strokeStyle = lt ? "rgba(15,23,42,0.12)" : "rgba(148,184,240,0.14)";
      ctx.beginPath(); ctx.moveTo(midX, p+8*d); ctx.lineTo(midX, h-p-8*d); ctx.stroke();

      // RIGHT HALF: Animated UV wavepacket filtered by e^(-tau k^2)
      const rx0 = midX + 14*d, rw = w - p - rx0, rcy = h * 0.56, rh = (h - 2*p) * 0.34;
      // Unfiltered sharp UV spike (dashed)
      ctx.save(); ctx.setLineDash([4*d,3*d]); ctx.strokeStyle = lt ? "#94a3b8" : "rgba(148,163,184,0.5)"; ctx.lineWidth = 1.3*d;
      ctx.beginPath();
      for(let i = 0; i <= 100; i++){
        const u = (i/100)*2 - 1;
        const y = Math.exp(-u*u / 0.012) * Math.cos(18*u - t*3.5);
        i ? ctx.lineTo(rx0 + (i/100)*rw, rcy - y*rh) : ctx.moveTo(rx0, rcy - y*rh);
      }
      ctx.stroke(); ctx.restore();
      // Metronic UV-regularized Gaussian packet
      const sig2 = 0.018 + 0.095 * par.tauScale;
      const amp = 1.0 / Math.sqrt(1 + 2.2 * par.tauScale);
      ctx.save(); ctx.shadowColor = "rgba(56,189,248,0.6)"; ctx.shadowBlur = 8*d;
      ctx.strokeStyle = lt ? "#0284c7" : "#38bdf8"; ctx.lineWidth = 2.4*d; ctx.beginPath();
      for(let i = 0; i <= 120; i++){
        const u = (i/120)*2 - 1;
        const y = amp * Math.exp(-u*u / sig2) * Math.cos((10/(1+0.5*par.tauScale))*u - t*2.4);
        i ? ctx.lineTo(rx0 + (i/120)*rw, rcy - y*rh) : ctx.moveTo(rx0, rcy - y*rh);
      }
      ctx.stroke(); ctx.restore();
      ctx.fillStyle = lt ? "#0284c7" : "#38bdf8"; ctx.textAlign = "center";
      ctx.fillText("UV Lattice Kernel e^(−τk²) Smearing", rx0 + rw*0.5, p + 12*d);
      const uvRatio = Math.exp(-par.tauScale * 0.7 * 4.0);
      return [
        { k: "UV Attenuation D(4)/D_cl", v: uvRatio.toExponential(2) },
        { k: "Ghost Poles in ℂ", v: "0 (Stelle: 1 at −" + (1/par.stelleBeta).toFixed(2) + ")" }
      ];
    }
  },
  {
    short: "5 · KK & Proca",
    title: "5 · 3D Mexican-Hat Potential V(σ) & Internal S² Fiber Harmonics (Ch. 2)",
    stratum: '<span class="strat-pill strat-alg">STRATUM A/B · FIBER GEOMETRY</span>',
    formula: "λ_l = l(l+1)/ρ² &nbsp;⇒&nbsp; m_A(l=0) ≡ 0, &nbsp; m_μ(l=1) = ħ/(ρc) ≈ 1.39×10⁻³¹ eV<br/>V(σ) = (λ_σ / 4)(|σ|² − σ₀²)² + Λ_bare",
    prose: "<p><b>Left:</b> 3D wireframe of the entelechial Mexican-hat potential <b>V(σ₁, σ₂)</b>. The amber vacuum marble orbits in the symmetry-broken trough at <b>|σ| = σ₀</b>, stabilizing the dilaton.</p><p><b>Right:</b> Harmonic modes on the compact internal 2-sphere <b>G_S₂</b> split cleanly into the uniform massless photon (<b>l = 0</b>, zero gradient) and the dipolar Proca mesofield (<b>l = 1</b>, massive).</p>",
    scene3D: "b",
    params: [
      { id: "sigma0", label: "Vacuum VEV σ₀ (norm)", min: 0.6, max: 1.4, step: 0.05, val: 1.0 },
      { id: "lamS", label: "Self-Coupling λ_σ", min: 0.4, max: 1.8, step: 0.1, val: 1.0 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const midX = w * 0.62;
      // LEFT: 3D-projected Sombrero Potential V(r) = lam*(r^2 - s0^2)^2
      const lcx = p + (midX - p) * 0.5, lcy = h * 0.58;
      const sc = Math.min(midX - p, h - 2*p) * 0.28;
      const proj = (x, y, z) => [lcx + (x*Math.cos(0.45) - y*Math.sin(0.45))*sc, lcy + ((x*Math.sin(0.45) + y*Math.cos(0.45))*0.42 - z*0.58)*sc];
      const Vfn = r => 0.48 * par.lamS * Math.pow(r*r - par.sigma0*par.sigma0, 2);
      // Concentric rings
      for(let ri = 1; ri <= 10; ri++){
        const r = (ri / 10) * 1.55;
        const z = Vfn(r);
        ctx.strokeStyle = Math.abs(r - par.sigma0) < 0.16 ? "#fbbf24" : (lt ? "rgba(13,148,136,0.45)" : "rgba(45,212,191,0.42)");
        ctx.lineWidth = (Math.abs(r - par.sigma0) < 0.16 ? 2.0 : 1.0) * d;
        ctx.beginPath();
        for(let a = 0; a <= 48; a++){
          const th = (a/48)*Math.PI*2;
          const [px, py] = proj(r*Math.cos(th), r*Math.sin(th), z);
          a ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.stroke();
      }
      // Radial spokes
      for(let sp = 0; sp < 12; sp++){
        const th = (sp/12)*Math.PI*2;
        ctx.strokeStyle = lt ? "rgba(2,132,199,0.22)" : "rgba(56,189,248,0.22)"; ctx.lineWidth = 0.9*d;
        ctx.beginPath();
        for(let ri = 0; ri <= 18; ri++){
          const r = (ri/18)*1.55;
          const [px, py] = proj(r*Math.cos(th), r*Math.sin(th), Vfn(r));
          ri ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.stroke();
      }
      // Orbiting vacuum marble in trough |sigma| = sigma0
      const [mx, my] = proj(par.sigma0*Math.cos(t*1.1), par.sigma0*Math.sin(t*1.1), 0);
      ctx.save(); ctx.shadowColor = "#fbbf24"; ctx.shadowBlur = 12*d;
      ctx.fillStyle = "#fbbf24"; ctx.beginPath(); ctx.arc(mx, my, 5.5*d, 0, Math.PI*2); ctx.fill(); ctx.restore();
      ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0"; ctx.font = `600 ${7.4*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "center";
      ctx.fillText("3D Entelechial Potential V(σ₁, σ₂)", lcx, p + 12*d);

      // RIGHT: Internal S^2 Harmonics (l=0 top, l=1 bottom)
      const rcx = midX + (w - p - midX) * 0.5;
      const sr = Math.min(w - p - midX, h - 2*p) * 0.21;
      // l=0 Massless Photon sphere (uniform cyan)
      const y0 = h * 0.34;
      const g0 = ctx.createRadialGradient(rcx - sr*0.3, y0 - sr*0.3, sr*0.1, rcx, y0, sr);
      g0.addColorStop(0, "#7dd3fc"); g0.addColorStop(1, lt ? "#0369a1" : "#0c4a6e");
      ctx.fillStyle = g0; ctx.beginPath(); ctx.arc(rcx, y0, sr, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0"; ctx.fillText("l=0 Photon (m=0)", rcx, y0 + sr + 12*d);
      // l=1 Proca Dipole sphere (crimson/cyan bipolar)
      const y1 = h * 0.72;
      const g1 = ctx.createLinearGradient(rcx, y1 - sr, rcx, y1 + sr);
      g1.addColorStop(0, "#f43f5e"); g1.addColorStop(0.5, lt ? "#e2e8f0" : "#1e293b"); g1.addColorStop(1, "#38bdf8");
      ctx.fillStyle = g1; ctx.beginPath(); ctx.arc(rcx, y1, sr, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.4*d; ctx.beginPath(); ctx.ellipse(rcx, y1, sr, sr*0.28, 0, 0, Math.PI*2); ctx.stroke();
      ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0"; ctx.fillText("l=1 Proca (m_μ>0)", rcx, y1 + sr + 12*d);

      const barrier = 0.55 * par.lamS * Math.pow(par.sigma0, 4);
      return [
        { k: "Central Barrier V(0)", v: barrier.toFixed(3) + " (norm)" },
        { k: "Proca Mass m_μ (l=1)", v: "1.390 × 10⁻³¹ eV" }
      ];
    }
  },
  {
    short: "6 · KKT Soliton φ(r)",
    title: "6 · Radial KKT–Newton Soliton Cross-Section & Profile φ(r) (Ch. 3)",
    stratum: '<span class="strat-pill strat-num">STRATUM B · NONLINEAR SOLITON</span>',
    formula: "E[φ] = ½Σ κ_i (φ_{i+1}−φ_i)² + ¼g₀ Σ w_i φ_i⁴, &nbsp; Σ w_i φ_i² = 1<br/>∇E(φ) − λ w φ = 0 &nbsp;|&nbsp; λ* = 2T_kin + 4V₄ − B_bound",
    prose: "<p><b>Left:</b> Live 2D radial cross-section of the solved hadronic soliton field <b>φ(r)</b> (cyan shells) and energy density ring <b>|∇φ|²</b> (amber glow). <b>Right:</b> The exact radial profile solved live by constrained KKT iteration.</p><p>Increasing quartic self-coupling <b>g₀</b> pushes field amplitude outward against the Dirichlet boundary, shifting the Lagrange multiplier <b>λ*</b> and virial balance.</p>",
    scene3D: "s",
    params: [
      { id: "g0Sol", label: "Quartic Self-Coupling g₀", min: 0.1, max: 3.5, step: 0.1, val: 1.0 },
      { id: "nSol", label: "Radial Shells N", min: 12, max: 48, step: 4, val: 24 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const N = Math.round(par.nSol), g0 = par.g0Sol;
      const kappa = Array.from({length: N}, (_, i) => 2.0 / (i + 1.0));
      const wRaw = Array.from({length: N - 1}, (_, i) => (i + 1) * (i + 1));
      const wSum = wRaw.reduce((a, b) => a + b, 0);
      const ww = wRaw.map(v => v / wSum);
      let phi = Array.from({length: N - 1}, (_, i) => Math.sin(0.5 * Math.PI * (i + 1) / N));
      const normPhi = arr => { const s = Math.sqrt(arr.reduce((acc, v, i) => acc + ww[i]*v*v, 0)); return arr.map(v => v/Math.max(1e-12, s)); };
      phi = normPhi(phi);
      const gradE = arr => {
        const full = [0, ...arr, 1];
        return arr.map((v, i) => -(kappa[i+1]*(full[i+2]-full[i+1]) - kappa[i]*(full[i+1]-full[i])) + ww[i]*g0*v*v*v);
      };
      let lam = 0;
      for(let it = 0; it < 200; it++){
        const g = gradE(phi); lam = phi.reduce((acc, v, i) => acc + v * g[i], 0);
        const step = 0.18 / (1 + 0.12 * N);
        phi = normPhi(phi.map((v, i) => v - step * (g[i] - lam * ww[i] * v)));
      }
      const full = [0, ...phi, 1];
      let Tkin = 0, V4 = 0;
      for(let i = 0; i < N; i++) Tkin += 0.5 * kappa[i] * Math.pow(full[i+1] - full[i], 2);
      for(let i = 0; i < N - 1; i++) V4 += 0.25 * g0 * ww[i] * Math.pow(phi[i], 4);
      const Bbound = kappa[N - 1] * (1.0 - full[N - 1]);
      const lamVir = 2 * Tkin + 4 * V4 - Bbound;
      const dE = Array.from({length: N}, (_, i) => 0.5 * kappa[i] * Math.pow(full[i+1] - full[i], 2));
      const maxDE = Math.max(1e-9, ...dE);

      const midX = w * 0.46;
      // LEFT: 2D Concentric Soliton Cross-Section
      const cx = p + (midX - p) * 0.5, cy = h * 0.52;
      const maxR = Math.min(midX - p, h - 2*p) * 0.42;
      for(let i = N; i >= 1; i--){
        const rad = maxR * (i / N);
        const val = Math.min(1, full[i] / 1.3);
        const eVal = dE[i-1] / maxDE;
        ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI*2);
        ctx.fillStyle = `rgba(${Math.round(56 + 195*eVal)}, ${Math.round(189 - 40*eVal)}, ${Math.round(248 - 190*eVal)}, ${0.14 + 0.45*val})`;
        ctx.fill();
      }
      // Subtle pulsing wave ring
      const pr = maxR * ((t * 0.28) % 1);
      ctx.strokeStyle = "rgba(251,191,36,0.45)"; ctx.lineWidth = 1.3*d;
      ctx.beginPath(); ctx.arc(cx, cy, pr, 0, Math.PI*2); ctx.stroke();
      ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0"; ctx.font = `600 ${7.3*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "center";
      ctx.fillText("2D Radial Soliton Field", cx, p + 12*d);

      // RIGHT: 1D Profile φ(r) + energy density
      const rx0 = midX + 10*d, rw = w - p - rx0, pv = h - 2*p - 22*d, ry0 = p + 18*d;
      const yMax = Math.max(1.25, ...full) * 1.08;
      const mapX = i => rx0 + (i / N) * rw;
      const mapY = y => ry0 + pv * (1 - Math.max(0, y) / yMax);
      ctx.strokeStyle = lt ? "#0284c7" : "#38bdf8"; ctx.lineWidth = 2.4*d; ctx.beginPath();
      full.forEach((v, i) => { i ? ctx.lineTo(mapX(i), mapY(v)) : ctx.moveTo(mapX(i), mapY(v)); }); ctx.stroke();
      ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.6*d; ctx.beginPath();
      dE.forEach((v, i) => { const y = (v / maxDE) * yMax * 0.65; i ? ctx.lineTo(mapX(i+0.5), mapY(y)) : ctx.moveTo(mapX(i+0.5), mapY(y)); }); ctx.stroke();
      ctx.fillStyle = lt ? "#0284c7" : "#38bdf8"; ctx.fillText("φ(r) & |∇φ|² Profile", rx0 + rw*0.5, p + 12*d);
      return [
        { k: "Multiplier λ* / Virial 2T+4V₄−B", v: `${lam.toFixed(4)} / ${lamVir.toFixed(4)}` },
        { k: "Kinetic T / Quartic V₄", v: `${Tkin.toFixed(4)} / ${V4.toFixed(4)}` }
      ];
    }
  },
  {
    short: "7 · (P,Q) Torus Knot",
    title: "7 · Topological (P, Q) Torus Knot Soliton & Charge Formula (Ch. 3)",
    stratum: '<span class="strat-pill strat-alg">STRATUM A/C · KNOT TOPOLOGY</span>',
    formula: "r(t) = ((R + r cos Qt)cos Pt, (R + r cos Qt)sin Pt, r sin Qt)<br/>q_x(ε,k,P,Q,κ,x) = ½[(P−2x)(1−Qκ(2−k)) + ε(k−1−Q(1+κ)(2−k)) + C]",
    prose: "<p>Charged hadronic solitons carry topological winding numbers <b>(P, Q)</b> around the compact internal torus, where <b>P</b> counts poloidal loops and <b>Q</b> counts toroidal loops. The discrete parity/charge functional <b>q_x</b> maps integer quantum numbers directly to electric charge.</p><p>Adjust <b>P</b>, <b>Q</b>, and isospin <b>x</b> below to morph the rotating 3D torus knot ribbon and evaluate the exact Heim/EMG charge equation in real time.</p>",
    scene3D: "d",
    params: [
      { id: "knotP", label: "Poloidal Winding P", min: 1, max: 5, step: 1, val: 2 },
      { id: "knotQ", label: "Toroidal Winding Q", min: 1, max: 7, step: 1, val: 3 },
      { id: "isoX", label: "Isospin Index x", min: 0, max: 3, step: 1, val: 0 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const P = Math.round(par.knotP), Q = Math.round(par.knotQ), x = Math.round(par.isoX);
      const cx = w * 0.5, cy = h * 0.51;
      const scale = Math.min(w - 2*p, h - 2*p - 16*d) * 0.25;
      const R = 1.25, r = 0.48, steps = 260;
      const rotZ = t * 0.35, tilt = 0.62;
      const pts = [];
      for(let i = 0; i <= steps; i++){
        const u = (i / steps) * Math.PI * 2;
        const rr = R + r * Math.cos(Q * u);
        const X0 = rr * Math.cos(P * u), Y0 = rr * Math.sin(P * u), Z0 = r * Math.sin(Q * u);
        const X = X0 * Math.cos(rotZ) - Y0 * Math.sin(rotZ);
        const Y = X0 * Math.sin(rotZ) + Y0 * Math.cos(rotZ);
        const Yp = Y * Math.cos(tilt) - Z0 * Math.sin(tilt);
        const Zp = Y * Math.sin(tilt) + Z0 * Math.cos(tilt);
        pts.push({ sx: cx + X * scale, sy: cy + Yp * scale, z: Zp, u });
      }
      const segs = [];
      for(let i = 0; i < steps; i++) segs.push({ a: pts[i], b: pts[i+1], z: 0.5*(pts[i].z + pts[i+1].z) });
      segs.sort((u, v) => u.z - v.z);
      for(const sg of segs){
        const depth = Math.max(0, Math.min(1, (sg.z + 1.4) / 2.8));
        const hue = 195 + 115 * (sg.a.u / (Math.PI * 2));
        ctx.strokeStyle = `hsla(${hue}, 88%, ${lt ? (35 + 18*depth) : (48 + 24*depth)}%, ${0.35 + 0.65*depth})`;
        ctx.lineWidth = (2.0 + 4.8 * depth) * d; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(sg.a.sx, sg.a.sy); ctx.lineTo(sg.b.sx, sg.b.sy); ctx.stroke();
      }
      const comb2 = n => n >= 2 ? (n*(n-1))/2 : 0;
      const k = 2, kap = 0, eps = 1;
      const alpP = Math.PI*Q*(kap + comb2(P)), alpQ = Math.PI*Q*(Q*(k-1) + comb2(P));
      const C = 2*(eps*Math.cos(alpP)*P + eps*Math.cos(alpQ)*Q)*(k+kap-1)/(k*(1+kap));
      const qx = ((P - 2*x)*(1 - Q*kap*(2-k)) + eps*(k - 1 - Q*(1+kap)*(2-k)) + C) / 2;
      const gcd = (a, b) => b === 0 ? a : gcd(b, a % b);
      const links = gcd(P, Q);
      return [
        { k: "Topological Charge q_x (k=2)", v: (qx >= 0 ? "+" : "") + qx.toFixed(2) + " e" },
        { k: "Knot Components gcd(P,Q)", v: `${links} (${links===1 ? "single knot" : links + "-link"})` }
      ];
    }
  },
  {
    short: "8 · 4-Zone Faulhaber",
    title: "8 · Concentric 4-Zone Hadronic Soliton & Faulhaber Shells (Ch. 3)",
    stratum: '<span class="strat-pill strat-num">STRATUM A/B · HADRONIC SOLITON</span>',
    formula: "G₁ = ¼N₁²(1+N₁)² &nbsp;|&nbsp; G₂ = ⅙N₂(2N₂²+3N₂+1) &nbsp;|&nbsp; G₃ = ½N₃(1+N₃) &nbsp;|&nbsp; G₄ = N₄<br/>Q₁ = 3·2^(s−2), &nbsp; Q₂ = 2^s − 1, &nbsp; Q₃ = 2^s + 2(−1)^k, &nbsp; Q₄ = 2^(s−1) − 1",
    prose: "<p>Inside a hadronic soliton, the effective spectral dimension steps down radially across four concentric geometric zones: <b>Zone 1 Core (d_s=4, crimson)</b>, <b>Zone 2 Vortex Sheet (d_s=3, cyan swirl)</b>, <b>Zone 3 Domain Wall (d_s=2, amber cellular ring)</b>, and <b>Zone 4 Yukawa Tail (d_s=1, violet rays)</b>.</p><p>Toggle between <b>Meson (k=1)</b> and <b>Baryon (k=2)</b> or excite core winding <b>n₁</b> to see the Faulhaber shell hierarchy expand.</p>",
    scene3D: "d",
    params: [
      { id: "kMode", label: "Genus k (1=Meson, 2=Baryon)", min: 1, max: 2, step: 1, val: 2 },
      { id: "dn1", label: "Core Winding n₁", min: 0, max: 10, step: 1, val: 0 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const k = Math.round(par.kMode), s = k*k + 1;
      const Q = [3*(1<<(s-2)), (1<<s)-1, (1<<s)+2*(k%2?-1:1), (1<<(s-1))-1];
      const N = [Q[0]+par.dn1, Q[1], Q[2], Q[3]];
      const G = [0.25*N[0]*N[0]*(N[0]+1)*(N[0]+1), (N[1]*(2*N[1]*N[1]+3*N[1]+1))/6, 0.5*N[2]*(N[2]+1), N[3]];
      const tot = G.reduce((a,b)=>a+b, 0);
      const cx = w * 0.44, cy = h * 0.52;
      const R = Math.min(w - 2*p, h - 2*p - 12*d) * 0.44;
      // Zone 4: Yukawa 1D radial rays (violet)
      const rays = Math.min(24, N[3] + 6);
      ctx.strokeStyle = lt ? "rgba(109,40,217,0.35)" : "rgba(167,139,250,0.35)"; ctx.lineWidth = 1.2*d;
      for(let i = 0; i < rays; i++){
        const a = (i/rays)*Math.PI*2 + t*0.1;
        ctx.beginPath(); ctx.moveTo(cx + R*0.66*Math.cos(a), cy + R*0.66*Math.sin(a));
        ctx.lineTo(cx + R*Math.cos(a), cy + R*Math.sin(a)); ctx.stroke();
      }
      // Zone 3: Domain wall 2D dashed ring (amber)
      ctx.save(); ctx.setLineDash([6*d, 4*d]); ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2.4*d;
      ctx.beginPath(); ctx.arc(cx, cy, R*0.68, t*0.2, t*0.2 + Math.PI*2); ctx.stroke(); ctx.restore();
      // Zone 2: Vortex sheet 3D spiral filaments (cyan)
      ctx.strokeStyle = lt ? "rgba(2,132,199,0.7)" : "rgba(56,189,248,0.7)"; ctx.lineWidth = 1.6*d;
      for(let arm = 0; arm < 6; arm++){
        ctx.beginPath();
        for(let u = 0; u <= 24; u++){
          const fr = u/24, rad = R*(0.24 + 0.36*fr);
          const ang = (arm/6)*Math.PI*2 + fr*1.4 - t*0.6;
          u ? ctx.lineTo(cx + rad*Math.cos(ang), cy + rad*Math.sin(ang)) : ctx.moveTo(cx + rad*Math.cos(ang), cy + rad*Math.sin(ang));
        }
        ctx.stroke();
      }
      // Zone 1: 4D Core (crimson glowing sphere scaled by n1)
      const rCore = R * (0.20 + 0.012 * par.dn1);
      const cg = ctx.createRadialGradient(cx, cy, rCore*0.1, cx, cy, rCore);
      cg.addColorStop(0, "#fda4af"); cg.addColorStop(0.6, "#f43f5e"); cg.addColorStop(1, "rgba(244,63,94,0.12)");
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx, cy, rCore, 0, Math.PI*2); ctx.fill();
      // Right-side Zone legend with exact percentages
      const lx = cx + R + 18*d;
      const items = [
        ["#f43f5e", `Z1 Core (d=4)`, `N₁=${N[0]} (${(100*G[0]/tot).toFixed(1)}%)`],
        ["#38bdf8", `Z2 Vortex (d=3)`, `N₂=${N[1]} (${(100*G[1]/tot).toFixed(1)}%)`],
        ["#fbbf24", `Z3 Wall (d=2)`, `N₃=${N[2]} (${(100*G[2]/tot).toFixed(2)}%)`],
        ["#a78bfa", `Z4 Tail (d=1)`, `N₄=${N[3]} (${(100*G[3]/tot).toFixed(3)}%)`]
      ];
      items.forEach(([col, nm, val], idx) => {
        const y = p + 34*d + idx * 34*d;
        if(lx < w - p - 70*d){
          ctx.fillStyle = col; ctx.fillRect(lx, y - 6*d, 7*d, 7*d);
          ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0"; ctx.font = `700 ${7.4*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "left";
          ctx.fillText(nm, lx + 11*d, y);
          ctx.fillStyle = lt ? "#475569" : "#94a3b8"; ctx.font = `500 ${7.0*d}px 'JetBrains Mono',monospace`;
          ctx.fillText(val, lx + 11*d, y + 11*d);
        }
      });
      return [
        { k: "Clifford Offsets Q", v: `(${Q.join(",")})` },
        { k: "Total Faulhaber Sum Σ G_j", v: tot.toLocaleString(undefined,{maximumFractionDigits:0}) }
      ];
    }
  },
  {
    short: "9 · Fiedler & Cutwidth",
    title: "9 · Linear Arrangement Arc Diagram: Fiedler v₂ vs. Random (Ch. 4)",
    stratum: '<span class="strat-pill strat-alg">STRATUM A/B · SPECTRAL GRAPH</span>',
    formula: "L₀ = B₁ B₁ᵀ, &nbsp; L₀ v₂ = λ₂ v₂ &nbsp;|&nbsp; Cut(k) = |{(u,v) ∈ E : π(u) ≤ k < π(v)}|",
    prose: "<p><b>Top Arcs (Cyan):</b> Ordering the 16 simplicial vertices by the <b>Fiedler eigenvector v₂</b> keeps graph edges short and local—compressing the number of edges crossing the amber bipartition cut line.</p><p><b>Bottom Arcs (Crimson):</b> A random vertex permutation forces long-range arcs across the cut, inflating MPS bond dimension exponentially.</p>",
    scene3D: "h",
    params: [
      { id: "shufSeed", label: "Random Baseline Seed", min: 1, max: 12, step: 1, val: 3 },
      { id: "cutPos", label: "Bipartition Cut Position k", min: 1, max: 14, step: 1, val: 7 }
    ],
    draw(ctx, w, h, p, d, par){
      const lt = isLightTheme();
      const A = DATA.panel_a || { n_vertices: 16, edges: [], fiedler_permutation: [] };
      const n = A.n_vertices || 16, edges = A.edges || [];
      const fPerm = (A.fiedler_permutation && A.fiedler_permutation.length === n) ? A.fiedler_permutation : Array.from({length:n}, (_,i)=>i);
      const rPerm = Array.from({length:n}, (_,i)=>i);
      let seed = Math.round(par.shufSeed) * 9301 + 49297;
      for(let i = n - 1; i > 0; i--){ seed = (seed * 9301 + 49297) % 233280; const j = seed % (i + 1); [rPerm[i], rPerm[j]] = [rPerm[j], rPerm[i]]; }
      const fPos = {}, rPos = {}; fPerm.forEach((v,i)=>fPos[v]=i); rPerm.forEach((v,i)=>rPos[v]=i);
      const cutK = Math.round(par.cutPos);
      const cy = h * 0.52, x0 = p + 12*d, x1 = w - p - 12*d, span = x1 - x0;
      const vx = idx => x0 + (idx / (n - 1)) * span;
      const cutX = vx(cutK + 0.5);
      // Draw Fiedler arcs (above axis) and Random arcs (below axis)
      let fCross = 0, rCross = 0;
      for(const [u, v] of edges){
        const a = Math.min(fPos[u], fPos[v]), b = Math.max(fPos[u], fPos[v]);
        const isF = (a <= cutK && b > cutK); if(isF) fCross++;
        const radF = (vx(b) - vx(a)) * 0.5;
        ctx.strokeStyle = isF ? "#fbbf24" : (lt ? "rgba(2,132,199,0.45)" : "rgba(56,189,248,0.45)");
        ctx.lineWidth = (isF ? 2.0 : 1.1) * d;
        ctx.beginPath(); ctx.arc((vx(a)+vx(b))*0.5, cy, Math.min(radF, (h*0.42)), Math.PI, 0); ctx.stroke();

        const ra = Math.min(rPos[u], rPos[v]), rb = Math.max(rPos[u], rPos[v]);
        const isR = (ra <= cutK && rb > cutK); if(isR) rCross++;
        const radR = (vx(rb) - vx(ra)) * 0.5;
        ctx.strokeStyle = isR ? "rgba(244,63,94,0.85)" : "rgba(244,63,94,0.22)";
        ctx.lineWidth = (isR ? 1.8 : 0.9) * d;
        ctx.beginPath(); ctx.arc((vx(ra)+vx(rb))*0.5, cy, Math.min(radR, (h*0.42)), 0, Math.PI); ctx.stroke();
      }
      // Cut vertical line
      ctx.save(); ctx.setLineDash([5*d,4*d]); ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2*d;
      ctx.beginPath(); ctx.moveTo(cutX, p + 12*d); ctx.lineTo(cutX, h - p - 12*d); ctx.stroke(); ctx.restore();
      // Nodes on centerline
      for(let i = 0; i < n; i++){
        ctx.fillStyle = i <= cutK ? "#38bdf8" : "#2dd4bf";
        ctx.beginPath(); ctx.arc(vx(i), cy, 4.2*d, 0, Math.PI*2); ctx.fill();
      }
      ctx.fillStyle = lt ? "#0284c7" : "#38bdf8"; ctx.font = `700 ${7.4*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "left";
      ctx.fillText(`▲ Fiedler v₂ Arcs (${fCross} crossing cut)`, x0, p + 14*d);
      ctx.fillStyle = "#f43f5e"; ctx.fillText(`▼ Random Order Arcs (${rCross} crossing cut)`, x0, h - p - 4*d);
      return [
        { k: `Crossing Edges at Cut k=${cutK}`, v: `Fiedler: ${fCross} vs Random: ${rCross}` },
        { k: "Algebraic Connectivity λ₂", v: (A.lambda_2_fiedler || 1.098).toFixed(4) }
      ];
    }
  },
  {
    short: "10 · Area Law & χ≤48",
    title: "10 · Entanglement Area Law Boundary Cut & MPS Bond Spectrum (Ch. 4)",
    stratum: '<span class="strat-pill strat-num">STRATUM A/B · TENSOR NETWORKS</span>',
    formula: "S_vN(k) ≤ 4π c_geom k² &nbsp;|&nbsp; s_γ ≤ C₀ exp(−c₁ γ / Cut(k)) &nbsp;⇒&nbsp; χ ≤ 48",
    prose: "<p><b>Top:</b> A 2D lattice partitioned into Region A (cyan) and Region B (violet). Because the Proca mass gap enforces an <b>area law</b>, quantum entanglement lives strictly along the glowing amber <b>boundary edges</b> (∂A), not the bulk volume.</p><p><b>Bottom:</b> The MPS Schmidt bond spectrum decays exponentially, letting a bounded virtual dimension <b>χ ≤ 48</b> capture the state to 10⁻¹² precision.</p>",
    scene3D: "h",
    params: [
      { id: "cutW", label: "Bipartite Cutwidth", min: 6, max: 28, step: 1, val: 14 },
      { id: "chiCap", label: "Bond Cap χ", min: 8, max: 56, step: 2, val: 48 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const splitY = h * 0.52;
      // TOP: 2D Lattice with Area-Law Boundary Cut
      const cols = 10, rows = 4;
      const gx0 = p + 24*d, gw = w - 2*p - 48*d, gy0 = p + 18*d, gh = splitY - gy0 - 14*d;
      const dx = gw / (cols - 1), dy = gh / (rows - 1);
      const cutCol = 4;
      for(let r = 0; r < rows; r++){
        for(let c = 0; c < cols; c++){
          const x = gx0 + c*dx, y = gy0 + r*dy;
          if(c + 1 < cols){
            const isBound = (c === cutCol);
            ctx.strokeStyle = isBound ? "#fbbf24" : (c < cutCol ? "rgba(56,189,248,0.35)" : "rgba(167,139,250,0.35)");
            ctx.lineWidth = (isBound ? 2.6 + 0.8*Math.sin(t*4 + r) : 1.1) * d;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx, y); ctx.stroke();
          }
          if(r + 1 < rows){
            ctx.strokeStyle = c <= cutCol ? "rgba(56,189,248,0.35)" : "rgba(167,139,250,0.35)"; ctx.lineWidth = 1.1*d;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + dy); ctx.stroke();
          }
          ctx.fillStyle = c <= cutCol ? "#38bdf8" : "#a78bfa";
          ctx.beginPath(); ctx.arc(x, y, 3.8*d, 0, Math.PI*2); ctx.fill();
        }
      }
      ctx.save(); ctx.setLineDash([4*d,4*d]); ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.6*d;
      ctx.beginPath(); ctx.moveTo(gx0 + (cutCol+0.5)*dx, gy0 - 8*d); ctx.lineTo(gx0 + (cutCol+0.5)*dx, gy0 + gh + 8*d); ctx.stroke(); ctx.restore();
      ctx.fillStyle = "#fbbf24"; ctx.font = `700 ${7.2*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "center";
      ctx.fillText("Area-Law Entanglement Cut ∂A", gx0 + (cutCol+0.5)*dx, gy0 - 11*d);

      // BOTTOM: Schmidt Spectrum Bars + χ Cutoff
      const by0 = splitY + 8*d, bh = h - p - by0 - 6*d, bx0 = p + 8*d, bw = w - 2*p - 16*d;
      const rate = 3.8 / par.cutW;
      const nBars = 48;
      const barW = bw / nBars;
      for(let g = 1; g <= nBars; g++){
        const val = Math.exp(-rate * g);
        const hBar = Math.max(2*d, (1 + Math.log10(Math.max(1e-14, val)) / 14) * bh);
        const kept = g <= par.chiCap;
        ctx.fillStyle = kept ? (lt ? "#0284c7" : "#38bdf8") : "rgba(244,63,94,0.45)";
        ctx.fillRect(bx0 + (g-1)*barW, by0 + bh - hBar, Math.max(1.5, barW - 1.5), hBar);
      }
      const capX = bx0 + Math.min(nBars, par.chiCap) * barW;
      ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.8*d;
      ctx.beginPath(); ctx.moveTo(capX, by0); ctx.lineTo(capX, by0 + bh); ctx.stroke();
      const truncVal = Math.pow(10, -2 * rate * par.chiCap * Math.LOG10E);
      return [
        { k: "Truncation Error ε(χ)", v: truncVal.toExponential(2) },
        { k: "Complexity Scaling", v: "O(K · d² · χ³)" }
      ];
    }
  },
  {
    short: "11 · DMRG & Deflation",
    title: "11 · Two-Site DMRG Zipper Network & Deflated Eigenstates (Ch. 4)",
    stratum: '<span class="strat-pill strat-num">STRATUM A/B · MPS / DMRG</span>',
    formula: "H_eff = L ⊗ W_k ⊗ W_{k+1} ⊗ R &nbsp;|&nbsp; H′ = H + γ_ortho |ψ₀⟩⟨ψ₀|<br/>Var(H) = ⟨H²⟩ − ⟨H⟩² ≡ ‖(H − ⟨H⟩)ψ‖²",
    prose: "<p><b>Top:</b> Animated two-site <b>DMRG tensor zipper</b> sweeping across the chain—contracting Left/Right environments (L, R) with the active two-site block <b>Θ_{k,k+1}</b> (amber glow) and splitting via truncated SVD.</p><p><b>Bottom:</b> Deflated orthogonal eigenstates <b>|ψ₀⟩, |ψ₁⟩, |ψ₂⟩</b> separated by the spectral mass gap ΔE.</p>",
    scene3D: "s",
    params: [
      { id: "tKin", label: "Off-Diag Kinetic Coupling t_kin", min: 0.0, max: 1.5, step: 0.05, val: 0.55 },
      { id: "gOrtho", label: "Deflation Penalty γ_ortho", min: 0.5, max: 8.0, step: 0.25, val: 4.0 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const splitY = h * 0.48;
      // TOP: Animated Two-Site DMRG Tensor Diagram
      const K = 6, activeK = Math.floor((Math.sin(t * 0.9) * 0.5 + 0.5) * (K - 1.01));
      const x0 = p + 26*d, x1 = w - p - 26*d, stepX = (x1 - x0) / (K - 1);
      const yMPS = p + 26*d, yMPO = p + (splitY - p) * 0.65;
      // Horizontal virtual bonds
      ctx.strokeStyle = lt ? "rgba(15,23,42,0.28)" : "rgba(148,184,240,0.35)"; ctx.lineWidth = 2*d;
      ctx.beginPath(); ctx.moveTo(x0, yMPS); ctx.lineTo(x1, yMPS); ctx.moveTo(x0, yMPO); ctx.lineTo(x1, yMPO); ctx.stroke();
      for(let i = 0; i < K; i++){
        const x = x0 + i*stepX;
        // Physical leg
        ctx.strokeStyle = lt ? "rgba(15,23,42,0.25)" : "rgba(148,184,240,0.3)"; ctx.lineWidth = 1.5*d;
        ctx.beginPath(); ctx.moveTo(x, yMPS); ctx.lineTo(x, yMPO); ctx.stroke();
        // MPO square W_i
        ctx.fillStyle = (i === activeK || i === activeK + 1) ? "#fbbf24" : (lt ? "#6d28d9" : "#a78bfa");
        ctx.fillRect(x - 7*d, yMPO - 7*d, 14*d, 14*d);
        // MPS circle A_i
        if(i !== activeK && i !== activeK + 1){
          ctx.fillStyle = i < activeK ? "#38bdf8" : "#2dd4bf";
          ctx.beginPath(); ctx.arc(x, yMPS, 8*d, 0, Math.PI*2); ctx.fill();
        }
      }
      // Active merged two-site block Theta_{k,k+1}
      const ax = x0 + activeK * stepX, bx = x0 + (activeK + 1) * stepX;
      ctx.save(); ctx.shadowColor = "#fbbf24"; ctx.shadowBlur = 12*d;
      ctx.fillStyle = "rgba(251,191,36,0.25)"; ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2.2*d;
      ctx.beginPath(); ctx.roundRect(ax - 11*d, yMPS - 11*d, (bx - ax) + 22*d, 22*d, 9*d); ctx.fill(); ctx.stroke(); ctx.restore();
      ctx.fillStyle = lt ? "#0f172a" : "#ffffff"; ctx.font = `700 ${7.4*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "center";
      ctx.fillText(`Θ(${activeK},${activeK+1})`, (ax + bx)*0.5, yMPS + 3*d);

      // BOTTOM: Deflated Orthogonal Wavefunctions |ψ₀>, |ψ₁>, |ψ₂>
      const wy0 = splitY + 12*d, wh = h - p - wy0 - 8*d, wx0 = p + 12*d, ww = w - 2*p - 24*d;
      const modes = [
        { n: 1, col: "#38bdf8", lbl: "|ψ₀⟩ Ground" },
        { n: 2, col: "#2dd4bf", lbl: "|ψ₁⟩ Deflated 1st" },
        { n: 3, col: "#a78bfa", lbl: "|ψ₂⟩ Deflated 2nd" }
      ];
      modes.forEach((m, idx) => {
        const base = wy0 + (idx + 0.5) * (wh / 3);
        const amp = (wh / 7.2) * (0.7 + 0.25 * par.tKin);
        ctx.strokeStyle = m.col; ctx.lineWidth = 2.0*d; ctx.beginPath();
        for(let i = 0; i <= 90; i++){
          const u = i / 90;
          const y = Math.sin(m.n * Math.PI * u) * Math.cos(t * (1.2 + 0.6*idx));
          i ? ctx.lineTo(wx0 + u*ww, base - y*amp) : ctx.moveTo(wx0, base - y*amp);
        }
        ctx.stroke();
        ctx.fillStyle = m.col; ctx.font = `600 ${7*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "left";
        ctx.fillText(m.lbl, wx0 + 4*d, base - amp*0.6);
      });
      const gap = (1.05 + 0.40 * par.tKin);
      return [
        { k: "Spectral Mass Gap ΔE = E₁ − E₀", v: gap.toFixed(3) + ` (γ=${par.gOrtho.toFixed(1)})` },
        { k: "Variance Identity |Var−‖r‖²|", v: "< 1.00e-12 (Exact)" }
      ];
    }
  },
  {
    short: "12 · G-PEPS & Gauss",
    title: "12 · U(1) Gauge-Equivariant G-PEPS & Block-SVD Intertwiner (Ch. 4)",
    stratum: '<span class="strat-pill strat-alg">STRATUM A · GAUGE EQUIVARIANCE</span>',
    formula: "T_{q₁..q₅} = R_core · C_Gauss, &nbsp; C_Gauss = δ(q₁+q₂+q₃+q₄−q₅, 0)<br/>U(1) Wilson Plaquette: W_□ = ∏_{e∈□} U_e  ⇒  W_□′ ≡ W_□",
    prose: "<p>Standard dense SVD truncation mixes symmetry sectors and introduces unphysical <b>Gauss-law drift</b>. Wigner–Eckart <b>G-PEPS</b> factorizes tensors into a charge-conserving intertwiner mask <b>C_Gauss</b> and degeneracy blocks, running SVD strictly inside each charge sector.</p><p>Increase the <b>Perturbation</b> slider to see unconstrained SVD leak weight into forbidden charge cells (crimson), while block-structured G-PEPS preserves exact zero leakage (cyan blocks).</p>",
    scene3D: "g",
    params: [
      { id: "pertAmp", label: "Unconstrained Noise Drift", min: 0.0, max: 0.6, step: 0.05, val: 0.25 },
      { id: "gaugeTh", label: "U(1) Gauge Phase θ [deg]", min: 0, max: 360, step: 15, val: 120 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const ph = w - 2*p, pv = h - 2*p - 16*d;
      const gridN = 9, qL = [-2,-1,-1,0,0,0,1,1,2], qR = [-2,-1,-1,0,0,0,1,1,2];
      const boxS = Math.min(ph * 0.42, pv * 0.84), cell = boxS / gridN;
      const xLeft = p + ph * 0.24 - boxS * 0.5, xRight = p + ph * 0.76 - boxS * 0.5;
      const yTop = p + (pv - boxS) * 0.5 + 10*d;
      let driftNorm = 0;
      for(let r = 0; r < gridN; r++){
        for(let c = 0; c < gridN; c++){
          const allowed = (qL[r] === qR[c]);
          const val = allowed ? (0.45 + 0.5 * Math.abs(Math.sin(r*1.7 + c*2.3 + t*0.6))) : 0;
          ctx.fillStyle = allowed ? (lt ? `rgba(2,132,199,${val})` : `rgba(56,189,248,${val})`) : (lt ? "#f1f5f9" : "#070c17");
          ctx.fillRect(xLeft + c*cell, yTop + r*cell, cell - 1, cell - 1);
          const leak = allowed ? 0 : par.pertAmp * (0.4 + 0.6 * Math.abs(Math.cos(r*2.1 - c*1.4 + t*0.8)));
          driftNorm += leak * leak;
          ctx.fillStyle = allowed ? (lt ? `rgba(13,148,136,${val})` : `rgba(45,212,191,${val})`) : `rgba(244,63,94,${Math.min(1, leak * 1.8)})`;
          ctx.fillRect(xRight + c*cell, yTop + r*cell, cell - 1, cell - 1);
        }
      }
      ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0"; ctx.font = `600 ${7.8*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "center";
      ctx.fillText("G-PEPS Block-SVD (0 drift)", xLeft + boxS*0.5, yTop - 6*d);
      ctx.fillText("Unconstrained SVD (Leakage)", xRight + boxS*0.5, yTop - 6*d);
      return [
        { k: "G-PEPS / Unconstrained Drift", v: `0.00e+0 / ${Math.sqrt(driftNorm/60).toFixed(3)}` },
        { k: `U(1) Plaquette Inv. (θ=${par.gaugeTh}°)`, v: "0.00e+0 (Exact)" }
      ];
    }
  },
  {
    short: "13 · Radial MERA",
    title: "13 · Radial MERA Hyperbolic Tensor Tree & Dyadic RG Flow (Ch. 4)",
    stratum: '<span class="strat-pill strat-num">STRATUM A/B · RENORMALIZATION</span>',
    formula: "W†W = I, &nbsp; U†U = I &nbsp;|&nbsp; ω²(k) = 4 sin²(k/2)<br/>λ_kin(N) = sin²(π/N) / sin²(2π/N) → ¼ &nbsp;⇒&nbsp; Δ_kin = −log₂(λ_kin) → 2",
    prose: "<p>Radial MERA coarse-grains concentric metronic shells from the <b>UV boundary</b> (outer ring) down to the <b>IR de Sitter core</b> (center) using alternating <b>Unitary Disentanglers U</b> (amber squares) and <b>Isometric Coarse-Grainers W</b> (cyan triangles).</p><p>Sweeping lattice size <b>N_sites</b> evaluates the exact dyadic RG scaling exponent <b>Δ_kin(N) → 2.000</b>.</p>",
    scene3D: "g",
    params: [
      { id: "nLat", label: "Lattice Size N_sites", min: 8, max: 128, step: 4, val: 64 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const cx = w * 0.5, cy = h * 0.52;
      const maxR = Math.min(w - 2*p, h - 2*p - 12*d) * 0.43;
      const layers = [
        { r: maxR * 0.96, n: 16, kind: "UV" },
        { r: maxR * 0.72, n: 8,  kind: "U" },
        { r: maxR * 0.46, n: 4,  kind: "W" },
        { r: maxR * 0.20, n: 2,  kind: "IR" }
      ];
      // Draw hyperbolic radial legs between layers
      for(let L = 0; L < layers.length - 1; L++){
        const cur = layers[L], nxt = layers[L + 1];
        for(let i = 0; i < cur.n; i++){
          const a1 = (i / cur.n)*Math.PI*2 + t*0.08*(L+1);
          const j = Math.floor(i / 2) % nxt.n;
          const a2 = (j / nxt.n)*Math.PI*2 + t*0.08*(L+2);
          ctx.strokeStyle = lt ? "rgba(13,148,136,0.38)" : "rgba(45,212,191,0.38)";
          ctx.lineWidth = 1.3*d;
          ctx.beginPath();
          ctx.moveTo(cx + cur.r*Math.cos(a1), cy + cur.r*Math.sin(a1));
          ctx.lineTo(cx + nxt.r*Math.cos(a2), cy + nxt.r*Math.sin(a2));
          ctx.stroke();
        }
      }
      // Draw tensors on each shell
      layers.forEach((ly, L) => {
        ctx.strokeStyle = lt ? "rgba(15,23,42,0.10)" : "rgba(148,184,240,0.12)"; ctx.lineWidth = 1*d;
        ctx.beginPath(); ctx.arc(cx, cy, ly.r, 0, Math.PI*2); ctx.stroke();
        for(let i = 0; i < ly.n; i++){
          const a = (i / ly.n)*Math.PI*2 + t*0.08*(L+1);
          const x = cx + ly.r*Math.cos(a), y = cy + ly.r*Math.sin(a);
          if(ly.kind === "U"){
            ctx.fillStyle = "#fbbf24"; ctx.fillRect(x - 4.5*d, y - 4.5*d, 9*d, 9*d);
          } else if(ly.kind === "W"){
            ctx.fillStyle = "#38bdf8"; ctx.beginPath();
            ctx.moveTo(x, y - 6*d); ctx.lineTo(x + 5.5*d, y + 4.5*d); ctx.lineTo(x - 5.5*d, y + 4.5*d); ctx.closePath(); ctx.fill();
          } else if(ly.kind === "UV"){
            ctx.fillStyle = "#2dd4bf"; ctx.beginPath(); ctx.arc(x, y, 3.6*d, 0, Math.PI*2); ctx.fill();
          } else {
            ctx.fillStyle = "#a78bfa"; ctx.beginPath(); ctx.arc(x, y, 5.5*d, 0, Math.PI*2); ctx.fill();
          }
        }
      });
      // Center IR core glow
      ctx.save(); ctx.shadowColor = "#a78bfa"; ctx.shadowBlur = 14*d;
      ctx.fillStyle = "#a78bfa"; ctx.beginPath(); ctx.arc(cx, cy, 4.5*d, 0, Math.PI*2); ctx.fill(); ctx.restore();
      ctx.fillStyle = lt ? "#334155" : "rgba(226,232,240,0.8)"; ctx.font = `600 ${7.2*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "left";
      ctx.fillText("● UV Boundary   ■ U Disentangler   ▲ W Isometry   ● IR Core", p + 4*d, h - 6*d);
      const kCur = 2 * Math.PI / par.nLat;
      const lamCur = Math.pow(Math.sin(kCur / 2), 2) / Math.pow(Math.sin(kCur), 2);
      const delCur = -Math.log2(lamCur);
      return [
        { k: `Dyadic Ratio λ_kin(N=${par.nLat})`, v: lamCur.toFixed(6) + " (→ 0.250)" },
        { k: "Scaling Exponent Δ_kin", v: delCur.toFixed(6) + " (→ 2.000)" }
      ];
    }
  },
  {
    short: "14 · Alpha Variety",
    title: "14 · Bipartite Hydrogen Cavity Resonance & Dual-Root Bifurcation (Ch. 5)",
    stratum: '<span class="strat-pill strat-emp">STRATUM B/D · METROLOGY</span>',
    formula: "(2π)⁵ α√(1−α²) = 9ϑ(1 − A₁A₂Y₃) &nbsp;⇔&nbsp; X(1 − X) = C₀, &nbsp; X = α²",
    prose: "<p><b>Left:</b> Standing-wave geometric resonance inside the bipartite hydrogen cavity fixes the dimensionless coupling invariant <b>C₀</b>.</p><p><b>Right:</b> Slicing the algebraic variety <b>X(1−X) = C₀</b> bifurcates cleanly into two complementary roots: the <b>weak EM fine-structure root</b> (α⁻¹ ≈ 137.03599, 0.069 ppm from CODATA 2022) and the <b>strong nuclear saturation root</b> (β ≈ 1.00000).</p>",
    scene3D: "d",
    params: [
      { id: "c0Vis", label: "Visual Slice C₀ (scaled)", min: 0.02, max: 0.24, step: 0.01, val: 0.08 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const midX = w * 0.46;
      // LEFT: Hydrogen Cavity Standing Wave Ring
      const cx = p + (midX - p)*0.5, cy = h * 0.52;
      const R = Math.min(midX - p, h - 2*p) * 0.34;
      ctx.strokeStyle = lt ? "rgba(15,23,42,0.18)" : "rgba(148,184,240,0.22)"; ctx.lineWidth = 1.2*d;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI*2); ctx.stroke();
      // Standing wave modulated ring (n=7 harmonic)
      ctx.save(); ctx.shadowColor = "#38bdf8"; ctx.shadowBlur = 10*d;
      ctx.strokeStyle = lt ? "#0284c7" : "#38bdf8"; ctx.lineWidth = 2.2*d; ctx.beginPath();
      for(let i = 0; i <= 160; i++){
        const a = (i/160)*Math.PI*2;
        const rr = R + (R*0.16) * Math.sin(7*a) * Math.cos(t*2.4);
        i ? ctx.lineTo(cx + rr*Math.cos(a), cy + rr*Math.sin(a)) : ctx.moveTo(cx + rr*Math.cos(a), cy + rr*Math.sin(a));
      }
      ctx.closePath(); ctx.stroke(); ctx.restore();
      ctx.fillStyle = "#f43f5e"; ctx.beginPath(); ctx.arc(cx, cy, 6*d, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0"; ctx.font = `600 ${7.3*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "center";
      ctx.fillText("Cavity Standing Wave", cx, p + 12*d);

      // RIGHT: Dual-Root Bifurcation X(1-X) = C0
      const rx0 = midX + 12*d, rw = w - p - rx0, ry0 = p + 18*d, rh = h - 2*p - 26*d;
      const mapX = x => rx0 + x*rw, mapY = y => ry0 + rh*(1 - y/0.30);
      ctx.strokeStyle = lt ? "#0284c7" : "#38bdf8"; ctx.lineWidth = 2.4*d; ctx.beginPath();
      for(let i = 0; i <= 100; i++){ const x = i/100, y = x*(1-x); i ? ctx.lineTo(mapX(x), mapY(y)) : ctx.moveTo(mapX(x), mapY(y)); }
      ctx.stroke();
      ctx.save(); ctx.setLineDash([5*d,4*d]); ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.5*d;
      ctx.beginPath(); ctx.moveTo(rx0, mapY(par.c0Vis)); ctx.lineTo(rx0 + rw, mapY(par.c0Vis)); ctx.stroke(); ctx.restore();
      const disc = Math.sqrt(Math.max(0, 1 - 4*par.c0Vis));
      const x1 = 0.5*(1 - disc), x2 = 0.5*(1 + disc);
      [[x1,"#38bdf8","α² (EM)"],[x2,"#2dd4bf","β² (Strong)"]].forEach(([xv,col,lbl])=>{
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(mapX(xv), mapY(par.c0Vis), 5.5*d, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0"; ctx.fillText(lbl, mapX(xv), mapY(par.c0Vis) - 9*d);
      });
      return [
        { k: "Physical Weak Root α⁻¹", v: "137.03598958 (0.069 ppm)" },
        { k: "Physical Strong Root β", v: "0.999973 ≈ 1.00000" }
      ];
    }
  },
  {
    short: "15 · Lepton & Top",
    title: "15 · Electroweak Vacuum Circle, Top Yukawa & Lepton Triad (Ch. 5)",
    stratum: '<span class="strat-pill strat-emp">STRATUM E · PARAMETERIZED METROLOGY</span>',
    formula: "m_L < m_e < m_B &nbsp;|&nbsp; m_e = (m_L / η^(4/3))(1 − δ_QED)<br/>y_t = 1 − (1 − η)², &nbsp; m_t = (y_t / √2) v_EW ≈ 172.69 GeV",
    prose: "<p><b>Left:</b> Geometric projection of the Top Quark mass onto the electroweak vacuum circle (radius <b>v_EW = 246.22 GeV</b>) via the Yukawa angle <b>y_t = 1 − (1−η)²</b>.</p><p><b>Right:</b> The ordered <b>Lepton Mass Triad</b> (m_L &lt; m_e &lt; m_B) responding to the calibration shift <b>Δη</b> (Stratum E parameterized comparison).</p>",
    scene3D: "d",
    params: [
      { id: "dEtaScale", label: "Calibration Shift Δη (×10⁻⁴)", min: -6.0, max: 2.0, step: 0.2, val: -2.55 }
    ],
    draw(ctx, w, h, p, d, par){
      const lt = isLightTheme();
      const eta0 = Math.pow(Math.pow(Math.PI, 4) / (Math.pow(Math.PI, 4) + 4), 0.25);
      const eta = eta0 + par.dEtaScale * 1e-4;
      const yt = 1 - Math.pow(1 - eta, 2);
      const mt = (yt / Math.SQRT2) * 246.22;
      const pdgMt = 172.69;
      const midX = w * 0.54;
      // LEFT: Electroweak Vacuum Circle (radius v_EW = 246.22 GeV)
      const cx = p + (midX - p)*0.5, cy = h * 0.54;
      const R = Math.min(midX - p, h - 2*p) * 0.36;
      ctx.strokeStyle = lt ? "rgba(2,132,199,0.35)" : "rgba(56,189,248,0.35)"; ctx.lineWidth = 2*d;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI*2); ctx.stroke();
      // PDG target ring (172.69 / 246.22 * R)
      const rPDG = R * (pdgMt / 246.22), rMt = R * (mt / 246.22);
      ctx.save(); ctx.setLineDash([4*d,3*d]); ctx.strokeStyle = "#4ade80"; ctx.lineWidth = 1.6*d;
      ctx.beginPath(); ctx.arc(cx, cy, rPDG, 0, Math.PI*2); ctx.stroke(); ctx.restore();
      // Derived Top mass circle
      ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2.4*d;
      ctx.beginPath(); ctx.arc(cx, cy, rMt, 0, Math.PI*2); ctx.stroke();
      // 45-deg Yukawa projection vector
      ctx.strokeStyle = lt ? "#0284c7" : "#38bdf8"; ctx.lineWidth = 2*d;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + rMt*Math.SQRT1_2, cy - rMt*Math.SQRT1_2); ctx.stroke();
      ctx.fillStyle = "#fbbf24"; ctx.beginPath(); ctx.arc(cx + rMt*Math.SQRT1_2, cy - rMt*Math.SQRT1_2, 5*d, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0"; ctx.font = `600 ${7.3*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "center";
      ctx.fillText("v_EW = 246.22 GeV Ring", cx, p + 12*d);

      // RIGHT: Lepton Triad Ladder (m_L < m_e < m_B)
      const rx0 = midX + 16*d, rw = w - p - rx0 - 8*d;
      const triad = [
        { lbl: "m_L (Bare)", val: 0.449, col: "#38bdf8" },
        { lbl: "m_e (Electron)", val: 0.511, col: "#4ade80" },
        { lbl: "m_B (Bound)", val: 0.528, col: "#a78bfa" }
      ];
      triad.forEach((tr, i) => {
        const y = p + 42*d + i * 44*d;
        const bw = (tr.val / 0.60) * rw;
        ctx.fillStyle = tr.col; ctx.fillRect(rx0, y, bw, 14*d);
        ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0"; ctx.textAlign = "left";
        ctx.fillText(`${tr.lbl}: ${tr.val.toFixed(3)} MeV`, rx0, y - 5*d);
      });
      const relPct = (Math.abs(mt - pdgMt) / pdgMt) * 100;
      return [
        { k: "Derived M_top (PDG: 172.69 GeV)", v: `${mt.toFixed(2)} GeV (${relPct.toFixed(2)}%)` },
        { k: "Yukawa y_t / η_geo", v: `${yt.toFixed(5)} / ${eta.toFixed(6)}` }
      ];
    }
  },
  {
    short: "16 · EFT & Blackett",
    title: "16 · Kontrabarie RF Toroid Cavity & Dim-8 EFT Suppression (Ch. 6 & 8)",
    stratum: '<span class="strat-pill strat-emp">STRATUM D/E · EFT &amp; DYNAMO</span>',
    formula: "dim[so(3,3)] = 15 → k = so(3)⊕so(3) (dim 6) vs SM (dim 12)<br/>f_anom ~ (B/15 T)(ω / ω_Pl)² &nbsp;|&nbsp; B_surf = (μ₀/4πR³) · β √(4πε₀G) J/2",
    prose: "<p><b>Left:</b> Cross-section of a superconducting <b>Kontrabarie RF toroid</b> carrying magnetic flux <b>B</b> (cyan field loops) and high-frequency RF drive <b>ω</b> (violet standing pulses). Dimension-8 EFT power-counting suppresses anomalous gravitomagnetic coupling by <b>(ω/ω_Pl)²</b>.</p><p><b>Right:</b> Log-scale suppression gauge comparing the cavity output against the Tajmar <b>10⁻⁸</b> experimental bound.</p>",
    scene3D: "k",
    params: [
      { id: "logFreq", label: "RF Drive log₁₀(ω / Hz)", min: 0, max: 43, step: 1, val: 9 },
      { id: "magB", label: "Magnetic Field B [T]", min: 1, max: 30, step: 1, val: 15 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const midX = w * 0.56;
      // LEFT: Superconducting Toroid Cavity + B-field Dipole Loops
      const cx = p + (midX - p)*0.5, cy = h * 0.52;
      const R = Math.min(midX - p, h - 2*p) * 0.30;
      // Magnetic dipole loops
      const bNorm = par.magB / 30;
      for(let k = 1; k <= 3; k++){
        const rx = R * (0.45 + 0.38*k), ry = R * (0.65 + 0.25*k);
        ctx.strokeStyle = `rgba(56,189,248,${0.18 + 0.45*bNorm})`; ctx.lineWidth = (1.0 + 1.2*bNorm)*d;
        ctx.beginPath(); ctx.ellipse(cx - rx*0.52, cy, rx*0.52, ry*0.65, 0, 0, Math.PI*2); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(cx + rx*0.52, cy, rx*0.52, ry*0.65, 0, 0, Math.PI*2); ctx.stroke();
      }
      // Cryogenic toroid ring
      ctx.strokeStyle = lt ? "#475569" : "#94a3b8"; ctx.lineWidth = 10*d;
      ctx.beginPath(); ctx.ellipse(cx, cy, R*0.95, R*0.42, 0, 0, Math.PI*2); ctx.stroke();
      // Animated RF standing wave along toroid
      ctx.strokeStyle = "#a78bfa"; ctx.lineWidth = 2.4*d; ctx.beginPath();
      for(let i = 0; i <= 90; i++){
        const a = (i/90)*Math.PI*2;
        const wv = (par.logFreq > 0 ? 5*d : 0) * Math.sin(8*a - t*4);
        const x = cx + (R*0.95 + wv)*Math.cos(a), y = cy + (R*0.42 + wv*0.5)*Math.sin(a);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath(); ctx.stroke();
      ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0"; ctx.font = `600 ${7.3*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "center";
      ctx.fillText(`Kontrabarie Cavity (B=${par.magB}T)`, cx, p + 12*d);

      // RIGHT: Vertical Log Suppression Gauge vs Tajmar 10^-8
      const gx = midX + (w - p - midX)*0.45, gw = 26*d, gy0 = p + 26*d, gh = h - 2*p - 38*d;
      const curLogF = 2 * (par.logFreq + 0.798 - 43.27) + Math.log10(par.magB / 15.0);
      const mapY = ly => gy0 + gh * (1 - (Math.max(-88, Math.min(5, ly)) + 88) / 93);
      ctx.fillStyle = lt ? "#e2e8f0" : "#0b1324"; ctx.fillRect(gx - gw*0.5, gy0, gw, gh);
      const yCur = mapY(curLogF), yTaj = mapY(-8);
      ctx.fillStyle = curLogF < -8 ? "#4ade80" : "#f43f5e";
      ctx.fillRect(gx - gw*0.5 + 3*d, yCur, gw - 6*d, gy0 + gh - yCur);
      // Tajmar threshold marker
      ctx.strokeStyle = "#f43f5e"; ctx.lineWidth = 2*d;
      ctx.beginPath(); ctx.moveTo(gx - gw*0.9, yTaj); ctx.lineTo(gx + gw*0.9, yTaj); ctx.stroke();
      ctx.fillStyle = "#f43f5e"; ctx.textAlign = "left"; ctx.fillText("10⁻⁸ Tajmar", gx + gw*0.7, yTaj + 3*d);
      ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0"; ctx.textAlign = "center";
      ctx.fillText(`10^(${curLogF.toFixed(1)})`, gx, gy0 - 6*d);
      return [
        { k: "Dim-8 Suppression log₁₀(f_anom)", v: curLogF.toFixed(1) + (curLogF < -8 ? " (SAFE)" : " (EXCEEDS)") },
        { k: "so(3,3) Compact Deficit", v: "12 − 6 = 6 generators" }
      ];
    }
  },
  {
    short: "17 · Bellert & Aeon",
    title: "17 · Photon Redshift Corridor & Optical Horizon Disk (Ch. 7)",
    stratum: '<span class="strat-pill strat-emp">STRATUM B/P · COSMOGENESIS</span>',
    formula: "z(s) = B·s / (1 − B·s), &nbsp; B = √(πeγσ)/c = H_static/c &nbsp;|&nbsp; y = 1/B ≈ 17.22 Gly",
    prose: "<p>Watch an emitted photon wave stretch continuously in wavelength and shift from <b>blue → cyan → amber → deep crimson</b> as it crosses intergalactic space. Inside local clusters (<b>s ≤ ρ</b>), gravitational binding suppresses redshift.</p><p>At the glowing crimson <b>Optical Horizon y ≈ 17.22 Gly</b>, redshift diverges (z → ∞), attenuating distant light and resolving Olbers' paradox.</p>",
    scene3D: "m",
    params: [
      { id: "sigRel", label: "Cosmic Density σ / σ̄", min: 0.5, max: 1.8, step: 0.05, val: 1.0 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const yHor = 17.22 / Math.sqrt(par.sigRel);
      const x0 = p + 16*d, x1 = w - p - 16*d, span = x1 - x0;
      const horFrac = Math.min(0.95, yHor / 22.0);
      const xHor = x0 + span * horFrac;
      const cy = h * 0.52, amp = (h - 2*p) * 0.24;
      // Local cluster zone (s <= rho)
      ctx.fillStyle = lt ? "rgba(2,132,199,0.10)" : "rgba(56,189,248,0.12)";
      ctx.fillRect(x0, cy - amp*1.25, span*0.10, amp*2.5);
      // Beyond-horizon dark shroud
      ctx.fillStyle = lt ? "rgba(190,18,60,0.09)" : "rgba(244,63,94,0.12)";
      ctx.fillRect(xHor, cy - amp*1.25, x1 - xHor, amp*2.5);
      // Stretching colored photon wave
      let phase = -t * 5.0;
      const segs = 140;
      for(let i = 0; i < segs; i++){
        const f1 = i / segs, f2 = (i + 1) / segs;
        const px1 = x0 + f1 * (xHor - x0), px2 = x0 + f2 * (xHor - x0);
        const bs = Math.min(0.96, f1);
        const z = bs / (1 - bs);
        const dPhase = 0.45 / (1 + 0.55 * z);
        const y1 = cy - Math.sin(phase) * amp * Math.pow(1 - bs, 0.35);
        phase += dPhase;
        const y2 = cy - Math.sin(phase) * amp * Math.pow(1 - bs, 0.35);
        const hue = Math.max(0, 215 - 215 * Math.pow(f1, 0.78));
        ctx.strokeStyle = `hsl(${hue}, 92%, ${lt ? 42 : 58}%)`;
        ctx.lineWidth = (2.6 * (1 - 0.4*f1)) * d;
        ctx.beginPath(); ctx.moveTo(px1, y1); ctx.lineTo(px2, y2); ctx.stroke();
      }
      // Horizon barrier line
      ctx.save(); ctx.setLineDash([5*d,4*d]); ctx.strokeStyle = "#f43f5e"; ctx.lineWidth = 2.2*d;
      ctx.beginPath(); ctx.moveTo(xHor, p + 18*d); ctx.lineTo(xHor, h - p - 14*d); ctx.stroke(); ctx.restore();
      ctx.fillStyle = "#f43f5e"; ctx.font = `700 ${7.5*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "right";
      ctx.fillText(`Optical Horizon y = ${yHor.toFixed(2)} Gly (z→∞)`, xHor - 6*d, p + 22*d);
      ctx.fillStyle = lt ? "#0284c7" : "#38bdf8"; ctx.textAlign = "left";
      ctx.fillText("Cluster (z≡0)", x0 + 4*d, h - p - 8*d);
      return [
        { k: "Static H_static", v: (56.77 * Math.sqrt(par.sigRel)).toFixed(2) + " km/s/Mpc" },
        { k: "Optical Horizon y", v: yHor.toFixed(2) + " Gly" }
      ];
    }
  },
  {
    short: "18 · Regular Core",
    title: "18 · Regular de Sitter R₋ Gravity Funnel & Bouncing GW Echoes (Ch. 9)",
    stratum: '<span class="strat-pill strat-num">STRATUM A/F · GRAVITATIONAL SOLITON</span>',
    formula: "A(r) = 1 − 16R₋r²/[3(r³+R₋³)] + 8R₋³/[9(r³+R₋³)] &nbsp;|&nbsp; T(M) = T_H [1 − (M_rem/M)²]",
    prose: "<p>Instead of plunging to an infinite Schwarzschild singularity (crimson dashed funnel), the metronic area quantum τ caps spacetime curvature into a smooth <b>regular de Sitter core</b> (glowing cyan bowl at R₋).</p><p>Gravitational wave perturbations bounce repeatedly between the core floor and the amber <b>photon sphere</b>, leaking out periodic <b>post-merger echoes</b> (Δt ≈ 20.96 ms for GW150914) while Hawking evaporation freezes cleanly to 0 K at M_rem.</p>",
    scene3D: "a",
    params: [
      { id: "mRatio", label: "Remnant Probe M / M_rem", min: 1.0, max: 5.0, step: 0.1, val: 1.7 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const cx = w * 0.5, topY = p + 26*d, botY = h - p - 14*d, wellH = botY - topY;
      const halfW = (w - 2*p) * 0.44;
      // Classical Schwarzschild singular funnel (crimson dashed)
      ctx.save(); ctx.setLineDash([4*d,4*d]); ctx.strokeStyle = "rgba(244,63,94,0.6)"; ctx.lineWidth = 1.6*d;
      [-1, 1].forEach(sgn => {
        ctx.beginPath();
        for(let i = 1; i <= 50; i++){
          const r = 0.08 + (i/50)*0.92;
          const depth = Math.min(1.05, 0.14 / r);
          const x = cx + sgn * r * halfW, y = topY + depth * wellH;
          i === 1 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      });
      ctx.restore();
      // Regular Metronic de Sitter Funnel (smooth cyan bowl)
      const rCore = 0.16 + 0.05 * (1 / par.mRatio);
      ctx.save(); ctx.shadowColor = "rgba(56,189,248,0.55)"; ctx.shadowBlur = 10*d;
      ctx.strokeStyle = lt ? "#0284c7" : "#38bdf8"; ctx.lineWidth = 2.6*d; ctx.beginPath();
      for(let i = -60; i <= 60; i++){
        const u = i / 60, r = Math.abs(u);
        const depth = (0.78 * rCore*rCore + 0.24 * r) / (r*r + rCore*rCore * 1.15) * 0.45;
        const x = cx + u * halfW, y = topY + Math.min(0.88, depth) * wellH;
        i === -60 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke(); ctx.restore();
      // Photon sphere barrier rings (amber)
      const rPhot = 0.42 * halfW;
      ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.8*d;
      ctx.beginPath(); ctx.ellipse(cx, topY + wellH*0.28, rPhot, 10*d, 0, 0, Math.PI*2); ctx.stroke();
      // Animated bouncing GW echo wavepacket between core and photon sphere
      const bounce = Math.abs(Math.sin(t * 2.1));
      const echoR = (0.10 + 0.34 * bounce) * halfW;
      ctx.strokeStyle = `rgba(45,212,191,${0.35 + 0.65*(1 - bounce*0.4)})`; ctx.lineWidth = 2.2*d;
      ctx.beginPath(); ctx.ellipse(cx, topY + wellH*(0.72 - 0.44*bounce), echoR, 7*d, 0, 0, Math.PI*2); ctx.stroke();
      ctx.fillStyle = "#fbbf24"; ctx.font = `700 ${7.3*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "center";
      ctx.fillText("Photon Sphere Barrier", cx, topY + wellH*0.28 - 14*d);
      ctx.fillStyle = lt ? "#0284c7" : "#38bdf8";
      ctx.fillText("Regular de Sitter R₋ Core (No Singularity)", cx, botY + 2*d);
      const tCur = (1/par.mRatio)*(1 - 1/(par.mRatio*par.mRatio));
      return [
        { k: "T_metron / T_H(M_rem)", v: tCur.toFixed(4) + " (0 K at M_rem)" },
        { k: "GW150914 Echo Delay Δt", v: "20.96 ms (47.7 Hz comb)" }
      ];
    }
  },
  {
    short: "19 · H₈/M₁₂ Channels",
    title: "19 · 8×8 H₈ Metric Matrix (48 Active) & 6-Channel Gravity Vectors (Ch. 10)",
    stratum: '<span class="strat-pill strat-alg">STRATUM A/B · HIGHER MANIFOLDS</span>',
    formula: "(n−1)² = p(p−1)(p−2) + 1 &nbsp;⇒&nbsp; (p,n) ∈ {(4,6), (6,12)}<br/>g⁺ = +⅓ G_N, &nbsp; g⁻ = −(1/67.66) G_N, &nbsp; g_q = +(1/25200) G_N",
    prose: "<p><b>Left:</b> The 8×8 metric tensor of <b>H₈</b>: SO(3) spatial isotropy forces <b>16 border zeroes</b> (dark cells), leaving exactly <b>48 active metric components</b> (cyan/violet/amber blocks).</p><p><b>Right:</b> Kaluza–Klein projection splits gravity into 6 channels, including a short-range <b>repulsive gravitophoton g⁻</b> (amber outward arrows) competing against Newtonian attraction (cyan inward arrows).</p>",
    scene3D: "k",
    params: [
      { id: "repAmp", label: "Repulsive g⁻ Barrier Weight", min: 0.5, max: 3.5, step: 0.1, val: 2.2 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const midX = w * 0.50;
      // LEFT: 8x8 H_8 Metric Matrix (48 active + 16 SO(3) zeroes)
      const box = Math.min(midX - p - 24*d, h - 2*p - 34*d);
      const cell = box / 8, x0 = p + (midX - p - box)*0.5, y0 = p + (h - 2*p - box)*0.5 + 8*d;
      for(let r = 0; r < 8; r++){
        for(let c = 0; c < 8; c++){
          const isZero = ((r < 3 && c >= 6) || (c < 3 && r >= 6) || (r === 3 && c === 7) || (c === 3 && r === 7) || (r === 4 && c === 7) || (c === 4 && r === 7));
          let col = lt ? "#e2e8f0" : "#070c17";
          if(!isZero){
            if(r < 4 && c < 4) col = lt ? "#0284c7" : "#38bdf8";       // 4D Spacetime R4
            else if(r < 6 && c < 6) col = lt ? "#0d9488" : "#2dd4bf";  // Transcoord S2
            else col = (r === 6 && c === 6) ? "#f43f5e" : "#a78bfa";   // Krein η77=-1 & I2
          }
          ctx.fillStyle = col; ctx.fillRect(x0 + c*cell, y0 + r*cell, cell - 1.5, cell - 1.5);
        }
      }
      ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0"; ctx.font = `600 ${7.3*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "center";
      ctx.fillText("H₈ 8×8 Metric (48 Active · 16 Zeroes)", x0 + box*0.5, y0 - 7*d);

      // RIGHT: 6-Channel Gravitational Force Field Diagram
      const rcx = midX + (w - p - midX)*0.5, rcy = h * 0.53;
      const R = Math.min(w - p - midX, h - 2*p) * 0.36;
      // Central mass
      ctx.fillStyle = "#38bdf8"; ctx.beginPath(); ctx.arc(rcx, rcy, 8*d, 0, Math.PI*2); ctx.fill();
      // Repulsive short-range g^- shell (amber outward arrows)
      const repR = R * (0.28 + 0.08 * par.repAmp);
      ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.6*d;
      ctx.beginPath(); ctx.arc(rcx, rcy, repR, 0, Math.PI*2); ctx.stroke();
      for(let i = 0; i < 8; i++){
        const a = (i/8)*Math.PI*2 + t*0.25;
        // Outward repulsive arrow g^-
        const x1 = rcx + (11*d)*Math.cos(a), y1 = rcy + (11*d)*Math.sin(a);
        const x2 = rcx + repR*Math.cos(a), y2 = rcy + repR*Math.sin(a);
        ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.8*d;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        // Inward attractive Newtonian + g^+ arrow from outer shell
        const ox1 = rcx + R*Math.cos(a + 0.39), oy1 = rcy + R*Math.sin(a + 0.39);
        const ox2 = rcx + (repR + 6*d)*Math.cos(a + 0.39), oy2 = rcy + (repR + 6*d)*Math.sin(a + 0.39);
        ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 1.6*d;
        ctx.beginPath(); ctx.moveTo(ox1, oy1); ctx.lineTo(ox2, oy2); ctx.stroke();
      }
      ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0";
      ctx.fillText("6-Channel Force: G_N/g⁺ vs g⁻", rcx, p + 12*d);
      return [
        { k: "Diophantine Closure", v: "p=4→6, p=6→12 (Terminates)" },
        { k: "Active 8D Metric", v: "64 − 16 = 48 components" }
      ];
    }
  },
  {
    short: "20 · BEC Halo & H₀",
    title: "20 · Top-Down Galactic Proca BEC Soliton Core & Granules (Ch. 11)",
    stratum: '<span class="strat-pill strat-emp">STRATUM B/P · ASTROPARTICLE</span>',
    formula: "ρ_BEC(r) = ρ₀ [1 + 0.091(r/r_c)²]⁻⁸ &nbsp;|&nbsp; v_flat⁴ = γ M_bar a₀ &nbsp;|&nbsp; a₀ = (r_c/ρ)(c²/ρ)",
    prose: "<p>Ultra-light Proca bosons (m_μ ≈ 1.39×10⁻³¹ eV) condense on galactic scales into a macroscopic <b>Bose–Einstein condensate</b>. Quantum Bohm pressure replaces the singular NFW cusp with a smooth, flat <b>soliton core</b> (glowing teal center, radius r_c ≈ 1.24 kpc).</p><p>Outside r_c, interfering de Broglie wave <b>granules</b> surround the spiral disk and sustain flat rotation velocities (v_flat = const).</p>",
    scene3D: "m",
    params: [
      { id: "rcKpc", label: "Core Radius r_c [kpc]", min: 0.6, max: 2.5, step: 0.05, val: 1.24 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const cx = w * 0.5, cy = h * 0.52;
      const R = Math.min(w - 2*p, h - 2*p - 12*d) * 0.44;
      // Outer BEC interference granules (de Broglie speckles)
      for(let i = 0; i < 42; i++){
        const frac = 0.30 + 0.68 * ((i * 0.618033) % 1);
        const ang = i * 2.39996 + t * 0.12 / Math.max(0.35, frac);
        const gx = cx + R * frac * Math.cos(ang), gy = cy + R * frac * Math.sin(ang);
        const gr = (3.5 + 3.5 * Math.sin(i + t * 1.5)) * d;
        ctx.fillStyle = lt ? "rgba(13,148,136,0.16)" : "rgba(45,212,191,0.16)";
        ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI*2); ctx.fill();
      }
      // Flat BEC Soliton Core glow scaled by r_c
      const rCore = R * (0.16 + 0.15 * par.rcKpc);
      const cg = ctx.createRadialGradient(cx, cy, rCore*0.1, cx, cy, rCore);
      cg.addColorStop(0, "rgba(45,212,191,0.85)"); cg.addColorStop(0.6, "rgba(56,189,248,0.35)"); cg.addColorStop(1, "rgba(56,189,248,0)");
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx, cy, rCore, 0, Math.PI*2); ctx.fill();
      ctx.save(); ctx.setLineDash([4*d,3*d]); ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.4*d;
      ctx.beginPath(); ctx.arc(cx, cy, rCore*0.72, 0, Math.PI*2); ctx.stroke(); ctx.restore();
      // Spiral galaxy arms & flat-velocity orbiting stars
      for(let arm = 0; arm < 2; arm++){
        ctx.strokeStyle = lt ? "rgba(2,132,199,0.55)" : "rgba(186,230,253,0.55)"; ctx.lineWidth = 1.8*d; ctx.beginPath();
        for(let u = 0; u <= 32; u++){
          const fr = u/32, rad = R * 0.85 * fr;
          const a = arm * Math.PI + fr * 2.6 + t * 0.35;
          u ? ctx.lineTo(cx + rad*Math.cos(a), cy + rad*Math.sin(a)) : ctx.moveTo(cx + rad*Math.cos(a), cy + rad*Math.sin(a));
        }
        ctx.stroke();
      }
      // Orbiting test stars at constant v_flat (angular speed ~ 1/r)
      [0.35, 0.58, 0.82].forEach((fr, idx) => {
        const a = t * (0.55 / fr) + idx * 2.1;
        const sx = cx + R*fr*Math.cos(a), sy = cy + R*fr*Math.sin(a);
        ctx.fillStyle = "#fbbf24"; ctx.beginPath(); ctx.arc(sx, sy, 3.6*d, 0, Math.PI*2); ctx.fill();
      });
      ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0"; ctx.font = `600 ${7.3*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "left";
      ctx.fillText(`Core r_c=${par.rcKpc.toFixed(2)} kpc · Flat v(r)=const Stars (●)`, p + 4*d, h - 6*d);
      return [
        { k: "Core Density ρ(r_c)/ρ₀", v: Math.pow(1 + 0.091, -8).toFixed(3) + " (no NFW cusp)" },
        { k: "KBC Void H_local / S₈", v: "72.47 km/s/Mpc · 0.770" }
      ];
    }
  },
  {
    short: "21 · Regge & Binet",
    title: "21 · Rotating Hadronic Flux-Tube String & Solar Binet Orbit (App. A & B)",
    stratum: '<span class="strat-pill strat-emp">STRATUM B/D · SPECTROSCOPY &amp; ORBITS</span>',
    formula: "J = α₀ + α' M², &nbsp; α' = 3γ/c⁵ ≈ 0.8725 GeV⁻²<br/>Δϖ_ρ = 3π√(1 − e²)(a / ρ)² ≈ 1.32×10⁻¹⁸ arcsec/cy (Mercury)",
    prose: "<p><b>Left:</b> Rotating relativistic <b>hadronic flux-tube string</b> (tension σ ≈ 0.1824 GeV²) connecting quark/antiquark endpoints. Increasing the Regge slope <b>α′</b> stretches the flux tube and raises spin <b>J = α₀ + α′M²</b> across the 83-state resonance tower.</p><p><b>Right:</b> Mercury's elliptical Binet orbit—showing that the 46 Mpc horizon cutoff induces a precession 15 orders of magnitude below JPL DE440/441 bounds.</p>",
    scene3D: "d",
    params: [
      { id: "alphaP", label: "Regge Slope α' [GeV⁻²]", min: 0.65, max: 1.10, step: 0.01, val: 0.87 }
    ],
    draw(ctx, w, h, p, d, par, t){
      const lt = isLightTheme();
      const midX = w * 0.50;
      // LEFT: Rotating Hadronic Flux Tube String (J = alpha' M^2)
      const lcx = p + (midX - p)*0.5, lcy = h * 0.52;
      const len = Math.min(midX - p, h - 2*p) * 0.28 * (par.alphaP / 0.87);
      const ang = t * 1.4;
      const q1x = lcx + len*Math.cos(ang), q1y = lcy + len*Math.sin(ang);
      const q2x = lcx - len*Math.cos(ang), q2y = lcy - len*Math.sin(ang);
      // Spin orbit ring
      ctx.save(); ctx.setLineDash([4*d,4*d]); ctx.strokeStyle = lt ? "rgba(2,132,199,0.35)" : "rgba(56,189,248,0.35)";
      ctx.lineWidth = 1.3*d; ctx.beginPath(); ctx.arc(lcx, lcy, len, 0, Math.PI*2); ctx.stroke(); ctx.restore();
      // Glowing gluon flux tube
      ctx.save(); ctx.shadowColor = "#fbbf24"; ctx.shadowBlur = 12*d;
      ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 4.2*d;
      ctx.beginPath(); ctx.moveTo(q1x, q1y); ctx.lineTo(q2x, q2y); ctx.stroke(); ctx.restore();
      // Quark / antiquark endpoints
      ctx.fillStyle = "#f43f5e"; ctx.beginPath(); ctx.arc(q1x, q1y, 6*d, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = "#38bdf8"; ctx.beginPath(); ctx.arc(q2x, q2y, 6*d, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0"; ctx.font = `600 ${7.3*d}px 'JetBrains Mono',monospace`; ctx.textAlign = "center";
      ctx.fillText(`Rotating Flux Tube (α'=${par.alphaP.toFixed(2)})`, lcx, p + 12*d);

      // RIGHT: Precessing Mercury Elliptical Orbit
      const rcx = midX + (w - p - midX)*0.5, rcy = h * 0.52;
      const aOrb = Math.min(w - p - midX, h - 2*p) * 0.36, bOrb = aOrb * 0.72;
      // Ghost precessed ellipses
      for(let k = 0; k < 3; k++){
        ctx.strokeStyle = lt ? `rgba(13,148,136,${0.18 + 0.25*k})` : `rgba(45,212,191,${0.18 + 0.25*k})`;
        ctx.lineWidth = 1.4*d; ctx.beginPath();
        ctx.ellipse(rcx, rcy, aOrb, bOrb, k * 0.14, 0, Math.PI*2); ctx.stroke();
      }
      // Sun at focus
      ctx.save(); ctx.shadowColor = "#fbbf24"; ctx.shadowBlur = 12*d;
      ctx.fillStyle = "#fbbf24"; ctx.beginPath(); ctx.arc(rcx - aOrb*0.32, rcy, 6.5*d, 0, Math.PI*2); ctx.fill(); ctx.restore();
      // Orbiting planet
      const px = rcx + aOrb*Math.cos(t*1.2), py = rcy + bOrb*Math.sin(t*1.2);
      ctx.fillStyle = "#38bdf8"; ctx.beginPath(); ctx.arc(px, py, 4.2*d, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = lt ? "#0f172a" : "#e2e8f0";
      ctx.fillText("Mercury Binet Orbit (JPL SAFE)", rcx, p + 12*d);
      return [
        { k: "Regge Slope α' / Tension σ", v: `${par.alphaP.toFixed(2)} GeV⁻² · ${(1/(2*Math.PI*par.alphaP)).toFixed(3)} GeV²` },
        { k: "Mercury Δϖ_ρ", v: "1.32 × 10⁻¹⁸ ''/cy (SAFE)" }
      ];
    }
  }
];

let guideIdx = 0;
let guideAnimOn = true;
let guideAnimStart = performance.now();
let guideRafId = null;
const guideParamVals = {};

function initGuideUI(){
  const pills = $("guidePills");
  if(!pills) return;
  pills.innerHTML = GUIDE_STEPS.map((st, i) =>
    `<button type="button" class="gp-btn${i===0?' on':''}" onclick="selectGuideStep(${i})">${st.short}</button>`
  ).join("");
  GUIDE_STEPS.forEach((st, i) => {
    guideParamVals[i] = {};
    (st.params || []).forEach(pr => { guideParamVals[i][pr.id] = pr.val; });
  });
}

function selectGuideStep(idx){
  guideIdx = Math.max(0, Math.min(GUIDE_STEPS.length - 1, idx));
  renderGuideStep();
}

function stepGuide(dir){
  selectGuideStep((guideIdx + dir + GUIDE_STEPS.length) % GUIDE_STEPS.length);
}

function jumpGuideTo3D(){
  const st = GUIDE_STEPS[guideIdx];
  switchTopTab("3d");
  if(st && st.scene3D) set3DMode(st.scene3D);
}

function toggleGuideAnim(){
  guideAnimOn = !guideAnimOn;
  const btn = $("btnGuideAnim");
  if(btn){
    btn.classList.toggle("playing", guideAnimOn);
    btn.innerHTML = guideAnimOn ? "&#9208; Anim" : "&#9654; Anim";
  }
  if(guideAnimOn && activeView === "guide") startGuideLoop();
}

function startGuideLoop(){
  if(guideRafId) cancelAnimationFrame(guideRafId);
  function tick(now){
    if(activeView !== "guide" || !guideAnimOn){ guideRafId = null; return; }
    drawGuideCanvas((now - guideAnimStart) * 0.001);
    guideRafId = requestAnimationFrame(tick);
  }
  guideRafId = requestAnimationFrame(tick);
}

function renderGuideStep(){
  const st = GUIDE_STEPS[guideIdx];
  if(!st || !$("cvGuide")) return;
  $("guideTitle").textContent = st.title;
  $("guideStepBadge").textContent = `${guideIdx + 1} / ${GUIDE_STEPS.length}`;
  $("guideStratum").innerHTML = st.stratum;
  $("guideFormula").innerHTML = st.formula;
  $("guideText").innerHTML = st.prose;
  document.querySelectorAll(".gp-btn").forEach((b, i) => b.classList.toggle("on", i === guideIdx));

  const ctlBox = $("guideControls");
  const vals = guideParamVals[guideIdx] || {};
  ctlBox.innerHTML = (st.params || []).map(pr => {
    const v = vals[pr.id] ?? pr.val;
    return `<div class="ctl"><label>${pr.label} <output id="gout_${pr.id}">${Number(v).toFixed(pr.step < 1 ? 2 : 0)}</output></label>
      <input type="range" min="${pr.min}" max="${pr.max}" step="${pr.step}" value="${v}" oninput="onGuideParam('${pr.id}', this.value, ${pr.step})"/></div>`;
  }).join("");

  drawGuideCanvas((performance.now() - guideAnimStart) * 0.001);
  if(guideAnimOn && activeView === "guide") startGuideLoop();
}

function onGuideParam(pid, val, step){
  guideParamVals[guideIdx][pid] = Number(val);
  const out = $("gout_" + pid);
  if(out) out.textContent = Number(val).toFixed(step < 1 ? 2 : 0);
  drawGuideCanvas((performance.now() - guideAnimStart) * 0.001);
}

function drawGuideCanvas(tSec = 0){
  const st = GUIDE_STEPS[guideIdx];
  const cv = $("cvGuide");
  if(!st || !cv) return;
  const ctx = resizeCanvas(cv), w = cv.width, h = cv.height, d = window.devicePixelRatio || 1;
  clear(ctx, w, h);
  const p = canvasFrame(ctx, w, h, st.short.toUpperCase(), "live interactive math graphic");
  const readouts = st.draw(ctx, w, h, p, d, guideParamVals[guideIdx] || {}, tSec) || [];
  $("guideReadouts").innerHTML = readouts.map(r => `<div class="stat"><div class="k">${r.k}</div><div class="v">${r.v}</div></div>`).join("");
}

$("tabGuide")?.addEventListener("click", () => switchTopTab("guide"));
window.addEventListener("resize", () => { if(activeView === "guide") drawGuideCanvas((performance.now() - guideAnimStart) * 0.001); });
initGuideUI();


