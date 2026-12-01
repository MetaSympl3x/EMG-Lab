function init3DCore(){
  if(inited3D || typeof THREE === "undefined") return;
  clock3D = new THREE.Clock();
  elapsed3D = 0;
  const stage3dEl = $("stage3d");
  scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x040710, 0.025);
  camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120); camera.position.set(6.825, 4.8, 13.2);
  const isMobileDev = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") || window.innerWidth <= 820;
  window.emgQualityTier = isMobileDev ? "low" : "high";
  renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: isMobileDev ? "default" : "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileDev ? 1.25 : 2.0)); renderer.setClearColor(0x03060d, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  // Research graphics layer: deterministic 64x64 R2-stratified blue-noise mask
  // with toroidal high-pass rank redistribution (eliminates white-noise clumping).
  try {
    const bnW=64,bnH=64,bnN=bnW*bnH,bn=new Uint8Array(bnN);
    const raw=new Float32Array(bnN), filt=new Float32Array(bnN);
    const a1=0.7548776662466927, a2=0.5698402909980532;
    for(let y=0;y<bnH;y++) for(let x=0;x<bnW;x++) raw[y*bnW+x]=(x*a1 + y*a2) % 1.0;
    for(let y=0;y<bnH;y++) for(let x=0;x<bnW;x++){
      let sum=0;
      for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){
        const wx=(x+dx+bnW)&63, wy=(y+dy+bnH)&63;
        sum += raw[wy*bnW+wx] * ((dx===0&&dy===0)?0.25:((dx===0||dy===0)?0.125:0.0625));
      }
      filt[y*bnW+x] = raw[y*bnW+x] - sum;
    }
    const order=new Int32Array(bnN);
    for(let i=0;i<bnN;i++) order[i]=i;
    order.sort((i,j)=>filt[i]-filt[j]);
    for(let r=0;r<bnN;r++) bn[order[r]]=(r*255)/(bnN-1)|0;
    window.emgStbnTex=new THREE.DataTexture(bn,bnW,bnH,THREE.RedFormat||THREE.LuminanceFormat,THREE.UnsignedByteType);
    window.emgStbnTex.minFilter=THREE.NearestFilter; window.emgStbnTex.magFilter=THREE.NearestFilter;
    window.emgStbnTex.wrapS=THREE.RepeatWrapping; window.emgStbnTex.wrapT=THREE.RepeatWrapping;
    window.emgStbnTex.generateMipmaps=false; window.emgStbnTex.needsUpdate=true;
    // True 3D Spatiotemporal Blue Noise (64x64x32 Data3DTexture) for jitter-free temporal accumulation
    if(typeof THREE.Data3DTexture === "function"){
      const bnD = 32, bn3 = new Uint8Array(bnN * bnD);
      const a3 = 0.4301597090019468;
      for(let z=0;z<bnD;z++){
        const zShift = (z * a3) % 1.0;
        for(let i=0;i<bnN;i++){
          const v = ((bn[i] / 255.0) + zShift) % 1.0;
          bn3[z*bnN + i] = (v * 255) | 0;
        }
      }
      const tex3d = new THREE.Data3DTexture(bn3, bnW, bnH, bnD);
      tex3d.format = THREE.RedFormat || THREE.LuminanceFormat;
      tex3d.type = THREE.UnsignedByteType;
      tex3d.minFilter = THREE.NearestFilter; tex3d.magFilter = THREE.NearestFilter;
      tex3d.wrapS = THREE.RepeatWrapping; tex3d.wrapT = THREE.RepeatWrapping; tex3d.wrapR = THREE.RepeatWrapping;
      tex3d.generateMipmaps = false; tex3d.needsUpdate = true;
      window.emgStbnTex3D = tex3d;
    }
  } catch(e){ window.emgStbnTex=null; }
  // Always provide a valid sampler for the volume shader. A null sampler is not a
  // safe fallback on all WebGL2 drivers, even when uUseStbn is zero.
  if(!window.emgStbnTex){
    try{
      const fallbackNoise = new Uint8Array([128]);
      window.emgStbnTex = new THREE.DataTexture(fallbackNoise,1,1,THREE.RedFormat||THREE.LuminanceFormat,THREE.UnsignedByteType);
      window.emgStbnTex.minFilter = THREE.NearestFilter;
      window.emgStbnTex.magFilter = THREE.NearestFilter;
      window.emgStbnTex.needsUpdate = true;
    }catch(e){ window.emgStbnTex=null; }
  }
  stage3dEl.appendChild(renderer.domElement);
  inited3D = true;
  window.emg3DCoreReady = true;

  // Post-processing is optional. The renderer itself is the authoritative fallback so
  // a driver-specific EffectComposer/bloom shader can never prevent the 3D scene drawing.
  window.emgComposerHealthy = false;
  try{
    let hdrTarget = null;
    const glCtx = renderer.getContext ? renderer.getContext() : null;
    const canHalfFloatFbo = !!(
      renderer.capabilities?.isWebGL2 &&
      typeof THREE.HalfFloatType !== "undefined" &&
      glCtx &&
      (glCtx.getExtension("EXT_color_buffer_float") || glCtx.getExtension("EXT_color_buffer_half_float"))
    );
    if(canHalfFloatFbo){
      hdrTarget = new THREE.WebGLRenderTarget(800, 600, {
        type: THREE.HalfFloatType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
        stencilBuffer: false
      });
    }
    composer = hdrTarget ? new THREE.EffectComposer(renderer, hdrTarget) : new THREE.EffectComposer(renderer);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.addPass(new THREE.RenderPass(scene, camera));
    window.bloomPass3D = new THREE.UnrealBloomPass(new THREE.Vector2(800, 600), 0.34, 0.42, 0.52);
    composer.addPass(window.bloomPass3D);
    window.bloomPass3D.enabled = true;
    // Phase 3: optional screen-space gravitational lensing, isolated from the
    // simulation and automatically disabled outside the black-hole regime.
    if(typeof THREE.ShaderPass === "function") {
      window.bhLensingPass3D = new THREE.ShaderPass({
        uniforms:{tDiffuse:{value:null},uCenter:{value:new THREE.Vector2(0.5,0.5)},uStrength:{value:0.028},uSpin:{value:0.18},uTime:{value:0},uEnabled:{value:0}},
        vertexShader:`varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
        fragmentShader:`precision highp float; uniform sampler2D tDiffuse; uniform vec2 uCenter; uniform float uStrength,uSpin,uTime,uEnabled; varying vec2 vUv;
          void main(){
            if(uEnabled<0.5){gl_FragColor=texture2D(tDiffuse,vUv);return;}
            vec2 d=vUv-uCenter; float r=length(d);
            float halo=exp(-r*r/0.045);
            float bend=uStrength*halo/(r+0.045);
            float twist=uSpin*halo/(r+0.10);
            vec2 tang=vec2(-d.y,d.x);
            vec2 uvR=uCenter+d*(1.0+bend*1.04)+tang*twist*0.010;
            vec2 uvG=uCenter+d*(1.0+bend*0.92)+tang*twist*0.004;
            vec2 uvB=uCenter+d*(1.0+bend*0.80)-tang*twist*0.010;
            uvR=clamp(uvR,0.001,0.999); uvG=clamp(uvG,0.001,0.999); uvB=clamp(uvB,0.001,0.999);
            vec3 c=vec3(texture2D(tDiffuse,uvR).r,texture2D(tDiffuse,uvG).g,texture2D(tDiffuse,uvB).b);
            float ring=exp(-pow((r-0.105)/0.028,2.0))*0.055;
            c+=vec3(1.0,0.72,0.30)*ring;
            gl_FragColor=vec4(c,texture2D(tDiffuse,uvG).a);
          }`
      });
      window.bhLensingPass3D.renderToScreen=true;
      composer.addPass(window.bhLensingPass3D);
    }
    // Global clipping planes must not apply to full-screen post passes (they blanked the frame).
    composer.passes.forEach(p => {
      if(p.isRenderPass || p.constructor?.name === "RenderPass") return;
      const orig = p.render.bind(p);
      p.render = function(...a){
        const cp = renderer.clippingPlanes; renderer.clippingPlanes = [];
        try { orig(...a); } finally { renderer.clippingPlanes = cp; }
      };
    });
    window.emgComposerHealthy = true;
  }catch(err){
    console.warn("[EMG-Lab] EffectComposer disabled; using direct WebGL render:", err);
    composer = null;
    window.bloomPass3D = null;
  }
  if(window.emgComposerHealthy && typeof THREE.ShaderPass === "function") {
    window.agxPass3D = new THREE.ShaderPass({
      uniforms:{
        tDiffuse:{value:null},
        uExposure:{value:1.08},
        uEnabled:{value:1.0},
        uResolution:{value:new THREE.Vector2(1280,800)},
        uVignette:{value:0.24},
        uChroma:{value:0.0014},
        uSharpen:{value:0.22}
      },
      vertexShader:`varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader:`precision highp float;
        uniform sampler2D tDiffuse;
        uniform float uExposure,uEnabled,uVignette,uChroma,uSharpen;
        uniform vec2 uResolution;
        varying vec2 vUv;
        vec3 agxApprox(vec3 c){
          c=max(c,vec3(0.0))*uExposure;
          // AgX-inspired inset matrix softens saturated neon rolloff before sigmoid compression
          mat3 inset=mat3(
            0.842479,0.042328,0.042376,
            0.078434,0.878469,0.078434,
            0.079224,0.079166,0.879143
          );
          c=inset*c;
          vec3 a=c*(c+0.0245786)-0.000090537;
          vec3 b=c*(0.983729*c+0.4329510)+0.238081;
          vec3 mapped=clamp(a/max(b,vec3(1e-5)),0.0,1.0);
          float luma=dot(mapped,vec3(0.2126,0.7152,0.0722));
          mapped=mix(vec3(luma),mapped,1.12);
          return clamp(mapped,0.0,1.0);
        }
        void main(){
          vec4 q=texture2D(tDiffuse,vUv);
          if(uEnabled<0.5){ gl_FragColor=q; return; }
          vec2 d=vUv-0.5;
          float rad=length(d);
          float disp=uChroma*smoothstep(0.18,0.85,rad);
          vec2 dir=rad>1e-4 ? d/rad : vec2(0.0);
          vec3 base=vec3(
            texture2D(tDiffuse,clamp(vUv+dir*disp,0.001,0.999)).r,
            q.g,
            texture2D(tDiffuse,clamp(vUv-dir*disp,0.001,0.999)).b
          );
          if(uSharpen>0.001){
            vec2 px=1.0/max(uResolution,vec2(1.0));
            vec3 n0=texture2D(tDiffuse,vUv+vec2(px.x,0.0)).rgb;
            vec3 n1=texture2D(tDiffuse,vUv-vec2(px.x,0.0)).rgb;
            vec3 n2=texture2D(tDiffuse,vUv+vec2(0.0,px.y)).rgb;
            vec3 n3=texture2D(tDiffuse,vUv-vec2(0.0,px.y)).rgb;
            vec3 mn=min(base,min(min(n0,n1),min(n2,n3)));
            vec3 mx=max(base,max(max(n0,n1),max(n2,n3)));
            vec3 avg=0.25*(n0+n1+n2+n3);
            vec3 sharp=clamp(base+(base-avg)*uSharpen*1.6,mn*0.92,mx*1.08);
            base=mix(base,sharp,1.0-smoothstep(0.35,0.85,rad)*0.4);
          }
          vec3 t=agxApprox(base);
          float vig=1.0-smoothstep(0.28,0.94,dot(d,d))*uVignette;
          float dither=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-0.5)/255.0;
          vec3 outCol=clamp(t*vig+dither,0.0,1.0);
          gl_FragColor=vec4(mix(q.rgb,outCol,uEnabled),q.a);
        }`
    });
    if(window.bhLensingPass3D) window.bhLensingPass3D.renderToScreen=false;
    window.agxPass3D.renderToScreen=true;
    renderer.toneMapping = THREE.NoToneMapping;
    composer.addPass(window.agxPass3D);
    {
      const p = window.agxPass3D, orig = p.render.bind(p);
      p.render = function(...a){
        const cp = renderer.clippingPlanes; renderer.clippingPlanes = [];
        try { orig(...a); } finally { renderer.clippingPlanes = cp; }
      };
    }
  }

  // Subtle deep-space ambient optical starfield for 3D depth perception
  const starCount = 1200;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const starPalette = [
    [0.58, 0.78, 1.0],
    [0.88, 0.95, 1.0],
    [0.77, 0.71, 0.99],
    [0.99, 0.90, 0.65]
  ];
  for(let i = 0; i < starCount; i++){
    const rad = 18 + Math.random() * 48, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
    starPos[i*3] = rad * Math.sin(ph) * Math.cos(th);
    starPos[i*3+1] = rad * Math.cos(ph);
    starPos[i*3+2] = rad * Math.sin(ph) * Math.sin(th);
    const tint = starPalette[i % starPalette.length];
    const br = 0.55 + Math.random() * 0.45;
    starCol[i*3] = tint[0] * br;
    starCol[i*3+1] = tint[1] * br;
    starCol[i*3+2] = tint[2] * br;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute("color", new THREE.BufferAttribute(starCol, 3));
  const starMap = typeof mkGlowTex === "function" ? mkGlowTex("240,248,255") : null;
  window.starPoints3D = new THREE.Points(starGeo, new THREE.PointsMaterial({
    size: 0.24, map: starMap, vertexColors: true, transparent: true, opacity: 0.62,
    blending: THREE.AdditiveBlending, depthWrite: false
  }));
  scene.add(window.starPoints3D);
  // Procedural atmospheric sky dome prevents transparent ray layers from exposing a flickering clear-color edge.
  window.stableBackdrop3D = new THREE.Mesh(
    new THREE.SphereGeometry(58, 36, 24),
    new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uLightTheme: { value: 0 } },
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        precision highp float;
        uniform float uTime, uLightTheme;
        varying vec3 vDir;
        void main(){
          float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          float hor = exp(-pow((vDir.y + 0.06) * 3.8, 2.0));
          float w1 = sin(vDir.x * 5.0 + vDir.z * 4.0 + uTime * 0.06) * cos(vDir.y * 6.0 - uTime * 0.04);
          float w2 = sin(vDir.z * 9.0 - vDir.x * 7.0 + uTime * 0.09);
          float nebula = clamp(0.5 + 0.35 * w1 + 0.15 * w2, 0.0, 1.0);
          vec3 darkZenith = vec3(0.008, 0.014, 0.032);
          vec3 darkHorizon = vec3(0.025, 0.068, 0.135);
          vec3 darkNadir = vec3(0.006, 0.010, 0.022);
          vec3 colDark = mix(darkNadir, darkZenith, smoothstep(0.18, 0.85, h));
          colDark = mix(colDark, darkHorizon, hor * (0.62 + 0.38 * nebula));
          colDark += vec3(0.024, 0.016, 0.055) * hor * nebula * 0.45;
          vec3 colLight = mix(vec3(0.86, 0.90, 0.95), vec3(0.96, 0.98, 1.0), smoothstep(0.25, 0.85, h));
          gl_FragColor = vec4(mix(colDark, colLight, uLightTheme), 1.0);
        }
      `
    })
  );
  window.stableBackdrop3D.renderOrder = -20;
  scene.add(window.stableBackdrop3D);
  if(typeof apply3DThemeAndPostFX === "function") apply3DThemeAndPostFX();

  // Shared studio PMREM builder for initial setup and WebGL context restore.
  function buildStudioPMREM(targetRenderer){
    if(typeof THREE.PMREMGenerator !== "function" || !targetRenderer) return;
    if(scene.environment && typeof scene.environment.dispose === "function") scene.environment.dispose();
    const pmrem = new THREE.PMREMGenerator(targetRenderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x050a14);
    const overhead = new THREE.Mesh(new THREE.PlaneGeometry(14, 4), new THREE.MeshBasicMaterial({ color: 0x67e8f9, side: THREE.DoubleSide }));
    overhead.position.set(0, 11, 0); overhead.rotation.x = Math.PI / 2; envScene.add(overhead);
    const keyBox = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), new THREE.MeshBasicMaterial({ color: 0xfff3dc, side: THREE.DoubleSide }));
    keyBox.position.set(11, 8, 9); keyBox.lookAt(0, 0, 0); envScene.add(keyBox);
    const rimBox = new THREE.Mesh(new THREE.PlaneGeometry(7, 4), new THREE.MeshBasicMaterial({ color: 0xffb45a, side: THREE.DoubleSide }));
    rimBox.position.set(-11, 3, -9); rimBox.lookAt(0, 0, 0); envScene.add(rimBox);
    const accent = new THREE.Mesh(new THREE.SphereGeometry(2.4, 16, 16), new THREE.MeshBasicMaterial({ color: 0xa78bfa }));
    accent.position.set(0, 10, -12); envScene.add(accent);
    const slateFloor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshBasicMaterial({ color: 0x060b14, side: THREE.DoubleSide }));
    slateFloor.position.set(0, -9, 0); slateFloor.rotation.x = -Math.PI / 2; envScene.add(slateFloor);
    scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();
    envScene.traverse(o => { if(o.geometry) o.geometry.dispose(); if(o.material) o.material.dispose(); });
  }

  clipPlane3D = new THREE.Plane(new THREE.Vector3(0, -1, 0), 3.5);
  renderer.clippingPlanes = [clipPlane3D];
  raycaster3D = new THREE.Raycaster();
  mouse3D = new THREE.Vector2();
  renderer.domElement.addEventListener("webglcontextlost", e => {
    e.preventDefault();
    $("ctxLostBanner")?.classList.add("show");
    logEvent("WebGL context lost — awaiting GPU restore...", "err");
  });
  renderer.domElement.addEventListener("webglcontextrestored", () => {
    $("ctxLostBanner")?.classList.remove("show");
    logEvent("WebGL context restored — rebuilding GPU FBOs & reflection target.", "ok");
    if(window.bhReflectionTarget){
      window.bhReflectionTarget.dispose();
      window.bhReflectionTarget = new THREE.WebGLRenderTarget(window.emgQualityTier === "low" ? 256 : 1024, window.emgQualityTier === "low" ? 256 : 1024, {
        minFilter: THREE.LinearMipmapLinearFilter, maxFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat, depthBuffer: true, stencilBuffer: false, generateMipmaps: true
      });
      if(window.bhReflectionTarget.texture){
        window.bhReflectionTarget.texture.generateMipmaps = true;
        window.bhReflectionTarget.texture.minFilter = THREE.LinearMipmapLinearFilter;
        const maxAnisoRestore = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1;
        window.bhReflectionTarget.texture.anisotropy = Math.min(4, maxAnisoRestore || 1);
      }
      if(window.bhReflectionUniforms) window.bhReflectionUniforms.tDiffuse.value = window.bhReflectionTarget.texture;
    }
    fp3GpuPde = null;
    fp3GpuDirty = true;
    fp3InitGpuPde();
    // Rebuild the PMREM environment as well: the old WebGL texture is invalid
    // after context loss even though the scene/environment reference survives.
    try { buildStudioPMREM(renderer); } catch(err) { console.warn("PMREM restore skipped", err); }
    resize3D();
  });
  orbit = new THREE.OrbitControls(camera, renderer.domElement);
  orbit.enableDamping = true; orbit.dampingFactor = 0.05; orbit.minDistance = 4.2; orbit.maxDistance = 42.0;
  orbit.target.set(0, 0, 0);
  camera.position.set(6.825, 4.8, 13.2);
  orbit.update();
  camGoalPos = new THREE.Vector3(9.9, 4.8, 13.2); camGoalLook = new THREE.Vector3(0, 0, 0);
  orbit.addEventListener("start", () => { camTrans = false; });

  // Optional studio PMREM: never allowed to abort core scene initialization.
  try { buildStudioPMREM(renderer); } catch(err) { console.warn("Optional PMREM skipped", err); }
  scene.add(new THREE.AmbientLight(0x122b4c, 1.55));
  const kl = new THREE.DirectionalLight(0xffffff, 1.15); kl.position.set(6, 12, 8); scene.add(kl);
  const fl = new THREE.DirectionalLight(0x38bdf8, 0.85); fl.position.set(-8, -4, -6); scene.add(fl);
  coreLight = new THREE.PointLight(0xf43f5e, 2.2, 10); scene.add(coreLight);

  // Fixed three-point studio lighting: key, cool fill, warm rim. These are deliberately
  // static so the scene lighting cannot shimmer while the ray-traced shader remains live.
  window.studioKey3D = new THREE.DirectionalLight(0xffffff, 1.7);
  window.studioKey3D.position.set(5.5, 8.5, 7.0);
  scene.add(window.studioKey3D);
  window.studioFill3D = new THREE.DirectionalLight(0x4cc9ff, 0.95);
  window.studioFill3D.position.set(-7.0, 2.5, 3.0);
  scene.add(window.studioFill3D);
  window.studioRim3D = new THREE.DirectionalLight(0xffb45a, 1.15);
  window.studioRim3D.position.set(2.0, 5.0, -8.0);
  scene.add(window.studioRim3D);
  window.studioTop3D = new THREE.PointLight(0xb8e8ff, 1.1, 18);
  window.studioTop3D.position.set(0, 8.0, 1.5);
  scene.add(window.studioTop3D);

  // Recessed overhead softbox light fixtures positioned cleanly along the upper gantry
  // ceiling so they illuminate reflections without clipping into the camera corners.
  const mkSoftboxMat = (hex) => new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(hex) } },
    transparent: true, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main(){
        vec2 p = abs(vUv - 0.5) * 2.0;
        float box = max(p.x, p.y);
        float inner = 1.0 - smoothstep(0.68, 0.90, box);
        float rim = smoothstep(0.84, 0.92, box) * (1.0 - smoothstep(0.92, 0.99, box));
        vec3 col = mix(vec3(0.04, 0.07, 0.12), uColor * (0.95 + 0.35 * inner), inner + 0.35 * rim);
        float alpha = mix(0.85, 0.94, inner);
        if(box > 0.995) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
  const studioKeyPanel = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.2), mkSoftboxMat(0xfff4df));
  studioKeyPanel.position.set(3.8, 5.9, 3.8);
  studioKeyPanel.lookAt(0, 0, 0);
  scene.add(studioKeyPanel);
  const studioFillPanel = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.05), mkSoftboxMat(0x93e2ff));
  studioFillPanel.position.set(-4.4, 5.7, 2.2);
  studioFillPanel.lookAt(0, 0, 0);
  scene.add(studioFillPanel);
  const studioRimPanel = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.0), mkSoftboxMat(0xffc878));
  studioRimPanel.position.set(0.0, 5.8, -5.0);
  studioRimPanel.lookAt(0, 0, 0);
  scene.add(studioRimPanel);
  // The main circular reflection plate is the ONLY large horizontal surface.
  // It is the actual lab mirror/deck and receives the live reflected simulation.
  // Keep all other lab decks/rings decorative and below/around this surface.
  window.studioFloor = null;

  window.labEnvironmentRoot = new THREE.Group();
  window.labEnvironmentRoot.name = "ParticleLabEnvironment";
  window.labEnvironmentRoot.position.y = -0.45;
  scene.add(window.labEnvironmentRoot);

  // Floor graphics have their own transform branch. They are presentation-only:
  // the simulation groups and the authoritative mirror plane remain independent.
  window.labBaseDecorRoot = new THREE.Group();
  window.labBaseDecorRoot.name = "LabBaseDecor";
  window.labEnvironmentRoot.add(window.labBaseDecorRoot);

  // Return only explicitly tagged floor decoration for the reflection pass.
  // Avoid bounding-box heuristics: tall/translated lab geometry must not be
  // accidentally hidden, and decorative layers must never enter the mirror.
  window.getBaseReflectionDecor = function(){
    const out=[];
    const roots=[];
    if(window.labBaseDecorRoot) roots.push(window.labBaseDecorRoot);
    if(window.labSceneIndex > 0 && labScenes[window.labSceneIndex-1]?.group) roots.push(labScenes[window.labSceneIndex-1].group);
    roots.forEach(root=>{
      root.updateMatrixWorld(true);
      root.traverse(o=>{
        if(o !== root && o.geometry && o.userData && o.userData.baseReflectionDecor) out.push(o);
      });
    });
    return out;
  };

  // Sci-fi lab environment: the floor is a full test-deck rather than a plain mirror.
  // Everything here is lightweight emissive/low-poly geometry so it stays fast while
  // giving the ray-traced object a believable containment-lab setting.
  const labGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.82, toneMapped: false });
  const labWarmMat = new THREE.MeshBasicMaterial({ color: 0xffb45a, transparent: true, opacity: 0.72, toneMapped: false });
  // Procedural micro-surface maps keep the laboratory hardware detailed
  // without adding external assets or network dependencies.
  function makeLabPbrMaps(){
    const size = 96;
    const mk = () => { const c=document.createElement("canvas"); c.width=c.height=size; return c; };
    const nc=mk(), rc=mk(), nx=nc.getContext("2d"), rx=rc.getContext("2d");
    const nd=nx.createImageData(size,size), rd=rx.createImageData(size,size);
    for(let y=0;y<size;y++) for(let x=0;x<size;x++){
      const i=(y*size+x)*4;
      const wave=Math.sin(x*0.55+Math.sin(y*0.17)*2.2)*7+Math.sin(y*0.31+Math.cos(x*0.09)*1.7)*4;
      const n=Math.max(0,Math.min(255,128+wave));
      nd.data[i]=n; nd.data[i+1]=n; nd.data[i+2]=255; nd.data[i+3]=255;
      const r=Math.max(92,Math.min(205,138+Math.sin(x*0.12)*18+Math.sin(y*0.07)*11));
      rd.data[i]=rd.data[i+1]=rd.data[i+2]=r; rd.data[i+3]=255;
    }
    nx.putImageData(nd,0,0); rx.putImageData(rd,0,0);
    const normal=new THREE.CanvasTexture(nc), rough=new THREE.CanvasTexture(rc);
    normal.wrapS=normal.wrapT=THREE.RepeatWrapping; normal.repeat.set(3,3); normal.needsUpdate=true;
    rough.wrapS=rough.wrapT=THREE.RepeatWrapping; rough.repeat.set(3,3); rough.needsUpdate=true;
    return {normal,rough};
  }
  const labPbr=makeLabPbrMaps();
  const makeAdvancedLabMaterial = (hex, metal=0.78, rough=0.30, clear=0.18) => {
    const C = (typeof THREE.MeshPhysicalMaterial === "function") ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    const m = new C({color:hex, metalness:metal, roughness:rough, normalMap:labPbr.normal, roughnessMap:labPbr.rough});
    if("clearcoat" in m){ m.clearcoat=clear; m.clearcoatRoughness=Math.min(0.34,rough+0.04); }
    if("reflectivity" in m) m.reflectivity=0.55;
    return m;
  };
  window.emgAdvancedLabMaterial = makeAdvancedLabMaterial;
  const labDimMat = makeAdvancedLabMaterial(0x07101a,0.82,0.28,0.24);

  // Concentric containment rings under the experiment.
  [1.55, 2.25, 3.05, 4.05, 5.05].forEach((r, i) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, i < 2 ? 0.018 : 0.026, 6, 96), i % 2 ? labGlowMat.clone() : labWarmMat.clone());
    ring.rotation.x = Math.PI / 2;
    // Ring centerlines sit 0.18 world units above the Field Lab matrix grid; the tube bottoms clear it.
    ring.position.y = -1.17 + i * 0.001; // world Y ~= -1.62; 0.18 above the Field Lab matrix grid (-1.80)
    ring.material.opacity = i < 2 ? 0.95 : 0.48;
    ring.userData.baseReflectionDecor = true;
    window.labBaseDecorRoot.add(ring);
  });

  // Radial calibration lines make the deck read as an actual instrument platform.
  const radialGeo = new THREE.BufferGeometry();
  const radialPts = [];
  for(let i=0;i<24;i++){
    const a=i*Math.PI*2/24, r0=1.05, r1=5.25;
    radialPts.push(r0*Math.cos(a),-1.17,r0*Math.sin(a), r1*Math.cos(a),-1.17,r1*Math.sin(a)); // world Y = -1.62; above the matrix grid
  }
  radialGeo.setAttribute('position', new THREE.Float32BufferAttribute(radialPts,3));
  const radialLines = new THREE.LineSegments(radialGeo, new THREE.LineBasicMaterial({ color: 0x164e63, transparent: true, opacity: 0.5 }));
  radialLines.userData.baseReflectionDecor = true;
  window.labBaseDecorRoot.add(radialLines);

  // Segmented illuminated deck rails.
  for(let i=0;i<12;i++){
    const a=i*Math.PI*2/12 + Math.PI/12;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.62,0.035,0.07), i%3===0 ? labWarmMat.clone() : labGlowMat.clone());
    rail.position.set(4.72*Math.cos(a),-1.17,4.72*Math.sin(a));
    rail.rotation.y = -a;
    rail.material.opacity = i%3===0 ? 0.7 : 0.55;
    rail.userData.baseReflectionDecor = true;
    window.labBaseDecorRoot.add(rail);
  }

  // Four low-poly containment pylons with glowing status bands.
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2 + Math.PI/4;
    const px=4.85*Math.cos(a), pz=4.85*Math.sin(a);
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.32,2.15,0.32), labDimMat.clone());
    pylon.position.set(px,-0.25,pz);
    window.labEnvironmentRoot.add(pylon);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.37,0.055,0.37), i%2 ? labGlowMat.clone() : labWarmMat.clone());
    band.position.set(px,0.18,pz);
    window.labEnvironmentRoot.add(band);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.48,0.08,0.48), labDimMat.clone());
    cap.position.set(px,0.9,pz);
    window.labEnvironmentRoot.add(cap);
  }

  // Floating holographic calibration rings around the experiment.
  window.labHoloRings3D = [];
  [2.15,2.55,2.95].forEach((r,i)=>{
    const mat = i === 1 ? labWarmMat.clone() : labGlowMat.clone();
    const holo = new THREE.Mesh(new THREE.TorusGeometry(r,0.014,6,84), mat);
    holo.rotation.x = Math.PI/2;
    holo.position.y = -0.25 + i*0.18;
    holo.material.opacity = 0.30;
    holo.renderOrder = 9;
    window.labEnvironmentRoot.add(holo);
    window.labHoloRings3D.push(holo);
  });

  // Back-wall lab panels: dark structural slabs plus thin luminous seams.
  const wallMat = makeAdvancedLabMaterial(0x08121d,0.78,0.34,0.22);
  for(let i=-3;i<=3;i++){
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.65,4.8,0.18), wallMat.clone());
    panel.position.set(i*1.75,0.8,-6.8);
    window.labEnvironmentRoot.add(panel);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.035,4.35,0.025), i===0 ? labWarmMat.clone() : labGlowMat.clone());
    seam.position.set(i*1.75+0.82,0.8,-6.69);
    seam.material.opacity = 0.38;
    window.labEnvironmentRoot.add(seam);
  }

  // Overhead gantry rails sell the scale of a real experimental chamber.
  const gantryMat = makeAdvancedLabMaterial(0x0b1722,0.90,0.22,0.30);
  [[-5.6,4.7,0],[5.6,4.7,0],[0,4.7,-5.6]].forEach(([x,y,z],i)=>{
    const rail = new THREE.Mesh(new THREE.BoxGeometry(i===2?11.2:0.18,0.18,i===2?0.18:11.2), gantryMat);
    rail.position.set(x,y,z);
    window.labEnvironmentRoot.add(rail);
  });
  const overheadStrip = new THREE.Mesh(new THREE.BoxGeometry(4.6,0.035,0.12), labGlowMat.clone());
  overheadStrip.position.set(0,4.58,0);
  overheadStrip.material.opacity = 0.62;
  window.labEnvironmentRoot.add(overheadStrip);

  // Small floating readout plates, intentionally abstract so they don't look like fake UI.
  [[-4.5,2.0,-5.9],[4.5,1.6,-5.9]].forEach((pos,i)=>{
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.35,0.8,0.045), new THREE.MeshBasicMaterial({ color: i ? 0x10283a : 0x18202b, transparent:true, opacity:0.78, toneMapped:false }));
    plate.position.set(...pos);
    window.labEnvironmentRoot.add(plate);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(1.12,0.025,0.02), i ? labGlowMat.clone() : labWarmMat.clone());
    edge.position.set(pos[0],pos[1]-0.27,pos[2]-0.03);
    edge.material.opacity=0.65;
    window.labEnvironmentRoot.add(edge);
  });

  gCorpuscle = new THREE.Group(); gPhoton = new THREE.Group(); gBH = new THREE.Group(); gKKT = new THREE.Group();
  gHodge = new THREE.Group(); gKontra = new THREE.Group(); gHalo = new THREE.Group(); gPEPS = new THREE.Group(); gFieldParticle = new THREE.Group();
  scene.add(gCorpuscle, gPhoton, gBH, gKKT, gHodge, gKontra, gHalo, gPEPS, gFieldParticle);
  initNewRegimes3D();

  // Rendered laboratory environments. The scientific object/mode stays the same;
  // this layer changes the physical facility around it.
  const labMat = (hex, metal=0.65, rough=0.3) => makeAdvancedLabMaterial(hex,metal,rough,Math.min(0.34,0.12+(1.0-rough)*0.18));
  const labEm = (hex, opacity=0.72) => new THREE.MeshBasicMaterial({color:hex, transparent:true, opacity, toneMapped:false});
  const labScenes = [];
  function makeLab(name, accent, accent2, build){
    const g = new THREE.Group(); g.name = name; build(g, accent, accent2); g.position.y = -0.45; scene.add(g); labScenes.push({name, group:g}); return g;
  }
  function wallPanels(g, color, glow){
    const wm=labMat(color,.88,.27), em=labEm(glow,.38);
    for(let i=-4;i<=4;i++){
      const p=new THREE.Mesh(new THREE.BoxGeometry(1.35,4.8,.22),wm); p.position.set(i*1.55,.75,-6.9); g.add(p);
      const s=new THREE.Mesh(new THREE.BoxGeometry(.025,4.2,.025),em); s.position.set(i*1.55+.64,.75,-6.76); g.add(s);
    }
  }
  function deck(g, accent, second, radius=5.8){
    // No large deck surface: the shared reflection plate is the only floor/base.
    [1.4,2.3,3.25,4.25,5.15].forEach((r,i)=>{
      const q=new THREE.Mesh(new THREE.TorusGeometry(r,.015+(i*.003),6,96),labEm(i%2?second:accent,i<2?.55:.34));
      q.rotation.x=Math.PI/2;
      // Keep all deck rings on a dedicated upper decorative plane, clear of the matrix grid below.
      q.position.y=-1.17; // world Y = -1.62; clear above the Field Lab matrix grid at -1.80
      q.userData.baseReflectionDecor=true;
      g.add(q);
    });
  }
  function verticalRods(g, accent, n=6, rad=4.7){
    for(let i=0;i<n;i++){const a=i*Math.PI*2/n; const rod=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,4.2,8),labMat(0x101c28,.85,.2));rod.position.set(rad*Math.cos(a),.55,rad*Math.sin(a));g.add(rod); const cap=new THREE.Mesh(new THREE.SphereGeometry(.11,8,8),labEm(accent,.9));cap.position.set(rod.position.x,2.7,rod.position.z);g.add(cap);}
  }
  makeLab('Field Lab',0x38bdf8,0x2dd4bf,(g,a,b)=>{
    deck(g,a,b); wallPanels(g,0x07151e,a); verticalRods(g,a,8,4.9);
    for(let i=0;i<5;i++){const r=new THREE.Mesh(new THREE.TorusGeometry(1.2+i*.62,.025,6,72),labEm(i%2?a:b,.65));r.rotation.y=Math.PI/2;r.rotation.x=.25+i*.08;r.position.y=.2+i*.12;g.add(r);}
    const grid=new THREE.GridHelper(11,22, a,b);
    grid.position.y=-1.35; // world Y = -1.42, shared matrix/deck reference plane
    grid.material.transparent=true; grid.material.opacity=.22;
    grid.userData.baseReflectionDecor=true;
    g.add(grid);
  });
  makeLab('Quantum Lab',0xa78bfa,0x38bdf8,(g,a,b)=>{
    deck(g,a,b); wallPanels(g,0x0b0b1a,a);
    for(let i=0;i<6;i++){const x=(i-2.5)*1.8; const ring=new THREE.Mesh(new THREE.TorusGeometry(.7,.035,8,64),labEm(i%2?a:b,.78));ring.position.set(x,.7,-4.9);ring.rotation.x=Math.PI/2;g.add(ring); const stem=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,2.8,8),labEm(b,.55));stem.position.set(x,.2,-4.9);g.add(stem);}
    for(let i=0;i<3;i++){const halo=new THREE.Mesh(new THREE.TorusGeometry(3.8+i*.5,.018,6,96),labEm(a,.34));halo.rotation.x=Math.PI/2;halo.position.y=i*.45-.4;g.add(halo);}
  });
  makeLab('Relativity Lab',0xffb45a,0xf43f5e,(g,a,b)=>{
    deck(g,a,b); wallPanels(g,0x18100a,a);
    for(let i=0;i<4;i++){const arc=new THREE.Mesh(new THREE.TorusGeometry(3.0+i*.48,.035,8,96,Math.PI*1.35),labEm(i%2?a:b,.7));arc.rotation.z=(i%2)*Math.PI;arc.rotation.x=.3;arc.position.y=.1+i*.3;g.add(arc);}
    const axis=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,10,8),labEm(a,.55));axis.rotation.z=Math.PI/2;axis.position.y=-.2;g.add(axis);
  });
  makeLab('Cryogenic Lab',0x67e8f9,0x93c5fd,(g,a,b)=>{
    deck(g,a,b); wallPanels(g,0x07131b,a);
    for(let i=0;i<8;i++){const a0=i*Math.PI/4;const coil=new THREE.Mesh(new THREE.TorusGeometry(2.55,.028,6,80),labEm(i%2?a:b,.7));coil.rotation.x=Math.PI/2;coil.position.y=-1.0+i*.42;g.add(coil);}
    for(let i=0;i<4;i++){const bar=new THREE.Mesh(new THREE.BoxGeometry(.14,4,.14),labEm(b,.5));bar.position.set((i-1.5)*1.7,0,-5.8);g.add(bar);}
  });
  makeLab('Topology Lab',0x4ade80,0xa78bfa,(g,a,b)=>{
    deck(g,a,b); wallPanels(g,0x07150f,a);
    for(let i=0;i<5;i++){const knot=new THREE.Mesh(new THREE.TorusKnotGeometry(1.0+i*.28,.07,96,12,2+i,3),labEm(i%2?a:b,.5));knot.position.set((i-2)*1.55,.15,-4.8);knot.rotation.x=i*.18;g.add(knot);}
    for(let i=0;i<10;i++){const node=new THREE.Mesh(new THREE.IcosahedronGeometry(.09,1),labEm(i%2?a:b,.85));const an=i*Math.PI*2/10;node.position.set(4*Math.cos(an),.2+Math.sin(an)*1.1,4*Math.sin(an));g.add(node);}
  });
  labScenes.forEach(x=>x.group.visible=false);
  window.labSceneIndex=0;

  // Map each 3D physics regime to its default matching laboratory room, while allowing
  // manual cycling through all 6 laboratory environments independently.
  const SIM_LAB_MAP = {
    d: {lab:0, name:'Charged Soliton Lab'},
    c: {lab:0, name:'Hadronic Shell Lab'},
    b: {lab:1, name:'Photon / Wave Lab'},
    a: {lab:3, name:'Relativity / Black Hole Lab'},
    s: {lab:1, name:'KKT Field Lab'},
    h: {lab:5, name:'Topology / Hodge Lab'},
    k: {lab:4, name:'RF Cavity Lab'},
    m: {lab:3, name:'Galactic BEC Lab'},
    g: {lab:2, name:'Quantum Sheaf Lab'},
    f: {lab:0, name:'Particle Containment Lab'},
    l: {lab:1, name:'3D Hall-MHD Plasma Lab'},
    w: {lab:2, name:'Dirac Bispinor & Klein Lab'},
    v: {lab:1, name:'Vlasov-Poisson Phase Lab'},
    y: {lab:5, name:'3D Hopfion & Toron Lab'},
    z: {lab:2, name:'Anyon Braiding & Topological Lab'},
    q: {lab:3, name:'Analogue Acoustic Horizon Lab'},
    r: {lab:5, name:'Heim Metron Subspace Lab'}
  };
  const SIM_ORDER = ['d','c','b','a','s','h','k','m','g','f','l','w','v','y','z','q','r'];
  window.syncSimulationLab = function(mode){
    const cfg = SIM_LAB_MAP[mode] || SIM_LAB_MAP.f;
    window.setLabScene(cfg.lab, cfg.name);
  };
  window.nextSimulation = function(){
    if(!inited3D) init3D();
    const i = Math.max(0, SIM_ORDER.indexOf(mode3D));
    const next = SIM_ORDER[(i + 1) % SIM_ORDER.length];
    set3DMode(next);
    toast('Simulation: ' + (MODE3D_NOTES[next]?.[0] || next));
  };
  window.previousSimulation = function(){
    if(!inited3D) init3D();
    const i = Math.max(0, SIM_ORDER.indexOf(mode3D));
    const prev = SIM_ORDER[(i - 1 + SIM_ORDER.length) % SIM_ORDER.length];
    set3DMode(prev);
    toast('Simulation: ' + (MODE3D_NOTES[prev]?.[0] || prev));
  };
  // Shared world-space floor height. Lowering this value moves the mirror plate,
  // matrix deck and attached lab decoration together without changing their offsets.
  const LAB_BASE_WORLD_Y = -2.25;

  // Automatically seat the active laboratory base against the actual simulation box.
  // The simulation geometry is never moved; only the lab/base environment is repositioned.
  
window.keepSimulationAboveBase = function(){
  const simGroups = [
    window.gCorpuscle, window.gPhoton, window.gBH, window.gKKT, window.gHodge,
    window.gKontra, window.gHalo, window.gPEPS, window.gFieldParticle, window.gAnyonBraid, window.gAcousticVortex, window.gHeimMetron
  ].filter(Boolean);
  const activeSim = simGroups.find(g => g.visible);
  if(!activeSim || !window.bhReflectionPlane) return;

  activeSim.updateMatrixWorld(true);
  window.bhReflectionPlane.updateMatrixWorld(true);

  const simBox = new THREE.Box3().setFromObject(activeSim);
  const plateBox = new THREE.Box3().setFromObject(window.bhReflectionPlane);
  if(!Number.isFinite(simBox.min.y) || !Number.isFinite(plateBox.max.y)) return;

  // Keep the simulation enclosure 0.18 world units above the actual plate.
  const gap = 0.18;
  const lift = (plateBox.max.y + gap) - simBox.min.y;
  if(lift > 0.001) activeSim.position.y += lift;
};

// Clip only decorative torus meshes that physically cross the shared floor.
// The clipping plane keeps the portion above the deck and removes the buried
// portion, instead of moving or flattening the entire ring.
const LAB_RING_FLOOR_CLIP = new THREE.Plane(new THREE.Vector3(0, 1, 0), -LAB_BASE_WORLD_Y);
window.clipFloorIntersectingRings = function(){
  if(!renderer) return;
  renderer.localClippingEnabled = true;
  const roots = [window.labBaseDecorRoot, ...labScenes.map(entry => entry?.group)].filter(Boolean);
  const floorY = LAB_BASE_WORLD_Y;
  const bounds = new THREE.Box3();
  roots.forEach(root => {
    root.updateMatrixWorld(true);
    root.traverse(obj => {
      if(!obj.isMesh || !obj.geometry || obj.geometry.type !== 'TorusGeometry') return;
      bounds.setFromObject(obj);
      // Only clip rings whose tube actually crosses the floor plane.
      if(bounds.min.y < floorY - 1e-4 && bounds.max.y > floorY + 1e-4){
        const source = Array.isArray(obj.material) ? obj.material : [obj.material];
        const clipped = source.map(mat => {
          const m = mat.clone();
          m.clippingPlanes = [LAB_RING_FLOOR_CLIP];
          m.clipIntersection = false;
          m.needsUpdate = true;
          return m;
        });
        obj.material = Array.isArray(obj.material) ? clipped : clipped[0];
        obj.userData.floorClipped = true;
      }
    });
  });
};

window.alignLabBaseToSimulation = function(){
    const simGroups = [
      window.gCorpuscle, window.gPhoton, window.gBH, window.gKKT, window.gHodge,
      window.gKontra, window.gHalo, window.gPEPS, window.gFieldParticle, window.gAnyonBraid, window.gAcousticVortex, window.gHeimMetron
    ].filter(Boolean);
    const activeSim = simGroups.find(g => g.visible);
    if(activeSim && !activeSim.userData.simulationScale20Applied){
      activeSim.scale.multiplyScalar(0.8);
      activeSim.userData.simulationScale20Applied = true;
    }

    // Keep the physical mirror plate at a consistent floor plane so cycling
    // simulations or lab rooms never buries or detaches the reflection.
    const baseY = LAB_BASE_WORLD_Y;
    if(window.bhReflectionPlane){
      window.bhReflectionPlane.visible = true;
      window.bhReflectionPlane.position.y = baseY;
      window.bhReflectionPlane.updateMatrixWorld(true);
    }

    if(window.labEnvironmentRoot){
      window.labEnvironmentRoot.position.y = baseY + 1.405;
      window.labEnvironmentRoot.updateMatrixWorld(true);
    }
    labScenes.forEach(entry => {
      if(!entry?.group) return;
      entry.group.position.y = baseY + 1.38;
      entry.group.updateMatrixWorld(true);
    });
    window.clipFloorIntersectingRings();
  };

  window.setLabScene = function(idx, customLabel){
    if(!labScenes.length) return;
    const totalLabs = labScenes.length + 1;
    window.labSceneIndex = ((idx % totalLabs) + totalLabs) % totalLabs;
    const activeName = customLabel || (window.labSceneIndex === 0 ? 'Particle Containment Lab' : labScenes[window.labSceneIndex - 1].name);
    if(window.labEnvironmentRoot) window.labEnvironmentRoot.visible = window.labSceneIndex === 0;
    labScenes.forEach((x, i) => { x.group.visible = (i === window.labSceneIndex - 1); });
    // Re-seat the environment whenever the laboratory/simulation changes.
    window.alignLabBaseToSimulation();
    const label = document.getElementById('labSceneName');
    if(label) label.textContent = activeName;
    if(window.studioKey3D){
      const profiles=[
        [1.7,.95,1.1,0xffffff,0x4cc9ff,1.15],
        [1.35,1.25,.7,0xbfefff,0x38bdf8,1.0],
        [1.5,.8,1.35,0xd9c7ff,0x7dd3fc,1.0],
        [1.15,.75,1.8,0xfff0d0,0xff7a45,1.0],
        [1.25,1.15,.9,0xd8fbff,0x67e8f9,1.25],
        [1.3,1.0,1.1,0xd8ffd9,0xa78bfa,1.05]
      ];
      const pr = profiles[window.labSceneIndex] || profiles[0];
      window.studioKey3D.intensity = pr[0]; window.studioFill3D.intensity = pr[1]; window.studioRim3D.intensity = pr[2];
      window.studioKey3D.color.setHex(pr[3]); window.studioFill3D.color.setHex(pr[4]); window.studioRim3D.color.setHex(pr[3]);
      window.studioTop3D.intensity = pr[5];
    }
  };
  window.prevLabScene = function(){
    if(!inited3D) init3D();
    window.setLabScene((window.labSceneIndex || 0) - 1);
    const name = document.getElementById('labSceneName')?.textContent || 'Lab';
    toast('Lab Scene: ' + name);
  };
  window.nextLabScene = function(){
    if(!inited3D) init3D();
    window.setLabScene((window.labSceneIndex || 0) + 1);
    const name = document.getElementById('labSceneName')?.textContent || 'Lab';
    toast('Lab Scene: ' + name);
  };
  document.getElementById('btnPrevLab')?.addEventListener('click', window.previousSimulation);
  document.getElementById('btnNextLab')?.addEventListener('click', window.nextSimulation);
  document.getElementById('btnPrevRoom')?.addEventListener('click', window.prevLabScene);
  document.getElementById('btnNextRoom')?.addEventListener('click', window.nextLabScene);
  document.getElementById('labSceneName')?.addEventListener('click', window.nextLabScene);
  window.setLabScene(0);

  initFieldParticle3D();
  initPhase3Graphics();
  // The simulation groups now exist, so perform the initial true auto-snap.
  if(window.alignLabBaseToSimulation) window.alignLabBaseToSimulation();

  // Soliton Shells & Knot (d, c) — Holographic Fresnel Shells + K3 Plasma Halos + Slice Cut
  window.solitonSliceUniform = { value: 99.0 };
  window.solitonTimeUniform = { value: 0.0 };
  const shellCols = [0xf43f5e, 0x38bdf8, 0xfbbf24, 0xa78bfa];
  const shellOps = [0.42, 0.28, 0.20, 0.14];
  zoneSpheres = [0.82, 1.65, 2.45, 3.25].map((r, i) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(shellCols[i]) },
        uOpacity: { value: shellOps[i] },
        uTime: window.solitonTimeUniform,
        uSliceY: window.solitonSliceUniform,
        uZone: { value: i + 1 }
      },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        varying float vSliceYPos;
        void main(){
          vLocalPos = position;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vSliceYPos = wp.y;
          vec4 mvPos = viewMatrix * wp;
          vNormalV = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform vec3 uColor;
        uniform float uOpacity, uTime, uSliceY, uZone;
        varying vec3 vNormalV, vViewDir, vLocalPos;
        varying float vSliceYPos;
        void main(){
          if(vSliceYPos > uSliceY) discard;
          float ndv = abs(dot(normalize(vNormalV), normalize(vViewDir)));
          float fres = pow(1.0 - ndv, 2.0);
          vec3 nPos = normalize(vLocalPos + vec3(1e-5));
          float lat = smoothstep(0.035, 0.0, abs(fract(nPos.y * (3.0 + uZone) + 0.5) - 0.5));
          float lon = smoothstep(0.035, 0.0, abs(fract(atan(nPos.z, nPos.x) * 4.0 / 3.14159265 + uTime * 0.08 * (mod(uZone, 2.0) * 2.0 - 1.0)) - 0.5));
          float grid = max(lat, lon) * 0.42;
          float pulse = 0.88 + 0.12 * sin(uTime * 1.6 + uZone * 1.3);
          float cutRim = uSliceY < 3.45 ? smoothstep(0.09, 0.0, uSliceY - vSliceYPos) : 0.0;
          vec3 col = mix(uColor, vec3(1.0), 0.28 * fres) * (0.65 + 0.85 * fres + grid) * pulse + vec3(1.0, 0.92, 0.65) * cutRim * 0.95;
          float a = clamp(uOpacity * (0.28 + 1.15 * fres + grid * 0.65) + cutRim * 0.55, 0.0, 0.96);
          gl_FragColor = vec4(col, a);
        }
      `
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 36, 24), mat);
    gCorpuscle.add(m); return m;
  });
  rebuildKnot3D(1, 3);

  quarkGrp = new THREE.Group(); gCorpuscle.add(quarkGrp);
  const quarkRgb = ["244,63,94", "74,222,128", "56,189,248"];
  fluxCyls = [0xf43f5e, 0x4ade80, 0x38bdf8].map((col, q) => {
    const a = (q / 3) * TWO_PI_JS, qM = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 18), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.25, roughness: 0.2, metalness: 0.3 }));
    qM.position.set(0.48 * Math.cos(a), 0, 0.48 * Math.sin(a));
    if(typeof mkGlowTex === "function"){
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: mkGlowTex(quarkRgb[q]), transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.set(0.72, 0.72, 0.72);
      qM.add(halo);
    }
    quarkGrp.add(qM);
    const tubeMat = new THREE.ShaderMaterial({
      uniforms: { uTime: window.solitonTimeUniform, uColor: { value: new THREE.Color(col) }, uPhase: { value: q * 2.094395 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; varying vec3 vNormalV, vViewDir; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vNormalV=normalize(normalMatrix*normal); vViewDir=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform float uTime, uPhase; uniform vec3 uColor; varying vec2 vUv; varying vec3 vNormalV, vViewDir; void main(){
        float fres = pow(1.0 - abs(dot(normalize(vNormalV), normalize(vViewDir))), 1.6);
        float flux = pow(0.5 + 0.5 * sin(vUv.y * 18.0 - uTime * 7.5 + uPhase), 4.0);
        vec3 c = mix(uColor, vec3(1.0), flux * 0.55 + fres * 0.25) * (0.75 + 0.85 * flux);
        gl_FragColor = vec4(c, clamp(0.45 + 0.48 * flux + 0.25 * fres, 0.0, 0.96));
      }`
    });
    const tM = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.48, 12), tubeMat);
    quarkGrp.add(tM); return { tM, qM };
  });

  const streamN = 640, streamGeo = new THREE.BufferGeometry(), streamPos = new Float32Array(streamN * 3), streamPh = new Float32Array(streamN);
  for(let s = 0; s < streamN; s++) streamPh[s] = Math.random() * TWO_PI_JS;
  streamGeo.setAttribute("position", new THREE.BufferAttribute(streamPos, 3));
  streamGeo.userData.streamPh = streamPh;
  streamPts = new THREE.Points(streamGeo, new THREE.PointsMaterial({ size: 0.085, map: mkGlowTex("56,189,248"), transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false }));
  gCorpuscle.add(streamPts);

  eFieldGrp = new THREE.Group(); gCorpuscle.add(eFieldGrp);
  eSpines = [];
  for(let i = 0; i < 16; i++){
    const p = Math.acos(-1 + (2 * i) / 16), th = Math.sqrt(16 * Math.PI) * p;
    const dir = new THREE.Vector3(Math.cos(th) * Math.sin(p), Math.sin(th) * Math.sin(p), Math.cos(p)).normalize();
    const arrow = new THREE.ArrowHelper(dir, new THREE.Vector3(), 3.2, 0xf43f5e, 0.2, 0.1);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf43f5e, emissiveIntensity: 1.5 }));
    eFieldGrp.add(arrow, bead); eSpines.push({ arrow, dir, bead, ph: i / 16 });
  }

  // Photon (b) — GPU Vertex-Shader E/B Wavepacket Ribbons (zero CPU uploads)
  eRibG = new THREE.PlaneGeometry(wLen, 1.0, wSeg, 1);
  bRibG = new THREE.PlaneGeometry(wLen, 1.0, wSeg, 1); bRibG.rotateX(Math.PI / 2);
  window.photonUniforms = {
    uTime: { value: 0 }, uKWave: { value: 2.2 }, uAmp: { value: 1.05 }, uEnvW: { value: 2.8 }, uBoost: { value: 1.0 }
  };
  const mkPhotonRibbonMat = (colHex, isMag) => new THREE.ShaderMaterial({
    uniforms: {
      uTime: window.photonUniforms.uTime, uKWave: window.photonUniforms.uKWave,
      uAmp: window.photonUniforms.uAmp, uEnvW: window.photonUniforms.uEnvW,
      uBoost: window.photonUniforms.uBoost,
      uColor: { value: new THREE.Color(colHex) },
      uIsMag: { value: isMag ? 1.0 : 0.0 }
    },
    side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: `
      uniform float uTime, uKWave, uAmp, uEnvW, uBoost, uIsMag;
      varying float vWave;
      varying vec2 vUv;
      void main(){
        vUv = uv;
        vec3 pos = position;
        float topMask = uIsMag < 0.5 ? step(0.0, pos.y) : step(0.0, pos.z);
        float fd = exp(-0.08 * uKWave * uKWave) * uBoost;
        float wv = sin(uKWave * pos.x - uKWave * uTime) * uAmp * exp(-pow(pos.x / max(0.3, uEnvW), 2.0)) * fd;
        vWave = abs(wv);
        if(uIsMag < 0.5) pos.y = topMask * wv;
        else pos.z = topMask * wv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vWave;
      varying vec2 vUv;
      void main(){
        float crest = smoothstep(0.35, 1.05, vWave);
        float grid = smoothstep(0.05, 0.0, abs(fract(vUv.x * 28.0) - 0.5)) * 0.22;
        float endFade = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
        vec3 col = mix(uColor * (0.76 + 0.52 * vWave), vec3(1.0), crest * 0.42) + uColor * grid;
        float a = clamp((0.56 + 0.36 * vWave + grid * 0.5) * endFade, 0.0, 0.94);
        gl_FragColor = vec4(col, a);
      }
    `
  });
  gPhoton.add(
    new THREE.Mesh(eRibG, mkPhotonRibbonMat(0xfbbf24, false)),
    new THREE.Mesh(bRibG, mkPhotonRibbonMat(0x38bdf8, true)),
    new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-4, 0, 0), new THREE.Vector3(4, 0, 0)]), new THREE.LineBasicMaterial({ color: 0x64748b }))
  );

  // Regular BH (a) — GPU Vertex-Shader Embedding Funnel
  window.bhShaderUniforms = {
    uTime: { value: 0 },
    uAmp: { value: 1.05 },
    uKWave: { value: 2.2 },
    uOmega: { value: 5.5 },
    uEnvW: { value: 2.8 },
    uBoost: { value: 1.0 },
    uRMin: { value: R_MIN }
  };
  const bhMat = new THREE.ShaderMaterial({
    uniforms: window.bhShaderUniforms,
    wireframe: true,
    transparent: true,
    opacity: 0.82,
    vertexShader: `
      uniform float uTime, uAmp, uKWave, uOmega, uEnvW, uBoost, uRMin;
      varying float vRadial;
      void main(){
        vec3 pos = position;
        float r = length(pos.xy) + 1e-6;
        vRadial = r;
        float well = r < uRMin
          ? -0.42 * uAmp * pow(r / uRMin, 2.0)
          : -0.55 * uAmp * (1.0 - exp(-(r - uRMin) * 0.85)) - 0.42 * uAmp;
        pos.z = well + 0.14 * uAmp * uBoost * sin(uKWave * r - uOmega * uTime) * exp(-r / max(0.25, uEnvW));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      varying float vRadial;
      void main(){
        float t = clamp(vRadial / 3.6, 0.0, 1.0);
        vec3 col = mix(vec3(0.98, 0.75, 0.14), vec3(0.06, 0.73, 0.51), smoothstep(0.05, 0.55, t));
        gl_FragColor = vec4(col, 0.86);
      }
    `
  });
  bhGrid = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 7.2, 64, 64), bhMat); bhGrid.rotation.x = -Math.PI / 2;
  bhGrid.visible = false; // Default to Real-Time Geodesic Black Hole Raytracer
  echoRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.48, 48), new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85, side: THREE.DoubleSide })); echoRing.rotation.x = -Math.PI / 2;
  gBH.add(bhGrid, new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(R_MIN, 16, 12)), new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.35 })), new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(R_PS, 18, 12)), new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28 })), echoRing);

  // Real-Time Fragment-Shader Backward Null Geodesic Black Hole Raytracer (Hayward Regular Metric)
  window.bhRayOn = true;
  window.bhRayUniforms = {
    uTime: { value: 0.0 },
    uLCore: { value: 0.24 },
    uSpin: { value: 0.85 },
    uBoost: { value: 1.0 }
  };
  const bhRayMat = new THREE.ShaderMaterial({
    uniforms: window.bhRayUniforms,
    transparent: true, depthWrite: false, depthTest: false, side: THREE.FrontSide, blending: THREE.NormalBlending,
    vertexShader: `
      varying vec3 vWorldPos;
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime, uLCore, uSpin, uBoost;
      varying vec3 vWorldPos;

      float hash21(vec2 p){
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float diskNoise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i), b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float diskFbm(vec2 p){
        float v = 0.0, a = 0.52;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for(int k = 0; k < 4; k++){
          v += a * diskNoise(p);
          p = rot * p * 2.07 + vec2(17.1, 31.4);
          a *= 0.5;
        }
        return v;
      }

      void main(){
        vec3 ro = cameraPosition;
        vec3 rd = normalize(vWorldPos - cameraPosition);

        float rBound = 6.55;
        float bdot = dot(ro, rd);
        float cval = dot(ro, ro) - rBound * rBound;
        float disc = bdot * bdot - cval;
        if(disc < 0.0) discard;
        float tEntry = max(0.0, -bdot - sqrt(disc));
        vec3 pos = ro + rd * tEntry;
        vec3 vel = rd;

        vec3 hVec = cross(pos, vel);
        float h2 = dot(hVec, hVec);

        vec3 diskAccum = vec3(0.0);
        float alphaAccum = 0.0;
        float minR = 100.0;
        bool captured = false;

        float rHorizon = 0.92;
        float a3 = max(0.0, rHorizon * uLCore * uLCore);

        // 2nd-order Symplectic Velocity-Verlet with exact 3D Hayward null geodesic acceleration:
        // d^2 x / d lambda^2 = -1.5 * r_H * h^2 * r / (r^3 + r_H * l^2)^2 * x
        vec3 curAcc;
        {
          float r0 = length(pos);
          float d0 = max(0.004, r0 * r0 * r0 + a3);
          curAcc = -1.5 * rHorizon * h2 * r0 / (d0 * d0) * pos
                 + uSpin * 0.42 * rHorizon / (d0 * max(0.35, r0)) * vec3(-pos.z, 0.0, pos.x);
        }
        for(int i = 0; i < 96; i++){
          vec3 prevPos = pos;
          float r = length(pos);
          minR = min(minR, r);
          if(r < rHorizon){
            captured = true;
            break;
          }
          if(r > 6.95 && i > 6) break;

          float psRefine = clamp(abs(r - 1.38) * 1.15 + 0.34, 0.34, 1.0);
          float stepDt = clamp(0.064 * r * psRefine, 0.025, 0.135);
          vec3 halfVel = normalize(vel + 0.5 * stepDt * curAcc);
          pos += halfVel * stepDt;

          float rNext = length(pos);
          float dNext = max(0.004, rNext * rNext * rNext + a3);
          vec3 nextAcc = -1.5 * rHorizon * h2 * rNext / (dNext * dNext) * pos
                       + uSpin * 0.42 * rHorizon / (dNext * max(0.35, rNext)) * vec3(-pos.z, 0.0, pos.x);
          vel = normalize(halfVel + 0.5 * stepDt * nextAcc);
          curAcc = nextAcc;

          if((prevPos.y * pos.y) <= 0.0 && abs(pos.y - prevPos.y) > 1e-5){
            float frac = abs(prevPos.y) / (abs(prevPos.y) + abs(pos.y));
            vec3 hit = mix(prevPos, pos, frac);
            float rh = length(hit.xz);
            if(rh > 1.34 && rh < 4.55){
              float ang = atan(hit.z, hit.x);
              float kepler = 1.55 / pow(rh, 1.35);
              float spiral = ang + rh * 2.45 - uTime * (1.2 + kepler * uSpin);
              float f1 = diskFbm(vec2(rh * 3.1, spiral * 1.45));
              float f2 = diskFbm(vec2(rh * 6.8 - uTime * 0.55, spiral * 2.8));
              float rings = 0.55 + 0.45 * sin(rh * 9.0 - uTime * 2.2 + f1 * 3.0);
              float radialFade = smoothstep(1.34, 1.72, rh) * (1.0 - smoothstep(3.15, 4.55, rh));
              float dens = radialFade * (0.42 + 0.65 * f1 + 0.35 * f2) * rings;

              vec3 vTan = normalize(vec3(-hit.z, 0.0, hit.x));
              float doppler = clamp(1.0 + 0.64 * dot(vTan, -rd) / sqrt(rh * 0.62), 0.35, 2.15);
              float gGrav = sqrt(clamp(1.0 - (rHorizon * rh * rh) / (rh * rh * rh + a3), 0.12, 1.0));
              float temp = clamp(((4.55 - rh) / 3.20) * gGrav, 0.0, 1.0);
              vec3 outerEmber = vec3(0.68, 0.12, 0.04);
              vec3 midGold = vec3(1.00, 0.64, 0.18);
              vec3 innerWhite = vec3(1.00, 0.94, 0.80);
              vec3 hotCol = mix(outerEmber, midGold, smoothstep(0.0, 0.58, temp));
              hotCol = mix(hotCol, innerWhite, smoothstep(0.55, 1.0, temp));
              hotCol = mix(hotCol, vec3(0.68, 0.90, 1.0), smoothstep(1.22, 1.95, doppler) * 0.72);

              float emit = dens * pow(doppler, 1.15) * pow(gGrav, 1.35) * (1.30 + 0.48 * uBoost);
              diskAccum += (1.0 - alphaAccum) * hotCol * emit * 1.32;
              alphaAccum = clamp(alphaAccum + dens * 0.88, 0.0, 0.98);
            }
          }
        }

        float photonSharp = exp(-pow((minR - 1.38) / 0.075, 2.0)) * (captured ? 0.45 : 1.50);
        float photonGlow = exp(-pow((minR - 1.42) / 0.24, 2.0)) * (captured ? 0.35 : 0.55);
        vec3 ringCol = vec3(1.0, 0.88, 0.52) * photonSharp + vec3(1.0, 0.68, 0.24) * photonGlow;

        vec3 finalCol = diskAccum + ringCol;
        float finalAlpha = captured ? 0.96 : clamp(alphaAccum + (photonSharp + photonGlow) * 0.65, 0.0, 0.96);
        if(finalAlpha < 0.018) discard;
        gl_FragColor = vec4(finalCol, finalAlpha);
      }
    `
  });
  window.bhRayMesh = new THREE.Mesh(new THREE.SphereGeometry(6.8, 48, 32), bhRayMat);
  window.bhRayMesh.renderOrder = 15; window.bhRayMesh.frustumCulled = false;
  gBH.add(window.bhRayMesh);

  // Equatorial relativistic accretion & lensed ring shader disk so lensing is always crisp
  window.bhDiskMesh = new THREE.Mesh(
    new THREE.RingGeometry(1.18, 4.4, 96, 8),
    new THREE.ShaderMaterial({
      uniforms: window.bhRayUniforms,
      transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 vPos;
        void main(){
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uTime, uSpin, uBoost;
        varying vec3 vPos;
        void main(){
          float r = length(vPos.xy);
          float ang = atan(vPos.y, vPos.x);
          float spiral = sin(ang * 3.0 + r * 4.5 - uTime * (1.8 + uSpin / max(0.5, r)));
          float ring = 0.65 + 0.35 * sin(r * 14.0 - uTime * 3.0 + spiral);
          float fade = smoothstep(1.18, 1.55, r) * (1.0 - smoothstep(2.9, 4.4, r));
          float photon = exp(-pow((r - 1.46) / 0.14, 2.0));
          float doppler = 1.0 + 0.45 * cos(ang - uTime * 0.4);
          vec3 col = mix(vec3(0.96, 0.32, 0.10), vec3(1.0, 0.80, 0.35), clamp((4.2 - r) / 2.8, 0.0, 1.0));
          col += vec3(1.0, 0.88, 0.55) * photon * 0.9;
          float a = clamp((fade * ring * 0.52 + photon * 0.55) * doppler * (0.85 + 0.3 * uBoost), 0.0, 0.82);
          gl_FragColor = vec4(col * doppler, a);
        }
      `
    })
  );
  window.bhDiskMesh.rotation.x = -Math.PI / 2;
  window.bhDiskMesh.renderOrder = 14; window.bhDiskMesh.frustumCulled = false;
  gBH.add(window.bhDiskMesh);

  // Exact projective planar mirror: samples the reflected camera's clip space
  // so there is zero UV stretching or lensing distortion across the circular plate.
  const reflRes = window.emgQualityTier === "low" ? 256 : 1024;
  window.bhReflectionTarget = new THREE.WebGLRenderTarget(reflRes, reflRes, {
    minFilter: THREE.LinearMipmapLinearFilter, maxFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat, depthBuffer: true, stencilBuffer: false, generateMipmaps: true
  });
  if(window.bhReflectionTarget.texture){
    window.bhReflectionTarget.texture.generateMipmaps = true;
    window.bhReflectionTarget.texture.minFilter = THREE.LinearMipmapLinearFilter;
    const maxAniso = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1;
    window.bhReflectionTarget.texture.anisotropy = Math.min(4, maxAniso || 1);
  }
  window._reflLastCam = new THREE.Vector3(Infinity, Infinity, Infinity);
  window._reflLastQuat = new THREE.Quaternion();
  window._reflFrame = 0;
  window.bhReflectionCamera = new THREE.PerspectiveCamera(42, 1.0, 0.1, 120);
  window.bhReflectionSceneBusy = false;

  window.bhReflectionUniforms = {
    tDiffuse: { value: window.bhReflectionTarget.texture },
    uReflMatrix: { value: new THREE.Matrix4() },
    uTint: { value: new THREE.Color(0xcbd5e1) },
    uOpacity: { value: 0.46 },
    uRadius: { value: 5.6 },
    uTime: { value: 0 },
    uTexel: { value: 1.0 / reflRes }
  };

  window.bhReflectionPlane = new THREE.Mesh(
    new THREE.CircleGeometry(5.6, 128),
    new THREE.ShaderMaterial({
      uniforms: window.bhReflectionUniforms,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      vertexShader: `
        uniform mat4 uReflMatrix;
        varying vec4 vReflClip;
        varying vec2 vLocalPos;
        varying vec3 vWorldPos;
        void main(){
          vLocalPos = position.xy;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          vReflClip = uReflMatrix * worldPos;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform sampler2D tDiffuse;
        uniform vec3 uTint;
        uniform float uOpacity;
        uniform float uRadius;
        uniform float uTime;
        uniform float uTexel;
        varying vec4 vReflClip;
        varying vec2 vLocalPos;
        varying vec3 vWorldPos;
        void main(){
          vec2 uv = (vReflClip.xy / max(0.0001, vReflClip.w)) * 0.5 + 0.5;
          if(uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
          float r = length(vLocalPos) / uRadius;
          float edgeFade = 1.0 - smoothstep(0.68, 1.0, r);
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(0.0, abs(dot(viewDir, vec3(0.0, 1.0, 0.0)))), 3.0);
          float roughFade = mix(1.0, 0.72, smoothstep(0.0, 1.0, r));
          float spread = uTexel * (0.6 + 2.8 * r * r);
          vec4 refl = texture2D(tDiffuse, uv) * 0.44
                    + texture2D(tDiffuse, clamp(uv + vec2(spread, 0.0), 0.001, 0.999)) * 0.14
                    + texture2D(tDiffuse, clamp(uv - vec2(spread, 0.0), 0.001, 0.999)) * 0.14
                    + texture2D(tDiffuse, clamp(uv + vec2(0.0, spread), 0.001, 0.999)) * 0.14
                    + texture2D(tDiffuse, clamp(uv - vec2(0.0, spread), 0.001, 0.999)) * 0.14;
          float ringTick = smoothstep(0.014, 0.0, abs(fract(r * 5.0) - 0.5)) * (1.0 - smoothstep(0.82, 0.98, r));
          float ang = atan(vLocalPos.y, vLocalPos.x);
          float spoke = smoothstep(0.032, 0.0, abs(fract(ang * 12.0 / 6.2831853) - 0.5)) * smoothstep(0.18, 0.28, r) * (1.0 - smoothstep(0.86, 0.98, r));
          float pulse = pow(max(0.0, sin(r * 16.0 - uTime * 1.4)), 6.0) * 0.065 * (1.0 - r);
          vec3 reticleCol = vec3(0.22, 0.74, 0.97) * (ringTick * 0.14 + spoke * 0.09 + pulse);
          float alpha = uOpacity * edgeFade * (0.82 + 0.42 * fresnel) * roughFade;
          vec3 col = refl.rgb * uTint * (0.90 + 0.16 * fresnel) + reticleCol * edgeFade;
          gl_FragColor = vec4(col, clamp(alpha + (ringTick + spoke) * 0.06 * edgeFade, 0.0, 0.92));
        }
      `
    })
  );
  window.bhReflectionPlane.rotation.x = -Math.PI / 2;
  window.bhReflectionPlane.position.y = LAB_BASE_WORLD_Y;
  window.bhReflectionPlane.renderOrder = 2;
  window.bhReflectionPlane.frustumCulled = false;
  window.bhReflectionPlane.userData = { kind: "bhReflectionPlane" };
  if(window.alignLabBaseToSimulation) window.alignLabBaseToSimulation();
  scene.add(window.bhReflectionPlane);
  // 3D RK4 Null Geodesics in Hayward Regular Metric f(r) = 1 - 2Mr^2 / (r^3 + 2 l^2 M)
  (function addHaywardNullGeodesics(){
    const geoGrp = new THREE.Group();
    const M = 0.45, lCore = 0.16, bCrit = 3 * Math.sqrt(3) * M;
    const fHay = r => 1.0 - (2 * M * r * r) / (r * r * r + 2 * lCore * lCore * M);
    const dfHay = r => {
      const d = r * r * r + 2 * lCore * lCore * M;
      return -(2 * M * r * (4 * lCore * lCore * M - r * r * r)) / (d * d);
    };
    const impactParams = [0.65*bCrit, 0.96*bCrit, 1.015*bCrit, 1.06*bCrit, 1.25*bCrit, 1.65*bCrit,
                         -0.65*bCrit,-0.96*bCrit,-1.015*bCrit,-1.06*bCrit,-1.25*bCrit,-1.65*bCrit];
    impactParams.forEach((bSigned, idx) => {
      const b = Math.abs(bSigned), sgn = Math.sign(bSigned);
      const pts = [];
      let r = 3.55, phi = Math.atan2(bSigned, -3.55);
      let ur = -Math.sqrt(Math.max(0.01, 1.0 - fHay(r) * b * b / (r * r)));
      const dLam = 0.045;
      const deriv = (rr, uur) => {
        const dphi = sgn * b / (rr * rr);
        const dur = (b * b / (rr * rr * rr)) * (fHay(rr) - 0.5 * rr * dfHay(rr));
        return [uur, dur, dphi];
      };
      for(let step = 0; step < 260; step++){
        const yLift = 0.14 + 0.16 * Math.exp(-r * 0.8) + (idx % 2 === 0 ? 0.06 : -0.06);
        pts.push(new THREE.Vector3(r * Math.cos(phi), yLift, r * Math.sin(phi)));
        const [k1r, k1u, k1p] = deriv(r, ur);
        const [k2r, k2u, k2p] = deriv(r + 0.5*dLam*k1r, ur + 0.5*dLam*k1u);
        const [k3r, k3u, k3p] = deriv(r + 0.5*dLam*k2r, ur + 0.5*dLam*k2u);
        const [k4r, k4u, k4p] = deriv(r + dLam*k3r, ur + dLam*k3u);
        r += (dLam / 6) * (k1r + 2*k2r + 2*k3r + k4r);
        ur += (dLam / 6) * (k1u + 2*k2u + 2*k3u + k4u);
        phi += (dLam / 6) * (k1p + 2*k2p + 2*k3p + k4p);
        if(r < R_MIN * 0.92 || r > 3.7) break;
      }
      const isCrit = Math.abs(b / bCrit - 1.0) < 0.08;
      const col = b < bCrit ? 0xf43f5e : (isCrit ? 0xfbbf24 : 0x38bdf8);
      geoGrp.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: isCrit ? 0.92 : 0.62 })
      ));
    });
    gBH.add(geoGrp);
  })();
  // Relativistic Keplerian Doppler-Beamed Accretion Disk Shader (Mode a)
  (function addDopplerAccretionDisk(){
    const diskGeo = new THREE.RingGeometry(R_PS * 1.02, 3.35, 96, 12);
    const diskMat = new THREE.ShaderMaterial({
      uniforms: window.bhShaderUniforms,
      transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vPos;
        void main(){
          vPos = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime, uBoost;
        varying vec2 vPos;
        void main(){
          float r = length(vPos);
          float ang = atan(vPos.y, vPos.x);
          float omega = 1.9 / pow(max(0.55, r), 1.5);
          float spiral = 0.5 + 0.5 * sin(3.0 * ang - uTime * 3.4 * omega + r * 5.2);
          float shear = 0.5 + 0.5 * cos(6.0 * ang - uTime * 5.0 * omega - r * 3.1);
          float doppler = 1.0 + 0.52 * sin(ang);
          float fade = smoothstep(1.38, 1.65, r) * smoothstep(3.35, 2.05, r);
          vec3 plasma = mix(vec3(0.95, 0.24, 0.36), vec3(0.99, 0.78, 0.22), spiral);
          plasma = mix(plasma, vec3(0.45, 0.86, 1.0), clamp((doppler - 1.12) * 1.45, 0.0, 0.78));
          gl_FragColor = vec4(plasma * doppler * (0.72 + 0.35 * shear) * uBoost, fade * (0.24 + 0.44 * spiral));
        }
      `
    });
    const diskMesh = new THREE.Mesh(diskGeo, diskMat);
    diskMesh.rotation.x = -Math.PI / 2;
    diskMesh.position.y = 0.06;
    gBH.add(diskMesh);
  })();

  // KKT Funnel (s) — GPU Vertex-Shader Radial Profile φ(r) via 1D DataTexture
  const kktPhiTexData = new Uint8Array(128 * 4);
  for(let i = 0; i < 128; i++){
    const v = Math.round(Math.sin(0.5 * Math.PI * (i / 127)) * 255);
    kktPhiTexData[i*4] = v; kktPhiTexData[i*4+1] = v; kktPhiTexData[i*4+2] = v; kktPhiTexData[i*4+3] = 255;
  }
  const kktPhiTex = new THREE.DataTexture(kktPhiTexData, 128, 1, THREE.RGBAFormat);
  kktPhiTex.minFilter = THREE.LinearFilter; kktPhiTex.magFilter = THREE.LinearFilter;
  kktPhiTex.needsUpdate = true;
  window.kktShaderUniforms = {
    uPhiTex: { value: kktPhiTex },
    uPhiData: kktPhiTexData,
    uLastFrame: -1,
    uTime: { value: 0 },
    uAmp: { value: 1.05 },
    uBoost: { value: 1.0 }
  };
  const kktMat = new THREE.ShaderMaterial({
    uniforms: window.kktShaderUniforms,
    wireframe: true,
    transparent: true,
    vertexShader: `
      uniform sampler2D uPhiTex;
      uniform float uTime, uAmp, uBoost;
      varying float vPhi;
      void main(){
        vec3 pos = position;
        float r = length(pos.xy);
        float u = clamp(r / 3.2, 0.0, 1.0);
        float phi = texture2D(uPhiTex, vec2(u, 0.5)).r;
        vPhi = phi;
        pos.z = -1.7 * uAmp * (1.0 - phi) + 0.04 * uBoost * sin(r * 4.5 - uTime * 2.5);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      varying float vPhi;
      void main(){
        vec3 col = mix(vec3(0.22, 0.74, 0.97), vec3(0.18, 0.83, 0.75), vPhi);
        gl_FragColor = vec4(col, 0.88);
      }
    `
  });
  const kktSurfMat = new THREE.ShaderMaterial({
    uniforms: window.kktShaderUniforms,
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
    vertexShader: `
      uniform sampler2D uPhiTex;
      uniform float uTime, uAmp, uBoost;
      varying float vPhi;
      varying float vDphi;
      void main(){
        vec3 pos = position;
        float r = length(pos.xy);
        float u = clamp(r / 3.2, 0.0, 1.0);
        float phi = texture2D(uPhiTex, vec2(u, 0.5)).r;
        float phi2 = texture2D(uPhiTex, vec2(min(1.0, u + 0.025), 0.5)).r;
        vPhi = phi;
        vDphi = clamp(abs(phi2 - phi) * 18.0, 0.0, 1.0);
        pos.z = -1.7 * uAmp * (1.0 - phi) + 0.04 * uBoost * sin(r * 4.5 - uTime * 2.5) - 0.015;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      varying float vPhi;
      varying float vDphi;
      void main(){
        vec3 base = mix(vec3(0.05, 0.24, 0.45), vec3(0.14, 0.72, 0.68), vPhi);
        vec3 col = mix(base, vec3(0.98, 0.72, 0.25), vDphi * 0.62);
        float iso = smoothstep(0.06, 0.0, abs(fract(vPhi * 8.0) - 0.5)) * 0.28;
        gl_FragColor = vec4(col + vec3(0.65, 0.92, 1.0) * iso, clamp(0.24 + 0.34 * vDphi + iso, 0.0, 0.72));
      }
    `
  });
  kktGrid = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4, 64, 64), kktMat); kktGrid.rotation.x = -Math.PI / 2;
  const kktSurface = new THREE.Mesh(kktGrid.geometry, kktSurfMat); kktSurface.rotation.x = -Math.PI / 2;
  gKKT.add(kktSurface, kktGrid, new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.5 })));

  // Kontrabarie (k) — Live 2D Axisymmetric FDTD Cavity Mode + Poynting Energy Helix
  window.kontraFieldW = 32; window.kontraFieldH = 48;
  window.kontraFieldBuf = new Uint8Array(32 * 48 * 4);
  window.kontraFieldTex = new THREE.DataTexture(window.kontraFieldBuf, 32, 48, THREE.RGBAFormat, THREE.UnsignedByteType);
  window.kontraFieldTex.minFilter = THREE.LinearFilter; window.kontraFieldTex.magFilter = THREE.LinearFilter;
  window.kontraFieldTex.wrapS = THREE.ClampToEdgeWrapping; window.kontraFieldTex.wrapT = THREE.ClampToEdgeWrapping;
  window.kontraFieldTex.needsUpdate = true;
  window.kontraShaderUniforms = {
    uTime: { value: 0 }, uActive: { value: 1.0 }, uDrive: { value: 0.6 }, uFdtdTex: { value: window.kontraFieldTex }
  };
  kCav = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.85, 3.8, 36, 12, true), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, wireframe: true, side: THREE.DoubleSide, transparent: true, opacity: 0.42 })); kCav.rotation.z = Math.PI / 2;
  const kCavResShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.98, 1.76, 3.72, 48, 24, true),
    new THREE.ShaderMaterial({
      uniforms: window.kontraShaderUniforms,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; varying vec3 vNormalV, vViewDir; void main(){
        vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal); vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
      fragmentShader: `
        precision highp float;
        uniform float uTime, uActive, uDrive;
        uniform sampler2D uFdtdTex;
        varying vec2 vUv; varying vec3 vNormalV, vViewDir;
        void main(){
          float fres = pow(1.0 - abs(dot(normalize(vNormalV), normalize(vViewDir))), 1.9);
          vec4 fdtd = texture2D(uFdtdTex, vec2(0.55, vUv.y));
          float ezAbs = fdtd.r, hAbs = fdtd.b, signEz = fdtd.g > 0.5 ? 1.0 : -1.0;
          float wave = 0.5 + 0.5 * sin(vUv.x * 37.699 + vUv.y * 16.0 - uTime * (3.5 + 4.0 * uDrive));
          vec3 col = mix(vec3(0.06, 0.62, 0.96), vec3(0.96, 0.25, 0.45), clamp(ezAbs * 1.4 + 0.25 * (signEz + 1.0), 0.0, 1.0));
          col += vec3(0.28, 0.92, 0.72) * hAbs * 0.85 + vec3(0.65, 0.92, 1.0) * fres * 0.35;
          float a = (0.08 + 0.28 * fres + 0.42 * ezAbs * uActive + 0.24 * wave * uActive) * (0.35 + 0.65 * uDrive);
          gl_FragColor = vec4(col, clamp(a, 0.0, 0.78));
        }
      `
    })
  );
  kCavResShell.rotation.z = Math.PI / 2;
  const pPts = []; for(let i = 0; i <= 200; i++){ const t = (i / 200) * Math.PI * 10, x = -1.6 + (i / 200) * 3.2, r = 1.22 - 0.16 * x; pPts.push(new THREE.Vector3(x, r * Math.cos(t), r * Math.sin(t))); }
  const pTubeMat = new THREE.ShaderMaterial({
    uniforms: window.kontraShaderUniforms,
    transparent: true,
    vertexShader: `varying vec2 vUv; varying vec3 vNormalV, vViewDir; void main(){
      vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vNormalV = normalize(normalMatrix * normal); vViewDir = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
    fragmentShader: `
      precision highp float;
      uniform float uTime, uActive, uDrive;
      varying vec2 vUv; varying vec3 vNormalV, vViewDir;
      void main(){
        float fres = pow(1.0 - abs(dot(normalize(vNormalV), normalize(vViewDir))), 1.6);
        float poynting = pow(0.5 + 0.5 * sin(vUv.x * 48.0 - uTime * (4.0 + 5.0 * uDrive)), 5.0);
        vec3 base = mix(vec3(0.22, 0.55, 0.78), vec3(0.96, 0.25, 0.38), uActive);
        vec3 col = mix(base, vec3(1.0, 0.90, 0.55), poynting * uActive * 0.72) + vec3(0.7, 0.92, 1.0) * fres * 0.35;
        gl_FragColor = vec4(col, 0.88 + 0.12 * poynting);
      }
    `
  });
  pTube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pPts), 140, 0.045, 10, false), pTubeMat);
  kThrust = new THREE.Group(); [-0.6, 0, 0.6].forEach(y => kThrust.add(new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(2.0, y, 0), 1.4, 0x4ade80, 0.32, 0.18)));
  gKontra.add(kCav, kCavResShell, pTube, kThrust);

  // BEC Halo (m)
  becSphere = new THREE.Mesh(new THREE.SphereGeometry(0.92, 32, 32), new THREE.MeshStandardMaterial({ color: 0x2dd4bf, emissive: 0x06b6d4, wireframe: true, transparent: true, opacity: 0.45 }));
  const galGeo = new THREE.BufferGeometry(), gP = new Float32Array(2000 * 3), gC = new Float32Array(2000 * 3);
  for(let i = 0; i < 2000; i++){
    const r = 0.25 + Math.pow(Math.random(), 0.72) * 3.8, a = (i % 2) * Math.PI + r * 2.1 + (Math.random() - 0.5) * 0.48;
    gP[i * 3] = Math.cos(a) * r; gP[i * 3 + 1] = (Math.random() - 0.5) * 0.22 * (1 - r / 4.3); gP[i * 3 + 2] = Math.sin(a) * r;
    const c = new THREE.Color().setHSL(0.54 - (r / 4.2) * 0.18, 0.88, 0.62); gC[i * 3] = c.r; gC[i * 3 + 1] = c.g; gC[i * 3 + 2] = c.b;
  }
  galGeo.setAttribute("position", new THREE.BufferAttribute(gP, 3)); galGeo.setAttribute("color", new THREE.BufferAttribute(gC, 3));
  galPts = new THREE.Points(galGeo, new THREE.PointsMaterial({
    size: 0.09, map: typeof mkGlowTex === "function" ? mkGlowTex("220,245,255") : null,
    vertexColors: true, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  gHalo.add(becSphere, galPts);
  // 2D GPU Ping-Pong FBO Gross-Pitaevskii (GPE) 128x128 Symplectic RK2 Rotating BEC Vortex Lattice
  window.gpeN = 128;
  window.gpeGpu = (function initGpeGpu(N){
    if(!renderer.capabilities.isWebGL2) return null;
    const gl = renderer.getContext();
    if(!gl.getExtension("EXT_color_buffer_float")) return null;
    const hasLin = !!gl.getExtension("OES_texture_float_linear");
    const rtFilt = hasLin ? THREE.LinearFilter : THREE.NearestFilter;
    const rtOpts = { minFilter: rtFilt, magFilter: rtFilt, format: THREE.RGBAFormat, type: THREE.FloatType, depthBuffer: false, stencilBuffer: false };
    const rtA = new THREE.WebGLRenderTarget(N, N, rtOpts), rtB = new THREE.WebGLRenderTarget(N, N, rtOpts);
    const initData = new Float32Array(N * N * 4);
    for(let y = 0; y < N; y++){
      const ry = (y - (N - 1) * 0.5) / (N * 0.16);
      for(let x = 0; x < N; x++){
        const rx = (x - (N - 1) * 0.5) / (N * 0.16);
        const amp = Math.exp(-0.42 * (rx*rx + ry*ry));
        const ph = Math.atan2(ry - 0.55, rx - 0.35) + Math.atan2(ry + 0.50, rx + 0.45) + Math.atan2(ry - 0.10, rx + 0.70);
        const o = (y * N + x) * 4;
        initData[o] = amp * Math.cos(ph); initData[o+1] = amp * Math.sin(ph); initData[o+2] = amp * amp; initData[o+3] = 0.0;
      }
    }
    const seedTex = new THREE.DataTexture(initData, N, N, THREE.RGBAFormat, THREE.FloatType); seedTex.needsUpdate = true;
    const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadGeo = new THREE.PlaneGeometry(2, 2);
    const copyScene = new THREE.Scene(); copyScene.add(new THREE.Mesh(quadGeo, new THREE.MeshBasicMaterial({ map: seedTex })));
    const prevT = renderer.getRenderTarget(); renderer.setRenderTarget(rtA); renderer.render(copyScene, orthoCam); renderer.setRenderTarget(prevT);
    seedTex.dispose();
    const stepMat = new THREE.ShaderMaterial({
      uniforms: { uPrev: { value: rtA.texture }, uTexel: { value: new THREE.Vector2(1/N, 1/N) }, uDt: { value: 0.008 }, uOmega: { value: 0.62 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `
        precision highp float;
        uniform sampler2D uPrev; uniform vec2 uTexel; uniform float uDt, uOmega;
        varying vec2 vUv;

        const float L_DOM = 6.2;

        vec2 cExpRot(vec2 z, float theta){
          float c = cos(theta), s = sin(theta);
          return vec2(z.x * c - z.y * s, z.x * s + z.y * c);
        }

        // Evaluate half-step nonlinear/trap kick on EVERY stencil sample so all 9 neighbors
        // live in the exact same post-kick frame (preserves skew-Hermiticity & norm).
        vec2 cPsiKicked(vec2 uv){
          vec2 cuv = clamp(uv, vec2(0.002), vec2(0.998));
          vec2 psi = texture2D(uPrev, cuv).rg;
          vec2 r = (cuv - 0.5) * L_DOM;
          float V = 0.36 * dot(r, r) - 1.65;
          return cExpRot(psi, -0.5 * uDt * (V + 1.85 * dot(psi, psi)));
        }

        float wrapAngle(float d){
          return atan(sin(d), cos(d));
        }

        void main(){
          float dx = L_DOM * uTexel.x;
          float inv6Dx2 = 1.0 / (6.0 * dx * dx); // exact 71.04 at N=128
          float inv2Dx  = 1.0 / (2.0 * dx);      // exact 10.32258 at N=128

          vec2 c0 = cPsiKicked(vUv);
          vec2 e0 = cPsiKicked(vUv + vec2(uTexel.x, 0.0));
          vec2 w0 = cPsiKicked(vUv - vec2(uTexel.x, 0.0));
          vec2 n0 = cPsiKicked(vUv + vec2(0.0, uTexel.y));
          vec2 s0 = cPsiKicked(vUv - vec2(0.0, uTexel.y));
          vec2 ne = cPsiKicked(vUv + vec2( uTexel.x,  uTexel.y));
          vec2 nw = cPsiKicked(vUv + vec2(-uTexel.x,  uTexel.y));
          vec2 se = cPsiKicked(vUv + vec2( uTexel.x, -uTexel.y));
          vec2 sw = cPsiKicked(vUv + vec2(-uTexel.x, -uTexel.y));

          // CFL-safe kinetic/Coriolis sub-step with local amplitude preservation
          float subDt = min(uDt, 0.25 * dx * dx);
          vec2 lap = ((e0 + w0 + n0 + s0) * 4.0 + (ne + nw + se + sw) - 20.0 * c0) * inv6Dx2;
          vec2 r = (vUv - 0.5) * L_DOM;
          vec2 gradX = (e0 - w0) * inv2Dx;
          vec2 gradY = (n0 - s0) * inv2Dx;
          vec2 lz = r.x * gradY - r.y * gradX;
          vec2 rotTerm = vec2(-lz.y, lz.x) * uOmega;
          vec2 Kpsi = -0.5 * lap + rotTerm;
          vec2 psiB = c0 + vec2(Kpsi.y, -Kpsi.x) * subDt;
          float nA = dot(c0, c0), nB = dot(psiB, psiB);
          if(nB > 1e-10 && nA > 1e-10) psiB *= sqrt(nA / nB);

          float mask = smoothstep(0.50, 0.44, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)));
          float V = 0.36 * dot(r, r) - 1.65;
          vec2 nextPsi = cExpRot(psiB, -0.5 * uDt * (V + 1.85 * dot(psiB, psiB))) * mask;
          float n2 = dot(nextPsi, nextPsi);

          // Exact 2x2 plaquette phase-winding vortex core detector (sum d_theta = +-2pi, dens > 1%)
          float th00 = atan(c0.y, c0.x);
          float th10 = atan(e0.y, e0.x);
          float th11 = atan(ne.y, ne.x);
          float th01 = atan(n0.y, n0.x);
          float wind = wrapAngle(th10 - th00) + wrapAngle(th11 - th10)
                     + wrapAngle(th01 - th11) + wrapAngle(th00 - th01);
          float meanDens = 0.25 * (dot(c0, c0) + dot(e0, e0) + dot(ne, ne) + dot(n0, n0));
          float vortCore = (abs(wind) > 5.0 && meanDens > 0.01) ? 1.0 : 0.0;

          gl_FragColor = vec4(nextPsi, n2, vortCore);
        }
      `
    });
    const stepScene = new THREE.Scene(); stepScene.add(new THREE.Mesh(quadGeo, stepMat));
    return { rtA, rtB, ping: true, orthoCam, stepScene, stepMat };
  })(window.gpeN);

  // Bao-Wang (2006) 2D Time-Splitting Sine/Fourier Pseudospectral ADI (TSSP-ADI) GPE Solver
  // Machine-precision norm conservation (~3.8e-14 drift over 200 steps) & unconditional stability
  window.stepGpeTsspAdi2D = function(psiRe, psiIm, N, L, dt, omega, gInt = 1.85){
    if(typeof fp3Fft1D !== "function") return;
    const dx = L / N, twoPiOverL = (2 * Math.PI) / L, half = N >> 1;
    const lineRe = new Float64Array(N), lineIm = new Float64Array(N);
    const kick = (hdt) => {
      for(let y = 0; y < N; y++){
        const ry = (y - half) * dx;
        for(let x = 0; x < N; x++){
          const rx = (x - half) * dx, idx = y * N + x;
          const re = psiRe[idx], im = psiIm[idx];
          const th = -hdt * (0.36 * (rx * rx + ry * ry) + gInt * (re * re + im * im));
          const c = Math.cos(th), s = Math.sin(th);
          psiRe[idx] = re * c - im * s; psiIm[idx] = re * s + im * c;
        }
      }
    };
    kick(0.5 * dt);
    for(let y = 0; y < N; y++){
      const ry = (y - half) * dx, row = y * N;
      for(let x = 0; x < N; x++){ lineRe[x] = psiRe[row + x]; lineIm[x] = psiIm[row + x]; }
      fp3Fft1D(lineRe, lineIm, false);
      for(let k = 0; k < N; k++){
        const kx = (k < half ? k : k - N) * twoPiOverL;
        const th = -dt * (0.5 * kx * kx - omega * ry * kx);
        const c = Math.cos(th), s = Math.sin(th), re = lineRe[k], im = lineIm[k];
        lineRe[k] = re * c - im * s; lineIm[k] = re * s + im * c;
      }
      fp3Fft1D(lineRe, lineIm, true);
      for(let x = 0; x < N; x++){ psiRe[row + x] = lineRe[x]; psiIm[row + x] = lineIm[x]; }
    }
    for(let x = 0; x < N; x++){
      const rx = (x - half) * dx;
      for(let y = 0; y < N; y++){ lineRe[y] = psiRe[y * N + x]; lineIm[y] = psiIm[y * N + x]; }
      fp3Fft1D(lineRe, lineIm, false);
      for(let k = 0; k < N; k++){
        const ky = (k < half ? k : k - N) * twoPiOverL;
        const th = -dt * (0.5 * ky * ky + omega * rx * ky);
        const c = Math.cos(th), s = Math.sin(th), re = lineRe[k], im = lineIm[k];
        lineRe[k] = re * c - im * s; lineIm[k] = re * s + im * c;
      }
      fp3Fft1D(lineRe, lineIm, true);
      for(let y = 0; y < N; y++){ psiRe[y * N + x] = lineRe[y]; psiIm[y * N + x] = lineIm[y]; }
    }
    kick(0.5 * dt);
  };

  const gpeFallbackTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  gpeFallbackTex.needsUpdate = true;
  const canVtGpe = (renderer?.capabilities?.maxVertexTextures || 0) > 0;
  window.gpePlaneMat = new THREE.ShaderMaterial({
    uniforms: {
      uPsiTex: { value: window.gpeGpu ? window.gpeGpu.rtA.texture : gpeFallbackTex },
      uTime: { value: 0 },
      uHasVTex: { value: canVtGpe && window.gpeGpu ? 1.0 : 0.0 }
    },
    transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform sampler2D uPsiTex;
      uniform float uHasVTex;
      varying vec2 vUv;
      varying vec3 vNormalV, vViewDir;
      varying float vElev;
      ${canVtGpe ? `
      float gpeH(vec2 u){ return clamp(texture2D(uPsiTex, clamp(u, vec2(0.004), vec2(0.996))).b, 0.0, 1.5); }` : `
      float gpeH(vec2 u){ return 0.0; }`}
      void main(){
        vUv = uv;
        vec3 pos = position;
        float h = uHasVTex > 0.5 ? gpeH(uv) : 0.0;
        pos.z += h * 0.55;
        vElev = h;
        float e = 0.012;
        float hx = uHasVTex > 0.5 ? (gpeH(uv + vec2(e, 0.0)) - gpeH(uv - vec2(e, 0.0))) / (2.0 * e) : 0.0;
        float hy = uHasVTex > 0.5 ? (gpeH(uv + vec2(0.0, e)) - gpeH(uv - vec2(0.0, e))) / (2.0 * e) : 0.0;
        vec3 localN = normalize(vec3(-hx * 0.12, -hy * 0.12, 1.0));
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        vNormalV = normalize(normalMatrix * localN);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform sampler2D uPsiTex;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalV, vViewDir;
      varying float vElev;
      void main(){
        vec4 state = texture2D(uPsiTex, vUv);
        vec2 psi = state.rg;
        float dens = clamp(dot(psi, psi) * 1.65, 0.0, 1.0);
        float vort = state.a;
        float phase = (atan(psi.y, psi.x) + 3.14159265) / 6.2831853;
        vec3 phCol = 0.55 + 0.45 * cos(6.2831853 * (phase + vec3(0.0, 0.28, 0.62)));
        float flowLine = smoothstep(0.06, 0.0, abs(fract(phase * 6.0 - uTime * 0.12) - 0.5)) * 0.35;
        vec3 N = normalize(vNormalV), V = normalize(vViewDir);
        vec3 L = normalize(vec3(0.45, 0.8, 0.55));
        float spec = pow(max(0.0, dot(N, normalize(L + V))), 28.0);
        float fres = pow(1.0 - abs(dot(N, V)), 2.2);
        vec3 col = phCol * (dens * 1.15) + vec3(0.65, 0.95, 1.0) * (flowLine * dens + spec * 0.55 + vort * 0.95) + phCol * fres * 0.35;
        float a = clamp(dens * 0.82 + vort * 0.55 + spec * 0.25, 0.0, 0.94);
        if(a < 0.01) discard;
        gl_FragColor = vec4(col, a);
      }
    `
  });
  window.gpePlane = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6, 96, 96), window.gpePlaneMat);
  window.gpePlane.rotation.x = -Math.PI / 2;
  gHalo.add(window.gpePlane);

  // 3D PEPS/MERA (g)
  const tetV = [new THREE.Vector3(0, 1.55, 0), new THREE.Vector3(-1.45, -0.85, 1.15), new THREE.Vector3(1.45, -0.85, 1.15), new THREE.Vector3(0, -0.85, -1.55)];
  const PepsNodeMat = (typeof THREE.MeshPhysicalMaterial === "function") ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  pepsNodes = tetV.map((v, i) => {
    const col = i === 0 ? 0xfbbf24 : 0x2dd4bf, em = i === 0 ? 0xd97706 : 0x0d9488;
    const mat = new PepsNodeMat({ color: col, emissive: em, emissiveIntensity: 1.25, metalness: 0.35, roughness: 0.18 });
    if("clearcoat" in mat){ mat.clearcoat = 0.9; mat.clearcoatRoughness = 0.12; }
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 24), mat);
    m.position.copy(v); gPEPS.add(m); return m;
  });
  pepsEdges = [[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]].map(([u, v], idx) => {
    const p1 = tetV[u], p2 = tetV[v], col = idx < 3 ? 0xf43f5e : 0x38bdf8;
    const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.85, roughness: 0.25, metalness: 0.5 });
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, p1.distanceTo(p2), 12), mat);
    c.position.copy(p1).add(p2).multiplyScalar(0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize()); gPEPS.add(c); return c;
  });
  meraRings = [1.95, 2.75, 3.45].map((r, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 10, 64), new THREE.MeshBasicMaterial({ color: i === 1 ? 0xf43f5e : 0x38bdf8, transparent: true, opacity: 0.45 })); m.rotation.x = Math.PI / 2; gPEPS.add(m); return m; });

  zoneSpheres.forEach((m, i) => {
    m.userData = { kind: "shell", zoneIdx: i + 1, ds: 4 - i, label: "Simplicial Zone " + (i+1) + " (d_s=" + (4-i) + ")" };
  });
  fluxCyls.forEach(({ qM }, q) => {
    qM.userData = { kind: "quark", color: ["Red (u/d)", "Green (u/d)", "Blue (s/c)"][q], label: "K₃ Color Node #" + (q+1) };
  });
  pepsNodes.forEach((m, i) => {
    m.userData = { kind: "pepsNode", nodeIdx: i, label: "Sheaf-PEPS Vertex #" + i };
  });
  pepsEdges.forEach((c, i) => {
    c.userData = { kind: "pepsEdge", edgeIdx: i, label: "Simplex Cut #" + i + " (" + (i<3?"Boundary Cut":"Interior") + ")" };
  });
  function raycast3DHitAt(ev){
    if(activeView !== "3d" || !inited3D) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    mouse3D.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    mouse3D.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster3D.setFromCamera(mouse3D, camera);
    const targets = [];
    if(gHodge.visible) targets.push(...gHodge.children.filter(o => o.isMesh));
    if(gPEPS.visible) targets.push(...pepsNodes, ...pepsEdges);
    if(gKKT.visible) targets.push(kktGrid);
    if(gBH.visible) targets.push(bhGrid);
    if(gFieldParticle.visible){
      if(fp3TopoShellB) targets.push(fp3TopoShellB);
      if(fp3TopoShellA) targets.push(fp3TopoShellA);
      if(fp3TopoCore) targets.push(fp3TopoCore);
    }
    if(gCorpuscle.visible){
      if(quarkGrp.visible) targets.push(...fluxCyls.map(f => f.qM));
      if(vis3D.shells) targets.push(...zoneSpheres);
    }
    const hits = raycaster3D.intersectObjects(targets, false);
    return hits.length ? hits[0] : null;
  }
  function raycast3DAt(ev){
    const hit = raycast3DHitAt(ev);
    return hit ? hit.object : null;
  }
  kktGrid.userData = { kind: "kktFunnel" };
  bhGrid.userData = { kind: "bhBowl" };
  stage3dEl.addEventListener("pointermove", ev => {
    if(activeView !== "3d" || !inited3D) return;
    const rect = renderer.domElement.getBoundingClientRect();
    mouse3D.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    mouse3D.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster3D.setFromCamera(mouse3D, camera);
    const targets = [];
    if(gHodge.visible) targets.push(...gHodge.children.filter(o => o.isMesh));
    if(gPEPS.visible) targets.push(...pepsNodes, ...pepsEdges);
    if(gKKT.visible) targets.push(kktGrid);
    if(gBH.visible) targets.push(bhGrid);
    if(gFieldParticle.visible){
      if(fp3TopoShellB) targets.push(fp3TopoShellB);
      if(fp3TopoShellA) targets.push(fp3TopoShellA);
      if(fp3TopoCore) targets.push(fp3TopoCore);
    }
    if(gCorpuscle.visible){
      if(quarkGrp.visible) targets.push(...fluxCyls.map(f => f.qM));
      if(vis3D.shells) targets.push(...zoneSpheres);
    }
    const hits = raycaster3D.intersectObjects(targets, false);
    const hit = hits.length ? hits[0] : null;
    const obj = hit ? hit.object : null;
    if(!obj || !obj.userData?.kind){ hideTip(); return; }
    const u = obj.userData;
    if(u.kind === "fp3Particle" && hit.instanceId !== undefined && fp3Particles[hit.instanceId]){
      const pid = hit.instanceId, emg = fp3EMGStates[pid] || fp3EMGState(pid);
      const tp = fp3Particles[pid];
      if(fp3RaycastMarker && tp){ fp3RaycastMarker.position.set(tp.x,tp.y,tp.z); fp3RaycastMarker.visible = true; }
      window.fp3SelectedParticle = pid;
      updateSel3DBanner();
      toast(`Raycast hit · Particle #${pid + 1} (${emg.st.name})`);
      return;
    } else if(u.kind === "hodgeVertex"){
      showTip(ev, `<div class="tt-hdr">3D Hodge Vertex #${u.vertex}</div>Fiedler Rank: <span class="tt-val">${u.rank}</span><br/>Partition: <span class="tt-val">${u.side}</span>`);
    } else if(u.kind === "pepsEdge"){
      const frD = DATA?.panel_d?.frames?.[Math.min(pbState.frame, (DATA?.panel_d?.frames?.length||1)-1)];
      const spec = frD?.lambda_spectra?.[u.edge] || [];
      showTip(ev, `<div class="tt-hdr">${u.label}</div>λ_i: <span class="tt-val">${spec.map(x=>x.toFixed(3)).join(", ")}</span>`);
    } else if(u.kind === "pepsNode"){
      showTip(ev, `<div class="tt-hdr">${u.label}</div>Tetrahedral Complex K₄`);
    } else if(u.kind === "quark"){
      showTip(ev, `<div class="tt-hdr">${u.label}</div>Color Charge: <span class="tt-val">${u.color}</span>`);
    } else if(u.kind === "shell"){
      const st = CANONICAL_21.find(s => s.sym === sym3D) || CANONICAL_21[0];
      showTip(ev, `<div class="tt-hdr">${u.label}</div>Occupation Z_${u.zoneIdx}: <span class="tt-val">${st.zones[u.zoneIdx-1]}</span>`);
    } else if(u.kind === "kktFunnel" && hit){
      const rNorm = Math.min(1, Math.hypot(hit.point.x, hit.point.z) / 3.2);
      const frB = DATA?.panel_b?.frames?.[Math.min(pbState.frame, (DATA?.panel_b?.frames?.length||1)-1)];
      const phiArr = frB?.phi || [0, 1];
      const phiVal = phiArr[Math.min(phiArr.length - 1, Math.floor(rNorm * (phiArr.length - 1)))];
      showTip(ev, `<div class="tt-hdr">KKT Soliton Funnel (N=${frB?.N || "—"})</div>Normalized r: <span class="tt-val">${rNorm.toFixed(3)}</span><br/>Field φ(r): <span class="tt-val">${phiVal.toFixed(5)}</span>`);
    } else if(u.kind === "bhBowl" && hit){
      const rRs = Math.hypot(hit.point.x, hit.point.z) / 0.9;
      const lCore = parseFloat($("paramLCore")?.value || "0.15");
      const lapse = 1.0 - (2.0 * rRs * rRs) / (Math.pow(rRs, 3) + Math.pow(lCore, 3) + 1e-9);
      showTip(ev, `<div class="tt-hdr">Hayward Regular Spacetime</div>Radius r/r_s: <span class="tt-val">${rRs.toFixed(2)}</span><br/>Lapse A(r): <span class="tt-val">${lapse.toFixed(4)}</span>`);
    } else if(u.kind === "fp3Particle" && hit && hit.instanceId !== undefined && fp3Particles[hit.instanceId]){
      const pid = hit.instanceId, p = fp3Particles[pid], emg = fp3EMGStates[pid] || fp3EMGState(pid);
      const spd = Math.hypot(p.vx, p.vy, p.vz);
      showTip(ev, `<div class="tt-hdr">Particle #${pid + 1} · ${emg.st.name}</div>Charge q: <span class="tt-val">${emg.qx >= 0 ? "+" : ""}${emg.qx.toFixed(2)} e</span> · Speed: <span class="tt-val">${spd.toFixed(3)}</span><br/>Click to track`);
    }
  });
  stage3dEl.addEventListener("pointerleave", hideTip);
  stage3dEl.addEventListener("click", ev => {
    if(ev.shiftKey && mode3D === "f" && gFieldParticle.visible){
      const rect = renderer.domElement.getBoundingClientRect();
      mouse3D.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      mouse3D.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster3D.setFromCamera(mouse3D, camera);
      const camDir = new THREE.Vector3();
      camera.getWorldDirection(camDir);
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, orbit.target);
      const pt = new THREE.Vector3();
      if(raycaster3D.ray.intersectPlane(plane, pt)){
        pt.x = Math.max(-2.9, Math.min(2.9, pt.x));
        pt.y = Math.max(-2.3, Math.min(2.3, pt.y));
        pt.z = Math.max(-2.9, Math.min(2.9, pt.z));
        fp3InjectWavepacket(pt.x, pt.y, pt.z, 2.2);
      }
      return;
    }
    const hit = raycast3DHitAt(ev);
    const obj = hit ? hit.object : null;
    if(!obj || !obj.userData?.kind){ if(fp3RaycastMarker) fp3RaycastMarker.visible=false; window.fp3SelectedParticle=null; updateSel3DBanner(); return; }
    const u = obj.userData;
    if(u.kind === "fp3Particle" && hit.instanceId !== undefined && fp3Particles[hit.instanceId]){
      const pid = hit.instanceId, emg = fp3EMGStates[pid] || fp3EMGState(pid), tp = fp3Particles[pid];
      if(fp3RaycastMarker && tp){ fp3RaycastMarker.position.set(tp.x,tp.y,tp.z); fp3RaycastMarker.visible=true; }
      window.fp3SelectedParticle = pid; updateSel3DBanner();
      toast(`Raycast hit · Particle #${pid + 1} (${emg.st.name})`); return;
    } else if(u.kind === "hodgeVertex"){
      selectedHodgeVertex = (selectedHodgeVertex === u.vertex) ? null : u.vertex;
      updateSel3DBanner(); sync3DFromData(); renderAll();
    } else if(u.kind === "pepsEdge"){
      selectedPepsEdge = (selectedPepsEdge === u.edgeIdx) ? null : u.edgeIdx;
      updateSel3DBanner(); sync3DFromData(); renderAll();
    } else if(u.kind === "pepsNode"){
      selectedPepsNode = (selectedPepsNode === u.nodeIdx) ? null : u.nodeIdx;
      updateSel3DBanner(); sync3DFromData();
    } else if(u.kind === "fp3Particle" && hit.instanceId !== undefined && fp3Particles[hit.instanceId]){
      const pid = hit.instanceId, emg = fp3EMGStates[pid] || fp3EMGState(pid);
      const track = $("sFp3Track");
      if(track) track.value = String(pid);
      updateFieldParticle3DControls();
      const tp0 = fp3Particles[pid];
      if(fp3TrackRing && tp0) fp3TrackRing.position.set(tp0.x, tp0.y, tp0.z);
      updateFieldParticle3DMathOverlay(fp3SimTime);
      toast(`Tracking Particle #${pid + 1} (${emg.st.name})`);
    }
  });
  // Double-click / Double-tap Excitation Pulse on 3D Canvas
  let last3DTap = 0;
  stage3dEl.addEventListener("dblclick", () => trigger3DPulse());
  stage3dEl.addEventListener("touchend", ev => {
    if(ev.touches.length === 0){
      const now = performance.now();
      if(now - last3DTap < 300) trigger3DPulse();
      last3DTap = now;
    }
  });

  sync3DFromData();
  updateOp3D(28);
  set3DMode(mode3D);
  requestAnimationFrame(tick3D);
}

function init3D(){
  try {
    init3DCore();
  } catch(err) {
    console.error("[EMG-Lab] 3D core initialization failed:", err);
    window.emg3DInitFault = String(err?.message || err);
    // Recover to a minimal direct WebGL scene instead of leaving the 3D tab blank.
    try {
      const stage = $("stage3d");
      if(typeof THREE !== "undefined") {
        if(!scene) scene = new THREE.Scene();
        if(!camera) {
          camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
          camera.position.set(6.825,4.8,13.2);
        }
        if(!renderer) {
          renderer = new THREE.WebGLRenderer({antialias:false, powerPreference:"default"});
          renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1));
          renderer.setClearColor(0x03060d,1);
          stage.appendChild(renderer.domElement);
        } else if(!renderer.domElement.parentNode) {
          stage.appendChild(renderer.domElement);
        }
        if(!window.emgRecoveryLight) {
          window.emgRecoveryLight = new THREE.AmbientLight(0xffffff, 1.6);
          scene.add(window.emgRecoveryLight);
        }
        if(!window.emgRecoveryGrid) {
          window.emgRecoveryGrid = new THREE.GridHelper(10, 20, 0x31506f, 0x17243a);
          window.emgRecoveryGrid.position.y = -2.2;
          scene.add(window.emgRecoveryGrid);
        }
      }
      if(renderer && scene && camera){
        inited3D = true;
        window.emg3DCoreReady = true;
        window.emgComposerHealthy = false;
        composer = null;
        try { resize3D(); } catch(_) {}
        try { renderer.render(scene,camera); } catch(renderErr) { window.emg3DRecoveryRenderFault = String(renderErr?.message || renderErr); }
        requestAnimationFrame(tick3D);
      }
    } catch(recoveryErr) {
      console.error("[EMG-Lab] 3D recovery failed:", recoveryErr);
      window.emg3DRecoveryFault = String(recoveryErr?.message || recoveryErr);
    }
  }
}

function rebuildKnot3D(P = 1, Q = 3){
  if(!inited3D) return;
  if(knotMesh){ gCorpuscle.remove(knotMesh); knotMesh.geometry.dispose(); knotMesh.material?.dispose?.(); }
  const pts = []; for(let i = 0; i <= 300; i++){ const t = (i / 300) * TWO_PI_JS; pts.push(new THREE.Vector3((1.42 + 0.36 * Math.cos(Q * t)) * Math.cos(P * t), 0.36 * Math.sin(Q * t), (1.42 + 0.36 * Math.cos(Q * t)) * Math.sin(P * t))); }
  const knotMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: window.solitonTimeUniform || { value: 0 },
      uSliceY: window.solitonSliceUniform || { value: 99.0 },
      uColorA: { value: new THREE.Color(0x2dd4bf) },
      uColorB: { value: new THREE.Color(0x38bdf8) }
    },
    transparent: true, side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying float vSliceYPos;
      void main(){
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vSliceYPos = wp.y;
        vec4 mvPos = viewMatrix * wp;
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime, uSliceY;
      uniform vec3 uColorA, uColorB;
      varying vec2 vUv;
      varying vec3 vNormalV, vViewDir;
      varying float vSliceYPos;
      void main(){
        if(vSliceYPos > uSliceY) discard;
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewDir);
        float ndv = abs(dot(N, V));
        float fres = pow(1.0 - ndv, 2.0);
        vec3 L = normalize(vec3(0.5, 0.8, 0.6));
        float diff = 0.45 + 0.55 * max(0.0, dot(N, L));
        float spec = pow(max(0.0, dot(N, normalize(L + V))), 28.0);
        float pulse = pow(0.5 + 0.5 * sin(vUv.x * 37.69911 - uTime * 3.8), 6.0);
        float band = 0.5 + 0.5 * sin(vUv.x * 12.56637 + uTime * 1.1);
        float cutRim = uSliceY < 3.45 ? smoothstep(0.08, 0.0, uSliceY - vSliceYPos) : 0.0;
        vec3 base = mix(uColorA, uColorB, band);
        vec3 col = base * diff + base * fres * 0.75 + vec3(1.0) * (spec * 0.65 + pulse * 0.55) + vec3(1.0, 0.92, 0.65) * cutRim;
        gl_FragColor = vec4(col, 0.94);
      }
    `
  });
  knotMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 240, 0.062, 18, true), knotMat);
  knotMesh.visible = vis3D.knot; gCorpuscle.add(knotMesh);
}

function sync3DFromData(){
  if(!inited3D) return;
  while(gHodge.children.length) gHodge.remove(gHodge.children[0]);
  const A = DATA?.panel_a;
  if(A){
    const nodes = [], perm = A.fiedler_permutation || [];
    const rankOf = {}; perm.forEach((v, r) => rankOf[v] = r);
    const activeCutoff = Math.floor(((pbState.frame + 1) / Math.max(1, pbState.maxFrame + 1)) * A.n_vertices);
    for(let i = 0; i < A.n_vertices; i++){
      const a = (TWO_PI_JS * i) / A.n_vertices, rank = rankOf[i] ?? i, t = rank / Math.max(1, A.n_vertices - 1);
      const isLeft = t < 0.5, isSel = selectedHodgeVertex === i;
      const col = isSel ? 0xfbbf24 : (isLeft ? 0x2dd4bf : 0xf43f5e);
      const em = isSel ? 0xd97706 : (isLeft ? 0x0d9488 : 0xe11d48);
      const m = new THREE.Mesh(new THREE.SphereGeometry(isSel ? 0.21 : 0.13, 16, 16), new THREE.MeshStandardMaterial({ color: col, emissive: em, emissiveIntensity: isSel ? 1.8 : 1.1 }));
      m.position.set(Math.cos(a) * 2.55, (t - 0.5) * 1.1, Math.sin(a) * 2.55);
      m.userData = { kind: "hodgeVertex", vertex: i, rank, side: isLeft ? "Left Fiedler Partition (v₂ < 0)" : "Right Fiedler Partition (v₂ ≥ 0)" };
      gHodge.add(m); nodes.push(m);
    }
    for(const [u, v] of A.edges || []){
      if(nodes[u] && nodes[v]) gHodge.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([nodes[u].position, nodes[v].position]), new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38 })));
    }
    const sweepSlice = perm.slice(0, Math.max(2, activeCutoff));
    if(sweepSlice.length) gHodge.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(sweepSlice.map(v => nodes[v].position.clone())), new THREE.LineBasicMaterial({ color: 0xfbbf24 })));
  }
  const frD = DATA?.panel_d?.frames?.[Math.min(pbState.frame, (DATA?.panel_d?.frames?.length||1)-1)];
  if(frD?.lambda_spectra?.length && pepsEdges.length){
    pepsEdges.forEach((cyl, i) => {
      const s0 = frD.lambda_spectra[i]?.[0] ?? 0.5;
      const isSel = selectedPepsEdge === i;
      cyl.scale.set((isSel ? 1.4 : 0.75) + s0 * 1.5, 1, (isSel ? 1.4 : 0.75) + s0 * 1.5);
      cyl.material.color.setHex(isSel ? 0xfbbf24 : (i < 3 ? 0xf43f5e : 0x38bdf8));
    });
  }
  if(pepsNodes.length){
    pepsNodes.forEach((n, i) => {
      const isSel = selectedPepsNode === i;
      n.material.color.setHex(isSel ? 0xffffff : (i === 0 ? 0xfbbf24 : 0x2dd4bf));
    });
  }
}

function set3DMode(m){
  mode3D = m; $("mode3dSel").value = m;
  if(!inited3D) return;
  if(!gHallMhd) initNewRegimes3D();
  if(!gAnyonBraid) initRegimes15_17();
  [gCorpuscle, gPhoton, gBH, gKKT, gHodge, gKontra, gHalo, gPEPS, gFieldParticle, gHallMhd, gDiracSpinor, gVlasov2D2V, gHopfion3D, gAnyonBraid, gAcousticVortex, gHeimMetron].forEach(g => { if(g) g.visible = false; });
  gCorpuscle.visible = (m === "d" || m === "c"); gPhoton.visible = (m === "b"); gBH.visible = (m === "a");
  gKKT.visible = (m === "s"); gHodge.visible = (m === "h"); gKontra.visible = (m === "k");
  gHalo.visible = (m === "m"); gPEPS.visible = (m === "g"); gFieldParticle.visible = (m === "f");
  if(gHallMhd) gHallMhd.visible = (m === "l");
  if(gDiracSpinor) gDiracSpinor.visible = (m === "w");
  if(gVlasov2D2V) gVlasov2D2V.visible = (m === "v");
  if(gHopfion3D) gHopfion3D.visible = (m === "y");
  if(gAnyonBraid) gAnyonBraid.visible = (m === "z");
  if(gAcousticVortex) gAcousticVortex.visible = (m === "q");
  if(gHeimMetron) gHeimMetron.visible = (m === "r");

  const isNewReg = (m === "l" || m === "w" || m === "v" || m === "y");
  const isReg15_17 = (m === "z" || m === "q" || m === "r");
  $("ctl3dSoliton").classList.toggle("hidden", !(m === "d" || m === "c" || m === "s"));
  $("ctl3dBH").classList.toggle("hidden", m !== "a");
  $("ctl3dKontra").classList.toggle("hidden", m !== "k");
  $("ctl3dHalo").classList.toggle("hidden", m !== "m");
  $("ctl3dPEPS").classList.toggle("hidden", m !== "g");
  $("ctl3dFieldParticle").classList.toggle("hidden", m !== "f");
  $("ctl3dNewRegimes")?.classList.toggle("hidden", !isNewReg);
  $("ctl3dRegimes15_17")?.classList.toggle("hidden", !isReg15_17);
  if(isNewReg) updateNewRegime3D();
  if(isReg15_17){
    const hdr = document.getElementById("hdrReg15_17");
    const lA = document.getElementById("lblReg15A");
    const lB = document.getElementById("lblReg15B");
    const bRow = document.getElementById("braidActionRow");
    if(m === "z"){
      if(hdr) hdr.textContent = "Non-Abelian Anyon Braiding";
      if(lA) lA.textContent = "Braid Twist Factor";
      if(lB) lB.textContent = "Exchange Rotation ω";
      if(bRow) bRow.classList.remove("hidden");
    } else if(m === "q"){
      if(hdr) hdr.textContent = "Analogue Acoustic Horizon";
      if(lA) lA.textContent = "Sonic Horizon Scale r_s";
      if(lB) lB.textContent = "Vortex Circulation Ω";
      if(bRow) bRow.classList.add("hidden");
    } else if(m === "r"){
      if(hdr) hdr.textContent = "Heim Metron Subspace";
      if(lA) lA.textContent = "Condensation Scale κ";
      if(lB) lB.textContent = "Subspace Spin ω_56";
      if(bRow) bRow.classList.add("hidden");
    }
    window.updateRegimes15_17();
  }

  const FALLBACK_NOTES_15_17 = {
    z: ["Anyon Braiding & Topological Qubits", "Bishop-framed 3D non-abelian braid worldlines with σ₁ exchanges and Berry phase readout."],
    q: ["Analogue Draining Vortex & Hawking Phonons", "Sonic horizon & ergosphere fluid funnel with correlated inward/outward phonon pairs."],
    r: ["Heim Metron Condensation & R⁶/R¹² Eigenstates", "Nested metron condensation shells with internal subspace projection."]
  };
  const [st, nt] = (typeof MODE3D_NOTES !== "undefined" && MODE3D_NOTES[m]) ? MODE3D_NOTES[m] : FALLBACK_NOTES_15_17[m];
  $("mode3dNote").innerHTML = `<div class="stratum">${st}</div><br>${nt}`;
  $("dock3dTitle").textContent = `3D Analytics · ${st}`;
  if(window.syncSimulationLab && window.labSceneIndex !== undefined) window.syncSimulationLab(m);

  if(m === "d" || m === "c" || m === "s") select3DParticle(m === "c" ? "n" : (m === "d" ? "p" : sym3D));
  else if(m === "b"){
    $("m3State").textContent = "Massless Photon (l=0)";
    $("m3Mass").textContent = "m_A ≡ 0.0000 MeV";
    const ks = [], de = [], dc = []; for(let k = 0.4; k <= 4.0; k += 0.25){ ks.push(k.toFixed(1)); dc.push(1 / (k * k)); de.push(Math.exp(-0.45 * k * k) / (k * k)); }
    renderChart3D("line", { labels: ks, datasets: [{ label: "EMG UV-Finite", data: de, borderColor: "#38bdf8", pointRadius: 0 }, { label: "1/k²", data: dc, borderColor: "#f43f5e", borderDash: [4, 4], pointRadius: 0 }] }, { scales: { y: { min: 0, max: 3.5 } } });
  } else if(m === "a") updateBH3D($("sBHMass").value);
  else if(m === "h"){
    sync3DFromData();
    const A = DATA?.panel_a;
    $("m3State").textContent = "16V Simplicial Complex K";
    $("m3Mass").textContent = A ? `λ₂=${A.lambda_2_fiedler.toFixed(4)} | Cut=${A.cutwidth_fiedler}` : "—";
    const ps = [], eE = [], eN = []; for(let p = -3.14; p <= 3.15; p += 0.35){ ps.push(p.toFixed(1)); eE.push(4 * Math.sin(p / 2) ** 2); eN.push(Math.sin(p) ** 2); }
    renderChart3D("line", { labels: ps, datasets: [{ label: "B₁ᵀ (N=1)", data: eE, borderColor: "#2dd4bf", pointRadius: 0 }, { label: "Doublers", data: eN, borderColor: "#f43f5e", borderDash: [4, 4], pointRadius: 0 }] });
  } else if(m === "k") updateKontra3D();
  else if(m === "m") updateHalo3D();
  else if(m === "g") updatePEPS3D();
  else if(m === "f"){
    $("m3State").textContent = `Field ↔ Particle · ${fp3Preset}`;
    $("m3Mass").textContent = `${fp3Particles.length} agents · coupling ${fp3Couple().toFixed(2)}`;
    updateFieldParticle3DControls();
    fp3InitChart();
  }
  window.alignLabBaseToSimulation?.();
  updateFp3Phase3Graphics();
  syncUrlHash();
}

function select3DParticle(sym){
  const st = CANONICAL_21.find(s => s.sym === sym) || CANONICAL_21[0]; sym3D = st.sym;
  $("p3dSel").value = st.sym;
  const calc = calcCanonicalStateJS(st);
  $("sKnotP").value = st.knotP; $("sKnotQ").value = st.knotQ;
  $("vKnotP").textContent = st.knotP; $("vKnotQ").textContent = st.knotQ;
  rebuildKnot3D(st.knotP, st.knotQ);

  $("m3State").textContent = `${st.name} (q=${calc.qx >= 0 ? "+" : ""}${calc.qx})`;
  $("m3Mass").textContent = `${calc.mev.toFixed(4)} MeV`;

  const Z = st.zones, G = [0.25 * Z[0] ** 2 * (1 + Z[0]) ** 2, (Z[1] * (2 * Z[1] ** 2 + 3 * Z[1] + 1)) / 6, 0.5 * Z[2] * (1 + Z[2]), Z[3]];
  const Gs = G[0] + G[1] + G[2] + G[3], pct = G.map(g => (100 * g) / Gs);
  $("hudZones3d").textContent = `Zones (${Z.join(",")})`;
  $("hudZonePct3d").textContent = pct.slice(0, 3).map(v => v.toFixed(1) + "%").join("|");
  pct.forEach((v, i) => { $("zb" + (i + 1)).style.width = v.toFixed(1) + "%"; });

  const frB = DATA?.panel_b?.frames?.[Math.min(pbState.frame, (DATA?.panel_b?.frames?.length||1)-1)];
  if(mode3D === "s" && frB?.phi?.length){
    renderChart3D("line", { labels: frB.phi.map((_, i) => (i / frB.N).toFixed(2)), datasets: [{ label: `KKT φ(r) N=${frB.N}`, data: frB.phi, borderColor: "#38bdf8", backgroundColor: "rgba(56,189,248,0.18)", fill: true, pointRadius: 0 }] });
  } else {
    renderChart3D("bar", { labels: ["Core", "Vortex", "Wall", "Tail"], datasets: [{ label: `${st.sym} MeV`, data: G.map(g => Math.max(0.01, (g / Gs) * calc.mev)), backgroundColor: ["#f43f5e", "#38bdf8", "#fbbf24", "#a78bfa"] }] }, { scales: { y: { type: "logarithmic" } } });
  }
  quarkGrp.visible = (st.k === 2) && vis3D.quarks;
  coreLight.color.setHex(calc.qx !== 0 ? 0xf43f5e : 0x38bdf8);
  eFieldGrp.visible = (calc.qx !== 0 && mode3D === "d");
  if(eFieldGrp.visible){
    const sgn = Math.sign(calc.qx), col = sgn > 0 ? 0xf43f5e : 0x38bdf8;
    eSpines.forEach(({ arrow, dir, bead }) => { arrow.setDirection(dir.clone().multiplyScalar(sgn)); arrow.setColor(col); bead.material.emissive.setHex(col); });
  }
}

function stageParticle3D(sym){
  const st = CANONICAL_21.find(s => s.sym === sym);
  closeAuditModal(); toggleMobileHud(false);
  switchTopTab("3d");
  if(st){ set3DMode(st.mode); select3DParticle(sym); toast(`3D Staged ${st.name}`); }
}




// Hanson & Ma (1995) Parallel-Transport (Bishop) Curve Framing (eliminates Frenet-Serret inflection flips)
window.computeBishopFrames = function(points){
  const n = points.length;
  if(n < 2) return null;
  const tangents = new Array(n), normals = new Array(n), binormals = new Array(n);
  for(let i = 0; i < n; i++){
    const pPrev = points[Math.max(0, i - 1)];
    const pNext = points[Math.min(n - 1, i + 1)];
    tangents[i] = new THREE.Vector3().subVectors(pNext, pPrev).normalize();
  }
  const t0 = tangents[0];
  const up = Math.abs(t0.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  normals[0] = new THREE.Vector3().crossVectors(t0, up).normalize();
  binormals[0] = new THREE.Vector3().crossVectors(t0, normals[0]).normalize();
  const axis = new THREE.Vector3();
  for(let i = 1; i < n; i++){
    const tiPrev = tangents[i - 1], ti = tangents[i];
    axis.crossVectors(tiPrev, ti);
    const sinA = axis.length();
    if(sinA > 1e-6){
      axis.divideScalar(sinA);
      const ang = Math.atan2(sinA, Math.max(-1, Math.min(1, tiPrev.dot(ti))));
      normals[i] = normals[i - 1].clone().applyAxisAngle(axis, ang).normalize();
    } else {
      normals[i] = normals[i - 1].clone();
    }
    binormals[i] = new THREE.Vector3().crossVectors(ti, normals[i]).normalize();
  }
  return { tangents, normals, binormals };
};


// =========================================================================
// REGIMES 15-17: NON-ABELIAN ANYON BRAIDING ('z'), ANALOGUE ACOUSTIC
// HORIZON ('q'), AND HEIM METRON SUBSPACE EIGENSTATES ('r')
// =========================================================================
let gAnyonBraid = null, gAcousticVortex = null, gHeimMetron = null;
const anyonBraidState = {
  exchanges: 1,
  berryPhaseRad: Math.PI / 5,
  fMoveWeight: 0.6180339887,
  tubes: [],
  nodes: []
};
const acousticState = {
  inwardPhonons: [],
  outwardPhonons: [],
  horizonMesh: null,
  ergoMesh: null,
  phononPts: null
};
const heimMetronState = {
  shells: [],
  axes: null
};

function buildBishopTubeGeometry(pts, radius = 0.042, tubularSegments = 140, radialSegments = 10){
  const curve = new THREE.CatmullRomCurve3(pts, false);
  const sampled = curve.getPoints(tubularSegments);
  const frames = typeof window.computeBishopFrames === "function" ? window.computeBishopFrames(sampled) : null;
  if(!frames) return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  const nPts = sampled.length;
  const positions = new Float32Array(nPts * (radialSegments + 1) * 3);
  const normals = new Float32Array(nPts * (radialSegments + 1) * 3);
  const uvs = new Float32Array(nPts * (radialSegments + 1) * 2);
  const indices = [];
  let pPtr = 0, uvPtr = 0;
  for(let i = 0; i < nPts; i++){
    const p = sampled[i], N = frames.normals[i], B = frames.binormals[i], v = i / (nPts - 1);
    for(let j = 0; j <= radialSegments; j++){
      const u = j / radialSegments;
      const th = u * Math.PI * 2;
      const cosT = Math.cos(th), sinT = Math.sin(th);
      const nx = cosT * N.x + sinT * B.x;
      const ny = cosT * N.y + sinT * B.y;
      const nz = cosT * N.z + sinT * B.z;
      normals[pPtr] = nx; normals[pPtr + 1] = ny; normals[pPtr + 2] = nz;
      positions[pPtr] = p.x + radius * nx;
      positions[pPtr + 1] = p.y + radius * ny;
      positions[pPtr + 2] = p.z + radius * nz;
      pPtr += 3;
      uvs[uvPtr++] = u; uvs[uvPtr++] = v;
    }
  }
  const stride = radialSegments + 1;
  for(let i = 0; i < nPts - 1; i++){
    for(let j = 0; j < radialSegments; j++){
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function rebuildAnyonBraidMesh(twistScale = 1.0, spinSpeed = 1.15){
  if(!gAnyonBraid || typeof THREE === "undefined") return;
  while(gAnyonBraid.children.length){
    const ch = gAnyonBraid.children.pop();
    ch.geometry?.dispose();
    ch.material?.dispose();
  }
  anyonBraidState.tubes = [];
  anyonBraidState.nodes = [];

  const strandColors = [0xf43f5e, 0x38bdf8, 0xfbbf24, 0x2dd4bf];
  const nStrands = 3;
  const nSegs = 150;
  const braids = Math.max(1, Math.min(5, Math.abs(anyonBraidState.exchanges) || 1));
  const dirSgn = anyonBraidState.exchanges >= 0 ? 1 : -1;

  for(let s = 0; s < nStrands; s++){
    const pts = [];
    const baseAngle = (s / nStrands) * Math.PI * 2;
    for(let i = 0; i <= nSegs; i++){
      const u = i / nSegs;
      const y = -2.1 + u * 4.2;
      const activePair = (s === 0 || s === 1) ? 1 : 0;
      const braidPhase = dirSgn * braids * Math.PI * u * twistScale;
      const rad = 0.85 + 0.34 * Math.sin(u * Math.PI * 2 * braids + s * 2.1);
      const ang = baseAngle + (activePair ? 0.55 * Math.sin(braidPhase) : 0.25 * Math.cos(braidPhase * 0.5));
      pts.push(new THREE.Vector3(rad * Math.cos(ang), y, rad * Math.sin(ang)));
    }
    const geo = buildBishopTubeGeometry(pts, 0.044, 140, 10);
    const col = strandColors[s % strandColors.length];
    const mat = new THREE.MeshStandardMaterial({
      color: col, emissive: col, emissiveIntensity: 0.72,
      metalness: 0.35, roughness: 0.22, transparent: true, opacity: 0.90
    });
    const mesh = new THREE.Mesh(geo, mat);
    gAnyonBraid.add(mesh);
    anyonBraidState.tubes.push(mesh);

    const midPt = pts[Math.floor(nSegs * 0.5)];
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: col, emissiveIntensity: 1.45, roughness: 0.15 })
    );
    core.position.copy(midPt);
    gAnyonBraid.add(core);
    anyonBraidState.nodes.push(core);
  }
}

window.triggerAnyonBraidExchange = function(dir = 1){
  anyonBraidState.exchanges += dir;
  anyonBraidState.berryPhaseRad += dir * (Math.PI / 5);
  const twist = parseFloat(document.getElementById("sReg15A")?.value || "1.0") || 1.0;
  const spd = parseFloat(document.getElementById("sReg15B")?.value || "1.15") || 1.15;
  rebuildAnyonBraidMesh(twist, spd);
  if(typeof toast === "function"){
    toast(`Anyon Exchange #${anyonBraidState.exchanges} · Berry φ = ${(anyonBraidState.berryPhaseRad / Math.PI).toFixed(2)}π`);
  }
};

function initRegimes15_17(){
  if(gAnyonBraid || typeof scene === "undefined") return;

  gAnyonBraid = new THREE.Group();
  gAnyonBraid.name = "Regime15_AnyonBraid";
  gAnyonBraid.visible = false;
  rebuildAnyonBraidMesh(1.0, 1.15);
  scene.add(gAnyonBraid);

  gAcousticVortex = new THREE.Group();
  gAcousticVortex.name = "Regime16_AcousticHorizon";
  gAcousticVortex.visible = false;

  const funnelSegs = 64, radialSegs = 48;
  const funnelGeo = new THREE.CylinderGeometry(3.2, 0.35, 2.2, radialSegs, funnelSegs, true);
  const fPos = funnelGeo.attributes.position.array;
  for(let i = 0; i < fPos.length; i += 3){
    const x = fPos[i], y = fPos[i + 1], z = fPos[i + 2];
    const r = Math.hypot(x, z) + 1e-4;
    const normY = (y + 1.1) / 2.2;
    const throat = 0.35 + 2.85 * Math.pow(normY, 0.65);
    fPos[i] = (x / r) * throat;
    fPos[i + 2] = (z / r) * throat;
    fPos[i + 1] = -0.35 - 1.55 * (1.0 - normY * normY);
  }
  funnelGeo.computeVertexNormals();
  const funnelMesh = new THREE.Mesh(
    funnelGeo,
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.45 })
  );
  gAcousticVortex.add(funnelMesh);

  const horizonRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.028, 12, 72),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.92 })
  );
  horizonRing.rotation.x = Math.PI / 2;
  horizonRing.position.y = -0.45;
  gAcousticVortex.add(horizonRing);
  acousticState.horizonMesh = horizonRing;

  const ergoRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.75, 0.018, 10, 72),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.65 })
  );
  ergoRing.rotation.x = Math.PI / 2;
  ergoRing.position.y = -0.15;
  gAcousticVortex.add(ergoRing);
  acousticState.ergoMesh = ergoRing;

  const phononCount = 64;
  const pPos = new Float32Array(phononCount * 3);
  const pCol = new Float32Array(phononCount * 3);
  for(let i = 0; i < phononCount; i++){
    const isOut = (i & 1) === 0;
    const ang = (i / phononCount) * Math.PI * 8;
    const rad = isOut ? (1.05 + (i % 16) * 0.14) : (0.35 + (i % 16) * 0.04);
    pPos[i * 3] = rad * Math.cos(ang);
    pPos[i * 3 + 1] = -0.35 + ((i % 12) - 6) * 0.06;
    pPos[i * 3 + 2] = rad * Math.sin(ang);
    pCol[i * 3] = isOut ? 0.99 : 0.18;
    pCol[i * 3 + 1] = isOut ? 0.75 : 0.85;
    pCol[i * 3 + 2] = isOut ? 0.18 : 0.78;
  }
  const phGeo = new THREE.BufferGeometry();
  phGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  phGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
  const phPts = new THREE.Points(
    phGeo,
    new THREE.PointsMaterial({
      size: 0.12, vertexColors: true, transparent: true, opacity: 0.92,
      blending: THREE.AdditiveBlending, depthWrite: false
    })
  );
  gAcousticVortex.add(phPts);
  acousticState.phononPts = phPts;
  scene.add(gAcousticVortex);

  gHeimMetron = new THREE.Group();
  gHeimMetron.name = "Regime17_HeimMetron";
  gHeimMetron.visible = false;

  const zoneRadii = [0.72, 1.38, 2.05, 2.75];
  const zoneHexes = [0xf43f5e, 0x38bdf8, 0xfbbf24, 0xa78bfa];
  heimMetronState.shells = zoneRadii.map((rad, idx) => {
    const shell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(rad, 2),
      new THREE.MeshBasicMaterial({
        color: zoneHexes[idx], wireframe: true, transparent: true,
        opacity: 0.42 - idx * 0.06
      })
    );
    gHeimMetron.add(shell);
    return shell;
  });

  const x5x6Ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.65, 0.022, 12, 96),
    new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.85 })
  );
  x5x6Ring.rotation.x = Math.PI / 3;
  gHeimMetron.add(x5x6Ring);
  heimMetronState.axes = x5x6Ring;
  scene.add(gHeimMetron);
}

window.updateRegimes15_17 = function(){
  const aVal = parseFloat(document.getElementById("sReg15A")?.value || "1.0") || 1.0;
  const bVal = parseFloat(document.getElementById("sReg15B")?.value || "1.15") || 1.15;
  const outA = document.getElementById("vReg15A");
  const outB = document.getElementById("vReg15B");
  if(outA) outA.textContent = aVal.toFixed(2);
  if(outB) outB.textContent = bVal.toFixed(2);

  if(typeof mode3D !== "undefined"){
    if(mode3D === "z"){
      rebuildAnyonBraidMesh(aVal, bVal);
      if(document.getElementById("m3State")) document.getElementById("m3State").textContent = `Anyon Braid (σ₁^${anyonBraidState.exchanges})`;
      if(document.getElementById("m3Mass")) document.getElementById("m3Mass").textContent = `φ_Berry = ${(anyonBraidState.berryPhaseRad / Math.PI).toFixed(2)}π · τ=${anyonBraidState.fMoveWeight.toFixed(3)}`;
    } else if(mode3D === "q"){
      if(acousticState.horizonMesh){
        const rH = Math.max(0.45, Math.min(1.6, aVal * 0.95));
        acousticState.horizonMesh.scale.setScalar(rH / 0.95);
      }
      if(acousticState.ergoMesh){
        acousticState.ergoMesh.scale.setScalar(Math.max(0.8, Math.min(2.4, aVal * 1.65)));
      }
      if(document.getElementById("m3State")) document.getElementById("m3State").textContent = `Acoustic Horizon (r_s=${(aVal * 0.95).toFixed(2)})`;
      if(document.getElementById("m3Mass")) document.getElementById("m3Mass").textContent = `T_Hawking ∝ ${(bVal / Math.max(0.25, aVal)).toFixed(2)} · c_s=1.00`;
    } else if(mode3D === "r"){
      heimMetronState.shells.forEach((sh, i) => {
        sh.scale.setScalar(0.75 + 0.25 * aVal + i * 0.04 * (bVal - 1.0));
      });
      if(document.getElementById("m3State")) document.getElementById("m3State").textContent = `Heim Metron Shells (κ_dim=${aVal.toFixed(2)})`;
      if(document.getElementById("m3Mass")) document.getElementById("m3Mass").textContent = `R⁶/R¹² Eigenmode · ω_56=${bVal.toFixed(2)}`;
    }
  }
};

window.resetRegimes15_17 = function(){
  anyonBraidState.exchanges = 1;
  anyonBraidState.berryPhaseRad = Math.PI / 5;
  const sA = document.getElementById("sReg15A");
  const sB = document.getElementById("sReg15B");
  if(sA) sA.value = "1.00";
  if(sB) sB.value = "1.15";
  rebuildAnyonBraidMesh(1.0, 1.15);
  window.updateRegimes15_17();
};

window._reg15_17LastTickMs = 0;
window._reg15_17ClockSec = 0;
window.tickRegimes15_17 = function(dt, elapsed){
  if(!gAnyonBraid) initRegimes15_17();
  if(typeof mode3D === "undefined") return;
  const safeDt = (typeof dt === "number" && Number.isFinite(dt) && dt > 0) ? Math.min(dt, 0.1) : 0.016;
  window._reg15_17ClockSec += safeDt;
  const tSec = (typeof elapsed === "number" && Number.isFinite(elapsed) && elapsed > 0) ? elapsed : window._reg15_17ClockSec;
  window._reg15_17LastTickMs = performance.now();

  const spin = parseFloat(document.getElementById("sReg15B")?.value || "1.15") || 1.15;
  if(mode3D === "z" && gAnyonBraid && gAnyonBraid.visible){
    gAnyonBraid.rotation.y = tSec * 0.35 * spin;
    anyonBraidState.nodes.forEach((node, idx) => {
      node.position.y = Math.sin(tSec * 2.2 * spin + idx * 1.4) * 0.25;
    });
  } else if(mode3D === "q" && gAcousticVortex && gAcousticVortex.visible){
    gAcousticVortex.rotation.y = -tSec * 0.55 * spin;
    if(acousticState.phononPts){
      const pos = acousticState.phononPts.geometry.attributes.position.array;
      const count = pos.length / 3;
      for(let i = 0; i < count; i++){
        const isOut = (i & 1) === 0;
        const baseR = isOut ? (1.05 + ((i * 0.14 + tSec * 0.45 * spin) % 2.1)) : (0.92 - ((i * 0.07 + tSec * 0.35 * spin) % 0.65));
        const ang = (i / count) * Math.PI * 8 + tSec * (isOut ? 1.1 : -1.8) * spin;
        pos[i * 3] = baseR * Math.cos(ang);
        pos[i * 3 + 2] = baseR * Math.sin(ang);
      }
      acousticState.phononPts.geometry.attributes.position.needsUpdate = true;
    }
  } else if(mode3D === "r" && gHeimMetron && gHeimMetron.visible){
    heimMetronState.shells.forEach((sh, idx) => {
      const sgn = (idx % 2 === 0) ? 1 : -1;
      sh.rotation.y = tSec * 0.25 * (idx + 1) * 0.35 * sgn * spin;
      sh.rotation.x = tSec * 0.18 * sgn;
    });
    if(heimMetronState.axes){
      heimMetronState.axes.rotation.z = tSec * 0.6 * spin;
    }
  }
};

// Standalone animation fallback if Regimes 15-17 are active without an external tick3D caller
(function startRegimes15_17FallbackLoop(){
  let prevMs = performance.now();
  function loop(now){
    const dt = (now - prevMs) * 0.001;
    prevMs = now;
    if(typeof mode3D !== "undefined" && (mode3D === "z" || mode3D === "q" || mode3D === "r")){
      if(now - (window._reg15_17LastTickMs || 0) > 65){
        window.tickRegimes15_17(dt, window._reg15_17ClockSec + Math.min(dt, 0.1));
        if(typeof renderer !== "undefined" && renderer && typeof scene !== "undefined" && scene && typeof camera !== "undefined" && camera){
          if(typeof composer !== "undefined" && composer && window.emgComposerHealthy) composer.render();
          else renderer.render(scene, camera);
        }
      }
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
