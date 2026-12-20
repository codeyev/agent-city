// Trees (park, forest, roadside) and the mountains behind the city
import * as THREE from 'three';
import { patch, NOISE } from './city.js';
import { CITY } from './config.js';

const rnd = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// palm: thin trunk and ten drooping fronds; colour is per vertex so the trunk stays brown
function palm() {
  const P = [], C = [], I = [], v = (x, y, z, c) => { P.push(x, y, z); C.push(...c); return P.length / 3 - 1; }, wood = [1.5, 0.95, 0.75], leaf = [1, 1, 1], tip = [1.25, 1.2, 0.8];
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283, b = (i + 1) / 5 * 6.283, o = [[a, 0.1, 0], [b, 0.1, 0], [b, 0.06, 1.75], [a, 0.06, 1.75]].map(([t, q, y]) => v(Math.cos(t) * q + y * 0.04, y, Math.sin(t) * q, wood)); I.push(o[0], o[2], o[1], o[0], o[3], o[2]); }
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + (i % 2) * 0.12, up = i % 2 ? 0.42 : 0.18, at = (t, w) => { const q = 1.12 * t, y = 1.75 + up * Math.sin(t * 2.4) * 1.1 - t * t * (i % 2 ? 0.45 : 0.75); return [Math.cos(a) * q - Math.sin(a) * w + 0.07, y, Math.sin(a) * q + Math.cos(a) * w]; }; const p = [v(...at(0, 0), leaf), v(...at(0.4, 0.16), leaf), v(...at(0.4, -0.16), leaf), v(...at(0.78, 0.12), leaf), v(...at(0.78, -0.12), leaf), v(...at(1, 0), tip)]; for (const [x, y, z] of [[0, 1, 2], [1, 3, 2], [2, 3, 4], [3, 5, 4]]) I.push(p[x], p[y], p[z]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); const o = g.toNonIndexed(); o.computeVertexNormals(); for (let i = 0, n = o.attributes.normal; i < n.count; i++) if (i >= 30) n.setXYZ(i, n.getX(i) * 0.4, Math.abs(n.getY(i)) + 0.5, n.getZ(i) * 0.4); return o; // keep the underside of the leaf from looking black
}

export function createTrees(group, { data, K, heightAt, isSea, keepOut, density, roads, WIDTH }) {
  const { bx, bz } = data, MAX = 14000;
  // map of what is under buildings and roads: trees do not grow there
  const R = 3, w = Math.ceil(2 * bx * R), h = Math.ceil(2 * bz * R), c = Object.assign(document.createElement('canvas'), { width: w, height: h }), k = c.getContext('2d', { willReadFrequently: true });
  const path = (a, from) => { k.beginPath(); for (let i = from; i < a.length; i += 2) k[i > from ? 'lineTo' : 'moveTo']((a[i] / K + bx) * R, (a[i + 1] / K + bz) * R); };
  const read = () => k.getImageData(0, 0, w, h).data;
  k.fillStyle = '#f00'; k.strokeStyle = '#f00'; k.lineWidth = 2.4; for (const b of data.buildings) { path(b, 1); k.fill(); k.stroke(); } for (const s of Object.values(data.special)) { path(s.ring, 0); k.fill(); k.stroke(); }
  for (const r of data.roads) if (r[0] >= 0) { path(r, 2); k.lineWidth = (WIDTH[r[0]] + 0.5) * R; k.stroke(); }
  const taken = read(); k.clearRect(0, 0, w, h); k.fillStyle = '#0f0'; for (const p of data.parks) { path(p, 0); k.fill(); } k.fillStyle = '#00f'; for (const p of data.woods ?? []) { path(p, 0); k.fill(); } const green = read();
  const px = (d, x, z, ch) => { const i = Math.floor((x + bx) * R), j = Math.floor((z + bz) * R); return i < 0 || j < 0 || i >= w || j >= h ? 255 : d[(j * w + i) * 4 + ch]; };
  const spots = [], put = (x, z, s, kind) => { if (spots.length < MAX && Math.abs(x) < bx - 1 && Math.abs(z) < bz - 1 && !px(taken, x, z, 0) && !isSea(x, z) && !keepOut.some(([a, b, r]) => Math.hypot(x - a, z - b) < r)) spots.push([x, z, s, kind]); };
  const step = 3.1 / density; let n = 0;
  for (let z = -bz; z < bz; z += step) for (let x = -bx; x < bx; x += step) { const a = x + rnd(n++) * step, b = z + rnd(n++) * step, g = px(green, a, b, 1), f = px(green, a, b, 2); if (f > 128 || (g > 128 && rnd(n) < 0.42)) put(a, b, 0.8 + rnd(n * 3) * 0.7, f > 128 && rnd(n * 7) > 0.45 ? 1 : 0); }
  for (const r of roads) if (r.cls >= 0 && r.cls < 4) for (let i = 1; i < r.pts.length; i++) { const [a, b] = [r.pts[i - 1], r.pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, gap = 5.2 / density; for (let s = rnd(i + n) * gap; s < L; s += gap) for (const e of [-1, 1]) { n++; if (rnd(n) > 0.62) continue; const o = (WIDTH[r.cls] / 2 + 0.85) * e; put(a[0] + (b[0] - a[0]) * s / L + nx * o, a[1] + (b[1] - a[1]) * s / L + nz * o, 0.62 + rnd(n * 3) * 0.4, 0); } }
  if (CITY.palms) for (const [i, t] of spots.entries()) t[3] = px(green, t[0], t[1], 1) > 128 && rnd(i * 1.7) < 0.3 ? 0 : 2; // palms on streets, mixed in the park
  // broadleaf tree and fir
  const crown = new THREE.IcosahedronGeometry(0.75, 0).scale(1, 1.25, 1).translate(0, 1.15, 0), fir = new THREE.ConeGeometry(0.62, 2.5, 6).translate(0, 1.25, 0);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), palmMat = new THREE.MeshStandardMaterial({ roughness: 0.8, vertexColors: true, side: THREE.DoubleSide }), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  [[crown, 0, ['#5c7f3a', '#6f9145', '#4d7036', '#86a04e', '#57793f']], [fir, 1, ['#2f5638', '#3a6340', '#27492f']], [CITY.palms ? palm() : null, 2, ['#6c8f3e', '#5d8238', '#7a9a48', '#527533']]].forEach(([geo, kind, pal]) => {
    const list = spots.filter((s) => s[3] === kind); if (!list.length) return; const mesh = new THREE.InstancedMesh(geo, kind === 2 ? palmMat : mat, list.length); mesh.castShadow = mesh.receiveShadow = true;
    list.forEach(([x, z, s], i) => { mesh.setMatrixAt(i, m4.compose(new THREE.Vector3(x, heightAt(x, z) - 0.1, z), q.setFromAxisAngle(UP, rnd(i) * 6.3), new THREE.Vector3(s, s * (0.9 + rnd(i * 5) * 0.4), s))); mesh.setColorAt(i, col.set(pal[Math.floor(rnd(i * 2.3) * pal.length)])); });
    mesh.frustumCulled = false; group.add(mesh);
  });
}

// Mountains: from real terrain, the part of the range standing on the table south of the city. Horizontal scale is compressed 3 times.
export function createRidge(group, env, { w, h, d }, bz, tableY) {
  const W = 1760, D = 560, Z0 = bz + 7, K = 0.074, BASE = 1150, S = THREE.MathUtils.smoothstep;
  const at = (i, j) => { const u = i / (w - 1), v = j / (h - 1), edge = S(u, 0, 0.14) * S(1 - u, 0, 0.14) * S(v, 0, 0.16) * S(1 - v, 0, 0.1); return Math.max(0, d[j * w + i] - BASE) * K * edge; };
  const geo = new THREE.PlaneGeometry(W, D, w - 1, h - 1); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, Z0 + D / 2); const p = geo.attributes.position, e = new Float32Array(p.count);
  for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i++) { const y = at(k, j); p.setY(i, tableY + y - 2.5 * Math.max(0, 1 - y / 1.5)); e[i] = y / K + BASE; }
  geo.setAttribute('aE', new THREE.BufferAttribute(e, 1)); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, patch(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 }), {
    uniforms: { uNight: env.uniforms.uNight, uGold: env.uniforms.uGold },
    vPars: 'attribute float aE; varying float vE; varying vec3 vN2,vP2;', vMain: 'vE=aE; vN2=normal; vP2=position;', fPars: NOISE + 'varying float vE; varying vec3 vN2,vP2; uniform float uNight,uGold;',
    fColor: /* glsl */`
      float n=fbm(vP2.xz*.09), m=fbm(vP2.xz*.5+7.), st=normalize(vN2).y; float e=vE+(n-.5)*620.;
      vec3 c=mix(vec3(.24,.24,.09),vec3(.022,.06,.026),smoothstep(1400.,1800.,e)); c=mix(c,vec3(.13,.15,.05),smoothstep(2450.,2800.,e)); c=mix(c,mix(vec3(.075,.07,.068),vec3(.19,.175,.16),m),smoothstep(2850.,3200.,e));
      float snow=smoothstep(2950.,3450.,e+(m-.5)*500.)*smoothstep(.34,.62,st+(m-.5)*.25); c=mix(c,vec3(.80,.85,.93),snow);
      diffuseColor.rgb=c*mix(1.,.55,uNight);`,
    fEmissive: 'totalEmissiveRadiance+=vec3(.10,.17,.42)*snow*uNight*.55+vec3(1.,.36,.22)*snow*uGold*.16;',
  }));
  mesh.receiveShadow = true; group.add(mesh);
  return { heightAt: (x, z) => { const u = (x + W / 2) / W, v = (z - Z0) / D; return u <= 0 || u >= 1 || v <= 0 || v >= 1 ? tableY : tableY + at(Math.round(u * (w - 1)), Math.round(v * (h - 1))); } };
}
