// GLSL compartido: atmósfera, arena, cielo, tormenta, partículas y pase final.
export const ATMOS = /* glsl */`
uniform vec3 uSunDir,uSunCol,uSkyTop,uSkyMid,uSkyHor;
uniform float uTime,uNight;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}
vec3 skyBase(vec3 d){
 float h=max(d.y,0.);
 vec3 c=mix(uSkyHor,uSkyMid,smoothstep(0.,.2,h));
 c=mix(c,uSkyTop,smoothstep(.1,.7,h));
 float s=max(dot(d,uSunDir),0.);
 return c+uSunCol*(pow(s,4.)*.09+pow(s,16.)*.16+pow(s,90.)*.4)*(1.-uNight*.65);
}
vec3 fogIt(vec3 c,vec3 wp){
 vec3 v=wp-cameraPosition;float d=length(v);
 float f=1.-exp(-pow(d*.0034,1.35));
 f*=mix(1.,.72,smoothstep(20.,150.,wp.y));
 float bank=fbm(vec2(wp.x*.016-uTime*.05,wp.z*.016-uTime*.16)+wp.y*.03);
 f=max(f,smoothstep(.34,.78,bank)*exp(-max(wp.y-4.,0.)*.045)*smoothstep(22.,130.,d)*.72);
 return mix(c,skyBase(normalize(vec3(v.x,max(v.y,0.)*.6+d*.02,v.z))),f);
}`;

export const sandVert = /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
uniform sampler2D tMap,tTrack;uniform float uTile,uTrackSize;uniform vec2 uOrigin;
varying vec3 vP;
void main(){
 vec3 p=position;p.xz+=uOrigin;
 p.y=texture2D(tMap,p.xz/uTile+.5).r;
 #ifndef OUTER
 vec2 tuv=p.xz/uTrackSize+.5;
 vec4 t=texture2D(tTrack,vec2(tuv.x,1.-tuv.y));
 p.y+=t.g*.75-t.r*1.05;
 #else
 p.y-=.35;
 #endif
 vP=p;
 vec3 transformedNormal=normalize(normalMatrix*vec3(0,1,0));
 vec4 worldPosition=vec4(p,1.);
 #include <shadowmap_vertex>
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;

export const sandFrag = /* glsl */`
#include <common>
#include <packing>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform sampler2D tMap,tTrack;uniform float uTile,uTrackSize;uniform vec2 uOrigin;
uniform vec3 uAmb,uSandA,uSandB;uniform float uGust;
varying vec3 vP;
${ATMOS}
vec4 trk(vec2 p){vec2 u=p/uTrackSize+.5;return texture2D(tTrack,vec2(u.x,1.-u.y));}
void main(){
 #ifdef OUTER
 vec2 q=abs(vP.xz-uOrigin);if(max(q.x,q.y)<INNER)discard;
 #endif
 vec4 m=texture2D(tMap,vP.xz/uTile+.5);
 vec3 V=cameraPosition-vP;float dist=length(V);V/=dist;
 vec2 g=m.gb;                       // pendiente dh/dx, dh/dz
 vec4 t=trk(vP.xz);
 if(dist<190.){
  float e=.36;
  vec4 tx=trk(vP.xz+vec2(e,0))-trk(vP.xz-vec2(e,0)),tz=trk(vP.xz+vec2(0,e))-trk(vP.xz-vec2(0,e));
  g+=vec2(tx.g*.75-tx.r*1.05,tz.g*.75-tz.r*1.05)/(2.*e)*.8;
 }
 // ondas de viento
 vec2 w=normalize(vec2(.31,.95));
 float warp=vn(vP.xz*.11)*7.+vn(vP.xz*.5)*1.6;
 float ph=dot(vP.xz,w)*3.1+warp,ph2=dot(vP.xz,normalize(vec2(.5,.8)))*7.3+warp*1.7;
 float calm=(1.-clamp(t.r+t.g,0.,1.))*(.45+.55*vn(vP.xz*.035));
 g+=w*cos(ph)*.13*calm*exp(-dist*.013)+w*cos(ph2)*.07*calm*exp(-dist*.035);
 float grit=t.r+t.g;
 g+=(vec2(vn(vP.xz*2.3),vn(vP.xz*2.3+40.))-.5)*grit*.7*exp(-dist*.02);
 vec3 N=normalize(vec3(-g.x,1.,-g.y));
 float el=uSunDir.y/length(uSunDir.xz);
 float self=smoothstep(m.a-.02,m.a+.09,el);
 float sh=self*getShadowMask();
 float nl=max(dot(N,uSunDir),0.);
 float nv=max(dot(N,V),0.);
 vec3 alb=mix(uSandA,uSandB,smoothstep(.25,.75,vn(vP.xz*.021)+(vn(vP.xz*.9)-.5)*.25));
 // manchones de grava oscura y vetas de arrastre
 float grav=smoothstep(.5,.72,vn(vP.xz*.045+9.)*.65+vn(vP.xz*.6)*.35);
 float peb=smoothstep(.62,.8,vn(vP.xz*3.1))*exp(-dist*.02);
 alb*=1.-grav*(.22+.4*peb);
 alb*=.86+.28*vn(vec2(dot(vP.xz,w)*.05,dot(vP.xz,vec2(w.y,-w.x))*.9));
 alb*=1.-.3*clamp(t.r,0.,1.);
 alb*=.93+.14*h21(floor(vP.xz*17.));
 vec3 c=alb*uAmb*(.62+.38*N.y+.3*max(-g.y,0.));
 c+=alb*uSunCol*(pow(nl,.85)*sh*1.25);
 // borde dorado a contraluz
 float back=pow(max(dot(-V,uSunDir),0.),3.);
 c+=uSunCol*alb*pow(max(1.-nv,0.),3.)*(.12+back*.9)*(.25+.75*self)*.55;
 // brillo de los granos
 if(dist<75.){
  vec2 cell=floor(vP.xz*13.);float r=h21(cell);
  vec3 gn=normalize(N+(vec3(h21(cell+3.1),h21(cell+7.7),h21(cell+9.3))-.5)*1.5);
  float sp=pow(max(dot(reflect(-uSunDir,gn),V),0.),36.)*step(.8,r);
  c+=uSunCol*sp*sh*.12*smoothstep(9.,24.,dist)*(1.-dist/75.);
 }
 // serpentinas de arena que el viento arrastra a ras del suelo
 vec2 wp2=vec2(dot(vP.xz,w),dot(vP.xz,vec2(w.y,-w.x)));
 float raf=smoothstep(.38,.75,vn(vec2(wp2.x*.011-uTime*.26,wp2.y*.02+3.)))*uGust;
 float me=wp2.y+(vn(wp2*vec2(.035,.05)-vec2(uTime*.35,0.))-.5)*9.;
 float s1=vn(vec2(wp2.x*.05-uTime*1.25,me*.55)),s2=vn(vec2(wp2.x*.11-uTime*2.5,me*1.7+5.)),s3=vn(vec2(wp2.x*.3-uTime*5.5,me*4.6+9.));
 float hilo=smoothstep(.5,.95,s1*.55+s2*.33+s3*.2)*(.6+.4*s3);
 float barl=clamp(dot(g,w)*2.2+.55,.12,1.);                       // más fuerte subiendo a la cresta
 float drift=hilo*raf*barl*smoothstep(3.,22.,dist)*.8;
 c=mix(c,uSandB*1.25*(uAmb+uSunCol*(.12+.5*self)),drift);
 gl_FragColor=vec4(clamp(fogIt(c,vP),0.,30.),1.);
}`;

export const skyVert = /* glsl */`varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`;
export const skyFrag = /* glsl */`
varying vec3 vD;uniform vec3 uPlanetDir;${ATMOS}
void main(){
 vec3 d=normalize(vD);vec3 c=skyBase(d);
 // estrellas
 vec3 a=abs(d);vec2 su=d.xz/(1.+max(d.y,0.))*95.;vec2 ic=floor(su);float r=h21(ic);
 float st=step(.93,r)*smoothstep(.12,.0,length(fract(su)-.5-(vec2(h21(ic+5.),h21(ic+9.))-.5)*.6));
 float mw=pow(max(fbm(d.xz*3.+d.y*2.),0.),2.5);
 c+=(st*(1.5+sin(uTime*2.+r*900.))*vec3(.8,.9,1.)+mw*vec3(.16,.12,.3))*uNight*smoothstep(.02,.3,d.y);
 // planeta anillado
 vec3 pr=normalize(cross(vec3(0,1,0),uPlanetDir)),pu=cross(uPlanetDir,pr);
 if(dot(d,uPlanetDir)>0.){
  vec2 p=vec2(dot(d,pr),dot(d,pu))/.17;
  float rr=dot(p,p);vec3 pc=vec3(0);float pa=0.;
  vec2 q=mat2(.93,.36,-.36,.93)*p;
  vec3 li=normalize(vec3(dot(uSunDir,pr),dot(uSunDir,pu)+.25,.25));
  if(rr<1.){
   vec3 n=vec3(p,sqrt(1.-rr));float l=max(dot(n,li),0.);
   float band=fbm(vec2(q.y*7.+fbm(q*3.)*.8,2.));
   pc=mix(vec3(.45,.75,.78),vec3(.95,.72,.66),band)*(l*.95+.03);
   pa=smoothstep(1.,.965,rr);
  }
  float e=length(vec2(q.x,q.y/.2));
  float ring=smoothstep(1.35,1.4,e)*smoothstep(2.25,2.15,e)*(.35+.65*vn(vec2(e*22.,3.)));
  if(rr<1.&&q.y>0.)ring=0.;
  pc=mix(pc,vec3(.98,.86,.76)*.75,ring*.8);pa=max(pa,ring*.8);
  float lum=mix(.5,.85,uNight);
  c=mix(c,c*.75+pc*lum,pa*smoothstep(-.01,.12,d.y)*uNight);
 }
 // sol o luna
 float s=dot(d,uSunDir);
 c+=uSunCol*(smoothstep(.9945,.9992,s)*mix(2.6,0.,uNight)+smoothstep(.9988,.9993,s)*2.2*uNight);
 // cortinas de polvo en altura
 float cur=fbm(vec2(atan(d.x,d.z)*3.+uTime*.012,d.y*3.5-uTime*.01));
 c*=mix(1.,.62+.76*cur,smoothstep(.02,.35,d.y)*(1.-uNight*.6));
 // cirros
 vec2 cu=d.xz/(max(d.y,0.)+.12);
 float cl=fbm(vec2(cu.x*.55+uTime*.006,cu.y*2.1+fbm(cu*.7)*1.5));
 cl=smoothstep(.5,.92,cl)*smoothstep(.02,.22,d.y)*smoothstep(.95,.4,d.y);
 c=mix(c,uSkyHor*1.05+uSunCol*.2*pow(max(s,0.),3.),cl*.22);
 gl_FragColor=vec4(c,1.);
}`;

export const stormVert = /* glsl */`varying vec3 vP;varying vec2 vU;void main(){vU=uv;vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
export const stormFrag = /* glsl */`
varying vec3 vP;varying vec2 vU;uniform vec3 uHead;uniform float uSeed;${ATMOS}
void main(){
 float a=vU.x*6.28318*24.;
 float n=fbm(vec2(a*.55+uTime*(.55+uSeed*.3),vU.y*3.6-uTime*.12+fbm(vec2(a*.3,vU.y*2.-uTime*.1))*1.6+uSeed*9.));
 n*=smoothstep(0.,.02,vU.x)*smoothstep(1.,.98,vU.x)*.0+1.;
 float y=clamp(1.-vU.y,0.,1.);
 float body=smoothstep(.2,.62,n+y*.5-.1)*pow(y,1.25);
 float near=smoothstep(70.,8.,distance(uHead.xz,vP.xz));
 vec3 c=skyBase(normalize(vec3(vP.x-cameraPosition.x,6.,vP.z-cameraPosition.z)))*.8;
 c=mix(c*vec3(.5,.36,.27),c*1.12,smoothstep(.2,.8,n));
 c+=vec3(.9,.16,.2)*near*n*n*.55;
 float cam=smoothstep(3.,26.,distance(vP,cameraPosition));
 gl_FragColor=vec4(c,body*(.68+near*.3)*cam);
}`;

export const finalFrag = /* glsl */`
uniform sampler2D tDiffuse;uniform vec3 uSun;uniform vec3 uRay;uniform float uT,uBoost,uHit,uAspect;varying vec2 vUv;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
 vec2 c=vUv-.5;float r2=dot(c,c);
 float ab=.0012+uBoost*.0035+uHit*.012;
 vec3 col=vec3(texture2D(tDiffuse,vUv-c*r2*ab*8.).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv+c*r2*ab*8.).b);
 if(uBoost>.02){vec3 s=vec3(0);for(int i=1;i<=6;i++)s+=min(texture2D(tDiffuse,vUv-c*float(i)*.017*uBoost).rgb,vec3(3.));col=mix(col,s/6.,smoothstep(.06,.3,r2)*uBoost*.85);}
 if(uSun.z>0.){ // haces de luz
  vec2 dl=(uSun.xy-vUv)/16.;vec2 p=vUv+dl*h(vUv+fract(uT));float w=1.;vec3 s=vec3(0);
  for(int i=0;i<15;i++){vec3 q=texture2D(tDiffuse,clamp(p,.001,.999)).rgb;s+=clamp(q-.95,0.,1.6)*w;w*=.93;p+=dl;}
  col+=s*uRay*.05*uSun.z;
 }
 col*=1.-r2*1.05;
 col=mix(col,vec3(dot(col,vec3(.3,.6,.1))),uHit*.5);
 col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14); // curva fílmica
 col=clamp(col,0.,1.);
 col=mix(12.92*col,1.055*pow(col,vec3(1./2.4))-.055,step(.0031308,col));
 col+=(h(vUv+fract(uT*.7))-.5)*.022;
 gl_FragColor=vec4(col,1.);
}`;
