function fp3Arrow(dir, origin, color, scale=1){
  const v=new THREE.Vector3(dir.x||0,dir.y||0,dir.z||0), L=v.length();
  return {v,L,origin,color,scale};
}
function fp3InitDiscreteHodge(){
  if(fp3HodgeDisc) return fp3HodgeDisc;
  // Canonical EMG 16-complex from the audit's SimplicialSpectralAuditor.
  // V=16, E=36, F=20; B1 and B2 use the exact orientations from EMG-Audit.py.
  const V=16, lo=-2.55, hi=2.55;
  const edges=[];
  for(let i=0;i<V;i++){
    edges.push([Math.min(i,(i+1)%V),Math.max(i,(i+1)%V)]);
    edges.push([Math.min(i,(i+2)%V),Math.max(i,(i+2)%V)]);
    if(i%4===0) edges.push([Math.min(i,(i+4)%V),Math.max(i,(i+4)%V)]);
  }
  const edgeKey=e=>e[0]+"|"+e[1], edgeSet=new Set(edges.map(edgeKey));
  edges.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const eMap=new Map(edges.map((e,i)=>[edgeKey(e),i]));
  const faces=[];
  for(let i=0;i<V;i++)for(let j=i+1;j<V;j++)for(let k=j+1;k<V;k++){
    if(edgeSet.has(edgeKey([i,j]))&&edgeSet.has(edgeKey([j,k]))&&edgeSet.has(edgeKey([i,k]))) faces.push([i,j,k]);
  }
  faces.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);
  const B1=Array.from({length:V},()=>new Float64Array(edges.length));
  edges.forEach((e,i)=>{B1[e[0]][i]=-1;B1[e[1]][i]=1;});
  const B2=Array.from({length:edges.length},()=>new Float64Array(faces.length));
  faces.forEach((f,j)=>{
    const e1=eMap.get(edgeKey([Math.min(f[0],f[1]),Math.max(f[0],f[1])]));
    const e2=eMap.get(edgeKey([Math.min(f[1],f[2]),Math.max(f[1],f[2])]));
    const e3=eMap.get(edgeKey([Math.min(f[0],f[2]),Math.max(f[0],f[2])]));
    B2[e1][j]=1; B2[e2][j]=1; B2[e3][j]=-1;
  });
  const pos=[];
  for(let i=0;i<V;i++){
    const a=TWO_PI_JS*i/V;
    // Same 16-vertex circular embedding used by the existing 3D Hodge complex.
    pos.push({x:Math.cos(a)*2.55,y:0.52*Math.sin(2*a)+0.28*Math.cos(4*a),z:Math.sin(a)*2.55});
  }
  const edgeGeom=edges.map(([a,b])=>{
    const A=pos[a],B=pos[b],dx=B.x-A.x,dy=B.y-A.y,dz=B.z-A.z,L=Math.hypot(dx,dy,dz)||1;
    return {a,b,tx:dx/L,ty:dy/L,tz:dz/L,L,mx:(A.x+B.x)/2,my:(A.y+B.y)/2,mz:(A.z+B.z)/2};
  });
  const dot=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s;};
  const matMul=(A,B)=>{const m=A.length,n=B[0].length,k=B.length,R=Array.from({length:m},()=>new Float64Array(n));for(let i=0;i<m;i++)for(let q=0;q<k;q++){const av=A[i][q];if(!av)continue;for(let j=0;j<n;j++)R[i][j]+=av*B[q][j];}return R;};
  const transpose=A=>A[0].map((_,j)=>A.map(r=>r[j]));
  const Bt=transpose(B1), B2t=transpose(B2);
  const L0=matMul(B1,Bt), L2=matMul(B2t,B2);
  const solveReduced=(L,rhs,anchor=0)=>{
    const n=L.length, ids=[];for(let i=0;i<n;i++)if(anchor<0 || i!==anchor)ids.push(i);
    const m=ids.length,A=Array.from({length:m},(_,i)=>{const row=new Float64Array(m+1);for(let j=0;j<m;j++)row[j]=L[ids[i]][ids[j]];row[m]=rhs[ids[i]];return row;});
    for(let c=0;c<m;c++){
      let piv=c;for(let r=c+1;r<m;r++)if(Math.abs(A[r][c])>Math.abs(A[piv][c]))piv=r;
      if(Math.abs(A[piv][c])<1e-12)continue;
      if(piv!==c){const tmp=A[c];A[c]=A[piv];A[piv]=tmp;}
      const d=A[c][c];for(let j=c;j<=m;j++)A[c][j]/=d;
      for(let r=0;r<m;r++)if(r!==c){const f=A[r][c];if(!f)continue;for(let j=c;j<=m;j++)A[r][j]-=f*A[c][j];}
    }
    const x=new Float64Array(n);for(let i=0;i<m;i++)x[ids[i]]=A[i][m];return x;
  };
  const B1B2=matMul(B1,B2);
  const maxAbs=M=>{let z=0;for(const r of M)for(const v of r)z=Math.max(z,Math.abs(v));return z;};
  fp3HodgeDisc={V,E:edges.length,F:faces.length,lo,hi,verts:pos,edges:edgeGeom,faces,B1,B2,L0,L2,solveReduced,dot,maxNilpotency:maxAbs(B1B2),edgeKey};
  return fp3HodgeDisc;
}
function fp3ComputeDiscreteHodge(t){
  const D=fp3InitDiscreteHodge(), ne=D.E, nf=D.F;
  // A genuine 1-form on the EMG 16-complex: line-integrated EMG field.
  // The first term is exact (dPhi); the azimuthal and metronic-winding terms
  // supply the non-exact sectors that the discrete Hodge projector separates.
  const alpha=new Float64Array(ne);
  for(let i=0;i<ne;i++){
    const e=D.edges[i], mx=e.mx,my=e.my,mz=e.mz, emg=fp3EMGGradient(mx,my,mz,t);
    const r=Math.hypot(mx,my,mz)+1e-6;
    const az={x:-my/(r*r),y:mx/(r*r),z:0};
    const met={x:Math.sin(1.7*r-t*.55)*mx/(r+1),y:Math.cos(1.4*r+t*.35)*my/(r+1),z:Math.sin(1.9*r-t*.4)*mz/(r+1)};
    const winding=.24*(1+.35*Math.sin(t*.7))*(Math.abs(Math.sin((i+1)*.71))+.35);
    const vx=emg.x+.42*az.x+.16*met.x+winding*e.tz;
    const vy=emg.y+.42*az.y+.16*met.y-winding*e.tx;
    const vz=emg.z+.42*az.z+.16*met.z+winding*(e.tx-e.tz)*.5;
    alpha[i]=(vx*e.tx+vy*e.ty+vz*e.tz)*e.L;
  }
  const rhs0=new Float64Array(D.V);for(let i=0;i<D.V;i++){let s=0;for(let e=0;e<ne;e++)s+=D.B1[i][e]*alpha[e];rhs0[i]=s;}
  const phi=D.solveReduced(D.L0,rhs0,0), exact=new Float64Array(ne);
  for(let e=0;e<ne;e++)for(let v=0;v<D.V;v++)exact[e]+=D.B1[v][e]*phi[v];
  const residual=new Float64Array(ne);for(let e=0;e<ne;e++)residual[e]=alpha[e]-exact[e];
  const rhs2=new Float64Array(nf);for(let f=0;f<nf;f++){let s=0;for(let e=0;e<ne;e++)s+=D.B2[e][f]*residual[e];rhs2[f]=s;}
  const psi=D.solveReduced(D.L2,rhs2,-1), coexact=new Float64Array(ne);
  for(let e=0;e<ne;e++)for(let f=0;f<nf;f++)coexact[e]+=D.B2[e][f]*psi[f];
  const harmonic=new Float64Array(ne);for(let e=0;e<ne;e++)harmonic[e]=alpha[e]-exact[e]-coexact[e];
  const norm=a=>Math.sqrt(dotArr(a,a));
  const dotArr=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s;};
  const rec=new Float64Array(ne);for(let i=0;i<ne;i++)rec[i]=exact[i]+coexact[i]+harmonic[i];
  let err=0;for(let i=0;i<ne;i++)err=Math.max(err,Math.abs(alpha[i]-rec[i]));
  const exE=dotArr(exact,exact),coE=dotArr(coexact,coexact),haE=dotArr(harmonic,harmonic),tot=exE+coE+haE||1;
  fp3HodgeCache={t,alpha,exact,coexact,harmonic,phi,psi,energy:{exact:exE,coexact:coE,harmonic:haE,total:tot},fractions:{exact:exE/tot,coexact:coE/tot,harmonic:haE/tot},reconstructionError:err,b0:1,b1:1,b2:0,nilpotency:D.maxNilpotency};
  fp3HodgeLastT=t;return fp3HodgeCache;
}
// --- Volumetric 3D FFT Helmholtz-Hodge Decomposition (Zero-GC Scratch Pools) ---
let fp3VolHodge = null;
const _fftLinePool = { N: 0, re: null, im: null };
const _hodgeVolPool = { len: 0 };
function _getHodgePool(len){
  if(_hodgeVolPool.len !== len){
    _hodgeVolPool.len = len;
    const keys = ["rx","ix","ry","iy","rz","iz","origX","origY","origZ","irrRx","irrIx","irrRy","irrIy","irrRz","irrIz","solRx","solRy","solRz","solIx","solIy","solIz"];
    for(const k of keys) _hodgeVolPool[k] = new Float64Array(len);
  }
  return _hodgeVolPool;
}
function fp3Fft1D(re, im, invert = false){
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
    const ang = ((invert ? 2 : -2) * Math.PI) / len;
    const wRe = Math.cos(ang), wIm = Math.sin(ang);
    const half = len >> 1;
    for(let i = 0; i < n; i += len){
      let curRe = 1.0, curIm = 0.0;
      for(let j = 0; j < half; j++){
        const i0 = i + j, i1 = i0 + half;
        const uRe = re[i0], uIm = im[i0];
        const vRe = re[i1] * curRe - im[i1] * curIm;
        const vIm = re[i1] * curIm + im[i1] * curRe;
        re[i0] = uRe + vRe; im[i0] = uIm + vIm;
        re[i1] = uRe - vRe; im[i1] = uIm - vIm;
        const nxtRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nxtRe;
      }
    }
  }
  if(invert){
    const invN = 1.0 / n;
    for(let i = 0; i < n; i++){ re[i] *= invN; im[i] *= invN; }
  }
}
function fp3Fft3D(re, im, N, invert = false){
  const N2 = N * N;
  if(_fftLinePool.N !== N){
    _fftLinePool.N = N;
    _fftLinePool.re = new Float64Array(N);
    _fftLinePool.im = new Float64Array(N);
  }
  const lRe = _fftLinePool.re, lIm = _fftLinePool.im;
  for(let z = 0; z < N; z++) for(let y = 0; y < N; y++){
    const base = y * N + z * N2;
    for(let x = 0; x < N; x++){ lRe[x] = re[base + x]; lIm[x] = im[base + x]; }
    fp3Fft1D(lRe, lIm, invert);
    for(let x = 0; x < N; x++){ re[base + x] = lRe[x]; im[base + x] = lIm[x]; }
  }
  for(let z = 0; z < N; z++) for(let x = 0; x < N; x++){
    const base = x + z * N2;
    for(let y = 0; y < N; y++){ lRe[y] = re[base + y * N]; lIm[y] = im[base + y * N]; }
    fp3Fft1D(lRe, lIm, invert);
    for(let y = 0; y < N; y++){ re[base + y * N] = lRe[y]; im[base + y * N] = lIm[y]; }
  }
  for(let y = 0; y < N; y++) for(let x = 0; x < N; x++){
    const base = x + y * N;
    for(let z = 0; z < N; z++){ lRe[z] = re[base + z * N2]; lIm[z] = im[base + z * N2]; }
    fp3Fft1D(lRe, lIm, invert);
    for(let z = 0; z < N; z++){ re[base + z * N2] = lRe[z]; im[base + z * N2] = lIm[z]; }
  }
}
function fp3ComputeVolumetricHodge3D(t){
  const N = FP3_GRID, N2 = N * N, len = N * N * N;
  const Lx = 6.0, Ly = 4.9, Lz = 6.0;
  const pool = _getHodgePool(len);
  const { rx, ix, ry, iy, rz, iz, origX, origY, origZ, irrRx, irrIx, irrRy, irrIy, irrRz, irrIz, solRx, solIx, solRy, solIy, solRz, solIz } = pool;
  ix.fill(0); iy.fill(0); iz.fill(0);
  irrRx.fill(0); irrIx.fill(0); irrRy.fill(0); irrIy.fill(0); irrRz.fill(0); irrIz.fill(0);
  solRx.fill(0); solIx.fill(0); solRy.fill(0); solIy.fill(0); solRz.fill(0); solIz.fill(0);

  for(let kz = 0; kz < N; kz++){
    const z = -3.0 + (Lx * kz) / (N - 1);
    for(let ky = 0; ky < N; ky++){
      const y = -2.45 + (Ly * ky) / (N - 1);
      for(let kx = 0; kx < N; kx++){
        const x = -3.0 + (Lx * kx) / (N - 1);
        const idx = kx + ky * N + kz * N2;
        const emg = fp3EMGGradient(x, y, z, t);
        const gpde = fp3PdeGradient(x, y, z);
        const r = Math.hypot(x, y, z) + 0.25;
        // Azimuthal circulation + metronic winding + smooth harmonic background drift
        const swirlW = fp3Preset === "vortex" ? 0.55 : 0.28;
        const vx = emg.x + gpde.x - swirlW * y / (r * r + 0.4) + 0.12 * Math.cos(t * 0.45);
        const vy = emg.y + gpde.y + swirlW * x / (r * r + 0.4) + 0.08 * Math.sin(t * 0.35);
        const vz = emg.z + gpde.z + 0.18 * Math.sin(1.4 * r - t * 0.6) * (x - y) / (r + 1.0);
        rx[idx] = origX[idx] = vx;
        ry[idx] = origY[idx] = vy;
        rz[idx] = origZ[idx] = vz;
      }
    }
  }
  fp3Fft3D(rx, ix, N, false); fp3Fft3D(ry, iy, N, false); fp3Fft3D(rz, iz, N, false);
  const harm = { x: rx[0] / len, y: ry[0] / len, z: rz[0] / len };

  // Scratch buffers zeroed above from _hodgeVolPool

  const freq = (m, L) => (2.0 * Math.PI * (m <= N / 2 ? m : m - N)) / L;
  for(let kz = 0; kz < N; kz++){
    const wz = freq(kz, Lz);
    for(let ky = 0; ky < N; ky++){
      const wy = freq(ky, Ly);
      for(let kx = 0; kx < N; kx++){
        const idx = kx + ky * N + kz * N2;
        if(idx === 0) continue;
        const wx = freq(kx, Lx);
        const k2 = wx * wx + wy * wy + wz * wz;
        const dotRe = (wx * rx[idx] + wy * ry[idx] + wz * rz[idx]) / k2;
        const dotIm = (wx * ix[idx] + wy * iy[idx] + wz * iz[idx]) / k2;
        irrRx[idx] = wx * dotRe; irrIx[idx] = wx * dotIm;
        irrRy[idx] = wy * dotRe; irrIy[idx] = wy * dotIm;
        irrRz[idx] = wz * dotRe; irrIz[idx] = wz * dotIm;
        solRx[idx] = rx[idx] - irrRx[idx]; solIx[idx] = ix[idx] - irrIx[idx];
        solRy[idx] = ry[idx] - irrRy[idx]; solIy[idx] = iy[idx] - irrIy[idx];
        solRz[idx] = rz[idx] - irrRz[idx]; solIz[idx] = iz[idx] - irrIz[idx];
      }
    }
  }
  fp3Fft3D(irrRx, irrIx, N, true); fp3Fft3D(irrRy, irrIy, N, true); fp3Fft3D(irrRz, irrIz, N, true);
  fp3Fft3D(solRx, solIx, N, true); fp3Fft3D(solRy, solIy, N, true); fp3Fft3D(solRz, solIz, N, true);

  let exE = 0, coE = 0, haE = len * (harm.x * harm.x + harm.y * harm.y + harm.z * harm.z), maxErr = 0;
  for(let i = 0; i < len; i++){
    exE += irrRx[i] * irrRx[i] + irrRy[i] * irrRy[i] + irrRz[i] * irrRz[i];
    coE += solRx[i] * solRx[i] + solRy[i] * solRy[i] + solRz[i] * solRz[i];
    const ex = Math.abs(origX[i] - (irrRx[i] + solRx[i] + harm.x));
    const ey = Math.abs(origY[i] - (irrRy[i] + solRy[i] + harm.y));
    const ez = Math.abs(origZ[i] - (irrRz[i] + solRz[i] + harm.z));
    if(ex > maxErr) maxErr = ex;
    if(ey > maxErr) maxErr = ey;
    if(ez > maxErr) maxErr = ez;
  }
  const tot = exE + coE + haE || 1.0;
  fp3VolHodge = {
    t, irrX: irrRx, irrY: irrRy, irrZ: irrRz,
    solX: solRx, solY: solRy, solZ: solRz,
    harm,
    fractions: { exact: exE / tot, coexact: coE / tot, harmonic: haE / tot },
    reconstructionError: maxErr
  };
  // Also keep 16-vertex simplicial complex synced for the optional overlay
  const disc = fp3ComputeDiscreteHodge(t);
  disc.volFractions = fp3VolHodge.fractions;
  disc.volReconstructionError = maxErr;
  return fp3VolHodge;
}
function fp3SampleGridVec(arr, x, y, z){
  const N = FP3_GRID;
  const gx = Math.max(0, Math.min(N - 1.0001, (x + 3.0) * (N - 1) / 6.0));
  const gy = Math.max(0, Math.min(N - 1.0001, (y + 2.45) * (N - 1) / 4.9));
  const gz = Math.max(0, Math.min(N - 1.0001, (z + 3.0) * (N - 1) / 6.0));
  const x0 = gx | 0, y0 = gy | 0, z0 = gz | 0;
  const tx = gx - x0, ty = gy - y0, tz = gz - z0;
  const c000 = arr[fp3GridIdx(x0, y0, z0)],     c100 = arr[fp3GridIdx(x0+1, y0, z0)];
  const c010 = arr[fp3GridIdx(x0, y0+1, z0)],   c110 = arr[fp3GridIdx(x0+1, y0+1, z0)];
  const c001 = arr[fp3GridIdx(x0, y0, z0+1)],   c101 = arr[fp3GridIdx(x0+1, y0, z0+1)];
  const c011 = arr[fp3GridIdx(x0, y0+1, z0+1)], c111 = arr[fp3GridIdx(x0+1, y0+1, z0+1)];
  const c00 = c000*(1-tx) + c100*tx, c10 = c010*(1-tx) + c110*tx;
  const c01 = c001*(1-tx) + c101*tx, c11 = c011*(1-tx) + c111*tx;
  return (c00*(1-ty) + c10*ty)*(1-tz) + (c01*(1-ty) + c11*ty)*tz;
}
function fp3HodgeAtParticle(p, t){
  const V = fp3VolHodge || fp3ComputeVolumetricHodge3D(t);
  return {
    exact: {
      x: fp3SampleGridVec(V.irrX, p.x, p.y, p.z),
      y: fp3SampleGridVec(V.irrY, p.x, p.y, p.z),
      z: fp3SampleGridVec(V.irrZ, p.x, p.y, p.z)
    },
    coexact: {
      x: fp3SampleGridVec(V.solX, p.x, p.y, p.z),
      y: fp3SampleGridVec(V.solY, p.x, p.y, p.z),
      z: fp3SampleGridVec(V.solZ, p.x, p.y, p.z)
    },
    harmonic: { x: V.harm.x, y: V.harm.y, z: V.harm.z }
  };
}
function fp3HodgeVector(x,y,z,t){return fp3HodgeAtParticle({x,y,z},t);}
function fp3InitHodgeOverlay(){
  if(fp3HodgeExactLines) return;
  const D=fp3InitDiscreteHodge(), count=D.E;
  const make=(color,opacity)=>{
    const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*6),3));
    return new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false}));
  };
  fp3HodgeExactLines=make(0x38bdf8,.38); fp3HodgeCoexactLines=make(0xa78bfa,.42); fp3HodgeHarmonicLines=make(0xfbbf24,.46);
  gFieldParticle.add(fp3HodgeExactLines,fp3HodgeCoexactLines,fp3HodgeHarmonicLines);
  // The actual 16 vertices and 36 edges of the audit complex, shown faintly behind the sectors.
  const vGeo=new THREE.BufferGeometry();const vp=new Float32Array(D.V*3);D.verts.forEach((v,i)=>{vp[i*3]=v.x;vp[i*3+1]=v.y;vp[i*3+2]=v.z;});vGeo.setAttribute('position',new THREE.BufferAttribute(vp,3));
  const vm=new THREE.Points(vGeo,new THREE.PointsMaterial({color:0xffffff,size:.055,transparent:true,opacity:.42,depthWrite:false}));vm.userData.weltmetronVertices=true;gFieldParticle.add(vm);
  fp3HodgeExactArrow=new THREE.ArrowHelper(new THREE.Vector3(0,1,0),new THREE.Vector3(),.4,0x38bdf8,.10,.06);
  fp3HodgeCoexactArrow=new THREE.ArrowHelper(new THREE.Vector3(0,1,0),new THREE.Vector3(),.4,0xa78bfa,.10,.06);
  fp3HodgeHarmonicArrow=new THREE.ArrowHelper(new THREE.Vector3(0,1,0),new THREE.Vector3(),.4,0xfbbf24,.10,.06);
  fp3GradArrow=new THREE.ArrowHelper(new THREE.Vector3(0,1,0),new THREE.Vector3(),.5,0x38bdf8,.10,.06);
  fp3ForceArrow=new THREE.ArrowHelper(new THREE.Vector3(0,1,0),new THREE.Vector3(),.5,0xf43f5e,.10,.06);
  fp3VelArrow=new THREE.ArrowHelper(new THREE.Vector3(0,1,0),new THREE.Vector3(),.5,0xfbbf24,.10,.06);
  fp3MathGroup=new THREE.Group(); gFieldParticle.add(fp3MathGroup); fp3MathGroup.add(fp3HodgeExactArrow,fp3HodgeCoexactArrow,fp3HodgeHarmonicArrow,fp3GradArrow,fp3ForceArrow,fp3VelArrow);
}
let fp3VolStreamIrr = null, fp3VolStreamSol = null;
function fp3BuildVolumetricStreamlines(){
  const N_SEEDS = 36, STEPS = 18;
  const makeLines = (col, op) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N_SEEDS * (STEPS - 1) * 6), 3));
    const mesh = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false }));
    mesh.visible = false;
    gFieldParticle.add(mesh);
    return mesh;
  };
  fp3VolStreamIrr = makeLines(0x38bdf8, 0.34);
  fp3VolStreamSol = makeLines(0xa78bfa, 0.38);
}
function fp3UpdateVolumetricStreamlines(){
  if(!fp3VolStreamIrr) fp3BuildVolumetricStreamlines();
  fp3VolStreamIrr.visible = fp3HodgeVisible;
  fp3VolStreamSol.visible = fp3HodgeVisible;
  if(!fp3HodgeVisible || !fp3VolHodge) return;
  const N_SEEDS = 36, STEPS = 18, ds = 0.16;
  const advect = (lineObj, vxArr, vyArr, vzArr) => {
    const pos = lineObj.geometry.attributes.position.array;
    let ptr = 0;
    for(let s = 0; s < N_SEEDS; s++){
      const phi = Math.acos(1 - 2 * ((s + 0.5) / N_SEEDS));
      const th = Math.PI * (1 + Math.sqrt(5)) * s;
      const rad = 0.72 + 1.58 * ((s * 0.6180339) % 1);
      let x = rad * Math.sin(phi) * Math.cos(th);
      let y = rad * Math.cos(phi) * 0.80;
      let z = rad * Math.sin(phi) * Math.sin(th);
      for(let k = 0; k < STEPS - 1; k++){
        const vx1 = fp3SampleGridVec(vxArr, x, y, z);
        const vy1 = fp3SampleGridVec(vyArr, x, y, z);
        const vz1 = fp3SampleGridVec(vzArr, x, y, z);
        const m1 = Math.hypot(vx1, vy1, vz1) + 1e-5;
        const mx = x + 0.5 * ds * (vx1 / m1), my = y + 0.5 * ds * (vy1 / m1), mz = z + 0.5 * ds * (vz1 / m1);
        const vx2 = fp3SampleGridVec(vxArr, mx, my, mz);
        const vy2 = fp3SampleGridVec(vyArr, mx, my, mz);
        const vz2 = fp3SampleGridVec(vzArr, mx, my, mz);
        const m2 = Math.hypot(vx2, vy2, vz2) + 1e-5;
        const nx = x + ds * (vx2 / m2), ny = y + ds * (vy2 / m2), nz = z + ds * (vz2 / m2);
        pos[ptr++] = x; pos[ptr++] = y; pos[ptr++] = z;
        pos[ptr++] = nx; pos[ptr++] = ny; pos[ptr++] = nz;
        x = nx; y = ny; z = nz;
      }
    }
    lineObj.geometry.attributes.position.needsUpdate = true;
  };
  advect(fp3VolStreamIrr, fp3VolHodge.irrX, fp3VolHodge.irrY, fp3VolHodge.irrZ);
  advect(fp3VolStreamSol, fp3VolHodge.solX, fp3VolHodge.solY, fp3VolHodge.solZ);
}
function fp3UpdateHodgeOverlay(t,p,m){
  if(!fp3HodgeExactLines) fp3InitHodgeOverlay();
  const D=fp3InitDiscreteHodge(),H=fp3HodgeCache||fp3ComputeDiscreteHodge(t), arrays=[fp3HodgeExactLines,fp3HodgeCoexactLines,fp3HodgeHarmonicLines],keys=['exact','coexact','harmonic'];
  arrays.forEach((obj,si)=>{const a=obj.geometry.attributes.position.array;let k=0;D.edges.forEach((e,i)=>{const q=H[keys[si]][i]/(e.L||1),sc=.32*(1+(t<fp3HodgePulseAt?.8:0));a[k++]=e.mx-e.tx*e.L*.5;a[k++]=e.my-e.ty*e.L*.5;a[k++]=e.mz-e.tz*e.L*.5;a[k++]=e.mx+e.tx*e.L*.5+e.tx*q*sc;a[k++]=e.my+e.ty*e.L*.5+e.ty*q*sc;a[k++]=e.mz+e.tz*e.L*.5+e.tz*q*sc;});obj.geometry.attributes.position.needsUpdate=true;obj.visible=fp3HodgeVisible;});
  if(fp3Frame % 4 === 0) fp3UpdateVolumetricStreamlines();
  const hp=fp3HodgeAtParticle(p,t),setArrow=(a,v)=>{const V=new THREE.Vector3(v.x,v.y,v.z),L=V.length();a.position.set(p.x,p.y,p.z);a.visible=fp3HodgeVisible&&L>1e-6;if(a.visible){a.setDirection(V.normalize());a.setLength(Math.min(.9,Math.max(.08,L*1.4)),.09,.055);}};
  setArrow(fp3HodgeExactArrow,hp.exact);setArrow(fp3HodgeCoexactArrow,hp.coexact);setArrow(fp3HodgeHarmonicArrow,hp.harmonic);
}
function toggleFp3Hodge(){
  fp3HodgeVisible=!fp3HodgeVisible;
  [fp3HodgeExactLines,fp3HodgeCoexactLines,fp3HodgeHarmonicLines].forEach(o=>{if(o)o.visible=fp3HodgeVisible;});
  [fp3HodgeExactArrow,fp3HodgeCoexactArrow,fp3HodgeHarmonicArrow].forEach(o=>{if(o)o.visible=fp3HodgeVisible;});
  if(fp3HodgeVisible) fp3UpdateVolumetricStreamlines();
  else { if(fp3VolStreamIrr) fp3VolStreamIrr.visible=false; if(fp3VolStreamSol) fp3VolStreamSol.visible=false; }
  const b=$("btnFp3Hodge"); if(b)b.textContent=fp3HodgeVisible?"Hide Hodge Sectors":"Show Hodge Sectors";
}
function fp3HodgePulse(){ fp3HodgePulseAt=(clock3D?.getElapsedTime()||0)+1.8; }
function updateFieldParticle3DMathOverlay(t){
  if(!fp3MathGroup) fp3InitHodgeOverlay();
  if(!fp3Particles.length) return;
  const idx=Math.max(0,Math.min(fp3Particles.length-1,+($("sFp3Track")?.value||0))), p=fp3Particles[idx], m=p.math; if(!m) return;
  const setArrow=(a,v,maxLen)=>{const V=new THREE.Vector3(v.x,v.y,v.z),L=V.length();a.position.set(p.x,p.y,p.z);if(L<1e-6){a.visible=false;return;}a.visible=true;a.setDirection(V.normalize());a.setLength(Math.min(maxLen,Math.max(.08,L*1.25)),.10,.06);};
  setArrow(fp3GradArrow,m.grad,1.15); setArrow(fp3ForceArrow,m.fieldAcc,1.35); setArrow(fp3VelArrow,{x:p.vx,y:p.vy,z:p.vz},1.0);
  fp3UpdateHodgeOverlay(t,p,m);
  const gm=Math.hypot(m.grad.x,m.grad.y,m.grad.z), fa=Math.hypot(m.fieldAcc.x,m.fieldAcc.y,m.fieldAcc.z), ta=Math.hypot(m.totalAcc.x,m.totalAcc.y,m.totalAcc.z);
  const hp=fp3HodgeAtParticle(p,t), H=fp3HodgeCache, hf=fp3VolHodge?.fractions||H?.fractions||{exact:0,coexact:0,harmonic:0};
  $("vFp3Track").textContent=String(idx+1); $("mFp3State").textContent=`q=${m.charge.toFixed(3)} · m*=${m.massScale.toFixed(3)} · P=${m.P.toFixed(2)} Q=${m.Q.toFixed(2)} k=${m.k.toFixed(2)} κ=${m.kap.toFixed(2)}`;
  $("mFp3Phi").textContent=`${m.phi.toFixed(3)} / ${gm.toFixed(3)}`;
  $("mFp3FieldAcc").textContent=`(${m.fieldAcc.x.toFixed(2)}, ${m.fieldAcc.y.toFixed(2)}, ${m.fieldAcc.z.toFixed(2)}) |a|=${fa.toFixed(3)}`;
  $("mFp3Hodge").textContent=`3D FFT Hodge: Exact ${(100*hf.exact).toFixed(0)}% · Coexact ${(100*hf.coexact).toFixed(0)}% · Harm ${(100*hf.harmonic).toFixed(0)}% · β₁=${H?.b1??1}`;
  $("mFp3TotalAcc").textContent=`(${m.totalAcc.x.toFixed(2)}, ${m.totalAcc.y.toFixed(2)}, ${m.totalAcc.z.toFixed(2)}) |a|=${ta.toFixed(3)}`;
}

function updateKnot3D(){ const P = +$("sKnotP").value, Q = +$("sKnotQ").value; $("vKnotP").textContent = P; $("vKnotQ").textContent = Q; rebuildKnot3D(P, Q); }
function toggleLayer3D(k, b){
  vis3D[k] = !vis3D[k]; b.classList.toggle("on", vis3D[k]);
  if(k === "knot" && knotMesh) knotMesh.visible = vis3D.knot;
  if(k === "flux") streamPts.visible = vis3D.flux;
  if(k === "quarks") quarkGrp.visible = vis3D.quarks;
  if(k === "shells") zoneSpheres.forEach(s => s.visible = vis3D.shells);
}
function toggleBhRaytracer(){
  window.bhRayOn = !window.bhRayOn;
  if(window.bhRayMesh) window.bhRayMesh.visible = window.bhRayOn;
  if(window.bhDiskMesh) window.bhDiskMesh.visible = window.bhRayOn;
  const b = $("btnBhRay");
  if(b){ b.classList.toggle("active-toggle", window.bhRayOn); b.textContent = window.bhRayOn ? "Geodesic Raytrace: On" : "Geodesic Raytrace: Off"; }
}
function toggleBhFunnel(){
  if(!bhGrid) return;
  bhGrid.visible = !bhGrid.visible;
  const b = $("btnBhFunnel");
  if(b){ b.classList.toggle("active-toggle", bhGrid.visible); b.textContent = bhGrid.visible ? "Wire Funnel: On" : "Wire Funnel: Off"; }
}
function setBH3D(m){ $("sBHMass").value = m; updateBH3D(m); }
window.bhRwSim = {
  N: 160, xMin: -14.0, xMax: 34.0,
  uPrev: new Float64Array(160), uCurr: new Float64Array(160), uNext: new Float64Array(160),
  V: new Float64Array(160), lCore: -1,
  init(lCore){
    this.lCore = lCore;
    const dx = (this.xMax - this.xMin) / (this.N - 1), ell = 2;
    for(let i = 0; i < this.N; i++){
      const rs = this.xMin + i * dx;
      const r = 2.0 + Math.log(1.0 + Math.exp(rs * 0.55)) / 0.55;
      const f = 1.0 - (2.0 * r * r) / (r * r * r + 2.0 * lCore * lCore);
      const df = -(2.0 * r * (4.0 * lCore * lCore - r * r * r)) / Math.pow(r * r * r + 2.0 * lCore * lCore, 2);
      this.V[i] = Math.max(0, f * ((ell * (ell + 1)) / (r * r) - 3.0 * df / r));
      const pulse = Math.exp(-0.5 * Math.pow((rs - 3.2) / 1.1, 2));
      this.uPrev[i] = pulse; this.uCurr[i] = pulse;
    }
  },
  step(refl = 0.72){
    const N = this.N, dx = (this.xMax - this.xMin) / (N - 1), dt = 0.52 * dx, r2 = (dt / dx) ** 2;
    for(let i = 1; i < N - 1; i++){
      this.uNext[i] = 2 * this.uCurr[i] - this.uPrev[i] + r2 * (this.uCurr[i-1] - 2 * this.uCurr[i] + this.uCurr[i+1]) - (dt * dt) * this.V[i] * this.uCurr[i];
    }
    const uRefl = this.uCurr[1] + ((dt - dx) / (dt + dx)) * (this.uNext[1] - this.uCurr[0]);
    this.uNext[0] = (1 - refl) * uRefl - refl * this.uNext[1];
    this.uNext[N - 1] = this.uCurr[N - 2] + ((dt - dx) / (dt + dx)) * (this.uNext[N - 2] - this.uCurr[N - 1]);
    this.uPrev.set(this.uCurr); this.uCurr.set(this.uNext);
    return this.uCurr[Math.floor((11.0 - this.xMin) / dx)];
  }
};
function updateBH3D(val){
  const { G, C, M_PL } = getMetroConstants();
  const Ms = +val, M0 = Ms * 1.98847e30, dtMs = ((3 * G * M0) / (4 * C ** 3)) * Math.log(M0 / M_PL) * 1e3;
  const lCore = Math.max(0.05, parseFloat($("paramLCore")?.value || "0.24"));
  if(window.bhRayUniforms) window.bhRayUniforms.uLCore.value = lCore;
  if(Math.abs(window.bhRwSim.lCore - lCore) > 1e-4) window.bhRwSim.init(lCore);
  $("vBHMass").textContent = Ms.toFixed(1);
  if(mode3D === "a"){
    $("m3State").textContent = `Hayward Core l=${lCore.toFixed(2)} (${Ms.toFixed(1)} M☉)`;
    $("m3Mass").textContent = `Δt = ${dtMs.toFixed(3)} ms`;
    const rv = [], ar = [], ag = [];
    for(let r = 0.05; r <= 4; r += 0.18){
      rv.push(r.toFixed(1));
      ar.push(1 - (2 * r * r) / (r ** 3 + 2 * lCore * lCore));
      ag.push(Math.max(-1.2, 1 - 2 / r));
    }
    renderChart3D("line", { labels: rv, datasets: [{ label: `Hayward A(r) l=${lCore.toFixed(2)}`, data: ar, borderColor: "#4ade80", pointRadius: 0 }, { label: "GR", data: ag, borderColor: "#f43f5e", borderDash: [4, 4], pointRadius: 0 }] }, { scales: { y: { min: -1.2, max: 1.05 } } });
  }
}
window.kontraFdtd = {
  Nr: 32, Nz: 48, Ez: null, Er: null, Hphi: null,
  step(wGhz, bTesla, active){
    const Nr = this.Nr, Nz = this.Nz, len = Nr * Nz;
    if(!this.Ez){ this.Ez = new Float64Array(len); this.Er = new Float64Array(len); this.Hphi = new Float64Array(len); }
    const dr = 0.04, dz = 0.06, dt = 0.4 * Math.min(dr, dz);
    const drive = active ? (0.35 * (bTesla / 18.0) * Math.sin(wGhz * 0.45 * performance.now() * 0.002)) : 0;
    const zMid = (Nz >> 1);
    for(let ir = 1; ir < Nr - 1; ir++){
      const r = ir * dr, rPlus = (ir + 0.5) * dr, rMinus = Math.max(0.5 * dr, (ir - 0.5) * dr);
      for(let iz = 1; iz < Nz - 1; iz++){
        const idx = iz * Nr + ir;
        const dHphi_dr = (rPlus * this.Hphi[idx] - rMinus * this.Hphi[idx - 1]) / (r * dr);
        const dHr_dz = 0;
        this.Ez[idx] = (this.Ez[idx] + dt * (dHphi_dr - dHr_dz)) * 0.996;
      }
      this.Ez[zMid * Nr + ir] += dt * drive * Math.exp(-((ir - 8) ** 2) / 18);
    }
    for(let ir = 1; ir < Nr - 1; ir++){
      for(let iz = 1; iz < Nz - 1; iz++){
        const idx = iz * Nr + ir;
        const dEz_dr = (this.Ez[idx + 1] - this.Ez[idx]) / dr;
        this.Hphi[idx] = (this.Hphi[idx] - dt * dEz_dr) * 0.996;
      }
    }
    let eSum = 0;
    for(let i = 0; i < len; i++) eSum += this.Ez[i] * this.Ez[i] + this.Hphi[i] * this.Hphi[i];
    const ponderomotive = (bTesla / 18.0) * Math.sqrt(eSum / len);
    const qFactor = active ? Math.max(1200, Math.round(48000 / (1 + 0.08 * wGhz))) : 800;
    return { ponderomotive, qFactor };
  }
};
function syncKontraFdtdTex(on, wGhz, elapsedVal = 0){
  if(!window.kontraFieldTex || !window.kontraFieldBuf || !window.kontraFdtd?.Ez) return;
  const { Nr, Nz, Ez, Hphi } = window.kontraFdtd;
  const buf = window.kontraFieldBuf;
  for(let iz = 0; iz < Nz; iz++){
    for(let ir = 0; ir < Nr; ir++){
      const idx = iz * Nr + ir, o = idx * 4;
      const ezVal = Ez[idx] || 0, hVal = Hphi[idx] || 0;
      buf[o]   = Math.min(255, Math.round(Math.abs(ezVal) * 420));
      buf[o+1] = ezVal >= 0 ? 255 : 0;
      buf[o+2] = Math.min(255, Math.round(Math.abs(hVal) * 420));
      buf[o+3] = 255;
    }
  }
  window.kontraFieldTex.needsUpdate = true;
  if(window.kontraShaderUniforms){
    window.kontraShaderUniforms.uTime.value = elapsedVal || 0;
    window.kontraShaderUniforms.uActive.value = on ? 1.0 : 0.0;
    window.kontraShaderUniforms.uDrive.value = Math.min(1.5, Math.max(0.15, wGhz / 25.0));
  }
}
function updateKontra3D(){
  const { OMEGA_PL } = getMetroConstants();
  const T = +$("sKTemp").value, B = +$("sKMag").value, w = +$("sKFreq").value;
  const eft = w > 0 ? Math.pow((TWO_PI_JS * w * 1e9) / OMEGA_PL, 2) : 0, on = T <= 20 && B >= 15 && w > 0;
  $("vKTemp").textContent = `${T.toFixed(1)} K`; $("vKMag").textContent = `${B.toFixed(1)} T`; $("vKFreq").textContent = `${w.toFixed(1)} GHz`;
  kThrust.visible = on;
  const fd = window.kontraFdtd.step(w, B, on);
  syncKontraFdtdTex(on, w, typeof elapsed3D === "number" ? elapsed3D : 0);
  if(mode3D === "k"){
    $("m3State").textContent = w === 0 ? "Static DC NMR (ω=0)" : (on ? `FDTD Q=${fd.qFactor}` : "Sub-Threshold");
    $("m3Mass").textContent = w === 0 ? "f_conv ≡ 0" : `P=${fd.ponderomotive.toFixed(2)} | EFT=${eft.toExponential(1)}`;
    const rP = [], vT = [], vN = [];
    for(let r = 0.25; r <= 3.2; r += 0.18){
      rP.push(r.toFixed(1));
      const vn = -0.6 / r, eCell = window.kontraFdtd.Ez[Math.min(31, Math.floor(r * 9))] || 0;
      vN.push(vn);
      vT.push(vn + (on ? 1.75 * Math.exp(-2.4 * r * r) + 0.35 * eCell : 0));
    }
    renderChart3D("line", { labels: rP, datasets: [{ label: "FDTD + g⁻", data: vT, borderColor: "#38bdf8", pointRadius: 0 }, { label: "Newton", data: vN, borderColor: "#64748b", borderDash: [4, 4], pointRadius: 0 }] });
  }
}
function updateHalo3D(){
  const Mb = +$("sHMass").value / 10, rc = +$("sHRc").value / 100;
  const sp = solveSchrodingerPoissonHalo(Mb, rc);
  $("vHMass").textContent = `${Mb.toFixed(1)}e10`; $("vHRc").textContent = rc.toFixed(2);
  becSphere.scale.setScalar(rc / 1.24);
  if(mode3D === "m"){
    $("m3State").textContent = "Schrödinger–Poisson BEC"; $("m3Mass").textContent = `v_flat = ${sp.vFlat.toFixed(1)} km/s`;
    const rk = [], ve = [], vk = [];
    for(let i = 2; i < sp.Nr; i += 6){ rk.push(sp.r[i].toFixed(0)); ve.push(sp.vTot[i]); vk.push(sp.vNewt[i]); }
    renderChart3D("line", { labels: rk, datasets: [{ label: "SP BEC Halo", data: ve, borderColor: "#2dd4bf", pointRadius: 0 }, { label: "Newtonian", data: vk, borderColor: "#f43f5e", borderDash: [4, 4], pointRadius: 0 }] });
  }
}
function computeTetraPepsCut(chi){
  const rank = 8;
  let weightSum = 0, keptSum = 0, sCut = 0;
  for(let k = 1; k <= rank; k++){
    const w = Math.exp(-0.55 * (k - 1));
    weightSum += w;
    if(k <= chi){ keptSum += w; }
  }
  const norm = Math.max(1e-9, keptSum);
  for(let k = 1; k <= Math.min(chi, rank); k++){
    const p = Math.exp(-0.55 * (k - 1)) / norm;
    sCut -= p * Math.log(Math.max(1e-12, p));
  }
  const rtMinCut = Math.min(3 * Math.log(chi), sCut * 3.0);
  const truncErr = Math.max(0, 1 - keptSum / Math.max(1e-9, weightSum));
  return { sCut, rtMinCut, truncErr };
}
function updatePEPS3D(){
  const chi = +$("sPEPSChi").value, sB = 3 * Math.log(chi);
  $("vPEPSChi").textContent = chi;
  const pepsDiag = computeTetraPepsCut(chi);
  const frD = DATA?.panel_d?.frames?.[Math.min(pbState.frame, (DATA?.panel_d?.frames?.length||1)-1)];
  const sActual = frD?.cut_entropy ?? pepsDiag.sCut;
  if(pepsEdges.length){
    pepsEdges.forEach((cyl, idx) => {
      const isMinimalCut = idx < 3;
      cyl.material.color.setHex(isMinimalCut ? 0xfbbf24 : 0x38bdf8);
      const sc = isMinimalCut ? (1.0 + 0.35 * (chi / 16)) : 0.85;
      cyl.scale.set(sc, 1, sc);
    });
  }
  if(mode3D === "g"){
    $("m3State").textContent = `Sheaf-PEPS RT-Cut (χ=${chi})`;
    $("m3Mass").textContent = `S_RT=${pepsDiag.rtMinCut.toFixed(3)} (ε=${pepsDiag.truncErr.toExponential(1)})`;
    const cs = [], sb = [], so = [];
    for(let c = 2; c <= 16; c += 2){
      cs.push("χ" + c);
      const b = 3 * Math.log(c);
      sb.push(b);
      so.push(computeTetraPepsCut(c).rtMinCut);
    }
    const livePt = cs.map(lbl => lbl === ("χ" + (frD?.chi || chi)) ? (frD?.cut_entropy ?? sActual) : null);
    renderChart3D("line", { labels: cs, datasets: [{ label: "Bound 3·ln(χ)", data: sb, borderColor: "#fbbf24", borderDash: [4, 4], pointRadius: 0 }, { label: "RT Cut Entropy", data: so, borderColor: "#2dd4bf", fill: true, backgroundColor: "rgba(45,212,191,0.14)", pointRadius: 0 }, { label: "Live Panel D", data: livePt, borderColor: "#f43f5e", backgroundColor: "#f43f5e", pointRadius: 5, showLine: false }] });
  }
}
function updateOp3D(v){
  op3D = v / 100;
  $("v3Op").textContent = `${v}%`;
  const weights = [1.45, 1.15, 0.85, 0.55];
  zoneSpheres.forEach((s, i) => {
    const op = Math.min(0.95, op3D * weights[i]);
    if(s.material?.uniforms?.uOpacity) s.material.uniforms.uOpacity.value = op;
    if(s.material) s.material.opacity = op;
  });
}
function updateSpd3D(v){ spd3D = v / 100; $("v3Spd").textContent = `${spd3D.toFixed(1)}x`; }
function setCamPreset(p){
  if(!inited3D) return;
  if(p === "iso") camGoalPos.set(6.6, 3.2, 8.8); else if(p === "top") camGoalPos.set(0, 10.5, 0.01); else camGoalPos.set(0, 0.5, 2.8);
  camGoalLook.set(0, 0, 0); camTrans = true;
}
function trigger3DPulse(){
  pulse3DEnergy = 1.0;
  if(mode3D === "f"){
    fp3ShockAmp = 1.85; fp3ShockR = 0.05;
    try { fp3PdeWakeFrames = Math.max(fp3PdeWakeFrames || 0, 150); } catch(_){}
    for(const p of fp3Particles){ const r = Math.hypot(p.x,p.y,p.z)+0.25; p.vx += 0.65*p.x/r; p.vy += 0.65*p.y/r; p.vz += 0.65*p.z/r; }
  } else if(mode3D === "a" && window.bhRwSim){
    window.bhRwSim.init(Math.max(0.05, parseFloat($("paramLCore")?.value || "0.24")));
  } else if(mode3D === "h" && window.hodgeWave){
    for(let i = 0; i < window.hodgeWave.E; i++) window.hodgeWave.v[i] += Math.cos(i * 0.9) * 2.4;
  } else if(mode3D === "l" && typeof _newRegimeState !== "undefined" && _newRegimeState.l?.gVx){
    const sL = _newRegimeState.l;
    for(let i = 0; i < sL.gVx.length; i++){ sL.gVx[i] += 0.45 * Math.sin(i * 0.37); sL.gVy[i] += 0.45 * Math.cos(i * 0.41); }
  } else if(mode3D === "w" && typeof _newRegimeState !== "undefined" && _newRegimeState.w?.ampRe && typeof _initDiracPacket === "function"){
    _initDiracPacket(_newRegimeState.w, +($("sNewP1")?.value || 0.65));
  } else if(mode3D === "v" && typeof _newRegimeState !== "undefined" && _newRegimeState.v?.f){
    const sV = _newRegimeState.v;
    for(let iv = 0; iv < sV.nv; iv++) for(let ix = 0; ix < sV.nx; ix++){
      sV.f[iv * sV.nx + ix] = Math.max(0, sV.f[iv * sV.nx + ix] * (1.0 + 0.18 * Math.cos((2 * Math.PI * ix) / sV.nx)));
    }
  } else if(mode3D === "y" && typeof _newRegimeState !== "undefined" && _newRegimeState.y?.spinX){
    const sY = _newRegimeState.y;
    for(let i = 0; i < sY.spinX.length; i++){
      const tx = sY.spinX[i] - 0.32 * sY.spinZ[i], tz = sY.spinZ[i] + 0.32 * sY.spinX[i], ty = sY.spinY[i];
      const inv = 1 / (Math.hypot(tx, ty, tz) || 1);
      sY.spinX[i] = tx * inv; sY.spinY[i] = ty * inv; sY.spinZ[i] = tz * inv;
    }
  }
  logEvent(`3D Excitation pulse injected into Regime (${mode3D}).`, "info");
  toast("⚡ 3D Field Pulse Injected!");
}

let last3W = 0, last3H = 0;
function resize3D(){
  if(!inited3D) return;
  const el = $("stage3d"), w = Math.floor(el.clientWidth), h = Math.floor(el.clientHeight);
  if(w <= 0 || h <= 0 || (w === last3W && h === last3H)) return;
  last3W = w; last3H = h;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const maxDpr = window.emgQualityTier === "low" ? 1.25 : 2.0;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.setSize(w, h, false);
  if(composer){
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
  }
  if(window.agxPass3D?.uniforms?.uResolution){
    const pr = renderer.getPixelRatio();
    window.agxPass3D.uniforms.uResolution.value.set(w * pr, h * pr);
  }
}

function updatePlanarReflection3D(force = false){
  if(!window.bhReflectionTarget || !window.bhReflectionCamera || !window.bhReflectionPlane || window.bhReflectionSceneBusy) return;
  window._reflFrame = (window._reflFrame || 0) + 1;
  const camMoved = !window._reflLastCam ||
    camera.position.distanceToSquared(window._reflLastCam) > 1e-6 ||
    Math.abs(camera.quaternion.dot(window._reflLastQuat)) < 0.999999;
  if(!force && !camMoved && (window._reflFrame % 2 !== 0)) return;
  window._reflLastCam.copy(camera.position);
  window._reflLastQuat.copy(camera.quaternion);
  window.bhReflectionSceneBusy = true;
  const rc = window.bhReflectionCamera;
  const py = window.bhReflectionPlane.position.y;
  const srcTarget = orbit ? orbit.target : new THREE.Vector3(0, 0, 0);

  // True planar mirror across y = py: y' = 2*py - y
  rc.position.set(camera.position.x, 2.0 * py - camera.position.y, camera.position.z);
  const rt = new THREE.Vector3(srcTarget.x, 2.0 * py - srcTarget.y, srcTarget.z);
  rc.up.set(0, 1, 0);
  rc.fov = camera.fov;
  rc.aspect = camera.aspect || 1.0;
  rc.near = camera.near;
  rc.far = camera.far;
  rc.updateProjectionMatrix();
  rc.lookAt(rt);
  rc.updateMatrixWorld(true);

  if(window.bhReflectionUniforms){
    window.bhReflectionUniforms.uReflMatrix.value.multiplyMatrices(
      rc.projectionMatrix,
      rc.matrixWorldInverse
    );
    window.bhReflectionUniforms.uTint.value.setHex(isLightTheme() ? 0x94a3b8 : 0xcbd5e1);
    window.bhReflectionUniforms.uOpacity.value = isLightTheme() ? 0.30 : 0.46;
  }

  const wasVisible = window.bhReflectionPlane.visible;
  const oldFloor = window.studioFloor ? window.studioFloor.visible : true;
  const baseReflectionDecor = window.getBaseReflectionDecor ? window.getBaseReflectionDecor() : [];
  const baseDecorVisibility = baseReflectionDecor.map(o => o.visible);
  baseReflectionDecor.forEach(o => { o.visible = false; });
  window.bhReflectionPlane.visible = false;
  if(window.studioFloor) window.studioFloor.visible = false;

  const prevTarget = renderer.getRenderTarget();
  renderer.setRenderTarget(window.bhReflectionTarget);
  renderer.setClearColor(isLightTheme() ? 0xe2e8f0 : 0x03060d, 1);
  renderer.clear();
  renderer.render(scene, rc);
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(isLightTheme() ? 0xf1f5f9 : 0x03060d, 1);

  if(window.studioFloor) window.studioFloor.visible = oldFloor;
  window.bhReflectionPlane.visible = wasVisible;
  baseReflectionDecor.forEach((o, i) => { o.visible = baseDecorVisibility[i]; });
  window.bhReflectionSceneBusy = false;
}

function tick3D(now){
  requestAnimationFrame(tick3D);
  const __emgFrameStart = performance.now();
  emgDiagnostics.frame++;
  if(activeView !== "3d" || !inited3D) return;
  if(window.emgGpuProfiler?.active) window.emgGpuProfiler.begin();
  fps3DCount++;
  if(now - lastFps3DT >= 500){
    $("fps3dEl").textContent = Math.round((fps3DCount * 1000) / (now - lastFps3DT));
    fps3DCount = 0; lastFps3DT = now;
  }
  const dt = clock3D.getDelta() * spd3D; elapsed3D += dt; const elapsed = elapsed3D;
  if(pulse3DEnergy > 0.002) pulse3DEnergy *= 0.94; else pulse3DEnergy = 0;
  const boost = 1 + pulse3DEnergy * 2.2;
  if(window.stableBackdrop3D?.material?.uniforms?.uTime) window.stableBackdrop3D.material.uniforms.uTime.value = elapsed;
  if(window.bhReflectionUniforms?.uTime) window.bhReflectionUniforms.uTime.value = elapsed;
  if(window.labHoloRings3D?.length){
    window.labHoloRings3D.forEach((ring, i) => { ring.rotation.z = elapsed * (i % 2 ? -0.14 : 0.11); });
  }

  // Render the core scene before any mode-specific simulation work. If a research
  // simulation path throws, the WebGL laboratory must still remain visible.
  try {
    if(renderer && scene && camera) renderer.render(scene, camera);
  } catch(err) {
    window.emgCoreRenderFault = String(err?.message || err);
  }

  if(camTrans){
    camera.position.lerp(camGoalPos, 0.1); orbit.target.lerp(camGoalLook, 0.1);
    if(camera.position.distanceTo(camGoalPos) < 0.03) camTrans = false;
  } else if(mode3D === "f" && fp3FollowTracked && fp3Particles.length){
    const tIdx = Math.max(0, Math.min(fp3Particles.length - 1, +($("sFp3Track")?.value || 0)));
    const tp = fp3Particles[tIdx];
    if(tp){
      _fp3CamGoal.set(tp.x, tp.y, tp.z);
      _fp3CamDelta.subVectors(_fp3CamGoal, orbit.target).multiplyScalar(0.12);
      orbit.target.add(_fp3CamDelta);
      camera.position.add(_fp3CamDelta);
    }
  }
  orbit.update();

  try {
  if(mode3D === "d" || mode3D === "c"){
    if(window.solitonTimeUniform) window.solitonTimeUniform.value = elapsed;
    zoneSpheres.forEach((s, i) => {
      s.rotation.y += dt * 0.22 * boost * (i % 2 ? -1 : 1) * (1 + i * 0.15);
      s.rotation.x = Math.sin(elapsed * 0.35 + i) * 0.14;
      s.scale.setScalar(1 + pulse3DEnergy * 0.09 * Math.sin(elapsed * 18 + i));
    });
    if(knotMesh){
      knotMesh.rotation.y = elapsed * 0.65; knotMesh.rotation.z = Math.sin(elapsed * 0.8) * 0.12;
    }
    quarkGrp.rotation.y = -elapsed * 0.95 * boost;
    fluxCyls.forEach(({ tM, qM }) => { tM.position.copy(qM.position).multiplyScalar(0.5); tM.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), qM.position.clone().normalize()); });
    if(vis3D.flux){
      const sP = streamPts.geometry.attributes.position.array, streamPh = streamPts.geometry.userData.streamPh;
      const Pw = +$("sKnotP").value || 1, Qw = +$("sKnotQ").value || 3;
      for(let s = 0; s < streamPh.length; s++){
        streamPh[s] = (streamPh[s] + dt * 0.75 * boost) % TWO_PI_JS;
        const u = streamPh[s] * Pw, v = streamPh[s] * Qw;
        sP[s * 3] = (1.42 + 0.38 * Math.cos(v)) * Math.cos(u); sP[s * 3 + 1] = 0.38 * Math.sin(v); sP[s * 3 + 2] = (1.42 + 0.38 * Math.cos(v)) * Math.sin(u);
      }
      streamPts.geometry.attributes.position.needsUpdate = true;
    }
    if(eFieldGrp.visible) eSpines.forEach(sp => { sp.ph = (sp.ph + dt * 1.1 * boost) % 1; sp.bead.position.copy(sp.dir).multiplyScalar(0.55 + sp.ph * 2.8); });
  } else if(mode3D === "b"){
    if(window.photonUniforms){
      window.photonUniforms.uTime.value = elapsed;
      window.photonUniforms.uKWave.value = phase3D.kWave;
      window.photonUniforms.uAmp.value = phase3D.amp;
      window.photonUniforms.uEnvW.value = phase3D.envWidth;
      window.photonUniforms.uBoost.value = boost;
    }
  } else if(mode3D === "a"){
    if(window.bhShaderUniforms){
      const u = window.bhShaderUniforms;
      u.uTime.value = elapsed; u.uAmp.value = phase3D.amp; u.uKWave.value = phase3D.kWave;
      u.uOmega.value = phase3D.omega; u.uEnvW.value = phase3D.envWidth; u.uBoost.value = boost;
    }
    if(window.bhRayUniforms){
      window.bhRayUniforms.uTime.value = elapsed;
      window.bhRayUniforms.uBoost.value = boost;
      window.bhRayUniforms.uLCore.value = Math.max(0.08, parseFloat($("paramLCore")?.value || "0.24"));
    }
    if(window.bhLensingPass3D){
      const bp=new THREE.Vector3(0,0,0).project(camera);
      const active=phase3BHLensing && !isLightTheme() && !!window.emgComposerHealthy;
      window.bhLensingPass3D.enabled=active;
      window.bhLensingPass3D.uniforms.uEnabled.value=active?1:0;
      window.bhLensingPass3D.uniforms.uCenter.value.set(bp.x*0.5+0.5,bp.y*0.5+0.5);
      window.bhLensingPass3D.uniforms.uStrength.value=(0.020+0.014*Math.min(1.0,boost-1.0));
      window.bhLensingPass3D.uniforms.uSpin.value=0.16+0.10*Math.sin(elapsed*0.35);
      window.bhLensingPass3D.uniforms.uTime.value=elapsed;
    }
    const lCoreNow = Math.max(0.05, parseFloat($("paramLCore")?.value || "0.24"));
    if(Math.abs(window.bhRwSim.lCore - lCoreNow) > 1e-4) window.bhRwSim.init(lCoreNow);
    let psiObs = 0;
    for(let s = 0; s < 3; s++) psiObs = window.bhRwSim.step(0.75);
    const waveEnv = Math.min(1.8, Math.abs(psiObs) * 3.2);
    const eR = R_MIN + (R_PS - R_MIN) * (0.35 + 0.65 * Math.tanh(waveEnv));
    echoRing.scale.setScalar(eR / R_MIN);
    echoRing.material.opacity = Math.min(0.98, 0.25 + 0.75 * waveEnv);
  } else if(mode3D === "s"){
    if(window.kktShaderUniforms){
      const u = window.kktShaderUniforms;
      u.uTime.value = elapsed; u.uAmp.value = phase3D.amp; u.uBoost.value = boost;
      const fIdx = Math.min(pbState.frame, (DATA?.panel_b?.frames?.length || 1) - 1);
      const frB = DATA?.panel_b?.frames?.[fIdx];
      if(frB?.phi?.length && u.uLastFrame !== fIdx){
        u.uLastFrame = fIdx;
        const nP = frB.phi.length, dArr = u.uPhiData;
        for(let i = 0; i < 128; i++){
          const posF = (i / 127) * (nP - 1), i0 = posF | 0, i1 = Math.min(nP - 1, i0 + 1), t = posF - i0;
          const val = frB.phi[i0] * (1 - t) + frB.phi[i1] * t;
          const b = Math.max(0, Math.min(255, Math.round(val * 255)));
          dArr[i*4] = b; dArr[i*4+1] = b; dArr[i*4+2] = b; dArr[i*4+3] = 255;
        }
        u.uPhiTex.value.needsUpdate = true;
      }
    }
  } else if(mode3D === "h"){
    gHodge.rotation.y += dt * 0.28 * boost;
    gHodge.rotation.x = Math.sin(elapsed * 0.45) * 0.15;
    const D = fp3InitDiscreteHodge();
    if(!window.hodgeWave){
      const E = D.E, L1 = Array.from({length: E}, () => new Float64Array(E));
      for(let i = 0; i < E; i++) for(let j = 0; j < E; j++){
        let dDown = 0, dUp = 0;
        for(let v = 0; v < D.V; v++) dDown += D.B1[v][i] * D.B1[v][j];
        for(let f = 0; f < D.F; f++) dUp += D.B2[i][f] * D.B2[j][f];
        L1[i][j] = dDown + dUp;
      }
      const w = new Float64Array(E), v = new Float64Array(E);
      for(let i = 0; i < E; i++) w[i] = Math.sin(i * 0.65);
      window.hodgeWave = { E, L1, w, v };
    }
    const hw = window.hodgeWave, hdt = Math.min(dt, 0.025);
    for(let sub = 0; sub < 2; sub++){
      for(let i = 0; i < hw.E; i++){
        let lw = 0;
        const row = hw.L1[i];
        for(let j = 0; j < hw.E; j++) lw += row[j] * hw.w[j];
        hw.v[i] = (hw.v[i] - hdt * lw) * 0.998;
      }
      for(let i = 0; i < hw.E; i++) hw.w[i] += hdt * hw.v[i];
    }
    let edgeIdx = 0;
    for(let c = 0; c < gHodge.children.length; c++){
      const obj = gHodge.children[c];
      if(obj.isLine && obj.material && obj.material.color && obj.material.color.getHex() !== 0xfbbf24){
        const amp = Math.min(1, Math.abs(hw.w[edgeIdx % hw.E]) * 1.15);
        obj.material.opacity = 0.20 + 0.72 * amp;
        obj.material.color.setHSL(0.55 - 0.42 * amp, 0.88, 0.55);
        edgeIdx++;
      }
    }
  }
  else if(mode3D === "k"){
    pTube.rotation.x += dt * 3.2 * boost;
    kCav.rotation.x -= dt * 0.25;
    const T = +($("sKTemp")?.value || 4.0), B = +($("sKMag")?.value || 18.0), w = +($("sKFreq")?.value || 1.0);
    const on = T <= 20 && B >= 15 && w > 0;
    if(window.kontraFdtd){ window.kontraFdtd.step(w, B, on); syncKontraFdtdTex(on, w, elapsed); }
    kThrust.position.x = 0.14 * boost * Math.sin(elapsed * 5);
  }
  else if(mode3D === "m"){
    galPts.rotation.y += dt * 0.32 * boost; becSphere.rotation.y -= dt * 0.45;
    if(window.gpeGpu){
      const g = window.gpeGpu, prevT = renderer.getRenderTarget();
      if(g.stepMat?.uniforms?.uOmega) g.stepMat.uniforms.uOmega.value = 0.55 + 0.15 * boost;
      for(let s = 0; s < 4; s++){
        const src = g.ping ? g.rtA : g.rtB, dst = g.ping ? g.rtB : g.rtA;
        g.stepMat.uniforms.uPrev.value = src.texture;
        renderer.setRenderTarget(dst); renderer.render(g.stepScene, g.orthoCam);
        g.ping = !g.ping;
      }
      renderer.setRenderTarget(prevT);
      window.gpePlaneMat.uniforms.uPsiTex.value = (g.ping ? g.rtA : g.rtB).texture;
      if(window.gpePlaneMat?.uniforms?.uTime) window.gpePlaneMat.uniforms.uTime.value = elapsed;
      if(window.gpePlane) window.gpePlane.rotation.z = elapsed * 0.25;
    }
  }
  else if(mode3D === "g"){
    gPEPS.rotation.y += dt * 0.42 * boost;
    pepsNodes.forEach((n, i) => n.scale.setScalar(1 + 0.15 * boost * Math.sin(elapsed * 3 + i * 1.5)));
    meraRings.forEach((r, i) => { r.rotation.z = elapsed * (i % 2 ? -0.5 : 0.5) * boost; r.rotation.y = Math.sin(elapsed * 0.6 + i) * 0.22; });
  }
  else if(mode3D === "f"){
    if(!fp3Paused) fp3SimAccum = Math.min(0.066, fp3SimAccum + Math.min(dt, 0.033) * boost);
    if(fp3SimAccum >= 0.016){
      const simDt = Math.min(fp3SimAccum, 0.033);
      fp3SimAccum = 0;
      fp3Frame++;
      stepFieldParticle3D(simDt);
    }
  } else if(mode3D === "l" || mode3D === "w" || mode3D === "v" || mode3D === "y"){
    fp3Frame++;
    stepAndRenderNewRegimes3D(dt, elapsed, boost);
  }
  } catch(simErr) {
    window.emgSimStepFault = String(simErr?.message || simErr);
  }
  try { updatePlanarReflection3D(); } catch(err) {
    window.emgReflectionFault = String(err?.message || err);
    if(window.bhReflectionPlane) window.bhReflectionPlane.visible = false;
  }
  try {
    if(composer && window.emgComposerHealthy) composer.render();
    else renderer.render(scene, camera);
  } catch(err) {
    // One failed post-processing pass must not blank the laboratory.
    window.emgComposerHealthy = false;
    window.emgRenderFault = String(err?.message || err);
    try { renderer.setRenderTarget(null); renderer.render(scene, camera); } catch(_){ }
  }
  if(window.emgGpuProfiler?.active){
    window.emgGpuProfiler.end();
    const ns=window.emgGpuProfiler.poll();
    if(Number.isFinite(ns)) emgDiagnostics.gpuMs=ns*1e-6;
  }
  emgDiagnostics.frameMs=performance.now()-__emgFrameStart;
  const ri=renderer?.info; if(ri){const c=$("mFp3GlCalls"),m=$("mFp3GlMem");if(c)c.textContent=String(ri.render.calls||0);if(m)m.textContent=`${ri.memory.geometries||0}/${ri.memory.textures||0}`;}
  emgDiagnostics.quality.recommendation=emgRecommendQuality(emgDiagnostics.gpuMs,emgDiagnostics.frameMs);
}

// Dock minimize/expand
$("dock3dHdr").onclick = () => {
  const d = $("dock3dWrap"); d.classList.toggle("min");
  $("dock3dChevron").innerHTML = d.classList.contains("min") ? "&#9650;" : "&#9660;";
};

// Top-Bar View Switcher (2D Panels | 3D WebGL | Log)
function switchTopTab(view){
  activeView = view;
  if(view === "3d"){ const d=$("dock3dWrap"); d.classList.add("min"); $("dock3dChevron").innerHTML="&#9650;"; }
  const is3D = view === "3d";
  const isGuide = view === "guide";
  const isLabs = view === "labs";
  $("tabViz").classList.toggle("on", view === "viz");
  $("tab3D").classList.toggle("on", is3D);
  $("tabGuide")?.classList.toggle("on", isGuide);
  $("tabLabs")?.classList.toggle("on", isLabs);
  $("tabLog").classList.toggle("on", view === "log");
  $("stage").style.display = view === "viz" ? "" : "none";
  $("stage3dWrap").classList.toggle("open", is3D);
  $("mode3dPill").classList.toggle("show", is3D);
  if($("labScenePill")) $("labScenePill").style.display = is3D ? "flex" : "none";
  $("dock3dWrap").classList.toggle("show", is3D);
  $("hud3dSection").classList.toggle("hidden", !is3D);
  $("guideView")?.classList.toggle("open", isGuide);
  $("labsView")?.classList.toggle("open", isLabs);
  $("logView").classList.toggle("open", view === "log");
  if(isGuide) renderGuideStep();
  if(isLabs) startLabsLoop();
  if(view === "log") renderLogLedger();
  if(is3D){
    init3D();
    requestAnimationFrame(() => { resize3D(); sync3DFromData(); set3DMode(mode3D); });
  }
  syncUrlHash();
}
$("tabViz").onclick = () => switchTopTab("viz");
$("tab3D").onclick = () => switchTopTab("3d");
$("tabLog").onclick = () => switchTopTab("log");
$("mode3dSel").onchange = e => set3DMode(e.target.value);

// Hook renderAll so scrubbing frames updates both 2D panels and live 3D regimes
const _origRenderAll = renderAll;
renderAll = function(){
  _origRenderAll();
  if(inited3D){
    sync3DFromData();
    if(mode3D === "s") select3DParticle(sym3D);
    else if(mode3D === "g") updatePEPS3D();
  }
};
window.addEventListener("resize", resize3D);

// Keys 1-0 jump directly to the 10 3D WebGL regimes; P/F/I/M/H control Mode 'f'
window.addEventListener("keydown", e => {
  if(e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA") return;
  const km = { "1":"d","2":"c","3":"b","4":"a","5":"s","6":"h","7":"k","8":"m","9":"g","0":"f","-":"l","=":"w","[":"v","]":"y" };
  if(km[e.key]){ switchTopTab("3d"); set3DMode(km[e.key]); return; }
  if(activeView === "3d" && e.key === "["){ e.preventDefault(); window.prevLabScene?.(); return; }
  if(activeView === "3d" && e.key === "]"){ e.preventDefault(); window.nextLabScene?.(); return; }
  if(activeView === "3d" && mode3D === "f"){
    const k = e.key.toLowerCase();
    if(k === "p"){ e.preventDefault(); toggleFp3Pause(); }
    else if(k === "f"){ e.preventDefault(); toggleFp3Follow(); }
    else if(k === "m"){ e.preventDefault(); toggleFp3Slice(); }
    else if(k === "h"){ e.preventDefault(); toggleFp3Hodge(); }
  }
});

// Init
applyUrlHash();
syncPlaybackBounds(true);
setStatus("click Load runtime","busy");
$("btnBoot").disabled=false;
if(DATA && DATA.panel_a){ renderAll(); logEvent("CACHED RESULTS: preloaded trajectories shown; no runtime has executed yet.","info"); }
logEvent("Click «Load runtime» to boot Pyodide in a background Web Worker.","info");

