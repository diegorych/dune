import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import * as S from './shaders.js';
import { TILE, height, buildMap } from './world.js';
import { buildRider, buildMouth, skinMaterial, Body, Ribbon, merge } from './creature.js';
import { makeSand } from './sand.js';
import { plantGeos, plantMaterial, Debris, makeBirds, TOP } from './flora.js';
import * as A from './audio.js';

// ————— Perillas de juego: tocá acá para ajustar la sensación —————
const K = { arena: 135, speed: 25, speedMax: 36, boost: 1.5, turn: 1.8, jumpV: 33, grav: 35, grow: 9, startLen: 54, comboTime: 6, crystals: 5 };
const $ = i => document.getElementById(i), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = h => new THREE.Color(h);
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, damp = THREE.MathUtils.damp, UP = V(0, 1, 0);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, coarse = matchMedia('(pointer:coarse)').matches;
const nextFrame = () => new Promise(r => setTimeout(r, 30));

async function main() {
await nextFrame();
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), powerPreference: 'high-performance' });
let ratio = Math.min(devicePixelRatio, coarse ? 1.25 : 1.6);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(58, 1, .3, 3000);

// ————— Atmósfera —————
const AZ = V(.42, 0, .907).normalize();
const PAL = [ // atardecer · crepúsculo · noche · alba
  { el: 14, top: '#3d2110', mid: '#94562f', hor: '#d9955c', sun: '#ffd9a8', si: 2.5, amb: '#8c5636', ai: .62, n: 0 },
  { el: 7, top: '#26110b', mid: '#7a331a', hor: '#c8622f', sun: '#ff9a55', si: 2.1, amb: '#7a4030', ai: .55, n: .3 },
  { el: 24, top: '#070a12', mid: '#1c2632', hor: '#4a4a48', sun: '#c4d2e2', si: .85, amb: '#3a4454', ai: .55, n: 1 },
  { el: 10, top: '#4a2c1c', mid: '#a86e48', hor: '#e6b283', sun: '#ffe0b8', si: 2.2, amb: '#8c6248', ai: .62, n: .1 },
].map(p => ({ ...p, top: C(p.top), mid: C(p.mid), hor: C(p.hor), sun: C(p.sun), amb: C(p.amb) }));
const U = { uSunDir: { value: V() }, uSunCol: { value: C(0) }, uSkyTop: { value: C(0) }, uSkyMid: { value: C(0) }, uSkyHor: { value: C(0) }, uTime: { value: 0 }, uNight: { value: 0 }, uAmb: { value: C(0) }, uWind: { value: V(.316, 0, .949).multiplyScalar(11) }, uGust: { value: 1 }, uPxW: { value: .002 }, uDust: { value: C('#c98a5a') } };
const sun = new THREE.DirectionalLight(0xffffff, 1), hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 60, bottom: -60, near: 1, far: 460 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .12;
scene.add(sun, sun.target, hemi);
let tod = 0;
function setSky() {
  const f = ((tod % 4) + 4) % 4, a = PAL[Math.floor(f)], b = PAL[(Math.floor(f) + 1) % 4], k = THREE.MathUtils.smoothstep(f % 1, .25, 1), mx = (x, y) => lerp(x, y, k);
  const el = mx(a.el, b.el) * Math.PI / 180; U.uSunDir.value.set(AZ.x * Math.cos(el), Math.sin(el), AZ.z * Math.cos(el));
  U.uSkyTop.value.lerpColors(a.top, b.top, k); U.uSkyMid.value.lerpColors(a.mid, b.mid, k); U.uSkyHor.value.lerpColors(a.hor, b.hor, k);
  U.uSunCol.value.lerpColors(a.sun, b.sun, k).multiplyScalar(mx(a.si, b.si)); U.uNight.value = mx(a.n, b.n); U.uAmb.value.lerpColors(a.amb, b.amb, k).multiplyScalar(mx(a.ai, b.ai));
  sun.color.copy(U.uSunCol.value); sun.intensity = 1.5; hemi.color.copy(U.uSkyMid.value).lerp(U.uAmb.value, .5); hemi.groundColor.copy(U.uSkyHor.value).multiplyScalar(.45); hemi.intensity = 1.1 - U.uNight.value * .3;
  scene.environmentIntensity = lerp(.5, .18, U.uNight.value);
}
setSky();
const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ vertexShader: S.skyVert, fragmentShader: S.skyFrag, uniforms: { ...U, uPlanetDir: { value: V(-.12, .27, 1).normalize() } }, side: THREE.BackSide, depthWrite: false }));
sky.frustumCulled = false; sky.renderOrder = -1;
{ const s2 = new THREE.Scene(); s2.add(sky); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s2, .02, .1, 10).texture; pm.dispose(); }
scene.add(sky);
const headU = { value: V() };
function hazy(m, see, dusty) { // misma niebla que la arena en los materiales estándar
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U, { uHead: headU });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvWP=(modelMatrix*wq).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;\n' + S.ATMOS + (see ? '\nuniform vec3 uHead;' : '')).replace('#include <roughnessmap_fragment>', dusty ? `#include <roughnessmap_fragment>
vec3 gn=normalize(cross(dFdx(vWP),dFdy(vWP)));float du=smoothstep(.1,.95,abs(gn.y))*.08+.01;du*=.55+.75*vn(vWP.xz*1.7+vWP.y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.2,.09),clamp(du,0.,.75));roughnessFactor=mix(roughnessFactor,1.,du);` : '#include <roughnessmap_fragment>').replace('#include <clipping_planes_fragment>', see ? `#include <clipping_planes_fragment>
{vec3 ab=uHead-cameraPosition;float k=dot(vWP-cameraPosition,ab)/dot(ab,ab);float d=length(vWP-cameraPosition-ab*clamp(k,0.,1.));
float v=max(smoothstep(8.,17.,d),smoothstep(.8,.95,k));if(v<h21(floor(gl_FragCoord.xy))*.85+.12)discard;}` : '#include <clipping_planes_fragment>').replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif(any(isnan(gl_FragColor.rgb))||any(isinf(gl_FragColor.rgb)))gl_FragColor.rgb=vec3(.05);\ngl_FragColor.rgb=fogIt(min(gl_FragColor.rgb,vec3(20.)),vWP);'); };
  return m;
}

// ————— Dunas y huella —————
$('loadmsg').textContent = 'Esculpiendo las dunas…'; await nextFrame();
const tMap = buildMap(AZ);
const TS = K.arena * 2 + 70, trackRT = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false });
const inner = coarse ? 230 : 320, cell = 240 / inner, INNER = 118;
const sandU = THREE.UniformsUtils.merge([THREE.UniformsLib.lights]);
Object.assign(sandU, U, { tMap: { value: tMap }, tTrack: { value: trackRT.texture }, uTile: { value: TILE }, uTrackSize: { value: TS }, uOrigin: { value: new THREE.Vector2() }, uSandA: { value: C('#7d4322') }, uSandB: { value: C('#a8653a') } });
function sandMesh(size, seg, outer) {
  const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({ vertexShader: S.sandVert, fragmentShader: S.sandFrag, uniforms: sandU, lights: true, defines: outer ? { OUTER: 1, INNER: INNER.toFixed(1) } : {} });
  const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.receiveShadow = true; scene.add(q); return q;
}
sandMesh(240, inner, false); sandMesh(2200, coarse ? 240 : 360, true);
// sellos de huella
const stampMax = 160, stampG = new THREE.InstancedBufferGeometry(); stampG.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); stampG.setIndex([0, 1, 2, 0, 2, 3]);
const stampA = new THREE.InstancedBufferAttribute(new Float32Array(stampMax * 4), 4); stampG.setAttribute('aS', stampA);
const stampM = new THREE.Mesh(stampG, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, side: 2, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  vertexShader: `attribute vec4 aS;varying vec2 q;varying float k;void main(){q=position.xy;k=aS.w;vec2 p=(aS.xy+position.xy*aS.z)/${(TS / 2).toFixed(1)};gl_Position=vec4(p.x,-p.y,0.,1.);}`,
  fragmentShader: `varying vec2 q;varying float k;void main(){float d=length(q);float r=smoothstep(.62,.2,d);float b=smoothstep(.45,.68,d)*smoothstep(1.,.7,d);gl_FragColor=vec4(r*k,b*k,0.,1.);}` })); stampM.frustumCulled = false;
const fadeM = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: { k: { value: 1 } }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform float k;void main(){gl_FragColor=vec4(k);}' })); fadeM.frustumCulled = false; fadeM.renderOrder = -1;
const trackScene = new THREE.Scene(); trackScene.add(fadeM, stampM); const oc = new THREE.Camera();
let stamps = [], fadeAcc = 0;
const stamp = (x, z, r, k) => { if (stamps.length < stampMax) stamps.push(x, z, r, k); };
function clearTrack() { renderer.setRenderTarget(trackRT); renderer.setClearColor(0, 0); renderer.clear(); renderer.setRenderTarget(null); }
function drawTrack(dt) {
  fadeAcc += dt; const n = Math.min(stamps.length / 4, stampMax); fadeM.visible = fadeAcc > .2; if (!n && !fadeM.visible) return;
  if (fadeM.visible) { fadeM.material.uniforms.k.value = Math.exp(-fadeAcc / 26); fadeAcc = 0; }
  stampA.array.set(stamps.slice(0, n * 4)); stampA.needsUpdate = true; stampG.instanceCount = n; stampM.visible = n > 0; stamps = [];
  const ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(trackRT); renderer.render(trackScene, oc); renderer.setRenderTarget(null); renderer.autoClear = ac;
}
clearTrack();

// ————— Rocas —————
const rockMat = hazy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true }), true);
function rng(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function spire(seed, h, r, lean) {
  const R = rng(seed), g = new THREE.CylinderGeometry(1, 1, 1, 13, 22), p = g.attributes.position, c = [], a = C('#6b3d26'), b = C('#94603c'), d = C('#452616'), q = new THREE.Color(), off = Array.from({ length: 13 }, () => .75 + R() * .5), lay = Array.from({ length: 26 }, () => R());
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) + .5, an = Math.atan2(p.getZ(i), p.getX(i)), k = (Math.round((an / Math.PI / 2 + 1) * 13)) % 13, l = lay[Math.round(y * 22)];
    const cap = Math.hypot(p.getX(i), p.getZ(i)) < .1 ? 0 : 1, prof = (1.25 - .75 * y + .55 * Math.pow(y, 6)) * (.93 + l * .13) * off[k];
    p.setXYZ(i, Math.cos(an) * r * prof * cap + lean * y * y * h * .3, y * h - 4, Math.sin(an) * r * prof * cap); q.copy(l > .66 ? b : l > .3 ? a : d); c.push(q.r, q.g, q.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
}
const rocks = [];
{ const R = rng(77), gs = [];
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + .5 + R() * .5, d = 62 + R() * 52, x = Math.cos(a) * d, z = Math.sin(a) * d, r = 3.2 + R() * 2.4, h = 24 + R() * 26; gs.push(spire(100 + i * 31, h, r, R() - .5).translate(x, height(x, z), z)); rocks.push({ x, z, r: r * 1.12, h: height(x, z) + h * .8 }); }
  const m = new THREE.Mesh(merge(gs), rockMat); m.castShadow = m.receiveShadow = true; scene.add(m);
  const far = []; for (let i = 0; i < 19; i++) { const a = i / 19 * 6.283 + R() * .3, d = 300 + R() * 520, x = Math.cos(a) * d, z = Math.sin(a) * d, big = d / 300; far.push(spire(900 + i * 17, (22 + R() * R() * 105) * big, (8 + R() * 34) * big, (R() - .5) * .5).translate(x, 0, z)); }
  // arcos de piedra lejanos
  for (const [x, z, s, ry] of [[-120, 250, 1, .3], [210, 190, .8, 1.2], [-250, -120, 1.1, 1.7]]) { const g = new THREE.TorusGeometry(46 * s, 9 * s, 9, 30, Math.PI), p = g.attributes.position, c = [], a = C('#6b3d26'), b = C('#94603c'), q = new THREE.Color(); for (let i = 0; i < p.count; i++) { const k = .8 + R() * .4; p.setXYZ(i, p.getX(i) * k, p.getY(i) * (1 + .25 * R()), p.getZ(i) * (1 + R() * .5)); q.copy(a).lerp(b, Math.floor(p.getY(i) / 6) % 2 ? .8 : .1); c.push(q.r, q.g, q.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); far.push(g.rotateY(ry).translate(x, 2, z)); }
  scene.add(new THREE.Mesh(merge(far), rockMat));
}
// piedras sueltas, agrupadas en manchones
{ const R = rng(4242), N = coarse ? 1100 : 2600, g = new THREE.DodecahedronGeometry(1, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = .82 + .36 * Math.abs(Math.sin(p.getX(i) * 12.9 + p.getY(i) * 78.2 + p.getZ(i) * 37.7)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * .62, p.getZ(i) * k); } g.computeVertexNormals();
  const m = new THREE.InstancedMesh(g, hazy(new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true })), N), o = new THREE.Object3D(), q = C(0); let cx = 0, cz = 0;
  for (let i = 0; i < N; i++) { if (i % 14 === 0) { const a = R() * 6.283, d = Math.sqrt(R()) * 185; cx = Math.cos(a) * d; cz = Math.sin(a) * d; } const a = R() * 6.283, d = R() * R() * 17, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, s = .12 + Math.pow(R(), 5) * 1.35; o.position.set(x, height(x, z) + s * .12, z); o.rotation.set(R() * .7, R() * 6.283, R() * .7); o.scale.set(s * (1 + R() * .6), s, s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, q.set('#4a2917').lerp(C('#7d4a2b'), R())); }
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
// muro de tormenta
for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(K.arena + 14 + i * 12, K.arena + 9 + i * 12, 58 + i * 26, 120, 8, true), new THREE.ShaderMaterial({ vertexShader: S.stormVert, fragmentShader: S.stormFrag, uniforms: { ...U, uHead: headU, uSeed: { value: i } }, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.position.y = 26 + i * 13; m.renderOrder = 3 - i; scene.add(m); }

// ————— Serpiente —————
$('loadmsg').textContent = 'Despertando a la zonda…'; await nextFrame();

const piel = skinMaterial(hazy, U);
const MAXS = 330, SP = 2.5, DS = .5, MAXP = Math.ceil(MAXS * SP / DS) + 80;
const body = new Body(MAXS * SP, piel, scene);
const head = new THREE.Group(), rider = buildRider(); rider.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) hazy(o.material); });
rider.position.set(0, 4.42, -3); rider.scale.setScalar(.46); const BR = 4.4, mouth = buildMouth(BR, piel, hazy); head.add(rider, mouth); let openV = .25, biteT = 9, chewN = 3, lunge = 0; head.userData.nuca = true; scene.add(head);
const ribs = [new Ribbon(18, 3.6, .22, C('#8c795c'), scene), new Ribbon(14, 2.4, .16, C('#6b5a42'), scene)];

// ————— Arena en el aire —————
U.tMap = { value: tMap }; U.uTile = { value: TILE };
const air_ = makeSand(scene, U, coarse), debris = new Debris(scene, hazy, height), WD = V(.316, 0, .949);
const rnd = (a = 1) => (Math.random() - .5) * 2 * a, many = n => { n *= air_.k; return Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); };
const GS = () => .035 + Math.random() ** 3 * .12;
// corona de arena: cortina de granos hacia afuera más polvo que queda flotando
function crater(p, n, out, up, rad = 4) { const vx = Math.sin(yaw) * speed * .3, vz = Math.cos(yaw) * speed * .3;
  for (let i = many(n); i > 0; i--) { const a = Math.random() * 6.283, c = Math.cos(a), s = Math.sin(a), q = Math.pow(Math.random(), .6), o = out * (.25 + .9 * q), lobe = .7 + .3 * Math.sin(a * 5 + p.x); air_.grain(p.x + c * rad * (.6 + Math.random() * .5), p.y + rnd(.4), p.z + s * rad * (.6 + Math.random() * .5), c * o + vx, up * lobe * (.2 + Math.random()) * (1.15 - q * .5), s * o + vz, 1.4 + Math.random() * 1.3, GS(), .7 + Math.random() * .7); }
  for (let i = many(n / 26); i > 0; i--) { const a = Math.random() * 6.283, o = out * (.35 + Math.random() * .5); air_.puff(p.x + Math.cos(a) * rad, p.y + .6, p.z + Math.sin(a) * rad, Math.cos(a) * o + vx, up * .4 * Math.random(), Math.sin(a) * o + vz, 2 + Math.random() * 2.2, 2.2 + Math.random() * 2.4, .5, 1.2); } }
function sandAir(dt) {
  U.uGust.value = air_.gust = .62 + .38 * Math.sin(T * .31) * Math.sin(T * .77 + 1) + .3 * Math.max(0, Math.sin(T * .19 + 2)) + stormT * .8;
  const fx = Math.sin(yaw), fz = Math.cos(yaw), sx = Math.cos(yaw), sz = -Math.sin(yaw), alive = state === 'play' || state === 'title';
  if (alive && !air) { const e = speed / 25;
    // ola de proa: la mandíbula parte la arena y la vuelca hacia los lados
    for (let i = many(dt * 8500 * e); i > 0; i--) { const s = Math.random() < .5 ? -1 : 1, l = -4 + Math.random() * 14, w = l > 1 ? 4.2 * (1 - (l - 1) / 12) + .5 : 4.2, q = Math.random(), x = hd.x + fx * l + sx * s * w, z = hd.z + fz * l + sz * s * w; const o = (3 + 10 * q * q) * e; air_.grain(x, height(x, z) + .15 + Math.random() * .5, z, sx * s * o + fx * speed * .32, (2 + 8 * Math.random() * (1.1 - q * .5)) * e, sz * s * o + fz * speed * .32, .7 + Math.random() * .8, GS(), 1 + Math.random() * .8, .5); }
    for (let i = many(dt * 20 * e); i > 0; i--) { const s = Math.random() < .5 ? -1 : 1, l = -3 + Math.random() * 9, x = hd.x + fx * l + sx * s * 4.6, z = hd.z + fz * l + sz * s * 4.6; air_.puff(x, height(x, z) + .5, z, sx * s * 7 + fx * 7, 1.6 + Math.random() * 2.2, sz * s * 7 + fz * 7, 1.8 + Math.random() * 1.8, 1.6 + Math.random() * 1.9, .42, 1.3); } }
  if (alive) { // roce del cuerpo y arena que se escurre del lomo
    for (let i = many(dt * 2600); i > 0; i--) { const s0 = 4 + Math.random() * (len - 8), p = at(s0, _a), h = height(p.x, p.z), a = Math.random() * 6.283, c = Math.cos(a), s = Math.sin(a); if (p.y < h + 3) { const x = p.x + c * 4.4, z = p.z + s * 4.4; air_.grain(x, height(x, z) + .2, z, c * 3.2 + rnd(1.5), 1 + Math.random() * 2.6, s * 3.2 + rnd(1.5), .6 + Math.random() * .6, GS() * .8, 1.3, .6); } else air_.grain(p.x + c * 3.6, p.y + 1.6 + rnd(1.6), p.z + s * 3.6, c * 2 + rnd(1), rnd(1), s * 2 + rnd(1), 1.5 + Math.random(), GS(), .9, .8); }
    for (let i = many(dt * 9); i > 0; i--) { const p = at(8 + Math.random() * (len - 12), _a), a = Math.random() * 6.283; if (p.y < height(p.x, p.z) + 3) air_.puff(p.x + Math.cos(a) * 4.6, p.y + .3, p.z + Math.sin(a) * 4.6, Math.cos(a) * 3, 1, Math.sin(a) * 3, 2.4 + Math.random() * 1.6, 1.8 + Math.random() * 1.6, .24, 1.2); } }
  // viento: penachos en las crestas y granos que saltan a ras del suelo
  const cx = cam.position.x * .5 + hd.x * .5, cz = cam.position.z * .5 + hd.z * .5, g = air_.gust;
  for (let i = many(dt * 4200 * g); i > 0; i--) { const x = cx + rnd(80), z = cz + rnd(80), h = height(x, z), dn = h - height(x + WD.x * 5, z + WD.z * 5), upw = h - height(x - WD.x * 5, z - WD.z * 5);
    if (dn > 1.1 && upw > -.2) { for (let k = 0; k < 4; k++) air_.grain(x + rnd(.8), h + .1 + Math.random() * .35, z + rnd(.8), WD.x * 13 * g + rnd(1.4), 1 + Math.random() * 3.2, WD.z * 13 * g + rnd(1.4), 1 + Math.random() * 1.2, GS() * .65, .7, 1.25); if (Math.random() < .05) air_.puff(x, h + .5, z, WD.x * 11 * g, 1.2, WD.z * 11 * g, 1.8 + Math.random() * 1.6, 1.1 + Math.random() * 1.3, .2, 1.7, 1.4); }
    else if (Math.random() < .42) air_.grain(x, h + .06 + Math.random() * .25, z, WD.x * 9 * g + rnd(1.2), .6 + Math.random() * 1.8, WD.z * 9 * g + rnd(1.2), .5 + Math.random() * .5, GS() * .55, 1.1, 1.1); }
  air_.flush(); debris.update(dt);
}

// ————— Pencas: el alimento —————
const cry = [], geo = plantGeos(), penca = plantMaterial(hazy, U), mkP = g => { const m = new THREE.Mesh(g, penca); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
for (let i = 0; i < K.crystals; i++) cry.push({ m: mkP(geo.base), top: mkP(geo.crown), x: 0, y: 0, z: 0, g: 0, t: 9, air: false, sc: 1, ry: 0, fear: 0 });
const stump = mkP(geo.tall), prey = new THREE.Mesh(geo.base, penca); let stumpT = 0; stump.visible = prey.visible = false; prey.castShadow = true; head.add(prey); const prey0 = V(), preyR = V();
const birds = makeBirds(scene, hazy, U, K.crystals * 3), bo = new THREE.Object3D();
const LEAF = ['#043a86', '#0a66bd', '#062f66', '#3a86b8'].map(C), BLOOM = ['#0c6fd0', '#043f9a', '#4aa3e0'].map(C), CLOD = ['#6e3f22', '#8a5230'].map(C);
function chomp(c) { // arranca la planta y la lleva a la garganta
  biteT = 0; chewN = 0; lunge = 1; prey.geometry = c.air ? geo.crown : geo.base; prey0.set(c.x, c.air ? c.y : c.g, c.z).applyMatrix4(_m.copy(head.matrix).invert()); preyR.set(0, c.ry - yaw, 0); prey.userData.s = c.sc; prey.visible = true;
  if (c.air) { stump.position.set(c.x, c.g, c.z); stump.rotation.y = c.ry; stump.scale.setScalar(c.sc); stump.visible = true; stumpT = 9; } else { stamp(c.x, c.z, 6, 1.3); crater(_b.set(c.x, c.g, c.z), 420, 8, 11, 1.6); for (let i = 0; i < 14; i++) debris.put(_b, _c.set(rnd(9) + Math.sin(yaw) * 8, 5 + Math.random() * 9, rnd(9) + Math.cos(yaw) * 8), .4 + Math.random() * .5, CLOD[i % 2], true); }
  prey.userData.cols = c.air ? BLOOM : LEAF;
}
function mouthAt(x, y, z, o) { return o.set(x, y, z).applyMatrix4(head.matrix); }
function spit(n, f) { for (let i = 0; i < n; i++) { const s = Math.random() < .5 ? -1 : 1; mouthAt(s * (2.4 + Math.random() * 1.4), -.4 + rnd(.5), 3 + Math.random() * 7, _b); _c.copy(_r).multiplyScalar(s * (2 + Math.random() * 7) * f); _c.y += 2 + Math.random() * 7 * f; _c.x += Math.sin(yaw) * speed * (.55 + Math.random() * .35); _c.z += Math.cos(yaw) * speed * (.55 + Math.random() * .35); debris.put(_b, _c, .3 + Math.random() * .75, prey.userData.cols[i % prey.userData.cols.length]); } }
function eating(dt) {
  const b0 = biteT; biteT += dt; const b = biteT; lunge = damp(lunge, 0, 5, dt);
  if (prey.visible) { const t = clamp(b / .4, 0, 1), e = t * t * (3 - 2 * t), q = prey.userData.s; prey.position.set(prey0.x * (1 - e), lerp(prey0.y, -1.4, e), lerp(prey0.z, -3.5, e)); prey.rotation.set(-e * 1.25 + Math.sin(b * 46) * .07 * t, preyR.y, Math.sin(b * 38) * .1 * t); prey.scale.set(q * (1 - .45 * e), q * (1 - .35 * e), q * (1 - .45 * e)); if (t >= 1) prey.visible = false; }
  if (b0 < .17 && b >= .17) { spit(46, 1.15); A.sfx.bite(); shake = Math.max(shake, .55); for (let i = many(380); i > 0; i--) { mouthAt(rnd(3.6), -1 + rnd(.6), 1 + Math.random() * 9, _b); air_.grain(_b.x, _b.y, _b.z, rnd(5) + Math.sin(yaw) * speed * .6, Math.random() * 4, rnd(5) + Math.cos(yaw) * speed * .6, 1.3, GS(), .9); } }
  for (; chewN < 3 && b > .42 + chewN * .33; chewN++) { spit(8 - chewN * 2, .55); A.sfx.chew(); if (chewN === 2) pulses.push(0); }
  if (b < 1.7) for (let i = many(dt * 900 * (1 - b / 1.7)); i > 0; i--) { mouthAt(rnd(3.4), -1.6, 2 + Math.random() * 8, _b); air_.grain(_b.x, _b.y, _b.z, rnd(1) + Math.sin(yaw) * speed * .75, -1, rnd(1) + Math.cos(yaw) * speed * .75, 1, GS(), .8); }
  // apertura: anticipa, cierra de golpe, mastica
  const idle = .2 + jaw * .2 + (air ? .03 : 0) + Math.sin(T * 1.9) * .018, tgt = b < .1 ? .44 : b < .3 ? .015 : b < 1.4 ? .02 + .12 * Math.abs(Math.sin((b - .3) * 9.5)) * (1.4 - b) : idle; openV = damp(openV, tgt, b < .3 ? 34 : b < 1.4 ? 20 : 5, dt);
}
function placeCry(c, first) {
  for (let k = 0; k < 60; k++) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * (K.arena - 24), x = Math.cos(a) * d, z = Math.sin(a) * d; let ok = Math.hypot(x - hd.x, z - hd.z) > 32;
    for (const r of rocks) if (Math.hypot(x - r.x, z - r.z) < r.r + 9) ok = false; for (const o of cry) if (o !== c && Math.hypot(x - o.x, z - o.z) < 26) ok = false;
    for (let s = 0; s < len && ok; s += 3) { const p = at(s); if (Math.hypot(x - p.x, z - p.z) < 9) ok = false; }
    if (ok && !first && k < 45) { const dx = x - cam.position.x, dz = z - cam.position.z, D = Math.hypot(dx, dz); if (D < 120 && (dx * Math.sin(camYaw) + dz * Math.cos(camYaw)) / D > .55) ok = false; } // que no brote a la vista
    if (ok || k === 59) { c.x = x; c.z = z; break; } }
  c.air = !first && Math.random() < .28; { let lo = 1e9; for (let k = 0; k < 6; k++) lo = Math.min(lo, height(c.x + Math.cos(k * 1.047) * 1.3, c.z + Math.sin(k * 1.047) * 1.3)); c.g = lo - .55; } c.y = c.g + (c.air ? TOP : 1.6); c.t = 0; c.sc = c.air ? 1 : .95 + Math.random() * .35; c.ry = Math.random() * 6.283; c.fear = 0; c.m.geometry = c.air ? geo.tall : geo.base; c.top.visible = c.air;
  c.m.position.set(c.x, c.g, c.z); c.top.position.set(c.x, c.g + TOP, c.z); c.m.rotation.y = c.top.rotation.y = c.ry; c.m.scale.setScalar(c.sc);
}

// ————— Estado —————
let state = 'title', hd = V(), yaw = 0, steer = 0, vy = 0, air = false, speed = K.speed, len = K.startLen, want = K.startLen, pts = 0, lum = 0, combo = 0, comboT = 0, charge = 1, boosting = false, crossed = false, graze = 0, stormT = 0, slow = 1, slowT = 0, shake = 0, hit = 0, boostV = 0, deadT = 0, T = 0, dieWhy = '', roll = 0, jaw = 0, best = 0, tcam = 0, popped = 0;
try { best = +localStorage.getItem('zonda.best') || 0; } catch {}
const path = new Float32Array(MAXP * 3); let ph = 0, pn = 0, rem = 0; const pulses = [];
const pushP = (x, y, z) => { ph = (ph + 1) % MAXP; path[ph * 3] = x; path[ph * 3 + 1] = y; path[ph * 3 + 2] = z; if (pn < MAXP) pn++; };
function at(s, o = V()) { // punto del cuerpo a distancia s de la cabeza
  s = Math.max(0, s + rem); let f = s / DS, i = Math.min(Math.floor(f), pn - 2); f = Math.min(f - i, 1); const a = ((ph - i + MAXP) % MAXP) * 3, b = ((ph - i - 1 + MAXP) % MAXP) * 3;
  return o.set(lerp(path[a], path[b], f), lerp(path[a + 1], path[b + 1], f), lerp(path[a + 2], path[b + 2], f));
}
const RIDE = 1;
function reset() {
  yaw = Math.atan2(AZ.x, AZ.z) - .22; hd.set(-Math.sin(yaw) * 45, 0, -Math.cos(yaw) * 45); hd.y = height(hd.x, hd.z) + RIDE; len = want = K.startLen; pn = 0; rem = 0; vy = 0; air = false; steer = 0; speed = K.speed; pts = lum = combo = comboT = 0; charge = 1; pulses.length = 0; biteT = 9; chewN = 3; prey.visible = stump.visible = false; air_.clear(); stormT = hit = deadT = popped = 0; slow = 1; slowT = 0; stamps = []; clearTrack();
  for (let s = 420; s >= 0; s--) { const x = hd.x - Math.sin(yaw) * s * DS, z = hd.z - Math.cos(yaw) * s * DS; pushP(x, height(x, z) + RIDE, z); if (s < 90 && s % 3 === 0) stamp(x, z, 8, 1); }
  drawTrack(0); cry.forEach(c => { c.x = c.z = 999; }); cry.forEach(c => placeCry(c, true)); hud();
}
const input = { l: 0, r: 0, boost: 0, jump: 0, ax: 0 };
function jump() { if (air || charge < .45) return; charge -= .45; air = true; crossed = false; const f = V(Math.sin(yaw), 0, Math.cos(yaw)), sl = (height(hd.x + f.x * 3, hd.z + f.z * 3) - height(hd.x - f.x * 3, hd.z - f.z * 3)) / 6; vy = K.jumpV + clamp(sl, -.2, .5) * speed * .4; crater(hd, 2200, 11, 15, 4.2); stamp(hd.x, hd.z, 12.5, 1.3); shake = .6; A.sfx.jump(); }
function pop(t) { const e = document.createElement('span'); e.className = 'num'; e.textContent = t; $('pop').replaceChildren(e); setTimeout(() => e.remove(), 1300); }
function hud() { $('pts').textContent = pts; $('sub').textContent = `Récord ${Math.max(best, pts)}`; $('mul').textContent = '×' + combo; $('combo').style.opacity = combo > 1 && state === 'play' ? 1 : 0; }
function hits(p, y, neck = 23) { const m2 = 7.4 * 7.4; for (let s = neck; s < len - 4; s += 1) { at(s, _q); const dx = _q.x - p.x, dz = _q.z - p.z, dy = (_q.y - y) * 1.15, k = clamp((len - s) / 24, .35, 1); if (dx * dx + dz * dz + dy * dy < m2 * k) return s; } return 0; }
const _h = V(), _q = V(), _a = V(), _b = V(), _c = V(), _m = new THREE.Matrix4(), _r = V(), _u = V(), _f = V();
function autopilot() { // demo de la portada
  let bestC = 1e9, bs = 0, tg = null, td = 1e9; for (const c of cry) { if (c.air) continue; const d = Math.hypot(c.x - hd.x, c.z - hd.z); if (d < td) { td = d; tg = c; } } if (!tg) tg = { x: 0, z: 0 };
  for (const s of [0, -.4, .4, -1, 1]) { let y = yaw, x = hd.x, z = hd.z, c = Math.abs(s - steer) * 1.2; for (let k = 0; k < 14; k++) { y -= s * K.turn * .11; x += Math.sin(y) * speed * .11; z += Math.cos(y) * speed * .11; _a.set(x, 0, z); if (Math.hypot(x, z) > K.arena - 12) c += 60; for (const r of rocks) if (Math.hypot(x - r.x, z - r.z) < r.r + 7.5) c += 90; if (k % 2 && hits(_a, height(x, z) + RIDE)) c += 100 - k * 4; } c += Math.hypot(tg.x - x, tg.z - z) * .5; if (c < bestC) { bestC = c; bs = s; } }
  return bs;
}
function die(why) { state = 'dying'; dieWhy = why; deadT = 0; hit = 1; shake = calm ? .4 : 2; slow = .25; slowT = .9; A.sfx.die(); A.quiet(); crater(hd, 3200, 15, 17, 5); $('warn').hidden = true; if (pts > best) { best = pts; try { localStorage.setItem('zonda.best', best); } catch {} dieWhy += ' Es tu nuevo récord.'; } }

function step(raw) {
  slowT -= raw; slow = damp(slow, slowT > 0 ? slow : 1, 6, raw); if (slowT > 0 && slow > .9) slow = .35;
  const dt = raw * slow; T += dt; U.uTime.value = T; const live = state === 'play' || state === 'title';
  if (live) {
    const want01 = state === 'title' ? autopilot() : clamp(input.r - input.l + input.ax, -1, 1); steer = damp(steer, want01, 9, dt);
    boosting = state === 'play' && input.boost && charge > .02 && !air; if (boosting) charge = Math.max(0, charge - dt * .3); else charge = Math.min(1, charge + dt * .13);
    const base = Math.min(K.speedMax, K.speed + lum * .28); speed = damp(speed, base * (boosting ? K.boost : 1), 4, dt); yaw -= steer * K.turn * (air ? .7 : 1) * dt;
    const mv = speed * dt; hd.x += Math.sin(yaw) * mv; hd.z += Math.cos(yaw) * mv; const gy = height(hd.x, hd.z) + RIDE;
    if (air) { vy -= K.grav * dt; hd.y += vy * dt; if (vy < 0 && hd.y <= gy) { hd.y = gy; air = false; shake = calm ? .3 : 1.3; crater(hd, 5200, 19, 17, 5); for (let i = 0; i < 6; i++) stamp(hd.x + rnd(2), hd.z + rnd(2), 13.5, 1.5); A.sfx.land(); } }
    else { hd.y = damp(hd.y, gy, 16, dt); if (input.jump && state === 'play') jump(); } input.jump = 0;
    rem += mv; const n = Math.floor(rem / DS), px = path[ph * 3], py = path[ph * 3 + 1], pz = path[ph * 3 + 2]; for (let i = 1; i <= n; i++) { const k = i * DS / rem; pushP(lerp(px, hd.x, k), lerp(py, hd.y, k), lerp(pz, hd.z, k)); } rem -= n * DS;
    if (!air) for (let i = 0; i < Math.max(1, n); i += 2) stamp(hd.x - Math.sin(yaw) * i * DS, hd.z - Math.cos(yaw) * i * DS, 8, 1);
    len = Math.min(want, len + dt * 16, MAXS * SP - 12);
    // lumbre
    let near = 1e9;
    for (const c of cry) { c.t += dt; const dy = c.air ? c.y - hd.y : 0, d = Math.hypot(c.x - hd.x - Math.sin(yaw) * 8, c.z - hd.z - Math.cos(yaw) * 8, dy * .75); near = Math.min(near, d);
      if (d < 6.8 && c.t > .3 && (c.air || hd.y < c.g + 8)) { chomp(c); placeCry(c); 
        if (state === 'play') { lum++; combo = comboT > 0 ? Math.min(8, combo + 1) : 1; comboT = K.comboTime; const g = (c.wasAir = dy > 0 || Math.abs(dy) > 0 ? 30 : 10) * combo; pts += g; want += K.grow; charge = Math.min(1, charge + .3); hud(); if (g >= 40) pop('+' + g); } } }
    jaw = damp(jaw, near < 34 ? 1 : 0, 7, dt); eating(dt);
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) { combo = 0; hud(); } }
    // choques, cruces y roces
    if (state === 'play') {
      tod += dt / 48; _h.set(hd.x + Math.sin(yaw) * 5, hd.y, hd.z + Math.cos(yaw) * 5); if (hits(_h, hd.y)) die('Chocaste con tu propio cuerpo.');
      for (const r of rocks) if (Math.hypot(_h.x - r.x, _h.z - r.z) < r.r + 4 && hd.y < r.h) die('Te estrellaste contra la roca.');
      const R = Math.hypot(hd.x, hd.z); stormT = clamp((R - K.arena + 22) / 22, 0, 1); $('warn').hidden = stormT < .25; if (R > K.arena + 4 && state === 'play') die('La tormenta te tragó.');
      if (air && !crossed) for (let s = 26; s < len - 6; s += 1) { at(s, _q); if (hd.y > _q.y + 6 && Math.hypot(_q.x - hd.x, _q.z - hd.z) < 3) { crossed = true; pts += 50; slow = .35; slowT = calm ? 0 : .45; pop('Cruce +50'); hud(); A.sfx.cross(); break; } }
      graze -= dt; if (!air && graze <= 0 && state === 'play') for (let s = 40; s < len - 8; s += 1.5) { at(s, _q); if (Math.hypot(_q.x - hd.x, _q.z - hd.z) < 10.6) { graze = 3; pts += 15; pop('Al ras +15'); hud(); break; } }
    }
    A.drive(speed, air, stormT);
  } else if (state === 'dying') {
    deadT += dt; eating(dt); for (let i = many(dt * 5200 * Math.max(0, 1 - deadT / 2)); i > 0; i--) { const p = at(Math.random() * len, _a), a = Math.random() * 6.283, x = p.x + Math.cos(a) * 4.5, z = p.z + Math.sin(a) * 4.5; air_.grain(x, height(x, z) + .2, z, Math.cos(a) * 3.5, 2 + Math.random() * 5, Math.sin(a) * 3.5, 1.2, GS(), 1.1); }
    for (let i = many(dt * 40); i > 0; i--) { const p = at(Math.random() * len, _a), a = Math.random() * 6.283; air_.puff(p.x + Math.cos(a) * 4, height(p.x, p.z) + .8, p.z + Math.sin(a) * 4, Math.cos(a) * 4, 2.5, Math.sin(a) * 4, 3, 3, .45, 1.4); }
    if (deadT > 1.9) { state = 'over'; $('opts').textContent = pts; $('omsg').textContent = `${dieWhy} Comió ${lum} ${lum === 1 ? 'penca' : 'pencas'}.`; $('over').hidden = false; $('hud').hidden = true; $('pause').hidden = true; $('touch').classList.remove('on'); $('again').focus({ preventScroll: true }); }
  }
  for (let i = pulses.length - 1; i >= 0; i--) { pulses[i] += dt * 38; if (pulses[i] > len) pulses.splice(i, 1); }
  if (stumpT > 0 && (stumpT -= dt) <= 0) stump.visible = false; sandAir(dt); shake = damp(shake, 0, 4, raw); hit = damp(hit, state === 'dying' ? .5 : 0, 2.5, raw); boostV = damp(boostV, boosting ? 1 : air ? .35 : 0, 5, raw); setSky();
  pose(dt); camera(raw); drawTrack(dt);
}
const tint = new THREE.Color();
function basis(f, bank) { _r.crossVectors(UP, f).normalize(); _u.crossVectors(f, _r); if (bank) { const c = Math.cos(bank), s = Math.sin(bank), x = _r.clone(); _r.multiplyScalar(c).addScaledVector(_u, s); _u.multiplyScalar(c).addScaledVector(x, -s); } _m.makeBasis(_r, _u, f); }
function pose(dt) {
  const dead = state === 'dying' || state === 'over'; roll = damp(roll, steer * .26, 6, dt || .016);

  at(6, _c); const fw = V().subVectors(hd, _c).normalize(), sd = V().crossVectors(UP, fw).normalize();
  // delante del punto de guía el cuerpo sigue de largo, se curva con el giro y hunde la punta
  const spine = (s, o) => { if (s >= 0) { at(s, o); o.y += lift(s); return o; } const q = s * s; o.copy(hd).addScaledVector(fw, -s).addScaledVector(sd, -steer * q * .016); o.y += lift(0); return o; };
  const LIFT = 1.7, sink = dead ? THREE.MathUtils.smoothstep(deadT, .1, 2.6) * 9 : 0, lift = s => -sink + (LIFT + Math.sin(Math.min(1, lunge) * 3.14) * 1.1) * (1 - THREE.MathUtils.smoothstep(s, 0, 22)); // el cuello se levanta para que la boca asome
  let n = 0; for (; n < body.n; n++) {
    const s = body.S[n], L = len - s; if (L < 0) break; spine(s, _a); spine(s - 1.5, _b); spine(s + 1.5, _c); _f.subVectors(_b, _c).normalize(); let pu = 0; for (const p of pulses) pu += Math.exp(-(((s - p) / 4.5) ** 2));
    const tail = Math.pow(clamp(L / 30, .003, 1), .7), z = tail * (1 + pu * .16); basis(_f, s < 16 ? -roll * (1 - Math.max(0, s) / 16) : 0);
    body.ring(n, _a, _r, _u, _f, BR * z, 0, 1, 1);
  }
  body.done(0, n);
  at(0, _a); at(5, _c); _f.subVectors(hd, _c).normalize(); basis(_f, -roll); head.matrixAutoUpdate = false; head.matrix.copy(_m).setPosition(hd.x, hd.y + lift(0), hd.z); head.visible = true; head.matrixWorldNeedsUpdate = true; head.updateMatrixWorld(true);
  mouth.userData.open(openV, Math.sin(T * 2.3) * .1);
  { const B = rider.userData.torso; B.rotation.set((air ? clamp(vy * -.006, -.16, .16) : 0) + boostV * .1 + Math.sin(T * 9) * .012, 0, -steer * .13); B.position.set(steer * -.1, -Math.min(shake, 1.3) * .14 + Math.sin(T * 9) * .02, 0); rider.rotation.z = -steer * .16; } rider.updateMatrixWorld(true);
  ribs.forEach((r, i) => { r.m.visible = head.visible; r.update(_a.set(i ? .12 : -.12, 2.32, .02).applyMatrix4(rider.matrixWorld), _r, Math.min(dt, .03) || .001, T, i * 2); });
  // aves que planean sobre las plantas y se espantan cuando llega la bestia
  cry.forEach((c, i) => { const D = Math.hypot(c.x - hd.x, c.z - hd.z); c.fear = damp(c.fear, D < 48 ? 1 : 0, D < 48 ? 1.6 : .4, dt || .016);
    for (let k = 0; k < 3; k++) { const w = .42 + k * .07, a = T * w * (k % 2 ? -1 : 1) + i * 2 + k * 2.1, R = 8 + k * 3.2 + c.fear * 26, x = c.x + Math.cos(a) * R, z = c.z + Math.sin(a) * R, d = k % 2 ? -1 : 1; bo.position.set(x, c.g + 23 + k * 3 + c.fear * 20 + Math.sin(T * .7 + k + i) * 1.4, z); bo.rotation.set(0, Math.atan2(-Math.sin(a) * d, Math.cos(a) * d), d * -.3, 'YXZ'); bo.scale.setScalar(.95); bo.updateMatrix(); birds.setMatrixAt(i * 3 + k, bo.matrix); } }); birds.instanceMatrix.needsUpdate = true;
  headU.value.copy(hd); sandU.uOrigin.value.set(Math.round((hd.x) / cell) * cell, Math.round(hd.z / cell) * cell);
  sun.target.position.copy(hd); sun.position.copy(hd).addScaledVector(U.uSunDir.value, 230);
}
const cp = V(), cl = V(), cq = V(), lq = V(); let camYaw = 0, camInit = false, fov = 58;
function camera(dt) {
  const zoom = 1 + clamp((len - 40) / 420, 0, .55), port = innerWidth < innerHeight ? 1.25 : 1;
  if (state === 'title') { tcam += dt; const a = Math.atan2(-AZ.x, -AZ.z) + .25 + Math.sin(tcam * .11) * .55, r = 32 + Math.sin(tcam * .17) * 5; cq.set(hd.x + Math.sin(a) * r * port, 0, hd.z + Math.cos(a) * r * port); cq.y = Math.max(height(cq.x, cq.z) + 2.2, hd.y + 1 + Math.sin(tcam * .13) * 2); lq.copy(hd); lq.y -= 4.5; lq.x -= Math.sin(yaw) * 5; lq.z -= Math.cos(yaw) * 5; }
  else if (state === 'dying' || state === 'over') { tcam += dt; const a = camYaw + Math.PI + tcam * .09; cq.set(hd.x + Math.sin(a) * 52, hd.y + 30, hd.z + Math.cos(a) * 52); lq.copy(hd); lq.y -= 4; }
  else { const dy = Math.atan2(Math.sin(yaw - camYaw), Math.cos(yaw - camYaw)); camYaw += dy * (1 - Math.exp(-dt * 3.6)); const r = 37 * zoom * port; cq.set(hd.x - Math.sin(camYaw) * r, 0, hd.z - Math.cos(camYaw) * r); cq.y = Math.max(hd.y * .55 + height(hd.x, hd.z) * .45 + 17.5 * zoom, height(cq.x, cq.z) + 10.5); lq.set(hd.x + Math.sin(yaw) * 16, hd.y * .6 + height(hd.x, hd.z) * .4 + 3.5, hd.z + Math.cos(yaw) * 16); }
  const k = state === 'play' ? 7 : 2.2; if (!camInit) { cp.copy(cq); cl.copy(lq); camInit = true; } for (const a of ['x', 'y', 'z']) { cp[a] = damp(cp[a], cq[a], k, dt); cl[a] = damp(cl[a], lq[a], k * 1.3, dt); }
  cp.y = Math.max(cp.y, height(cp.x, cp.z) + 1.8); cam.position.copy(cp); const sh = calm ? shake * .15 : shake; cam.position.x += Math.sin(T * 71) * sh * .5; cam.position.y += Math.sin(T * 83) * sh * .5; cam.up.set(0, 1, 0); cam.lookAt(cl); if (state === 'play' && !calm) cam.rotateZ(-steer * .05);
  fov = damp(fov, 58 + boostV * (calm ? 3 : 15), 5, dt); cam.fov = fov; cam.updateProjectionMatrix(); U.uPxW.value = 2 * Math.tan(fov * Math.PI / 360) / (innerHeight * ratio);
}

// ————— Imagen final —————
const comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: coarse ? 0 : 4 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .42, .65, 1.05), fin = new ShaderPass(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uSun: { value: V() }, uRay: { value: V(1, .7, .5) }, uT: { value: 0 }, uBoost: { value: 0 }, uHit: { value: 0 }, uAspect: { value: 1 } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: S.finalFrag }));
comp.addPass(new RenderPass(scene, cam)); comp.addPass(bloom); comp.addPass(fin);
function size() { const w = innerWidth, h = innerHeight; if (!w || !h) return; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); comp.setPixelRatio(ratio); comp.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }
addEventListener('resize', size); size();
function draw() {
  const u = fin.uniforms; _a.copy(cam.position).addScaledVector(U.uSunDir.value, 1000).project(cam); cam.getWorldDirection(_b); const vis = clamp((_b.dot(U.uSunDir.value) - .35) * 2.2, 0, 1); u.uSun.value.set(_a.x * .5 + .5, _a.y * .5 + .5, vis); u.uRay.value.set(U.uSunCol.value.r, U.uSunCol.value.g, U.uSunCol.value.b).multiplyScalar(.45); u.uT.value = T; u.uBoost.value = calm ? 0 : boostV; u.uHit.value = hit; comp.render();
}
const rc = $('radar').getContext('2d');
function radar() { const c = 128, k = 118 / (K.arena + 4); rc.clearRect(0, 0, 256, 256); rc.save(); rc.translate(c, c); rc.fillStyle = '#24120a99'; rc.beginPath(); rc.arc(0, 0, 122, 0, 7); rc.fill(); rc.strokeStyle = stormT > .25 ? '#e0304a' : '#fff3e666'; rc.lineWidth = stormT > .25 ? 6 : 2.5; rc.stroke(); rc.rotate(camYaw + Math.PI); const X = x => x * k, Y = z => z * k; // arriba = hacia donde mira la cámara
  rc.fillStyle = '#fff3e655'; for (const r of rocks) { rc.beginPath(); rc.arc(X(r.x), Y(r.z), r.r * k + 1, 0, 7); rc.fill(); }
  rc.strokeStyle = '#fff3e6'; rc.lineWidth = 5; rc.lineCap = rc.lineJoin = 'round'; rc.beginPath(); for (let s = 0; s < len; s += 5) { at(s, _q); s ? rc.lineTo(X(_q.x), Y(_q.z)) : rc.moveTo(X(_q.x), Y(_q.z)); } rc.stroke();
  for (const q of cry) { rc.fillStyle = q.air ? '#b9dcff' : '#4aa0f0'; rc.beginPath(); rc.arc(X(q.x), Y(q.z), 7, 0, 7); rc.fill(); } rc.fillStyle = '#e0304a'; rc.beginPath(); rc.arc(X(hd.x), Y(hd.z), 8, 0, 7); rc.fill(); rc.restore(); }

// ————— Entrada y pantallas —————
function play() { A.start(); state = 'play'; reset(); tod = 0; camYaw = yaw; camInit = false; for (const i of ['title', 'over', 'paused']) $(i).hidden = true; $('hud').hidden = $('pause').hidden = false; $('touch').classList.add('on'); document.activeElement?.blur(); }
let was = null; function pause(on) { if (on && state === 'play') { was = 'play'; state = 'paused'; $('paused').hidden = false; A.quiet(); $('resume').focus(); } else if (!on && state === 'paused') { state = 'play'; $('paused').hidden = true; document.activeElement?.blur(); } input.l = input.r = input.boost = input.ax = 0; }
const keys = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ShiftLeft: 'boost', ShiftRight: 'boost', ArrowUp: 'boost', KeyW: 'boost' };
addEventListener('keydown', e => { if (e.target.closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return; if (keys[e.code]) { input[keys[e.code]] = 1; e.preventDefault(); } else if (e.code === 'Space') { e.preventDefault(); if (e.repeat) return; if (state === 'play') input.jump = 1; else if (state === 'title') play(); } else if (e.code === 'Enter' && (state === 'title' || state === 'over')) play(); else if (e.code === 'KeyP' || e.code === 'Escape') pause(state === 'play'); else if (e.code === 'KeyM') $('mute').click(); });
addEventListener('keyup', e => { if (keys[e.code]) input[keys[e.code]] = 0; }); addEventListener('blur', () => pause(true)); document.addEventListener('visibilitychange', () => document.hidden && pause(true));
$('play').onclick = $('again').onclick = play; $('resume').onclick = () => pause(false); $('pause').onclick = () => pause(true);
$('mute').onclick = () => { const m = $('mute').getAttribute('aria-pressed') !== 'true'; $('mute').setAttribute('aria-pressed', m); $('mute').textContent = m ? 'Activar sonido' : 'Silenciar'; A.mute(m); $('mute').blur(); };
let tid = null, tx = 0; const vw = $('view'); vw.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; tid = e.pointerId; tx = e.clientX; }); addEventListener('pointermove', e => { if (e.pointerId === tid) input.ax = clamp((e.clientX - tx) / 55, -1, 1); }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (e.pointerId === tid) { tid = null; input.ax = 0; } });
$('tjump').addEventListener('pointerdown', () => { input.jump = 1; }); $('tboost').addEventListener('pointerdown', () => { input.boost = 1; }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) $('tboost').addEventListener(n, () => { input.boost = 0; });

reset(); tod = 0; for (let i = 0; i < 40; i++) step(1 / 30);
renderer.compile(scene, cam); draw(); $('title').hidden = false; $('load').style.opacity = 0; setTimeout(() => $('load').remove(), 900);
let last = performance.now(), slowF = 0, frames = 0;
function loop(now) {
  if (window.__stop) return; requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; const dt = Math.max(0, Math.min(raw, .05));
  if (state !== 'paused') step(dt); draw(); if (state === 'play' && ++frames % 2) { $('cfill').style.transform = `scaleX(${charge})`; $('cfill').style.background = charge < .45 ? '#e0304a' : ''; $('cbar').style.transform = `scaleX(${Math.max(0, comboT / K.comboTime)})`; radar(); }
  if (raw > .024 && raw < .3) slowF++; else slowF = Math.max(0, slowF - .5); if (slowF > 50 && ratio > .6) { ratio *= .82; slowF = 0; size(); } // calidad adaptable
}
requestAnimationFrame(loop);
window.__zonda = { scene, cam, renderer, comp, THREE, step, draw, play, radar, auto: () => { const s = autopilot(); input.l = s < 0 ? -s : 0; input.r = s > 0 ? s : 0; }, input, set tod(v) { tod = v; }, set want(v) { want = v; len = v; }, get s() { return { state, pts, lum, len, air, hd: hd.toArray(), dieWhy, combo }; } };
}
main().catch(e => { console.error(e); $('loadmsg').textContent = 'No se pudo iniciar el 3D. Probá con un navegador actualizado y la aceleración gráfica activada.'; });
