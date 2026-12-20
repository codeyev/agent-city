// Flame Towers: 4 departments in each tower. At night the flame burns on the facade. Tags: center.js
import * as THREE from 'three';
import { patch, NOISE } from './city.js';
import { SHOT } from './config.js';

const HSCALE = 0.205, SPREAD = 1.42, FAT = 1.78;

export function createFlames(scene, env, city) {
  const U = env.uniforms, g = new THREE.Group(); scene.add(g);
  const rings = city.data.flames.map((f) => ({ h: f.h, r: city.pairs(f.ring) }));
  const cen = (r) => r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length], [0, 0]);
  const C = rings.map((r) => cen(r.r)), mid = cen(C), center = new THREE.Vector3(mid[0], 0, mid[1]);
  const uMode = { value: 0 }, towers = [], bands = [];
  const baseY = Math.max(...C.map((c) => city.heightAt(...c))) - 0.6; center.y = baseY;
  city.keepOut.push([mid[0], mid[1], 18]);

  // shared podium
  const dim = { value: 1 }; // the flame should not dazzle when looking from an office window
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(18, 27, 13, 64), patch(new THREE.MeshStandardMaterial({ color: '#c9b68f', roughness: 0.8 }), { uniforms: { uNight: U.uNight }, vPars: 'varying vec3 vP;', vMain: 'vP=position;', fPars: 'varying vec3 vP; uniform float uNight;', fEmissive: 'float pr=length(vP.xz); totalEmissiveRadiance+=vec3(1.,.5,.2)*uNight*step(6.4,vP.y)*(.10+.9*smoothstep(.35,.0,abs(pr-17.2)));' })); pod.position.set(mid[0], baseY - 5.9, mid[1]); pod.receiveShadow = true; g.add(pod);

  rings.forEach(({ h, r }, ti) => {
    const c = C[ti], H = h * HSCALE, N = 72, L = 56;
    const pos = new THREE.Vector2(mid[0] + (c[0] - mid[0]) * SPREAD, mid[1] + (c[1] - mid[1]) * SPREAD);
    // sample the outline at equal steps, then smooth it
    const per = r.map((p, i) => Math.hypot(r[(i + 1) % r.length][0] - p[0], r[(i + 1) % r.length][1] - p[1])), tot = per.reduce((a, b) => a + b);
    let pts = Array.from({ length: N }, (_, i) => { let d = tot * i / N, k = 0; while (d > per[k]) { d -= per[k]; k = (k + 1) % r.length; } const a = r[k], b = r[(k + 1) % r.length], q = d / per[k]; return [(a[0] + (b[0] - a[0]) * q - c[0]) * FAT, (a[1] + (b[1] - a[1]) * q - c[1]) * FAT]; });
    for (let s = 0; s < 3; s++) pts = pts.map((p, i) => { const a = pts[(i + N - 1) % N], b = pts[(i + 1) % N]; return [(a[0] + p[0] * 2 + b[0]) / 4, (a[1] + p[1] * 2 + b[1]) / 4]; });
    const far = pts.reduce((m, p) => (Math.hypot(...p) > Math.hypot(...m) ? p : m)), R = Math.hypot(...far);
    const lean = [[0.12, -0.99], [0.1, 0.995], [0.12, 0.99]][ti];
    const scale = (t) => (0.86 + 0.2 * Math.sin(Math.min(1, t / 0.62) * Math.PI)) * Math.pow(Math.max(0, 1 - Math.pow(t, 2.5)), 0.9), sway = (t) => (Math.pow(t, 2.2) * 0.86 - 0.16 * Math.sin(Math.PI * Math.min(1, t * 1.1))) * R;
    const P = [], A = [], I = [];
    for (let j = 0; j <= L; j++) { const t = j / L, s = scale(t), o = sway(t); pts.forEach((p, i) => { P.push(p[0] * s + lean[0] * o, t * H, p[1] * s + lean[1] * o); A.push(t, i / N, ti); }); P.push(pts[0][0] * s + lean[0] * o, t * H, pts[0][1] * s + lean[1] * o); A.push(t, 1, ti); }
    for (let j = 0; j < L; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, d = a + N + 1, e = d + 1; I.push(a, d, b, b, d, e); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aF', new THREE.Float32BufferAttribute(A, 3)); geo.setIndex(I); geo.computeVertexNormals();
    const u = { uMode, uCol: { value: [0, 1, 2, 3].map(() => new THREE.Color('#888')) }, uAct: { value: new THREE.Vector4() }, uHot: { value: -1 }, uId: { value: ti } };
    // Reels shot (depts.js): window density, brightness and rim light are set separately for each floor
    if (SHOT) Object.assign(u, { uDen: { value: new THREE.Vector4(0.12, 0.12, 0.12, 0.12) }, uGain: { value: new THREE.Vector4(1, 1, 1, 1) }, uLift: { value: new THREE.Vector4() }, uEdge: { value: new THREE.Vector4(1, 1, 1, 1) } });
    const den = SHOT ? 'uDen[bi]' : 'act'; // tip: the tip of the flame should not glow together with the floor
    const mesh = new THREE.Mesh(geo, patch(new THREE.MeshStandardMaterial({ color: '#5f93a8', roughness: 0.16, metalness: 0.5, side: THREE.DoubleSide }), {
      uniforms: { ...u, uDim: dim, uNight: U.uNight, uTime: U.uTime, uGold: U.uGold, uLow: U.uLow, uMid: U.uMid },
      vPars: 'attribute vec3 aF; varying vec3 vF; varying vec3 vWN; varying vec3 vWP;', vMain: 'vF=aF; vWN=mat3(modelMatrix)*normal; vWP=(modelMatrix*vec4(position,1.)).xyz;',
      fPars: NOISE + 'varying vec3 vF,vWN,vWP; uniform float uMode,uNight,uTime,uGold,uHot,uId,uDim; uniform vec3 uCol[4],uLow,uMid; uniform vec4 uAct; float gFloor; vec2 gC;' + (SHOT ? ' uniform vec4 uDen,uGain,uLift,uEdge;' : ''),
      fColor: /* glsl */`
        vec2 gr=vec2(vF.y*96.,vF.x*62.); gC=fract(gr); vec2 fw2=fwidth(gr); float far2=smoothstep(.35,1.1,max(fw2.x,fw2.y));
        gFloor=mix(smoothstep(.0,.12+fw2.y,gC.y)*smoothstep(.0,.08+fw2.x,gC.x),.86,far2);
        diffuseColor.rgb*=mix(.35,1.,gFloor); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.52,.2),.18*vn(vec2(vF.y*9.,vF.x*5.)));
        diffuseColor.rgb*=mix(1.,.16,uNight);`,
      fEmissive: /* glsl */`
        { vec3 V=normalize(cameraPosition-vWP); float fr=pow(1.-abs(dot(V,(vWN/max(length(vWN),1e-5)))),3.);
          totalEmissiveRadiance+=mix(uMid,uLow,.6)*(fr*.75+.06)*(1.-uNight)*gFloor; // daytime sky reflection
          vec2 q=vec2(floor(vF.y*96.)/96.,(floor(vF.x*62.)+.5)/62.); float led=mix(smoothstep(.05,.3,gC.y)*smoothstep(1.,.75,gC.y)*smoothstep(.0,.2,gC.x)*smoothstep(1.,.8,gC.x)*1.5,1.,max(far2,.25));
          // flame
          float t=uTime*.85+uId*7.; vec2 fp=vec2(q.x*11.,q.y*3.1-t*1.15); float n=fbm(fp+fbm(fp*1.6+t*.3)*1.5);
          float f=smoothstep(q.y*.78-.06,q.y*.78+.46,n+.16); vec3 fire=mix(vec3(.75,.03,.0),vec3(1.,.3,.02),smoothstep(.2,.6,f)); fire=mix(fire,vec3(1.,.72,.2),smoothstep(.66,1.,f)); fire*=.08+f*.82;
          // departments
          ${SHOT ? 'float tip=smoothstep(.92,.96,vF.x); ' : ''}float b=clamp(vF.x/.94*4.,0.,3.999); int bi=int(b); float act=uAct[bi]; float edge=smoothstep(.06,.0,min(fract(b),1.-fract(b))); vec3 bc=uCol[bi];
          float win=step(1.-mix(.25,.8,${den}),hh(floor(vec2(q.x*96.+.01,q.y*31.))+floor(uTime*mix(.02,.35,act)+hh(q*91.)*9.)*.017));
          vec3 dep=bc*(.16+.36*win*(.55+.45*${den})+edge*1.2${SHOT ? '*mix(uEdge[bi],1.,tip)' : ''})+vec3(1.,.85,.6)*win*.07; if(abs(uHot-float(bi))<.5) dep+=bc*.28;${SHOT ? ' dep=dep*mix(uGain[bi],1.,tip)+bc*uLift[bi]*(1.-tip);' : ''}
          vec3 nightE=mix(fire,dep,uMode)*led*1.25; vec3 dayE=dep*uMode*.38;
          totalEmissiveRadiance+=mix(dayE,nightE*uDim,uNight); }`,
    }));
    mesh.position.set(pos.x, baseY, pos.y); mesh.castShadow = true; mesh.userData.tower = ti; g.add(mesh);
    const tip = new THREE.Vector3(pos.x + lean[0] * sway(1), baseY + H, pos.y + lean[1] * sway(1));
    towers.push({ mesh, u, H, tip, pos });
    for (let b = 0; b < 4; b++) { const t = (b + 0.5) / 4 * 0.94, o = sway(t); bands.push({ tower: ti, band: b, at: new THREE.Vector3(pos.x + lean[0] * o, baseY + t * H, pos.y + lean[1] * o), r: R * scale(t) * 0.5 }); }
  });

  const top = Math.max(...towers.map((t) => t.H)), v = new THREE.Vector3();
  return {
    group: g, center, H: top, bands, meshes: towers.map((t) => t.mesh), mode: uMode, dim, holoY: 53, columns: 3,
    paint: (i, color, act) => { const u = towers[i >> 2].u; u.uCol.value[i % 4].set(color); u.uAct.value.setComponent(i % 4, act); },
    glow: (i, den, gain, lift, edge) => { const u = towers[i >> 2].u; if (!u.uDen) return; const k = i % 4; u.uDen.value.setComponent(k, den); u.uGain.value.setComponent(k, gain); u.uLift.value.setComponent(k, lift); u.uEdge.value.setComponent(k, edge); }, // only in ?shot= mode
    hot: (i) => towers.forEach((t, ti) => { t.u.uHot.value = i >> 2 === ti ? i % 4 : -1; }),
    at: (hit) => { const ti = hit.object.userData.tower; return ti * 4 + Math.min(3, Math.max(0, Math.floor((v.copy(hit.point).y - baseY) / towers[ti].H / 0.94 * 4))); },
    update() {},
  };
}
