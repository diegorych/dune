// La zonda (serpiente de placas) y su jinete, modelados por código.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), C = h => new THREE.Color(h);
const LAC = C('#067486'), DARK = C('#07262e'), IVORY = C('#ecd6b4'), RED = C('#a81c30');
function paint(g, f) {
  const p = g.attributes.position, c = new Float32Array(p.count * 3), q = new THREE.Color();
  for (let i = 0; i < p.count; i++) { f(q, p.getX(i), p.getY(i), p.getZ(i), i); c.set([q.r, q.g, q.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
const solid = (g, col) => paint(g, q => q.copy(col));
function clean(g) { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; }
export const merge = a => mergeGeometries(a.map(clean));
function skin(nu, na, f, col) { // superficie paramétrica cerrada en a
  const p = [], ix = [], c = [], q = new THREE.Color();
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= na; j++) {
    const u = i / nu, a = j / na * Math.PI * 2, r = f(u, a); p.push(r[0], r[1], r[2]); col(q, u, a); c.push(q.r, q.g, q.b);
    if (i < nu && j < na) { const o = i * (na + 1) + j; ix.push(o, o + na + 1, o + 1, o + 1, o + na + 1, o + na + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(ix); g.computeVertexNormals(); return g;
}
function horn(pts, r, col, tip = IVORY, seg = 18) {
  const cv = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(cv, seg, r, 8, false), p = g.attributes.position, c = [], q = new THREE.Color();
  for (let i = 0; i <= seg; i++) { const u = i / seg, ce = cv.getPointAt(u), k = Math.pow(1 - u, .7) + .02;
    for (let j = 0; j <= 8; j++) { const o = i * 9 + j; p.setXYZ(o, ce.x + (p.getX(o) - ce.x) * k, ce.y + (p.getY(o) - ce.y) * k, ce.z + (p.getZ(o) - ce.z) * k);
      q.copy(col).lerp(tip, THREE.MathUtils.smoothstep(u, .35, .9)); c.push(q.r, q.g, q.b); } }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}
// Material de piel: cuero granulado de reptil, con grandes placas de caparazón chocolate y miel.
export function skinMaterial(hazy, U) {
  const m = hazy(new THREE.MeshStandardMaterial({ roughness: .88, metalness: 0, side: 2, envMapIntensity: .35 })), base = m.onBeforeCompile;
  m.customProgramCacheKey = () => 'piel';
  m.onBeforeCompile = s => {
    base(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSk;varying vec2 vSk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSk=aSk;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vSk;
vec4 placa(vec2 k){ // x: distancia al borde, y: distancia al centro, zw: celda
 vec2 p=vec2(k.x/6.,(k.y-1.5708)/6.28318*9.);float a=99.,b=99.;vec2 id=vec2(0);
 for(int h=0;h<2;h++){vec2 o=vec2(float(h)*.5),c0=floor(p-o+.5)+o;for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){vec2 c=c0+vec2(float(i),float(j));float d=length((p-c)*vec2(6.,3.));if(d<a){b=a;a=d;id=c;}else if(d<b)b=d;}}
 return vec4(b-a,a,id.x,mod(id.y+9.,9.));}`)
      .replace('#include <color_fragment>', `
 const float NS=64.;vec2 q=vec2(vSk.x/.8,vSk.y/6.28318*NS);
 float U1=q.x+q.y,V1=q.x-q.y;vec2 f=fract(vec2(U1,V1));vec2 id=floor(vec2(U1,V1));
 vec2 g2=abs(f-.5)*2.;float ed=(1.-pow(pow(g2.x,3.2)+pow(g2.y,3.2),1./3.2))*.5;ed=max(ed,0.);
 float along=(f.x+f.y)*.5,aw=max(fwidth(q.x),fwidth(q.y));float det=1.-smoothstep(.12,.55,aw);
 float scH=smoothstep(0.,.2,ed)*(.55+.45*(1.-along))+.22*smoothstep(.13,0.,abs(f.x-f.y))*smoothstep(.06,.25,ed);
 vec2 cc=vec2((id.x+id.y+1.)*.5*.8,(id.x-id.y)*.5/NS*6.28318);
 cc=mix(vSk,cc,det);
 float rnd=mix(.5,h21(mod(id,vec2(97.))+.5),det);
 float top=acos(clamp(sin(cc.y),-1.,1.));                 // 0 en el lomo, PI en el vientre
 vec4 pl=placa(vSk);float lomo=smoothstep(-.42,-.12,sin(vSk.y)),r0=h21(pl.zw*3.7+1.3);
 float junta=smoothstep(.12,.4,pl.x),gr=1.-smoothstep(.0,1.,pl.y/2.);
 vec2 dl=vec2(vSk.x/6.-pl.z,1.);float ray=vn(vec2(atan(sin((vSk.y-1.5708-pl.w/9.*6.28318))*4.3,dl.x*6.)*5.+r0*40.,pl.y*.5));
 vec3 miel=mix(vec3(.46,.24,.075),vec3(.62,.36,.13),r0),choc=mix(vec3(.06,.024,.012),vec3(.11,.045,.02),r0);
 vec3 pc=mix(choc,miel,smoothstep(.42,.62,ray)*smoothstep(.95,.55,gr)*.9);
 pc=mix(pc,miel*.8,smoothstep(.85,.97,gr)*.5);
 float anillo=.5+.5*sin(pl.x*13.);pc*=.84+.16*anillo;           // anillos de crecimiento
 vec3 vientre=mix(vec3(.3,.18,.1),vec3(.42,.27,.16),vn(cc*vec2(.6,3.)));
 vec3 co=mix(vientre,mix(vec3(.02,.01,.007),pc,junta),lomo);
 float liso=lomo*junta;scH=mix(scH,.35*anillo+.8*smoothstep(0.,.5,pl.x),liso*.85);float edS=mix(ed,.5,liso);
 co*=mix(.8+.4*rnd,1.,liso);co*=mix(.8,.38+.72*smoothstep(0.,.22,edS),det);
 co=mix(co,vec3(.3,.15,.07),`+`.1*vn(vWP.xz*1.3+vWP.y));                         // polvo en los pliegues
 diffuseColor.rgb=co;`)
      .replace('#include <normal_fragment_maps>', `{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);float hh=scH*.1*det;vec2 dh=vec2(dFdx(hh),dFdy(hh));vec3 r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1)*faceDirection;vec3 gr=sign(dt)*(dh.x*r1+dh.y*r2);normal=normalize(abs(dt)*normal-gr);}`);
  };
  return m;
}

const placa = (s, a) => { const x = s / 6, y = (a - Math.PI / 2) / (Math.PI * 2) * 9; let A = 99, B = 99; for (const o of [0, .5]) { const cx = Math.round(x - o) + o, cy = Math.round(y - o) + o; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const d = Math.hypot((x - cx - i) * 6, (y - cy - j) * 3); if (d < A) { B = A; A = d; } else if (d < B) B = d; } } return B - A; };
const ss = THREE.MathUtils.smoothstep, rel = (s, a) => .84 + ss(Math.sin(a), -.42, -.12) * (.03 + .16 * Math.sqrt(ss(placa(s, a), 0, 1.5)));
// Boca: pico de dos mandíbulas articuladas; por fuera sigue el caparazón, por dentro paladar y lengua.
export function buildMouth(R, skinMat, hazy) {
  const G = new THREE.Group(), LEN = 11.5, HORN = C('#6b4a2a'), FLESH = C('#a8463a'), DEEP = C('#2a0c0a'), inMat = hazy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, side: 2, envMapIntensity: .4 }));
  const jaw = up => {
    const J = new THREE.Group(), L = up ? LEN : LEN * .9, nu = 34, na = 36, sg = up ? 1 : -1, pos = [], sk = [], ix = [], ip = [], ic = [], ii = [], q = new THREE.Color();
    const shape = (u, a, m) => { const w = R * (1 - .1 * u) * Math.pow(Math.max(0, 1 - Math.pow(u, 3.4)), .55), h = R * (1 - .5 * u) * Math.pow(Math.max(0, 1 - Math.pow(u, 4)), .6);
      const hook = (up ? -1.7 : .5) * ss(u, .72, 1), wave = sg * -.42 * Math.abs(Math.sin(u * 13)) * Math.pow(Math.abs(Math.cos(a)), 8) * (1 - u); return [Math.cos(a) * w * m, sg * Math.sin(a) * h * (m < 1 ? m * .9 : 1) + hook + wave, u * L - .2]; };
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= na; j++) { const u = Math.pow(i / nu, .85), a = j / na * Math.PI, A = up ? a : Math.PI * 2 - a, z = u * L + .8, p = shape(u, a, rel(-z, A)); pos.push(...p); sk.push(-z, A); if (i < nu && j < na) { const o = i * (na + 1) + j; ix.push(o, o + na + 1, o + 1, o + 1, o + na + 1, o + na + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSk', new THREE.Float32BufferAttribute(sk, 2)); g.setIndex(ix); g.computeVertexNormals();
    const cols = na + 3; for (let i = 0; i <= nu; i++) for (let j = 0; j < cols; j++) { const u = Math.pow(i / nu, .85), edge = j === 0 || j === cols - 1, k = Math.min(Math.max(j - 1, 0), na), a = k / na * Math.PI, p = shape(u, a, edge ? rel(-u * L - .8, 0) : .68), near = Math.min(k, na - k);
      if (!edge) { p[1] += sg * .13 * Math.sin(u * 46) * Math.sin(a) * (1 - u); p[2] *= .93; } ip.push(...p); if (edge || near < 2) q.copy(HORN).multiplyScalar(edge ? 1 : .7); else q.copy(DEEP).lerp(FLESH, ss(u, .02, .75)).multiplyScalar(.85 + .3 * Math.sin(u * 46)); ic.push(q.r, q.g, q.b);
      if (i < nu && j < cols - 1) { const o = i * cols + j; ii.push(o, o + cols, o + 1, o + 1, o + cols, o + cols + 1); } }
    const ig = new THREE.BufferGeometry(); ig.setAttribute('position', new THREE.Float32BufferAttribute(ip, 3)); ig.setAttribute('color', new THREE.Float32BufferAttribute(ic, 3)); ig.setIndex(ii); ig.computeVertexNormals();
    const lip = []; for (let i = 0; i <= 26; i++) lip.push(V(...shape(i / 26 * .985, 0, .93))); for (let i = 25; i >= 0; i--) lip.push(V(...shape(i / 26 * .985, Math.PI, .93)));
    const lg = solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lip), 120, .17, 8, false), HORN);
    for (const m of [new THREE.Mesh(g, skinMat), new THREE.Mesh(ig, inMat), new THREE.Mesh(lg, inMat)]) { m.castShadow = m.receiveShadow = true; J.add(m); }
    J.position.z = 1; G.add(J); return J;
  };
  const U = jaw(true), D = jaw(false);
  const tongue = solid(new THREE.SphereGeometry(1, 28, 18).scale(R * .42, .6, 3.5), C('#b5544a')), tp = tongue.attributes.position; for (let i = 0; i < tp.count; i++) { const x = tp.getX(i), z = tp.getZ(i); tp.setY(i, tp.getY(i) - .35 * Math.exp(-x * x * 3) - R * .34); tp.setZ(i, z + 3.4); } tongue.computeVertexNormals();
  const tm = new THREE.Mesh(tongue, inMat); tm.receiveShadow = true; D.add(tm);
  const th = new THREE.CylinderGeometry(R * .76, R * .25, 9, 32, 6, true).rotateX(Math.PI / 2).translate(0, 0, -3.4); G.add(new THREE.Mesh(paint(th, (q, x, y, z) => q.copy(FLESH).multiplyScalar(.6 * ss(z, -7, 1))), inMat));
  const back = solid(new THREE.CircleGeometry(R * .3, 20).translate(0, 0, -7.8), C('#050202')); G.add(new THREE.Mesh(back, inMat));
  G.userData.open = (o, lick) => { U.rotation.x = -o; D.rotation.x = o * .7; tm.position.y = lick; }; return G;
}
export class Body { // una sola superficie redonda de punta a punta, con placas abombadas
  constructor(len, mat, scene) {
    this.na = 60; this.S = []; for (let s = -1; s < len; s += 1) this.S.push(s);
    this.n = this.S.length; const w = this.na + 1, c = this.n * w, sk = new Float32Array(c * 2), ix = [];
    for (let i = 0; i < this.n; i++) for (let j = 0; j <= this.na; j++) { const o = i * w + j; sk[o * 2] = this.S[i]; sk[o * 2 + 1] = j / this.na * Math.PI * 2; if (i < this.n - 1 && j < this.na) ix.push(o, o + w, o + 1, o + 1, o + w, o + w + 1); }
    const g = this.g = new THREE.BufferGeometry(); this.p = new THREE.BufferAttribute(new Float32Array(c * 3), 3); this.nm = new THREE.BufferAttribute(new Float32Array(c * 3), 3); g.setAttribute('position', this.p); g.setAttribute('normal', this.nm); g.setAttribute('aSk', new THREE.BufferAttribute(sk, 2)); g.setIndex(ix);
    this.m = new THREE.Mesh(g, mat); this.m.frustumCulled = false; this.m.castShadow = this.m.receiveShadow = true; scene.add(this.m);
    this.cs = Array.from({ length: w }, (_, j) => { const a = j / this.na * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [c, s, a]; });
    this.Q = new Float32Array(c); this.D = new Float32Array(c); for (let i = 0; i < this.n; i++) for (let j = 0; j < w; j++) { const a = j / this.na * Math.PI * 2; this.Q[i * w + j] = rel(this.S[i], a); this.D[i * w + j] = (rel(this.S[i] + .4, a) - rel(this.S[i] - .4, a)) / .8; }
    this.X = new Float32Array(w); this.Y = new Float32Array(w);
  }
  ring(i, c, r, u, f, R, slope, wx, wy) {
    const s = this.S[i], n = this.na, X = this.X, Y = this.Y, P = this.p.array, N = this.nm.array;
    const b0 = i * (n + 1); for (let j = 0; j <= n; j++) { const q = R * this.Q[b0 + j]; X[j] = this.cs[j][0] * q * wx; Y[j] = this.cs[j][1] * q * wy; }
    let o = i * (n + 1) * 3; for (let j = 0; j <= n; j++, o += 3) {
      const a = (j + 1) % n, b = (j - 1 + n) % n;  let nx = Y[a] - Y[b], ny = X[b] - X[a]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const sl = slope + R * this.D[b0 + j], m = 1 / Math.hypot(1, sl);
      P[o] = c.x + r.x * X[j] + u.x * Y[j]; P[o + 1] = c.y + r.y * X[j] + u.y * Y[j]; P[o + 2] = c.z + r.z * X[j] + u.z * Y[j];
      N[o] = (r.x * nx + u.x * ny + f.x * sl) * m; N[o + 1] = (r.y * nx + u.y * ny + f.y * sl) * m; N[o + 2] = (r.z * nx + u.z * ny + f.z * sl) * m; }
  }
  done(from, n) { const k = this.na * 6; this.g.setDrawRange(from * k, Math.max(0, n - 1 - from) * k); this.p.needsUpdate = this.nm.needsUpdate = true; }
}
const limb = (pts, r, col) => { const cv = new THREE.CatmullRomCurve3(pts.map(p => V(...p))), a = [solid(new THREE.TubeGeometry(cv, 12, r, 10, false), col)]; for (const p of [pts[0], pts.at(-1)]) a.push(solid(new THREE.SphereGeometry(r, 10, 8).translate(...p), col)); return a; };
export function buildRider() { // expedicionario agachado sobre una montura con manubrio
  const G = new THREE.Group(), M = new THREE.Group(), cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: 2 });
  const JACKET = C('#6e5d4a'), SEAM = C('#4d4033'), PANTS = C('#38302a'), BOOT = C('#1f1a16'), PACK = C('#54442f'), SCARF = C('#8c795c');
  const ball = (r, x, y, z, col, sx = 1, sy = 1, sz = 1) => solid(new THREE.SphereGeometry(r, 18, 14).scale(sx, sy, sz).translate(x, y, z), col);
  const box = (w, h, d, x, y, z, rx, col) => solid(new THREE.BoxGeometry(w, h, d, 2, 2, 2).rotateX(rx).translate(x, y, z), col);
  const legs = [], body = [];
  for (const x of [-1, 1]) {
    legs.push(...limb([[x * .24, 1.12, -.5], [x * .62, 1, .2], [x * .66, .5, -.12], [x * .62, .12, -.3]], .2, PANTS));
    legs.push(box(.34, .26, .72, x * .62, .06, -.16, 0, BOOT), ...limb([[x * .63, .5, -.14], [x * .62, .16, -.28]], .235, BOOT), ball(.23, x * .64, .96, .24, SEAM, 1, 1, .7));
    body.push(...limb([[x * .44, 1.98, .12], [x * .86, 1.62, .42], [x * .62, 1.42, 1.12]], .17, JACKET), ball(.19, x * .62, 1.42, 1.16, BOOT), ...limb([[x * .72, 1.5, .84], [x * .64, 1.43, 1.06]], .195, SEAM));
  }
  // campera: torso inclinado hacia adelante, con costuras marcadas
  const torso = skin(18, 26, (u, a) => { const w = .4 + .2 * Math.sin(u * 2.5) + .035 * Math.sin(u * 40), d = .3 + .08 * Math.sin(u * 3); return [Math.cos(a) * w, 1.0 + u * 1.15, Math.sin(a) * d - .5 + u * .68]; }, (q, u, a) => { q.copy(JACKET); if (Math.sin(u * 40) < -.55) q.copy(SEAM); if (u < .08) q.copy(PANTS); });
  body.push(torso, ball(.46, 0, 2.02, .16, JACKET, 1.15, .52, .75));
  body.push(box(.62, .8, .34, 0, 1.78, -.42, .52, PACK), box(.5, .26, .2, 0, 1.6, -.66, .52, C('#403423')), solid(new THREE.CylinderGeometry(.14, .14, .84, 12).rotateZ(Math.PI / 2).translate(0, 2.22, -.24), SEAM));
  // pañuelo envuelto y antiparras
  body.push(solid(new THREE.TorusGeometry(.27, .15, 10, 22).rotateX(Math.PI / 2 + .3).translate(0, 2.3, .26), SCARF), ball(.34, 0, 2.62, .36, SCARF, .95, 1.05, 1.05));
  for (const [y, t] of [[2.72, .25], [2.84, -.15]]) body.push(solid(new THREE.TorusGeometry(.29, .07, 8, 22).rotateX(Math.PI / 2 + t).translate(0, y, .34), C('#77664c')));
  body.push(solid(new THREE.TorusGeometry(.345, .04, 6, 24).rotateX(Math.PI / 2).translate(0, 2.63, .36), BOOT));
  const lm = new THREE.Mesh(merge(legs), cloth), bm = new THREE.Mesh(merge(body), cloth); lm.castShadow = bm.castShadow = true;
  const lens = new THREE.Mesh(new THREE.SphereGeometry(.24, 18, 12), new THREE.MeshStandardMaterial({ color: C('#17120e'), roughness: .3 })); lens.scale.set(1.15, .52, .5); lens.position.set(0, 2.64, .62);
  // montura: base, estribos y manubrio fijo a la nuca
  const rig = [solid(new THREE.CylinderGeometry(.95, 1.2, .22, 8).scale(1, 1, 1.2).translate(0, -.12, 0), BOOT), ...limb([[-1, 1.42, 1.18], [0, 1.36, 1.3], [1, 1.42, 1.18]], .07, BOOT), ...limb([[-.35, -.1, 1.1], [-.3, .8, 1.35], [-.25, 1.37, 1.27]], .08, SEAM), ...limb([[.35, -.1, 1.1], [.3, .8, 1.35], [.25, 1.37, 1.27]], .08, SEAM)];
  const rm = new THREE.Mesh(merge(rig), cloth); rm.castShadow = true;
  M.add(bm, lens); G.add(lm, M, rm); G.userData.torso = M; return G;
}
export class Ribbon { // bufanda con física simple
  constructor(n, len, width, col, scene) {
    this.n = n; this.l = len / n; this.w = width; this.p = Array.from({ length: n }, () => V(0, 0, 0)); this.o = this.p.map(v => v.clone());
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    const ix = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix);
    this.m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: .7, side: 2, emissive: col, emissiveIntensity: .12 })); this.m.frustumCulled = false; this.m.castShadow = true; scene.add(this.m);
  }
  reset(a) { this.p.forEach((p, i) => { p.copy(a); this.o[i].copy(a); }); }
  update(a, side, dt, t, seed) {
    const p = this.p, o = this.o, d = V(0, 0, 0); if (p[0].distanceTo(a) > 20) this.reset(a);
    for (let i = 1; i < this.n; i++) { d.subVectors(p[i], o[i]).multiplyScalar(.93); o[i].copy(p[i]); const k = i / this.n;
      p[i].add(d); p[i].x += side.x * Math.sin(t * 7 + i * .8 + seed) * 9 * k * dt * dt * 6; p[i].z += side.z * Math.sin(t * 7 + i * .8 + seed) * 9 * k * dt * dt * 6;
      p[i].y += (Math.sin(t * 9 - i * .9 + seed) * 26 * k - 5) * dt * dt; }
    p[0].copy(a); o[0].copy(a);
    for (let k = 0; k < 3; k++) for (let i = 1; i < this.n; i++) { d.subVectors(p[i], p[i - 1]); const L = d.length() || 1; p[i].copy(p[i - 1]).addScaledVector(d, this.l / L); }
    const A = this.g.attributes.position; for (let i = 0; i < this.n; i++) { const w = this.w * (1 - i / this.n * .55) * .5, y = Math.sin(t * 5 + i * .6 + seed) * w * .7;
      A.setXYZ(i * 2, p[i].x + side.x * w, p[i].y + y + w * .5, p[i].z + side.z * w); A.setXYZ(i * 2 + 1, p[i].x - side.x * w, p[i].y - y - w * .5, p[i].z - side.z * w); }
    A.needsUpdate = true; this.g.computeVertexNormals();
  }
}
