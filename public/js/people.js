// People in the street. Next to each department there is one person per project: a green circle means working, yellow means on a break.
// The rest are residents walking along the roads.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch } from './city.js';

const WALK = 170, MAX = 96;
const rnd = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

function body() {
  const part = (geo, id, x, y, z, skin) => { geo.translate(x, y, z); const n = geo.attributes.position.count, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = id; a[i * 2 + 1] = skin ? 1 : 0; } geo.setAttribute('aPart', new THREE.BufferAttribute(a, 2)); geo.deleteAttribute('uv'); return geo.index ? geo.toNonIndexed() : geo; };
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 7);
  return mergeGeometries([part(cap(0.125, 0.2).scale(1, 1, 0.72), 0, 0, 0.64, 0), part(new THREE.SphereGeometry(0.1, 10, 8), 0, 0, 0.92, 0, true), part(cap(0.056, 0.36), 1, -0.07, 0.24, 0), part(cap(0.056, 0.36), 2, 0.07, 0.24, 0), part(cap(0.04, 0.26), 3, -0.175, 0.62, 0), part(cap(0.04, 0.26), 4, 0.175, 0.62, 0)]);
}

export function createPeople(scene, env, city) {
  const { heightAt, isSea, data } = city, K = data.p, N = WALK + MAX;
  const geo = body(), aW = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2); geo.setAttribute('aW', aW);
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.8 }), {
    uniforms: { uTime: env.uniforms.uTime, uNight: env.uniforms.uNight },
    vPars: 'attribute vec2 aPart; attribute vec2 aW; uniform float uTime; varying float vSkin;',
    vMain: 'vSkin=aPart.y; { float q=aPart.x; if(q>.5){ float piv=q<2.5?.46:.76; float sg=(q<1.5||q>3.5)?1.:-1.; float a=sin(uTime*7.+aW.x)*aW.y*.62*sg; float y=transformed.y-piv, z=transformed.z; transformed.y=piv+y*cos(a)-z*sin(a); transformed.z=y*sin(a)+z*cos(a); } else transformed.y+=abs(cos(uTime*7.+aW.x))*aW.y*.025; }',
    fPars: 'varying float vSkin; uniform float uNight;', fColor: 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.66,.5),vSkin);', fEmissive: 'totalEmissiveRadiance+=diffuseColor.rgb*uNight*.42;',
  });
  const men = new THREE.InstancedMesh(geo, mat, N); men.castShadow = true; men.frustumCulled = false; scene.add(men);
  const discs = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false }), MAX); discs.frustumCulled = false; discs.renderOrder = 3; scene.add(discs);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), col = new THREE.Color();
  for (let i = 0; i < N; i++) { men.setMatrixAt(i, m4.makeScale(0, 0, 0)); men.setColorAt(i, col.set('#fff')); } for (let i = 0; i < MAX; i++) { discs.setMatrixAt(i, m4.makeScale(0, 0, 0)); discs.setColorAt(i, col); }

  // ---------- walkers: pedestrian paths and small streets
  const CLOTH = ['#e8e2d4', '#2f4d8f', '#b23a3a', '#3b3f4a', '#d9a441', '#4f7f6a', '#8a6fb0', '#f2f2f2', '#27496d'];
  const lanes = data.roads.filter((r) => r[0] <= 1).map((r) => { const pts = []; for (let i = 2; i < r.length; i += 2) pts.push([r[i] / K, r[i + 1] / K]); const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, len, L: len.at(-1), foot: r[0] < 0 }; }).filter((r) => r.L > 14);
  const walkers = []; let homes = '';
  function settle(hubs) { // more people around the buildings
    walkers.length = 0; const near = lanes.map((r) => { const c = r.pts[r.pts.length >> 1]; return { r, d: Math.min(...hubs.map((h) => Math.hypot(h.spot.base.x - c[0], h.spot.base.z - c[1]))) }; }).filter((x) => x.d < 75).sort((a, b) => a.d - b.d);
    for (let i = 0; i < WALK && near.length; i++) { const { r } = near[Math.floor(Math.pow(rnd(i + 0.3), 1.35) * near.length)]; walkers.push({ r, s: rnd(i * 2.1) * r.L * 2, v: 1.1 + rnd(i * 3.7) * 0.8, side: (rnd(i * 5.3) > 0.5 ? 1 : -1) * (r.foot ? 0.25 : 1), h: 1.35 + rnd(i * 7.9) * 0.3 }); men.setColorAt(i, col.set(CLOTH[Math.floor(rnd(i * 9.1) * CLOTH.length)])); aW.setXY(i, rnd(i) * 6.28, 1); }
  }

  // ---------- project people: find a free spot next to the building
  const rings = data.buildings.map((b) => { const r = []; let x = 0, z = 0; for (let i = 1; i < b.length; i += 2) { r.push([b[i] / K, b[i + 1] / K]); } for (const p of r) { x += p[0] / r.length; z += p[1] / r.length; } return { r, x, z }; });
  const inRing = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  const yards = new Map();
  function yard(spot) {
    if (yards.has(spot.id)) return yards.get(spot.id); const { x, z } = spot.base, close = rings.filter((b) => Math.hypot(b.x - x, b.z - z) < spot.r + 26), out = [];
    for (let rad = spot.r + 1.4; rad < spot.r + 13 && out.length < 12; rad += 1.5) for (let k = 0; k < 18 && out.length < 12; k++) {
      const a = 0.9 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.35 + rad, px = x + Math.cos(a) * rad, pz = z + Math.sin(a) * rad; // camera-facing side first
      if (Math.abs(px) > data.bx - 2 || Math.abs(pz) > data.bz - 2 || isSea(px, pz) || out.some((o) => Math.hypot(o[0] - px, o[1] - pz) < 2.9)) continue;
      if ([[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].some(([dx, dz]) => close.some((b) => inRing(px + dx, pz + dz, b.r)))) continue; out.push([px, pz]);
    }
    for (let k = 0; out.length < 8; k++) out.push([x + Math.cos(k * 0.785) * (spot.r + 2), z + Math.sin(k * 0.785) * (spot.r + 2)]);
    yards.set(spot.id, out); return out;
  }
  let staff = [];
  function setState(hubs) {
    const key = hubs.map((h) => h.spot.id).join(); if (key !== homes) { homes = key; settle(hubs); }
    const old = staff.length; staff = [];
    for (const h of hubs) { const y = yard(h.spot); h.dept.projects.slice(0, y.length).forEach((p, i) => { if (staff.length < MAX) staff.push({ p, h, at: y[i], seed: rnd(i * 3.1 + h.len), pos: new THREE.Vector3(y[i][0], isSea(...y[i]) ? h.y : heightAt(...y[i]) + 0.1, y[i][1]) }); }); }
    staff.forEach((s, i) => { men.setColorAt(WALK + i, col.set(s.p.status === 'idle' ? '#9aa0ad' : s.h.dept.color).lerp(new THREE.Color('#fff'), 0.25)); discs.setColorAt(i, col.set(s.p.status === 'working' ? '#2fe07a' : '#ffbf3d')); });
    for (let i = staff.length; i < old; i++) { men.setMatrixAt(WALK + i, m4.makeScale(0, 0, 0)); discs.setMatrixAt(i, m4); }
    men.instanceColor.needsUpdate = discs.instanceColor.needsUpdate = true;
  }
  function update(t) {
    walkers.forEach((w, i) => {
      const L = w.r.L, s = (w.s + t * w.v) % (2 * L), back = s > L, d = back ? 2 * L - s : s; let k = 1; while (k < w.r.len.length - 1 && w.r.len[k] < d) k++;
      const a = w.r.pts[k - 1], b = w.r.pts[k], l = w.r.len[k] - w.r.len[k - 1] || 1, e = (d - w.r.len[k - 1]) / l, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, x = a[0] + (b[0] - a[0]) * e - dz * w.side, z = a[1] + (b[1] - a[1]) * e + dx * w.side;
      q.setFromAxisAngle(UP, Math.atan2(dx, dz) + (back ? Math.PI : 0)); men.setMatrixAt(i, m4.compose(P.set(x, heightAt(x, z) + 0.12, z), q, S.setScalar(w.h)));
    });
    staff.forEach((s, i) => {
      const on = s.p.status === 'working', f = t * 0.9 + s.seed * 9, go = on ? Math.sin(f) : 0, h = 2.15; s.pos.x = s.at[0] + go * 0.9; if (!on) q.setFromAxisAngle(UP, s.seed * 6.28); else q.setFromAxisAngle(UP, Math.cos(f) > 0 ? Math.PI / 2 : -Math.PI / 2);
      aW.setXY(WALK + i, s.seed * 6, on ? Math.abs(Math.cos(f)) : 0); men.setMatrixAt(WALK + i, m4.compose(s.pos, q, S.setScalar(h)));
      const d = s.p.status === 'idle' ? 0 : on ? 1.35 + 0.12 * Math.sin(t * 3 + s.seed * 6) : 1.15; discs.setMatrixAt(i, m4.compose(P.copy(s.pos).setY(s.pos.y + 0.12), q.identity(), S.set(d, 1, d)));
    });
    aW.needsUpdate = men.instanceMatrix.needsUpdate = discs.instanceMatrix.needsUpdate = true;
  }
  // the person closest to the mouse on screen
  function pick(ndc, cam, w, h) {
    let best = null, bd = 15; for (const s of staff) { P.copy(s.pos).setY(s.pos.y + 1.1).project(cam); if (P.z > 1) continue; const d = Math.hypot((P.x - ndc.x) * w / 2, (P.y - ndc.y) * h / 2); if (d < bd && s.pos.distanceTo(cam.position) < 320) { bd = d; best = s; } }
    return best && { project: best.p, dept: best.h.dept };
  }
  return { setState, update, pick };
}
