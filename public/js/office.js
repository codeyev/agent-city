// Department office: each desk is a project, the mannequin is its agent, the monitor shows recent work. Dimensions in meters.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { NOISE } from './city.js';
import { T, FONT, TITLE, RTL, rtl } from './config.js';
import { num } from './i18n.js';
import { createScreens, fit } from './screens.js';

const W = 19, D = 11.5, H = 3.7, BACK = -D / 2, FRONT = D / 2;
// the first project (most recently active) sits at the desk closest to the camera
const SEATS = [[1, 1], [0, 1], [1, 0], [2, 0], [-1, 1], [0, 0], [3, 0], [2, 1]].map(([i, row]) => (row ? [-1.55 + i * 4.15, 1.15] : [-6.6 + i * 4.15, -2.7]));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), tmp = V(0, 0, 0);
const rnd = (n) => { const s = Math.sin(n * 91.7 + 3.1) * 43758.5; return s - Math.floor(s); };

export function createOffice(env) {
  const scene = new THREE.Scene(), U = env.uniforms, accent = new THREE.Color('#ff3d9a');
  const M = (o) => new THREE.MeshStandardMaterial(o);
  const neon = new THREE.MeshBasicMaterial({ color: '#fff' }), neonSoft = new THREE.MeshBasicMaterial({ color: '#fff' });
  const dark = M({ color: '#15151c', roughness: 0.45, metalness: 0.3 }), black = M({ color: '#08080c', roughness: 0.3, metalness: 0.4 }), wallM = M({ color: '#2a2833', roughness: 0.85 }), ceilM = M({ color: '#1b1a24', roughness: 0.95 });
  const skin = M({ color: '#e9dcc6', roughness: 0.64, metalness: 0.05 }), joint = M({ color: '#b79c78', roughness: 0.5 });
  const add = (geo, mat, x, y, z, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  // ---------- room
  add(new THREE.PlaneGeometry(W, D), ceilM, 0, H, 0).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) { const m = add(new THREE.PlaneGeometry(D, H), wallM, s * W / 2, H / 2, 0); m.rotation.y = -s * Math.PI / 2; }
  add(new THREE.PlaneGeometry(W, H), wallM, 0, H / 2, FRONT).rotation.y = Math.PI;
  add(B(W, 0.42, 0.16), black, 0, 0.21, BACK); add(B(W, 0.34, 0.16), black, 0, H - 0.17, BACK);
  add(B(W, 0.035, 0.05), neon, 0, H - 0.36, BACK + 0.07); add(B(W, 0.025, 0.05), neonSoft, 0, 0.44, BACK + 0.07);
  for (let i = 0; i <= 8; i++) { const x = -W / 2 + i * W / 8; add(B(0.1, H - 0.7, 0.14), black, x, H / 2, BACK); if (i % 8) add(B(0.028, H - 0.8, 0.03), neon, x, H / 2, BACK + 0.085); }
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, H - 0.7), new THREE.MeshBasicMaterial({ color: '#8fc3ff', transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false })); glass.position.set(0, H / 2, BACK); scene.add(glass);
  { // blinds: half drawn on some windows
    const slat = B(W / 8 - 0.16, 0.012, 0.075), g = new THREE.InstancedMesh(slat, M({ color: '#c9c4d6', roughness: 0.6 }), 8 * 16), m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), 0.55); let n = 0;
    [12, 4, 0, 0, 3, 0, 8, 14].forEach((c, i) => { for (let k = 0; k < c; k++) g.setMatrixAt(n++, m4.compose(V(-W / 2 + (i + 0.5) * W / 8, H - 0.46 - k * 0.068, BACK + 0.14), q, V(1, 1, 1))); }); g.count = n; scene.add(g);
  }
  const tubes = []; for (const [x, z, l] of [[-5.4, -2.2, 4.4], [1, -2.2, 4.4], [6.6, -2.2, 2.6], [-3.4, 1.7, 4.4], [3.4, 1.7, 4.4]]) { add(B(l + 0.1, 0.07, 0.12), black, x, H - 0.42, z); tubes.push(add(B(l, 0.03, 0.07), neonSoft, x, H - 0.47, z)); for (const s of [-1, 1]) add(B(0.012, 0.4, 0.012), black, x + s * l * 0.4, H - 0.2, z); }
  { // plants
    const leaf = M({ color: '#2f6b46', roughness: 0.7, side: THREE.DoubleSide }), pot = M({ color: '#d9d2c5', roughness: 0.6 }), lg = new THREE.PlaneGeometry(0.16, 0.95, 1, 5); for (let i = 0, a = lg.attributes.position; i < a.count; i++) { const y = a.getY(i) + 0.475; a.setXYZ(i, a.getX(i) * Math.sin(Math.min(1, y / 0.95 + 0.12) * Math.PI) * 1.3, y, y * y * 0.42); } lg.computeVertexNormals();
    for (const [x, z] of [[-8.8, -4.9], [8.8, -4.9], [8.7, 4.6]]) { add(new THREE.CylinderGeometry(0.26, 0.2, 0.5, 20), pot, x, 0.25, z); for (let i = 0; i < 15; i++) { const l = add(lg, leaf, x, 0.45, z); l.rotation.set(0, i * 2.4, 0); l.scale.setScalar(0.8 + rnd(i) * 0.75); } }
  }
  const canvasTex = (w, h) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const k = rtl(c.getContext('2d')); if (RTL) k.mirror(w); return { c, k, t }; }; // (right-to-left layout is no longer used here)
  const sign = canvasTex(2048, 512), signM = new THREE.MeshBasicMaterial({ map: sign.t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const signMesh = add(new THREE.PlaneGeometry(3.6, 0.9), signM, -W / 2 + 0.03, 3.12, -3); signMesh.rotation.y = Math.PI / 2;
  const wall = canvasTex(1800, 760), wallS = new THREE.MeshBasicMaterial({ map: wall.t, color: '#cfcfcf' }); add(B(0.08, 2.0, 4.6), black, -W / 2 + 0.05, 1.72, -3); const wallMesh = add(new THREE.PlaneGeometry(4.5, 1.9), wallS, -W / 2 + 0.1, 1.72, -3); wallMesh.rotation.y = Math.PI / 2;
  const board = canvasTex(1600, 900), boardM = new THREE.MeshBasicMaterial({ map: board.t, color: '#cfcfcf' }); add(B(0.08, 2.1, 3.66), black, W / 2 - 0.05, 2, -1.2); const boardMesh = add(new THREE.PlaneGeometry(3.56, 2), boardM, W / 2 - 0.1, 2, -1.2); boardMesh.rotation.y = -Math.PI / 2;

  // ---------- shiny floor
  const floor = new Reflector(new THREE.PlaneGeometry(W, D), { textureWidth: 1024, textureHeight: 1024, multisample: 4, clipBias: 0.001, shader: {
    name: 'Doseme', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uAccent: { value: accent } },
    vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv=textureMatrix*vec4(position,1.); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: NOISE + /* glsl */`uniform sampler2D tDiffuse; uniform vec3 uAccent; uniform float uNight; varying vec4 vUv; varying vec3 vW;
      void main(){ vec2 uv=vUv.xy/vUv.w; vec3 s=vec3(0.); float j=hh(gl_FragCoord.xy*.37); for(int i=0;i<8;i++){ float a=(float(i)+j)*.7854, r=.0016+.0075*fract(float(i)*.618+j); s+=texture2D(tDiffuse,uv+vec2(cos(a)*r,sin(a)*r*2.6)).rgb; } s/=8.;
        vec3 V=normalize(cameraPosition-vW); float fr=pow(1.-max(V.y,0.),2.2); vec2 t=abs(fract(vW.xz/1.2)-.5); float gr=smoothstep(.494,.488,max(t.x,t.y));
        vec3 base=mix(vec3(.16,.155,.15),vec3(.008,.008,.014),uNight); gl_FragColor=vec4((base+s*(.12+.6*fr))*mix(.7,1.,gr),1.); }` } });
  floor.material.uniforms.uNight = U.uNight; floor.material.uniforms.uAccent = { value: accent }; floor.rotation.x = -Math.PI / 2; scene.add(floor);

  // ---------- light
  const hemi = new THREE.HemisphereLight('#8ea4e8', '#1b1016', 0.5); scene.add(hemi);
  const pts = [[-5.5, 2.9, -2.4], [1, 2.9, -2.4], [6.5, 2.9, -1], [-2.5, 2.9, 2.6], [5, 2.9, 3]].map(([x, y, z], i) => { const l = new THREE.PointLight('#fff', 1, 11, 1.7); l.position.set(x, y, z); l.userData.white = i % 2; scene.add(l); return l; });
  const day = new THREE.DirectionalLight('#fff', 0); day.position.set(5, 6, -12); day.castShadow = true; day.shadow.mapSize.set(2048, 2048); Object.assign(day.shadow.camera, { left: -12, right: 12, top: 8, bottom: -8, near: 1, far: 30 }); day.shadow.bias = -0.0006; day.shadow.normalBias = 0.02; scene.add(day, day.target);

  // ---------- mannequin
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 14);
  const G = { head: new THREE.SphereGeometry(0.108, 24, 18).scale(0.92, 1.2, 1.02), neck: new THREE.CylinderGeometry(0.042, 0.05, 0.11, 14), chest: new THREE.SphereGeometry(0.2, 24, 18).scale(0.98, 1.02, 0.62), belly: new THREE.SphereGeometry(0.15, 20, 14).scale(0.95, 1, 0.7), hips: new THREE.SphereGeometry(0.165, 20, 14).scale(1.08, 0.72, 0.85), ball: new THREE.SphereGeometry(0.052, 14, 10), uarm: cap(0.043, 0.2), farm: cap(0.036, 0.19), hand: new THREE.SphereGeometry(0.045, 12, 8).scale(0.8, 0.5, 1.35), thigh: cap(0.07, 0.28), shin: cap(0.052, 0.3), foot: B(0.085, 0.06, 0.23) };
  const between = (m, a, b) => { m.position.lerpVectors(a, b, 0.5); m.quaternion.setFromUnitVectors(UP, tmp.subVectors(b, a).normalize()); };
  function mannequin(seated) {
    const g = new THREE.Group(), P = {}; const p = (k, geo, mat = skin) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m); return (P[k] = m); };
    for (const k of ['head', 'neck', 'chest', 'belly', 'hips']) p(k, G[k]);
    for (const s of ['L', 'R']) { p('ua' + s, G.uarm); p('fa' + s, G.farm); p('hd' + s, G.hand); p('sh' + s, G.ball, joint); p('el' + s, G.ball, joint); p('th' + s, G.thigh); p('kn' + s, G.ball, joint).scale.setScalar(1.25); p('sn' + s, G.shin); p('ft' + s, G.foot); }
    g.userData = { P, seated, seed: Math.random() * 10 };
    return g;
  }
  function poseSeated(g, t, mode, s) { // mode 1 working, 0.5 on a break, 0 waiting
    const { P } = g.userData, w = mode === 1, lean = w ? -0.07 + 0.015 * Math.sin(t * 0.9 + s) : mode ? 0.09 : 0.05, br = Math.sin(t * 1.3 + s) * 0.004, at = (x, y, z) => V(x, y, z + (y - 0.55) * -lean * -1.6);
    P.hips.position.set(0, 0.56, 0.02); P.belly.position.copy(at(0, 0.72, 0)); P.chest.position.copy(at(0, 0.93 + br, 0)); P.neck.position.copy(at(0, 1.135 + br, -0.005)); const nod = mode === 0 ? 0.42 : 0; P.head.position.copy(at(0, 1.285 + br - nod * 0.05, -0.02 - nod * 0.07)); P.head.rotation.set(nod + (w ? Math.sin(t * 0.6 + s) * 0.05 : 0), w ? Math.sin(t * 0.37 + s * 2) * 0.2 : Math.sin(t * 0.2 + s) * 0.35 * mode, 0);
    for (const [k, q] of [['L', -1], ['R', 1]]) {
      const sh = at(q * 0.205, 1.04 + br, 0), ty = w ? Math.max(0, Math.sin(t * (9 + q) + s * 3 + q)) * 0.022 * (Math.sin(t * 0.8 + s) > -0.55) : 0;
      const hd = w ? V(q * 0.13 + Math.sin(t * 1.7 + s + q) * 0.025, 0.785 + ty, -0.47) : V(q * 0.1, 0.665, -0.2), el = V(q * (w ? 0.265 : 0.27), w ? 0.79 : 0.78, sh.z + (w ? -0.13 : 0.02));
      P['sh' + k].position.copy(sh); P['el' + k].position.copy(el); between(P['ua' + k], sh, el); between(P['fa' + k], el, hd); P['hd' + k].position.copy(hd);
      const hp = V(q * 0.095, 0.545, -0.02), kn = V(q * 0.125, 0.535, -0.44), an = V(q * 0.13, 0.09, -0.4 + (w ? 0 : 0.08)); between(P['th' + k], hp, kn); P['kn' + k].position.copy(kn); between(P['sn' + k], kn, an); P['ft' + k].position.set(an.x, 0.035, an.z - 0.06);
    }
  }
  function poseWalk(g, t, moving, s) {
    const { P } = g.userData, a = moving ? t * 5.2 + s : 0, bob = moving ? Math.abs(Math.sin(a)) * 0.02 : 0; P.hips.position.set(0, 0.93 + bob, 0); P.belly.position.set(0, 1.09 + bob, 0); P.chest.position.set(0, 1.3 + bob, 0); P.neck.position.set(0, 1.51 + bob, 0); P.head.position.set(0, 1.66 + bob, -0.01); P.head.rotation.set(0.12, 0, 0);
    for (const [k, q] of [['L', -1], ['R', 1]]) { const sw = moving ? Math.sin(a) * q : q * 0.1, hp = V(q * 0.09, 0.9 + bob, 0), kn = V(q * 0.095, 0.5 + bob, -sw * 0.2 - 0.03), an = V(q * 0.095, 0.1 + Math.max(0, moving ? Math.cos(a) * q : 0) * 0.1, -sw * 0.36 + 0.04); between(P['th' + k], hp, kn); P['th' + k].scale.y = 1.08; P['kn' + k].position.copy(kn); between(P['sn' + k], kn, an); P['sn' + k].scale.y = 1.05; P['ft' + k].position.set(an.x, an.y - 0.05, an.z - 0.06); const sh = V(q * 0.205, 1.41 + bob, 0), el = V(q * 0.245, 1.17 + bob, q > 0 ? -0.1 : sw * 0.12), hd = q > 0 ? V(0.1, 1.17 + bob, -0.33) : V(-0.25, 0.95 + bob, sw * 0.3 - 0.06); P['sh' + k].position.copy(sh); P['el' + k].position.copy(el); between(P['ua' + k], sh, el); between(P['fa' + k], el, hd); P['hd' + k].position.copy(hd); }
  }

  // ---------- desks
  const ledge = new THREE.MeshBasicMaterial({ color: '#fff' }), chairM = M({ color: '#1c1b24', roughness: 0.6 }), mug = M({ color: '#ffd23e', roughness: 0.4, emissive: '#ffb52e', emissiveIntensity: 0.5 });
  const desks = SEATS.map(([x, z], i) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    const A = (geo, mat, a, b, c) => { const m = add(geo, mat, a, b, c, g); m.castShadow = m.receiveShadow = true; return m; };
    A(B(2.5, 0.05, 0.95), dark, 0, 0.735, -0.75); A(B(2.5, 0.016, 0.018), ledge, 0, 0.735, -0.27).castShadow = false; for (const s of [-1, 1]) A(B(0.05, 0.71, 0.85), black, s * 1.2, 0.355, -0.75);
    const scr = canvasTex(1280, 720), sm = new THREE.MeshBasicMaterial({ map: scr.t, color: '#cfcfcf' }); A(B(1.3, 0.76, 0.03), black, -0.1, 1.24, -1.0); A(B(0.07, 0.3, 0.05), black, -0.1, 0.88, -1.03); A(B(0.34, 0.015, 0.2), black, -0.1, 0.767, -1.02); const s = A(new THREE.PlaneGeometry(1.26, 0.71), sm, -0.1, 1.24, -0.983); s.castShadow = false;
    const side = canvasTex(512, 720), s2 = new THREE.MeshBasicMaterial({ map: side.t, color: '#cfcfcf' }); const g2 = new THREE.Group(); g2.position.set(0.88, 0, -0.9); g2.rotation.y = -0.42; g.add(g2); add(B(0.5, 0.68, 0.025), black, 0, 1.2, 0, g2); add(new THREE.PlaneGeometry(0.47, 0.65), s2, 0, 1.2, 0.0135, g2); add(B(0.05, 0.3, 0.04), black, 0, 0.9, -0.02, g2);
    A(B(0.46, 0.018, 0.15), black, 0, 0.77, -0.5); A(B(0.06, 0.02, 0.1), black, 0.34, 0.77, -0.5); if (i % 2 === 0) A(new THREE.CylinderGeometry(0.04, 0.036, 0.095, 18), mug, 0.52, 0.807, -0.52); else A(B(0.2, 0.03, 0.27), M({ color: '#c9b48a', roughness: 0.8 }), -0.95, 0.775, -0.6);
    const ch = new THREE.Group(); g.add(ch); const cA = (geo, a, b, c, m = chairM) => { const o = add(geo, m, a, b, c, ch); o.castShadow = true; return o; }; cA(B(0.5, 0.07, 0.48), 0, 0.45, 0); cA(B(0.46, 0.56, 0.05), 0, 0.84, 0.27).rotation.x = 0.1; cA(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 10), 0, 0.25, 0, black); for (let k = 0; k < 5; k++) { const l = cA(B(0.05, 0.03, 0.3), Math.sin(k * 1.257) * 0.14, 0.06, Math.cos(k * 1.257) * 0.14, black); l.rotation.y = k * 1.257; }
    const spot = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.66, 44).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); spot.position.set(0, 0.012, 0.05); g.add(spot);
    const hit = new THREE.Mesh(B(2.5, 1.75, 1.75).translate(0, 0.87, -0.35), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); hit.visible = false; hit.userData.i = i; g.add(hit);
    const man = mannequin(true); g.add(man); const glow = new THREE.PointLight('#cfe4ff', 0, 2.6, 1.8); glow.position.set(-0.1, 1.2, -0.62); g.add(glow);
    return { g, scr, side, sm, s2, man, glow, spot, hit, p: null, key: '', seed: i * 1.7 };
  });
  const walkers = [0, 1, 2].map((i) => { const m = mannequin(false); m.visible = false; scene.add(m); const tab = add(B(0.2, 0.012, 0.27), black, 0.02, 1.2, -0.36, m); tab.rotation.x = 0.35; const gl = add(new THREE.PlaneGeometry(0.18, 0.24), ledge, 0.02, 1.208, -0.36, m); gl.rotation.x = -Math.PI / 2 + 0.35; return { m, i }; });

  // ---------- screen capture
  let dept = null, now = () => Date.now();
  const screens = createScreens((id) => { desks.forEach((d) => { if (d.p?.id === id) drawScreen(d, clock); }); drawWall(clock); });
  let clock = 0;
  function drawScreen(d, t) { screens.monitor(d.scr.k, d.p, dept, t, now()); d.scr.t.needsUpdate = true; }
  // big screen: active projects in turn, or projects with a website if nobody is working
  function drawWall(t) {
    const on = dept.projects.filter((p) => p.status === 'working'), cov = dept.projects.filter((p) => p.cover), set = on.length ? on : cov.length ? cov : dept.projects; if (!set.length) return;
    screens.wall(wall.k, set[Math.floor(t / 9) % set.length], dept, t, now()); wall.t.needsUpdate = true;
  }
  function drawSide(d, t) {
    const { k } = d.side, p = d.p, on = p.status !== 'idle'; k.fillStyle = on ? '#0c1126' : '#05060b'; k.fillRect(0, 0, 512, 720); d.side.t.needsUpdate = true; if (!on) return;
    k.textAlign = 'left'; const stat = (y, n, s, c) => { k.fillStyle = c; k.font = `700 96px ${TITLE}`; k.fillText(n, 36, y); k.fillStyle = '#9ba8d8'; k.font = `500 32px ${FONT}`; k.fillText(s, 38, y + 48); };
    stat(130, num(p.sessions), T.sessions(p.sessions), '#fff'); stat(320, num(p.subagents), T.subagents(p.subagents), dept.color); for (let i = 0; i < 26; i++) { const h = 24 + 150 * rnd(i * 3 + Math.floor(t * (p.status === 'working' ? 1.4 : 0) + i * 0.3) + d.seed) * (0.45 + 0.55 * i / 26); k.fillStyle = i > 21 ? dept.color : 'rgba(130,150,230,.35)'; k.fillRect(36 + i * 17, 670 - h, 11, h); }
  }
  function drawBoard() {
    const { k } = board; k.fillStyle = '#070a18'; k.fillRect(0, 0, 1600, 900); k.textAlign = 'left'; k.fillStyle = dept.color; k.fillRect(0, 0, 1600, 10); k.fillStyle = '#fff'; fit(k, dept.name, 1300, 84, TITLE); k.fillText(dept.name, 60, 140); k.font = `500 40px ${FONT}`; k.fillStyle = '#93a0d2'; const w = dept.projects.filter((p) => p.status === 'working').length; k.fillText(`${T.count(dept.projects.length, dept.demo)}${T.comma ?? ', '}${T.working(w)}`, 62, 205);
    dept.projects.slice(0, 8).forEach((p, i) => { const y = 300 + i * 72, on = p.status === 'working'; k.fillStyle = on ? '#7dffb0' : p.status === 'break' ? '#ffcf6b' : '#39426b'; k.beginPath(); k.arc(76, y - 13, 12, 0, 7); k.fill(); k.fillStyle = on ? '#fff' : '#b3bee6'; fit(k, p.name, 780, 42, FONT, 600); k.fillText(p.name, 112, y); k.textAlign = 'right'; k.font = `500 36px ${FONT}`; k.fillStyle = '#7f8bbf'; k.fillText(T.ago(p.lastAt, now()), 1540, y); k.textAlign = 'left'; }); board.t.needsUpdate = true;
  }
  function drawSign() { const { k } = sign; k.clearRect(0, 0, 2048, 512); k.textAlign = 'center'; fit(k, dept.name, 1900, 210, TITLE, 700); k.lineJoin = 'round'; for (const [b, a] of [[50, 0.5], [18, 0.9]]) { k.shadowColor = dept.color; k.shadowBlur = b; k.globalAlpha = a; k.fillStyle = dept.color; k.fillText(dept.name, 1024, 320); } k.globalAlpha = 1; k.shadowBlur = 0; k.fillStyle = '#fff'; k.globalAlpha = 0.85; k.fillText(dept.name, 1024, 320); k.globalAlpha = 1; sign.t.needsUpdate = true; }

  function setDepartment(d) {
    const changed = !dept || dept.id !== d.id || dept.name !== d.name; dept = d; accent.set(d.color);
    desks.forEach((k, i) => { const p = d.projects[i] ?? null; k.p = p; k.man.visible = !!p; const key = p ? JSON.stringify([p.name, p.status, p.feed.at(-1), p.sessions, p.subagents, p.cover, !!p.veil, d.color]) : ''; if (key !== k.key || changed) { k.key = key; if (p) { drawScreen(k, clock); drawSide(k, 0); } else { for (const s of [k.scr, k.side]) { s.k.fillStyle = '#030408'; s.k.fillRect(0, 0, 1280, 720); s.t.needsUpdate = true; } } } });
    let n = Math.min(3, d.projects.reduce((s, p) => s + p.liveSubagents, 0)); walkers.forEach((w, i) => { w.m.visible = i < n; });
    screens.preload(d.projects.slice(0, desks.length)); drawBoard(); drawWall(clock); if (changed) drawSign();
  }
  let tick = -1, hover = -1;
  const ray = new THREE.Raycaster();
  function pick(ndc, cam) { ray.setFromCamera(ndc, cam); for (const d of desks) d.hit.visible = !!d.p; const h = ray.intersectObjects(desks.map((d) => d.hit))[0]; for (const d of desks) d.hit.visible = false; return h ? h.object.userData.i : -1; }
  // close-up of the desk: over the shoulder to the monitor
  const closeUp = (i) => { const [x, z] = SEATS[i]; return [V(x - 0.98, 1.62, z + 0.72), V(x - 0.13, 1.22, z - 0.98)]; };
  const c = new THREE.Color(), white = new THREE.Color('#fff');
  function update(t) {
    const n = env.night, f = Math.floor(t * 5); clock = t;
    neon.color.copy(accent).lerp(white, 0.25).multiplyScalar(0.5 + 2.1 * n); neonSoft.color.copy(accent).lerp(white, 0.62).multiplyScalar(0.7 + 1.1 * n); ledge.color.copy(accent).multiplyScalar(0.5 + 1.2 * n); signM.color.setScalar(0.7 + 0.5 * n);
    for (const l of pts) { l.color.copy(accent).lerp(white, l.userData.white ? 0.72 : 0.22); l.intensity = (l.userData.white ? 9 : 17) * (0.2 + 0.8 * n); }
    hemi.color.copy(env.hemi.color); hemi.groundColor.set('#1b1016').lerp(c.set('#d8cdbc'), 1 - n); hemi.intensity = 0.5 + 1.5 * (1 - n); day.color.copy(env.sun.color); day.intensity = (1 - n) * 2.6; wallM.color.set('#2a2833').lerp(c.set('#d8d1c4'), 1 - n); ceilM.color.set('#1b1a24').lerp(c.set('#e4dfd5'), 1 - n); dark.color.set('#15151c').lerp(c.set('#6b5844'), 1 - n);
    desks.forEach((d, i) => { d.spot.visible = !!d.p && d.p.status !== 'idle'; if (!d.p) { d.glow.intensity = 0; return; } const m = d.p.status === 'working' ? 1 : d.p.status === 'break' ? 0.5 : 0; d.spot.material.color.set(m === 1 ? '#27e878' : '#ffb638').multiplyScalar(hover === i ? 1.5 : 0.85); d.spot.material.opacity = m === 1 ? 0.62 + 0.2 * Math.sin(t * 2.6 + i) : 0.4; d.spot.scale.setScalar(m === 1 ? 1 + 0.05 * Math.sin(t * 2.6 + i) : 1); poseSeated(d.man, t, m, d.seed); d.glow.intensity = m === 1 ? 0.75 : m ? 0.35 : 0.03; if (m === 1 && f !== tick && (f + i) % 2 === 0) { drawScreen(d, t); if ((f + i) % 6 === 0) drawSide(d, t); } });
    walkers.forEach(({ m, i }) => { if (!m.visible) return; const L = 13.5, q = (t * 0.75 + i * 9.3) % (2 * L), fw = q < L, x = -L / 2 + (fw ? q : 2 * L - q); m.position.set(x, 0, -1.55 + i * 0.42); m.rotation.y = fw ? -Math.PI / 2 : Math.PI / 2; poseWalk(m, t, true, i * 2); });
    if (f !== tick && f % 2 === 0) drawWall(t);
    tick = f;
  }
  return { scene, setDepartment, update, pick, closeUp, setHover: (i) => { hover = i; }, projectAt: (i) => desks[i]?.p ?? null, get loading() { return screens.loading; }, SEATS, size: { W, D, H }, setClock: (fn) => { now = fn; }, refresh: () => dept && drawBoard(), get dept() { return dept; } };
}
