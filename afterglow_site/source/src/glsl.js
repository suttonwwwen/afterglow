import { WHALE_F_BODY } from './water.js';
// Shared GLSL chunks for the glowing night ocean.
export const OCT = 30, OCT_V = 15;

export const WAVES = /* glsl */`
uniform vec4 uW1[${OCT}];   // dir.x, dir.z, k, amp
uniform vec2 uW2[${OCT}];   // omega, phase
uniform float uTime;
// returns height, dh/dx, dh/dz. footprint = metres covered by one pixel, fades waves it cannot resolve
vec3 sea(vec2 p, int n, float footprint){
  float h = 0.0; vec2 g = vec2(0.0);
  for(int i=0;i<n;i++){
    vec4 w = uW1[i];
    float a = w.w * (1.0 - smoothstep(0.12, 0.5, footprint * w.z * 0.16));
    float x = dot(w.xy,p)*w.z - uW2[i].x*uTime + uW2[i].y;
    float e = exp(sin(x)-1.0), c = cos(x)*e;
    h += a*(e-0.4658);
    g += w.xy*(a*w.z*c);
    p -= w.xy*(w.w*c*0.55);
  }
  return vec3(h,g);
}`;

export const NOISE = /* glsl */`
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 h22(vec2 p){ float n=h21(p); return vec2(n,h21(p+n+17.17)); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p,int n){ float s=0.,a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<n;i++){ s+=a*vn(p); p=m*p+3.1; a*=.5; } return s; }`;

export const SKY = /* glsl */`
uniform vec3 uMoon;      // direction of the break in the clouds
uniform vec4 uBolt;      // xyz dir, w flash
uniform float uTime;
${NOISE}
vec3 sky(vec3 d, int oct){
  float y = max(d.y, 0.0);
  float mo = clamp(dot(normalize(d), uMoon), 0.0001, 1.0);
  float bo = max(dot(normalize(vec3(d.x,d.y*.6,d.z)), normalize(vec3(uBolt.x,uBolt.y*.6,uBolt.z))), 0.0001);
  // clear air behind the clouds
  vec3 col = mix(vec3(.060,.018,.100), vec3(.006,.005,.020), pow(y,.42));
  col += vec3(.60,.14,.52)*pow(mo,26.)*.40 + vec3(.95,.62,1.)*pow(mo,180.)*.9;
  // two cloud layers projected on a flat ceiling
  vec2 uv = d.xz/(y+.16);
  vec2 q = uv*.62 + vec2(uTime*.010,uTime*.004);
  vec2 w = vec2(fbm(q*1.3,4), fbm(q*1.3+7.7,4));
  float c = fbm(q*1.15 + w*1.9, oct);
  float c2 = fbm(q*2.6 - w*1.1 + 4.0, oct-1);
  float dens = smoothstep(.30,.74, c*.78 + c2*.30);
  float lit = clamp((c2 - c)*2.3 + .40 + (fbm(q*7.+w*3.,3)-.45)*.7, 0., 1.);
  vec3 cloud = mix(vec3(.0035,.0025,.0095), vec3(.040,.016,.070), lit*lit);
  cloud += vec3(.80,.13,.62)*pow(mo,12.)*pow(lit,3.)*.62;
  cloud += vec3(1.,.42,.85)*pow(mo,90.)*lit*lit*1.1;
  // lightning lights clouds from inside
  float fl = uBolt.w;
  cloud += vec3(.92,.42,1.)*fl*(pow(bo,60.)*2.6*(.15+lit*lit*1.6) + pow(bo,14.)*1.1*(.12+lit*lit*1.4) + pow(bo,4.)*.30*lit + .03*lit);
  col = mix(col, cloud, dens*.95);
  // rain haze on the horizon
  float hz = exp(-y*13.);
  vec3 haze = vec3(.026,.011,.046) + vec3(.40,.10,.36)*pow(mo,9.)*.5 + vec3(.9,.32,.85)*fl*pow(bo,10.)*.55;
  float curtain = .75+.5*vn(vec2(atan(d.x,d.z)*9., y*1.5 - uTime*.05));
  col = mix(col, haze*curtain, hz*.9);
  return col;
}`;

export const FSQ_V = /* glsl */`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

// equirect copy of the sky for reflections
export const SKY_RT_F = /* glsl */`${SKY}
varying vec2 vUv;
void main(){ float ph=(vUv.x-.5)*6.2831853, th=(vUv.y)*1.5707963;
  vec3 d=vec3(sin(ph)*cos(th), sin(th), cos(ph)*cos(th)); gl_FragColor=vec4(sky(d,5),1.); }`;

export const SKY_V = /* glsl */`varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`;
export const SKY_F = /* glsl */`${SKY} varying vec3 vD; void main(){ gl_FragColor=vec4(sky(normalize(vD),7),1.); }`;

// tileable: r fbm, g foam lace, b sparkle cells
export const TEX_F = /* glsl */`varying vec2 vUv;
float h(vec2 p,float s){ p=mod(p,s); p=fract((p+s*.37)*vec2(.1031,.1130)); float d=dot(p,p.yx+33.33); return fract((p.x+p.y+d*2.)*(p.x+d)*91.7); }
float v(vec2 p,float s){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i,s),h(i+vec2(1,0),s),f.x),mix(h(i+vec2(0,1),s),h(i+vec2(1,1),s),f.x),f.y);}
float F(vec2 u,float s){ float a=.5,r=0.; for(int i=0;i<6;i++){ r+=a*v(u*s,s); s*=2.; a*=.5;} return r; }
vec2 W(vec2 u,float s){ vec2 p=u*s,i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y); vec2 c=i+o; vec2 r=o+vec2(h(c,s),h(c+vec2(11.,5.),s))-f; float d=length(r); if(d<a){b=a;a=d;}else if(d<b)b=d; } return vec2(a,b); }
void main(){ vec2 u=vUv; vec2 w=vec2(F(u,6.),F(u+.37,6.))-.5; vec2 q=u+w*.10;
  vec2 a=W(q,9.), b=W(q+.21,21.), c=W(q+.63,47.);
  float lace=(1.-smoothstep(.0,.16,a.y-a.x))*.75+(1.-smoothstep(.0,.20,b.y-b.x))*.6+(1.-smoothstep(0.,.3,c.y-c.x))*.45;
  float sp=smoothstep(.16,.0,W(u,64.).x)*step(.55,h(floor(u*64.),64.));
  gl_FragColor=vec4(F(u,8.),clamp(lace*.75,0.,1.),sp,F(u+.5,24.)); }`;

export const OCEAN_V = /* glsl */`${WAVES}
uniform vec2 uC; varying vec3 vP; varying float vH;
void main(){ vec2 p=position.xz+uC; float r=length(position.xz);
  vec3 s=sea(p,${OCT_V},r*.010); vP=vec3(p.x,s.x,p.y); vH=s.x;
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;

export const OCEAN_F = /* glsl */`${WAVES}
varying vec3 vP; varying float vH;
uniform sampler2D tSky,tNoise,tTrail,tDeep; uniform vec2 uTC; uniform float uTH; uniform vec2 uRes; uniform float uPix;
uniform vec3 uMoon; uniform vec4 uBolt; uniform vec3 uBoat; uniform vec2 uFwd; uniform float uSpeed;
uniform vec3 uL[4]; uniform vec3 uLC[4]; uniform vec3 uHead; uniform vec3 uHeadDir;
uniform int uOct;
vec3 skyTex(vec3 d,float lod){ float th=asin(clamp(d.y,0.,1.)); return textureLod(tSky, vec2(atan(d.x,d.z)/6.2831853+.5, th/1.5707963), lod).rgb; }
void main(){
  vec3 toC=cameraPosition-vP; float dist=length(toC); vec3 V=toC/dist;
  float foot=dist*uPix/max(.12,abs(V.y));
  vec3 s=sea(vP.xz,uOct,foot);
  vec4 n1=texture2D(tNoise,vP.xz*.045+uTime*.004), n2=texture2D(tNoise,vP.xz*.16-uTime*.011), n3=texture2D(tNoise,vP.xz*.52+uTime*.02);
  float near=exp(-dist*.02);
  vec2 g=s.yz;
  // wake texture
  vec2 tuv=(vP.xz-uTC)/(2.*uTH)+.5; vec4 tr=vec4(0.);
  if(all(greaterThan(tuv,vec2(.002)))&&all(lessThan(tuv,vec2(.998)))) tr=texture2D(tTrail,tuv+(n2.ra-.5)*.004);
  g += (vec2(n3.r,n3.a)-.5)*(.22*near+tr.r*1.3);
  vec3 N=normalize(vec3(-g.x,1.,-g.y));
  if(dot(N,V)<.02) N=normalize(N+V*(.02-dot(N,V)));
  float nv=clamp(dot(N,V),0.,1.);
  float F=.02+.98*pow(1.-nv,5.); F*=mix(1.,.62,smoothstep(40.,900.,dist));
  vec3 R=reflect(-V,N); R.y=abs(R.y);
  float rough=smoothstep(8.,600.,dist);
  vec3 refl=skyTex(normalize(R),1.+rough*3.2);
  // body: light passing through thin crests
  float crest=smoothstep(-.6,3.4,vH);
  float steep=length(s.yz);
  float back=pow(max(dot(-V,normalize(vec3(uMoon.x,.15,uMoon.z))),0.),3.);
  float thr=crest*smoothstep(.12,.75,steep);
  vec3 body=vec3(.0025,.0055,.018)+vec3(.010,.032,.066)*crest*crest;
  body+=vec3(.06,.10,.34)*thr*(.16+.85*back);
  float bl=max(dot(-V,normalize(vec3(uBolt.x,.1,uBolt.z))),0.);
  body+=vec3(.40,.16,.62)*thr*uBolt.w*(.10+bl*bl*.8);
  // creature light from below
  vec2 suv=gl_FragCoord.xy/uRes; vec2 dq=suv+s.yz*vec2(.022,.030)/(1.+dist*.03); vec2 px=2.2/uRes; vec3 deep=(texture2D(tDeep,dq).rgb*2.+texture2D(tDeep,dq+vec2(px.x,0.)).rgb+texture2D(tDeep,dq-vec2(px.x,0.)).rgb+texture2D(tDeep,dq+vec2(0.,px.y)).rgb+texture2D(tDeep,dq-vec2(0.,px.y)).rgb)/6.;
  body+=deep*smoothstep(.06,.42,V.y)*.8;
  vec3 col=mix(body,refl,F);
  // moon break + lightning glitter
  vec3 H=normalize(V+uMoon); col+=vec3(.95,.55,1.)*pow(max(dot(N,H),0.),mix(260.,60.,rough))*.35;
  vec3 Lb=normalize(vec3(uBolt.x,uBolt.y*.5+.05,uBolt.z)); H=normalize(V+Lb);
  col+=vec3(1.,.45,.95)*uBolt.w*(pow(max(dot(N,H),0.),90.)*1.3+pow(max(dot(N,H),0.),12.)*.10);
  // lamps on the boat
  for(int i=0;i<4;i++){ vec3 L=uL[i]-vP; float d2=dot(L,L); L/=sqrt(d2); vec3 h=normalize(L+V);
    col+=uLC[i]*(pow(max(dot(N,h),0.),70.)*4.5+max(dot(N,L),0.)*.05)/(1.+d2*.2); }
  { vec3 L=vP-uHead; float d=length(L); L/=d; float cone=smoothstep(.90,.985,dot(L,uHeadDir)); vec3 h=normalize(-L+V);
    col+=vec3(.80,.78,1.)*cone*(.012+pow(max(dot(N,h),0.),40.)*1.6+max(dot(N,-L),0.)*.12)*22./(6.+d*d*.05); }
  // foam on breaking crests, torn along the wind
  float tear=texture2D(tNoise,vec2(dot(vP.xz,vec2(.8,.6))*.018,dot(vP.xz,vec2(-.6,.8))*.07)+uTime*.003).r;
  float brk=smoothstep(.50,1.12,steep*.66+vH*.20+(n1.r-.5)*1.1+(tear-.5)*.9);
  float lace=mix(n2.g,n1.g,.45); lace=mix(lace,.45,smoothstep(60.,500.,dist));
  float foam=brk*smoothstep(.95-brk*.9,1.15-brk*.5,lace+.35*n3.r)*.9;
  vec3 amb=vec3(.105,.085,.175)+vec3(.9,.45,.95)*uBolt.w*.30+vec3(.30,.14,.34)*back;
  col=mix(col,amb,foam);
  // living light: every disturbance of the water ignites it
  vec3 cy=vec3(.005,.42,.95), vi=vec3(.42,.05,.90), wh=vec3(.40,.90,1.);
  float glow=tr.r; vec4 n4=texture2D(tNoise,vP.xz*vec2(.31,.27)+(n2.ra-.5)*.16+uTime*.006); float cl=smoothstep(.32,.72,n2.r*.6+n4.a*.45); float tex=.05+cl*(.22+1.1*n4.g*n4.g*(.3+n3.r))+.38*pow(n3.r,2.)*cl;
  float e=glow*tex;
  vec3 bio=mix(vi*.85,cy,smoothstep(.10,.62,glow))*e*1.15+wh*pow(clamp(e,0.,1.3),4.)*.45;
  bio+=mix(vi,cy,.5)*tr.b*(.04+cl*(.25+n4.g*.55+n3.r*.5))*.85;
  float spark=n3.b*n1.r*(tr.r*1.2+brk*.4+tr.b*.9)*near*1.5; bio+=wh*spark;
  bio+=mix(cy,vi,.35)*brk*(.08+lace*.55)*.42*(1.-smoothstep(80.,420.,dist)*.75);
  // water squeezed along the hull
  vec2 rel=vP.xz-uBoat.xz; vec2 lo=vec2(dot(rel,vec2(uFwd.y,-uFwd.x)),dot(rel,uFwd));
  float hb=1.75*pow(max(0.,1.-pow(clamp((lo.y+5.)/10.6,0.,1.),2.6)),.62);
  float sd=max(abs(lo.x)-hb,abs(lo.y-.2)-5.4);
  float ring=exp(-max(sd,0.)*1.25)*(.18+.9*uSpeed);
  bio+=mix(cy,wh,.35)*ring*(.06+cl*(.15+n4.g*n4.g*.9))*1.1;
  col=col*(1.-.5*clamp(e,0.,1.))+bio;
  // air
  float fog=1.-exp(-pow(dist*.00155,1.35)); vec3 hz=skyTex(normalize(vec3(-V.x,.015,-V.z)),3.);
  col=mix(col,hz,fog);
  gl_FragColor=vec4(clamp(col,0.,40.),1.);
}`;

export const TRAIL_V = /* glsl */`attribute vec4 aD; uniform vec2 uTC; uniform float uTH; varying vec4 vD; void main(){ vD=aD; gl_Position=vec4((position.xz-uTC)/uTH,0.,1.); }`;
export const TRAIL_F = /* glsl */`varying vec4 vD; // side, age, power, width
void main(){ float s=abs(vD.x), a=vD.y, p=vD.z;
  float core=exp(-s*s*vD.w*vD.w*.20)*exp(-a*.16);
  float body=(1.-smoothstep(.55,1.,s))*exp(-a*.22)*.42;
  float arm=exp(-pow((s-.86)/.085,2.))*exp(-a*.13)*smoothstep(0.,.5,a);
  float fade=smoothstep(26.,16.,a);
  gl_FragColor=vec4((core+body)*p*fade, core*p, arm*p*fade, 1.); }`;

export const WHALE_V = /* glsl */`uniform float uSw; varying vec3 vN,vW; varying vec3 vL; varying vec2 vU;
void main(){ vec3 p=position; float k=(14.-p.z)/28.; float b=sin(uSw-k*3.2)*k*k*2.3; p.y+=b; p.y+=abs(p.x)*abs(p.x)*.03*sin(uSw-1.2);
  vL=position; vU=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
export const WHALE_F = /* glsl */`varying vec3 vN,vW,vL; varying vec2 vU; uniform float uTime,uFade; ${NOISE}
void main(){ vec3 V=normalize(cameraPosition-vW); float rim=pow(clamp(1.-abs(dot(normalize(vN),V)),0.,1.),2.2);
  float top=smoothstep(-.2,.9,normalize(vN).y);
  ${WHALE_F_BODY}
 float pulse=.6+.4*sin(uTime*1.3-ln*.42); vec3 cy=vec3(.04,.62,1.),vi=vec3(.60,.12,1.); vec3 base=mix(cy,vi,smoothstep(8.,-11.,ln));
 vec3 col=base*(rim*.50+.020+.055*top*patch_)+mix(vec3(.45,.92,1.),base,.35)*(d1*(.45+pulse)+d2)*1.15*(.35+.65*top)+base*line*pulse*.8;
 float d=max(0.,-vW.y); gl_FragColor=vec4(col*exp(-d*.085)*uFade,1.); }`;

export const SPRAY_V = /* glsl */`attribute vec4 aV; attribute vec4 aS; // vel+birth , size life glow seed
uniform float uTime,uPx; uniform vec3 uWind; varying vec3 vC;
void main(){ float a=uTime-aV.w; float life=aS.y; float k=a/life; vec3 p=position;
  float dr=mix(.55,2.4,step(.4,aS.x)); float q=(1.-exp(-dr*a))/dr; p+=aV.xyz*q+uWind*(a-q)*.8; p.y-=4.9*a*a*mix(1.,.16,step(.4,aS.x));
  vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; float big=step(.4,aS.x);
  gl_PointSize=min(260.,uPx*aS.x*(1.+k*2.4*big)/max(.5,-m.z)); if(a<0.||k>1.||-m.z<.6) { gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; }
  float f=(1.-k)*smoothstep(0.,.06,k); vC=vec3(f,aS.z,big); }`;
export const SPRAY_F = /* glsl */`varying vec3 vC; uniform vec4 uBolt; void main(){ vec2 c=gl_PointCoord-.5; float d=length(c)*2.; float s=vC.z>.5?pow(max(0.,1.-d),1.7):smoothstep(1.,.1,d);
  vec3 col=mix(vec3(.42,.34,.62),vec3(.12,.66,1.),vC.y)+vec3(.8,.4,.8)*uBolt.w*.4; float al=s*vC.x*(vC.z>.5?.10:.85); gl_FragColor=vec4(col*al*(vC.z>.5?1.:1.4),al*.55); }`;

export const RAIN_V = /* glsl */`attribute vec3 aR; uniform float uTime; uniform vec3 uWind,uHead,uHeadDir; varying vec3 vA;
void main(){ vec3 box=vec3(46.,26.,46.); vec3 vel=vec3(uWind.x*1.1,-19.-aR.x*6.,uWind.z*1.1);
  vec3 p=aR*box+vel*uTime; p=mod(p-cameraPosition+box*.5,box)-box*.5+cameraPosition; vec3 c=p; float z0=-(viewMatrix*vec4(p,1.)).z; vec3 sd=normalize(cross(vel,cameraPosition-p)); p+=vel*position.y*(.020+.016*aR.y)+sd*position.x*(.006+.0011*z0);
  vec4 m=viewMatrix*vec4(p,1.); float z=-m.z; float a=smoothstep(1.2,5.,z)*smoothstep(24.,10.,z)*(.45+.9*aR.z*aR.z); vec3 l=c-uHead; float d=length(l); float b=smoothstep(.90,.985,dot(l/d,uHeadDir))*14./(6.+d*d*.15); vA=vec3(a,position.x*2.,b); gl_Position=projectionMatrix*m; }`;
export const RAIN_F = /* glsl */`varying vec3 vA; uniform vec4 uBolt; void main(){ gl_FragColor=vec4(vec3(.30,.27,.46)+vec3(1.,.6,1.)*uBolt.w*1.2+vec3(.8,.8,1.)*vA.z*2.,vA.x*(1.-vA.y*vA.y)*.17); }`;

export const BOLT_V = /* glsl */`attribute vec4 aE; attribute vec2 aW; varying vec4 vE; varying vec2 vW2; void main(){ vE=aE; vW2=aW; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
// aE: side, distance along the channel 0..1, brightness, branch depth. aW: half width in metres, kind
export const BOLT_F = /* glsl */`varying vec4 vE; varying vec2 vW2; uniform float uA,uF; float h(float x){ return fract(sin(x*91.7)*4375.5); } float n(float x){ float i=floor(x),f=fract(x); return mix(h(i),h(i+1.),f*f*(3.-2.*f)); }
void main(){ float x=abs(vE.x)*vW2.x, edge=pow(1.-vE.x*vE.x,2.); vec3 c;
 if(vW2.y>.5){ c=vec3(1.,.40,.95)*edge*uF*.5*pow(sin(vE.y*3.14159),2.); }
 else { float s=vE.y,d=vE.w,b=vE.z; float lead=uA/.08; float grow=smoothstep(lead,lead-.05,s); float tip=exp(-pow((s-lead)*26.,2.));
  float I=lead<1.?grow*.16+tip*.9:uF*(d<.5?1.:exp(-(uA-.08)*(2.5+d*3.)))+(d<.5?exp(-(uA-.08)*3.2)*.16*smoothstep(.35,.75,n(s*70.)):0.);
  float sg=.50+.85*b; float core=exp(-x*x/(sg*sg)); float halo=.085/(1.+x*x*.045)+.030/(1.+x*x*.004); c=(vec3(13.,11.,14.)*core*b+vec3(5.2,1.5,6.6)*halo*edge*b*(1.+b))*I*(.8+.4*n(s*40.+3.)); }
 gl_FragColor=vec4(c,1.); }`;

export const GRADE_F = /* glsl */`uniform sampler2D tDiffuse; uniform float uTime; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){ vec2 c=vUv-.5; float r=dot(c,c); vec3 col; col.r=texture2D(tDiffuse,vUv+c*r*.010).r; col.g=texture2D(tDiffuse,vUv).g; col.b=texture2D(tDiffuse,vUv-c*r*.010).b;
  col*=1.-r*.85; float l=dot(col,vec3(.2126,.7152,.0722)); col=mix(vec3(l),col,1.10); col=pow(max(col,0.),vec3(1.06));
  col+=(h(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.018; gl_FragColor=vec4(col,1.); }`;

export const CLEAN_F = /* glsl */`uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c=texture2D(tDiffuse,vUv); bool ok=c.r>=0.&&c.g>=0.&&c.b>=0.&&c.r<1e3&&c.g<1e3&&c.b<1e3; gl_FragColor=ok?vec4(min(c.rgb,vec3(30.)),1.):vec4(0.,0.,0.,1.); }`;
