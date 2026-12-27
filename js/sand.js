// Arena en el aire. Cada grano sigue una trayectoria balística con rozamiento y viento, resuelta en la GPU:
// p(t) = p0 + vt·t + (v0 − vt)(1 − e^(−kt))/k, con vt = velocidad terminal. Al tocar la duna, se detiene.
import * as THREE from 'three';
import { ATMOS } from './shaders.js';
const COMMON = /* glsl */`
attribute vec4 iP,iV,iS;uniform sampler2D tMap;uniform float uTile,uPxW;uniform vec3 uWind,uAmb,uDust;
vec4 suelo(vec2 p){return texture2D(tMap,p/uTile+.5);}
float solEn(vec4 m,float alto){float el=uSunDir.y/length(uSunDir.xz);return smoothstep(-.03,.09,el-m.a+max(alto,0.)*.05);}`;
const grainV = `${ATMOS}${COMMON}
varying vec4 vC;varying vec2 vQ;
void main(){
 float t=uTime-iP.w;if(t<0.||t>iV.w){gl_Position=vec4(2.,2.,2.,1.);return;}
 float k=iS.y;vec3 vt=uWind*iS.z+vec3(0.,-30./k,0.);float e=exp(-k*t);
 vec3 p=iP.xyz+vt*t+(iV.xyz-vt)*(1.-e)/k,v=vt+(iV.xyz-vt)*e;
 vec4 m=suelo(p.xz);float bajo=m.r-p.y;float a=1.-smoothstep(.75,1.,t/iV.w);
 if(bajo>0.){a*=exp(-bajo*1.1);p.y=m.r+.04;v*=.08;if(a<.03){gl_Position=vec4(2.,2.,2.,1.);return;}}
 vec4 mv=viewMatrix*vec4(p,1.);vec3 vv=(viewMatrix*vec4(v,0.)).xyz;
 vec2 d=length(vv.xy)>.01?normalize(vv.xy):vec2(0.,1.);float px=-mv.z*uPxW,s=iS.x,w=max(s,px*.75);
 a*=min(1.,(s/w)*1.25);float L=w+length(vv.xy)*.016;
 mv.xy+=d*position.y*L+vec2(-d.y,d.x)*position.x*w;vQ=position.xy;gl_Position=projectionMatrix*mv;
 float al=.78+.5*iS.w;vec3 c=uDust*al*(uAmb*.9+uSunCol*solEn(m,-bajo)*.62);
 vC=vec4(fogIt(c,p),a*smoothstep(.5,3.,-mv.z));}`;
const grainF = `varying vec4 vC;varying vec2 vQ;void main(){float r=dot(vQ,vQ);if(r>1.)discard;gl_FragColor=vec4(vC.rgb,vC.a*(1.-r*r));}`;
const puffV = `${ATMOS}${COMMON}
varying vec3 vW;varying vec2 vQ;varying vec4 vI;
void main(){
 float t=uTime-iP.w;if(t<0.||t>iV.w){gl_Position=vec4(2.,2.,2.,1.);return;}
 float k=1.7,u=t/iV.w;vec3 vt=uWind*iS.w*.55+vec3(0.,-.35,0.);float e=exp(-k*t);
 vec3 p=iP.xyz+vt*t+(iV.xyz-vt)*(1.-e)/k;p.y=max(p.y,suelo(p.xz).r+.3);
 float s=iS.x*(1.+iS.z*sqrt(u)*1.8),an=(fract(iP.x*7.3+iP.z*3.1)-.5)*6.28+t*(fract(iP.z*5.7)-.5)*.5;
 vec2 q=mat2(cos(an),-sin(an),sin(an),cos(an))*position.xy*s;
 vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),Q=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
 vW=p+R*q.x+Q*q.y*.8;vQ=position.xy;vI=vec4(u,iS.y,fract(iP.x*1.7+iP.w*3.3)*40.,an);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`;
const puffF = `${ATMOS}uniform sampler2D tMap;uniform float uTile;uniform vec3 uAmb,uDust;varying vec3 vW;varying vec2 vQ;varying vec4 vI;
float nz(vec2 p){p+=(vec2(vn(p*1.3+11.),vn(p*1.3+23.))-.5)*1.3;return vn(p)*.46+vn(p*2.2+7.)*.28+vn(p*4.9+3.)*.16+vn(p*10.7+5.)*.1;}
void main(){
 float r=length(vQ);if(r>1.)discard;vec2 q=vQ*2.3+vI.z+vec2(0.,-vI.x*.5);float n=nz(q);
 float u=vI.x,den=smoothstep(.36+u*.3,1.02,n*1.15+(1.-r)*.5)*(1.-r*r);den*=.72+.5*h21(floor(gl_FragCoord.xy*.5)+floor(uTime*24.));
 vec4 m=texture2D(tMap,vW.xz/uTile+.5);float alto=vW.y-m.r;den*=smoothstep(0.,1.7,alto);
 vec3 vv=vW-cameraPosition;float d=length(vv);den*=smoothstep(2.,11.,d);
 float a=den*vI.y*smoothstep(0.,.07,u)*(1.-u)*(1.-u*.4);if(a<.004)discard;
 vec3 S=vec3(dot(uSunDir,vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])),dot(uSunDir,vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])),0.);
 vec2 sd=mat2(cos(vI.w),sin(vI.w),-sin(vI.w),cos(vI.w))*S.xy;
 float sh=clamp(.5+(n-nz(q+sd*.3))*3.4+dot(vQ,sd)*.35,0.,1.);
 float el=uSunDir.y/length(uSunDir.xz),sol=smoothstep(-.03,.1,el-m.a+max(alto,0.)*.05);
 float fw=pow(max(dot(vv/d,uSunDir),0.),6.);
 vec3 c=uDust*(uAmb*(.8+.25*vQ.y)+uSunCol*sol*(.18+.55*sh+fw*.5));
 gl_FragColor=vec4(fogIt(c,vW),a);}`;
export function makeSand(scene, U, coarse) {
  const mk = (n, vs, fs, order) => {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const arr = new Float32Array(n * 12).fill(-99), b = new THREE.InstancedInterleavedBuffer(arr, 12, 1); b.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iP', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iV', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.setAttribute('iS', new THREE.InterleavedBufferAttribute(b, 4, 8)); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.frustumCulled = false; m.renderOrder = order; scene.add(m);
    let i = 0, from = -1, cnt = 0;
    return { put(a) { if (from < 0) { from = i; cnt = 0; } arr.set(a, i * 12); i = (i + 1) % n; cnt++; },
      flush() { if (from < 0) return; if (b.updateRanges.length > 12 || cnt >= n) { b.clearUpdateRanges(); b.addUpdateRange(0, n * 12); } else { const a = Math.min(cnt, n - from); b.addUpdateRange(from * 12, a * 12); if (cnt > a) b.addUpdateRange(0, (cnt - a) * 12); } b.needsUpdate = true; from = -1; },
      clear() { arr.fill(-99); b.clearUpdateRanges(); b.addUpdateRange(0, n * 12); b.needsUpdate = true; from = -1; } };
  };
  const P = mk(coarse ? 420 : 1100, puffV, puffF, 5), G = mk(coarse ? 8000 : 26000, grainV, grainF, 6), S = { gust: 1, k: coarse ? .35 : 1 };
  S.grain = (x, y, z, vx, vy, vz, life, size, k = 1.1, w = .7) => G.put([x, y, z, U.uTime.value, vx, vy, vz, life, size, k, w * S.gust, Math.random() - .5]);
  S.puff = (x, y, z, vx, vy, vz, life, size, alpha, grow = 1, w = 1) => P.put([x, y, z, U.uTime.value, vx, vy, vz, life, size, alpha, grow, w * S.gust]);
  S.flush = () => { P.flush(); G.flush(); }; S.clear = () => { P.clear(); G.clear(); }; return S;
}
