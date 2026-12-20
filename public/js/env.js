// Time of day: light, sky and colours based on the city's real sunrise and sunset.
import * as THREE from 'three';
import { CITY } from './config.js';

const LAT = CITY.lat * Math.PI / 180, LON = CITY.lon;
const C = (h) => new THREE.Color(h);
const KEYS = {
  night: { top: C('#030720'), mid: C('#0a1c66'), low: C('#173a9c'), fog: C('#0b1a4e'), sun: C('#9db8ff'), sunI: 0.55, hemiS: C('#2c4aa0'), hemiG: C('#2b1d12'), hemiI: 0.75, exp: 1.12 },
  gold: { top: C('#24407f'), mid: C('#b56a63'), low: C('#ffb36b'), fog: C('#c98a6a'), sun: C('#ff9448'), sunI: 3.9, hemiS: C('#a7b4e6'), hemiG: C('#a3764a'), hemiI: 1.35, exp: 1.02 },
  day: { top: C('#3d8ccf'), mid: C('#93c9ea'), low: C('#e6eff0'), fog: C('#cfe1e8'), sun: C('#ffeccb'), sunI: 4.1, hemiS: C('#b9dcff'), hemiG: C('#b09a76'), hemiI: 1.35, exp: 0.82 },
};

// [sunrise, sunset] in local time
export function sunTimes(date = new Date()) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const n = (date - start) / 864e5;
  const decl = -23.44 * Math.PI / 180 * Math.cos(2 * Math.PI * (n + 10) / 365);
  const b = 2 * Math.PI * (n - 81) / 364;
  const eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const noon = 12 + CITY.utc - LON / 15 - eot / 60;
  const ha = Math.acos(THREE.MathUtils.clamp((Math.sin(-0.0145) - Math.sin(LAT) * Math.sin(decl)) / (Math.cos(LAT) * Math.cos(decl)), -1, 1)) * 12 / Math.PI;
  return [noon - ha, noon + ha];
}
export function cityHour(date = new Date()) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: CITY.tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const g = (t) => Number(p.find((x) => x.type === t).value);
  return g('hour') + g('minute') / 60 + g('second') / 3600;
}

export function createEnv(scene) {
  const [rise, set] = sunTimes();
  const u = {
    uTime: { value: 0 }, uNight: { value: 1 }, uGold: { value: 0 },
    uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uLow: { value: new THREE.Color() },
    uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uFog: { value: new THREE.Color() }, uFd: { value: 0.00055 },
  };
  const sun = new THREE.DirectionalLight('#fff', 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -420, right: 420, top: 420, bottom: -420, near: 100, far: 1600 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
  const hemi = new THREE.HemisphereLight('#fff', '#fff', 1);
  scene.add(sun, sun.target, hemi);
  scene.fog = new THREE.FogExp2('#000', 0.00055);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(3800, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */`
      varying vec3 vD; uniform float uNight,uGold,uTime; uniform vec3 uTop,uMid,uLow,uSun,uSunDir;
      float h(vec3 p){ return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5); }
      void main(){
        vec3 d=normalize(vD); float y=d.y;
        vec3 c=mix(uLow,uMid,smoothstep(-.02,.22,y)); c=mix(c,uTop,smoothstep(.16,.75,y));
        float s=max(dot(d,uSunDir),0.);
        c+=uSun*(pow(s,900.)*6.+pow(s,14.)*.22)*(1.-uNight*.86);
        vec3 g=floor(d*210.); float r=h(g); vec3 f=fract(d*210.)-.5;
        float st=step(.9965,r)*smoothstep(.32,.0,length(f))*smoothstep(.03,.3,y);
        c+=st*uNight*(.7+.5*sin(uTime*2.+r*900.))*vec3(.8,.9,1.2);
        gl_FragColor=vec4(c,1.);
      }`,
  }));
  sky.renderOrder = -10;
  scene.add(sky);

  const st = { hour: 22, night: 1, gold: 0, exposure: 1, sun, hemi, uniforms: u, rise, set, lightColor: new THREE.Color(), hemiColor: new THREE.Color() };
  const mixC = (out, k, n, g, d) => out.setRGB(
    KEYS.night[k].r * n + KEYS.gold[k].r * g + KEYS.day[k].r * d,
    KEYS.night[k].g * n + KEYS.gold[k].g * g + KEYS.day[k].g * d,
    KEYS.night[k].b * n + KEYS.gold[k].b * g + KEYS.day[k].b * d);
  const mixN = (k, n, g, d) => KEYS.night[k] * n + KEYS.gold[k] * g + KEYS.day[k] * d;

  st.setHour = (h) => {
    h = ((h % 24) + 24) % 24; st.hour = h;
    const a = (h - rise) / (set - rise); // 0 sunrise, 1 sunset
    const alt = a >= 0 && a <= 1 ? Math.sin(Math.PI * a) : -Math.min(1, Math.min(Math.abs(h - rise), Math.abs(h - set), Math.abs(h - 24 - rise), Math.abs(h + 24 - set)) / 1.6);
    const S = THREE.MathUtils.smoothstep;
    const day = S(alt, 0.12, 0.55), night = 1 - S(alt, -0.75, 0.02), gold = Math.max(0, 1 - day - night);
    st.night = night; st.gold = gold; st.day = day;
    // the sun rises in the east and sets in the west; sunZ gives the side the light comes from so that walls facing the camera are lit
    const az = THREE.MathUtils.lerp(0.1, Math.PI - 0.1, THREE.MathUtils.clamp(a, 0, 1));
    const el = Math.max(0.09, Math.max(alt, 0) * 0.95);
    const v = u.uSunDir.value;
    if (alt > -0.2) v.set(Math.cos(az), Math.tan(el), Math.sin(az) * CITY.sunZ[0] + CITY.sunZ[1]).normalize();
    else v.set(...CITY.night).normalize();
    sun.position.copy(v).multiplyScalar(800);
    for (const [k, t] of [['top', 'uTop'], ['mid', 'uMid'], ['low', 'uLow'], ['sun', 'uSun'], ['fog', 'uFog']]) mixC(u[t].value, k, night, gold, day);
    sun.color.copy(u.uSun.value); sun.intensity = mixN('sunI', night, gold, day) * (alt > -0.2 && alt < 0.05 ? 0.25 + 0.75 * S(alt, -0.2, 0.05) : 1);
    mixC(hemi.color, 'hemiS', night, gold, day); mixC(hemi.groundColor, 'hemiG', night, gold, day); hemi.intensity = mixN('hemiI', night, gold, day);
    scene.fog.color.copy(u.uFog.value); scene.fog.density = 0.00055 - 0.00036 * (1 - night); u.uFd.value = scene.fog.density;
    st.exposure = mixN('exp', night, gold, day);
    u.uNight.value = night; u.uGold.value = gold;
  };
  st.setHour(22);
  return st;
}
