// Storm sea: long waves as a sum the CPU can also evaluate (boat physics),
// shorter waves as two inverse FFT cascades on the GPU, all from one JONSWAP spectrum.
import * as THREE from 'three';
export const NB = 48, G_ = 9.81;
const N = 256, HS = 5.4, LP = 104, KC = 2 * Math.PI / 12;
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const wp = Math.sqrt(G_ * 2 * Math.PI / LP);
const raw = w => w < .2 ? 0 : G_ * G_ / w ** 5 * Math.exp(-1.25 * (wp / w) ** 4) * Math.pow(2.6, Math.exp(-((w - wp) ** 2) / (2 * ((w < wp ? .07 : .09) * wp) ** 2)));
let m0 = 0; for (let w = .3; w < 20; w += .005) m0 += raw(w) * .005; const SC = (HS / 4) ** 2 / m0; const Sw = w => raw(w) * SC;
const spread = (w, d) => { const s = Math.max(1.2, 9 * Math.pow(w / wp, -1.1)); let n = 0; for (let i = 0; i < 64; i++) n += Math.pow(Math.abs(Math.cos(i / 64 * Math.PI)), 2 * s) * Math.PI * 2 / 64; return Math.pow(Math.abs(Math.cos(d / 2)), 2 * s) / n; };

export const CHOP = 1.0, CHOP2 = 1.15;
export class Sea {
  constructor(R, wind) {
    this.R = R; const r = rng(23); this.W1 = []; this.W2 = [];
    const w0 = wp * .62, w1 = Math.sqrt(G_ * KC), nf = 16, nd = 3;
    for (let i = 0; i < nf; i++) { const a = w0 * Math.pow(w1 / w0, i / nf), b = w0 * Math.pow(w1 / w0, (i + 1) / nf); for (let j = 0; j < nd; j++) { const w = a + (b - a) * r(), dd = (j - 1) * .62 + (r() - .5) * .5, k = w * w / G_, amp = Math.sqrt(2 * Sw(w) * (b - a) * spread(w, dd) * .72); this.W1.push(new THREE.Vector4(Math.cos(wind + dd), Math.sin(wind + dd), k, amp)); this.W2.push(new THREE.Vector2(w, r() * 6.28318)); } }
    this.arr = this.W1.map((v, i) => [v.x, v.y, v.z, v.w, this.W2[i].x, this.W2[i].y]);
    this.cas = [this.cascade(43, KC, 2 * Math.PI / 1.05, wind, 5), this.cascade(9.3, 2 * Math.PI / 1.05, 1e9, wind, 8)];
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const rt = () => new THREE.WebGLRenderTarget(N, N, { count: 2, type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }); this.ping = [rt(), rt()];
    const V = 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', head = 'layout(location=0) out highp vec4 o0; layout(location=1) out highp vec4 o1; precision highp float; precision highp int;\n';
    const mk = (f, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: V, fragmentShader: head + f, uniforms: u, depthTest: false, depthWrite: false });
    this.mInit = mk(`uniform sampler2D tH; uniform float uL,uT;
vec2 mul(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);} vec2 I(vec2 a){return vec2(-a.y,a.x);}
void main(){ ivec2 c=ivec2(gl_FragCoord.xy); vec2 n=vec2(c); n-=step(${N / 2}.,n)*${N}.; vec2 k=n*6.28318530718/uL; float K=length(k); vec4 h0=texelFetch(tH,c,0);
 float w=sqrt(9.81*K*(1.+K*K/136900.)); float s=sin(w*uT),q=cos(w*uT); vec2 h=mul(h0.xy,vec2(q,-s))+mul(h0.zw,vec2(q,s)); vec2 d=K>0.?k/K:vec2(0.);
 vec2 Dx=I(h)*d.x, Dz=I(h)*d.y, hx=I(h)*k.x, hz=I(h)*k.y; vec2 xx=-h*k.x*d.x, zz=-h*k.y*d.y, xz=-h*k.x*d.y;
 o0=vec4(h+I(Dx),Dz+I(xz)); o1=vec4(hx+I(hz),xx+I(zz)); }`, { tH: { value: null }, uL: { value: 1 }, uT: { value: 0 } });
    this.mFFT = mk(`uniform sampler2D tA,tB; uniform int uS; uniform bool uH; vec4 tw(vec2 w,vec4 a){ return vec4(a.x*w.x-a.y*w.y,a.x*w.y+a.y*w.x,a.z*w.x-a.w*w.y,a.z*w.y+a.w*w.x); }
void main(){ ivec2 c=ivec2(gl_FragCoord.xy); int i=uH?c.x:c.y; int e=(i/uS)*(uS/2)+i%(uS/2), o=e+${N / 2}; ivec2 ce=uH?ivec2(e,c.y):ivec2(c.x,e), co=uH?ivec2(o,c.y):ivec2(c.x,o); float a=6.28318530718*float(i)/float(uS); vec2 w=vec2(cos(a),sin(a));
 o0=texelFetch(tA,ce,0)+tw(w,texelFetch(tA,co,0)); o1=texelFetch(tB,ce,0)+tw(w,texelFetch(tB,co,0)); }`, { tA: { value: null }, tB: { value: null }, uS: { value: 2 }, uH: { value: true } });
    this.mOut = mk(`uniform sampler2D tA,tB; void main(){ ivec2 c=ivec2(gl_FragCoord.xy); vec4 a=texelFetch(tA,c,0),b=texelFetch(tB,c,0); o0=vec4(a.y,a.x,a.z,a.w); o1=b; }`, { tA: { value: null }, tB: { value: null } });
  }
  cascade(L, k0, k1, wind, seed) {
    const r = rng(seed), g = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.28318 * r()), dk = 2 * Math.PI / L, h = new Float32Array(N * N * 2), d = new Float32Array(N * N * 4), lut = []; for (let i = 0; i < 40; i++) { const w = .5 * Math.pow(1.13, i); lut.push([w, Array.from({ length: 65 }, (_, j) => spread(w, j / 64 * Math.PI))]); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const kx = (x < N / 2 ? x : x - N) * dk, kz = (y < N / 2 ? y : y - N) * dk, k = Math.hypot(kx, kz), a = g(), b = g(), i = (y * N + x) * 2; if (k < k0 || k >= k1 || k === 0 || x === N / 2 || y === N / 2) continue; const w = Math.sqrt(G_ * k), th = Math.atan2(kz, kx) - wind, ad = Math.abs(Math.atan2(Math.sin(th), Math.cos(th))), li = Math.min(39, Math.max(0, Math.round(Math.log(w / .5) / Math.log(1.13)))); const D = lut[li][1][Math.round(ad / Math.PI * 64)] * .86 + .14 / 6.283; const S = Sw(w) * D * G_ / (2 * w) / k, m = Math.sqrt(S * dk * dk / 2) / Math.SQRT2 * Math.exp(-((k / 260) ** 2)); h[i] = a * m; h[i + 1] = b * m; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, j = ((N - y) % N) * N + (N - x) % N; d[i * 4] = h[i * 2]; d[i * 4 + 1] = h[i * 2 + 1]; d[i * 4 + 2] = h[j * 2]; d[i * 4 + 3] = -h[j * 2 + 1]; }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true;
    const out = new THREE.WebGLRenderTarget(N, N, { count: 2, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8, depthBuffer: false }); return { L, t, out };
  }
  draw(m, rt) { this.quad.material = m; this.R.setRenderTarget(rt); this.R.render(this.scene, this.cam); }
  update(t) {
    for (const c of this.cas) { let a = 0; const P = this.ping; this.mInit.uniforms.tH.value = c.t; this.mInit.uniforms.uL.value = c.L; this.mInit.uniforms.uT.value = t; this.draw(this.mInit, P[0]);
      for (const H of [true, false]) for (let s = 2; s <= N; s *= 2) { const u = this.mFFT.uniforms; u.tA.value = P[a].textures[0]; u.tB.value = P[a].textures[1]; u.uS.value = s; u.uH.value = H; a ^= 1; this.draw(this.mFFT, P[a]); }
      this.mOut.uniforms.tA.value = P[a].textures[0]; this.mOut.uniforms.tB.value = P[a].textures[1]; this.draw(this.mOut, c.out); }
    this.R.setRenderTarget(null);
  }
  // height of the long waves above world point x,z
  h(x, z, t) { const A = this.arr; let px = x, pz = z, H = 0; for (let it = 0; it < 4; it++) { let dx = 0, dz = 0; H = 0; for (let i = 0; i < NB; i++) { const w = A[i], f = (w[0] * px + w[1] * pz) * w[2] - w[4] * t + w[5], s = Math.sin(f) * w[3]; dx -= w[0] * s; dz -= w[1] * s; H += Math.cos(f) * w[3]; } px = x - dx * CHOP; pz = z - dz * CHOP; } return H; }
  uniforms() { return { uW1: { value: this.W1 }, uW2: { value: this.W2 }, tA1: { value: this.cas[0].out.textures[0] }, tB1: { value: this.cas[0].out.textures[1] }, tA2: { value: this.cas[1].out.textures[0] }, tB2: { value: this.cas[1].out.textures[1] } }; }
}
// p = rest position. D: displacement, S: dh/dx dh/dz, J3: Dxx Dzz Dxz
export const SEA_GLSL = /* glsl */`
uniform vec4 uW1[${NB}]; uniform vec2 uW2[${NB}]; uniform sampler2D tA1,tB1,tA2,tB2; uniform float uTime;
void big(vec2 p,float foot,out vec3 D,out vec2 S,out vec3 J){ D=vec3(0.);S=vec2(0.);J=vec3(0.);
 for(int i=0;i<${NB};i++){ vec4 w=uW1[i]; float f=dot(w.xy,p)*w.z-uW2[i].x*uTime+uW2[i].y; float a=w.w*(1.-smoothstep(.12,.5,foot*w.z*.16)); float s=sin(f)*a,c=cos(f)*a; D+=vec3(-w.x*s,c,-w.y*s); S-=w.xy*w.z*s; J-=vec3(w.x*w.x,w.y*w.y,w.x*w.y)*w.z*c; } J*=${CHOP.toFixed(2)}; D.xz*=${CHOP.toFixed(2)}; }`;
export const L1 = 43, L2 = 9.3;
