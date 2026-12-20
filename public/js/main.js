import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createEnv, cityHour } from './env.js';
import { createCity } from './city.js';
import { createCenter } from './center.js';
import { createOffice } from './office.js';
import { createReel, REEL_LENGTH } from './reels.js';
import { demoState, realView, connectReal } from './data.js';
import { createPanel } from './panel.js';
import { createHubs } from './hubs.js';
import { createPeople } from './people.js';
import { createTip } from './tip.js';
import { CITY, T, RTL, SHOT } from './config.js';

const Q = new URLSearchParams(location.search), $ = (s) => document.querySelector(s);
const canvas = $('#scene'), prefs = JSON.parse(localStorage.getItem('agent-city') ?? '{}');
const ui = { time: ['day', 'night'].find((x) => x === (Q.get('time') ?? prefs.time)) ?? 'auto', data: CITY.real ? 'real' : CITY.solo ? 'demo' : Q.get('data') ?? prefs.data ?? 'demo', hide: Q.has('hide') || (prefs.hide ?? false), mode: 'city', dept: null, reel: null };
const save = () => localStorage.setItem('agent-city', JSON.stringify(CITY.solo ? { ...prefs, time: ui.time } : { time: ui.time, data: ui.data, hide: ui.hide, city: CITY.id }));
save(); // remember the last city
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, offline = Q.has('render');
const NAMES = SHOT && Q.get('lang') ? { ...CITY, lang: Q.get('lang') } : CITY; // Reels shot: language of the department names (?lang=en)

const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance', preserveDrawingBuffer: offline });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;

await Promise.all(CITY.font ? [500, 600, 700].flatMap((w) => CITY.font.split(', ').map((f) => document.fonts.load(`${w} 40px ${f}`, 'Aa 123 CRM'))) : ['600 40px "Unbounded Variable"', '700 40px "Unbounded Variable"', '500 40px "Onest Variable"', '600 40px "Onest Variable"'].map((f) => document.fonts.load(f, 'Agent city 123')));
const [mapData, model] = await Promise.all([fetch(`data/${CITY.base ?? CITY.id}.json`).then((r) => { if (!r.ok) throw new Error(T.ui.noMap); return r.json(); }), import(`./${CITY.base ?? CITY.id}.js`)]);

const scene = new THREE.Scene(), env = createEnv(scene), city = createCity(scene, env, mapData);
const landmarks = model.createLandmarks(scene, env, city), hero = createCenter(env, model.createShape(scene, env, city)); city.finishBuildings();
const hubs = createHubs(scene, env, city, hero), people = createPeople(scene, env, city), tip = createTip();
const office = createOffice(env);
env.sun.shadow.autoUpdate = false;

// colored dust in the air
const dust = (() => {
  const n = 1500, p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n), pal = ['#ffd27a', '#ff7ac8', '#7ab8ff', '#fff1cf', '#ffb35c', '#9d86ff'].map((x) => new THREE.Color(x));
  for (let i = 0; i < n; i++) { p.set([(Math.random() - 0.5) * 1500, 120 + Math.random() * 420, (Math.random() - 0.5) * 1500], i * 3); const k = pal[i % 6]; c.set([k.r, k.g, k.b], i * 3); s[i] = Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aC', new THREE.BufferAttribute(c, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...env.uniforms, uPx: { value: 1 } },
    vertexShader: 'attribute vec3 aC; attribute float aS; uniform float uTime,uPx; varying vec3 vC; varying float vA; void main(){ vC=aC; vec3 p=position; p.y+=sin(uTime*.22+aS*40.)*14.; p.x+=cos(uTime*.16+aS*70.)*16.; vec4 m=modelViewMatrix*vec4(p,1.); vA=.35+.65*sin(uTime*(.6+aS)+aS*60.)*.5+.3; gl_PointSize=uPx*(1.4+aS*aS*6.)*620./max(-m.z,60.); gl_Position=projectionMatrix*m; }',
    fragmentShader: 'uniform float uNight; varying vec3 vC; varying float vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vC*smoothstep(.5,.32,d)*(.55+.45*smoothstep(.2,.46,d))*vA*uNight*.85,1.); }' }));
  m.layers.set(1); m.frustumCulled = false; scene.add(m); return m;
})();

// ---------- camera
const cam = new THREE.PerspectiveCamera(42, 1, 1, 5200), ocam = new THREE.PerspectiveCamera(58, 1, 0.05, 80), bg = new THREE.PerspectiveCamera(58, 1, 0.4, 5200);
cam.layers.enable(1); bg.layers.enable(1); const v3 = (a) => new THREE.Vector3(...a);
const ctl = new OrbitControls(cam, canvas); Object.assign(ctl, { enableDamping: true, dampingFactor: 0.06, minDistance: 26, maxDistance: 1250, maxPolarAngle: 1.5, autoRotate: !calm, autoRotateSpeed: 0.25, zoomToCursor: true });
const octl = new OrbitControls(ocam, canvas); Object.assign(octl, { enableDamping: true, dampingFactor: 0.07, minDistance: 0.8, maxDistance: 7.6, maxPolarAngle: 1.62, minPolarAngle: 0.7, enablePan: true, enabled: false });
const OFFICE_VIEW = [new THREE.Vector3(4.6, 2.05, 4.9), new THREE.Vector3(-0.7, 1.15, -1.9)];
const OFFICE_TALL = [new THREE.Vector3(-1.9, 1.95, 4.5), new THREE.Vector3(2.1, 1.0, -0.6)], officeView = () => (cam.aspect < 0.85 ? OFFICE_TALL : OFFICE_VIEW); // on a phone the front desk stays in frame
const VIEWS = { city: CITY.view.map(v3), towers: [hero.center.clone().add(v3(CITY.near[0])), hero.center.clone().add(v3([0, CITY.near[1], 0]))] }; cam.position.copy(VIEWS.city[0]); ctl.target.copy(VIEWS.city[1]);
const LOOK = new THREE.Vector3(0, 0, -1), yaw = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), eye = new THREE.Vector3();
function aim(id) { // the office window always faces the central building, which appears on the left of the room
  const { spot, R } = hubs.of(id); LOOK.subVectors(hero.center, spot.base).setY(0).normalize().applyAxisAngle(UP, -0.3); yaw.setFromAxisAngle(UP, Math.atan2(-LOOK.x, -LOOK.z));
  eye.copy(spot.top).addScaledVector(LOOK, R); eye.y = Math.min(Math.max(spot.top.y + 1.5, spot.base.y + 15), Math.max(hero.center.y + 34, spot.base.y + 8)); // even from a very tall tower the window still shows the city
}

// ---------- post-processing
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
const cityPass = new RenderPass(scene, cam), officePass = new RenderPass(office.scene, ocam); officePass.clear = false; officePass.clearDepth = true; officePass.enabled = false;
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.55, 0.8);
const grade = new ShaderPass({ name: 'Son', uniforms: { tDiffuse: { value: null }, uFade: { value: 0 }, uFadeC: { value: new THREE.Color('#000') }, uTilt: { value: 1 }, uAsp: { value: 1 }, uNight: env.uniforms.uNight, uStreak: { value: 1 } },
  vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: /* glsl */`uniform sampler2D tDiffuse; uniform float uFade,uTilt,uAsp,uNight,uStreak; uniform vec3 uFadeC; varying vec2 vU;
    void main(){ float b=uTilt*pow(clamp(abs(vU.y-.46)*2.-.28,0.,1.),1.6)*.0125; vec3 c=texture2D(tDiffuse,vU).rgb;
      if(b>.0004){ c*=.0001; float w=.0001; for(int i=0;i<20;i++){ float a=float(i)*2.39996, r=sqrt((float(i)+.5)/20.)*b; c+=min(texture2D(tDiffuse,vU+vec2(cos(a)*r/uAsp,sin(a)*r)).rgb,vec3(9.)); w+=1.; } c/=w; }
      vec3 s=vec3(0.); for(int i=1;i<=9;i++){ float o=float(i)*.0062/uAsp, k=exp(-float(i)*.32); s+=(max(texture2D(tDiffuse,vU+vec2(o,0.)).rgb-1.25,0.)+max(texture2D(tDiffuse,vU-vec2(o,0.)).rgb-1.25,0.))*k; }
      c+=min(s*.1,vec3(1.2))*vec3(.75,.88,1.2)*uStreak*uNight;
      vec2 q=(vU-.5)*vec2(min(uAsp,1.25),1.); c*=mix(1.,smoothstep(.98,.22,length(q)),mix(.22,.5,uNight)); gl_FragColor=vec4(mix(c,uFadeC,clamp(uFade,0.,1.)),1.); }` });
for (const p of [cityPass, officePass, bloom, grade, new OutputPass()]) composer.addPass(p);

let size = [0, 0];
function resize() {
  const reel = !!ui.reel || offline; document.body.classList.toggle('reel', reel);
  let w = innerWidth, h = innerHeight; if (reel) { h = innerHeight; w = Math.round(h * 9 / 16); if (w > innerWidth) { w = innerWidth; h = Math.round(w * 16 / 9); } } if (offline) { w = 1080; h = 1920; }
  if (w === size[0] && h === size[1]) return; size = [w, h];
  const pr = offline ? 1 : Math.min(devicePixelRatio, w * h > 2.2e6 ? 1.25 : 1.75); renderer.setPixelRatio(pr); composer.setPixelRatio(pr); renderer.setSize(w, h); composer.setSize(w, h);
  for (const c of [cam, ocam, bg]) c.aspect = w / h;
  grade.uniforms.uAsp.value = w / h; dust.material.uniforms.uPx.value = pr; hero.setNarrow(w / h < 0.85); if (!reel) { cam.fov = w / h < 0.85 ? 58 : 42; for (const c of [cam, ocam, bg]) w > 1000 ? c.setViewOffset(w, h, (c === cam ? -122 : -118) * (RTL ? -1 : 1), 0, w, h) : c.clearViewOffset(); } else for (const c of [cam, ocam, bg]) c.clearViewOffset();
  for (const c of [cam, ocam, bg]) c.updateProjectionMatrix();
}
addEventListener('resize', resize);

// ---------- data
let towers = false, raw = null, view = null, demoTick = -1, stop = null; const base = Date.now();
const panel = createPanel({ ui, onTime: (v) => { ui.time = v; save(); panel.sync(); }, onData: (v) => { ui.data = v; save(); source(); panel.sync(); }, onHide: (v) => { ui.hide = v; save(); apply(); panel.sync(); }, onDept: (id) => enter(id), onHover: (id) => hot(id), onBack: () => leave(), onReel: () => startReel(), onTowers: () => { const on = !towers; fly(...VIEWS[on ? 'towers' : 'city']); tween.towers = on; } });
const hot = (id) => { hero.setHot(id); hubs.setHot(id); };
function show(v) { view = v; office.setClock(() => v.at); hero.setState(v); hubs.setState(v); people.setState(hubs.list()); if (ui.dept) { const d = v.departments.find((x) => x.id === ui.dept); if (d) office.setDepartment(d); } panel.update(v); }
function apply() { if (ui.data === 'real' && raw) show(realView(raw, ui.hide || !!ui.reel, NAMES)); }
function source() { stop?.(); stop = null; demoTick = -1; if (ui.dept && !busy) { ui.dept = null; setMode('city'); } if (ui.data === 'real') stop = connectReal((s) => { raw = s; apply(); }, (ok) => panel.online(ok)); else panel.online(true); }

// ---------- transitions
let time = 0, tween = null, busy = false; const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
function fly(pos, look, sec = 2.4, done, fade) {
  ctl.autoRotate = false; const a = cam.position.clone(), b = ctl.target.clone(); ctl.enabled = false;
  const lift = Math.min(60, a.distanceTo(pos) * 0.08); tween = { t: 0, sec: calm ? 0.01 : sec, run: (k) => { const e = ease(k); cam.position.lerpVectors(a, pos, e); cam.position.y += Math.sin(Math.PI * e) * lift; ctl.target.lerpVectors(b, look, Math.min(1, e * 1.15)); cam.lookAt(ctl.target); if (fade) grade.uniforms.uFade.value = THREE.MathUtils.smoothstep(k, 0.8, 1); }, done: () => { ctl.enabled = ui.mode === 'city'; done?.(); } };
}
let fadeIn = 0, near1 = -1; // near1: the desk seen up close
function setMode(m) { ui.mode = m; officePass.enabled = m === 'office'; cityPass.camera = m === 'office' ? bg : cam; ctl.enabled = m === 'city'; octl.enabled = m === 'office' && !ui.reel; if (m === 'office') aim(ui.dept); near1 = -1; tip.hide(); hero.holo.visible = m === 'city'; document.body.dataset.mode = m; panel.sync(); }
function enter(id) {
  const d = view?.departments.find((x) => x.id === id), b = hubs.of(id); if (!d || !b || busy) return; busy = true; hot(id); tip.hide(); grade.uniforms.uFadeC.value.set(d.color).multiplyScalar(0.16);
  const go = () => { ui.dept = id; office.setDepartment(d); ocam.position.copy(officeView()[0]); octl.target.copy(officeView()[1]); octl.update(); setMode('office'); fadeIn = 1; busy = false; };
  if (ui.mode === 'office') { ui.dept = null; return go(); }
  const at = b.spot.base.clone().lerp(b.spot.top, 0.5), out = cam.position.clone().sub(at).setY(0).normalize(); fly(at.clone().addScaledVector(out, b.spot.r + 5).setY(at.y + 3), at, 1.7 + Math.min(1.6, cam.position.distanceTo(at) / 420), go, true);
}
// a view of the department building from outside, with the central building behind it
function outside(id) { const { spot, R } = hubs.of(id), o = spot.base.clone().sub(hero.center).setY(0).normalize(); const p = spot.base.clone().addScaledVector(o, R + 42).setY(spot.top.y + 13); p.y = Math.max(p.y, city.floorAt(p.x, p.z) + 12); return [p, spot.base.clone().lerp(spot.top, 0.5).setY(spot.base.y + spot.h * 0.5 + 7)]; }
function leave() { if (ui.mode !== 'office' || busy) return; if (near1 >= 0) return focus(-1); const id = ui.dept, [p, l] = outside(id); ui.dept = null; setMode('city'); hot(null); fadeIn = 1; cam.position.lerpVectors(l, p, 0.45); ctl.target.copy(l); fly(p, l, 1.6); }
let dolly = null;
function focus(i) { near1 = i; tip.hide(); const [p, l] = i < 0 ? officeView() : office.closeUp(i), a = ocam.position.clone(), b = octl.target.clone(); octl.enabled = false; dolly = { t: 0, run: (k) => { const e = ease(k); ocam.position.lerpVectors(a, p, e); octl.target.lerpVectors(b, l, e); ocam.lookAt(octl.target); } }; }

const reelPath = createReel({ center: hero.center, hubOf: hubs.of, heightAt: city.floorAt, reel: CITY.reel });
function reelDept() { const s = view.departments.map((d) => ({ d, n: d.projects.filter((p) => p.status === 'working').length * 10 + d.projects.filter((p) => p.status === 'break').length * 3 + d.projects.length * 0.1 })).sort((a, b) => b.n - a.n); return (view.departments.find((d) => d.id === (Q.get('dept') ?? (view.demo ? CITY.reel.dept ?? 'marketing' : ''))) ?? s[0].d).id; }
function startReel() { if (!view || busy) return; if (ui.mode === 'office') { ui.dept = null; setMode('city'); } tween = dolly = null; tip.hide(); ui.reel = { t: 0, dept: reelDept() }; ctl.enabled = false; apply(); resize(); panel.sync(); document.documentElement.requestFullscreen?.().catch(() => {}); }
function endReel() { if (!ui.reel) return; ui.reel = null; ui.dept = null; grade.uniforms.uFade.value = 0; fadeIn = 1; setMode('city'); hot(null); cam.position.copy(VIEWS.city[0]); ctl.target.copy(VIEWS.city[1]); resize(); apply(); panel.sync(); if (document.fullscreenElement) document.exitFullscreen(); }
function reelStep(t) {
  const r = (ui.reel.path ?? reelPath)(t, ui.reel.dept); grade.uniforms.uFade.value = r.fade; grade.uniforms.uFadeC.value.set('#000');
  if (r.mode === 'office' && ui.mode !== 'office') { ui.dept = ui.reel.dept; office.setDepartment(view.departments.find((d) => d.id === ui.dept)); setMode('office'); }
  if (r.mode === 'city' && ui.mode !== 'city') { ui.dept = null; setMode('city'); }
  ctl.enabled = octl.enabled = false; const c = r.mode === 'office' ? ocam : cam; c.position.copy(r.pos); c.up.set(0, 1, 0); c.lookAt(r.look); if (c.fov !== r.fov) { c.fov = r.fov; c.updateProjectionMatrix(); }
  hot(r.hot); return r;
}

// ---------- every frame
let lastHour = -1, lastSun = 99;
const inv = new THREE.Vector3();
function step(dt) {
  time += dt; env.uniforms.uTime.value = time;
  if (ui.data === 'demo') { const k = Math.floor(time / 1.5); if (k !== demoTick) { demoTick = k; show(demoState(k * 1.5 + 100, base)); } }
  let hour = { auto: cityHour(), day: 11.2, night: 21.5 }[ui.time], labels = null, tags = null, r = null;
  if (ui.reel) { if (!offline) ui.reel.t += dt; if (ui.reel.t >= REEL_LENGTH && !offline) return endReel(); r = reelStep(ui.reel.t); hour = r.hour; labels = r.labels; tags = r.tags; if (ui.reel.clean) labels = tags = false; }
  if (lastHour < 0 || ui.reel || calm) lastHour = hour; else { let d = hour - lastHour; if (d > 12) d -= 24; if (d < -12) d += 24; lastHour = (lastHour + d * Math.min(1, dt * 2.2) + 24) % 24; }
  env.setHour(lastHour); const sd = env.uniforms.uSunDir.value; if (Math.abs(sd.x * 7 + sd.y * 3 + sd.z - lastSun) > 0.004) { lastSun = sd.x * 7 + sd.y * 3 + sd.z; env.sun.shadow.needsUpdate = true; }
  if (tween) { tween.t += dt; const k = Math.min(1, tween.t / tween.sec), T = tween; T.run(k); if (k >= 1) { if (tween === T) tween = null; T.done(); } } else if (!ui.reel) { if (ui.mode === 'city') { ctl.update(dt); cam.position.y = Math.max(cam.position.y, city.floorAt(cam.position.x, cam.position.z) + 3); const t = ctl.target; t.set(THREE.MathUtils.clamp(t.x, -city.bx - 25, city.bx + 25), THREE.MathUtils.clamp(t.y, 0, 60), THREE.MathUtils.clamp(t.z, -city.bz + 10, city.bz - 10)); } else if (dolly) { dolly.t += dt / (calm ? 0.01 : 0.9); dolly.run(Math.min(1, dolly.t)); if (dolly.t >= 1) { dolly = null; octl.enabled = true; } } else { octl.target.clamp(new THREE.Vector3(-8, 0.6, -5), new THREE.Vector3(8, 2.4, 3)); octl.update(); } }
  if (ui.mode === 'office' && !ui.reel) ocam.position.clamp(new THREE.Vector3(-9, 0.35, -5.3), new THREE.Vector3(9, 3.2, 5.5));
  if (fadeIn > 0 && !ui.reel) { fadeIn = Math.max(0, fadeIn - dt * 1.6); grade.uniforms.uFade.value = fadeIn; }
  city.update(time); landmarks.update(time); const near = cam.position.distanceTo(hero.center);
  const of = ui.mode === 'office', list = labels ?? (!of && !tween && near < 235 && ctl.target.distanceTo(hero.center) < 45 || (!of && tween?.towers)), view3 = of ? bg : cam; towers = !!list && !of; panel.towers(towers); panel.night(ui.time === 'auto' ? env.night > 0.5 : ui.time === 'night');
  if (of) { inv.copy(ocam.position).multiplyScalar(0.12).applyQuaternion(yaw); bg.position.copy(eye).add(inv); bg.quaternion.copy(yaw).multiply(ocam.quaternion); if (bg.fov !== ocam.fov) { bg.fov = ocam.fov; bg.updateProjectionMatrix(); } office.update(time); }
  hero.dim.value = of ? 0.42 : list ? 1 : THREE.MathUtils.lerp(0.5, 1, THREE.MathUtils.smoothstep(near, 90, 280));
  hero.update(time, dt, view3, { show: !!list, bare: !!ui.reel?.bare }); hubs.update(time, dt, view3, { show: tags ?? (!of && !list), inside: of ? ui.dept : null, H: size[1] }); people.update(time); ui.reel?.after?.(time, dt, view3);
  bloom.strength = (of ? 0.34 : 0.42) * env.night + 0.08; bloom.threshold = THREE.MathUtils.lerp(1.1, 0.82, env.night); renderer.toneMappingExposure = env.exposure; grade.uniforms.uTilt.value = of ? 0 : THREE.MathUtils.smoothstep(near, 90, 420) * (ui.reel ? 0.85 : 0.35) + 0.1; // names stay sharp in the interactive view
  grade.uniforms.uStreak.value = of ? 0.5 : 1;
  composer.render(dt);
}
let prev = performance.now(), fps = 60;
function loop(now) { const dt = Math.min(0.1, (now - prev) / 1000); prev = now; fps += ((1 / Math.max(dt, 0.001)) - fps) * 0.05; if (!document.hidden) step(dt); requestAnimationFrame(loop); }

// ---------- mouse and keyboard
const ndc = new THREE.Vector2(); let down = null; const at = (e) => { const r = canvas.getBoundingClientRect(); return ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); };
canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; ctl.autoRotate = false; });
const project = (p) => ({ title: p.name, status: p.status, at: view.at, lastAt: p.lastAt, step: p.feed.at(-1) });
canvas.addEventListener('pointermove', (e) => {
  if (ui.reel || busy || e.buttons || !view) return; const n = at(e);
  if (ui.mode === 'office') { const i = office.pick(n, ocam), p = i < 0 ? null : office.projectAt(i); office.setHover(i); canvas.style.cursor = p ? 'pointer' : ''; return p && near1 !== i ? tip.show(e, project(p)) : tip.hide(); }
  const man = people.pick(n, cam, size[0], size[1]), id = man?.dept.id ?? hubs.pick(n, cam) ?? hero.pick(n, cam); hot(id); canvas.style.cursor = id ? 'pointer' : ''; panel.hover(id);
  if (man) tip.show(e, project(man.project)); else if (id && hero.bandOf(id)) { const d = view.departments.find((x) => x.id === id); tip.show(e, { title: d.name, sub: CITY.places[d.place]?.name }); } else tip.hide();
});
canvas.addEventListener('pointerleave', () => { tip.hide(); office.setHover(-1); });
canvas.addEventListener('pointerup', (e) => {
  if (ui.reel) return endReel(); if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5 || busy) return; const n = at(e);
  if (ui.mode === 'office') { const i = office.pick(n, ocam); if (!dolly && i !== near1 && (i >= 0 || near1 >= 0)) focus(i >= 0 && office.projectAt(i) ? i : -1); return; }
  const man = people.pick(n, cam, size[0], size[1]), id = man?.dept.id ?? hubs.pick(n, cam); if (id) return enter(id);
  const f = hero.pick(n, cam); if (f) cam.position.distanceTo(hero.center) < 235 ? enter(f) : (fly(...VIEWS.towers), tween.towers = true);
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') ui.reel ? endReel() : leave(); });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && ui.reel && ui.reel.t > 1) endReel(); resize(); });

resize(); source(); setMode('city'); document.body.classList.add('ready');
if (Q.get('view') === 'towers') { cam.position.copy(VIEWS.towers[0]); ctl.target.copy(VIEWS.towers[1]); ctl.autoRotate = false; }
window.__city = { ui, env, hero, hubs, people, office, focus, outside, fly, size, cam, ctl, ocam, octl, renderer, step, enter, leave, startReel, endReel, get fps() { return fps; }, get view() { return view; } };
if (offline && SHOT === 'depts') {
  // for tools/render-depts.mjs: the "12 AI departments" shot. The 50-second Reels path below is untouched
  while (!view) { step(0.02); await new Promise((r) => setTimeout(r, 50)); }
  stop?.(); stop = null; // data is frozen so the screen does not change during the shot
  raw = { ...raw, departments: raw.departments.map((d) => ({ ...d, projects: d.projects.map((p) => ({ ...p, status: 'idle' })) })) }; // departments light up with the voice, not with live state
  ui.hide = true; apply(); // project names hidden
  const { createDeptShot } = await import('./depts.js');
  const shot = createDeptShot({ scene, hero, hubs, view, W: 1080, H: 1920, ...JSON.parse(Q.get('opts') ?? '{}') });
  ui.reel = { t: 0, dept: null, path: shot.path, after: shot.after, bare: true }; resize(); setMode('city'); hero.holo.visible = false;
  for (let i = 0; i < 40; i++) step(0.1); time = 0; shot.reset(); // department colors are fully visible from the first frame
  window.__shot = shot;
  window.__frame = async (t, dt) => { ui.reel.t = t; step(dt); const b = await new Promise((r) => (window.__overlay?.(canvas, t) ?? canvas).toBlob(r, 'image/jpeg', 0.95)); const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  window.__ready = 1;
} else if (offline) {
  // for tools/render-reels.mjs: every frame is rendered separately
  const wait = async () => { while (!view) { step(0.02); await new Promise((r) => setTimeout(r, 50)); } }; await wait();
  ui.reel = { t: 0, dept: reelDept() }; apply(); resize(); time = 0;
  office.setDepartment(view.departments.find((d) => d.id === ui.reel.dept)); while (office.loading) await new Promise((r) => setTimeout(r, 50)); // preload the pictures
  window.__frame = async (t, dt) => { ui.reel.t = t; step(dt); const b = await new Promise((r) => (window.__overlay?.(canvas, t) ?? canvas).toBlob(r, 'image/jpeg', 0.95)); const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  window.__ready = REEL_LENGTH;
} else requestAnimationFrame(loop);
