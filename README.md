# EMG Metronic Lab — 7-Tier Audit · Live Trajectories · Full Harness

[![Python 3.12 (Pyodide)](https://img.shields.io/badge/Python-3.12%20(Pyodide)-3776AB?logo=python&logoColor=white)](https://pyodide.org)
[![WebGL2](https://img.shields.io/badge/Graphics-WebGL2-990000?logo=webgl&logoColor=white)](https://webgl.org)
[![Architecture](https://img.shields.io/badge/Architecture-Zero--Backend%20SPA-2ea44f)](#architecture--technical-design)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://choosealicense.com)

**EMG Metronic Lab** (`MetaSympl3x/EMG-Lab`) is a self-contained, browser-native computational laboratory, interactive mathematical textbook, and multi-tier verification harness for **Emergent Metronic Geometry (EMG)**. Built entirely inside a zero-backend single-page architecture (`index.html`), it couples a **60 FPS WebGL2 Framebuffer Object (FBO) PDE & 3D rendering engine** with an asynchronous **Pyodide (Python 3.12 + NumPy + SciPy) Web Worker** to run live topological, quantum-spectral, and field-particle simulations directly in the browser.

![EMG Metronic Lab Preview](./preview.png)

---

## Table of Contents

- [Architecture & Technical Design](#architecture--technical-design)
- [3D WebGL2 & FBO Regimes (10 Interactive Scenes)](#1-3d-webgl2--fbo-regimes-10-interactive-scenes)
- [Hands-On Simulation Labs (8 Sandboxes)](#2-hands-on-simulation-labs-8-sandboxes)
- [7-Tier Audit Console, Metrology & 2D Panels](#3-7-tier-audit-console-metrology--2d-panels)
- [Interactive Theory Walkthrough (21 Modules)](#4-interactive-theory-walkthrough-21-modules)
- [Mathematical Formulations Simulated](#mathematical-formulations-simulated)
- [Controls & Keyboard Shortcuts](#controls--keyboard-shortcuts)
- [Getting Started](#getting-started)
- [Scope & Scientific Disclaimer](#scope--scientific-disclaimer)
- [License](#license)

---

## Architecture & Technical Design

- **Dual-Thread Execution:** Heavy numerical eigensolvers, tensor-network contractions (DMRG / Sheaf-PEPS), and full theory audits execute off-main-thread inside a **Pyodide Web Worker** (`Python 3.12`, `NumPy`, `SciPy`, `Master-Harness.py`), keeping the **60 FPS WebGL2 UI** responsive with zero frame drops.
- **Instant Cached Boot + Live Runtime:** Pre-computed diagnostic baselines load immediately on startup (`CACHED RESULTS`), while booting the Python Web Worker unlocks live script execution, custom solver ladders, and full 83-state spectrum sweeps.
- **GPU-Accelerated Field Dynamics:** Uses **WebGL2 FBO** ping-pong buffers for real-time 3D Klein-Gordon / Proca PDE integration, Unreal Bloom post-processing, cross-section slicing, and resilient WebGL context-loss recovery.
- **Reproducible Provenance & Telemetry:** Includes frame scrubbing, hover telemetry, baseline pinning, URL state sharing, and deterministic export of audit ledgers (`.json`, `.md`, `.log`, and `.png`).

---

## Core Capabilities

### 1. 3D WebGL2 & FBO Regimes (10 Interactive Scenes)

Switch seamlessly across 10 specialized 3D physical and topological regimes with adjustable camera presets (`Iso`, `Top`, `Core`), cross-section Y-slicing, Unreal Bloom controls, and live **Hodge decomposition color-coding** (**Cyan** = exact/gradient, **Violet** = coexact/circulation, **Amber** = harmonic zero-mode, **Red** = total field force, **Yellow** = particle velocity):

| # | Hotkey | 3D Regime | Key Observables & Controls |
| :-: | :-: | :--- | :--- |
| **1** | `d` | **Charged Hadronic Soliton & $(P,Q)$ Knot** | 21 canonical states ($p^+, n^0, \pi^+, \mu^-, \Lambda^0, \Omega^-$), poloidal $P$ & toroidal $Q$ winding, $K_3$ knot flux shells, 4-zone radial weights. |
| **2** | `c` | **Neutral 4-Zone Hadronic Soliton** | Concentric core/shell geometry and zone partition ratios. |
| **3** | `b` | **Massless Photon ($l=0$) & UV Cutoff** | Propagating radiative mode and lattice ultraviolet regularization. |
| **4** | `a` | **Hayward Regular BH, Shadow & Echoes** | Non-singular de Sitter core ($R_-$), photon-sphere barrier, remnant mass $M_0$ ($M_\odot$), GW presets. |
| **5** | `s` | **KKT-Newton Soliton Funnel $\phi(r)$** | Variational radial field profile, core scale $l_{\text{core}}$, and quartic coupling $g_0$. |
| **6** | `h` | **16-Vertex Hodge Complex & Fiedler Snake** | Simplicial 1-skeleton, algebraic connectivity ($\lambda_2$), and spectral ordering. |
| **7** | `k` | **Kontrabarie RF Cavity & Dim-8 EFT** | Cryogenic temp $T \le 20\text{ K}$, magnetic flux $B \ge 15\text{ T}$, and GHz RF drive $\omega$. |
| **8** | `m` | **Galactic Proca BEC Halo & Rotation** | Baryonic mass $M_{\text{bar}}$ and mesofield soliton core radius $r_c$ [kpc]. |
| **9** | `g` | **3D Tetrahedral Sheaf-PEPS & Radial MERA** | Tensor network entanglement geometry and configurable bond dimension $\chi$. |
| **10** | `f` | **Field $\leftrightarrow$ Particle Interaction Field** | Coupled 3D Proca/Klein-Gordon FBO solver ($m_\phi, \lambda\phi^4$) with up to 72+ tracked agents, energy conservation ($\Delta H / H_0$), and angular momentum $\lvert L \rvert$. |

---

### 2. Hands-On Simulation Labs (8 Sandboxes)

- **Lab 1 · Quantum Number & Torus-Knot Particle Synthesizer:** Dial integer topological quantum numbers—Genus $k$ (`1`=Meson, `2`=Baryon), Parity $\varepsilon$, Poloidal $P$, Toroidal $Q$, Twist $\kappa$, Isospin $x$, and Core Radial Winding $n_1$—to synthesize solitons, compute electric charge $q_x$ and mass $M_{\text{calc}}$ (e.g., $p^+ \to 938.2517\text{ MeV}$), match against the **83-state PDG catalog**, and push states directly to the 3D viewport.
- **Lab 2 · $\mathbb{R}^2$ Vector Sheaf, Cohomology & Hodge Projection:** Simulate 2D vector stalks ($x_v \in \mathbb{R}^2$) with Abelian $SO(2)/\mathbb{R}^2$ or Non-Abelian $SU(2)/\mathbb{C}^2$ restriction maps across Punctured Ring ($\beta_1=1$), Figure-8 Wedge ($\beta_1=2$), Tetrahedron $K_4$ ($\beta_1=3$), and $3\times 3$ Torus Patch ($\beta_1=4$) topologies. Tune holonomy $\Phi$ to observe global sections ($\dim H^0 = 2$) vs. curvature-induced frustration ($\dim H^0 = 0$).
- **Lab 3 · Quantum Phase Estimation (LGZ Betti Algorithm):** Run the **Lloyd–Garnerone–Zanardi** quantum topological data analysis algorithm on 5 simplicial complexes (including Hollow $S^2$, Filled $B^3$, and the EMG 16-Vertex Complex) with configurable ancilla qubits $m$, evolution time $\tau_{\text{qpe}}$, and depolarizing gate noise $\varepsilon_{\text{noise}}$.
- **Lab 4 · Unitary Dirac Quantum Walk:** Contrast energy-conserving quantum walks $\vert{}\psi(t)\rangle = \exp(-i t B_{\text{Dirac}})\vert{}\psi_0\rangle$ against dissipative heat diffusion $e^{-tL_1}$, tracking unitary oscillation across 0-chains (vertices), 1-chains (edges), and 2-chains (faces) alongside spectral harmonic filtering $\Pi_{\text{harm}}$.
- **Lab 5 · Observational Confrontation Lab:**
  - *GW Ringdown + Echoes:* Trigger post-merger bursts (`GW170817`, `GW150914`, `GW190521`) to inspect echoes between the regular $R_-$ core and photon sphere, complete with FFT comb spectra.
  - *Galactic BEC Rotation:* Benchmark EMG Proca BEC soliton halo velocity curves against Newtonian baryonic falloff and singular NFW dark-matter profiles.
- **Lab 6 · Python 3.12 REPL + Preset Experiments:** Write custom NumPy/SciPy code in-browser or execute 5 built-in Web Worker experiments invoking `SimplicialSpectralAuditor` and `Master-Harness.py`:
  1. *Quantum Hodge Dirac & Betti Nullity*
  2. *Twisted $SO(2)$ Sheaf Laplacian $L_F$*
  3. *Custom KKT Soliton & Virial Check*
  4. *Two-Site DMRG & Deflation Ladder*
  5. *Scan 83-State Spectrum Residuals*
- **Lab 7 · Interactive Lab Challenges:** Self-grading physics, cohomology, and quantum algorithm puzzles with automatic criterion verification and badge tracking.
- **Lab 8 · Field $\leftrightarrow$ Particle Dynamics Sandbox:** Decoupled or bidirectionally coupled sandbox (`Passive Probe`, `Responsive Agent`, `Active Source`) across *Travelling Waves*, *Double Well*, and *Vortex* fields.

---

### 3. 7-Tier Audit Console, Metrology & 2D Panels

- **Calibration Standards:** Dynamically switch fundamental constants and metrology baselines across **CODATA 2022 (Modern)**, **DESY 1982 Calibration**, and **Heim 1989 Canonical**.
- **Solver Presets & Tensor Parameters:** Choose `Fast`, `Hi-Res`, or `Quantum` solver tiers; tune KKT $N$-ladders (`12,16,24`), DMRG sweeps and bond limit $\chi_{\max}$, off-diagonal kinetic terms, and PEPS $\chi$ steps.
- **2D Diagnostic Panels:**
  - `ALG A` · Fiedler Spectral Ordering
  - `NUM B` · KKT Field Shape Proxy
  - `NUM C` · Classical Production Chain
  - `ALG/NUM D` · Sheaf-PEPS Update
- **Live Residual Telemetry:** Track Fiedler $\lambda_2$, KKT $\lVert R \rVert_\infty$, DMRG ground energy $E$, and PEPS entanglement entropy $S_{\text{cut}}$ alongside the 83-state audit matrix.

---

### 4. Interactive Theory Walkthrough (21 Modules)

Built-in animated pedagogical guide covering **Chapters 1–11 & Appendices A–B** (opening with *1 · Weltmetron $\tau$ Cellular Tiling & Corner Defect*), featuring step-by-step playback controls and direct **"View in 3D ↗"** deep links into the WebGL engine.

---

## Mathematical Formulations Simulated

| Domain | Core Operator / Governing Equation |
| :--- | :--- |
| **Sheaf Laplacian & Hodge Split** | $L_F = (\delta^0)^\top \delta^0 + \delta^1(\delta^1)^\top \quad \big\Vert{} \quad \alpha = d_0 f \oplus \delta_2 \psi \oplus h$ |
| **Simplicial Dirac Operator** | $B_{\text{Dirac}} = d + d^*, \quad B_{\text{Dirac}}^2 = L_0 \oplus L_1 \oplus L_2 \quad \text{on } \mathcal{H} = C_0 \oplus C_1 \oplus C_2$ |
| **LGZ Quantum Phase Estimation** | $U = \exp(i \tau_{\text{qpe}} B_{\text{Dirac}}) \implies P(\varphi = 0) = \dfrac{\dim \ker(L_k)}{\dim C_k} = \dfrac{\beta_k}{\lvert S_k \rvert}$ |
| **QPE Ancilla Gap Bound** | $m \ge \left\lceil \log_2 \left( \dfrac{2\pi}{\tau_{\text{qpe}}\sqrt{\lambda_1^+}} \right) \right\rceil$ |
| **Unitary Quantum Walk & Filter** | $\lvert\psi(t)\rangle = \exp(-i t B_{\text{Dirac}})\lvert\psi_0\rangle, \quad P_{\text{harm}} = \lim_{T\to\infty} \dfrac{1}{T}\int_0^T e^{-i t B_{\text{Dirac}}}\,dt = \Pi_{\ker(L_1)}$ |
| **Coupled Field $\leftrightarrow$ Particle PDE** | $\dfrac{\partial \Phi}{\partial t} = D\nabla^2 \Phi + S_{\text{ext}} + S_{\text{particles}}, \quad \mathbf{a}_i = -\dfrac{q_i}{m_i}\nabla\Phi(\mathbf{x}_i) + \mathbf{a}_{\text{topo}} + \mathbf{a}_{\text{pp}} + \mathbf{a}_{\text{damp}}$ |

---

## Controls & Keyboard Shortcuts

### Viewport & Mouse / Touch

- **Drag:** Orbit 3D camera
- **Pinch / Scroll:** Zoom in and out
- **Double-Tap:** Trigger radial field pulse
- **Shift + Click:** Inject localized wavepacket into the 3D field

### Hotkeys

| Key | Function |
| :--- | :--- |
| `d` `c` `b` `a` `s` `h` `k` `m` `g` `f` | Jump directly to 3D WebGL Regimes 1–10 |
| `P` | Pause / Resume active physics integration |
| `F` | Lock camera onto the currently tracked particle |
| `M` | Toggle Mid-Plane scalar potential ($\Phi$) slice |
| `H` | Toggle orthogonal Hodge sector overlay |

---

## Getting Started

### Prerequisites

- A modern desktop or mobile browser with WebGL2 and WebAssembly support (Chrome, Edge, Firefox, or Safari).
- A local HTTP server (required so browser security policies allow WebGL2 shaders and Pyodide Web Workers to load cleanly).

### Run Locally

1. Clone the repository:

   ```bash
   git clone [https://github.com/MetaSympl3x/EMG-Lab.git](https://github.com/MetaSympl3x/EMG-Lab.git)
   cd EMG-Lab
   ```

2. Serve the directory over HTTP:

   ```bash
   python -m http.server 8000
   ```

   *(Alternatively, use `npx serve .` or VS Code's Live Server extension.)*

3. Launch the Lab:

   Open `http://localhost:8000` in your browser.

4. Enable Live Python Execution (Optional):

   The interface boots immediately using cached diagnostic states (`CACHED RESULTS`). To run live SciPy eigensolvers, custom REPL scripts, or the full Ch. 1–14 theory audit, click **Load runtime** in the top HUD (or **Boot Runtime** inside Lab 6).

### Repository Structure

```text
EMG-Lab/
├── index.html   # Complete SPA: WebGL2 FBO engine, 8 Sim Labs, 21-Ch Guide & Pyodide Worker harness
├── preview.png  # Interface preview banner
└── README.md    # Project documentation
```

---

## Scope & Scientific Disclaimer

> **Note on Scope:** This software evaluates numerical residuals, algebraic identities, and toy-model trajectories only. Passing internal audit checks, spectral nullity tests, or mass-formula tolerances within the harness verifies computational self-consistency and implementation accuracy—it does not establish the physical validity of Emergent Metronic Geometry.

---

## License

Distributed under the MIT License.
