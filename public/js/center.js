// The central building of the city: the 12 department names, the hologram counter and mouse picking.
// The building itself is built by the city module (flames.js), which returns an object like this:
// { group, center, H, bands:[12 × {tower, band, at, r}], meshes, mode, dim, holoY, columns, paint(i,color,vividness), hot(i), at(hit) → i, update(t) }
import * as THREE from 'three';
import { T, FONT, TITLE, RTL, rtl } from './config.js';

export const TAG = 150; // height of the name tag, width is 1024
const LAYER = 1; // so the tags are not reflected in the water

function card() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = TAG;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return { c, tex };
}
// width is trimmed to the text; returns the ratio of the width to 1024
export function drawTag({ c, tex }, d, hover) {
  const k = c.getContext('2d'); if (RTL && !k.mirror) rtl(k); let s = 88; k.font = `600 ${s}px ${FONT}`; while (k.measureText(d.name).width > 850 && s > 40) { s -= 2; k.font = `600 ${s}px ${FONT}`; }
  const w = Math.min(1024, k.measureText(d.name).width + 168), on = d.projects.some((p) => p.status === 'working');
  k.clearRect(0, 0, 1024, TAG); if (RTL) { k.save(); k.mirror(w); } k.fillStyle = hover ? '#1d2a63' : 'rgba(7,12,38,.88)'; k.beginPath(); k.roundRect(0, 0, w, TAG, TAG / 2); k.fill();
  k.fillStyle = k.strokeStyle = d.color; k.lineWidth = 9; k.beginPath(); k.arc(72, TAG / 2, on ? 24 : 20, 0, 7); on ? k.fill() : k.stroke(); // filled dot: working
  k.fillStyle = '#fff'; k.textBaseline = 'middle'; k.fillText(d.name, 116, TAG / 2 + 5); if (RTL) k.restore();
  tex.repeat.x = w / 1024; tex.needsUpdate = true; return w / 1024;
}

function fitText(k, s, size, y, color) { do { k.font = `500 ${size}px ${FONT}`; size -= 2; } while (k.measureText(s).width > 1000 && size > 20); k.fillStyle = color; k.fillText(s, 512, y); }

export function createCenter(env, shape) {
  const { group: g, center, bands, H } = shape, baseY = center.y, uMode = shape.mode, mid = [center.x, center.z];

  // tags
  const CW = 26, CH = CW * TAG / 1024, labels = bands.map((b) => {
    const cv = card(), m = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), new THREE.MeshBasicMaterial({ map: cv.tex, color: '#dedede', transparent: true, depthTest: false, fog: false }));
    m.renderOrder = 20; m.layers.set(LAYER); g.add(m); return { ...b, cv, m, x: 0, y: 0, side: 1 };
  });
  const LN = 12, lp = new Float32Array(LN * 6 * 3), lc = new Float32Array(LN * 6 * 3), lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.BufferAttribute(lc, 3));
  const lines = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); lines.frustumCulled = false; lines.renderOrder = 19; lines.layers.set(LAYER); g.add(lines);

  // hologram counter
  const hc = document.createElement('canvas'); hc.width = 1024; hc.height = 512; const ht = new THREE.CanvasTexture(hc); ht.colorSpace = THREE.SRGBColorSpace;
  const holo = new THREE.Mesh(new THREE.PlaneGeometry(36, 18), new THREE.MeshBasicMaterial({ map: ht, color: new THREE.Color(0.82, 0.92, 1.1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); holo.layers.set(LAYER); holo.renderOrder = 18; holo.position.set(mid[0], baseY + shape.holoY, mid[1]); holo.scale.setScalar(shape.holoScale ?? 1); g.add(holo);

  let narrow = false, depts = [], hot = null, open = 0, want = 0, lastYaw = null; const right = new THREE.Vector3(), up = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), col = new THREE.Color();
  const deptAt = (tower, band) => depts.filter((d) => d.tower === tower)[3 - band] ?? null; // first in the list = top floor

  function setState(state) {
    depts = state.departments; lastYaw = null; // lay the tags out again
    labels.forEach((l) => { l.dept = deptAt(l.tower, l.band); l.m.visible = !!l.dept; if (l.dept) l.k = drawTag(l.cv, l.dept, hot === l.dept.id); });
    bands.forEach((b, i) => { const d = deptAt(b.tower, b.band); shape.paint(i, d?.color ?? '#556', d ? (d.projects.some((p) => p.status === 'working') ? 1 : d.projects.some((p) => p.status === 'break') ? 0.5 : 0.12) : 0); });
    const k = hc.getContext('2d'); if (RTL && !k.mirror) rtl(k); k.clearRect(0, 0, 1024, 512); k.textAlign = 'center'; k.fillStyle = '#eaf6ff'; k.font = `700 230px ${TITLE}`; k.fillText(state.hologram[0], 512, 250); fitText(k, state.hologram[1], 66, 345, '#9fe8ff'); ht.needsUpdate = true;
  }
  function setHot(id) { if (id === hot) return; hot = id; labels.forEach((l) => { if (l.dept) l.k = drawTag(l.cv, l.dept, l.dept.id === id); }); shape.hot(bands.findIndex((b) => id && deptAt(b.tower, b.band)?.id === id)); }

  function layout(cam) {
    // left and right column: each tag goes to the side of the screen closer to its tower
    const it = labels.filter((l) => l.dept).map((l) => ({ l, sx: v.copy(l.at).sub(center).dot(right) })).sort((a, b) => a.sx - b.sx || a.l.band - b.l.band);
    const half = Math.ceil(it.length / 2), cols = shape.columns > 1 ? [it.slice(0, half), it.slice(half)] : [0, 1].map((k) => it.sort((a, b) => b.l.at.y - a.l.at.y).filter((_, i) => i % 2 === k)); // with a single tower the tags alternate left and right
    [[cols[0], -1], [cols[1], 1]].forEach(([col2, side]) => col2.sort((a, b) => a.l.at.y - b.l.at.y).forEach(({ l }, i, arr) => { l.side = side; l.tx = side * (narrow ? 25.4 : 33); l.ty = 2.5 + (H + 2) * (i + 0.5) / arr.length; if (l.fresh === undefined) { l.x = l.tx; l.y = l.ty; l.fresh = false; } }));
  }
  function update(t, dt, cam, { show, bare = false }) { // bare: the towers keep the department color and their own tags are hidden (the Reels shot draws the tags itself)
    want = show ? 1 : 0; open += (want - open) * Math.min(1, dt * 4); uMode.value = open;
    cam.updateMatrixWorld(); right.setFromMatrixColumn(cam.matrixWorld, 0); up.set(0, 1, 0);
    const yaw = Math.atan2(right.z, right.x); if (lastYaw === null || Math.abs(Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw))) > 0.5) { lastYaw = yaw; layout(cam); }
    const vis = open > 0.02 && !bare, o = THREE.MathUtils.smoothstep(open, 0.1, 0.9); lines.visible = vis; lines.material.opacity = o;
    let q = 0; const quad = (a, b, th, c, ka, kb) => { const P = [[a, -1, ka], [b, -1, kb], [b, 1, kb], [a, -1, ka], [b, 1, kb], [a, 1, ka]]; for (const [p, s, k] of P) { lp[q] = p.x; lp[q + 1] = p.y + s * th; lp[q + 2] = p.z; lc[q] = c.r * k; lc[q + 1] = c.g * k; lc[q + 2] = c.b * k; q += 3; } };
    lp.fill(0);
    labels.forEach((l) => {
      l.m.visible = vis && !!l.dept; if (!l.dept) return;
      const e = Math.min(1, dt * 5); l.x += (l.tx - l.x) * e; l.y += (l.ty - l.y) * e;
       l.m.quaternion.copy(cam.quaternion); l.m.material.opacity = o; const cs = narrow ? 0.75 : 1, s = cs * (hot === l.dept.id ? 1.06 : 1) * (0.85 + 0.15 * o); l.m.scale.set(s * l.k, s, 1); l.m.position.copy(center).addScaledVector(right, l.x - l.side * CW * cs * (1 - l.k) / 2).setY(center.y + l.y);
      if (!vis) return;
      col.set(l.dept.color); const hotK = hot === l.dept.id ? 2.4 : 1.15;
      v.copy(center).addScaledVector(right, l.x - l.side * CW * cs / 2).setY(center.y + l.y); w.copy(l.at).addScaledVector(right, l.side * l.r);
      quad(v, w, hot === l.dept.id ? 0.16 : 0.085, col, hotK, hotK * 0.9);
    });
    lg.attributes.position.needsUpdate = lg.attributes.color.needsUpdate = true;
    const dayH = env.night < 0.5; if (holo.userData.day !== dayH) { holo.userData.day = dayH; holo.material.blending = dayH ? THREE.NormalBlending : THREE.AdditiveBlending; dayH ? holo.material.color.set('#14245c') : holo.material.color.setRGB(0.82, 0.92, 1.1); holo.material.needsUpdate = true; } // white text is not visible in daylight
    shape.update(t);
    holo.quaternion.copy(cam.quaternion); holo.material.opacity = (dayH ? 0.9 : 0.4 + 0.6 * env.night) * (0.94 + 0.06 * Math.sin(t * 9)); holo.position.y = baseY + shape.holoY + Math.sin(t * 0.8) * 0.8;
  }
  const ray = new THREE.Raycaster(); ray.layers.enable(LAYER);
  function pick(ndc, cam) {
    ray.setFromCamera(ndc, cam);
    if (open > 0.5) { const h = ray.intersectObjects(labels.filter((l) => l.dept).map((l) => l.m))[0]; if (h) return labels.find((l) => l.m === h.object).dept.id; }
    const h = ray.intersectObjects(shape.meshes)[0]; if (!h) return null; const b = bands[shape.at(h)];
    return b ? deptAt(b.tower, b.band)?.id ?? null : null;
  }
  const bandOf = (id) => { const l = labels.find((x) => x.dept?.id === id); return l ? { at: l.at, tower: l.tower } : null; };
  return { group: g, center, shape, bands, deptAt, setNarrow: (on) => { if (on !== narrow) { narrow = on; lastYaw = null; } }, setState, setHot, update, pick, bandOf, holo, dim: shape.dim };
}
