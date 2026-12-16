// Loads the cruiser made in blender/boat.py. Neon and cabin light is path traced and baked into glow.png.
// Game space: forward +z, up +y.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import glb from '../blender/boat.glb';
import glowPng from '../blender/glow.jpg';
import aoPng from '../blender/ao.jpg';

export async function loadBoat() {
  const img = async b => { const t = new THREE.Texture(await createImageBitmap(new Blob([b], { type: 'image/jpeg' }), { colorSpaceConversion: 'none' })); t.flipY = false; t.channel = 0; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; };
  const [glow, ao, gltf] = await Promise.all([img(glowPng), img(aoPng), new Promise((ok, no) => new GLTFLoader().parse(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '', ok, no))]);
  const G = new THREE.Group(), U = { uClipY: { value: -1e4 }, tGlow: { value: glow }, uT: { value: 0 } }, inner = gltf.scene; inner.rotation.y = Math.PI; G.add(inner);
  const EM = { em_mag: [1, .10, .62, 5], em_cyan: [.06, .62, 1, 5], em_lamp: [.92, .90, 1, 6], em_warm: [1, .50, .24, 2.6], em_screen: [.12, .65, 1, 1.5], em_red: [1, .04, .08, 7], em_green: [.06, 1, .35, 5], em_sign: [1, .84, .95, 2.0] };
  // the captain looks around: everything above his collar turns about the neck
  const HEAD = { skin: 1, hair: 2, eye: 2, gold: 2, cap_w: 2, cap_d: 2 }, P0 = "vec3(-.42,2.09,-.07)";
  const turn = (s, n) => { if (!HEAD[n]) return; s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
uniform float uT; mat3 headM(){ float a=.34*sin(uT*.43)*sin(uT*.19+1.)+.16*sin(uT*.83+2.),b=.05*sin(uT*1.1)+.03; return mat3(cos(a),0.,-sin(a),0.,1.,0.,sin(a),0.,cos(a))*mat3(1.,0.,0.,0.,cos(b),-sin(b),0.,sin(b),cos(b)); }
float headW(){ return ${HEAD[n] === 2 ? "1." : "smoothstep(2.03,2.11,position.y)"}; }`).replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nobjectNormal=mix(objectNormal,headM()*objectNormal,headW());").replace("#include <begin_vertex>", `#include <begin_vertex>\ntransformed=mix(transformed,headM()*(transformed-${P0})+${P0},headW());`); };
  const clip = (s, extra = '') => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP,vOP;').replace('#include <project_vertex>', '#include <project_vertex>\nvOP=position; vWP=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP,vOP; uniform float uClipY,uT; uniform sampler2D tGlow;' + extra).replace('#include <clipping_planes_fragment>', 'if(vWP.y<uClipY) discard;'); };
  const NO = /* glsl */`
float q1(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float q3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(q1(i),q1(i+vec3(1,0,0)),f.x),mix(q1(i+vec3(0,1,0)),q1(i+vec3(1,1,0)),f.x),f.y),mix(mix(q1(i+vec3(0,0,1)),q1(i+vec3(1,0,1)),f.x),mix(q1(i+vec3(0,1,1)),q1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float wetH(vec3 p){ return q3(p*vec3(26.,5.,26.)-vec3(0.,uT*-1.2,0.))*.6+q3(p*70.)*.4; }`;
  const solid = m => { const n = m.name, deck = n === 'deck', metal = n === 'steel' || n === 'gold', wet = { white: .9, hull: 1, dark: .6, deck: .8, orange: .6, coat: .6 }[n] || 0;
    const o = new THREE.MeshPhysicalMaterial({ name: n, color: m.color, roughness: m.roughness, metalness: metal ? .7 : 0, clearcoat: wet, clearcoatRoughness: .14, envMapIntensity: metal ? 5 : 2.3, aoMap: ao, aoMapIntensity: 1 });
    o.onBeforeCompile = s => { clip(s, NO); turn(s, n); s.fragmentShader = s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n float gr=q3(vOP*vec3(3.,1.2,3.))*.6+q3(vOP*11.)*.4; diffuseColor.rgb*=.78+.40*gr;' + (deck ? ' float pl=vOP.x/.115; float pf=abs(fract(pl)-.5); diffuseColor.rgb*=(.75+.5*q1(vec3(floor(pl),3.,1.)))*(.7+.5*q3(vec3(vOP.x*60.,0.,vOP.z*3.)))*mix(1.,.12,smoothstep(.43,.47,pf));' : ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor*(.65+.8*gr),.06,1.);')
      .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n' + (wet ? '{ float e=.006; float h0=wetH(vOP); vec3 g=vec3(wetH(vOP+vec3(e,0,0))-h0,wetH(vOP+vec3(0,e,0))-h0,wetH(vOP+vec3(0,0,e))-h0)/e; float far=smoothstep(26.,6.,length(vViewPosition)); if(abs(vOP.x)<.985&&vOP.y>1.5&&vOP.y<2.58&&vOP.z>-1.45&&vOP.z<1.50) far=0.; clearcoatNormal=normalize(clearcoatNormal-.0075*far*g); }' : ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { vec3 gl=texture2D(tGlow,vAoMapUv).rgb; gl*=gl*8.; totalEmissiveRadiance+=diffuseColor.rgb*gl*' + (metal ? '.8' : '1.15') + '; }'); }; o.customProgramCacheKey = () => n; return o; };
  const cache = {}; let radar = null;
  inner.traverse(o => { if (o.name.startsWith('radar') && !radar) radar = o; if (!o.isMesh) return; const n = o.material.name; o.layers.enable(1); o.frustumCulled = false;
    if (EM[n]) { const [r, g, b, k] = EM[n]; o.material = cache[n] ??= Object.assign(new THREE.MeshBasicMaterial({ color: new THREE.Color(r * k, g * k, b * k), side: THREE.DoubleSide }), { onBeforeCompile: s => clip(s) }); }
    else if (n === 'glass') { o.material = cache[n] ??= new THREE.MeshPhysicalMaterial({ color: 0x0a0a12, roughness: .06, transparent: true, opacity: .26, envMapIntensity: 2.4, depthWrite: false, side: THREE.DoubleSide }); o.renderOrder = 2; o.layers.disable(1); }
    else { o.material = cache[n] ??= solid(o.material); o.castShadow = o.receiveShadow = true; } });

  // headlight shaft: one strip that always faces the camera, brightness from distance to the axis
  { const L = 40, g = new THREE.PlaneGeometry(2, 1, 1, 24), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: U.uT },
    vertexShader: `varying vec2 k; varying vec3 w; void main(){ vec3 a=(modelMatrix*vec4(0.,2.92,1.0,1.)).xyz, d=normalize(mat3(modelMatrix)*vec3(0.,-.125,1.)); float s=position.y+.5; s*=s; vec3 p=a+d*s*${L}.; vec3 sd=normalize(cross(d,cameraPosition-p)); k=vec2(position.x,s); p+=sd*position.x*(.16+s*8.5); w=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `${NO.replace('float q1', 'uniform float uT; float q1')} varying vec2 k; varying vec3 w; void main(){ float r=abs(k.x); float e=exp(-r*r*5.5)*smoothstep(1.,.75,r); float s=k.y; float n=.62+.75*q3(vec3(s*9.-uT*.5,k.x*1.1,uT*.35))*q3(vec3(s*26.-uT*1.4,k.x*2.3,uT*.6))*1.5; gl_FragColor=vec4(vec3(.60,.62,.95)*e*n*(1.-s)*(exp(-s*4.5)*.17+exp(-s*28.)*.40),1.); }` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 7; G.add(o); }
  return { group: G, radar, U };
}