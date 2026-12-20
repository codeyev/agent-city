// City model: terrain, buildings, roads, water, trees, mountains and the paper map underneath.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CITY, RTL, TITLE } from './config.js';
import { createTrees, createRidge } from './nature.js';

export const VS = 0.15; // meters → units, height slightly exaggerated so the model reads well
const TABLE_Y = -7;

const HASH = 'float hh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }\n';
export const NOISE = HASH + /* glsl */`
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+17.1; a*=.5; } return s; }
`;

// On thin triangles the normal can be close to zero. normalize(0) gives NaN, and bloom spreads a single NaN pixel across the whole frame: the screen goes black for a moment
const unit = (n) => `(${n}/max(length(${n}),1e-5))`;
THREE.ShaderChunk.normal_fragment_begin = THREE.ShaderChunk.normal_fragment_begin.replace('normalize( vNormal )', unit('vNormal'));
THREE.ShaderChunk.normal_vertex = THREE.ShaderChunk.normal_vertex.replace('normalize( transformedNormal )', unit('transformedNormal'));

// adds our own code to MeshStandardMaterial
export function patch(mat, { uniforms = {}, vPars = '', vMain = '', fPars = '', fColor = '', fEmissive = '', fRough = '' }) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vPars}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vMain}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${fPars}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${fColor}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${fRough}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${fEmissive}`);
  };
  mat.customProgramCacheKey = () => fPars + fColor + fEmissive + fRough + vMain;
  return mat;
}
const pairs = (a, from, k) => { const o = []; for (let i = from; i < a.length; i += 2) o.push([a[i] / k, a[i + 1] / k]); return o; };
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

export function createCity(scene, env, data) {
  const { bx, bz, p: K } = data, U = env.uniforms;
  const group = new THREE.Group(); scene.add(group);
  const T = data.terrain;
  const heightAt = (x, z) => {
    const fx = THREE.MathUtils.clamp((x + bx) / (2 * bx) * (T.w - 1), 0, T.w - 1.001), fz = THREE.MathUtils.clamp((z + bz) / (2 * bz) * (T.h - 1), 0, T.h - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, d = T.d, o = j * T.w + i;
    return ((d[o] * (1 - a) + d[o + 1] * a) * (1 - b) + (d[o + T.w] * (1 - a) + d[o + T.w + 1] * a) * b) * VS + 0.35;
  };
  const land = data.land.map((l) => pairs(l, 0, K));
  const inRing = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  const water = (data.water ?? []).map((w) => ({ o: pairs(w.o, 0, K), i: w.i.map((h) => pairs(h, 0, K)) })), isSea = (x, z) => !land.some((l) => inRing(x, z, l)) || water.some((w) => inRing(x, z, w.o) && !w.i.some((h) => inRing(x, z, h)));
  const shores = [...land, ...water.flatMap((w) => [w.o, ...w.i])], wet = !!data.piers.length || !!water.length; // (no large body of water in this variant)

  // ---------- ground: colour, land mask and night light map
  const PW = 4096, PH = Math.round(PW * bz / bx);
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const plot = (ctx, pts, sx, sz, ox, oz) => { ctx.beginPath(); pts.forEach(([x, z], i) => ctx[i ? 'lineTo' : 'moveTo']((x + ox) * sx, (z + oz) * sz)); };
  const onPlate = (w, h) => (ctx, pts) => plot(ctx, pts, w / (2 * bx), h / (2 * bz), bx, bz);
  const roads = data.roads.map((r) => ({ cls: r[0], oneway: r[1], pts: pairs(r, 2, K) }));
  const WIDTH = { '-1': 0.5, 0: 0.75, 1: 1.1, 2: 1.5, 3: 2.2, 4: 2.8 };

  const g1 = canvas(PW, PH), c1 = g1.getContext('2d'), d1 = onPlate(PW, PH), ppu = PW / (2 * bx);
  c1.fillStyle = CITY.ground; c1.fillRect(0, 0, PW, PH);
  for (let i = 0; i < 2600; i++) { c1.fillStyle = `rgba(${hash(i) > 0.5 ? '214,196,158' : '140,124,96'},.07)`; c1.beginPath(); c1.arc(hash(i + 0.3) * PW, hash(i + 0.7) * PH, 20 + hash(i + 0.9) * 90, 0, 7); c1.fill(); }
  for (const [kind, p] of data.tints ?? []) { c1.fillStyle = kind === 'blue' ? CITY.light.blue : CITY.light.ground; d1(c1, pairs(p, 0, K)); c1.fill(); } // coloured district
  for (const [list, color] of [[data.parks, CITY.park], [data.woods ?? [], '#4d6f3f']]) { c1.fillStyle = color; for (const p of list) { d1(c1, pairs(p, 0, K)); c1.fill(); } }
  c1.lineCap = c1.lineJoin = 'round';
  for (const r of roads) { c1.strokeStyle = r.cls < 0 ? '#d8c8a4' : '#8c8171'; c1.lineWidth = (WIDTH[r.cls] + 0.35) * ppu; d1(c1, r.pts); c1.stroke(); }
  if (!water.length) { c1.strokeStyle = '#5d8fa3'; c1.lineWidth = 0.9 * ppu; for (const p of data.rivers ?? []) { d1(c1, pairs(p, 0, K)); c1.stroke(); } }
  const groundMap = new THREE.CanvasTexture(g1); groundMap.colorSpace = THREE.SRGBColorSpace; groundMap.anisotropy = 8;

  const g2 = canvas(PW, PH), c2 = g2.getContext('2d'), d2 = onPlate(PW, PH);
  c2.fillStyle = '#000'; c2.fillRect(0, 0, PW, PH); c2.fillStyle = '#fff';
  for (const l of land) { d2(c2, l); c2.fill(); }
  for (const w of water) { c2.fillStyle = '#000'; d2(c2, w.o); c2.fill(); c2.fillStyle = '#fff'; for (const h of w.i) { d2(c2, h); c2.fill(); } }
  c2.strokeStyle = '#fff'; c2.lineCap = 'round'; c2.lineWidth = 0.9 * ppu;
  for (const p of data.piers) { d2(c2, pairs(p, 0, K)); c2.stroke(); }
  const maskMap = new THREE.CanvasTexture(g2); maskMap.anisotropy = 8;

  const GW = 1024, GH = Math.round(GW * bz / bx), g3 = canvas(GW, GH), c3 = g3.getContext('2d'), d3 = onPlate(GW, GH), gpu = GW / (2 * bx);
  c3.fillStyle = '#000'; c3.fillRect(0, 0, GW, GH); c3.lineCap = 'round'; c3.globalCompositeOperation = 'lighter';
  for (const [w, a] of [[9, 0.035], [5, 0.06], [2.6, 0.12]]) for (const r of roads) {
    const k = r.cls >= 2 ? 1 : r.cls >= 0 ? 0.45 : 0.7;
    c3.strokeStyle = r.cls === 4 ? `rgba(255,214,150,${a * k})` : `rgba(255,176,92,${a * k})`; c3.lineWidth = (WIDTH[r.cls] + w * 0.6) * gpu; d3(c3, r.pts); c3.stroke();
  }
  const glowMap = new THREE.CanvasTexture(g3); glowMap.colorSpace = THREE.SRGBColorSpace;

  const gg = new THREE.PlaneGeometry(2 * bx, 2 * bz, T.w - 1, T.h - 1); gg.rotateX(-Math.PI / 2);
  for (let i = 0, a = gg.attributes.position; i < a.count; i++) a.setY(i, heightAt(a.getX(i), a.getZ(i)));
  gg.computeVertexNormals();
  const uMask = { value: maskMap }, uGlow = { value: glowMap };
  const ground = new THREE.Mesh(gg, patch(new THREE.MeshStandardMaterial({ map: groundMap, roughness: 0.95 }), {
    uniforms: { uMask, uGlow, uNight: U.uNight },
    fPars: 'uniform sampler2D uMask,uGlow; uniform float uNight;',
    fColor: 'if(texture2D(uMask,vMapUv).r<.5) discard; diffuseColor.rgb*=mix(1.,.85,uNight);',
    fEmissive: 'totalEmissiveRadiance+=texture2D(uGlow,vMapUv).rgb*uNight*1.15*mix(.3,1.,smoothstep(30.,260.,length(vViewPosition)));',
  }));
  ground.receiveShadow = true; group.add(ground);

  // ---------- buildings
  const STONE = (CITY.walls ?? ['#eadcbd', '#dccaa4', '#f1e8d2', '#cfc0a2', '#e2dccf', '#c9b795', '#efe0c2', '#bdb09a']).map((c) => new THREE.Color(c));
  const GLASS = (CITY.glass ?? ['#7f97a8', '#8fa7b4', '#6d8494', '#a3b2b8']).map((c) => new THREE.Color(c));
  const ROOF = (CITY.roofs ?? ['#c6b698', '#ab9a80', '#d6c9ac', '#b07a5c', '#a09789']).map((c) => new THREE.Color(c));
  const LIGHT = CITY.light ? { walls: CITY.light.walls.map((c) => new THREE.Color(c)), roofs: CITY.light.roofs.map((c) => new THREE.Color(c)) } : null; // the first data.light buildings are light coloured
  const pos = [], nor = [], col = [], info = [];
  const keepOut = []; // [x, z, radius]: under the towers
  const addBlock = (ring, y0, h, seed, o = {}) => {
    const wall = o.wall ?? (h > 45 * VS && hash(seed) > 0.3 ? GLASS[Math.floor(hash(seed + 1) * 4)] : STONE[Math.floor(hash(seed + 2) * 8)]);
    const roof = o.roof ?? ROOF[Math.floor(hash(seed + 3) * 5)];
    const kind = o.kind ?? (h > 45 * VS ? 1 : 0); // 1: tall glass building
    const base = y0 - 2.5; let run = hash(seed) * 40;
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i], [cx, cz] = ring[(i + 1) % ring.length], L = Math.hypot(cx - ax, cz - az); if (L < 1e-4) continue;
      const nx = (cz - az) / L, nz = -(cx - ax) / L, u0 = run * 10, u1 = (run + L) * 10; run += L;
      const v = [[ax, base, az, u0, (base - y0) / VS], [cx, base, cz, u1, (base - y0) / VS], [cx, y0 + h, cz, u1, h / VS], [ax, y0 + h, az, u0, h / VS]];
      for (const k of [0, 2, 1, 0, 3, 2]) { pos.push(v[k][0], v[k][1], v[k][2]); nor.push(nx, 0, nz); col.push(wall.r, wall.g, wall.b); info.push(v[k][3], v[k][4], seed, kind); }
    }
    const c = ring.map(([x, z]) => new THREE.Vector2(x, z));
    for (const t of THREE.ShapeUtils.triangulateShape(c, [])) for (const k of up(c, t)) { pos.push(c[k].x, y0 + h, c[k].y); nor.push(0, 1, 0); col.push(roof.r, roof.g, roof.b); info.push(0, h / VS, seed, 2 + kind); }
  };
  // triangle always faces up
  const up = (c, [i, j, k]) => ((c[j].x - c[i].x) * (c[k].y - c[i].y) - (c[j].y - c[i].y) * (c[k].x - c[i].x) > 0 ? [i, k, j] : [i, j, k]);
  const ringArea = (r) => r.reduce((s, [x, z], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * z; }, 0);
  const fix = (r) => (ringArea(r) < 0 ? r.slice().reverse() : r);
  const bake = (list) => {
    list.forEach((b, i) => {
      const ring = fix(pairs(b, 1, K)); let x = 0, z = 0, y = 1e9;
      for (const [a, c] of ring) { x += a; z += c; y = Math.min(y, heightAt(a, c)); }
      x /= ring.length; z /= ring.length;
      if (keepOut.some(([kx, kz, r]) => Math.hypot(x - kx, z - kz) < r)) return;
      addBlock(ring, y, Math.max(b[0], 3.4) * VS, i + 1, i < (data.light ?? 0) ? { roof: LIGHT.roofs[i % LIGHT.roofs.length], ...(b[0] < 60 ? { wall: LIGHT.walls[(i * 7) % LIGHT.walls.length] } : {}) } : {});
    });
  };
  const buildingMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), {
    uniforms: { uNight: U.uNight, uTime: U.uTime, uGold: U.uGold },
    vPars: 'attribute vec4 aInfo; varying vec4 vI;', vMain: 'vI=aInfo;',
    fPars: HASH + 'varying vec4 vI; uniform float uNight,uTime,uGold; float gWin; float gGlass;',
    fColor: /* glsl */`
      gGlass=step(.5,mod(vI.w,2.)); float wallK=1.-step(1.5,vI.w);
      vec2 cell=vec2(vI.x/mix(3.6,2.6,gGlass),vI.y/3.3); vec2 f=fract(cell); vec2 fw=fwidth(cell); float lod=smoothstep(.3,.9,max(fw.x,fw.y));
      vec2 a=mix(vec2(.24,.28),vec2(.07,.16),gGlass);
      float w=smoothstep(a.x-fw.x,a.x+fw.x,f.x)*smoothstep(a.x-fw.x,a.x+fw.x,1.-f.x)*smoothstep(a.y-fw.y,a.y+fw.y,f.y)*smoothstep(a.y-fw.y,a.y+fw.y,1.-f.y);
      gWin=mix(w,mix(.3,.6,gGlass),lod)*wallK*step(.4,vI.y);
      diffuseColor.rgb*=mix(.62,1.,smoothstep(-2.,14.,vI.y)*wallK+(1.-wallK));
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.13,.17,.2),vec3(.22,.34,.42),gGlass),gWin*.72);
      diffuseColor.rgb*=mix(1.,.34,uNight);`,
    fRough: 'roughnessFactor=mix(roughnessFactor,.22,gWin);',
    fEmissive: /* glsl */`
      { vec2 id=floor(cell)+vI.z*7.13; float r=hh(id), r2=hh(id+3.7), b=hh(vec2(vI.z,2.3));
        float dens=mix(.16,.62,b*b)*mix(1.,1.15,gGlass);
        float lit=mix(step(1.-dens,r),.6*step(1.-dens,hh(floor(cell/vec2(3.,2.))+vI.z*3.1)),lod); lit*=.75+.25*step(.02,fract(r2*13.+uTime*.004));
        vec3 tint=mix(vec3(1.,.62,.26),vec3(1.,.82,.55),r2); tint=mix(tint,vec3(.45,.82,1.),step(.8,hh(vec2(vI.z,9.1)))*.85); tint=mix(tint,vec3(.3,1.,.9),step(.965,hh(vec2(vI.z,4.4))));
        totalEmissiveRadiance+=gWin*lit*tint*(uNight*1.6+uGold*.5)*mix(.5+.9*r2,.75,lod);
        // thin light on the roof edge and street light from the base of the building
        totalEmissiveRadiance+=wallK*vec3(1.,.6,.28)*uNight*.16*exp(-max(vI.y,0.)/7.);
      }`,
  });
  const buildings = new THREE.Mesh(new THREE.BufferGeometry(), buildingMat); buildings.castShadow = buildings.receiveShadow = true; group.add(buildings);
  const finishBuildings = () => {
    bake(data.buildings);
    const g = buildings.geometry;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
    pos.length = nor.length = col.length = info.length = 0;
    if (CITY.trees) createTrees(group, { data, K, heightAt, isSea, keepOut, density: CITY.trees, roads, WIDTH });
  };

  // ---------- roads: light and car flow
  {
    const P = [], A = [], I = []; let n = 0;
    roads.forEach((r, ri) => {
      if (r.cls < 0) return;
      const pts = []; // densify so it follows the terrain
      r.pts.forEach((p, i) => { if (!i) return pts.push(p); const q = r.pts[i - 1], L = Math.hypot(p[0] - q[0], p[1] - q[1]), m = Math.max(1, Math.ceil(L / 2.5)); for (let k = 1; k <= m; k++) pts.push([q[0] + (p[0] - q[0]) * k / m, q[1] + (p[1] - q[1]) * k / m]); });
      let s = hash(ri) * 100; const w = WIDTH[r.cls] / 2, n0 = n;
      pts.forEach((p, i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
        if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
        for (const e of [-1, 1]) { const x = p[0] + nx * w * e, z = p[1] + nz * w * e; P.push(x, Math.max(heightAt(x, z), heightAt(p[0], p[1])) + 0.2 + r.cls * 0.015, z); A.push(s, e, r.cls, r.oneway ? ri + 0.5 : ri); }
        n += 2;
      });
      for (let i = n0; i < n - 2; i += 2) I.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: U, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'attribute vec4 aR; varying vec4 vR; varying float vZ; void main(){ vR=aR; vec4 m=modelViewMatrix*vec4(position,1.); vZ=-m.z; gl_Position=projectionMatrix*m; }',
      fragmentShader: HASH + /* glsl */`
        varying vec4 vR; varying float vZ; uniform float uTime,uNight,uGold,uFd; uniform vec3 uFog,uSun;
        float cars(float s,float dir,float lane,float dens){ float sp=mix(3.,7.,vR.z/4.); float q=s-dir*uTime*sp; float gap=mix(7.,3.6,vR.z/4.); float id=floor(q/gap), f=fract(q/gap); if(dir<0.) f=1.-f; float h=hh(vec2(id,floor(vR.w)+lane*31.)); return step(1.-dens,h)*smoothstep(.0,.82,f)*smoothstep(1.,.9,f)*smoothstep(1.2,.1,abs(abs(vR.y)-.48)*3.2); }
        void main(){
          float one=step(.25,fract(vR.w)); float side=mix(sign(vR.y),1.,one); float dens=.14+.13*vR.z; float c=cars(vR.x,side,sign(vR.y),dens);
          vec3 day=mix(vec3(.27,.26,.25),vec3(.34,.32,.3),vR.z*.2); day=mix(day,vec3(.75,.72,.62),step(.93,1.-abs(vR.y)*1.)*step(.5,fract(vR.x*.5))*step(1.5,vR.z)); day=mix(day,vec3(.93,.94,.96),c*step(.3,c)*.8);
          day*=mix(vec3(1.),uSun,.35)*(1.-uGold*.35);
          float lamp=exp(-pow(abs(fract(vR.x/2.6)-.5)*5.,2.))*smoothstep(.45,1.,abs(vR.y));
          vec3 nite=vec3(.055,.045,.04)+vec3(1.,.62,.28)*(.05+.05*vR.z+lamp*(.35+.28*vR.z));
          vec3 cc=side>0.?vec3(1.,.93,.78):vec3(1.,.12,.06); nite+=cc*c*(1.3+.45*vR.z); nite*=mix(.4,1.,smoothstep(30.,280.,vZ)); // keep the street from turning white up close
          vec3 col=mix(day*.62,nite,uNight); float fo=1.-exp(-uFd*uFd*vZ*vZ);
          gl_FragColor=vec4(mix(col,uFog,fo),1.);
        }`,
    }));
    m.renderOrder = 1; group.add(m);
  }

  // ---------- seawall and shore lights
  {
    const P = [], A = [];
    for (const l of shores) { let s = 0; for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; const inB = (p) => Math.abs(p[0]) <= bx && Math.abs(p[1]) <= bz; if (!inB(a) || !inB(b)) continue; const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ya = heightAt(...a) + 0.1, yb = heightAt(...b) + 0.1; for (const [p, y, q] of [[a, -1, s], [b, -1, s + L], [b, yb, s + L], [a, -1, s], [b, yb, s + L], [a, ya, s]]) { P.push(p[0], y, p[1]); A.push(q, y); } s += L; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(A, 2));
    group.add(new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: U, side: THREE.DoubleSide, vertexShader: 'attribute vec2 aQ; varying vec2 vQ; void main(){ vQ=aQ; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 vQ; uniform float uNight; uniform vec3 uSun; void main(){ float l=exp(-pow(abs(fract(vQ.x/1.5)-.5)*5.5,2.)); vec3 d=vec3(.78,.72,.6)*mix(vec3(1.),uSun,.3)*.8; vec3 n=vec3(.12,.09,.07)+vec3(1.,.72,.36)*l*smoothstep(-.4,.5,vQ.y)*1.3; gl_FragColor=vec4(mix(d,n,uNight),1.); }',
    })));
  }

  // ---------- sea and river: true mirror reflection
  const sea = new Reflector(new THREE.PlaneGeometry(2 * bx, 2 * bz), {
    textureWidth: 1024, textureHeight: 1024, multisample: 0, clipBias: 0.001,
    shader: {
      name: 'Su', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv=textureMatrix*vec4(position,1.); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: NOISE + /* glsl */`
        uniform sampler2D tDiffuse; varying vec4 vUv; varying vec3 vW; uniform float uTime,uNight,uGold; uniform vec3 uTop,uMid,uLow,uSun,uSunDir;
        float wave(vec2 p){ return fbm(p*.16+uTime*vec2(.09,.05))+.5*vn(p*.75-uTime*vec2(.3,.2))+.2*vn(p*2.3+uTime*.6); }
        void main(){
          vec3 V=normalize(cameraPosition-vW); float dist=length(cameraPosition-vW); float e=.35; vec2 p=vW.xz;
          float h=wave(p), hx=wave(p+vec2(e,0.)), hz=wave(p+vec2(0.,e)); float fade=1./(1.+dist*.004);
          vec3 N=normalize(vec3((h-hx)*1.1*fade,1.,(h-hz)*1.1*fade));
          vec2 uv=vUv.xy/vUv.w; uv+=vec2(N.x*.03,-abs(N.z)*.09-.004);
          vec3 refl=vec3(0.); for(int i=0;i<5;i++){ float k=float(i)-2.; refl+=texture2D(tDiffuse,clamp(uv+vec2(0.,k*.007),.002,.998)).rgb; } refl*=.2;
          float fr=.04+.96*pow(1.-max(dot(V,N),0.),4.);
          vec3 deepN=vec3(.004,.016,.05), deepD=mix(vec3(.02,.2,.27),vec3(.05,.36,.4),vn(p*.02)); vec3 body=mix(deepD,deepN,uNight); body=mix(body,vec3(.16,.13,.18),uGold*.6);
          float sp=pow(max(dot(reflect(-V,N),uSunDir),0.),240.);
          vec3 c=mix(body,refl,clamp(fr*mix(.75,1.5,uNight)+uNight*.3,0.,.95))+uSun*sp*mix(1.8,.5,uNight);
          gl_FragColor=vec4(c,1.);
        }`,
    },
  });
  Object.assign(sea.material.uniforms, U);
  const getCam = sea.getReflectionCamera.bind(sea);
  sea.getReflectionCamera = (c) => { const r = getCam(c); r.layers.set(0); return r; };
  sea.rotation.x = -Math.PI / 2; sea.position.y = 0; sea.visible = wet; group.add(sea);

  // ---------- model sides and copper frame
  {
    const P = [], N = [], C = []; const soil = new THREE.Color('#5a4633'), deep = new THREE.Color('#0d3450');
    const isLand = (x, z) => !isSea(x, z);
    const side = (n, f, nx, nz) => { for (let i = 0; i < n; i++) { const a = f(i / n), b = f((i + 1) / n), l = isLand((a[0] + b[0]) / 2 * 0.999, (a[1] + b[1]) / 2 * 0.999), ya = l ? heightAt(...a) : 0.02, yb = l ? heightAt(...b) : 0.02, c = l ? soil : deep; for (const [p, y] of [[a, TABLE_Y], [b, TABLE_Y], [b, yb], [a, TABLE_Y], [b, yb], [a, ya]]) { P.push(p[0], y, p[1]); N.push(nx, 0, nz); C.push(c.r, c.g, c.b); } } };
    side(160, (t) => [-bx + 2 * bx * t, bz], 0, 1); side(160, (t) => [bx - 2 * bx * t, -bz], 0, -1); side(160, (t) => [bx, bz - 2 * bz * t], 1, 0); side(160, (t) => [-bx, -bz + 2 * bz * t], -1, 0);
    const g = new THREE.BufferGeometry(); for (const [k, v] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
    group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })));
    const copper = new THREE.MeshStandardMaterial({ color: '#a4552b', metalness: 0.75, roughness: 0.34 });
    const bar = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 5.4, d), copper); m.position.set(x, TABLE_Y + 2.7, z); m.castShadow = true; group.add(m); };
    const t = 4; bar(2 * bx + 2 * t, t, 0, bz + t / 2); bar(2 * bx + 2 * t, t, 0, -bz - t / 2); bar(t, 2 * bz, bx + t / 2, 0); bar(t, 2 * bz, -bx - t / 2, 0);
  }

  // ---------- paper map
  {
    const S = 2600, R = 6144, g = canvas(R, R), c = g.getContext('2d'), k = R / S, o = S / 2, d = (pts) => plot(c, pts, k, k, o, o);
    c.fillStyle = '#ead7b0'; c.fillRect(0, 0, R, R);
    for (let i = 0; i < 900; i++) { c.fillStyle = hash(i * 1.7) > 0.5 ? 'rgba(255,244,214,.10)' : 'rgba(150,108,58,.05)'; c.beginPath(); c.ellipse(hash(i + 0.1) * R, hash(i + 0.5) * R, 60 + hash(i + 0.8) * 420, 40 + hash(i + 0.2) * 260, hash(i) * 3, 0, 7); c.fill(); }
    c.save(); c.fillStyle = 'rgba(112,140,140,.26)'; c.beginPath(); c.rect(0, 0, R, R); for (const l of land) l.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo']((x + o) * k, (z + o) * k)); c.fill('evenodd'); c.beginPath(); for (const w of water) for (const l of [w.o, ...w.i]) { l.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo']((x + o) * k, (z + o) * k)); c.closePath(); } c.fill('evenodd'); c.restore();
    c.lineJoin = c.lineCap = 'round';
    for (const [w, a] of [[26, 0.07], [16, 0.1], [8, 0.16]]) { c.strokeStyle = `rgba(70,100,104,${a})`; c.lineWidth = w; for (const l of shores) { d(l); c.stroke(); } }
    c.strokeStyle = '#4d4433'; c.lineWidth = 3.4; for (const l of shores) { d(l); c.stroke(); }
    for (const r of data.wideRoads) { c.strokeStyle = r[0] >= 3 ? 'rgba(84,60,36,.85)' : 'rgba(96,72,44,.55)'; c.lineWidth = [0, 1.6, 2.4, 4, 5.6][r[0]]; d(pairs(r, 1, 2)); c.stroke(); }
    c.strokeStyle = 'rgba(110,80,46,.2)'; c.lineWidth = 1.5; for (let i = 0; i <= 13; i++) { const q = i * R / 13; c.beginPath(); c.moveTo(q, 0); c.lineTo(q, R); c.moveTo(0, q); c.lineTo(R, q); c.stroke(); }
    c.textAlign = 'center';
    for (const m of CITY.map) { c.save(); c.translate((m.x + o) * k, (m.z + o) * k); if (m.rot) c.rotate(m.rot); c.letterSpacing = `${m.gap * k}px`; c.fillStyle = m.sea ? 'rgba(62,78,80,.75)' : 'rgba(80,56,32,.8)'; c.font = RTL ? `600 ${m.size * k}px ${TITLE}` : `${m.sea ? 'italic 500' : '600'} ${m.size * k}px Georgia, serif`; c.fillText(m.text, 0, 0); c.restore(); } // rot: so the text reads upright when the camera looks from another side
    c.letterSpacing = '0px'; c.save(); c.translate((CITY.compass[0] + o) * k, (CITY.compass[1] + o) * k); c.strokeStyle = c.fillStyle = 'rgba(80,56,32,.75)'; c.lineWidth = 3; // compass
    for (const r of [64, 58, 30]) { c.beginPath(); c.arc(0, 0, r * k, 0, 7); c.stroke(); }
    for (let i = 0; i < 8; i++) { c.rotate(Math.PI / 4); c.beginPath(); c.moveTo(0, -(i % 2 ? 80 : 54) * k); c.lineTo(8 * k, -10 * k); c.lineTo(0, 0); c.fill(); c.beginPath(); c.moveTo(0, -(i % 2 ? 80 : 54) * k); c.lineTo(-8 * k, -10 * k); c.lineTo(0, 0); c.stroke(); }
    c.restore();
    const map = new THREE.CanvasTexture(g); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 12;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(S, S), new THREE.ShaderMaterial({
      uniforms: { ...U, map: { value: map }, uB: { value: new THREE.Vector2(bx + 4, bz + 4) } },
      vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */`
        uniform sampler2D map; uniform vec2 uB; uniform float uNight,uGold; uniform vec3 uLow,uMid,uSun,uSunDir; varying vec2 vU; varying vec3 vW;
        float box(vec2 p){ vec2 q=abs(p)-uB; return length(max(q,0.))+min(max(q.x,q.y),0.); }
        void main(){
          vec3 t=texture2D(map,vU).rgb; float d=box(vW.xz), r=length(vW.xz);
          vec3 day=t*mix(vec3(1.),uSun,.35)*mix(.93,.8,uGold);
          float sh=1.-.5*smoothstep(26.,-4.,box(vW.xz+uSunDir.xz/max(uSunDir.y,.25)*7.)); day*=sh;
          vec3 nite=t*(vec3(.10,.10,.17)+vec3(1.,.66,.34)*.62*exp(-r*r/420000.)); nite*=1.-.45*exp(-max(d,0.)/9.);
          nite+=vec3(.35,.72,1.)*(exp(-max(d,0.)/3.2)*1.1+exp(-max(d,0.)/22.)*.2);
          vec3 c=mix(day,nite,uNight); c=mix(c,mix(uLow,uMid,.25),smoothstep(620.,1280.,r));
          gl_FragColor=vec4(c,1.);
        }`,
    }));
    m.rotation.x = -Math.PI / 2; m.position.y = TABLE_Y; group.add(m);
    const floor = new THREE.Mesh(new THREE.RingGeometry(1200, 3700, 48), new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 uLow,uMid; void main(){ gl_FragColor=vec4(mix(uLow,uMid,.25),1.); }' }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = TABLE_Y - 0.5; group.add(floor);
  }

  // ---------- ships: in Baku they circle in the bay
  const ships = [], line = data.boats ? pairs(data.boats, 0, K) : null, len = [0];
  if (line) for (let i = 1; i < line.length; i++) len.push(len[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  if (wet) {
    const hull = new THREE.Shape(); hull.moveTo(-1.6, -0.35); hull.lineTo(1, -0.35); hull.lineTo(2, 0); hull.lineTo(1, 0.35); hull.lineTo(-1.6, 0.35);
    const hg = new THREE.ExtrudeGeometry(hull, { depth: 0.4, bevelEnabled: false }); hg.rotateX(-Math.PI / 2);
    const cab = new THREE.BoxGeometry(1.1, 0.5, 0.42); cab.translate(-0.7, 0.6, 0);
    const g = mergeGeometries([hg, cab.toNonIndexed()]);
    const m = new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.5, emissive: '#ffcf8a' });
    for (let i = 0; i < (line ? 6 : 9); i++) { const s = new THREE.Mesh(g, m); if (line) s.scale.setScalar(0.62); s.userData = { r: 24 + i * 13, a: i * 2.4, v: (i % 2 ? 1 : -1) * 0.5 / (24 + i * 13) * 2.2 }; s.castShadow = true; group.add(s); ships.push(s); }
  }
  const BAY = [20, 150];
  const update = (t) => {
    for (const s of ships) {
      s.material.emissiveIntensity = env.night * 0.9;
      if (line) { const L = len.at(-1), u = (s.userData.a * 97 + t * 2.1) % (2 * L), q = u < L ? u : 2 * L - u; let i = 1; while (i < len.length - 1 && len[i] < q) i++; const [a, b] = [line[i - 1], line[i]], e = (q - len[i - 1]) / (len[i] - len[i - 1] || 1); s.position.set(a[0] + (b[0] - a[0]) * e, 0.05, a[1] + (b[1] - a[1]) * e); const w = -Math.atan2(b[1] - a[1], b[0] - a[0]) + (u < L ? 0 : Math.PI); s.rotation.y += Math.atan2(Math.sin(w - s.rotation.y), Math.cos(w - s.rotation.y)) * 0.04; continue; }
      const { r, a, v } = s.userData, q = a + t * v; s.position.set(BAY[0] + Math.cos(q) * r * 1.15, 0.05, BAY[1] + Math.sin(q) * r * 0.72); s.rotation.y = -q - Math.PI / 2 * Math.sign(v);
    }
  };
  const ridge = data.ridge ? createRidge(group, env, data.ridge, bz, TABLE_Y) : null;
  // height the camera cannot drop below: ground over the city, mountain behind
  const floorAt = (x, z) => Math.max(heightAt(x, z), ridge ? ridge.heightAt(x, z) : 0);
  return { group, heightAt, floorAt, keepOut, addBlock, finishBuildings, pairs: (a, i = 0) => fix(pairs(a, i, K)), buildingMat, update, sea, isSea, bx, bz, data };
}
