import * as THREE from './three.module.min.js';
import { buildWorld, pip, makePedGeo, roadGrid, TS } from './world.js?v=20261228c';
import { loadModels, makeEnv, Fleet, Walkers, Player } from './actors.js?v=20261228d';
import { Labels } from './labels.js?v=20261228c';
import { PAINT, paintOf, setPaint, applyPaint, swatch } from './paint.js?v=20261228d';
import { runStart, Stage } from './start.js?v=20261228d';
import { loadTerrain } from './elev.js?v=20261228c';
import { Ground } from './ground.js?v=20261228c';
import { RideSound } from './sound.js?v=20261227c';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
let seed = 424242; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const pick = a => a[(Math.random() * a.length) | 0];
const toast = (t, ms = 2200) => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), ms); };

/* ================= data + world ================= */
const setLoad = (p, m) => { $('lbar').style.width = (p * 100) + '%'; if (m) $('lmsg').textContent = m; };
setLoad(0.05, '지도를 불러오는 중…');
const APP = window.PlaceApp || null; const QS = new URLSearchParams(location.search);
/* back key of the Android app: 'ok' = handled here, 'root' = nothing left to close */
window.placeBack = () => { const p = document.querySelector('#start [aria-modal=true]'); if (p && p.getClientRects().length) { p.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return 'ok'; } return 'root'; };
 const TITLE = "Andrew's place tour"; const COURSEALL = fetch('courses.json?v=20261228c').then(r => r.json()).catch(() => ({}));
/* start screen: pick a region, a course and a vehicle before anything is loaded */
const MAPID = await (async () => {
  let m = (q => q === 'dam' ? 'hapcheon' : ['misa', 'gwanggyo', 'hapcheon', 'jinju'].includes(q) ? q : 'misa')(QS.get('map'));
  if (QS.get('go') === '1') { history.replaceState(null, '', location.pathname); return m; }
  const all = await Promise.race([COURSEALL, new Promise(r => setTimeout(() => r({}), 4000))]);
  const p = await runStart({ courses: all, map: 'misa', veh: 'atv', course: '0', ver: '20261228c', best: (mp, i, v) => +localStorage.getItem('atv.best2.' + mp + '.' + i + '.' + v) || 0 });
  localStorage.setItem('atv.veh', p.veh); QS.set('map', p.map); QS.set('veh', p.veh); QS.set('course', p.course); history.replaceState(null, '', location.pathname); return p.map;
})();
const MAPINFO = { misa: ['하남 미사', '하남시 미사강변도시 · 한강 · 조정경기장', 'data.json'], gwanggyo: ['수원 광교', '수원 광교신도시 · 아주대 · 삼성전자 디지털시티', 'data_gwanggyo.json'], hapcheon: ['합천', '율곡농협 출발 · 합천읍 · 초계 · 합천댐', 'data_hapcheon.json'], jinju: ['진주', '진주시 이현동 · 진주성 · 남강 · 시청', 'data_jinju.json'] };
localStorage.setItem('atv.map', MAPID);
const [D, COURSES, NAMES] = await Promise.all([fetch(MAPINFO[MAPID][2] + '?v=20261227b').then(r => r.json()), COURSEALL.then(c => c[MAPID] || []), fetch('names.json?v=20261227b').then(r => r.json()).then(c => c[MAPID] || []).catch(() => [])]);
let mdN = 0; const MODELS = ['atv', 'bike', 'skate', 'rider', 'sedan', 'suv', 'truck', 'bus', 'ped0', 'ped1', 'ped2', 'ped3', 'ped4', 'ped5', 'ped6', 'ped7']; const modelsP = loadModels(MODELS, () => { mdN++; });
document.title = TITLE + ' - ' + MAPINFO[MAPID][0]; document.querySelector('#intro h1').textContent = TITLE; document.querySelector('#intro p').textContent = MAPINFO[MAPID][0] + ' · ' + MAPINFO[MAPID][1]; document.querySelector('#load b').textContent = TITLE;
const RURAL = MAPID === 'hapcheon'; const roadGap = roadGrid(D); const inLake = (x, z) => { for (const w of D.wtr) if (w.a) { if (!w.bb) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < w.p.length; i += 2) { a = Math.min(a, w.p[i]); c = Math.max(c, w.p[i]); b = Math.min(b, w.p[i + 1]); d = Math.max(d, w.p[i + 1]); } w.bb = [a, b, c, d]; } const q = w.bb; if (x > q[0] && x < q[2] && z > q[1] && z < q[3] && pip(w.p, x, z)) return true; } return false; };
if (RURAL) { let sd2 = 77; const r2 = () => { sd2 = (sd2 * 1664525 + 1013904223) >>> 0; return sd2 / 4294967296; }; const labs = (D.labels || []).concat(D.pois.map(p => ({ x: p.x, z: p.z })));
  for (const r of D.roads) { if (r.k < 3 || r.k > 5 || r.w < 3) continue; const p = r.p; let acc = 0, nx2 = 10 + r2() * 20; for (let i = 0; i < p.length / 2 - 1; i++) { const x0 = p[i * 2], z0 = p[i * 2 + 1], dx = p[i * 2 + 2] - x0, dz = p[i * 2 + 3] - z0, l = Math.hypot(dx, dz); if (l < 1) continue; const ux = dx / l, uz = dz / l;
      for (let s = 0; s < l; s += 6) { acc += 6; if (acc < nx2) continue; nx2 = acc + 16 + r2() * 28; const px = x0 + ux * s, pz = z0 + uz * s; let ok = false; for (const q of labs) if ((q.x - px) ** 2 + (q.z - pz) ** 2 < 420 * 420) { ok = true; break; } if (!ok || r2() < 0.35) continue;
        const sd = r2() < 0.5 ? 1 : -1, off = r.w / 2 + 6 + r2() * 5, cx = px - uz * off * sd, cz = pz + ux * off * sd; const bw = 6 + r2() * 3, bl = 8.5 + r2() * 5, h = r2() < 0.22 ? 6 : 3; const a = Math.atan2(ux, uz), ca = Math.cos(a), sa = Math.sin(a);
        const c4 = [[-bw / 2, -bl / 2], [bw / 2, -bl / 2], [bw / 2, bl / 2], [-bw / 2, bl / 2]].map(([u, v]) => [cx + u * ca + v * sa, cz - u * sa + v * ca]); if (c4.concat([[cx, cz]]).some(([u, v]) => roadGap(u, v) < 1.2) || inLake(cx, cz)) continue; D.blds.push({ h, c: (r2() * 6) | 0, t: 0, r: 1 + ((r2() * 6) | 0), p: c4.flat() }); } } } }
const E = await loadTerrain('elev_' + MAPID + '.bin?v=20261228c', D);
D.rural = RURAL; D.courses = COURSES; D.lite = matchMedia('(pointer:coarse)').matches;
setLoad(0.15, '거리를 짓는 중…');
await new Promise(r => setTimeout(r, 30));

const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
renderer.autoClear = false; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25; renderer.outputColorSpace = THREE.SRGBColorSpace;
const COARSE = matchMedia('(pointer:coarse)').matches; let SHADOW = true; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
let PR = Math.min(devicePixelRatio || 1, COARSE ? 1.25 : 1.5);
renderer.setPixelRatio(PR);
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(68, 1, 0.5, 13000); cam.rotation.order = 'YXZ';
const bikeScene = new THREE.Scene(); const bikeCam = new THREE.PerspectiveCamera(68, 1, 0.02, 10);
scene.fog = new THREE.FogExp2('#cfe3f2', 0.00016);

const hemi = new THREE.HemisphereLight('#dfeaff', '#8a8f78', 0.9); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3dc', 2.2); scene.add(sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(COARSE ? 1024 : 2048, COARSE ? 1024 : 2048); { const sc = sun.shadow.camera; const R = COARSE ? 70 : 95; sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 10; sc.far = 520; } sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
const bHemi = new THREE.HemisphereLight('#ffffff', '#778', 1.2); const bSun = new THREE.DirectionalLight('#fff', 1.6); bSun.position.set(0.4, 1, 0.5); bikeScene.add(bHemi, bSun);
const head = new THREE.SpotLight('#fff6d8', 0, 70, 0.5, 0.5, 1.2); head.position.set(0, 0, 0); cam.add(head); head.target.position.set(0, -0.3, -10); cam.add(head.target); scene.add(cam);

const skyU = { top: { value: new THREE.Color('#5aa0e6') }, hor: { value: new THREE.Color('#cfe3f2') }, sdir: { value: new THREE.Vector3(0.5, 0.8, 0.35).normalize() }, sunC: { value: new THREE.Color('#fff3dc') }, uT: { value: 0 }, cl: { value: 1 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), new THREE.ShaderMaterial({ uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform vec3 top;uniform vec3 hor;uniform vec3 sdir;uniform vec3 sunC;uniform float uT;uniform float cl;varying vec3 vP;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p*=2.03;a*=.5;}return s;}
void main(){vec3 d=normalize(vP);float h=clamp(d.y,0.,1.);vec3 c=mix(hor,top,pow(h,.5));
float sd=max(dot(d,normalize(sdir)),0.);c+=sunC*(pow(sd,900.)*3.+pow(sd,24.)*.22+pow(sd,6.)*.08);
if(d.y>0.01){vec2 uv=d.xz/(d.y+.12)*1.4+vec2(uT*.01,0.);float m=fbm(uv*1.6);float cov=smoothstep(.5,.82,m)*cl*smoothstep(.0,.2,d.y);vec3 cc=mix(vec3(1.),vec3(.62,.66,.74),smoothstep(.55,.95,m))*(.6+.5*max(dot(normalize(sdir),vec3(0,1,0)),0.))+sunC*pow(sd,8.)*.3;c=mix(c,cc,cov*.88);}
gl_FragColor=vec4(c,1.);}` }));
sky.renderOrder = -10; scene.add(sky);

const W = buildWorld(D, scene, p => setLoad(0.15 + p * 0.6), E);
setLoad(0.8, '거리를 지키는 중…');
await new Promise(r => setTimeout(r, 30));

/* ================= satellite ground (V-World WMTS, runtime only, never stored) ================= */
const VKEY = '2DD9C1E1-C799-4DF0-9B53-A19FE43C1511'; let SAT = localStorage.getItem('atv.sat') !== '0' && navigator.onLine !== false;
const LAT0 = D.o[0], LON0 = D.o[1]; const KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KZ = 110574;
const maxAn = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const lon2x = lo => (lo - LON0) * KX, lat2z = la => -(la - LAT0) * KZ;
const GND = new Ground(scene, E, { sat: SAT, coarse: COARSE, an: maxAn, key: VKEY, KX, KZ, lon0: LON0, lat0: LAT0, paint: (x0, z0, w, h) => { // drawn ground when the satellite layer is off or a tile fails
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), kx = 512 / w, kz = 512 / h; x.fillStyle = MAPID === 'hapcheon' ? '#6d8152' : '#8d9a6c'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 2600; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(40,60,25,.10)' : 'rgba(225,225,170,.08)'; const r = 2 + Math.random() * 12; x.fillRect(Math.random() * 512, Math.random() * 512, r, r); }
  const vis = g => { if (!g.bx) return true; const m = g.a ? 0 : 300; return g.bx[0] < x0 + w + m && g.bx[2] > x0 - m && g.bx[1] < z0 + h + m && g.bx[3] > z0 - m; }, path = p => { x.beginPath(); for (let i = 0; i < p.length; i += 2) x.lineTo((p[i] - x0) * kx, (p[i + 1] - z0) * kz); };
  for (const g of D.grn) if (vis(g)) { path(g.p); x.fillStyle = ['#7fa05c', '#4f7a42', '#a7ab72', '#9cb47c'][g.c]; x.fill(); } for (const g of D.wtr) if (vis(g)) { path(g.p); if (g.a) { x.fillStyle = '#3f7396'; x.fill(); } else { x.strokeStyle = '#3f7396'; x.lineWidth = (g.hw ? g.hw * 2 : g.w >= 60 ? 520 : g.w) * kx; x.lineJoin = x.lineCap = 'round'; x.stroke(); } } return c; } });
let satTimer = 0; function satUpdate() { GND.want(S); W.cull(S.x, S.z); }
/* ================= spatial index ================= */
const CELL = 40;
const segs = []; const sgrid = new Map(); const cellKey = (cx, cz) => cx * 100000 + cz;
const rd = D.roads;
rd.forEach((r, ri) => {
  if (r.k === 0) return; const p = r.p; const hw = r.w / 2 + (r.k <= 4 ? 2.6 : r.k === 5 ? 1.3 : 1.0);
  for (let i = 0; i < p.length / 2 - 1; i++) {
    const s = [p[i * 2], p[i * 2 + 1], p[i * 2 + 2], p[i * 2 + 3], hw, ri, i]; const id = segs.length; segs.push(s);
    const x0 = Math.floor(Math.min(s[0], s[2]) / CELL), x1 = Math.floor(Math.max(s[0], s[2]) / CELL), z0 = Math.floor(Math.min(s[1], s[3]) / CELL), z1 = Math.floor(Math.max(s[1], s[3]) / CELL);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) { const k = cellKey(cx, cz); let a = sgrid.get(k); if (!a) sgrid.set(k, a = []); a.push(id); }
  }
});
function distSeg(px, pz, s) {
  const dx = s[2] - s[0], dz = s[3] - s[1]; const l2 = dx * dx + dz * dz; let t = l2 ? ((px - s[0]) * dx + (pz - s[1]) * dz) / l2 : 0; t = clamp(t, 0, 1);
  const qx = s[0] + dx * t, qz = s[1] + dz * t; return [Math.hypot(px - qx, pz - qz), qx, qz, t];
}
function nearest(x, z, rad = 1) {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); let best = null;
  for (let i = -rad; i <= rad; i++) for (let j = -rad; j <= rad; j++) { const a = sgrid.get(cellKey(cx + i, cz + j)); if (!a) continue;
    for (const id of a) { const s = segs[id]; const [d, qx, qz, t] = distSeg(x, z, s); const dd = d - s[4]; if (!best || dd < best.d) best = { d: dd, dist: d, qx, qz, id, t }; } }
  return best;
}
const grass = []; const ggrid = new Map();
for (const g of D.grn) { if (g.c === 1 && false) continue; const p = g.p; let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); }
  if ((c - a) * (d - b) > 4e6) continue; const id = grass.length; grass.push({ p, a, b, c, d });
  for (let cx = Math.floor(a / CELL); cx <= Math.floor(c / CELL); cx++) for (let cz = Math.floor(b / CELL); cz <= Math.floor(d / CELL); cz++) { const k = cellKey(cx, cz); let arr = ggrid.get(k); if (!arr) ggrid.set(k, arr = []); arr.push(id); } }
function inGrass(x, z) { const a = ggrid.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))); if (!a) return false; for (const id of a) { const g = grass[id]; if (x >= g.a && x <= g.c && z >= g.b && z <= g.d && pip(g.p, x, z)) return true; } return false; }
const bgrid = new Map(); const blds = [];
for (const bd of D.blds) { const p = bd.p; let a = 1e9, b2 = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b2 = Math.min(b2, p[i + 1]); d = Math.max(d, p[i + 1]); } const id = blds.length; blds.push({ p, a, b: b2, c, d });
  for (let cx = Math.floor(a / CELL); cx <= Math.floor(c / CELL); cx++) for (let cz = Math.floor(b2 / CELL); cz <= Math.floor(d / CELL); cz++) { const k = cellKey(cx, cz); let arr = bgrid.get(k); if (!arr) bgrid.set(k, arr = []); arr.push(id); } }
function inBld(x, z) { const a = bgrid.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))); if (!a) return false; for (const id of a) { const g2 = blds[id]; if (x >= g2.a - 1 && x <= g2.c + 1 && z >= g2.b - 1 && z <= g2.d + 1 && pip(g2.p, x, z)) return true; } return false; }
const lakes = []; const rivers = [];
for (const w of D.wtr) { if (w.a) { const p = w.p; let a = 1e9, b2 = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b2 = Math.min(b2, p[i + 1]); d = Math.max(d, p[i + 1]); } lakes.push({ p, a, b: b2, c, d }); } else if (w.w >= 60 || w.hw) rivers.push(w); }
function inWater(x, z) { for (const l of lakes) if (x >= l.a && x <= l.c && z >= l.b && z <= l.d && pip(l.p, x, z)) return true;
  for (const r of rivers) { const p = r.p; for (let i = 0; i < p.length / 2 - 1; i++) { const s = [p[i * 2], p[i * 2 + 1], p[i * 2 + 2], p[i * 2 + 3]]; if (Math.abs(x - s[0]) > 600 && Math.abs(x - s[2]) > 600) continue; if (distSeg(x, z, s)[0] < (r.hw || 250)) return true; } } return false; }
function treeHit(x, z) { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = W.treeHash.get((Math.floor(x / 6) + i) + ',' + (Math.floor(z / 6) + j)); if (a) for (const t of a) if ((t[0] - x) ** 2 + (t[1] - z) ** 2 < 1.4) return true; } return false; }
function blocked(x, z) { return inBld(x, z) || inWater(x, z) || treeHit(x, z); }
const crCell = new Set(); for (const c of COURSES) for (let i = 0; i < c.p.length / 2 - 1; i++) { const x0 = c.p[i * 2], z0 = c.p[i * 2 + 1], dx = c.p[i * 2 + 2] - x0, dz = c.p[i * 2 + 3] - z0, l = Math.hypot(dx, dz) || 1; for (let s = 0; s <= l; s += 1.5) crCell.add(Math.round((x0 + dx * s / l) / 3) * 100003 + Math.round((z0 + dz * s / l) / 3)); }
function terr(x, z) { if (crCell.has(Math.round(x / 3) * 100003 + Math.round(z / 3))) return 1; const n = nearest(x, z); if (n && n.dist <= rd[segs[n.id][5]].w / 2) return 1; if (n && n.d <= 0) return inBld(x, z) || treeHit(x, z) ? 0 : 1; if (blocked(x, z)) return 0; return inGrass(x, z) ? 2 : 3; }
function snap(x, z, rad = 6) { const n = nearest(x, z, rad); return n ? { x: n.qx, z: n.qz, id: n.id, dist: n.dist } : { x, z, id: -1, dist: 0 }; }

/* ================= POIs, stops, docks ================= */
const TYPE_KR = { place: '마을', station: '역', park: '공원', water: '물가', library: '도서관', townhall: '주민센터', school: '학교', cafe: '카페' };
const VIG = {
  station: [['퇴근길의 법칙', '에스컬레이터는 서 있는 사람과 걷는 사람 사이의 평화 조약으로 운영됩니다.'], ['우산 보관소', '비가 오면 이 앞에는 우산이 꽃처럼 핍니다. 맑은 날엔 자전거가 핍니다.'], ['다음 열차 3분', '3분이라는 숫자는 승강장에서만 유독 길게 흐릅니다.'], ['출구 번호', '3번 출구라고 해 놓고 4번 출구 앞에서 기다리는 약속이 오늘도 하나 있습니다.']],
  park: [['벤치의 주인', '벤치마다 비둘기가 한 마리씩 자리를 맡아 두었습니다. 양보는 하지 않습니다.'], ['산책로 교통법규', '강아지 두 마리가 목줄로 서로를 묶어 놓았습니다. 사람들은 아직 해결하지 못했습니다.'], ['운동 시작 5분 전', '운동복은 입었고, 스트레칭은 영원히 하는 중입니다.'], ['한적한 오후', '여기선 시간이 반 박자 느리게 갑니다. 속도계는 그대로입니다.'], ['도시락 시즌', '돗자리 위의 김밥은 반드시 꼬다리부터 사라집니다.'], ['아이스크림 한 개', '한 개만 사려고 했는데 두 개를 들고 나오는 건 이 동네의 자연법칙입니다.'], ['공 하나', '놀이터 구석에서 주인 없는 공이 3일째 주인을 기다리고 있습니다.']],
  water: [['물멍', '물가에서는 모두가 같은 방향을 봅니다. 이유는 아무도 모릅니다.'], ['오리 가족', '오리 가족이 길을 건너는 중입니다. 신호는 오리가 정합니다.'], ['수면의 구름', '구름이 물에 떨어져 있습니다. 잡히지 않습니다.'], ['낚시 금지?', '낚싯대를 든 사람과 낚시 금지 표지판이 서로 모르는 척하고 있습니다.']],
  library: [['조용히 해 주세요', '엔진 소리도 조용히 부탁드립니다. 경적은 안 됩니다.'], ['연체 중', '이 책은 사실 지난 겨울에 돌려줬어야 했습니다.'], ['자리 맡기', '가방만 앉아 있는 열람석이 세 개 있습니다.']],
  townhall: [['서류 한 장', '도장은 세 번 찍고, 한 번은 옆에서 다시 찍습니다.'], ['번호표 대기', '내 번호는 7번인데 호출 번호는 3번에서 한참 쉬고 있습니다.'], ['민원 접수', '자전거 도로에 더 많은 햇살을 달라는 민원이 접수되었다고 합니다. 반려.']],
  school: [['하교 시간', '가방보다 큰 인형이 걸어갑니다. 인형이 가방을 메고 있습니다.'], ['체육 시간', '운동장 한가운데에 신발 한 짝이 놓여 있습니다. 주인은 이미 다른 신발로 이겼습니다.']],
  place: [['마을 어귀', '이 동네 어르신들은 엔진 소리만 듣고도 누구네 오토바이인지 알아맞히십니다.'], ['동네 회관', '마을회관 앞 평상에는 항상 수박이 놓여 있습니다. 주인은 알 수 없습니다.'], ['버스 정류장', '하루에 몇 번 안 오는 버스를 기다리는 시간도 풍경의 일부입니다.'], ['이장님 방송', '오늘도 스피커에서 이장님 방송이 흘러나옵니다. 내용은 매번 같은 수박 이야기.'], ['논두렁 길', '개구리 합창단이 연습 중입니다. 박자는 엔진이 맞춰 줍니다.'], ['정자나무', '백 년 넘은 정자나무 아래에는 그늘만큼 이야기가 많습니다.']],
  cafe: [['아아 한 잔', '얼음이 녹기 전에 일을 끝내려는 사람들이 모여 있습니다. 대부분 실패합니다.'], ['콘센트 명당', '여기 앉은 사람은 노트북보다 콘센트를 먼저 챙깁니다.'], ['시즌 한정', '신메뉴는 항상 시즌 한정입니다. 시즌이 언제 끝나는지는 아무도 모릅니다.']],
};
const stops = []; const docks = [];
for (const p of D.pois) {
  const sp = snap(p.x, p.z, 8);
  if (p.t === 'dock') { if (sp.id >= 0) docks.push({ n: p.n, x: sp.x, z: sp.z }); }
  else if (VIG[p.t] && sp.id >= 0 && sp.dist < 200) stops.push({ t: p.t, n: p.n, x: sp.x, z: sp.z, done: false });
}
for (const l of (D.labels || [])) { const sp = snap(l.x, l.z, 8); if (sp.id >= 0 && sp.dist < 300) stops.push({ t: 'place', n: l.n, x: sp.x, z: sp.z, done: false }); }
// de-duplicate stops that are close to each other
const keep = []; for (const s of stops) if (s.t === 'place' || true) if (!keep.some(k => Math.hypot(k.x - s.x, k.z - s.z) < 60)) keep.push(s);
stops.length = 0; stops.push(...keep);
if (docks.length < 3) { const cand = stops.filter(s => s.t === 'place' || s.t === 'station' || s.t === 'townhall'); for (let i = 0; i < cand.length && docks.length < 6; i += Math.max(1, Math.floor(cand.length / 5))) docks.push({ n: cand[i].n + ' 정비소', x: cand[i].x + 8, z: cand[i].z + 8 }); }
stops.forEach((s, i) => { const v = VIG[s.t]; const e = v[(Math.abs(Math.round(s.x * 7 + s.z * 3)) + i) % v.length]; s.title = e[0]; s.text = e[1]; });

/* ================= markers ================= */
const beamGeo = new THREE.CylinderGeometry(0.7, 0.7, 40, 10, 1, true).translate(0, 20, 0);
const beamMat = new THREE.MeshBasicMaterial({ color: '#ffd34d', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
const beams = new THREE.InstancedMesh(beamGeo, beamMat, Math.max(1, stops.length)); beams.frustumCulled = false; scene.add(beams);
const dummy = new THREE.Object3D(); dummy.rotation.order = 'YXZ';
function refreshBeams() { stops.forEach((s, i) => { dummy.position.set(s.x, s.y ?? (s.y = E.H(s.x, s.z)), s.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(s.done ? 0.0001 : 1); dummy.updateMatrix(); beams.setMatrixAt(i, dummy.matrix); }); beams.instanceMatrix.needsUpdate = true; }
refreshBeams();
const dockGeo = new THREE.BoxGeometry(0.7, 1.4, 0.7).translate(0, 0.7, 0);
const dockMesh = new THREE.InstancedMesh(dockGeo, new THREE.MeshLambertMaterial({ color: '#2f7be0' }), Math.max(1, docks.length)); dockMesh.frustumCulled = false; scene.add(dockMesh);
docks.forEach((d, i) => { dummy.position.set(d.x + 1.8, E.H(d.x + 1.8, d.z), d.z); dummy.scale.setScalar(1); dummy.updateMatrix(); dockMesh.setMatrixAt(i, dummy.matrix); });
const dockBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 50, 10, 1, true).translate(0, 25, 0), new THREE.MeshBasicMaterial({ color: '#4aa3ff', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })); scene.add(dockBeam);

/* ================= traffic + pedestrians ================= */
const seat = (o, len) => { const kd = E.kind(o.ri, o.vi, o.t); o.y = E.roadY(o.ri, o.vi, o.t, o.x, o.z) + 0.09; if (len) { const L = o.t, d = 0.02; let g; if (kd) { const p = rd[o.ri].p, l = Math.hypot(p[o.vi * 2 + 2] - p[o.vi * 2], p[o.vi * 2 + 3] - p[o.vi * 2 + 1]) || 1, a = clamp(L - len / l, 0, 1), b = clamp(L + len / l, 0, 1); g = b > a ? (E.roadY(o.ri, o.vi, b, o.x, o.z) - E.roadY(o.ri, o.vi, a, o.x, o.z)) / ((b - a) * l) * o.dir : 0; } else g = (E.H(o.x + o.ux * len, o.z + o.uz * len) - E.H(o.x - o.ux * len, o.z - o.uz * len)) / 2 / len; o.pt = -Math.atan(clamp(g, -0.6, 0.6)); } };
const CARN = COARSE ? 26 : 48, PEDN = COARSE ? 14 : 30; const HI = COARSE ? 70 : 125; const ENV = makeEnv(renderer); let fleet = null, walkers = null, player = null;
const DIM = { sedan: [2.35, 0.95], suv: [2.35, 0.97], truck: [2.5, 0.95], bus: [5.5, 1.3] };
const carType = w => { const r = Math.random(); if (w >= 10.5 && r < 0.1) return 'bus'; if (r < (RURAL ? 0.4 : 0.2)) return 'truck'; return r < 0.62 ? 'sedan' : 'suv'; };
const carMesh = new THREE.InstancedMesh(W.carGeo, W.carMat, CARN); carMesh.frustumCulled = false; carMesh.castShadow = true; scene.add(carMesh);
const pedMesh = new THREE.InstancedMesh(makePedGeo(), new THREE.MeshLambertMaterial({ vertexColors: true }), PEDN); pedMesh.frustumCulled = false; pedMesh.castShadow = true; scene.add(pedMesh);
const tmpC = new THREE.Color();
const JACK = ['#d9534f', '#4f7ed9', '#e2b93b', '#5aa56a', '#8b5fb5', '#f0f0f0', '#333a44', '#e67e3c'];
const carsS = [], pedsS = [];
const roadPick = (kmin, kmax, wmin, x, z, R) => {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), n = Math.ceil(R / CELL), c = [];
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const a = sgrid.get(cellKey(cx + i, cz + j)); if (a) for (const id of a) { const r = rd[segs[id][5]]; if (r.k >= kmin && r.k <= kmax && r.w >= wmin) c.push(id); } }
  return c.length ? segs[c[(Math.random() * c.length) | 0]] : null;
};
function place(o, s, s0, x, z, R, kmin, kmax, wmin) {
  const sg = roadPick(kmin, kmax, wmin, x, z, R); if (!sg) return false;
  o.ri = sg[5]; o.vi = sg[6]; o.s = Math.random() * Math.hypot(sg[2] - sg[0], sg[3] - sg[1]); o.dir = Math.random() < 0.5 ? 1 : -1; return true;
}
function hop(o, x, z, hx, hz) { // continue onto a connected road at the end of this one
  const a = sgrid.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))); if (!a) return false; const c = [];
  for (const id of a) { const s = segs[id], r = rd[s[5]]; if (s[5] === o.ri || r.k > 4 || r.w < 6) continue; const q = distSeg(x, z, s); if (q[0] > 1.2) continue; const L = Math.hypot(s[2] - s[0], s[3] - s[1]); if (L < 0.5) continue; const ux = (s[2] - s[0]) / L, uz = (s[3] - s[1]) / L, t = q[3] * L;
    for (const d of [1, -1]) if ((d > 0 ? L - t : t) > 1 && (ux * hx + uz * hz) * d > -0.4) c.push([s[5], s[6], t, d]); }
  if (!c.length) return false; const p = c[(Math.random() * c.length) | 0]; o.ri = p[0]; o.vi = p[1]; o.s = p[2]; o.dir = p[3]; return true;
}
function mover(o, dt, sp) {
  const p = rd[o.ri].p; const n = p.length / 2; let rem = sp * dt * o.dir;
  let guard = 0;
  while (guard++ < 8) {
    const x0 = p[o.vi * 2], z0 = p[o.vi * 2 + 1], x1 = p[o.vi * 2 + 2], z1 = p[o.vi * 2 + 3]; const len = Math.hypot(x1 - x0, z1 - z0) || 0.001;
    o.s += rem; rem = 0;
    if (o.s > len) { if (o.vi < n - 2) { o.s -= len; o.vi++; } else { if (o.car && hop(o, x1, z1, (x1 - x0) / len, (z1 - z0) / len)) break; o.s = len; o.dir = -1; } }
    else if (o.s < 0) { if (o.vi > 0) { o.vi--; const l2 = Math.hypot(p[o.vi * 2 + 2] - p[o.vi * 2], p[o.vi * 2 + 3] - p[o.vi * 2 + 1]) || 0.001; o.s += l2; } else { if (o.car && hop(o, x0, z0, (x0 - x1) / len, (z0 - z1) / len)) break; o.s = 0; o.dir = 1; } }
    else break;
  }
  const x0 = p[o.vi * 2], z0 = p[o.vi * 2 + 1], x1 = p[o.vi * 2 + 2], z1 = p[o.vi * 2 + 3]; const len = Math.hypot(x1 - x0, z1 - z0) || 0.001; const ux = (x1 - x0) / len * o.dir, uz = (z1 - z0) / len * o.dir;
  o.ux = ux; o.uz = uz; const t = clamp(o.s / len, 0, 1); o.t = t; o.cx = x0 + (x1 - x0) * t; o.cz = z0 + (z1 - z0) * t;
}
for (let i = 0; i < CARN; i++) { carsS.push({ ri: -1, vi: 0, s: 0, dir: 1, sp: 6 + Math.random() * 5, v: 6, car: true, type: 'sedan', wait: 0, off: 0, x: 1e5, z: 1e5, col: i % 8 }); tmpC.set(W.CARC[i % 8]); carMesh.setColorAt(i, tmpC); }
for (let i = 0; i < PEDN; i++) { pedsS.push({ ri: -1, vi: 0, s: 0, dir: 1, sp: 1.1 + Math.random() * 0.5, side: Math.random() < 0.5 ? 1 : -1, x: 1e5, z: 1e5, ph: Math.random() * 6 }); tmpC.set(JACK[i % 8]); pedMesh.setColorAt(i, tmpC); }

/* ================= player + bike model ================= */
const VEHS = {
  atv: { n: 'ATV', v: 76 / 3.6, vb: 90 / 3.6, c3: 12, c2: 15, a: 8.5, ab: 12, d0: 0.5, d1: 0.006, br: 16, rev: 5, g1: 6.5, g2: 3.6, g3: 2.6, ghb: 0.9, t0: 1.9, t1: 0.05, hgt: 1.45, bump: 1, ku: 2.2, kd: 1.5, dc: 3.5, cr: 3, gm: 0.75 },
  bike: { n: '자전거', v: 40 / 3.6, vb: 50 / 3.6, c3: 6.5, c2: 8.5, a: 3.6, ab: 5.5, d0: 0.25, d1: 0.006, br: 8.5, rev: 2.2, g1: 8, g2: 5.5, g3: 4.2, ghb: 2.2, t0: 1.6, t1: 0.11, hgt: 1.62, bump: 0.35, ku: 2.05, kd: 1.3, dc: 6, cr: 1.7, gm: 0.32 },
  skate: { n: '스케이트보드', v: 28 / 3.6, vb: 38 / 3.6, c3: 1.8, c2: 2.6, a: 2.6, ab: 4.2, d0: 0.16, d1: 0.008, br: 5.5, rev: 1.7, g1: 7.5, g2: 4.5, g3: 3.4, ghb: 1.6, t0: 1.9, t1: 0.13, hgt: 1.66, bump: 0.6, ku: 2, kd: 1.4, dc: 5, cr: 1.1, gm: 0.24 } };
const VORD = ['atv', 'bike', 'skate'];
let VK2 = QS.get('veh') || localStorage.getItem('atv.veh') || 'atv'; if (!VEHS[VK2]) VK2 = 'atv';
const S = { veh: VK2, vx: 0, vz: 0, slip: 0, drifting: false, boost: 1, surf: 1, view: VK2 === 'skate' ? 0 : 1, cy: 0, x: 0, z: 0, yaw: 0, v: 0, steer: 0, stand: false, dist: 0, top: 0, time: 0, bump: 0, lookY: 0, lookP: 0, phase: 0, y: 0, vy: 0, air: false, grade: 0, pitch: 0, roll: 0, cp: 0 };
function land() { const n = nearest(S.x, S.z, 3); S.y = n && n.d < 3 ? E.surf(S.x, S.z, E.roadY(segs[n.id][5], segs[n.id][6], n.t, S.x, S.z)) : E.H(S.x, S.z); S.vy = 0; S.air = false; slope(1); S.pitch = Math.atan(S.grade); S.cp = S.pitch; }
function slope(k) { const a = 1.1, b = 0.65, sx = Math.sin(S.yaw), cz = Math.cos(S.yaw), g = clamp((E.surf(S.x - sx * a, S.z - cz * a, S.y) - E.surf(S.x + sx * a, S.z + cz * a, S.y)) / 2 / a, -1.2, 1.2), r = clamp((E.surf(S.x + cz * b, S.z - sx * b, S.y) - E.surf(S.x - cz * b, S.z + sx * b, S.y)) / 2 / b, -0.8, 0.8); S.grade += (g - S.grade) * k; S.roll += (Math.atan(r) - S.roll) * k; }
const stLL = D.startLL ? snap(lon2x(D.startLL[1]), lat2z(D.startLL[0]), 40) : null;
const st0 = stLL && stLL.id >= 0 ? { x: stLL.x, z: stLL.z, t: 'x', n: D.startLL[2], done: true } : stops.find(s => D.start && s.n.includes(D.start)) || stops.find(s => s.t === 'station') || stops.slice().sort((a, b) => (a.x * a.x + a.z * a.z) - (b.x * b.x + b.z * b.z))[0] || { x: 0, z: 0, t: 'x', n: '', done: true };
{ const sp = snap(st0.x, st0.z, 4); const sg = segs[sp.id]; const fx = sg[2] - sg[0], fz = sg[3] - sg[1]; S.x = sp.x; S.z = sp.z; S.yaw = Math.atan2(-fx, -fz); land(); }
stops.forEach(s => { if (s === st0 || Math.hypot(s.x - st0.x, s.z - st0.z) < 30) { s.done = true; } }); refreshBeams();
S.startX = S.x; S.startZ = S.z;

const dsp = document.createElement('canvas'); dsp.width = 128; dsp.height = 64; const dctx = dsp.getContext('2d'); const dtex = new THREE.CanvasTexture(dsp);
let lastDisp = -1;
function drawDisp(kmh) { const k = Math.round(kmh); if (k === lastDisp) return; lastDisp = k; dctx.fillStyle = '#0b1a24'; dctx.fillRect(0, 0, 128, 64); dctx.fillStyle = '#7fe3ff'; dctx.font = '700 44px system-ui'; dctx.textAlign = 'center'; dctx.fillText(String(k), 48, 48); dctx.font = '15px system-ui'; dctx.fillText('km/h', 104, 46); dtex.needsUpdate = true; }
bikeScene.environment = ENV;
const SKN = 400; const skGeo = new THREE.PlaneGeometry(0.28, 0.9).rotateX(-Math.PI / 2); const skM = new THREE.InstancedMesh(skGeo, new THREE.MeshBasicMaterial({ color: '#111', transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), SKN); skM.frustumCulled = false; scene.add(skM); let skI = 0; const skD = new THREE.Object3D(); skD.rotation.order = 'YXZ'; skM.count = 0;
function skid() { for (const sx of S.veh === 'atv' ? [-0.47, 0.47] : [0]) { skD.position.set(S.x + Math.cos(S.yaw) * sx + Math.sin(S.yaw) * 0.85, S.y + 0.15 - S.grade * 0.85, S.z - Math.sin(S.yaw) * sx + Math.cos(S.yaw) * 0.85); skD.rotation.set(-S.pitch, Math.atan2(S.vx, S.vz), 0); skD.updateMatrix(); skM.setMatrixAt(skI % SKN, skD.matrix); skI++; } skM.count = Math.min(SKN, skI); skM.instanceMatrix.needsUpdate = true; }
/* dust */
const DN = 60; const dGeo = new THREE.BufferGeometry(); const dPos = new Float32Array(DN * 3); dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
const dTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const dLife = new Float32Array(DN), dGrow = new Float32Array(DN); dGeo.setAttribute('aL', new THREE.BufferAttribute(dLife, 1)); const dMat = new THREE.PointsMaterial({ color: '#b8a888', size: 1.7, map: dTex, transparent: true, opacity: 0.3, depthWrite: false }), dCol = new THREE.Color('#b8a888');
dMat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float aL;\nvarying float vL;\nvoid main() {').replace('#include <logdepthbuf_vertex>', 'gl_PointSize *= .3 + .9 * (1. - aL);\nvL = max(aL, 0.) * smoothstep(0., .12, 1. - aL) * smoothstep(1.4, 3.6, -mvPosition.z);\n#include <logdepthbuf_vertex>'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vL;\nvoid main() {').replace('#include <map_particle_fragment>', '#include <map_particle_fragment>\ndiffuseColor.a *= vL;'); };
const dPts = new THREE.Points(dGeo, dMat); dPts.frustumCulled = false; scene.add(dPts); let dI = 0, dDue = 0;
function dust(v) { if (dDue > 0) return; dDue = 0.075; const w = S.veh === 'atv' ? 0.46 : 0.03, sn = Math.sin(S.yaw), cs = Math.cos(S.yaw); for (const q of S.veh === 'atv' ? [-w, w] : [0]) { const i = dI++ % DN, a = q + (Math.random() - 0.5) * 0.25; dPos[i * 3] = S.x + cs * a + sn * 0.8; dPos[i * 3 + 1] = S.y + 0.2; dPos[i * 3 + 2] = S.z - sn * a + cs * 0.8; dLife[i] = 1; dGrow[i] = 0.5 + Math.random() * 0.7; } }
function dustTick(dt) { dDue -= dt; dMat.color.copy(dCol).multiplyScalar(1 - W.uNight.value * 0.8); for (let i = 0; i < DN; i++) { if (dLife[i] > 0) { dLife[i] -= dt * 1.25; dPos[i * 3 + 1] += dt * dGrow[i]; } else dPos[i * 3 + 1] = -900; } dGeo.attributes.position.needsUpdate = dGeo.attributes.aL.needsUpdate = true; }
/* ================= time of day ================= */
const TOD = [
  { n: '낮', top: '#5aa0e6', hor: '#cfe3f2', sun: '#fff3dc', si: 2.2, hemi: 0.9, night: 0, dir: [0.5, 0.8, 0.35], fog: 0.00016 },
  { n: '노을', top: '#37508f', hor: '#f0a56e', sun: '#ffb877', si: 1.7, hemi: 0.6, night: 0.35, dir: [-0.9, 0.28, 0.3], fog: 0.00024 },
  { n: '밤', top: '#060a1a', hor: '#1c2342', sun: '#8ea2ff', si: 0.35, hemi: 0.3, night: 1, dir: [0.3, 0.6, -0.5], fog: 0.0003 },
];
const credit = document.createElement('div'); credit.id = 'vcred'; credit.textContent = '지도: © OpenStreetMap contributors · 위성영상: 브이월드(국토교통부) · 고도: Copernicus DEM'; document.body.appendChild(credit);
let todI = 0; const cur = { top: new THREE.Color(TOD[0].top), hor: new THREE.Color(TOD[0].hor), sun: new THREE.Color(TOD[0].sun), si: 2.2, hemi: 0.9, night: 0, dir: new THREE.Vector3(...TOD[0].dir), fog: 0.00016 };
const tgt = { top: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), dir: new THREE.Vector3() };
function applyTod(dt) {
  const T = TOD[todI]; const k = Math.min(1, dt * 1.5);
  tgt.top.set(T.top); tgt.hor.set(T.hor); tgt.sun.set(T.sun); tgt.dir.set(...T.dir);
  cur.top.lerp(tgt.top, k); cur.hor.lerp(tgt.hor, k); cur.sun.lerp(tgt.sun, k); cur.dir.lerp(tgt.dir, k);
  cur.si = lerp(cur.si, T.si, k); cur.hemi = lerp(cur.hemi, T.hemi, k); cur.night = lerp(cur.night, T.night, k); cur.fog = lerp(cur.fog, T.fog, k);
  skyU.top.value.copy(cur.top); skyU.hor.value.copy(cur.hor); scene.fog.color.copy(cur.hor); scene.fog.density = cur.fog;
  sun.color.copy(cur.sun); sun.intensity = cur.si; hemi.intensity = cur.hemi; hemi.color.copy(cur.hor).lerp(new THREE.Color('#ffffff'), 0.4); W.uNight.value = cur.night; if (fleet && Math.abs((fleet.nv ?? -1) - cur.night) > 0.02) { fleet.nv = cur.night; fleet.night(cur.night); player && player.night(cur.night); bHemi.intensity = 1.2 - cur.night * 0.9; bSun.intensity = 1.6 - cur.night * 1.3; }
  const sdn = cur.dir.clone().normalize(); const sx = Math.round(S.x / 4) * 4, sz = Math.round(S.z / 4) * 4; const sy = Math.round(S.y / 4) * 4; sun.position.set(sx + sdn.x * 260, sy + sdn.y * 260 + 20, sz + sdn.z * 260); sun.target.position.set(sx, sy, sz); sun.target.updateMatrixWorld();
  skyU.sdir.value.copy(sdn); skyU.sunC.value.copy(cur.sun); skyU.uT.value = S.time + performance.now() / 1000; skyU.cl.value = 1 - cur.night * .85;
  sun.castShadow = SHADOW && cur.night < 0.7;
  head.intensity = cur.night > 0.6 ? 90 * cur.night : 0;
  document.querySelector('meta[name=theme-color]').content = '#' + cur.hor.getHexString();
}

/* ================= input ================= */
const K = {}; const T = { l: false, r: false, p: false, b: false, rv: false, hb: false, tilt: 0 };
let state = 'load';
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  K[e.code] = true;
  if (state === 'intro') { skipIntro(); return; }
  if (e.code === 'KeyB' && !e.repeat) bell();
  if (e.code === 'KeyV' && !e.repeat) { S.view ^= 1; viewMsg(); }
  if (e.code === 'KeyT' && !e.repeat) cycleTod();
  if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) togglePause();
  if (e.code === 'KeyM' && !e.repeat) toggleMap();
  audioInit();
});
addEventListener('keyup', e => { K[e.code] = false; });
addEventListener('blur', () => { for (const k in K) K[k] = false; if (state === 'ride') setState('pause'); });
let drag = null;
canvas.addEventListener('pointerdown', e => { audioInit(); if (state === 'intro') { skipIntro(); return; } drag = { x: e.clientX, y: e.clientY, yaw: S.lookY, p: S.lookP }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => { if (!drag) return; S.lookY = clamp(drag.yaw - (e.clientX - drag.x) * 0.006, -1.9, 1.9); S.lookP = clamp(drag.p - (e.clientY - drag.y) * 0.004, -0.6, 0.6); });
const endDrag = () => { drag = null; }; canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
$('bsat').onclick = () => { SAT = !SAT; localStorage.setItem('atv.sat', SAT ? '1' : '0'); $('bsat').textContent = '위성 지면: ' + (SAT ? '켬' : '끔'); GND.setSat(SAT, S); };
$('bsat').textContent = '위성 지면: ' + (SAT ? '켬' : '끔');
const hold = (id, k) => { const b = $(id); const on = e => { e.preventDefault(); T[k] = true; audioInit(); }, off = e => { e.preventDefault(); T[k] = false; }; b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off); };
$('ts').addEventListener('pointerup', () => { }); hold('tl', 'l'); hold('tr', 'r'); hold('tp', 'p'); hold('tb', 'b'); hold('trv', 'rv'); hold('rvd', 'rv'); if ($('thb')) hold('thb', 'hb');
$('ts').addEventListener('pointerdown', e => { e.preventDefault(); S.standLatch = true; audioInit(); }); $('ts').addEventListener('pointerup', () => S.standLatch = false); $('ts').addEventListener('pointerleave', () => S.standLatch = false); $('ts').addEventListener('pointercancel', () => S.standLatch = false);
$('tbell').addEventListener('pointerdown', e => { e.preventDefault(); bell(); });
$('tv').addEventListener('pointerdown', e => { e.preventDefault(); S.view ^= 1; viewMsg(); });
if (COARSE) { $('touch').classList.add('on'); document.documentElement.classList.add('tc'); }
$('bpause').onclick = () => togglePause(); $('bmap').onclick = () => toggleMap(); $('btime').onclick = () => cycleTod(); $('bsnd').onclick = () => { muted = !muted; if (AC) muted ? AC.suspend() : AC.resume(); toast(muted ? '소리 끔' : '소리 켬'); audioInit(); };
$('bresume').onclick = () => setState('ride'); $('bcred').onclick = () => $('cred').classList.add('on'); $('bcx').onclick = () => $('cred').classList.remove('on'); $('bmc').onclick = () => toggleMap();
$('dkgo').onclick = () => { $('dock').classList.remove('on'); state = 'ride'; dockCool = performance.now() + 20000; };
const viewMsg = () => toast(S.view ? '가까운 시점' : '먼 시점'); const vbtns = document.querySelectorAll('#vehsel button'); const setVeh = v => { S.veh = v; S.view = v === 'skate' ? 0 : 1; localStorage.setItem('atv.veh', v); vbtns.forEach(b => b.classList.toggle('on', b.dataset.v === v)); S.vx *= 0.5; S.vz *= 0.5; toast('탈것: ' + VEHS[v].n); }; vbtns.forEach(b => { b.classList.toggle('on', b.dataset.v === S.veh); b.onclick = () => setVeh(b.dataset.v); }); addEventListener('keydown', e => { if (e.code === 'KeyC' && !e.repeat && state !== 'intro') setVeh(VORD[(VORD.indexOf(S.veh) + 1) % VORD.length]); });
document.querySelectorAll('#mapsel button').forEach(b => { if (b.dataset.m === MAPID) b.classList.add('on'); b.onclick = () => { localStorage.setItem('atv.map', b.dataset.m); location.search = '?map=' + b.dataset.m + '&veh=' + S.veh + '&go=1'; }; });
let tiltOn = false; const btilt = $('btilt');
btilt.onclick = async () => { if (!tiltOn) { try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') { toast('기울기 권한이 거부되었어요'); return; } } } catch (e) { } tiltOn = true; } else tiltOn = false; btilt.textContent = '기울기 조향: ' + (tiltOn ? '켬' : '끔'); };
addEventListener('deviceorientation', e => { if (!tiltOn || e.gamma == null) return; const a = (screen.orientation && screen.orientation.angle) || 0; let t = a === 90 ? -e.beta : a === 270 || a === -90 ? e.beta : e.gamma; if (Math.abs(t) < 3) t = 0; T.tilt = clamp(t / 24, -1, 1); });
$('bfs').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen(); if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => { }); } } catch (e) { toast('전체화면을 지원하지 않아요'); } };
let wl = null; const keepAwake = async () => { try { if (navigator.wakeLock && !wl) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => wl = null); } } catch (e) { } };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); else if (state === 'ride') setState('pause'); });
if (APP) $('bfs').style.display = 'none'; $('bhome').onclick = () => { location.href = location.pathname; };
window.placeBack = () => { if (state === 'intro') { skipIntro(); return 'ok'; } if ($('cred').classList.contains('on')) { $('cred').classList.remove('on'); return 'ok'; } if (state === 'dock') { $('dkgo').click(); return 'ok'; } if (state === 'map') { setState('ride'); return 'ok'; } if (state === 'ride') { setState('pause'); return 'ok'; } if (state === 'pause' && document.querySelector('#pp .pn.on')) { showPn(''); return 'ok'; } return 'root'; };
if (!APP && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
function cycleTod() { todI = (todI + 1) % TOD.length; toast('시간대: ' + TOD[todI].n); }
function setState(s) {
  state = s; $('pause').classList.toggle('on', s === 'pause'); $('map').classList.toggle('on', s === 'map'); $('hud').classList.toggle('on', s !== 'intro' && s !== 'load');
  if (AC) { if (s === 'ride' && !muted) AC.resume(); else AC.suspend(); }
  if (s === 'map') drawBig();
}
function togglePause() { if (state === 'ride') setState('pause'); else if (state === 'pause') setState('ride'); }
function toggleMap() { if (state === 'ride' || state === 'pause') setState('map'); else if (state === 'map') setState('ride'); }

/* ================= audio ================= */
let AC = null, muted = false, windG = null, ride = null;
function audioInit() {
  if (AC) return; try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    const n = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = AC.createBufferSource(); src.buffer = n; src.loop = true; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; windG = AC.createGain(); windG.gain.value = 0; src.connect(lp).connect(windG).connect(AC.destination); src.start(); ride = new RideSound(AC, AC.destination);
    if (state !== 'ride') AC.suspend();
  } catch (e) { AC = null; }
}
function tone(f, d, v, type = 'sine', when = 0) { if (!AC || muted) return; const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, AC.currentTime + when); g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + when + d); o.connect(g).connect(AC.destination); o.start(AC.currentTime + when); o.stop(AC.currentTime + when + d + 0.05); }
function bell() { tone(330, 0.35, 0.22, 'square'); tone(415, 0.35, 0.18, 'square', 0.01); const near = pedsS.some(p => Math.hypot(p.x - S.x, p.z - S.z) < 15); if (near) shout(pick(['아이고, 경적 소리!', '네네, 비켜 드릴게요~', '아, 오토바이다!'])); }
function engine(v, thr) { if (!AC || muted) return; if (!eng) { const o = AC.createOscillator(), f = AC.createBiquadFilter(), gn = AC.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 500; gn.gain.value = 0; o.connect(f).connect(gn).connect(AC.destination); o.start(); eng = { o, gn, f }; } eng.o.frequency.value = 38 + v * 5.5 + (thr ? 14 : 0); eng.gn.gain.value = 0.05 + (thr ? 0.04 : 0); eng.f.frequency.value = 300 + v * 40; }
let eng = null;
function thump() { tone(90, 0.25, 0.4, 'triangle'); }

/* ================= HUD text ================= */
const SHOUTS = ['아이고, 깜짝이야!', 'ATV 조심해요!', '여기 인도예요~', '천천히 가세요!', '라이더 멋지다!', '우와, 사륜 오토바이다!', '어디까지 가세요?', '어머, 놀랐잖아요!', '앞에 조심!', '헬멧 꼭 쓰세요!'];
let shoutT = 0; function shout(t) { const e = $('shout'); e.textContent = '“' + t + '”'; e.classList.add('on'); clearTimeout(shoutT); shoutT = setTimeout(() => e.classList.remove('on'), 2600); }
let stopT = 0; function showStop(s, n) { const e = $('stop'); e.querySelector('.k').textContent = '들른 곳 ' + n + ' / ' + stops.length; e.querySelector('b').textContent = s.title; e.querySelector('p').textContent = s.text; e.querySelector('small').textContent = s.n + ' · ' + (TYPE_KR[s.t] || ''); e.classList.add('on'); clearTimeout(stopT); stopT = setTimeout(() => e.classList.remove('on'), 9000); }
let hintT = 0; function hint(t, ms = 6000) { const e = $('hint'); e.textContent = t; e.classList.add('on'); clearTimeout(hintT); hintT = setTimeout(() => e.classList.remove('on'), ms); }

/* ================= minimap ================= */
const b = D.bounds; const BS = Math.min(0.35, 2600 / Math.max(b[2] - b[0], b[3] - b[1] + 1)); const BX = b[0] - 40, BZ = b[1] - 40;
const base = document.createElement('canvas'); base.width = Math.ceil((b[2] - b[0] + 80) * BS); base.height = Math.ceil((b[3] - b[1] + 80) * BS);
for (const L of [D.grn, D.wtr, D.blds, rd]) for (const g of L) { const p = g.p; let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } g.bx = [a, b, c, d]; }
function paintMap(x, ox, oz, s, w, h) {
  x.fillStyle = '#e8ebd8'; x.fillRect(0, 0, w, h); const X1 = ox + w / s, Z1 = oz + h / s; const vis = (g, m = 30) => g.bx[0] < X1 + m && g.bx[2] > ox - m && g.bx[1] < Z1 + m && g.bx[3] > oz - m;
  const T = (px, pz) => [(px - ox) * s, (pz - oz) * s];
  const poly = (p, f) => { x.beginPath(); for (let i = 0; i < p.length; i += 2) { const [a, c] = T(p[i], p[i + 1]); i ? x.lineTo(a, c) : x.moveTo(a, c); } x.closePath(); x.fillStyle = f; x.fill(); };
  const line = (p, w, st, mn = 0.6) => { x.beginPath(); for (let i = 0; i < p.length; i += 2) { const [a, c] = T(p[i], p[i + 1]); i ? x.lineTo(a, c) : x.moveTo(a, c); } x.strokeStyle = st; x.lineWidth = Math.max(mn, w * s); x.lineJoin = 'round'; x.lineCap = 'round'; x.stroke(); };
  const MN = [1.6, 2.8, 2.8, 2.1, 1.1, 0.6, 0.4, 0.7];
  for (const g of D.grn) if (vis(g)) poly(g.p, ['#c6e1a8', '#a5cc8e', '#e0d4ae', '#d2e8c2'][g.c]);
  for (const w of D.wtr) if (vis(w, 300)) { if (w.a) poly(w.p, '#9ccde9'); else line(w.p, w.hw ? w.hw * 2 : (w.w >= 60 ? 520 : w.w), '#9ccde9'); }
  for (const bd of D.blds) if (vis(bd)) poly(bd.p, '#d6cdc2');
  const R = rd.filter(r => vis(r) && (s > 0.09 || r.k < 5)), order = [6, 5, 4, 3, 2, 1, 0, 7];
  for (const k of order) for (const r of R) if (r.k === k) { const w = r.k === 7 ? 3.2 : r.k === 6 ? 1.6 : Math.max(2.5, r.w); line(r.p, w + (r.k <= 4 ? 2 : 0), r.k <= 4 ? '#ffffff' : r.k === 7 ? '#ffffff' : '#f4f1e8', MN[k] + 0.8); }
  for (const k of order) for (const r of R) if (r.k === k) { const w = r.k === 7 ? 3 : r.k === 6 ? 1.2 : Math.max(2.2, r.w); line(r.p, w, r.k === 0 ? '#9a8f84' : r.k <= 2 ? '#f6c36a' : r.k === 7 ? '#2fa876' : r.k === 6 ? '#d4cfc3' : s < 0.2 ? '#fffdf5' : '#ffffff', MN[k]); }
}
paintMap(base.getContext('2d'), BX, BZ, BS, base.width, base.height);
const mini = document.createElement('canvas'); mini.width = mini.height = 1024; const MS = 0.95, MW = 1024 / MS; let mnx = 1e9, mnz = 1e9;
const LB = new Labels(NAMES, D.roads, $('hud'), scene, roadGap, COARSE); LB.on = localStorage.getItem('atv.names') !== '0'; LB.E = E;
const nameUI = () => { $('bname').textContent = '지명 표시: ' + (LB.on ? '켬' : '끔'); }; nameUI(); const toggleNames = () => { LB.on = !LB.on; localStorage.setItem('atv.names', LB.on ? '1' : '0'); nameUI(); toast('지명 표시 ' + (LB.on ? '켬' : '끔')); }; $('bname').onclick = toggleNames; addEventListener('keydown', e => { if (e.code === 'KeyN' && !e.repeat && state !== 'intro') toggleNames(); });
const mmc = $('mmc'), mx = mmc.getContext('2d'); const MR = 260;
function drawMini(dt = 0.016) {
  const w = mmc.width, h = mmc.height, z = (w / 2) / MR; if (Math.max(Math.abs(S.x - mnx), Math.abs(S.z - mnz)) > MW / 2 - MR * 1.05) { mnx = S.x; mnz = S.z; paintMap(mini.getContext('2d'), mnx - MW / 2, mnz - MW / 2, MS, 1024, 1024); }
  mx.clearRect(0, 0, w, h); mx.save(); mx.translate(w / 2, h / 2); mx.rotate(S.yaw); mx.scale(z, z); mx.drawImage(mini, mnx - MW / 2 - S.x, mnz - MW / 2 - S.z, MW, MW);
  if (CO) { const c = CO.c; mx.beginPath(); let pen = false; for (let i = 0; i < c.cum.length; i++) { const px = c.p[i * 2] - S.x, pz = c.p[i * 2 + 1] - S.z; if (c.cum[i] < CO.s - 60 || c.cum[i] > CO.s + 1500) { pen = false; continue; } pen ? mx.lineTo(px, pz) : mx.moveTo(px, pz); pen = true; } mx.strokeStyle = '#1d8bff'; mx.lineWidth = 9; mx.lineJoin = 'round'; mx.lineCap = 'round'; mx.stroke(); }
  mx.restore();
  const dot = (x0, z0, c, r) => { const dx = x0 - S.x, dz = z0 - S.z; if (dx * dx + dz * dz > MR * MR * 1.1) return; const cs = Math.cos(S.yaw), sn = Math.sin(S.yaw); const rx = dx * cs - dz * sn, rz = dx * sn + dz * cs; mx.beginPath(); mx.arc(w / 2 + rx * z, h / 2 + rz * z, r, 0, 7); mx.fillStyle = c; mx.fill(); mx.strokeStyle = '#fff'; mx.lineWidth = 2; mx.stroke(); };
  docks.forEach(d => dot(d.x, d.z, '#2f7be0', 6)); stops.forEach(s => { if (!s.done) dot(s.x, s.z, '#ffb300', 7); }); if (CO) { const cp = CO.c.c[CO.next]; let dx = cp.x - S.x, dz = cp.z - S.z; const l = Math.hypot(dx, dz), m = Math.min(1, MR * 0.93 / l); dot(S.x + dx * m, S.z + dz * m, '#1d8bff', 9); }
  LB.minimap(mx, w, S, MR, w / (mmc.clientWidth || 132), dt);
  mx.save(); mx.translate(w / 2, h / 2); mx.beginPath(); mx.moveTo(0, -12); mx.lineTo(9, 10); mx.lineTo(0, 5); mx.lineTo(-9, 10); mx.closePath(); mx.fillStyle = '#1b6cff'; mx.fill(); mx.strokeStyle = '#fff'; mx.lineWidth = 2.5; mx.stroke(); mx.restore();
  const N = $('mmN'); const r = mmc.clientWidth / 2 - 9; const nx = Math.sin(S.yaw), nz = -Math.cos(S.yaw); N.style.left = (mmc.clientWidth / 2 + nx * r) + 'px'; N.style.top = (mmc.clientHeight / 2 + nz * r - 7) + 'px'; N.style.transform = 'translateX(-50%)';
}
const bmcv = $('bmcv'); const bm = { x: 0, z: 0, s: 0.1, raf: 0 }; const BMIN = () => Math.min(bmcv.clientWidth / (b[2] - b[0]), bmcv.clientHeight / (b[3] - b[1])) * 0.9;
function bigFit(all) { let q = [S.x - 900, S.z - 900, S.x + 900, S.z + 900]; if (all) q = b.slice(); else if (CO) { q = [1e9, 1e9, -1e9, -1e9]; const p = CO.c.p; for (let i = 0; i < p.length; i += 2) { q[0] = Math.min(q[0], p[i]); q[2] = Math.max(q[2], p[i]); q[1] = Math.min(q[1], p[i + 1]); q[3] = Math.max(q[3], p[i + 1]); } } bm.x = (q[0] + q[2]) / 2; bm.z = (q[1] + q[3]) / 2; bm.s = Math.min(2.5, bmcv.clientWidth / (q[2] - q[0]) * 0.72, bmcv.clientHeight / (q[3] - q[1]) * 0.78); }
function drawBig(fit = true) {
  const cw = bmcv.clientWidth, ch = bmcv.clientHeight, dp = Math.min(devicePixelRatio || 1, 2); if (!cw) return; if (fit) bigFit(false); const w = bmcv.width = Math.round(cw * dp), h = bmcv.height = Math.round(ch * dp), x = bmcv.getContext('2d'), s = bm.s * dp, ox = bm.x - w / 2 / s, oz = bm.z - h / 2 / s;
  paintMap(x, ox, oz, s, w, h); const P = (px, pz) => [(px - ox) * s, (pz - oz) * s], rc = [];
  const dot = (px, pz, c, r) => { const [a, bb] = P(px, pz); x.beginPath(); x.arc(a, bb, r * dp, 0, 7); x.fillStyle = c; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2 * dp; x.stroke(); };
  if (CO) { const c = CO.c; x.beginPath(); for (let i = 0; i < c.cum.length; i++) { const [a, q] = P(c.p[i * 2], c.p[i * 2 + 1]); i ? x.lineTo(a, q) : x.moveTo(a, q); } x.lineJoin = x.lineCap = 'round'; x.strokeStyle = '#ffffff'; x.lineWidth = 8 * dp; x.stroke(); x.strokeStyle = '#1d8bff'; x.lineWidth = 5 * dp; x.stroke();
    x.textAlign = 'left'; x.textBaseline = 'middle'; for (const q of c.c) { const [a, bb] = P(q.x, q.z); x.font = '800 ' + 14 * dp + 'px system-ui'; const tw = x.measureText(q.n).width; rc.push([a - 10 * dp, bb - 12 * dp, a + tw + 18 * dp, bb + 12 * dp]); } }
  { const [a, bb] = P(S.x, S.z); rc.push([a - 12 * dp, bb - 12 * dp, a + 12 * dp, bb + 12 * dp]); }
  rc.push([w - 70 * dp, 0, w, 220 * dp], [0, h - 34 * dp, 420 * dp, h]); LB.bigmap(x, w, h, P, 1 / bm.s, [ox, oz, ox + w / s, oz + h / s], dp, rc);
  if (bm.s > 0.12) for (const q of stops) if (!q.done) dot(q.x, q.z, '#ffb300', 3.5);
  if (CO) for (const q of CO.c.c) { dot(q.x, q.z, '#1d8bff', 6); const [a, bb] = P(q.x, q.z); x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = '800 ' + 14 * dp + 'px system-ui'; x.lineWidth = 5 * dp; x.lineJoin = 'round'; x.strokeStyle = '#fff'; const tw = x.measureText(q.n).width, tx = a + 11 * dp + tw > w - 84 * dp ? a - 11 * dp - tw : a + 11 * dp; x.strokeText(q.n, tx, bb); x.fillStyle = '#0b3d78'; x.fillText(q.n, tx, bb); }
  { const [a, bb] = P(S.x, S.z); x.save(); x.translate(a, bb); x.rotate(-S.yaw); x.beginPath(); x.moveTo(0, -13 * dp); x.lineTo(9 * dp, 10 * dp); x.lineTo(0, 5 * dp); x.lineTo(-9 * dp, 10 * dp); x.closePath(); x.fillStyle = '#e8362f'; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2.5 * dp; x.stroke(); x.restore(); }
  x.textAlign = 'left'; x.textBaseline = 'alphabetic'; LB.text(x, '끌어서 이동 · 휠이나 두 손가락으로 확대 · 누르면 그 근처 길로 이동', 14 * dp, h - 13 * dp, '600 ' + 12.5 * dp + 'px system-ui', '#10151c', 4 * dp);
}
const bigQ = () => { if (!bm.raf) bm.raf = requestAnimationFrame(() => { bm.raf = 0; drawBig(false); }); };
function bigZoom(k, px = bmcv.clientWidth / 2, py = bmcv.clientHeight / 2) { const wx = bm.x + (px - bmcv.clientWidth / 2) / bm.s, wz = bm.z + (py - bmcv.clientHeight / 2) / bm.s; bm.s = clamp(bm.s * k, BMIN(), 4); bm.x = wx - (px - bmcv.clientWidth / 2) / bm.s; bm.z = wz - (py - bmcv.clientHeight / 2) / bm.s; bigQ(); }
$('bmi').onclick = () => bigZoom(1.7); $('bmo').onclick = () => bigZoom(1 / 1.7); $('bma').onclick = () => { bigFit(true); bigQ(); }; $('bmh').onclick = () => { bm.x = S.x; bm.z = S.z; bm.s = Math.max(bm.s, 0.45); bigQ(); };
bmcv.addEventListener('wheel', e => { e.preventDefault(); const r = bmcv.getBoundingClientRect(); bigZoom(Math.exp(-clamp(e.deltaY, -240, 240) * 0.0022), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
const bpt = new Map(); let bmv = 0;
bmcv.addEventListener('pointerdown', e => { bmcv.setPointerCapture(e.pointerId); if (!bpt.size) bmv = 0; bpt.set(e.pointerId, [e.clientX, e.clientY]); });
bmcv.addEventListener('pointermove', e => { const p = bpt.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dz = e.clientY - p[1]; if (bpt.size === 1) { bmv += Math.hypot(dx, dz); bm.x -= dx / bm.s; bm.z -= dz / bm.s; } else { bmv = 99; const o = [...bpt.entries()].find(q => q[0] !== e.pointerId)[1]; const d0 = Math.hypot(p[0] - o[0], p[1] - o[1]), d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]); const r = bmcv.getBoundingClientRect(); if (d0 > 8) bigZoom(d1 / d0, (e.clientX + o[0]) / 2 - r.left, (e.clientY + o[1]) / 2 - r.top); } p[0] = e.clientX; p[1] = e.clientY; bigQ(); });
for (const t of ['pointerup', 'pointercancel']) bmcv.addEventListener(t, e => { const had = bpt.delete(e.pointerId); if (t === 'pointercancel' || !had || bpt.size || bmv > 6) return; const r = bmcv.getBoundingClientRect(); const wx = bm.x + (e.clientX - r.left - bmcv.clientWidth / 2) / bm.s, wz = bm.z + (e.clientY - r.top - bmcv.clientHeight / 2) / bm.s; const sp = snap(wx, wz, 12);
  if (sp.id < 0 || sp.dist > 300) { toast('근처에 달릴 수 있는 길이 없어요'); return; }
  const sg = segs[sp.id]; S.x = sp.x; S.z = sp.z; S.yaw = Math.atan2(-(sg[2] - sg[0]), -(sg[3] - sg[1])); S.cy = S.yaw; S.v = 0; S.vx = 0; S.vz = 0; land(); satUpdate(); GND.tick(250); if (CO) CO.moved = true; setState('ride'); toast(CO ? '이동했어요 (이번 기록은 저장되지 않아요)' : '이동했어요'); });

/* ================= ride loop ================= */
let dockCool = 0, lastName = 0, curRoad = '', lastNear = 0, shoutCool = 0, tDock = 0, near = null, firstMove = false, standHint = false;
const roadName = (id) => rd[segs[id][5]].n;
function updateStreet() {
  const cx = Math.floor(S.x / CELL), cz = Math.floor(S.z / CELL); let b1 = null, b2 = null;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const a = sgrid.get(cellKey(cx + i, cz + j)); if (!a) continue; for (const id of a) { const nm = roadName(id); if (!nm) continue; const d = distSeg(S.x, S.z, segs[id])[0] - rd[segs[id][5]].w / 2; if (!b1 || d < b1.d) { if (b1 && b1.nm !== nm && (!b2 || b1.d < b2.d)) b2 = b1; b1 = { d, nm }; } else if (nm !== b1.nm && (!b2 || d < b2.d) && d < 45) b2 = { d, nm }; } }
  if (b1 && b1.d < 30) { $('stn').textContent = b1.nm; $('stc').textContent = (b2 ? '교차로 ' + b2.nm + ' · ' : '') + district(); } else { $('stn').textContent = '길 위'; $('stc').textContent = district(); }
}
const DEFD = { jinju: '진주시', misa: '하남시 미사강변도시', gwanggyo: '수원시 광교신도시', hapcheon: '경남 합천군', dam: '경남 합천군 합천댐' };
function district() { if (MAPID === 'misa') { if (S.x < -1350) return '서울 강동구 강일동·상일동 일대'; if (S.z > 1000 && S.x > 300) return '하남시 풍산·덕풍 일대'; return DEFD.misa; }
  let b = null, bd = 1e12; for (const l of (D.labels || [])) { const d = (l.x - S.x) ** 2 + (l.z - S.z) ** 2; if (d < bd) { bd = d; b = l; } } return b && bd < 2200 * 2200 ? b.n + ' 일대' : DEFD[MAPID]; }

const pass = (x, z) => { const t = terr(x, z); return t && Math.abs(E.surf(x, z, S.y) - S.y) < 1.7 ? t : 0; }; // a bridge rail, a tunnel wall or a retaining wall stops you
function tryMove(dx, dz) {
  const nx = S.x + dx, nz = S.z + dz; const t = pass(nx, nz);
  if (t) { S.x = nx; S.z = nz; return t; }
  const tx = pass(S.x + dx, S.z), tz = pass(S.x, S.z + dz);
  if (tx) { S.x += dx; return -1; } if (tz) { S.z += dz; return -1; }
  return 0;
}
const pHash = new Map();
function nearParked(x, z) { const k = Math.floor(x / 6) + ',' + Math.floor(z / 6); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = W.parkedHash.get((Math.floor(x / 6) + i) + ',' + (Math.floor(z / 6) + j)); if (a) for (const c of a) if (Math.hypot(c[0] - x, c[1] - z) < 1.5) return true; } return false; }

function update(dt) {
  S.time += dt;
  const rvs = !!(K.KeyR || T.rv), pedal = !rvs && (K.KeyW || K.ArrowUp || T.p), brake = K.KeyS || K.ArrowDown || T.b; const sin = clamp(((K.KeyD || K.ArrowRight || T.r) ? 1 : 0) - ((K.KeyA || K.ArrowLeft || T.l) ? 1 : 0) + T.tilt, -1, 1);
  const wantBoost = (K.ShiftLeft || K.ShiftRight || S.standLatch) && pedal && S.boost > 0.02; S.stand = !!wantBoost;
  S.boost = clamp(S.boost + (wantBoost ? -0.4 : 0.15) * dt, 0, 1); $('bb').style.width = (S.boost * 100) + '%';
  const V = VEHS[S.veh]; const vtop = wantBoost ? V.vb : V.v; const vmax = vtop * 1.2; const surf = S.surf = terr(S.x, S.z) || 3;
  const gr = S.air ? 0 : clamp(S.grade, -0.9, 0.9); const cap = (surf === 1 && gr < 0 && S.v > 0 ? 1 + Math.min(0.55, -gr * V.dc) : 1) * (surf === 3 ? V.c3 * (wantBoost ? 1.2 : 1) : surf === 2 ? V.c2 * (wantBoost ? 1.2 : 1) : vtop);
  const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw), rx = Math.cos(S.yaw), rz = -Math.sin(S.yaw);
  let f = S.vx * fx + S.vz * fz, lat = S.vx * rx + S.vz * rz;
  if (pedal) f += (wantBoost ? V.ab : V.a) * (1 - clamp(f / vmax, 0, 1)) * dt;
  // gravity along the road: climbs hold you back, descents push you on
  let pull = -9.81 * gr / Math.hypot(1, gr) * (gr * (f < -0.1 ? -1 : 1) > 0 ? V.ku : V.kd);
  if (pedal && gr > 0 && f < V.cr && (surf === 1 || gr < V.gm)) pull = Math.max(pull, -0.86 * (wantBoost ? V.ab : V.a) * (1 - clamp(f / vmax, 0, 1)));
  f += pull * dt;
  f -= (V.d0 + V.d1 * f * f) * dt * Math.sign(f) * (pedal ? 0.4 : 1);
  if (surf === 3) f -= (S.veh === 'atv' ? 2.2 : 1.6) * dt * Math.sign(f); if (surf === 2) f -= (S.veh === 'atv' ? 0.9 : 0.7) * dt * Math.sign(f);
  if (rvs || brake) { if (f > 0.4) f -= V.br * dt; else if (rvs || K.KeyS || K.ArrowDown) f = Math.max(-V.rev, f - 5 * dt); else f = Math.min(0, f + V.br * dt); }
  if (f > cap) f -= (surf === 1 ? 1.5 + (f - cap) * 0.7 : 9) * dt;
  if (!pedal && !rvs && Math.abs(f) < 0.35 && (pull < 0 || brake && !K.KeyS && !K.ArrowDown || pull < V.d0 * 1.2)) f = 0; // foot down: no rolling back
  const hb = !!(K.Space || T.hb);
  const grip = hb ? V.ghb : (surf === 1 ? V.g1 : surf === 2 ? V.g2 : V.g3) * (wantBoost && S.veh === 'atv' ? 0.8 : 1);
  lat *= Math.exp(-grip * dt); if (hb) f -= Math.sign(f) * 3 * dt;
  S.steer += (sin - S.steer) * Math.min(1, dt * 7);
  const spd = Math.abs(f); const turn = S.steer * clamp(spd / 2.2, 0, 1) * (V.t0 - V.t1 * Math.min(spd, 24)) * (hb ? 1.7 : 1) * Math.sign(f || 1);
  S.yaw -= turn * dt;
  // converting velocity to new heading: lateral slip grows when turning fast (oversteer)
  const nfx = -Math.sin(S.yaw), nfz = -Math.cos(S.yaw), nrx = Math.cos(S.yaw), nrz = -Math.sin(S.yaw);
  const vx0 = fx * f + rx * lat, vz0 = fz * f + rz * lat; const f2 = vx0 * nfx + vz0 * nfz, l2 = vx0 * nrx + vz0 * nrz;
  S.vx = nfx * (f2 * 0.985 + f * 0.015) + nrx * l2; S.vz = nfz * (f2 * 0.985 + f * 0.015) + nrz * l2;
  S.v = S.vx * nfx + S.vz * nfz; S.slip = S.vx * nrx + S.vz * nrz;
  const stepx = S.vx * dt, stepz = S.vz * dt;
  if (stepx !== 0 || stepz !== 0) {
    const ox = S.x, oz = S.z; const r = tryMove(stepx, stepz);
    if (nearParked(S.x, S.z)) { S.x = ox; S.z = oz; S.vx *= -0.25; S.vz *= -0.25; bumpFx(); }
    else if (r <= 0) { if (r === 0) { S.vx *= -0.2; S.vz *= -0.2; bumpFx(); } else { S.vx *= 0.97; S.vz *= 0.97; } }
    S.dist += Math.hypot(S.x - ox, S.z - oz);
    if (surf !== 1 && Math.hypot(S.vx, S.vz) > 3) dust(S.v);
    if ((Math.abs(S.slip) > 3.2 || hb && Math.abs(S.v) > 6)) { dust(S.v); skid(); if (!S.drifting) { S.drifting = true; toast('드리프트!', 900); } } else S.drifting = false;
    if (surf !== 1 && Math.abs(S.v) > (S.veh === 'atv' ? 5 : 3)) S.bump = Math.max(S.bump, (0.25 + Math.random() * 0.25) * V.bump);
  }
  { // stay on the surface, or fall when it drops away
    const g = E.surf(S.x, S.z, S.y); S.vy -= 14 * dt; const ny = S.y + S.vy * dt; if (ny <= g || ny - g < 0.25 && !S.air) { if (S.air && S.vy < -4) bumpFx(); S.vy = clamp((g - S.y) / dt, -9, 9); S.y = g; S.air = false; } else { S.y = ny; S.air = true; }
    slope(Math.min(1, dt * 9)); S.pitch += (Math.atan(S.grade) - S.pitch) * Math.min(1, dt * 12); S.cp += (S.pitch - S.cp) * Math.min(1, dt * 3.5); }
  S.top = Math.max(S.top, Math.abs(S.v));
  S.phase += S.v * dt * 1.1; S.bump = Math.max(0, S.bump - dt * 3);
  if (S.v > 0.3 && !firstMove) { firstMove = true; setTimeout(() => { if (!standHint) { standHint = true; if (!COARSE) hint('Shift 부스트 · Space 드리프트 · V 시점 전환', 6000); } }, 6000); }
  // look returns
  if (!drag) { S.lookY *= Math.max(0, 1 - dt * 3); S.lookP *= Math.max(0, 1 - dt * 3); }
  // audio
  if (AC && windG) { const atv = S.veh === 'atv', t = AC.currentTime; windG.gain.setTargetAtTime(atv ? clamp(Math.abs(S.v) / 20, 0, 1) * 0.12 : 0, t, 0.05); if (atv) engine(Math.abs(S.v), pedal); else if (eng) eng.gn.gain.setTargetAtTime(0, t, 0.05); ride.update(dt, { veh: S.veh, v: S.v, pedal: !!pedal, surf, push: player ? player.kick : -1 }); }
  // traffic
  moveTraffic(dt); courseTick(dt);
  // stops
  for (let i = 0; i < stops.length; i++) { const s = stops[i]; if (!s.done && (s.x - S.x) ** 2 + (s.z - S.z) ** 2 < 26 * 26) { s.done = true; refreshBeams(); const n = stops.filter(q => q.done).length; showStop(s, n); tone(880, 0.25, 0.2); tone(1320, 0.3, 0.18, 'sine', 0.12); } }
  // docks
  const nowT = performance.now(); tDock -= dt;
  if (tDock <= 0) { tDock = 0.5; near = null; let bd = 1e9; for (const d of docks) { const dd = Math.hypot(d.x - S.x, d.z - S.z); if (dd < bd) { bd = dd; near = d; near.dd = dd; } } if (near && !CO) { dockBeam.position.set(near.x, E.H(near.x, near.z), near.z); $('obj').innerHTML = '<b>정비소 복귀</b> ' + near.n + ' · ' + Math.round(near.dd) + 'm<br>들른 곳 ' + stops.filter(q => q.done).length + ' / ' + stops.length; } }
  if (!CO && near && nowT > dockCool && Math.hypot(near.x - S.x, near.z - S.z) < 9 && S.v < 1.6) {
    state = 'dock'; $('dkt').textContent = near.n + ' 주차 완료'; $('dkp').innerHTML = '달린 거리 <b>' + (S.dist / 1000).toFixed(2) + ' km</b> · 시간 <b>' + Math.floor(S.time / 60) + '분 ' + Math.floor(S.time % 60) + '초</b><br>최고 속도 <b>' + Math.round(S.top * 3.6) + ' km/h</b> · 들른 곳 <b>' + stops.filter(q => q.done).length + ' / ' + stops.length + '</b>'; $('dock').classList.add('on'); tone(660, 0.2, 0.2); tone(990, 0.3, 0.2, 'sine', 0.15);
  }
  lastName -= dt; if (lastName <= 0) { lastName = 0.35; updateStreet(); }
  $('spv').textContent = Math.round(Math.abs(S.v) * 3.6); { const p = Math.round(S.cp * 100), q = (p > 1 ? '▲ 오르막 ' + p + '%' : p < -1 ? '▼ 내리막 ' + -p + '%' : '평지') + ' · 해발 ' + Math.round(S.y) + 'm'; if (q !== S.gt) { S.gt = q; const e = $('gr'); e.textContent = q; e.className = p > 1 ? 'up' : p < -1 ? 'dn' : ''; } } { const r = S.v < -0.25; if (r !== S.rvOn) { S.rvOn = r; $('spu').textContent = r ? 'km/h 후진' : 'km/h'; $('trv').classList.toggle('act', r); $('rvd').classList.toggle('act', r); } }
}
function bumpFx() { if (S.bump < 0.3) { S.bump = 1; thump(); if (navigator.vibrate) navigator.vibrate(40); } }

const angTo = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
let nearPk = [], nearT = 0; const hidPk = new Map();
function parkedNear(dt) { // swap the simple parked cars around the player for the detailed models
  nearT -= dt; if (nearT > 0 || !fleet) return; nearT = 0.4; const R = COARSE ? 45 : 85, now = new Map(); nearPk = [];
  const cx = Math.floor(S.x / TS), cz = Math.floor(S.z / TS);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const q = W.lowCars.get((cx + i) + ',' + (cz + j)); if (!q) continue; q.arr.forEach((t, n) => { const d = (t[0] - S.x) ** 2 + (t[1] - S.z) ** 2; if (d < R * R) nearPk.push([d, t, q, n]); }); }
  nearPk.sort((a, b) => a[0] - b[0]); nearPk.length = Math.min(nearPk.length, COARSE ? 14 : 34); const dirty = new Set();
  for (const p of nearPk) { now.set(p[1], p); if (!hidPk.has(p[1])) { dummy.position.set(0, -900, 0); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(0.001); dummy.updateMatrix(); p[2].im.setMatrixAt(p[3], dummy.matrix); dirty.add(p[2].im); } }
  for (const [t, p] of hidPk) if (!now.has(t)) { dummy.position.set(t[0], t[4], t[1]); dummy.rotation.set(t[5], t[2], 0); dummy.scale.setScalar(1); dummy.updateMatrix(); p[2].im.setMatrixAt(p[3], dummy.matrix); dirty.add(p[2].im); }
  hidPk.clear(); for (const [t, p] of now) hidPk.set(t, p); for (const im of dirty) im.instanceMatrix.needsUpdate = true;
}
function moveTraffic(dt) {
  parkedNear(dt); if (fleet) { fleet.begin(); for (const p of nearPk) { const t = p[1]; fleet.add(RURAL && t[3] % 3 === 0 ? 'truck' : t[3] % 2 ? 'suv' : 'sedan', t[0], t[1], t[2], W.CARC[t[3]], t[4], t[5]); } }
  const vx0 = -Math.sin(S.yaw + S.lookY), vz0 = -Math.cos(S.yaw + S.lookY);
  for (let i = 0; i < CARN; i++) {
    const c = carsS[i]; const far = (c.x - S.x) ** 2 + (c.z - S.z) ** 2 > 420 * 420;
    if (c.ri < 0 || far) { if (place(c, null, null, S.x, S.z, 330, 1, 4, 6)) { c.sp = 7 + Math.random() * 6; c.type = carType(rd[c.ri].w); mover(c, 0, 0); c.x = c.cx; c.z = c.cz; c.yaw = Math.atan2(c.ux, c.uz); c.v = c.sp; if (Math.hypot(c.x - S.x, c.z - S.z) < 40) { c.ri = -1; c.x = 1e5; } } }
    if (c.ri < 0) { dummy.position.set(0, -900, 0); dummy.scale.setScalar(0.001); dummy.updateMatrix(); carMesh.setMatrixAt(i, dummy.matrix); continue; }
    const [hl, hw] = DIM[c.type]; let want = c.sp; const rx = S.x - c.x, rz = S.z - c.z, al = rx * c.ux + rz * c.uz, sd = Math.abs(-rx * c.uz + rz * c.ux);
    if (state !== 'intro' && Math.abs((c.y ?? S.y) - S.y) < 4 && al > 0 && al < hl + 5 + c.v * 1.1 && sd < hw + 0.9) { want = 0; c.wait += dt; if (c.wait > 3.5) { c.wait = -5; tone(420, 0.25, 0.12, 'square'); tone(520, 0.25, 0.1, 'square'); } } else c.wait = Math.max(0, c.wait - dt);
    for (let j = 0; j < i; j++) { const o = carsS[j]; if (o.ri < 0) continue; const ox = o.x - c.x, oz = o.z - c.z; if (Math.abs(ox) > 26 || Math.abs(oz) > 26) continue; const a2 = ox * c.ux + oz * c.uz; if (a2 > 0 && a2 < hl + DIM[o.type][0] + 2.5 + c.v * 0.6 && Math.abs(-ox * c.uz + oz * c.ux) < 1.9) want = Math.min(want, o.v * 0.7); }
    c.v += clamp(want - c.v, -9 * dt, 3 * dt);
    mover(c, dt, c.v); const off = Math.min(rd[c.ri].w / 4, 3.2); const tx = c.cx + (-c.uz) * off, tz = c.cz + (c.ux) * off; const jump = (tx - c.x) ** 2 + (tz - c.z) ** 2 > 64, k = jump ? 1 : Math.min(1, dt * 7); c.x += (tx - c.x) * k; c.z += (tz - c.z) * k; c.yaw = angTo(c.yaw ?? 0, Math.atan2(c.ux, c.uz), jump ? 1 : Math.min(1, dt * 5));
    seat(c, DIM[c.type][0] * 0.6); const d2 = (c.x - S.x) ** 2 + (c.z - S.z) ** 2; let hi = false; if (fleet && d2 < HI * HI) hi = (d2 > 400 && (c.x - S.x) * vx0 + (c.z - S.z) * vz0 < -12) || fleet.add(c.type, c.x, c.z, c.yaw, W.CARC[c.col], c.y, c.pt);
    if (hi) { dummy.position.set(0, -900, 0); dummy.scale.setScalar(0.001); } else { dummy.position.set(c.x, c.y, c.z); dummy.scale.set(c.type === 'bus' ? 1.35 : 1, c.type === 'bus' ? 1.8 : 1, c.type === 'bus' ? 2.4 : 1); } dummy.rotation.set(c.pt, c.yaw, 0); dummy.updateMatrix(); carMesh.setMatrixAt(i, dummy.matrix);
    if (state === 'ride' && d2 < 60 && Math.abs(c.y - S.y) < 4) { const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), px = S.x - c.x, pz = S.z - c.z, la = px * sy + pz * cy, ls = px * cy - pz * sy; const ex = hl + 0.6 - Math.abs(la), ey = hw + 0.45 - Math.abs(ls);
      if (ex > 0 && ey > 0) { const hit = Math.hypot(S.vx, S.vz) + c.v > 2; if (ey < ex) { const q = Math.sign(ls || 1) * ey; tryMove(cy * q, -sy * q); } else { const q = Math.sign(la || 1) * ex; tryMove(sy * q, cy * q); } S.vx *= 0.3; S.vz *= 0.3; c.v *= 0.2; if (hit) { bumpFx(); if (shoutCool <= 0) { shoutCool = 3; shout(pick(['빵빵!', '위험해요!', '어이쿠!'])); } } } }
  }
  if (fleet) fleet.end(); carMesh.instanceMatrix.needsUpdate = true; if (carMesh.instanceColor) carMesh.instanceColor.needsUpdate = true;
  // pedestrians
  shoutCool -= dt;
  for (let i = 0; i < PEDN; i++) {
    const p = pedsS[i]; const far = (p.x - S.x) ** 2 + (p.z - S.z) ** 2 > 190 * 190;
    if (p.ri < 0 || far) { if (place(p, null, null, S.x, S.z, 150, 2, 6, 2)) { mover(p, 0, 0); p.x = p.cx; p.z = p.cz; p.yaw = Math.atan2(p.ux, p.uz); if (Math.hypot(p.x - S.x, p.z - S.z) < 18 && state === 'ride' && p.seen) { p.ri = -1; p.x = 1e5; } p.seen = true; } }
    if (p.ri < 0) { dummy.position.set(0, -900, 0); dummy.scale.setScalar(0.001); dummy.updateMatrix(); pedMesh.setMatrixAt(i, dummy.matrix); walkers && walkers.hide(i); continue; }
    mover(p, dt, p.sp); const off = (rd[p.ri].k >= 6 ? 0.5 : rd[p.ri].w / 2 + 1.5) * p.side * p.dir; const tx = p.cx + (-p.uz) * off, tz = p.cz + (p.ux) * off; const jump = (tx - p.x) ** 2 + (tz - p.z) ** 2 > 36, k = jump ? 1 : Math.min(1, dt * 5); p.x += (tx - p.x) * k; p.z += (tz - p.z) * k; p.yaw = angTo(p.yaw, Math.atan2(p.ux, p.uz), Math.min(1, dt * 4));
    seat(p, 0); const d2 = (p.x - S.x) ** 2 + (p.z - S.z) ** 2;
    if (walkers) { walkers.set(i, p.x, p.z, p.yaw, p.sp, dt, Math.sqrt(d2), p.y); dummy.position.set(0, -900, 0); dummy.scale.setScalar(0.001); } else { p.ph += dt * 6; dummy.position.set(p.x, p.y + Math.abs(Math.sin(p.ph)) * 0.04, p.z); dummy.scale.setScalar(1); }
    dummy.rotation.set(0, p.yaw, 0); dummy.updateMatrix(); pedMesh.setMatrixAt(i, dummy.matrix);
    if (state === 'ride' && d2 < 3.2 * 3.2 && S.v > 2 && shoutCool <= 0) { shoutCool = 4; shout(pick(SHOUTS)); }
  }
  pedMesh.instanceMatrix.needsUpdate = true;
}

/* ================= courses ================= */
let CO = null; const GN = 16; const gvG = new THREE.BufferGeometry(); gvG.setAttribute('position', new THREE.Float32BufferAttribute([-0.9, 0, -0.5, 0, 0, 0.7, 0, 0, 0.1, -0.9, 0, -1.1, 0.9, 0, -0.5, 0.9, 0, -1.1], 3)); gvG.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 4, 5, 2]);
const guide = new THREE.InstancedMesh(gvG, new THREE.MeshBasicMaterial({ color: '#27a8ff', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), GN); guide.frustumCulled = false; guide.count = 0; scene.add(guide);
const cpBeam = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 70, 20, 1, true).translate(0, 35, 0), new THREE.MeshBasicMaterial({ color: '#27a8ff', transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide })); cpBeam.visible = false; scene.add(cpBeam);
const mmss = t => Math.floor(t / 60) + '분 ' + String(Math.floor(t % 60)).padStart(2, '0') + '초'; const km = m => m >= 1000 ? (m / 1000).toFixed(1) + 'km' : Math.round(m) + 'm';
for (const c of COURSES) { c.cum = [0]; for (let i = 1; i < c.p.length / 2; i++) c.cum.push(c.cum[i - 1] + Math.hypot(c.p[i * 2] - c.p[i * 2 - 2], c.p[i * 2 + 1] - c.p[i * 2 - 1])); }
const atS = (c, s) => { let a = 0, b = c.cum.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (c.cum[m] <= s) a = m; else b = m; } const l = c.cum[b] - c.cum[a] || 1, t = clamp((s - c.cum[a]) / l, 0, 1), x0 = c.p[a * 2], z0 = c.p[a * 2 + 1], dx = c.p[b * 2] - x0, dz = c.p[b * 2 + 1] - z0; return [x0 + dx * t, z0 + dz * t, Math.atan2(dx, dz)]; };
const bestKey = (i) => 'atv.best2.' + MAPID + '.' + i + '.' + S.veh;
function startCourse(i, move = true) {
  const c = COURSES[i]; if (!c) { CO = null; guide.count = 0; cpBeam.visible = false; crUI(); return; }
  CO = { i, c, next: 1, t: 0, s: 0, rem: 0, off: 0, tk: 0 }; if (move) { const q = atS(c, 1), q2 = atS(c, 9); S.x = q[0]; S.z = q[1]; S.yaw = Math.atan2(-(q2[0] - q[0]), -(q2[1] - q[1])); S.cy = S.yaw; S.v = S.vx = S.vz = 0; S.boost = 1; land(); satUpdate(); GND.tick(250); for (const k of [...carsS, ...pedsS]) { k.ri = -1; k.x = 1e5; } } courseTick(0); crUI();
}
function courseTick(dt) {
  if (!CO) return; const c = CO.c, cp = c.c[CO.next], a = c.c[CO.next - 1].i, b = cp.i; CO.t += dt; CO.tk -= dt; if (CO.tk > 0) return; CO.tk = 0.2;
  let best = 1e18; for (let i = a; i < b; i++) { const q = distSeg(S.x, S.z, [c.p[i * 2], c.p[i * 2 + 1], c.p[i * 2 + 2], c.p[i * 2 + 3]]); const w = q[0] + (Math.abs(c.cum[i] - CO.s) > 400 ? 6 : 0); if (w < best) { best = w; CO.s = c.cum[i] + q[3] * (c.cum[i + 1] - c.cum[i]); CO.off = q[0]; } }
  CO.rem = c.cum[b] - CO.s; cpBeam.visible = true; cpBeam.position.set(cp.x, E.H(cp.x, cp.z), cp.z);
  let n = 0; dummy.scale.setScalar(1); const e = c.cum[c.cum.length - 1]; let gy = S.y; for (let s = Math.ceil((CO.s + 7) / 9) * 9; n < GN && s < e; s += 9) { const q = atS(c, s); const w = Math.sin(q[2]), v = Math.cos(q[2]), g1 = E.surf(q[0] + w, q[1] + v, gy), g0 = E.surf(q[0] - w, q[1] - v, gy); gy = (g0 + g1) / 2; dummy.position.set(q[0], gy + 0.2, q[1]); dummy.rotation.set(-Math.atan((g1 - g0) / 2), q[2], 0); dummy.updateMatrix(); guide.setMatrixAt(n++, dummy.matrix); } guide.count = n; guide.instanceMatrix.needsUpdate = true;
  $('obj').innerHTML = '<b>다음 ' + cp.n + '</b> · ' + km(CO.rem + (CO.off > 40 ? CO.off : 0)) + '<br>' + c.n + ' ' + (CO.next) + ' / ' + (c.c.length - 1) + ' · ' + mmss(CO.t);
  if (Math.hypot(cp.x - S.x, cp.z - S.z) < 24 || (CO.rem < 12 && CO.off < 20)) {
    if (CO.next < c.c.length - 1) { CO.next++; CO.tk = 0; S.boost = 1; toast(cp.n + ' 도착! 다음은 ' + c.c[CO.next].n, 3200); tone(660, 0.18, 0.2); tone(880, 0.18, 0.2, 'sine', 0.12); tone(1100, 0.3, 0.2, 'sine', 0.24); }
    else { const k = bestKey(CO.i), pb = +localStorage.getItem(k) || 0, rec = !CO.moved && (!pb || CO.t < pb); if (rec) localStorage.setItem(k, CO.t.toFixed(1)); state = 'dock'; $('dkt').textContent = c.n + ' 완주!'; $('dkp').innerHTML = VEHS[S.veh].n + ' · ' + km(c.len) + '<br>기록 <b>' + mmss(CO.t) + '</b>' + (rec ? ' <b>최고 기록!</b>' : CO.moved ? ' · 지도로 이동해서 기록 제외' : ' · 최고 ' + mmss(pb)) + '<br>최고 속도 <b>' + Math.round(S.top * 3.6) + ' km/h</b>'; $('dock').classList.add('on'); tone(660, 0.2, 0.2); tone(990, 0.4, 0.2, 'sine', 0.15); startCourse(-1); }
  }
}
function crUI() { const el = $('crsel'); el.innerHTML = ''; [...COURSES, null].forEach((c, i) => { const b = document.createElement('button'); const t = document.createElement('b'), s = document.createElement('small'); t.textContent = c ? c.n : '자유 주행'; const pb = c && +localStorage.getItem(bestKey(i)); s.textContent = c ? c.c.map(q => q.n).join(' → ') + ' · ' + km(c.len) + (c.up ? ' · 오르막 ' + c.up + 'm' : '') + (pb ? ' · 최고 ' + mmss(pb) : '') : '정해진 길 없이 마음대로 달리기'; b.append(t, s); if (c ? CO && CO.i === i : !CO) b.classList.add('on'); b.onclick = () => { if (c) { startCourse(i); setState('ride'); toast(c.n + ' 출발! ' + c.c[0].n); } else { startCourse(-1); setState('ride'); toast('자유 주행'); } }; el.appendChild(b); }); }

/* ================= camera + intro ================= */
const gp = new THREE.Vector3(), gq = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
function gamePose() {
  const bob = Math.sin(S.phase * 2.2) * 0.012 * clamp(S.v / 3, 0, 1) * (S.stand ? 2.2 : 1); const sway = Math.sin(S.phase * 1.1) * 0.012 * clamp(S.v / 3, 0, 1);
  const hgt = VEHS[S.veh].hgt + (S.stand ? 0.1 : 0) + bob - S.bump * 0.05; gp.set(S.x + Math.cos(S.yaw) * sway, S.y + 0.05 + hgt, S.z - Math.sin(S.yaw) * sway);
  if (S.view === 0 && state !== 'intro') { const a = S.cy + S.lookY; const q = S.veh === 'atv' ? [5, 2.55] : S.veh === 'bike' ? [4.3, 2.25] : [4, 2.2]; const px = S.x + Math.sin(a) * q[0], pz = S.z + Math.cos(a) * q[0], cl = S.cp * Math.cos(a - S.yaw); gp.set(px, Math.max(S.y + q[1] - S.lookP * 2 - Math.tan(cl) * q[0] * 0.85, E.surf(px, pz, S.y) + 1), pz); eu.set(-0.2 + S.lookP * 0.6 + cl * 0.72, a, 0); gq.setFromEuler(eu); return; }
  eu.set(S.lookP - S.bump * 0.03 + S.cp * 0.72 * Math.cos(S.lookY), S.yaw + S.lookY, -S.steer * clamp(S.v / 8, 0, 1) * 0.07 + sway * 0.3 + S.roll * 0.5); gq.setFromEuler(eu);
}
const introA = new THREE.Vector3(), introQ = new THREE.Quaternion(), mtx = new THREE.Matrix4(); let introT = 0; const INTRO = 9;
function startIntro() {
  gamePose(); const fwd = new THREE.Vector3(-Math.sin(S.yaw), 0, -Math.cos(S.yaw));
  introA.set(S.x - fwd.x * 260 + 90, 0, S.z - fwd.z * 260 - 120); introA.y = Math.max(S.y + 250, E.H(introA.x, introA.z) + 120); mtx.lookAt(introA, new THREE.Vector3(S.x + fwd.x * 120, S.y, S.z + fwd.z * 120), new THREE.Vector3(0, 1, 0)); introQ.setFromRotationMatrix(mtx);
  state = 'intro'; introT = 0; $('intro').classList.add('on'); $('load').style.opacity = 0; setTimeout(() => $('load').style.display = 'none', 600);
}
function skipIntro() { if (state !== 'intro') return; introT = INTRO; }
function endIntro() { keepAwake(); $('intro').classList.remove('on'); setState('ride'); hint(COARSE ? '왼쪽 버튼으로 방향, 오른쪽 노란 버튼으로 가속' : 'W 가속 · A / D 핸들 · S 브레이크 · R 후진 · C 탈것 · M 지도 · V 시점', 8000); audioInit(); }

let last = performance.now(), fpsAcc = 0, fpsN = 0, adapt = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  fpsAcc += dt; fpsN++; if (fpsAcc > 2) { const fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; if (fps < 24 && SHADOW && PR <= 0.9) { SHADOW = false; toast('성능을 위해 그림자를 껐어요'); } if (fps < 28 && PR > 0.7) { PR = Math.max(0.7, PR - 0.2); renderer.setPixelRatio(PR); resize(); } else if (fps > 58 && PR < Math.min(devicePixelRatio || 1, 1.5) - 0.05 && ++adapt > 2) { PR = Math.min(Math.min(devicePixelRatio || 1, 1.5), PR + 0.1); renderer.setPixelRatio(PR); resize(); adapt = 0; } }
  if (state === 'ride') update(dt); else if (ride) { ride.hush(); windG.gain.setTargetAtTime(0, AC.currentTime, 0.1); if (eng) eng.gn.gain.setTargetAtTime(0, AC.currentTime, 0.1); }
  else if (state === 'intro') { introT += dt; moveTraffic(dt); if (introT >= INTRO) endIntro(); }
  applyTod(dt); satTimer -= dt; if (satTimer <= 0) { satTimer = 0.6; satUpdate(); } GND.tick(COARSE ? 4 : 6);
  gamePose();
  if (state === 'intro') { const t = ease(clamp(introT / INTRO, 0, 1)); cam.position.lerpVectors(introA, gp, t); cam.quaternion.slerpQuaternions(introQ, gq, t); $('intro').style.opacity = String(1 - clamp((introT - 5.5) / 2, 0, 1)); }
  else { cam.position.copy(gp); cam.quaternion.copy(gq); }
  sky.position.copy(cam.position); LB.world(S, cam, innerWidth, innerHeight, dt, state === 'ride');
  dockBeam.visible = state !== 'intro' && !!near && !CO;
  drawDisp(Math.abs(S.v) * 3.6); S.cy = angTo(S.cy, S.yaw, Math.min(1, dt * 5));
  const fp = S.view === 1 && state !== 'intro'; if (player) player.update(S, state === 'ride' || state === 'intro' ? dt : 0, !!(K.KeyW || K.ArrowUp || T.p), fp); dustTick(dt);
  bikeCam.rotation.order = 'YXZ'; bikeCam.rotation.set(S.lookP, S.lookY, 0); bikeCam.position.set(0, S.bump * -0.01, 0);
  if (state === 'ride' || state === 'pause' || state === 'map' || state === 'dock') { drawMini(dt); }
  renderer.clear(); renderer.render(scene, cam); if (fp && player) { renderer.clearDepth(); renderer.render(bikeScene, bikeCam); }
  if (photoReq) { photoReq = false; const pc = document.createElement('canvas'); pc.width = canvas.width; pc.height = canvas.height; const px = pc.getContext('2d'); px.drawImage(canvas, 0, 0); LB.stamp(px, canvas.width / innerWidth); px.textAlign = 'right'; px.font = '500 ' + 11 * canvas.width / innerWidth + 'px system-ui'; px.fillStyle = '#fff'; px.fillText(credit.textContent, pc.width - 10, pc.height - 10); if (APP && APP.savePhoto) { APP.savePhoto(pc.toDataURL('image/jpeg', 0.93).split(',')[1]); } else pc.toBlob(b => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'atv-' + MAPID + '-' + Date.now() + '.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }); }
}
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < 0.9 ? 78 : 68; cam.updateProjectionMatrix(); bikeCam.aspect = cam.aspect; bikeCam.fov = cam.fov; bikeCam.updateProjectionMatrix();
  const mm = mmc.clientWidth || 132; mmc.width = mmc.height = Math.round(mm * Math.min(devicePixelRatio || 1, 2)); if (state === 'map') drawBig();
}
addEventListener('resize', resize); resize();
/* ================= pause menu ================= */
const mis = [...document.querySelectorAll('#pm .mi')]; let miI = 0; const pns = [...document.querySelectorAll('#pp .pn')];
const selMi = i => { miI = (i + mis.length) % mis.length; mis.forEach((m, k) => m.classList.toggle('sel', k === miI)); mis[miI].focus({ preventScroll: true }); };
const showPn = id => { pns.forEach(p => p.classList.toggle('on', p.id === id)); };
function refreshFinds() { const done = stops.filter(s => s.done); $('pfc').textContent = done.length + ' / ' + stops.length; $('finds').innerHTML = done.length ? '' : '<div><span>아직 들른 곳이 없어요</span></div>'; for (const s of done) { const d = document.createElement('div'); const a = document.createElement('span'); a.textContent = s.title; const b = document.createElement('small'); b.textContent = s.n + ' · ' + (TYPE_KR[s.t] || ''); d.append(a, b); $('finds').appendChild(d); } }
mis.forEach((m, i) => { m.addEventListener('mouseenter', () => selMi(i)); if (m.dataset.p) m.addEventListener('click', () => { selMi(i); showPn(m.dataset.p); if (m.dataset.p === 'pf') refreshFinds(); }); });
$('pmap').addEventListener('click', () => setState('map'));
let photoReq = false; $('pphoto').addEventListener('click', () => { setState('ride'); toast('사진 촬영!', 900); setTimeout(() => { photoReq = true; }, 120); });
$('btod').addEventListener('click', () => { cycleTod(); $('btod').textContent = '시간대: ' + TOD[todI].n; });
$('bsnd2').addEventListener('click', () => { muted = !muted; if (AC) muted ? AC.suspend() : AC.resume(); $('bsnd2').textContent = '소리: ' + (muted ? '끔' : '켬'); audioInit(); });
$('bshd').addEventListener('click', () => { SHADOW = !SHADOW; $('bshd').textContent = '그림자: ' + (SHADOW ? '켬' : '끔'); });
addEventListener('keydown', e => { if (state !== 'pause') return; if (e.code === 'ArrowDown') { selMi(miI + 1); e.preventDefault(); } else if (e.code === 'ArrowUp') { selMi(miI - 1); e.preventDefault(); } else if (e.code === 'Enter' && !(document.activeElement && document.activeElement.closest('#pp'))) { mis[miI].click(); e.preventDefault(); } });
const _ss = setState; setState = function (s) { _ss(s); if (s === 'pause') { crUI(); showPn(''); selMi(0); refreshFinds(); } }; 
const mt0 = performance.now(); let MG = null; modelsP.then(m => { MG = m; }); while (!MG && performance.now() - mt0 < 25000) { setLoad(0.6 + 0.38 * mdN / MODELS.length, '사람과 차를 부르는 중…'); await new Promise(r => setTimeout(r, 80)); }
/* paint shop in the settings: a live preview that exists only while the settings are open */
let PG = null, shop = null, shopV = 'atv';
const shopDraw = () => {
  document.querySelectorAll('#pcv button').forEach(b => { const on = b.dataset.v === shopV; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  const cur = paintOf(shopV); $('pcn').textContent = cur.n; const box = $('pcs'), f = box.contains(document.activeElement); box.innerHTML = '';
  for (const p of PAINT[shopV]) { const b = document.createElement('button'), on = p === cur; b.type = 'button'; b.dataset.k = p.k; b.style.setProperty('--sw', swatch(shopV, p)); b.setAttribute('aria-label', p.n); b.title = p.n; b.setAttribute('aria-pressed', on); if (on) b.classList.add('on'); b.onclick = () => { setPaint(shopV, p.k); if (PG && PG[shopV]) applyPaint(PG[shopV].scene, shopV); if (shop) shop.paint(shopV); shopDraw(); }; box.append(b); if (on && f) b.focus({ preventScroll: true }); }
};
document.querySelectorAll('#pcv button').forEach(b => { b.onclick = () => { if (shopV === b.dataset.v) return; shopV = b.dataset.v; if (shop) shop.set(shopV); shopDraw(); }; });
const shopSync = () => {
  const on = state === 'pause' && $('ps').classList.contains('on'); if (on === !!shop) return;
  if (!on) { shop.dispose(); shop = null; $('pcb').innerHTML = ''; return; }
  shopV = S.veh === 'bike' ? 'bike' : 'atv'; shopDraw(); const c = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true'); $('pcb').append(c);
  try { shop = new Stage(c, $('pcb'), shopV, '?v=20261228c', matchMedia('(prefers-reduced-motion:reduce)').matches); } catch (e) { c.remove(); }
};
new MutationObserver(shopSync).observe($('ps'), { attributes: true, attributeFilter: ['class'] }); new MutationObserver(shopSync).observe($('pause'), { attributes: true, attributeFilter: ['class'] });
const wireModels = G => { const cars = {}; for (const k of ['sedan', 'suv', 'truck', 'bus']) if (G[k]) cars[k] = G[k]; if (cars.sedan && cars.suv && cars.truck && cars.bus) fleet = new Fleet(scene, cars, ENV, 60); const pl = []; for (let i = 0; i < 8; i++) if (G['ped' + i]) pl.push({ g: G['ped' + i], i }); if (pl.length) walkers = new Walkers(scene, pl, PEDN); for (const v of ['atv', 'bike']) if (G[v]) applyPaint(G[v].scene, v); PG = G; player = new Player(scene, bikeScene, G, ENV, dtex); };
if (MG) wireModels(MG); else modelsP.then(wireModels);
{ const q = QS.get('course'); startCourse(q === 'free' ? -1 : clamp(parseInt(q || '0', 10) || 0, 0, COURSES.length - 1)); }
setLoad(1, '출발 준비 완료'); window.__misa = { E, GND, land, step: update, LB, startCourse, get CO() { return CO; }, get state() { return state; }, K, cam, scene, bikeScene, carsS, pedsS, COURSES, get player() { return player; }, get fleet() { return fleet; }, blocked, S, stops, docks, segs, terr, setState, W, renderer, D };
await new Promise(r => setTimeout(r, 200));
refreshBeams(); satUpdate(); GND.tick(3000); startIntro(); requestAnimationFrame(frame);
