// Mapa de dunas: altura, pendiente y horizonte solar, precalculados en una textura que se repite.
import * as THREE from 'three';
export const TILE = 768, W = 1024;
const P = new Float32Array(65536);
{ let s = 1337; for (let i = 0; i < P.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; P[i] = s / 4294967296; } }
function noise(x, z, n, k) { // ruido de valor periódico, n celdas por mosaico
  x = (x / TILE + .5) * n; z = (z / TILE + .5) * n;
  const xi = Math.floor(x), zi = Math.floor(z); let fx = x - xi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const w = v => ((v % n) + n) % n, g = (a, b) => P[(w(a) * 157 + w(b) * 7919 + k * 3571) & 65535];
  const a = g(xi, zi), b = g(xi + 1, zi), c = g(xi, zi + 1), d = g(xi + 1, zi + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
function dune(ph) { // barlovento largo, cara de deslizamiento corta
  const s = ph - Math.floor(ph), c = .7;
  const u = s < c ? s / c : 1 - (s - c) / (1 - c);
  return u * u * (3 - 2 * u) * .55 + Math.pow(u, 1.4) * .45;
}
function rawH(x, z) {
  const warp = noise(x, z, 5, 1) * 1.5 + noise(x, z, 13, 2) * .45;
  const amp = 3 + 9.5 * noise(x, z, 7, 3);
  const a = dune((3 * x + 9 * z) / TILE + warp) * amp;
  const b = dune((-5 * x + 17 * z) / TILE + warp * 1.6 + 3) * 2.2 * noise(x, z, 9, 4);
  return a + b + noise(x, z, 4, 5) * 7 + noise(x, z, 40, 6) * .5;
}
export const H = new Float32Array(W * W);
export function height(x, z) {
  let u = (x / TILE + .5) * W - .5, v = (z / TILE + .5) * W - .5;
  const i = Math.floor(u), j = Math.floor(v); u -= i; v -= j;
  const m = W - 1, i0 = i & m, i1 = (i + 1) & m, j0 = (j & m) * W, j1 = ((j + 1) & m) * W;
  return (H[j0 + i0] * (1 - u) + H[j0 + i1] * u) * (1 - v) + (H[j1 + i0] * (1 - u) + H[j1 + i1] * u) * v;
}
export function buildMap(az) { // az: dirección horizontal hacia el sol
  const st = TILE / W, m = W - 1;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) H[j * W + i] = rawH((i + .5) * st - TILE / 2, (j + .5) * st - TILE / 2);
  for (let k = 0; k < 2; k++) { // suavizado leve de crestas
    const S = H.slice();
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const J = j * W, a = ((j + 1) & m) * W, b = ((j - 1) & m) * W, r = (i + 1) & m, l = (i - 1) & m;
      H[J + i] = S[J + i] * .4 + (S[J + r] + S[J + l] + S[a + i] + S[b + i]) * .15;
    }
  }
  const D = new Uint16Array(W * W * 4), hf = THREE.DataUtils.toHalfFloat;
  const steps = []; for (let d = 2; d < 110; d *= 1.27) steps.push([Math.round(az.x * d / st), Math.round(az.z * d / st), d]);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const J = j * W, o = J + i, h = H[o]; let t = 0;
    for (const s of steps) { const q = (H[((j + s[1]) & m) * W + ((i + s[0]) & m)] - h) / s[2]; if (q > t) t = q; }
    D[o * 4] = hf(h);
    D[o * 4 + 1] = hf((H[J + ((i + 1) & m)] - H[J + ((i - 1) & m)]) / (2 * st));
    D[o * 4 + 2] = hf((H[((j + 1) & m) * W + i] - H[((j - 1) & m) * W + i]) / (2 * st));
    D[o * 4 + 3] = hf(t);
  }
  const tx = new THREE.DataTexture(D, W, W, THREE.RGBAFormat, THREE.HalfFloatType);
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.magFilter = tx.minFilter = THREE.LinearFilter; tx.needsUpdate = true;
  return tx;
}
