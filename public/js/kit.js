// Shared tools for hand-modelling landmark buildings. Unit: 1 = 10 m, height with VS.
import * as THREE from 'three';
import { patch, VS, NOISE } from './city.js';

export const m = (metres) => metres * VS; // meters → scene height
const V2 = (a) => a.map(([r, y]) => new THREE.Vector2(r, y));

export const ELLIPSE = (a, b, n = 48) => Array.from({ length: n }, (_, i) => { const t = i / n * Math.PI * 2; return [Math.cos(t) * a, Math.sin(t) * b]; });
// rounded rectangle: the larger p is, the closer it gets to a square
export const ROUND = (a, b, p = 5, n = 48) => ELLIPSE(1, 1, n).map(([c, s]) => [Math.sign(c) * Math.pow(Math.abs(c), 2 / p) * a, Math.sign(s) * Math.pow(Math.abs(s), 2 / p) * b]);
export const SQUARE = (a, b, n = 12) => { const o = [], c = [[a, -b], [a, b], [-a, b], [-a, -b]]; for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) { const [p, q] = [c[k], c[(k + 1) % 4]], t = i / n; o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } return o; };

// stepped rising shape: ringAt(t) → [[x,z]...], t 0..1; uv = (around, height); the cap has uv.y = 2
export function loft(ringAt, H, steps = 24, { cap = true, top } = {}) {
  const P = [], T = [], I = [], n = ringAt(0).length, y = top ?? (() => H);
  for (let j = 0; j <= steps; j++) { const t = j / steps, r = ringAt(t); for (let i = 0; i <= n; i++) { const [x, z] = r[i % n]; P.push(x, t * y(x, z), z); T.push(i / n, t); } }
  for (let j = 0; j < steps; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  if (cap) { const r = ringAt(1), s = P.length / 3, c = r.map(([x, z]) => new THREE.Vector2(x, z)); for (const [x, z] of r) { P.push(x, y(x, z), z); T.push(0.5, 2); } for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(c, [])) (c[b].x - c[a].x) * (c[d].y - c[a].y) - (c[b].y - c[a].y) * (c[d].x - c[a].x) > 0 ? I.push(s + a, s + d, s + b) : I.push(s + a, s + b, s + d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}

// keep night lighting from looking flat: outward-facing and top surfaces get darker, as if a spotlight hits from below
const FLOOD = 'totalEmissiveRadiance*=mix(.22,1.12,clamp(normal.z,0.,1.))*(1.-.5*max(dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz),0.));';

export function createKit(scene, env, city) {
  const U = env.uniforms, g = new THREE.Group(), lit = [], ticks = []; scene.add(g);
  // if an emissive colour is given, the material glows at night (k: strength)
  const M = (o, color, k = 1) => { const x = new THREE.MeshStandardMaterial({ roughness: 0.6, ...o, ...(color ? { emissive: new THREE.Color(color), emissiveIntensity: 0 } : {}) }); if (color) { lit.push([x, k]); patch(x, { fEmissive: FLOOD }); } return x; };
  const add = (geo, mat, x, y, z, ry = 0, parent = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const lathe = (profile, n = 32) => new THREE.LatheGeometry(V2(profile), n);
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
  // local coordinate group: building centre, angle and ground height
  const site = ({ x, z }, ry = 0, r = 0, dy = 0) => { const o = new THREE.Group(); o.position.set(x, city.heightAt(x, z) + dy, z); o.rotation.y = ry; g.add(o); if (r) city.keepOut.push([x, z, r]); return { o, add: (geo, mat, a = 0, b = 0, c = 0, q = 0) => add(geo, mat, a, b, c, q, o) }; };

  // windowed facade for a loft. cells: [windows around, floors]; dens: share of lit windows; edge: corner light
  function facade({ color = '#8fb3c9', frame = 0.55, cells = [40, 30], dens = 0.45, rough = 0.2, metal = 0.4, tint = '#ffd29a', tint2 = '#a8d8ff', glow = 0.85, wash = '#000000', rib = 0, side = THREE.FrontSide, extra = '' }) {
    return patch(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal * 0.35, side }), {
      uniforms: { uNight: U.uNight, uTime: U.uTime, uCells: { value: new THREE.Vector2(...cells) }, uT1: { value: new THREE.Color(tint) }, uT2: { value: new THREE.Color(tint2) }, uWash: { value: new THREE.Color(wash) } },
      vPars: 'varying vec2 vQ0; varying vec3 vP;', vMain: 'vQ0=uv; vP=position;',
      fPars: NOISE + 'varying vec2 vQ0; varying vec3 vP; uniform float uNight,uTime; uniform vec2 uCells; uniform vec3 uT1,uT2,uWash; float gW; vec2 vQ;',
      // at the edge pixels of the building uv can go too far out of range
      fColor: /* glsl */`vQ=clamp(vQ0,0.,2.); vec2 ce=vQ*uCells, fc=fract(ce), fw=fwidth(ce); float lod=smoothstep(.35,1.,max(fw.x,fw.y)), wall=step(vQ.y,1.5);
        gW=smoothstep(.05,.1+fw.x,fc.x)*smoothstep(.05,.1+fw.x,1.-fc.x)*smoothstep(.12,.2+fw.y,fc.y); gW=mix(gW,.72,lod)*wall;
        diffuseColor.rgb*=mix(${frame.toFixed(3)},1.,gW); ${rib ? `diffuseColor.rgb=mix(vec3(.9,.87,.8),diffuseColor.rgb,smoothstep(${rib.toFixed(2)},${(rib + 0.08).toFixed(2)},fc.x));` : ''} diffuseColor.rgb*=mix(1.,.34,uNight);`,
      fRough: 'roughnessFactor=mix(.6,roughnessFactor,gW);',
      fEmissive: /* glsl */`{ vec2 id=floor(ce); float r=hh(id+3.1), r2=hh(id*1.7+9.); float on=mix(step(${(1 - dens).toFixed(3)},r),${(dens * 0.8).toFixed(3)},lod);
        totalEmissiveRadiance+=gW*on*mix(uT1,uT2,step(.75,r2))*(.55+.6*r2)*uNight*${glow.toFixed(3)}; totalEmissiveRadiance+=uWash*uNight*wall*(.25+.75*exp(-vQ.y*3.)); ${extra} }`,
    });
  }
  // cover whose colour changes at night (tent, circus, concert hall)
  const glowSkin = (o, body) => patch(new THREE.MeshStandardMaterial({ roughness: 0.35, side: THREE.DoubleSide, ...o }), {
    uniforms: { uNight: U.uNight, uTime: U.uTime, uGold: U.uGold }, vPars: 'varying vec2 vQ; varying vec3 vP;', vMain: 'vQ=uv; vP=position;', fPars: NOISE + 'varying vec2 vQ; varying vec3 vP; uniform float uNight,uTime,uGold;', fEmissive: `{ ${body} }` });

  // ---------- ready-made types
  // classical building: columns, pediment. w width, d depth, h height (units)
  function classic(at, ry, { w, d, h, cols = 8, color = '#f1e7d2', pediment = true, step = 0.5, r, back = 0 }) {
    const s = site(at, ry, r ?? Math.max(w, d) * 0.62), wall = M({ color, roughness: 0.85 }, '#ffb765', 0.22), colM = M({ color: '#fffaf0', roughness: 0.7 }, '#ffd9a0', 0.5), roof = M({ color: '#8d9aa0', roughness: 0.7 });
    s.add(box(w + 1.2, step, d + 2.6), wall, 0, 0, 0.4); s.add(box(w, h, d), wall, 0, step, 0); s.add(box(w + 0.5, 0.3, d + 0.5), colM, 0, step + h, 0);
    if (back) s.add(box(w * 0.62, back, d * 0.5), wall, 0, step + h, -d * 0.16);
    const pw = w * 0.62, cg = new THREE.CylinderGeometry(0.16, 0.19, h * 0.86, 10).translate(0, h * 0.43, 0);
    for (let i = 0; i < cols; i++) s.add(cg, colM, (i / (cols - 1) - 0.5) * pw, step, d / 2 + 0.95); s.add(box(pw + 0.8, h * 0.14, 1.5), colM, 0, step + h * 0.86, d / 2 + 0.6);
    if (pediment) { const t = new THREE.Shape(); t.moveTo(-pw / 2 - 0.4, 0); t.lineTo(pw / 2 + 0.4, 0); t.lineTo(0, h * 0.32); s.add(new THREE.ExtrudeGeometry(t, { depth: 1.6, bevelEnabled: false }), colM, 0, step + h, d / 2 - 0.25); }
    s.add(box(w * 0.94, 0.12, d * 0.9), roof, 0, step + h + 0.3, 0);
    for (const e of [-1, 1]) for (let i = 0; i < 4; i++) s.add(box(0.36, h * 0.5, 0.06), M({ color: '#4a5560', roughness: 0.3 }, '#ffcf8a', 1), e * (pw / 2 + 0.8 + i * (w - pw) / 2 / 4), step + h * 0.25, d / 2 + 0.02);
    return s;
  }
  // stadium: bowl, pitch, optional covered roof
  function stadium(at, ry, { a, b, h, roof = false, color = '#e6eaee', glow = '#8fd0ff', r }) {
    const s = site(at, ry, r ?? Math.max(a, b) * 1.02), shell = facade({ color, cells: [72, 5], dens: 0.5, tint: glow, tint2: '#ffffff', glow: 0.7, rough: 0.5, metal: 0.2 });
    s.add(loft((t) => ELLIPSE(a * (0.93 + 0.09 * t), b * (0.93 + 0.09 * t), 60), h, 6, { cap: false }), shell);
    if (roof) { const y = (t) => h + (1 - t * t) * h * 0.42; const ring = []; for (let i = 0; i <= 10; i++) ring.push([1.02 * (1 - i / 10) + 0.001, y(1 - i / 10)]); s.add(lathe(ring, 60).scale(a, 1, b), M({ color: '#f2f4f6', roughness: 0.45, metalness: 0.1, side: THREE.DoubleSide }, glow, 0.3)).castShadow = false; }
    else { const p = []; for (let i = 0; i <= 8; i++) p.push([1.02 - i * 0.055, h - i * h * 0.1]); s.add(lathe(p, 60).scale(a, 1, b), M({ color: '#3f78b5', roughness: 0.8, side: THREE.DoubleSide }, '#6aa8ff', 0.2)); s.add(new THREE.CircleGeometry(1, 60).rotateX(-Math.PI / 2).scale(a * 0.6, 1, b * 0.6), M({ color: '#b5533c', roughness: 0.9 }), 0, h * 0.16, 0); s.add(new THREE.PlaneGeometry(a * 0.82, b * 0.66).rotateX(-Math.PI / 2), M({ color: '#4f9a3f', roughness: 0.9 }, '#63c84f', 0.5), 0, h * 0.18, 0); }
    return s;
  }
  const dome = (r, squash = 1.15, n = 28) => { const p = []; for (let i = 0; i <= 14; i++) { const t = i / 14 * Math.PI / 2; p.push([Math.max(0.001, Math.cos(t) * r * (1 + 0.1 * Math.sin(t * 2))), Math.sin(t) * r * squash]); } return lathe(p, n); };
  const spike = (r, h) => lathe([[r, 0], [r * 1.6, h * 0.12], [r * 0.5, h * 0.22], [r * 1.1, h * 0.34], [r * 0.3, h * 0.46], [0.004, h]], 10);
  const minaret = (s, x, z, h, r, white, cap) => { s.add(lathe([[r * 1.25, 0], [r * 1.25, h * 0.22], [r, h * 0.25], [r * 0.9, h * 0.6], [r * 1.5, h * 0.63], [r * 1.5, h * 0.66], [r * 0.8, h * 0.67], [r * 0.75, h * 0.8], [r * 1.2, h * 0.815], [r * 0.6, h * 0.83]], 14), white, x, 0, z); s.add(lathe([[r * 0.75, 0], [r * 0.6, h * 0.05], [0.005, h * 0.18]], 12), cap, x, h * 0.82, z); };
  // red signal light
  const beacon = (x, y, z, r = 0.3) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff2a1a' })); b.position.set(x, y, z); g.add(b); ticks.push((t) => b.material.color.setRGB(1.6 * (0.35 + 0.65 * (Math.sin(t * 3 + x) > 0)), 0.1, 0.05)); };

  return { g, U, M, add, lathe, box, site, facade, glowSkin, classic, stadium, dome, spike, minaret, beacon, ticks, update(t) { for (const [x, k] of lit) x.emissiveIntensity = k * env.night; for (const f of ticks) f(t); } };
}

// Facade of the central building: 12 departments, 12 horizontal layers. When uMode is 1 the layers glow in the department colour. show: the normal night look (GLSL vec3)
export function bandShape(scene, { center, H, y0 = 0.02, y1 = 0.98, r, holoY, meshes = [], update = () => {} }) {
  const g = new THREE.Group(); scene.add(g);
  const mode = { value: 0 }, dim = { value: 1 }, uCol = { value: Array.from({ length: 12 }, () => new THREE.Color('#888')) }, uAct = { value: new Array(12).fill(0) }, uHot = { value: -1 };
  const slot = (i) => (2 - (i >> 2)) * 4 + i % 4, bands = []; // first group at the top
  for (let i = 0; i < 12; i++) { const s = slot(i); bands.push({ tower: i >> 2, band: i % 4, at: new THREE.Vector3(center.x, center.y + H * (y0 + (y1 - y0) * (s + 0.5) / 12), center.z), r }); }
  return {
    group: g, center, H, bands, meshes, mode, dim, holoY, columns: 1, uniforms: { uMode: mode, uDim: dim, uCol, uAct, uHot },
    glsl: { pars: 'uniform float uMode,uDim,uHot,uAct[12]; uniform vec3 uCol[12];', dep: /* glsl */`vec3 dep(float h,vec2 q){ float b=clamp((h-${y0.toFixed(3)})/${(y1 - y0).toFixed(3)}*12.,0.,11.999); int i=int(b); float f=fract(b), a=uAct[i]; vec3 c=uCol[i]; float e=smoothstep(.10,.0,min(f,1.-f)); float w=step(1.-mix(.3,.85,a),hh(q+floor(uTime*mix(.02,.35,a)+hh(q*1.3)*9.)*.017)); return c*(.22+.5*w*(.55+.45*a)+e*.5+(abs(uHot-float(i))<.5?.45:0.))+vec3(1.,.9,.7)*w*.06; }` },
    paint: (i, color, act) => { uCol.value[slot(i)].set(color); uAct.value[slot(i)] = act; }, hot: (i) => { uHot.value = i < 0 ? -1 : slot(i); },
    at: (hit) => { const s = Math.min(11, Math.max(0, Math.floor(((hit.point.y - center.y) / H - y0) / (y1 - y0) * 12))); return (2 - (s >> 2)) * 4 + s % 4; }, update,
  };
}
