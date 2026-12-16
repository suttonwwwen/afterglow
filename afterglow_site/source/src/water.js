import { SEA_GLSL, L1, L2, CHOP2 } from './ocean.js';
const C2 = CHOP2.toFixed(2);
// water pushed aside by the hull: two ridges running aft from the bow, a hollow and a hump behind the stern
const HULL = /* glsl */`
float hbeam(float z){ return 1.72*pow(max(0.,1.-pow(clamp((z+5.)/10.3,0.,1.),2.6)),.62); }
float bowRidge(vec2 lo){ float a=5.1-lo.y,d=abs(lo.x)-hbeam(lo.y); float q=(d-.10-max(a,0.)*.23)/(.26+max(a,0.)*.085); return exp(-q*q)*smoothstep(-.3,1.6,a)*exp(-max(a,0.)*.10); }
float pushed(vec2 lo){ float x2=lo.x*lo.x; return bowRidge(lo)*.80-exp(-pow(lo.y+7.2,2.)*.20)*exp(-x2*.42)*.50+exp(-pow(lo.y+10.8,2.)*.14)*exp(-x2*.5)*.42; }`;
export const FQ_V = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

// persistent foam in a world-space window that follows the boat
export const FOAM_F = /* glsl */`${SEA_GLSL}
varying vec2 vUv; uniform sampler2D tPrev; uniform vec2 uFC,uFCp; uniform float uFH,uDt; uniform vec2 uDrift; uniform vec4 uSp[2];
void main(){ vec2 w=uFC+(vUv-.5)*2.*uFH; vec3 D,J; vec2 S; vec2 q=w;
 for(int k=0;k<2;k++){ big(q,.1,D,S,J); q=w-D.xz; } big(q,.1,D,S,J);
 vec4 b=textureLod(tB1,q/${L1}.,0.); float xz=textureLod(tA1,q/${L1}.,0.).w; J+=vec3(b.zw,xz)*${C2};
 float j=(1.+J.x)*(1.+J.y)-J.z*J.z; float cur=smoothstep(.66,.12,j)*smoothstep(-.6,1.2,D.y);
 for(int i=0;i<2;i++){ float r=length(w-uSp[i].xy)/uSp[i].z; cur=max(cur,uSp[i].w*smoothstep(1.,.25,r)); }
 vec2 pu=(w-uDrift*uDt-uFCp)/(2.*uFH)+.5; vec2 e=vec2(1./1024.,0.); vec4 p=vec4(0.);
 if(all(greaterThan(pu,vec2(.001)))&&all(lessThan(pu,vec2(.999)))) p=texture2D(tPrev,pu)*.92+(texture2D(tPrev,pu+e)+texture2D(tPrev,pu-e)+texture2D(tPrev,pu+e.yx)+texture2D(tPrev,pu-e.yx))*.02;
 gl_FragColor=vec4(max(p.r*exp(-uDt*.22)-uDt*.012,cur),max(p.g*exp(-uDt*1.5),cur),0.,1.); }`;

export const OCEAN_V = /* glsl */`${SEA_GLSL}
${HULL}
uniform vec2 uC; uniform vec3 uBoat; uniform vec2 uFwd; uniform float uPush; uniform mat4 uBM; varying vec3 vP; varying vec2 vQ; varying float vH;
void main(){ vec2 p=position.xz+uC; float r=length(position.xz); vec3 D,J; vec2 S; big(p,r*.010,D,S,J);
 float l=max(0.,log2(r*.010*256./${L1}.+1e-4)); vec3 d=textureLod(tA1,p/${L1}.,l).xyz; d.xz*=${C2};
 vec3 w=vec3(p.x,0.,p.y)+D; vec2 q=w.xz-uBoat.xz; vec2 lm=vec2(dot(q,vec2(uFwd.y,-uFwd.x)),dot(q,uFwd)); float fl=smoothstep(.75,1.6,length(lm/vec2(2.6,6.8)));
 w+=d*mix(.35,1.,fl); if(dot(lm,lm)<900.) w.y+=pushed(lm)*uPush;
 { float sd=max(abs(lm.x)-hbeam(lm.y),abs(lm.y-.15)-5.15); float s=clamp((lm.y+5.)/10.3,0.,1.); float top=(uBM*vec4(clamp(lm.x,-1.7,1.7),.95+.62*s*s-.30,clamp(lm.y,-5.,5.3),1.)).y; float over=w.y-top; w.y-=max(0.,over+.12)*exp(-max(sd,0.)*.75); } vP=w; vQ=p; vH=D.y+d.y; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;

export const OCEAN_F = /* glsl */`${SEA_GLSL}
varying vec3 vP; varying vec2 vQ; varying float vH;
uniform sampler2D tSky,tNoise,tTrail,tDeep,tFoam,tRefl; uniform vec2 uTC,uFC; uniform float uTH,uFH; uniform vec2 uRes; uniform float uPix;
uniform vec3 uMoon; uniform vec4 uBolt; uniform vec3 uBoat; uniform vec2 uFwd; uniform float uSpeed;
uniform vec3 uL[4]; uniform vec3 uLC[4]; uniform vec3 uHead,uHeadDir; uniform mat4 uBInv; uniform float uPush; ${HULL}
float hh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 skyTex(vec3 d,float lod){ float th=asin(clamp(d.y,0.,1.)); return textureLod(tSky,vec2(atan(d.x,d.z)/6.2831853+.5,th/1.5707963),lod).rgb; }
vec2 drops(vec2 p){ vec2 g=vec2(0.); for(int l=0;l<2;l++){ vec2 q=p*(l==0?1.5:2.3)+float(l)*9.; vec2 c=floor(q); float r=hh(c+3.1); float t=fract(uTime*1.5+r); vec2 o=vec2(hh(c+floor(uTime*1.5+r)),hh(c.yx+floor(uTime*1.5+r)+7.))*.5+.25; vec2 d=q-c-o; float L=length(d); float w=sin((L-t*.42)*46.)*exp(-pow((L-t*.42)*11.,2.))*(1.-t); g+=d/(L+.001)*w; } return g; }
void main(){
 { vec3 l=(uBInv*vec4(vP,1.)).xyz; float b=mix(1.38,1.70,clamp((l.y+.12)/1.07,0.,1.))*pow(max(0.,1.-pow(clamp((l.z+5.)/10.4,0.,1.),2.6)),.62); if(abs(l.x)<b&&l.z>-4.95&&l.y>-.05&&l.y<2.) discard; }
 vec3 toC=cameraPosition-vP; float dist=length(toC); vec3 V=toC/dist; float foot=dist*uPix/max(.14,abs(V.y));
 vec3 D,J; vec2 S; big(vQ,foot,D,S,J);
 vec4 b1=texture2D(tB1,vQ/${L1}.), b2=texture2D(tB2,vQ/${L2}); float x1=texture2D(tA1,vQ/${L1}.).w, x2=texture2D(tA2,vQ/${L2}).w;
 vec2 rel=vP.xz-uBoat.xz; vec2 lo=vec2(dot(rel,vec2(uFwd.y,-uFwd.x)),dot(rel,uFwd));
 vec2 tuv=(vP.xz-uTC)/(2.*uTH)+.5; vec4 tr=vec4(0.); vec4 n2=texture2D(tNoise,vP.xz*.16-uTime*.011), n3=texture2D(tNoise,vP.xz*.52+uTime*.02), n1=texture2D(tNoise,vP.xz*.045+uTime*.004);
 if(all(greaterThan(tuv,vec2(.002)))&&all(lessThan(tuv,vec2(.998)))) tr=texture2D(tTrail,tuv+(n2.ra-.5)*.004);
 float rdg=0.; if(dot(lo,lo)<900.){ const float e=.10; float p0=pushed(lo); vec2 gp=vec2(pushed(lo+vec2(e,0.))-p0,pushed(lo+vec2(0.,e))-p0)/e*uPush; S+=gp.x*vec2(uFwd.y,-uFwd.x)+gp.y*uFwd; rdg=bowRidge(lo)*uPush; }
 vec2 Sb=S; S+=b1.xy+b2.xy; J+=(vec3(b1.zw,x1)+vec3(b2.zw,x2))*${C2};
 float near=exp(-dist*.022);
 S+=(vec2(n3.r,n3.a)-.5)*tr.r*1.5; if(dist<32.) S+=drops(vP.xz)*.26*smoothstep(32.,8.,dist);
 float Jc=(1.+J.x)*(1.+J.y)-J.z*J.z;
 vec3 N=normalize(vec3(-(S.x*(1.+J.y)-S.y*J.z),max(Jc,.25),-(S.y*(1.+J.x)-S.x*J.z)));
 float nvr=dot(N,V); if(nvr<.04) N=normalize(N+V*(.04-nvr));
 float nv=clamp(dot(N,V),0.,1.); float far=smoothstep(12.,700.,dist);
 float F=.02+.98*pow(1.-nv,5.); F*=mix(1.,.55,far); // rough seas mirror less at the horizon
 vec3 R=reflect(-V,N); R.y=abs(R.y)+far*.06; vec3 refl=skyTex(normalize(R),.6+far*3.4);
 vec2 suv=gl_FragCoord.xy/uRes;
 { vec2 sl=Sb+b1.xy*.55+b2.xy*.12; vec3 dn=(viewMatrix*vec4(normalize(vec3(-sl.x,1.,-sl.y))-vec3(0.,1.,0.),0.)).xyz; vec2 o=vec2(dn.x*.9,-abs(dn.y)*.35+dn.y*.5)*(1.6/(dist*.35+2.)); vec4 rb=vec4(0.); for(int i=-2;i<=2;i++) rb+=textureLod(tRefl,vec2(1.-suv.x-o.x,suv.y+o.y+float(i)*.0060*(1.+20./dist)),2.2); rb/=5.; rb*=1.-smoothstep(.10,.34,length(o)); refl=refl*(1.-rb.a)+rb.rgb; }
 // light scattered inside the wave
 float H=max(0.,vH+.8); vec3 ml=normalize(vec3(uMoon.x,.12,uMoon.z)); float k1=H*pow(clamp(dot(ml,-V),0.,1.),3.)*pow(clamp(.5-.5*dot(ml,N),0.,1.),2.);
 vec3 bd=normalize(vec3(uBolt.x,.1,uBolt.z)); float k2=H*pow(clamp(dot(bd,-V),0.,1.),2.)*pow(clamp(.5-.5*dot(bd,N),0.,1.),2.);
 vec3 body=vec3(.0020,.0075,.0205)+vec3(.004,.016,.034)*H*.38*nv+vec3(.10,.085,.34)*k1*.62+vec3(.42,.13,.60)*k2*uBolt.w*.75;
 vec2 sq=Sb+b1.xy*.25; sq/=1.+length(sq)*1.6; vec2 dq=suv+sq*vec2(.020,.028)/(1.+dist*.03); body+=(textureLod(tDeep,dq,1.).rgb*.6+textureLod(tDeep,dq,3.).rgb*.4)*smoothstep(.06,.42,V.y);
 vec3 col=mix(body,refl,F);
 float sh=mix(420.,46.,far); vec3 h=normalize(V+uMoon); col+=vec3(1.,.52,.95)*pow(clamp(dot(N,h),0.,1.),sh)*(.9+near);
 vec3 Lb=normalize(vec3(uBolt.x,uBolt.y*.5+.05,uBolt.z)); h=normalize(V+Lb); float bh=clamp(dot(N,h),0.,1.); col+=vec3(1.,.45,.95)*uBolt.w*(pow(bh,160.)*2.4+pow(bh,14.)*.07);
 vec3 lit=vec3(0.);
 for(int i=0;i<4;i++){ vec3 L=uL[i]-vP; float d2=dot(L,L); L/=sqrt(d2); h=normalize(L+V); float at=1./(1.+d2*.2); col+=uLC[i]*pow(clamp(dot(N,h),0.,1.),120.)*5.*at; lit+=uLC[i]*clamp(dot(N,L)*.6+.4,0.,1.)*at; }
 { vec3 L=vP-uHead; float d=length(L); L/=d; float cone=smoothstep(.93,.992,dot(L,uHeadDir)); h=normalize(-L+V); float at=30./(8.+d*d*.035); col+=vec3(.80,.80,1.)*cone*at*(pow(clamp(dot(N,h),0.,1.),46.)*1.6+vec3(.006,.019,.030)*(.5+max(dot(N,-L),0.)*2.2)); lit+=vec3(.75,.76,1.)*cone*at*(max(dot(N,-L),0.)*.5+.06); }
 col+=lit*vec3(.012,.03,.05);
 // foam
 vec2 fuv=(vP.xz-uFC)/(2.*uFH)+.5; float inw=smoothstep(.5,.44,max(abs(fuv.x-.5),abs(fuv.y-.5))); vec2 fo=texture2D(tFoam,fuv).rg*inw; float inst=smoothstep(.62,.10,Jc)*smoothstep(-.6,1.2,vH); fo=max(fo,vec2(inst*mix(.9,1.,inw)));
 vec4 n4=texture2D(tNoise,vP.xz*vec2(.31,.27)+(n2.ra-.5)*.16+uTime*.006), n5=texture2D(tNoise,vP.xz*1.37+(n3.ra-.5)*.1);
 float lace=n2.g*.34+n4.g*.36+n5.g*.24+n3.r*.30+n1.r*.16-.06; lace=mix(lace,.5+.3*(n2.r-.5),smoothstep(50.,260.,dist)); vec3 bl=(uBInv*vec4(vP,1.)).xyz; float bs=clamp((bl.z+5.)/10.3,0.,1.); float touch=smoothstep(-.45,.15,bl.y+.78-1.35*pow(bs,5.)); float hb=hbeam(lo.y); float sd=max(abs(lo.x)-hb,abs(lo.y-.2)-5.4); float lip=exp(-max(sd,0.)*3.2)*touch;
 float fa=clamp(fo.r*.80+fo.g*.45+tr.g*.5+lip*(.45+.6*uSpeed)+smoothstep(.25,.8,rdg)*.72,0.,1.25);
 float foam=smoothstep(1.02-fa,1.30-fa*.85,lace); foam*=.94; float thin=smoothstep(.95-fa,1.5-fa,lace)*.25; foam=max(foam,thin*min(1.,fa*2.));
 vec3 fl=vec3(.052,.040,.092)*(.6+.4*N.y)+vec3(.20,.085,.20)*clamp(dot(N,uMoon)*.7+.3,0.,1.)+vec3(.95,.45,.95)*uBolt.w*(.10+.34*clamp(dot(N,Lb),0.,1.))+lit*.55; fl*=.72+.5*n5.r;
 col=mix(col,fl,foam);
 // living light
 vec3 cy=vec3(.005,.42,.95),vi=vec3(.42,.05,.90),wh=vec3(.40,.90,1.); float cl=smoothstep(.32,.72,n2.r*.6+n4.a*.45);
 float tex=.05+cl*(.20+1.0*n4.g*n4.g*(.3+n3.r)+.7*n5.g*n5.g*near)+.34*pow(n3.r,2.)*cl; float e=tr.r*tex;
 vec3 bio=mix(vi*.85,cy,smoothstep(.10,.62,tr.r))*e*1.2+wh*pow(clamp(e,0.,1.3),4.)*.6; bio+=mix(vi,cy,.5)*tr.b*(.04+cl*(.25+n4.g*.55+n3.r*.5))*.85;
 bio+=mix(cy,vi,.30)*(fo.g*.55+fo.r*.12+rdg*.5)*(.10+foam*.75+cl*.2)*.62*(1.-smoothstep(90.,480.,dist)*.8);
 bio+=wh*n5.b*n1.r*(tr.r*1.4+fo.g+tr.b)*near*1.6;
 float ring=touch*exp(-max(sd,0.)*1.5)*(.22+1.*uSpeed); bio+=mix(cy,wh,.35)*ring*(.05+cl*(.15+n4.g*n4.g*.9)+n5.g*.35)*1.05;
 col=col*(1.-.45*clamp(e,0.,1.))*mix(1.,.45,exp(-max(sd,0.)*1.6))+bio;
 float fog=1.-exp(-pow(dist*.0017,1.3)); vec3 hz=skyTex(normalize(vec3(-V.x,.015,-V.z)),3.); col=mix(col,hz,fog);
 gl_FragColor=vec4(clamp(col,0.,40.),1.);
}`;

// splash sprites, four variants in one sheet
export const SPR_F = /* glsl */`varying vec2 vUv; float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float v(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float F(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*v(p); p=p*2.03+7.; a*=.5; } return s; }
void main(){ vec2 g=vUv*2.; vec2 id=floor(g),u=fract(g)-.5; float s=id.x+id.y*2.; float r=length(u)*2.; float a=atan(u.y,u.x);
 vec2 wq=u+vec2(F(u*5.+s*7.),F(u*5.+s*7.+3.))*.16-.08; float st=0.,am=.55,fx=9.; for(int k=0;k<4;k++){ float n=v(vec2(wq.x*fx+s*31.,wq.y*fx*.17+s*5.)); st+=am*pow(1.-abs(2.*n-1.),2.2); fx*=2.1; am*=.55; }
 float f=F(u*5.+s*13.); float env=smoothstep(.5,.12,abs(u.x)+.10*f)*smoothstep(-.5,-.28,u.y)*smoothstep(.5,-.05,u.y+.22*(f-.5)); float body=env;
 float dots=0.; for(int k=0;k<3;k++){ vec2 c=u*vec2(24.+float(k)*19.,15.+float(k)*12.)+s*3.; vec2 i=floor(c); vec2 o=vec2(h(i),h(i+4.))*.6+.2; float z=.10+.22*h(i+9.); dots=max(dots,smoothstep(z,z*.3,length(fract(c)-o))*step(h(i+2.),smoothstep(1.,.1,r)*.34)); }
 float m=clamp(env*(st*1.15+f*.35-.18),0.,1.); body=smoothstep(1.,.0,r)*smoothstep(.15,.75,F(u*4.+s*9.+3.));
 gl_FragColor=vec4(m,dots,body,1.); }`;

export const SPRAY_V = /* glsl */`attribute vec3 aP; attribute vec4 aV; attribute vec4 aS; uniform float uTime; uniform vec3 uWind; uniform mat4 uBInv; varying vec2 vU; varying vec4 vC; varying vec3 vW;
void main(){ float a=uTime-aV.w, life=aS.y, k=a/life; float ty=aS.w; float seed=fract(aV.w*7.31+aP.x*3.7);
 if(a<0.||k>1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
 float dr=ty<.5?.30:ty<1.5?.55:2.2, gr=ty<.5?9.6:ty<1.5?9.2:.5; float q=(1.-exp(-dr*a))/dr; vec3 p=aP+aV.xyz*q+uWind*(a-q)*(ty<.5?.35:1.)-vec3(0.,.5*gr*a*a,0.); vec3 vel=aV.xyz*exp(-dr*a)+uWind*(1.-exp(-dr*a))-vec3(0.,gr*a,0.);
 vec3 bl=(uBInv*vec4(p,1.)).xyz; float bw=1.72*pow(max(0.,1.-pow(clamp((bl.z+5.)/10.3,0.,1.),2.6)),.62)+(ty<.5?.02:aS.x*.45);
 vec4 m=viewMatrix*vec4(p,1.); if((ty<1.5&&abs(bl.x)<bw&&bl.z>-5.&&bl.z<5.3&&bl.y<1.1)||(ty>.5&&abs(bl.x)<1.6&&bl.z>-5.&&bl.z<2.5&&bl.y<3.)) { gl_Position=vec4(2.,2.,2.,1.); return; } vec2 c=position.xy; float s=aS.x;
 if(ty<.5){ vec3 vv=(viewMatrix*vec4(vel,0.)).xyz; vec2 d=normalize(vv.xy+1e-4); float l=s+length(vv.xy)*.014; m.xy+=d*c.y*l*2.+vec2(-d.y,d.x)*c.x*s*2.; vU=c+.5; }
 else if(ty<1.5){ vec3 vv=(viewMatrix*vec4(vel,0.)).xyz; float sp=length(vv.xy); vec2 d=vv.xy/(sp+1e-3); float g=s*(.5+1.2*sqrt(k)); m.xy+=d*c.y*g*(1.5+sp*.26)+vec2(-d.y,d.x)*c.x*g*1.5; vec2 cell=vec2(mod(floor(seed*4.),2.),floor(seed*2.)); vU=(vec2(seed>.5?c.x:-c.x,c.y)+.5+cell)*.5; }
 else { float an=seed*6.28+a*(seed-.5)*.8; float g=s*(.6+2.6*k); c=mat2(cos(an),sin(an),-sin(an),cos(an))*c; m.xy+=c*g*2.; vec2 cell=vec2(mod(floor(seed*4.),2.),floor(seed*2.)); vU=(position.xy+.5+cell)*.5; }
 vC=vec4(k,aS.z,ty,(ty<.5?smoothstep(1.,3.,-m.z):smoothstep(2.,7.,-m.z))); vW=p; gl_Position=projectionMatrix*m; if(ty>.5){ vec4 c2=projectionMatrix*vec4(m.xy,min(m.z+s*(ty<1.5?1.2:2.2),-.4),1.); gl_Position.z=c2.z/c2.w*gl_Position.w; } }`;
export const SPRAY_F = /* glsl */`uniform sampler2D tSpr; uniform vec4 uBolt; uniform vec3 uL[4]; uniform vec3 uLC[4]; uniform vec3 uHead,uHeadDir; varying vec2 vU; varying vec4 vC; varying vec3 vW;
void main(){ float k=vC.x,a,sh=.75; vec4 t=texture2D(tSpr,vU);
 if(vC.z<.5){ vec2 c=(vU-.5)*2.; a=smoothstep(1.,.15,length(c))*(1.-k*k)*.85; sh=1.15; }
 else if(vC.z<1.5){ float th=mix(.10,.62,k); a=smoothstep(th,th+.42,t.r)*.60+t.g*.8*smoothstep(1.,.4,k); a*=smoothstep(0.,.05,k)*(1.-k*k); sh=.30+.95*t.r*t.r+clamp((t.r-texture2D(tSpr,vU+vec2(.010,-.016)).r)*2.6,-.25,.7)+t.g*.5; }
 else { a=t.b*.085*smoothstep(0.,.18,k)*(1.-k)*(1.-k); sh=.7; }
 vec3 l=vec3(.075,.070,.145)+vec3(.95,.45,.95)*uBolt.w*.38; for(int i=0;i<4;i++){ vec3 d=uL[i]-vW; l+=uLC[i]*.34/(1.+dot(d,d)*.16); } { vec3 d=vW-uHead; float q=length(d); d/=q; l+=vec3(.8,.82,1.)*smoothstep(.93,.99,dot(d,uHeadDir))*9./(8.+q*q*.1); }
 l+=vec3(.015,.36,.72)*vC.y*exp(-k*2.)*.8; a*=vC.w; gl_FragColor=vec4(l*sh*a,a*.9); }`;

export const WHALE_F_BODY = /* glsl */`
 float ln=vL.z; float u=vU.x; vec2 c=vec2(ln*2.6,u*64.); vec2 id=floor(c); vec2 f=fract(c)-.5; f+=(h22(id)-.5)*.62; float r=h21(id+3.); float patch_=fbm(vec2(ln*.42,u*11.)+3.,4); float sz=mix(.10,.30,r*r); float d1=exp(-dot(f,f)/(sz*sz)*1.6)*step(.50-patch_*.32,r);
 vec2 c2=vec2(ln*6.5,u*150.); vec2 i2=floor(c2); vec2 f2=fract(c2)-.5+(h22(i2)-.5)*.6; float d2=exp(-dot(f2,f2)*26.)*step(.66-patch_*.3,h21(i2+8.))*.45;
 float line=0.; for(int i=-1;i<=1;i++){ float g=abs(vL.x-float(i)*(.95+.10*sin(ln*.8)))-.0; line+=exp(-g*g*90.)*(i==0?.9:.55); } line*=top*(.5+.5*sin(ln*7.+fbm(vec2(ln,u*9.),3)*6.));`;
