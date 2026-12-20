// Recognizable buildings of Baku. Positions come from the map, shapes are modeled by hand.
import * as THREE from 'three';
import { patch, VS, NOISE } from './city.js';

const centroid = (r) => r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length], [0, 0]);

export function createLandmarks(scene, env, city) {
  const U = env.uniforms, g = new THREE.Group(), { heightAt, data } = city; scene.add(g);
  const stone = new THREE.Color('#d8c49a');
  const glow = (color, k = 1) => ({ emissive: new THREE.Color(color), emissiveIntensity: 0, userData: { k } });
  const lit = []; // materials that light up at night
  const M = (o, color, k) => { const m = new THREE.MeshStandardMaterial({ ...o, ...(color ? { emissive: new THREE.Color(color), emissiveIntensity: 0 } : {}) }); if (color) lit.push([m, k]); return m; };
  const add = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const blink = [];

  // TV Tower
  {
    const x = -198.5, z = 285.3, y = heightAt(x, z), s = 310 * VS / 46.5; city.keepOut.push([x, z, 5]);
    const prof = [[2.4, 0], [1.75, 3], [1.15, 9], [0.85, 17], [0.72, 24.5], [0.7, 25]].map(([a, b]) => new THREE.Vector2(a, b * s));
    add(new THREE.LatheGeometry(prof, 28), M({ color: '#ded7c9', roughness: 0.7 }, '#5b7dff', 0.5), x, y, z);
    const pod = [[0.7, 24], [2.1, 25.2], [2.5, 26.4], [2.3, 27.6], [1.2, 28.6], [0.75, 29]].map(([a, b]) => new THREE.Vector2(a, b * s));
    add(new THREE.LatheGeometry(pod, 32), M({ color: '#c9d4da', roughness: 0.25, metalness: 0.4 }, '#7fb2ff', 1.5), x, y, z);
    const mast = [[0.55, 29], [0.5, 35], [0.3, 35.2], [0.24, 41], [0.1, 41.2], [0.06, 46.5]].map(([a, b]) => new THREE.Vector2(a, b * s));
    add(new THREE.LatheGeometry(mast, 14), M({ color: '#d6483a', roughness: 0.6 }, '#ff3a2a', 0.9), x, y, z);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 8), new THREE.MeshBasicMaterial({ color: '#ff2a1a' })); b.position.set(x, y + 46.6 * s, z); g.add(b); blink.push(b);
  }

  // Heydar Aliyev Center: flowing white shell
  {
    const x = 165.4, z = -283.1, y = heightAt(x, z), W = 24, D = 20, n = 70; city.keepOut.push([x, z, 15]);
    const geo = new THREE.PlaneGeometry(W, D, n, n); geo.rotateX(-Math.PI / 2);
    const a = geo.attributes.position, S = THREE.MathUtils.smoothstep;
    for (let i = 0; i < a.count; i++) {
      const u = a.getX(i) / W + 0.5, v = a.getZ(i) / D + 0.5;
      const ridge = Math.exp(-Math.pow((u - (0.34 + 0.2 * v)) / 0.17, 2)) * S(v, 0.02, 0.5) * (1 - S(v, 0.82, 1)) * 1.0;
      const second = 0.55 * Math.exp(-Math.pow((u - (0.74 - 0.12 * v)) / 0.14, 2)) * S(v, 0.12, 0.45) * (1 - S(v, 0.6, 0.98));
      const tail = 0.16 * S(u, 0, 0.3) * (1 - S(u, 0.75, 1)) * S(v, 0.3, 0.7) * (1 - S(v, 0.9, 1));
      a.setY(i, (ridge + second + tail) * 11.5 + 0.12);
    }
    geo.computeVertexNormals();
    const mat = patch(M({ color: '#fbfaf6', roughness: 0.38, side: THREE.DoubleSide }, '#fff3df', 0.42), {
      vPars: 'varying vec3 vP;', vMain: 'vP=position;', fPars: 'varying vec3 vP;',
      fColor: 'float ln=abs(fract(vP.x*.9+vP.y*.35)-.5); diffuseColor.rgb*=mix(.86,1.,smoothstep(.03,.07,ln));',
    });
    add(geo, mat, x, y, z, 0.35);
  }

  // Crescent Hotel: a crescent with its tips pointing down
  if (data.special.crescent) {
    const r = city.pairs(data.special.crescent.ring), [cx, cz] = centroid(r), y = Math.max(0.2, city.isSea(cx, cz) ? 0.3 : heightAt(cx, cz)), H = 166 * VS, R = 9.4; city.keepOut.push([cx, cz, 5]);
    const sh = new THREE.Shape(), n = 64;
    for (let i = 0; i <= n; i++) { const t = Math.PI * i / n; sh[i ? 'lineTo' : 'moveTo'](Math.cos(t) * R, Math.sin(t) * H * (i % n ? 1 : 1)); }
    for (let i = n; i >= 0; i--) { const t = Math.PI * i / n; sh.lineTo(Math.cos(t) * R * 0.83, Math.sin(t) * H * 0.66); }
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 3.6, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.3, bevelSegments: 2, curveSegments: 8 }); geo.translate(0, 0, -1.8);
    add(geo, patch(M({ color: '#8fb3c9', roughness: 0.18, metalness: 0.35 }), {
      uniforms: { uNight: U.uNight }, vPars: 'varying vec3 vP;', vMain: 'vP=position;', fPars: NOISE + 'varying vec3 vP; uniform float uNight;',
      fColor: 'vec2 ce=vec2(vP.x*2.6,vP.y*2.1); vec2 fc=fract(ce); float wn=step(.12,fc.x)*step(.2,fc.y); diffuseColor.rgb*=mix(1.15,.62,wn);',
      fEmissive: 'float lt=step(.45,hh(floor(ce)+3.1)); totalEmissiveRadiance+=wn*lt*mix(vec3(1.,.78,.46),vec3(.5,.85,1.),step(.8,hh(floor(ce)*1.7)))*uNight*0.8;',
    }), cx, y, cz, -0.18);
  }

  // Maiden Tower
  if (data.special.maiden) {
    const r = city.pairs(data.special.maiden.ring), [cx, cz] = centroid(r), y = heightAt(cx, cz), H = 29.5 * VS * 1.35; city.keepOut.push([cx, cz, 2.2]);
    const mat = M({ color: '#b99b6b', roughness: 0.95 }, '#ffab52', 0.6);
    add(new THREE.CylinderGeometry(0.98, 1.06, H, 40, 14), mat, cx, y + H / 2, cz);
    add(new THREE.BoxGeometry(1.7, H * 0.97, 0.62), mat, cx + 1.1, y + H * 0.485, cz + 0.2, -0.15);
    const L = new THREE.PointLight('#ffa64d', 0, 14, 1.6); L.position.set(cx, y + 0.6, cz + 2.2); g.add(L); lit.push([{ set emissiveIntensity(v) { L.intensity = v * 60; } }, 1]);
  }

  // Government House: stepped towers and arches
  if (data.special.government) {
    const r = city.pairs(data.special.government.ring), [cx, cz] = centroid(r), y = Math.min(...r.map((p) => heightAt(...p)));
    city.addBlock(r, y, 36 * VS, 5001, { wall: stone, roof: stone, kind: 0 });
    let best = 0, ang = 0; r.forEach((p, i) => { const q = r[(i + 1) % r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > best) { best = L; ang = Math.atan2(q[1] - p[1], q[0] - p[0]); } });
    const box = (u, v, w, d, h) => { const c = Math.cos(ang), s = Math.sin(ang), k = (a, b) => [cx + a * c - b * s, cz + a * s + b * c]; city.addBlock([k(u - w, v - d), k(u + w, v - d), k(u + w, v + d), k(u - w, v + d)], y, h * VS, 5002 + u, { wall: stone, roof: stone, kind: 0 }); };
    box(0, 0, 2.2, 1.4, 52); box(0, 0, 1.1, 0.9, 64); for (const e of [-1, 1]) { box(e * 4.6, -1.2, 0.9, 0.9, 46); box(e * 4.6, 1.2, 0.9, 0.9, 46); }
  }

  // Crystal Hall: faceted arena with colored lights
  if (data.special.crystal) {
    const r = city.pairs(data.special.crystal.ring), [cx, cz] = centroid(r); let R = 0; r.forEach((p) => { R = Math.max(R, Math.hypot(p[0] - cx, p[1] - cz)); }); R = Math.min(R, 11);
    const y = city.isSea(cx, cz) ? 0.3 : heightAt(cx, cz), n = 22, P = []; city.keepOut.push([cx, cz, R]);
    const ring = (rad, h, o, j) => Array.from({ length: n }, (_, i) => { const t = (i + o) / n * Math.PI * 2; return new THREE.Vector3(Math.cos(t) * rad * (1 + (i % 2 ? j : 0)), h, Math.sin(t) * rad * 0.8 * (1 + (i % 2 ? j : 0))); });
    const A = ring(R * 0.86, 0, 0, 0), B = ring(R, 2.2, 0.5, 0.06), Q = ring(R * 0.88, 4.2, 0, 0.04), top = new THREE.Vector3(0, 4.7, 0);
    const tri = (a, b, c) => P.push(...a.toArray(), ...b.toArray(), ...c.toArray());
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(A[i], B[i], A[j]); tri(B[i], B[j], A[j]); tri(B[i], Q[j], B[j]); tri(B[i], Q[i], Q[j]); tri(Q[i], top, Q[j]); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.computeVertexNormals();
    add(geo, patch(M({ color: '#dfe8ee', roughness: 0.25, metalness: 0.3, side: THREE.DoubleSide, flatShading: true }), {
      uniforms: { uNight: U.uNight, uTime: U.uTime }, vPars: 'varying vec3 vP;', vMain: 'vP=position;', fPars: NOISE + 'varying vec3 vP; uniform float uNight,uTime;',
      fEmissive: 'float an=atan(vP.z,vP.x); vec3 cl=.5+.5*cos(vec3(0.,2.1,4.2)+an*2.+uTime*.7); float q=vn(vec2(an*9.,vP.y*2.-uTime)); totalEmissiveRadiance+=mix(cl,vec3(.9,.2,1.),.35)*(.25+q)*uNight*.95*step(vP.y,4.1);',
    }), cx, y, cz);
  }

  return { update(t) { for (const [m, k] of lit) m.emissiveIntensity = k * env.night; blink.forEach((b) => { b.material.color.setScalar(0).setRGB(1.6 * (0.35 + 0.65 * (Math.sin(t * 3) > 0)), 0.1, 0.05); }); } };
}
