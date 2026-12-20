// "12 AI departments" video: the camera moves in on the Flame Towers, the 12 department names appear, and each department lights up when the voice says it.
// Works only in ?render=1&shot=depts mode (tools/render-depts.mjs). The 50-second Reels path (reels.js) is not affected.
// Everything is computed from t (only the lights flying along the arcs advance frame by frame), so the video comes out the same every time.
import * as THREE from 'three';
import { FONT } from './config.js';

const LAYER = 1, V = (...a) => new THREE.Vector3(...a), D2R = Math.PI / 180, FR = 1 / 30;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
const expoOut = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
const cubicOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
const backOut = (x) => { x = clamp(x); const s = 1.7; return 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2); };

// Frame 1080×1920. Instagram buttons sit bottom right (x > 850, y > 960), the title panel at y 300 to 630, captions below y ~1320.
// So the left column holds 8 names (towers 1 and 2) and the right column 4 names (tower 3); the right column stays above y 960.
// Rows follow the floor heights; only the lowest floor of tower 1 (the longest name) drops below the tower, to the last row.
export const LAYOUT = {
  F: 31, PH: 50, // text size and tag height, pixels
  rows: [708, 785, 863, 940, 1018, 1095, 1172, 1250], // left column rows (center)
  rowsRight: [708, 782, 856, 930], // right column: stays above y 960 even when grown (×1.08)
  left: 18, right: 1062, // left column aligns from the left, right column from the right
  rightTowers: [2],
  order: ['websites', 'bots', 'stores', 'agents', 'apps', 'data', 'crm', 'design', 'marketing', 'tools', 'video', 'lab'], // a department not listed is placed by height
  reach: [0.9, 0.3, 0.9], // how far the line reaches to the floor edge (the middle tower stays behind the front one)
};
// Camera: target above the central building, az/el in degrees, dist is distance. push is the opening move in, drift the slow orbit after it
export const CAMERA = { target: [0, 17, 0], az: 12.76, el: 6.28, dist: 170, fov: 50, side: -3.3, push: { dist: 0.38, el: 7, az: -6, lift: 6 }, drift: { az: 3, dist: -0.015 } };

// Tag: dark pill, colored ring, white text (like drawTag in center.js). Canvas 2048×240, the pill is 192 high, with room around it for the glow
const CW = 2048, TH = 192, M = 24, CH = TH + 2 * M;

export function createDeptShot({ scene, hero, hubs, view, W, H, layout = LAYOUT, camera = CAMERA }) {
  const L = { ...LAYOUT, ...layout }, C = { ...CAMERA, ...camera, push: { ...CAMERA.push, ...camera.push }, drift: { ...CAMERA.drift, ...camera.drift } };
  const k2 = TH / L.PH, TF = Math.round(L.F * k2); // text size on the canvas
  const g = new THREE.Group(); scene.add(g);

  // ---------- departments: which tower, which floor
  const depts = hero.bands.map((b, i) => { const d = hero.deptAt(b.tower, b.band); return d && { i, d, id: d.id, color: d.color, b }; }).filter(Boolean);
  const byId = new Map(depts.map((x) => [x.id, x]));
  const right = depts.filter((x) => L.rightTowers.includes(x.b.tower)), left = depts.filter((x) => !L.rightTowers.includes(x.b.tower));
  const rank = (x) => { const k = L.order.indexOf(x.id); return k < 0 ? 100 - x.b.at.y : k; };
  for (const [col, side] of [[left, -1], [right, 1]]) col.sort((a, b) => rank(a) - rank(b)).forEach((x, r) => { x.side = side; x.row = r; x.y = (side > 0 ? L.rowsRight : L.rows)[r]; });

  // ---------- tags
  const meas = document.createElement('canvas').getContext('2d'); meas.font = `600 ${TF}px ${FONT}`;
  for (const x of depts) {
    const c = document.createElement('canvas'); c.width = CW; c.height = CH; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    x.pw = Math.ceil(meas.measureText(x.d.name).width + TH * 1.12); x.tw = Math.min(CW, x.pw + 2 * M); tex.repeat.set(x.tw / CW, 1);
    x.c = c; x.tex = tex; x.key = '';
    x.m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, color: '#dedede', transparent: true, depthTest: false, depthWrite: false, fog: false }));
    x.m.renderOrder = 22; x.m.layers.set(LAYER); x.m.frustumCulled = false; g.add(x.m);
    x.w = x.pw / k2; // pill width on screen
    x.x0 = x.side < 0 ? L.left : L.right - x.w; x.x1 = x.x0 + x.w;
  }
  function draw(x, fill, hot) {
    const key = `${Math.round(fill * 40)}:${Math.round(hot * 40)}`; if (key === x.key) return; x.key = key;
    const k = x.c.getContext('2d'), w = x.pw, cy = M + TH / 2; k.clearRect(0, 0, CW, CH);
    k.fillStyle = 'rgba(7,12,38,.88)'; k.beginPath(); k.roundRect(M, M, w, TH, TH / 2); k.fill();
    if (hot > 0.004) { // hot: a soft ring in the department color around the pill
      k.save(); k.globalAlpha = hot; k.strokeStyle = x.color; k.shadowColor = x.color; k.shadowBlur = 22; k.lineWidth = 8; k.beginPath(); k.roundRect(M + 2, M + 2, w - 4, TH - 4, (TH - 4) / 2); k.stroke(); k.restore();
    }
    const dx = M + TH * 0.48, r = TH * 0.135; k.strokeStyle = k.fillStyle = x.color; k.lineWidth = TH * 0.062; k.beginPath(); k.arc(dx, cy, r, 0, 7); k.stroke(); // ring: not lit yet
    if (fill > 0.004) { k.globalAlpha = fill; k.beginPath(); k.arc(dx, cy, r + k.lineWidth / 2, 0, 7); k.fill(); k.globalAlpha = 1; } // filled dot: lit
    k.globalAlpha = 0.8 + 0.2 * Math.max(fill, hot); k.fillStyle = '#fff'; k.font = `600 ${TF}px ${FONT}`; k.textBaseline = 'middle'; k.fillText(x.d.name, M + TH * 0.78, cy + TH * 0.035); k.globalAlpha = 1;
    x.tex.needsUpdate = true;
  }

  // ---------- lines: from each tag to its floor. Computed on screen, then placed in front of the camera
  const N = depts.length, lp = new Float32Array(N * 6 * 3), lc = new Float32Array(N * 6 * 3), lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.BufferAttribute(lc, 3));
  const lines = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  lines.frustumCulled = false; lines.renderOrder = 21; lines.layers.set(LAYER); g.add(lines);

  // ---------- timeline (follows the voice). Changed with __shot.cues({ twelve, cues: [[t, id]…], all, cta })
  let T = { twelve: 2.64, all: 24.77, cta: 29.92, cues: [], len: 34 }, order = [];
  function cues(c) {
    T = { ...T, ...c }; T.cues = [...(c.cues ?? T.cues)].sort((a, b) => a[0] - b[0]);
    // tags appear top to bottom, alternating left and right
    order = [...depts].sort((a, b) => a.row - b.row || a.side - b.side); order.forEach((x, n) => { x.pop = T.twelve + n * (0.5 / (N - 1)); });
    for (const x of depts) { const k = T.cues.findIndex((q) => q[1] === x.id); x.on = k < 0 ? T.all : T.cues[k][0] - 2 * FR; x.off = k < 0 ? Infinity : (T.cues[k + 1]?.[0] ?? T.all) - 2 * FR; }
    T.settle = Math.max(2.6, T.twelve); return T; // the move in ends on the word "12"
  }
  cues({});

  // ---------- camera
  const center = hero.center, tgt = V(), pos = V(), side = V(), UP = V(0, 1, 0);
  function camAt(t) {
    const e = 1 - cubicOut(t / T.settle), k = (t - T.settle) / Math.max(1, T.len - T.settle), P = C.push;
    const az = (C.az + C.drift.az * k + P.az * e) * D2R, el = (C.el + P.el * e) * D2R, dist = C.dist * (1 + C.drift.dist * k) * (1 + P.dist * e);
    tgt.set(center.x + C.target[0], center.y + C.target[1] + P.lift * e, center.z + C.target[2]);
    pos.set(tgt.x + dist * Math.cos(el) * Math.cos(az), tgt.y + dist * Math.sin(el), tgt.z + dist * Math.cos(el) * Math.sin(az));
    if (C.side) { side.subVectors(tgt, pos).cross(UP).normalize(); tgt.addScaledVector(side, C.side); }
    return { pos: pos.clone(), look: tgt.clone() };
  }

  // ---------- state of each department: pop (tag appears), lit (lit up), hot (being said now), pulse (all together)
  const ramp = (t, a, sec = 8 * FR) => expoOut((t - a) / sec);
  function stateAt(x, t) {
    const pop = clamp((t - x.pop) / 0.3), lit = ramp(t, x.on), hot = lit * (1 - ramp(t, x.off, 12 * FR));
    const a = T.all - 2 * FR, pulse = t < a ? 0 : expoOut((t - a) / (6 * FR)) * (1 - THREE.MathUtils.smoothstep(t, a + 0.18, a + 1.1));
    return { pop, lit, hot, pulse, line: expoOut((t - x.pop - 0.1) / 0.4) };
  }

  // ---------- screen ↔ world
  const f = V(), rt = V(), up = V(), tmp = V(); let ty = 1, tx = 1, cam = null;
  function basis(c) { cam = c; c.updateMatrixWorld(); rt.setFromMatrixColumn(c.matrixWorld, 0); up.setFromMatrixColumn(c.matrixWorld, 1); f.setFromMatrixColumn(c.matrixWorld, 2).negate(); ty = Math.tan(c.fov * D2R / 2); tx = ty * c.aspect; }
  const toScreen = (p) => { tmp.copy(p).sub(cam.position); const z = tmp.dot(f); return [(tmp.dot(rt) / (z * tx) + 1) * W / 2, (1 - tmp.dot(up) / (z * ty)) * H / 2, z]; };
  const DEPTH = 40, px = (n) => n * 2 * DEPTH * ty / H; // screen pixel → world unit (at distance DEPTH)
  const toWorld = (sx, sy, out) => out.copy(cam.position).addScaledVector(f, DEPTH).addScaledVector(rt, (sx / W * 2 - 1) * DEPTH * tx).addScaledVector(up, (1 - sy / H * 2) * DEPTH * ty);
  const anchor = (x) => tmp.copy(x.b.at).addScaledVector(rt, x.side * x.b.r * (L.reach[x.b.tower] ?? 0.9));

  let now = 0, last = -1, cur = null;
  const glowArc = {};
  function path(t) {
    now = t;
    // when a moment in the voice passes, light flies from the tower to the department
    for (const [c, id] of T.cues) if (last < c - 2 * FR && t >= c - 2 * FR) hubs.fire(id);
    if (last < T.all - 2 * FR && t >= T.all - 2 * FR) depts.forEach((x, n) => { hubs.fire(x.id, (n % 4) * 0.05); hubs.fire(x.id, 0.3 + (n % 3) * 0.06); });
    last = t;
    const q = camAt(t);
    return { mode: 'city', pos: q.pos, look: q.look, fov: C.fov, hour: 19.2, labels: true, tags: false, hot: null, fade: 0 };
  }
  const col = new THREE.Color(), A = V(), B = V(), P = [V(), V(), V(), V()];
  function after(time, dt, c) {
    basis(c); let q = 0; lp.fill(0); lc.fill(0);
    for (const x of depts) {
      const s = stateAt(x, now), lit = s.lit, hot = s.hot, pulse = s.pulse;
      // floor on the tower
      hero.shape.glow(x.i, mix(0.12, 0.5, lit) + 0.35 * hot + 0.12 * pulse, mix(0.55, 1.08, lit) + 0.48 * hot + 0.22 * pulse, 0.03 * lit + 0.14 * hot + 0.04 * pulse, mix(0.75, 1.1, lit) + 1.1 * hot + 0.7 * pulse);
      glowArc[x.id] = mix(0.7, 1.12, lit) + 0.9 * hot + 1.1 * pulse;
      // tag
      draw(x, lit, hot);
      const pop = s.pop, sp = 0.72 + 0.28 * backOut(pop), sh = 1 + 0.08 * Math.max(hot, 0.8 * pulse), sc = sp * sh, alpha = clamp(pop / 0.4);
      x.m.visible = pop > 0; x.m.material.opacity = alpha; x.m.material.color.set('#dedede').multiplyScalar(1 + 0.14 * hot + 0.12 * pulse);
      const wp = x.w * sp, w = wp * sh, h = L.PH * sc, x0 = (x.side < 0 ? x.x0 : x.x1 - wp) - (w - wp) / 2, cx = x0 + w / 2, mw = x.tw / k2 * sc, mh = CH / k2 * sc;
      toWorld(cx, x.y, x.m.position); x.m.quaternion.copy(c.quaternion); x.m.scale.set(px(mw), px(mh), 1);
      x.rect = [x0, x.y - h / 2, x0 + w, x.y + h / 2];
      // line: grows from the inner end of the tag toward the floor edge
      const [ax, ay] = toScreen(anchor(x)), ix = x.side < 0 ? x0 + w - h * 0.5 : x0 + h * 0.5, dx = ax - ix, dy = ay - x.y;
      const tx0 = Math.abs(dx) > 1e-3 ? ((x.side < 0 ? x0 + w : x0) - ix) / dx : Infinity, ty0 = Math.abs(dy) > 1e-3 ? (h / 2) / Math.abs(dy) : Infinity, k0 = clamp(Math.min(tx0 < 0 ? Infinity : tx0, ty0), 0, 1);
      const sx = ix + dx * k0, sy = x.y + dy * k0, gp = s.line * alpha, ex = sx + (ax - sx) * gp, ey = sy + (ay - sy) * gp;
      x.anchor = [ax, ay]; x.start = [sx, sy];
      if (gp > 0.002) {
        const th = (2.1 + 1.6 * hot + 0.8 * pulse) / 2, len = Math.hypot(ex - sx, ey - sy) || 1, nx = -(ey - sy) / len * th, ny = (ex - sx) / len * th;
        toWorld(sx + nx, sy + ny, P[0]); toWorld(ex + nx, ey + ny, P[1]); toWorld(ex - nx, ey - ny, P[2]); toWorld(sx - nx, sy - ny, P[3]);
        col.set(x.color); const ka = (mix(0.75, 1.05, lit) + 1.4 * hot + 1.0 * pulse) * alpha, kb = ka * 0.85;
        for (const [p, kk] of [[P[0], ka], [P[1], kb], [P[2], kb], [P[0], ka], [P[2], kb], [P[3], ka]]) { lp[q] = p.x; lp[q + 1] = p.y; lp[q + 2] = p.z; lc[q] = col.r * kk; lc[q + 1] = col.g * kk; lc[q + 2] = col.b * kk; q += 3; }
      } else q += 18;
    }
    hubs.setShot(glowArc);
    lg.attributes.position.needsUpdate = lg.attributes.color.needsUpdate = true;
  }
  const reset = () => { last = -1; now = 0; };

  // for checks: tag rectangles, line ends and the towers' outline on screen
  function debug() {
    const sil = hero.shape.meshes.map((m) => { const p = m.geometry.attributes.position, v = V(), rows = {}; m.updateMatrixWorld(); for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); const [sx, sy] = toScreen(v), r = Math.round(sy / 20) * 20; rows[r] = rows[r] ? [Math.min(rows[r][0], sx), Math.max(rows[r][1], sx)] : [sx, sx]; } return rows; });
    return { t: now, chips: depts.map((x) => ({ id: x.id, name: x.d.name, side: x.side, row: x.row, rect: x.rect?.map(Math.round), anchor: x.anchor?.map(Math.round), start: x.start?.map(Math.round), visible: x.m.visible })), towers: sil };
  }
  // smallest distance (pixels) between each tag and the towers, and a check of the frame rules
  const verts = hero.shape.meshes.map((m) => { m.updateMatrixWorld(); const p = m.geometry.attributes.position, out = []; for (let i = 0; i < p.count; i += 2) out.push(V().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)); return out; });
  function clearance() {
    const rows = verts.map((vs) => { const r = new Map(); for (const v of vs) { const [sx, sy] = toScreen(v), k = Math.round(sy / 6); const a = r.get(k); r.set(k, a ? [Math.min(a[0], sx), Math.max(a[1], sx)] : [sx, sx]); } return r; });
    return depts.filter((x) => x.m.visible && x.rect).map((x) => { const [x0, y0, x1, y1] = x.rect; let m = Infinity; for (let k = Math.floor(y0 / 6); k <= Math.ceil(y1 / 6); k++) for (const r of rows) { const a = r.get(k); if (a) m = Math.min(m, x.side < 0 ? a[0] - x1 : x0 - a[1]); } return { id: x.id, c: Math.round(m), rect: x.rect.map(Math.round), rule: y0 < 680 || y1 > 1280 ? 'y' : x1 > 850 && y1 > 960 ? 'ig' : x0 < 0 || x1 > W ? 'edge' : '' }; });
  }
  return { path, after, reset, cues, debug, clearance, get timeline() { return T; }, layout: L, camera: C };
}
