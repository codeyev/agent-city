// Departments spread across the city: each sits in a recognizable building. A glowing arc runs from the central building to it,
// and a light flies along the arc when an agent does new work. Only the department name is written above the building.
import * as THREE from 'three';
import { VS } from './city.js';
import { CITY } from './config.js';
import { drawTag, TAG } from './center.js';

const LAYER = 1, MAXP = 5; // number of lights flying along one arc at the same time
const rnd = (n) => { const s = Math.sin(n * 91.7 + 3.1) * 43758.5; return s - Math.floor(s); };

export function createHubs(scene, env, city, hero) {
  const PLACES = CITY.places;
  const g = new THREE.Group(), tags = new THREE.Group(); scene.add(g, tags);
  const V = () => new THREE.Vector3(), v = V(), fwd = V(), right = V(), up = V();

  // ---------- places: map height and building
  const K = city.data.p, spots = {};
  for (const [id, p] of Object.entries(PLACES)) {
    const y = city.isSea(p.x, p.z) ? 0.3 : city.heightAt(p.x, p.z); let h = p.top;
    if (!h) { h = 3; for (const b of city.data.buildings) { let x = 0, z = 0; const n = (b.length - 1) / 2; for (let i = 1; i < b.length; i += 2) { x += b[i] / K / n; z += b[i + 1] / K / n; } if (Math.hypot(x - p.x, z - p.z) < Math.max(4, p.r * 0.8)) h = Math.max(h, b[0] * VS); } }
    spots[id] = { id, name: p.name, r: p.r, base: new THREE.Vector3(p.x, y, p.z), top: new THREE.Vector3(p.x, y + h, p.z), h };
  }

  const glowMat = (vs, fs, extra = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: { uC: { value: new THREE.Color() }, uA: { value: 1 }, uTime: env.uniforms.uTime, uNight: env.uniforms.uNight, ...extra }, vertexShader: vs, fragmentShader: fs });
  const UVS = 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';

  // ---------- department sets: built once for the 12 places
  const hubs = new Map(); // dept.id -> hub
  const free = [];
  function build() {
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), glowMat(UVS, 'varying vec2 vU; uniform vec3 uC; uniform float uA,uTime,uNight; void main(){ float d=length(vU-.5)*2.; float e=smoothstep(.06,.0,abs(d-.86))+.45*smoothstep(.03,.0,abs(d-.97)); float w=fract(uTime*.22); e+=.6*smoothstep(.07,.0,abs(d-w))*(1.-w)*step(.02,uA-.45); gl_FragColor=vec4(uC*(e*1.15+.22*smoothstep(1.,.2,d))*uA*mix(.75,1.,uNight),1.); }'));
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0), glowMat(UVS, 'varying vec2 vU; uniform vec3 uC; uniform float uA,uNight; void main(){ gl_FragColor=vec4(uC*uA*pow(max(1.-vU.y,0.),1.8)*mix(.16,.34,uNight),1.); }'));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.5, 260, 12, 1, true).translate(0, 130, 0), glowMat(UVS, 'varying vec2 vU; uniform vec3 uC; uniform float uA,uNight; void main(){ gl_FragColor=vec4(uC*uA*pow(max(1.-vU.y,0.),2.2)*uNight*.5,1.); }'));
    const c = document.createElement('canvas'); c.width = 1024; c.height = TAG; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(1, TAG / 1024), new THREE.MeshBasicMaterial({ map: tex, color: '#e2e2e2', transparent: true, depthTest: false, fog: false })); card.renderOrder = 21;
    const arc = new THREE.Mesh(new THREE.BufferGeometry(), glowMat(/* glsl */`
      uniform float uP[${MAXP}]; uniform float uLen,uPx; varying float vX; varying float vG;
      void main(){ vX=uv.x; vG=0.; for(int i=0;i<${MAXP};i++){ float d=(uP[i]-uv.x)*uLen; vG+=step(-.4,d)*exp(-max(d,0.)/11.)*step(uP[i],1.2)*step(0.,uP[i]); }
        vec4 m=modelViewMatrix*vec4(position,1.); float w=max(.1,-m.z*uPx)*(1.+1.5*min(vG,1.)); gl_Position=projectionMatrix*modelViewMatrix*vec4(position+normal*w,1.); }`,
      'uniform vec3 uC; uniform float uA,uNight; varying float vX; varying float vG; void main(){ float e=smoothstep(0.,.03,vX)*smoothstep(1.,.97,vX); gl_FragColor=vec4((uC*(.3*uA+1.5*vG)+vec3(1.)*vG*vG*.5)*e*mix(.75,1.,uNight),1.); }',
      { uP: { value: new Array(MAXP).fill(-1) }, uLen: { value: 1 }, uPx: { value: 0.0009 } }));
    arc.frustumCulled = false;
    for (const m of [ring, wall, beam, arc]) { m.layers.set(LAYER); m.renderOrder = 16; g.add(m); } card.layers.set(LAYER); tags.add(card);
    // invisible cylinder for the mouse
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); hit.visible = false; g.add(hit);
    return { ring, wall, beam, card, arc, hit, cv: { c, tex }, k: 1, a: 0, pulses: [], next: 0, seen: 0, key: '' };
  }
  function place(h, dept, spot) {
    h.dept = dept; h.spot = spot; h.seen = 0; h.pulses.length = 0; h.a = 0; h.card.userData.id = h.hit.userData.id = dept.id;
    const R = spot.r + 3.2, y = city.isSea(spot.base.x, spot.base.z) ? 0.9 : Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => city.heightAt(spot.base.x + Math.cos(i * 0.785) * R * 0.8, spot.base.z + Math.sin(i * 0.785) * R * 0.8)), spot.base.y) + 0.25;
    h.R = R; h.y = y; h.ring.position.set(spot.base.x, y, spot.base.z); h.ring.scale.setScalar(R); h.wall.position.copy(h.ring.position); h.wall.scale.set(R * 0.86, Math.max(5, spot.h * 0.75), R * 0.86); h.beam.position.copy(spot.top); h.hit.position.copy(spot.base); h.hit.scale.set(spot.r + 1, spot.h + 2, spot.r + 1);
    const a = hero.bandOf(dept.id)?.at ?? hero.center, b = spot.top, L = a.distanceTo(b), lift = 12 + L * 0.3;
    const curve = new THREE.CubicBezierCurve3(a.clone(), a.clone().lerp(b, 0.2).setY(Math.max(a.y, b.y) + lift), a.clone().lerp(b, 0.78).setY(Math.max(a.y, b.y) + lift * 0.9), b.clone());
    h.arc.geometry.dispose(); h.arc.geometry = new THREE.TubeGeometry(curve, 90, 0.001, 5); h.curve = curve; h.len = h.arc.material.uniforms.uLen.value = curve.getLength();
    for (const m of [h.ring, h.wall, h.beam, h.arc]) m.material.uniforms.uC.value.set(dept.color);
  }

  let hot = null, first = true, stamp = '', time = 0, alpha = 0, shot = null; // shot: arc brightness of each department in the Reels shot (depts.js)
  const statusOf = (d) => (d.projects.some((p) => p.status === 'working') ? 2 : d.projects.some((p) => p.status === 'break') ? 1 : 0);
  function setState(state) {
    const ids = state.departments.map((d) => `${d.id}:${d.place}:${d.color}`).join();
    if (ids !== stamp) {
      stamp = ids; first = true; for (const h of hubs.values()) { free.push(h); for (const m of [h.ring, h.wall, h.beam, h.card, h.arc]) m.visible = false; } hubs.clear();
      const left = Object.keys(PLACES).filter((p) => !state.departments.some((d) => d.place === p));
      for (const d of state.departments) { const spot = spots[d.place] ?? spots[left.shift()]; if (!spot) continue; const h = free.pop() ?? build(); place(h, d, spot); hubs.set(d.id, h); for (const m of [h.ring, h.wall, h.beam, h.arc]) m.visible = true; }
    }
    for (const d of state.departments) {
      const h = hubs.get(d.id); if (!h) continue; h.dept = d; h.level = statusOf(d);
      const key = JSON.stringify([d.name, d.color, h.level === 2, hot === d.id]); if (key !== h.key) { h.key = key; h.k = drawTag(h.cv, d, hot === d.id); }
      // work done since the last look
      let newest = h.seen, n = 0; for (const p of d.projects) for (const e of p.feed) { if (e.at > h.seen) n++; if (e.at > newest) newest = e.at; } h.seen = newest;
      if (!first) for (let i = 0; i < Math.min(n, 3); i++) h.pulses.push({ t: -rnd(newest * 0.001 + i * 7) * 1.4 - i * 0.35 });
    }
    first = false;
  }
  function setHot(id) { if (id === hot) return; hot = id; for (const h of hubs.values()) { h.key = ''; h.k = drawTag(h.cv, h.dept, h.dept.id === id); } }

  const order = [];
  function update(t, dt, cam, { show, inside, H }) {
    time = t; alpha += ((show ? 1 : 0) - alpha) * Math.min(1, dt * 4); tags.visible = alpha > 0.02;
    cam.updateMatrixWorld(); fwd.setFromMatrixColumn(cam.matrixWorld, 2).negate(); right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1);
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), asp = cam.aspect, frac = asp < 0.85 ? 0.175 : asp < 1.3 ? 0.15 : 0.17; order.length = 0;
    for (const h of hubs.values()) {
      const lv = h.level, isHot = hot === h.dept.id, own = inside === h.dept.id, k = shot ? shot[h.dept.id] ?? 1 : isHot ? 1.5 : 1;
      h.ring.visible = h.wall.visible = h.beam.visible = h.arc.visible = !own;
      h.ring.material.uniforms.uA.value = (lv === 2 ? 0.95 : lv ? 0.6 : 0.4) * k; h.wall.material.uniforms.uA.value = (lv === 2 ? 1 : lv ? 0.6 : 0.35) * k; { const far = THREE.MathUtils.clamp(h.beam.position.distanceTo(cam.position) / 420, 0.1, 1); h.beam.scale.set(far, 1, far); h.beam.material.uniforms.uA.value = (lv === 2 ? 0.8 : lv ? 0.3 : 0.1) * k * far * (0.15 + 0.85 * alpha); } // thin and faint up close, so it does not block the view of the towers
      h.arc.material.uniforms.uA.value = (lv === 2 ? 1 : lv ? 0.62 : 0.4) * k; h.arc.material.uniforms.uPx.value = 1.5 * tan / (H || 900) * (H > 1200 ? 1.7 : 1.1);
      // a light is sent to a working department from time to time
      if (lv && t > h.next) { h.next = t + (lv === 2 ? 2.4 : 6) * (0.8 + 0.4 * rnd(t + h.len)); if (h.pulses.length < 3) h.pulses.push({ t: 0 }); }
      const P = h.arc.material.uniforms.uP.value; P.fill(-1); let i = 0;
      h.pulses = h.pulses.filter((p) => { p.t += dt * (p.t < 0 ? 1 : 1 / THREE.MathUtils.clamp(h.len / 130, 1, 2.6)); if (p.t >= 0 && i < MAXP) P[i++] = p.t; return p.t < 1.18; });

      v.copy(h.spot.top).sub(cam.position); const z = v.dot(fwd); h.z = z; h.card.visible = false; if (z <= 2 || own) continue;
      h.w = frac * 2 * tan * z * (isHot ? 1.1 : 1); h.sx = v.dot(right) / (z * tan); h.sh = frac * 2 * TAG / 1024; h.sy = v.dot(up) / (z * tan) + h.sh; h.sw = frac * 2 * h.k; order.push(h);
    }
    // names must not cover each other: the selected and nearby ones are shown, the ones behind are hidden
    order.sort((a, b) => (b.dept.id === hot) - (a.dept.id === hot) || a.z - b.z); const put = [];
    for (const h of order) {
      const hid = put.some((q) => Math.abs(q.sx - h.sx) < (q.sw + h.sw) / 2 * (h.shown ? 0.97 : 1.06) && Math.abs(q.sy - h.sy) < (q.sh + h.sh) / 2 * (h.shown ? 0.95 : 1.2)); h.shown = !hid; if (!hid) put.push(h);
      h.a += ((hid ? 0 : 1) - h.a) * Math.min(1, dt * 7); h.card.visible = alpha * h.a > 0.02; h.card.material.opacity = alpha * h.a;
      h.card.position.copy(h.spot.top).addScaledVector(up, h.sh * h.z * tan); h.card.quaternion.copy(cam.quaternion); h.card.scale.set(h.w * h.k, h.w, 1);
    }
  }
  const ray = new THREE.Raycaster(); ray.layers.enable(LAYER);
  function pick(ndc, cam) {
    ray.setFromCamera(ndc, cam); const hs = [...hubs.values()];
    if (alpha > 0.5) { const c = ray.intersectObjects(hs.filter((h) => h.card.visible).map((h) => h.card)); if (c.length) return c[0].object.userData.id; }
    for (const h of hs) h.hit.visible = true; const b = ray.intersectObjects(hs.map((h) => h.hit))[0]; for (const h of hs) h.hit.visible = false; return b?.object.userData.id ?? null;
  }
  // For the Reels shot: arc brightness and the light flying from the tower to the department (after delay seconds)
  const setShot = (map) => { shot = map; }, fire = (id, delay = 0) => { const h = hubs.get(id); if (h && h.pulses.length < MAXP) h.pulses.push({ t: -delay }); };
  return { setState, setHot, setShot, fire, update, pick, list: () => [...hubs.values()], of: (id) => { const h = hubs.get(id); return h ? { spot: h.spot, R: h.R, y: h.y, curve: h.curve } : null; } };
}
