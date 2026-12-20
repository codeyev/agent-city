// Reels: a 50-second camera path. Every moment is computed from t, so the video renders identically frame by frame.
import * as THREE from 'three';

export const REEL_LENGTH = 50;
const V = (...a) => new THREE.Vector3(...a), S = THREE.MathUtils.smootherstep, L = THREE.MathUtils.lerp;

// reel: the city's settings. dir is the side from which the central building is viewed, open the opening points, end the final wide shot, near the distance to the central building
export function createReel({ center: c, hubOf, heightAt, reel }) {
  const dir = V(reel.dir[0], 0.2, reel.dir[1]).normalize(), side = V(-dir.z, 0, dir.x), open = (i) => reel.open[i].map((a) => V(...a)), near = reel.near ?? 130, tower = (k) => c.clone().addScaledVector(dir, k);
  const path = (keys) => { const p = new THREE.CatmullRomCurve3(keys.map((k) => k[1]), false, 'centripetal'), l = new THREE.CatmullRomCurve3(keys.map((k) => k[2]), false, 'centripetal'), T = keys.map((k) => k[0]); return (t) => { let i = 0; while (i < T.length - 2 && t > T[i + 1]) i++; const u = (i + THREE.MathUtils.clamp((t - T[i]) / (T[i + 1] - T[i]), 0, 1)) / (T.length - 1); return { pos: p.getPoint(u), look: l.getPoint(u) }; }; };
  const above = (p, k = 10) => p.setY(Math.max(p.y, heightAt(p.x, p.z) + k));
  let made = null, key = '';
  // the camera approaches the department's building from the side that leaves the central building behind it
  function plan(id) {
    if (made && key === id) return made; key = id; const { spot, R } = hubOf(id), b = spot.base, out = V(b.x - c.x, 0, b.z - c.z).normalize(), far = Math.hypot(b.x - c.x, b.z - c.z), tall = spot.h > 40 ? spot.h * 0.3 : 0, eye = (k, h) => above(b.clone().addScaledVector(out, k + tall).setY(spot.top.y + h - tall), 8), mid = b.clone().setY(b.y + spot.h * 0.55 + 3);
    // from the center to the building: the camera does not look down, it circles around from the side to the back of the building and the central building stays in frame
    const from = tower(near).add(V(0, 10, 0)), to = eye(R + 40, 15), way = from.clone().lerp(to, 0.5), o = way.clone().sub(c).setY(0), min = 120 + far * 0.12; if (o.length() < min) way.copy(c).addScaledVector(o.lengthSq() > 1 ? o.normalize() : V(-out.z, 0, out.x), min); above(way.setY(Math.max(from.y, to.y) + 14 + far * 0.05), 20);
    // if the building is on the other side of the center, the camera must not pass over the central building, it goes around in a circle
    const turn = Math.atan2(Math.sin(Math.atan2(to.z - c.z, to.x - c.x) - Math.atan2(from.z - c.z, from.x - c.x)), Math.cos(Math.atan2(to.z - c.z, to.x - c.x) - Math.atan2(from.z - c.z, from.x - c.x)));
    const around = (k) => { const a = Math.atan2(from.z - c.z, from.x - c.x) + turn * k, r = L(near, Math.hypot(to.x - c.x, to.z - c.z), k); return above(V(c.x + Math.cos(a) * r, L(from.y, to.y, k) + 10, c.z + Math.sin(a) * r), 20); }, look = (k) => c.clone().lerp(b, k).setY(L(c.y + 18, mid.y, k));
    const ways = Math.abs(turn) > 2 ? [[18.6, around(0.34), look(0.05)], [20.4, around(0.7), look(0.85)]] : [[19.6, way, c.clone().lerp(b, 0.35).setY(c.y + 10)]];
    // if the final shot is on the opposite side of the building, instead of flying over the city the camera pulls back from its own side
    const last = reel.end.map((a) => V(...a)), e = last[0].clone().sub(last[1]).setY(0).normalize(), back = out.clone().applyAxisAngle(V(0, 1, 0), tall ? 0.5 : 0), end = e.dot(out) < -0.4 ? [above(c.clone().addScaledVector(back, far + (tall ? 170 : 250)).setY(tall ? 150 : 190), 45), c.clone().lerp(b, tall ? 0.3 : 0).setY(22)] : last; // from slightly to the side, so the tall tower does not hide the central building
    return (made = {
      intro: path([[0, ...open(0)], [4, ...open(1)], [7.5, ...open(2)], [10.5, ...open(3)], [13.5, tower(near + 8).add(V(0, 12, 0)).addScaledVector(side, 8), c.clone().add(V(0, 22, 0))], [16.8, from, c.clone().add(V(0, 22, 0))], ...ways, [22.2, to, mid], [24, eye(R + 30, 11), mid]]),
      outro: path([[0, eye(R + 34, 14), mid], [3.4, above(b.clone().addScaledVector(out, 95).setY(95), 30), c.clone().lerp(b, 0.6).setY(8)], [8, ...end]]), top: spot.top.clone(), mid,
    });
  }
  const room = path([[25, V(-7.4, 2.35, 5), V(1.2, 1.05, -2.2)], [29.5, V(-2.2, 1.8, 3.9), V(2.2, 1.1, -0.8)], [33, V(0.75, 1.72, 3.05), V(2.45, 1.14, 0.17)], [36.8, V(1.5, 1.6, 2.1), V(2.44, 1.21, 0.17)], [39.2, V(0.6, 1.8, 0.2), V(-1.6, 1.5, -8)], [42, V(0.2, 1.85, -4.9), V(-3.6, 1.7, -14)]]);
  return (t, id) => {
    const hour = L(14.6, 19.2, S(t, 0.5, 9.5)), p = plan(id);
    if (t < 25) {
      const q = p.intro(Math.min(t, 24)), k = S(t, 23.6, 25); q.pos.lerp(p.mid, k * 0.9);
      return { mode: 'city', ...q, hour, labels: t > 12.6 && t < 17, tags: (t > 5 && t < 12) || t > 18.2, hot: t > 18 ? id : null, fade: S(t, 24.5, 25), fov: 50 };
    }
    if (t < 42) return { mode: 'office', ...room(t), hour, labels: false, tags: false, fade: (1 - S(t, 25, 25.8)) + S(t, 41.4, 42), fov: 58, hot: id };
    return { mode: 'city', ...p.outro(t - 42), hour, labels: false, tags: true, hot: t < 45 ? id : null, fade: (1 - S(t, 42, 42.7)) + S(t, 49.2, 50), fov: 50 };
  };
}
