// Alimento: pencas del desierto (plantas suculentas), más los restos que saltan al morderlas y las aves que las rondan.
import * as THREE from 'three';
import { merge } from './creature.js';
const C = h => new THREE.Color(h), V = (x, y, z) => new THREE.Vector3(x, y, z), ss = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
function build(p, c, ix) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; }
function leaf(R, t, ang, dry) { // hoja carnosa y acanalada, con espina en la punta
  const nv = 11, L = lerp(4.6, 2.5, t) * (.85 + R() * .3), W = lerp(.62, .4, t) * (.9 + R() * .25), el = lerp(dry ? -.05 : .3, 1.42, Math.pow(t, .8)) + (R() - .5) * .16, bend = lerp(dry ? -1.5 : -.75, .12, t), tw = (R() - .5) * .5, p = [], c = [], ix = [], q = new THREE.Color();
  const G1 = C('#043a86'), G2 = C('#0a66bd'), PALE = C('#3a86b8'), RIM = C('#6b3f28'), TIP = C('#1f1310'), DRY = C('#8a6a43'), tone = R(); let r = .16, y = .12;
  for (let i = 0; i <= nv; i++) { const v = i / nv, e = el + bend * v * v, w = W * (.62 + 1.25 * v) * Math.pow(1 - v, .62) + .012, th = .2 * (1 - v) + .02; if (i) { r += Math.cos(e) * L / nv; y += Math.sin(e) * L / nv; }
    for (let k = 0; k < 8; k++) { const top = k < 5, x = top ? -1 + k * .5 : 1 - (k - 4) * .5, side = x * w, up = x * x * w * .5 - (top ? 0 : th * (1 - x * x * .6)), a = tw * v, sx = side * Math.cos(a) - up * Math.sin(a), sy = side * Math.sin(a) + up * Math.cos(a), rr = r - Math.sin(e) * sy, yy = y + Math.cos(e) * sy;
      p.push(Math.cos(ang) * rr - Math.sin(ang) * sx, yy, Math.sin(ang) * rr + Math.cos(ang) * sx);
      q.copy(G1).lerp(G2, tone * .7 + .3 * v).lerp(PALE, ss(v, .28, 0) * .8); if (dry) q.lerp(DRY, .85); if (Math.abs(x) === 1) q.lerp(RIM, .65); q.lerp(TIP, ss(v, .88, .97)); if (!top) q.multiplyScalar(.72); q.multiplyScalar(.88 + R() * .2); c.push(q.r, q.g, q.b); }
    if (i) for (let k = 0; k < 8; k++) { const a = (i - 1) * 8 + k, b = (i - 1) * 8 + (k + 1) % 8; ix.push(a, b, a + 8, b, b + 8, a + 8); } }
  return build(p, c, ix);
}
function tint(g, f) { const p = g.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const q = f(p.getX(i), p.getY(i), p.getZ(i)); c.push(q.r, q.g, q.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; }
function withH(g, y0) { const p = g.attributes.position, h = []; for (let i = 0; i < p.count; i++) h.push(p.getY(i) + y0); g.setAttribute('aH', new THREE.Float32BufferAttribute(h, 1)); return g; }
const stemX = y => .05 * Math.sin(y * .7) * y * .3;
function stem(y0, y1, off) { const pts = []; for (let i = 0; i <= 8; i++) { const y = lerp(y0, y1, i / 8); pts.push(V(stemX(y), y - off, 0)); } const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 1, 9, false), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + off, cx = stemX(y), k = lerp(.34, .1, y / 13); p.setX(i, cx + (p.getX(i) - cx) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); return tint(g, (x, y) => C('#7d7a4c').lerp(C('#6a4a32'), .5 + .5 * Math.sin((y + off) * 5))); }
export const TOP = 10.5;
export function plantGeos() {
  const R = rng(4321), ros = []; for (let i = 0; i < 40; i++) ros.push(leaf(R, i / 39, i * 2.39996 + R() * .15, i < 7));
  ros.push(tint(new THREE.ConeGeometry(.34, 2.9, 9).translate(0, 1.6, 0), (x, y) => C('#0a60b0').lerp(C('#0a1f38'), ss(y, 2.2, 3))));
  for (let i = 0; i < 11; i++) { const a = R() * 6.283, d = .9 + R() * 1.6; ros.push(tint(new THREE.DodecahedronGeometry(.16 + R() * .3, 0).scale(1.3, .6, 1).translate(Math.cos(a) * d, .03, Math.sin(a) * d), () => C('#5a3620'))); }
  const base = merge(ros), crown = [stem(8.6, 13, TOP)];
  for (let i = 0; i < 17; i++) { const u = i / 16, y = 9.1 + u * 3.7, a = i * 2.4, L = lerp(1.9, .5, u), o = V(stemX(y), y - TOP, 0), e = V(o.x + Math.cos(a) * L, o.y + .55 * L, Math.sin(a) * L);
    crown.push(tint(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(o, V((o.x + e.x) / 2, o.y + .08, e.z / 2), e), 6, .05, 5, false), () => C('#75683f')));
    for (let k = 0; k < 13; k++) { const f = new THREE.IcosahedronGeometry(.12 + R() * .1, 1).scale(.8, 1.5, .8).rotateZ((R() - .5) * 1.2).translate(e.x + (R() - .5) * .95, e.y + R() * .55, e.z + (R() - .5) * .95), q = C('#0c6fd0').lerp(C(R() < .4 ? '#4aa3e0' : '#043f9a'), R() * .8); crown.push(tint(f, () => q)); } }
  const tall = merge([base.clone(), stem(.6, 8.7, 0)]); // merge() limpia atributos, así que va antes de marcar alturas
  return { base: withH(base, 0), tall: withH(tall, 0), crown: withH(merge(crown), TOP) };
}
export function plantMaterial(hazy, U) {
  const m = hazy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, side: 2, envMapIntensity: .5 })), b = m.onBeforeCompile; m.customProgramCacheKey = () => 'penca';
  m.onBeforeCompile = s => { b(s); s.uniforms.uWind = U.uWind; s.uniforms.uGust = U.uGust;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aH;uniform vec3 uWind;uniform float uGust,uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
 float fz=modelMatrix[3].x*1.3+modelMatrix[3].z,hh=max(aH,0.);vec3 wl=normalize(transpose(mat3(modelMatrix))*uWind);
 transformed+=wl*hh*hh*.0065*uGust*(1.+.55*sin(uTime*2.3+fz)+.25*sin(uTime*5.1+fz*2.));
 transformed.y+=length(position.xz)*.035*uGust*sin(uTime*7.+position.x*2.+position.z*3.+fz);`);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight+=diffuseColor.rgb*uSunCol*pow(max(dot(normalize(vWP-cameraPosition),uSunDir),0.),3.)*.1;
 outgoingLight+=diffuseColor.rgb*vec3(.1,.5,1.)*mix(.7,.55,uNight); // luz fría del cielo: mantiene el azul bajo el sol naranja
 outgoingLight*=.9+.2*vn(vWP.xz*3.+vWP.y*2.);\n#include <opaque_fragment>`); };
  return m;
}
export class Debris { // trozos de planta y terrones: gravedad, giro, rebote y reposo sobre la duna
  constructor(scene, hazy, height) {
    this.n = 240; this.h = height; this.i = 0; const g = new THREE.SphereGeometry(.5, 6, 4).scale(.5, .16, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + p.getZ(i) ** 2 * .5); g.computeVertexNormals();
    this.m = new THREE.InstancedMesh(g, hazy(new THREE.MeshStandardMaterial({ roughness: .8, flatShading: true })), this.n); this.m.castShadow = true; this.m.frustumCulled = false; scene.add(this.m);
    this.a = Array.from({ length: this.n }, () => ({ p: V(0, -99, 0), v: V(0, 0, 0), r: new THREE.Euler(), w: V(0, 0, 0), s: V(0, 0, 0), t: 0 })); this.o = new THREE.Object3D(); for (let i = 0; i < this.n; i++) this.m.setColorAt(i, C('#6d7f55'));
  }
  put(p, v, size, col, chunky) { const k = this.i = (this.i + 1) % this.n, d = this.a[k], q = Math.random; d.p.copy(p); d.v.copy(v); d.r.set(q() * 6, q() * 6, q() * 6); d.w.set((q() - .5) * 22, (q() - .5) * 22, (q() - .5) * 22); d.s.set(size * (.6 + q() * .8), size * (chunky ? 2.6 : 1), size * (chunky ? .6 : .7 + q())); d.t = 3.5 + q() * 2.5; this.m.setColorAt(k, col); this.m.instanceColor.needsUpdate = true; }
  update(dt) { for (let i = 0; i < this.n; i++) { const d = this.a[i], o = this.o; if (d.t > 0) { d.t -= dt; d.v.y -= 30 * dt; d.v.multiplyScalar(Math.exp(-dt * .5)); d.p.addScaledVector(d.v, dt); const h = this.h(d.p.x, d.p.z) + .06; if (d.p.y < h) { d.p.y = h; d.v.set(d.v.x * .55, Math.abs(d.v.y) > 4 ? -d.v.y * .28 : 0, d.v.z * .55); d.w.multiplyScalar(.4); } d.r.x += d.w.x * dt; d.r.y += d.w.y * dt; d.r.z += d.w.z * dt; }
      o.position.copy(d.p); o.rotation.copy(d.r); o.scale.copy(d.s).multiplyScalar(Math.max(.0001, Math.min(1, d.t))); o.updateMatrix(); this.m.setMatrixAt(i, o.matrix); } this.m.instanceMatrix.needsUpdate = true; }
}
export function makeBirds(scene, hazy, U, n) {
  const p = [], ix = [], R = (x, z, y = 0) => p.push(x, y, z) / 3 - 1;
  const b = [R(0, 1), R(.13, .3), R(-.13, .3), R(.1, -.6), R(-.1, -.6), R(.28, -1.05), R(-.28, -1.05)]; ix.push(b[0], b[1], b[2], b[1], b[3], b[2], b[2], b[3], b[4], b[3], b[5], b[4], b[4], b[5], b[6]);
  for (const s of [1, -1]) { const w = [R(s * .1, .45), R(s * .1, -.35), R(s * 1.1, .5), R(s * 1.05, -.3), R(s * 2.3, .1), R(s * 2.1, -.45)]; ix.push(w[0], w[2], w[1], w[1], w[2], w[3], w[2], w[4], w[3], w[3], w[4], w[5]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
  const m = hazy(new THREE.MeshBasicMaterial({ color: C('#1c120c'), side: 2 })), base = m.onBeforeCompile; m.customProgramCacheKey = () => 'ave';
  m.onBeforeCompile = s => { base(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
 float fa=float(gl_InstanceID)*2.7,plan=smoothstep(.1,.7,sin(uTime*.8+fa));float ax=abs(position.x);transformed.y+=ax*ax*(.1+.34*plan*sin(uTime*11.+fa));`); };
  const k = new THREE.InstancedMesh(g, m, n); k.frustumCulled = false; scene.add(k); return k;
}
