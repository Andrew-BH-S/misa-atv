import * as THREE from './three.module.min.js';
import { buildWorld, pip, makePedGeo, TS } from './world.js';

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
const QS = new URLSearchParams(location.search); const MAPID = ['misa', 'gwanggyo', 'hapcheon', 'dam', 'jinju'].includes(QS.get('map')) ? QS.get('map') : (localStorage.getItem('atv.map') || 'misa');
const MAPINFO = { misa: ['미사 ATV', '하남시 미사강변도시 · 한강 · 조정경기장', 'data.json'], gwanggyo: ['광교 ATV', '수원 광교신도시 · 아주대 · 삼성전자 디지털시티', 'data_gwanggyo.json'], hapcheon: ['합천 ATV', '합천군 합천읍 · 율곡면 · 초계면', 'data_hapcheon.json'], dam: ['합천댐 ATV', '합천댐 · 합천호 일대', 'data_dam.json'], jinju: ['진주 ATV', '진주시 이현동 · 진주성 · 남강 · 시청', 'data_jinju.json'] };
localStorage.setItem('atv.map', MAPID);
const D = await (await fetch(MAPINFO[MAPID][2])).json();
document.title = MAPINFO[MAPID][0] + ' - 사륜 오토바이 라이딩'; document.querySelector('#intro h1').textContent = MAPINFO[MAPID][0]; document.querySelector('#intro p').textContent = MAPINFO[MAPID][1]; document.querySelector('#load b').textContent = MAPINFO[MAPID][0];
const RURAL = MAPID === 'hapcheon' || MAPID === 'dam';
if (RURAL) { let sd2 = 77; const r2 = () => { sd2 = (sd2 * 1664525 + 1013904223) >>> 0; return sd2 / 4294967296; }; const labs = (D.labels || []).concat(D.pois.map(p => ({ x: p.x, z: p.z })));
  for (const r of D.roads) { if (r.k < 3 || r.k > 5 || r.w < 3) continue; const p = r.p; let acc = 0, nx2 = 10 + r2() * 20; for (let i = 0; i < p.length / 2 - 1; i++) { const x0 = p[i * 2], z0 = p[i * 2 + 1], dx = p[i * 2 + 2] - x0, dz = p[i * 2 + 3] - z0, l = Math.hypot(dx, dz); if (l < 1) continue; const ux = dx / l, uz = dz / l;
      for (let s = 0; s < l; s += 6) { acc += 6; if (acc < nx2) continue; nx2 = acc + 16 + r2() * 28; const px = x0 + ux * s, pz = z0 + uz * s; let ok = false; for (const q of labs) if ((q.x - px) ** 2 + (q.z - pz) ** 2 < 420 * 420) { ok = true; break; } if (!ok || r2() < 0.35) continue;
        const sd = r2() < 0.5 ? 1 : -1, off = r.w / 2 + 6 + r2() * 5, cx = px - uz * off * sd, cz = pz + ux * off * sd; const bw = 5 + r2() * 4, bl = 7 + r2() * 5, h = 3.6 + r2() * 2.2; const a = Math.atan2(ux, uz), ca = Math.cos(a), sa = Math.sin(a);
        const c4 = [[-bw / 2, -bl / 2], [bw / 2, -bl / 2], [bw / 2, bl / 2], [-bw / 2, bl / 2]].map(([u, v]) => [cx + u * ca + v * sa, cz - u * sa + v * ca]); D.blds.push({ h, c: (r2() * 6) | 0, t: 0, p: c4.flat() }); } } } }
setLoad(0.15, '거리를 짓는 중…');
await new Promise(r => setTimeout(r, 30));

const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.autoClear = false; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25; renderer.outputColorSpace = THREE.SRGBColorSpace;
const COARSE = matchMedia('(pointer:coarse)').matches; let SHADOW = true; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
let PR = Math.min(devicePixelRatio || 1, COARSE ? 1.25 : 1.5);
renderer.setPixelRatio(PR);
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(68, 1, 0.5, 2400); cam.rotation.order = 'YXZ';
const bikeScene = new THREE.Scene(); const bikeCam = new THREE.PerspectiveCamera(68, 1, 0.02, 10);
scene.fog = new THREE.Fog('#cfe3f2', 140, 950);

const hemi = new THREE.HemisphereLight('#dfeaff', '#8a8f78', 0.9); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3dc', 2.2); scene.add(sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(COARSE ? 1024 : 2048, COARSE ? 1024 : 2048); { const sc = sun.shadow.camera; const R = COARSE ? 70 : 95; sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 10; sc.far = 520; } sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
const bHemi = new THREE.HemisphereLight('#ffffff', '#778', 1.2); const bSun = new THREE.DirectionalLight('#fff', 1.6); bSun.position.set(0.4, 1, 0.5); bikeScene.add(bHemi, bSun);
const head = new THREE.SpotLight('#fff6d8', 0, 70, 0.5, 0.5, 1.2); head.position.set(0, 0, 0); cam.add(head); head.target.position.set(0, -0.3, -10); cam.add(head.target); scene.add(cam);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#b3bf8f' })); ground.receiveShadow = true;
ground.position.y = -0.02; scene.add(ground);
ground.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 gW;').replace('#include <begin_vertex>', '#include <begin_vertex>\ngW = (modelMatrix * vec4(position, 1.)).xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 gW;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat nn = sin(gW.x * .011) * sin(gW.y * .013) * .5 + sin(gW.x * .041 + gW.y * .023) * .3 + sin(gW.x * .13 - gW.y * .09) * .2; diffuseColor.rgb *= vec3(.92 + nn * .12, .95 + nn * .1, .9 + nn * .08);'); };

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

const hillL = []; let hills = new THREE.Group(); scene.add(hills);
{ const seg = 200; const hr = (a, k) => Math.sin(a * 3 + k) * .45 + Math.sin(a * 7 + k * 2.3) * .3 + Math.sin(a * 17 + k * .7) * .15 + Math.sin(a * 41 + k * 1.9) * .1;
  const amp = (MAPID === 'hapcheon' || MAPID === 'dam') ? 620 : MAPID === 'gwanggyo' ? 300 : 140;
  [[1900, 1.0, 0.0, 1.3, 0.62], [1700, 0.8, 0.0, 4.1, 0.45], [1500, 0.55, 0.0, 7.7, 0.3]].forEach(([R, am, z0, k, mixf], li) => {
    const pos = [], idx = []; for (let r = 0; r <= 1; r++) for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; const hh = r ? Math.max(6, (0.5 + hr(a, k)) * amp * am) : -12; pos.push(Math.cos(a) * R, hh, Math.sin(a) * R); }
    for (let i = 0; i < seg; i++) { const a = i, b = i + 1, c = i + seg + 1, d = i + seg + 2; idx.push(a, b, c, b, d, c); }
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hg.setIndex(idx); const mt = new THREE.MeshBasicMaterial({ color: '#557a63', fog: false, side: THREE.DoubleSide }); const m = new THREE.Mesh(hg, mt); m.renderOrder = -9 + li; hills.add(m); hillL.push({ mt, mixf }); }); }
const W = buildWorld(D, scene, p => setLoad(0.15 + p * 0.6));
W.texGrass.repeat.set(4000, 4000); ground.material.map = W.texGrass; ground.material.needsUpdate = true;
setLoad(0.8, '거리를 지키는 중…');
await new Promise(r => setTimeout(r, 30));

/* ================= satellite ground (V-World WMTS, runtime only, never stored) ================= */
const VKEY = '2DD9C1E1-C799-4DF0-9B53-A19FE43C1511'; let SAT = localStorage.getItem('atv.sat') !== '0';
const LAT0 = D.o[0], LON0 = D.o[1]; const KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KZ = 110574;
const tl = new THREE.TextureLoader(); tl.setCrossOrigin('anonymous'); const satG = new THREE.Group(); scene.add(satG); const satT = new Map(); const maxAn = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const lon2x = lo => (lo - LON0) * KX, lat2z = la => -(la - LAT0) * KZ; const tx2lon = (x, z) => x / 2 ** z * 360 - 180; const ty2lat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / 2 ** z; return 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); };
function satTile(z, tx, ty, yy) { const k = z + '/' + tx + '/' + ty; if (satT.has(k)) return; const x0 = lon2x(tx2lon(tx, z)), x1 = lon2x(tx2lon(tx + 1, z)), z0 = lat2z(ty2lat(ty, z)), z1 = lat2z(ty2lat(ty + 1, z));
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([x0, yy, z0, x1, yy, z0, x0, yy, z1, x1, yy, z1], 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2)); geo.setIndex([0, 2, 1, 1, 2, 3]);
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: '#ffffff' })); m.receiveShadow = true; m.renderOrder = -5; m.visible = false; m.frustumCulled = true; m.userData = { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, z }; satG.add(m); satT.set(k, m);
  tl.load('https://api.vworld.kr/req/wmts/1.0.0/' + VKEY + '/Satellite/' + z + '/' + ty + '/' + tx + '.jpeg', t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAn; t.generateMipmaps = true; m.material.map = t; m.material.needsUpdate = true; m.visible = SAT; }, undefined, () => { satG.remove(m); geo.dispose(); }); }
let satTimer = 0;
function satUpdate() { if (!SAT) return; const lo = LON0 + S.x / KX, la = LAT0 - S.z / KZ;
  for (const [z, r, yy] of [[16, 3, 0.004], [18, 3, 0.009]]) { const n = 2 ** z; const cx = Math.floor((lo + 180) / 360 * n), cy = Math.floor((1 - Math.log(Math.tan(la * Math.PI / 180) + 1 / Math.cos(la * Math.PI / 180)) / Math.PI) / 2 * n); for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) satTile(z, cx + i, cy + j, yy); }
  for (const [k, m] of satT) { const d = Math.hypot(m.userData.cx - S.x, m.userData.cz - S.z); if (d > (m.userData.z === 18 ? 520 : 2600)) { satG.remove(m); m.geometry.dispose(); if (m.material.map) m.material.map.dispose(); m.material.dispose(); satT.delete(k); } } }
function applySat() { satG.visible = SAT; for (const c of W.root.children) { const L = c.userData && c.userData.L; if (L === 'cover' || L === 'water') c.visible = !SAT; if (L === 'road' || L === 'side') { c.material.opacity = 1; } } for (const m of satT.values()) if (m.material.map) m.visible = SAT; }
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
function terr(x, z) { if (blocked(x, z)) return 0; const n = nearest(x, z); if (n && n.d <= 0) return 1; return inGrass(x, z) ? 2 : 3; }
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
const dummy = new THREE.Object3D();
function refreshBeams() { stops.forEach((s, i) => { dummy.position.set(s.x, 0, s.z); dummy.scale.setScalar(s.done ? 0.0001 : 1); dummy.updateMatrix(); beams.setMatrixAt(i, dummy.matrix); }); beams.instanceMatrix.needsUpdate = true; }
refreshBeams();
const dockGeo = new THREE.BoxGeometry(0.7, 1.4, 0.7).translate(0, 0.7, 0);
const dockMesh = new THREE.InstancedMesh(dockGeo, new THREE.MeshLambertMaterial({ color: '#2f7be0' }), Math.max(1, docks.length)); dockMesh.frustumCulled = false; scene.add(dockMesh);
docks.forEach((d, i) => { dummy.position.set(d.x + 1.8, 0, d.z); dummy.scale.setScalar(1); dummy.updateMatrix(); dockMesh.setMatrixAt(i, dummy.matrix); });
const dockBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 50, 10, 1, true).translate(0, 25, 0), new THREE.MeshBasicMaterial({ color: '#4aa3ff', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })); scene.add(dockBeam);

/* ================= traffic + pedestrians ================= */
const CARN = 48, PEDN = 36;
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
function mover(o, dt, sp) {
  const p = rd[o.ri].p; const n = p.length / 2; let rem = sp * dt * o.dir;
  let guard = 0;
  while (guard++ < 8) {
    const x0 = p[o.vi * 2], z0 = p[o.vi * 2 + 1], x1 = p[o.vi * 2 + 2], z1 = p[o.vi * 2 + 3]; const len = Math.hypot(x1 - x0, z1 - z0) || 0.001;
    o.s += rem; rem = 0;
    if (o.s > len) { if (o.vi < n - 2) { o.s -= len; o.vi++; } else { o.s = len; o.dir = -1; } }
    else if (o.s < 0) { if (o.vi > 0) { o.vi--; const l2 = Math.hypot(p[o.vi * 2 + 2] - p[o.vi * 2], p[o.vi * 2 + 3] - p[o.vi * 2 + 1]) || 0.001; o.s += l2; } else { o.s = 0; o.dir = 1; } }
    else break;
  }
  const x0 = p[o.vi * 2], z0 = p[o.vi * 2 + 1], x1 = p[o.vi * 2 + 2], z1 = p[o.vi * 2 + 3]; const len = Math.hypot(x1 - x0, z1 - z0) || 0.001; const ux = (x1 - x0) / len * o.dir, uz = (z1 - z0) / len * o.dir;
  o.ux = ux; o.uz = uz; const t = clamp(o.s / len, 0, 1); o.cx = x0 + (x1 - x0) * t; o.cz = z0 + (z1 - z0) * t;
}
for (let i = 0; i < CARN; i++) { carsS.push({ ri: -1, vi: 0, s: 0, dir: 1, sp: 6 + Math.random() * 5, off: 0, x: 1e5, z: 1e5, col: i % 8 }); tmpC.set(W.CARC[i % 8]); carMesh.setColorAt(i, tmpC); }
for (let i = 0; i < PEDN; i++) { pedsS.push({ ri: -1, vi: 0, s: 0, dir: 1, sp: 1.1 + Math.random() * 0.5, side: Math.random() < 0.5 ? 1 : -1, x: 1e5, z: 1e5, ph: Math.random() * 6 }); tmpC.set(JACK[i % 8]); pedMesh.setColorAt(i, tmpC); }

/* ================= player + bike model ================= */
const VEHS = {
  atv: { n: 'ATV', v: 76 / 3.6, vb: 90 / 3.6, c3: 12, c2: 15, a: 8.5, ab: 12, d0: 0.5, d1: 0.006, br: 16, rev: 4, g1: 6.5, g2: 3.6, g3: 2.6, ghb: 0.9, t0: 1.9, t1: 0.05, hgt: 1.45, bump: 1 },
  bike: { n: '자전거', v: 40 / 3.6, vb: 50 / 3.6, c3: 6.5, c2: 8.5, a: 3.6, ab: 5.5, d0: 0.25, d1: 0.006, br: 8.5, rev: 1.2, g1: 8, g2: 5.5, g3: 4.2, ghb: 2.2, t0: 1.6, t1: 0.11, hgt: 1.62, bump: 0.35 } };
let VK2 = QS.get('veh') || localStorage.getItem('atv.veh') || 'atv'; if (!VEHS[VK2]) VK2 = 'atv';
const S = { veh: VK2, vx: 0, vz: 0, slip: 0, drifting: false, boost: 1, surf: 1, view: 1, x: 0, z: 0, yaw: 0, v: 0, steer: 0, stand: false, dist: 0, top: 0, time: 0, bump: 0, lookY: 0, lookP: 0, phase: 0 };
const stLL = D.startLL ? snap(lon2x(D.startLL[1]), lat2z(D.startLL[0]), 40) : null;
const st0 = stLL && stLL.id >= 0 ? { x: stLL.x, z: stLL.z, t: 'x', n: D.startLL[2], done: true } : stops.find(s => D.start && s.n.includes(D.start)) || stops.find(s => s.t === 'station') || stops.slice().sort((a, b) => (a.x * a.x + a.z * a.z) - (b.x * b.x + b.z * b.z))[0] || { x: 0, z: 0, t: 'x', n: '', done: true };
{ const sp = snap(st0.x, st0.z, 4); const sg = segs[sp.id]; const fx = sg[2] - sg[0], fz = sg[3] - sg[1]; S.x = sp.x; S.z = sp.z; S.yaw = Math.atan2(-fx, -fz); }
stops.forEach(s => { if (s === st0 || Math.hypot(s.x - st0.x, s.z - st0.z) < 30) { s.done = true; } }); refreshBeams();
S.startX = S.x; S.startZ = S.z;

const mk = (g, m, parent, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); parent.add(o); return o; };
const M = { frame: new THREE.MeshStandardMaterial({ color: '#2d333b', roughness: 0.5, metalness: 0.6 }), grip: new THREE.MeshStandardMaterial({ color: '#15181c', roughness: 0.9 }), skin: new THREE.MeshStandardMaterial({ color: '#d9b08c', roughness: 0.8 }), glove: new THREE.MeshStandardMaterial({ color: '#3a342e', roughness: 0.9 }), blue: new THREE.MeshStandardMaterial({ color: '#2f7be0', roughness: 0.5 }) };
const bikeRoot = new THREE.Group(); bikeScene.add(bikeRoot);
const steerG = new THREE.Group(); bikeRoot.add(steerG); steerG.position.set(0, 0, 0);
mk(new THREE.CylinderGeometry(0.012, 0.012, 0.64, 8).rotateZ(Math.PI / 2), M.frame, steerG, 0, -0.42, -0.55);
for (const sx of [-1, 1]) { mk(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 8).rotateZ(Math.PI / 2), M.grip, steerG, sx * 0.3, -0.42, -0.55); mk(new THREE.BoxGeometry(0.1, 0.06, 0.13), M.glove, steerG, sx * 0.275, -0.41, -0.55); const fa = mk(new THREE.CylinderGeometry(0.04, 0.05, 0.5, 8), M.skin, steerG, sx * 0.3, -0.58, -0.32); fa.rotation.x = -1.0; }
mk(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 8).rotateX(0.6), M.frame, steerG, 0, -0.6, -0.65);


const fw = new THREE.Group(); steerG.add(fw);
const atvCock = new THREE.Group(); steerG.add(atvCock); const bikeCock = new THREE.Group(); steerG.add(bikeCock);
for (const sx of [-1, 1]) { mk(new THREE.BoxGeometry(0.34, 0.05, 0.62), M.blue, atvCock, sx * 0.62, -0.62, -1.15); mk(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 6).rotateX(1.2), M.frame, atvCock, sx * 0.3, -0.7, -0.8); }
mk(new THREE.BoxGeometry(0.5, 0.06, 0.8), M.blue, atvCock, 0, -0.75, -1.0);
{ const fwB = mk(new THREE.TorusGeometry(0.34, 0.03, 8, 28).rotateY(Math.PI / 2), M.grip, bikeCock, 0, -1.05, -0.98); mk(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 8).rotateX(0.35), M.frame, bikeCock, 0, -0.85, -0.78); mk(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 8).rotateZ(Math.PI / 2), M.frame, bikeCock, 0, -0.4, -0.55); mk(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 0.8, roughness: 0.3 }), bikeCock, -0.22, -0.39, -0.55); globalThis.__fwB = fwB; }
const dsp = document.createElement('canvas'); dsp.width = 128; dsp.height = 64; const dctx = dsp.getContext('2d'); const dtex = new THREE.CanvasTexture(dsp);
const disp = mk(new THREE.PlaneGeometry(0.14, 0.07), new THREE.MeshBasicMaterial({ map: dtex }), steerG, 0, -0.395, -0.5); disp.rotation.x = -0.9;
let lastDisp = -1;
function drawDisp(kmh) { const k = Math.round(kmh); if (k === lastDisp) return; lastDisp = k; dctx.fillStyle = '#0b1a24'; dctx.fillRect(0, 0, 128, 64); dctx.fillStyle = '#7fe3ff'; dctx.font = '700 40px system-ui'; dctx.textAlign = 'center'; dctx.fillText(String(k), 54, 44); dctx.font = '14px system-ui'; dctx.fillText('km/h', 104, 44); dtex.needsUpdate = true; }

const atv = new THREE.Group(); scene.add(atv);
const AM = { body: new THREE.MeshLambertMaterial({ color: '#e04a1f' }), dark: new THREE.MeshLambertMaterial({ color: '#23272d' }), tire: new THREE.MeshLambertMaterial({ color: '#15171a' }), seat: new THREE.MeshLambertMaterial({ color: '#111' }), suit: new THREE.MeshLambertMaterial({ color: '#2b4a8f' }), helm: new THREE.MeshLambertMaterial({ color: '#f2f2f2' }), skin: new THREE.MeshLambertMaterial({ color: '#d9b08c' }) };
const wheels = []; const frontW = [];
for (const [wx, wz, fr] of [[-0.55, -0.85, 1], [0.55, -0.85, 1], [-0.55, 0.85, 0], [0.55, 0.85, 0]]) { const wg = new THREE.Group(); wg.position.set(wx, 0.36, wz); const t = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.32, 14).rotateZ(Math.PI / 2), AM.tire); wg.add(t); for (let i = 0; i < 8; i++) { const k = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.1), AM.dark); k.position.y = 0; k.rotation.x = i * Math.PI / 4; k.position.set(0, Math.sin(i * Math.PI / 4) * 0.38, Math.cos(i * Math.PI / 4) * 0.38); k.rotation.x = i * Math.PI / 4; wg.add(k); } atv.add(wg); wheels.push(t); if (fr) frontW.push(wg); }
mk(new THREE.BoxGeometry(0.7, 0.35, 1.5), AM.body, atv, 0, 0.62, 0); mk(new THREE.BoxGeometry(0.62, 0.2, 0.75), AM.seat, atv, 0, 0.88, 0.35);
mk(new THREE.BoxGeometry(0.9, 0.08, 0.55), AM.body, atv, 0, 0.78, -0.95); mk(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6).rotateZ(Math.PI / 2), AM.dark, atv, 0, 1.12, -0.38);
mk(new THREE.BoxGeometry(0.45, 0.5, 0.28), AM.suit, atv, 0, 1.3, 0.35); mk(new THREE.SphereGeometry(0.17, 12, 10), AM.helm, atv, 0, 1.72, 0.28); mk(new THREE.BoxGeometry(0.3, 0.14, 0.4), AM.suit, atv, 0, 1.05, 0.5);
for (const sx of [-1, 1]) { const a = mk(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 6), AM.suit, atv, sx * 0.3, 1.25, -0.05); a.rotation.x = 1.1; }
atv.traverse(o => { if (o.isMesh) o.castShadow = true; });
const bik = new THREE.Group(); scene.add(bik); const bikW = [];
{ const mt = { fr: new THREE.MeshLambertMaterial({ color: '#2d6cdf' }), tire: new THREE.MeshLambertMaterial({ color: '#16181b' }), dark: AM.dark };
  for (const wz of [-0.62, 0.62]) { const wg = new THREE.Group(); wg.position.set(0, 0.34, wz); wg.add(new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.03, 8, 24).rotateY(Math.PI / 2), mt.tire)); for (let i = 0; i < 6; i++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.64, 4).rotateZ(Math.PI / 2), mt.dark); sp.rotation.x = i * Math.PI / 6; wg.add(sp); } bik.add(wg); bikW.push(wg); }
  const tube = (a, b, r = 0.022) => { const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)); const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), mt.fr); m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); bik.add(m); };
  tube([0, 0.34, 0.62], [0, 0.62, 0.15]); tube([0, 0.62, 0.15], [0, 0.82, -0.18]); tube([0, 0.34, 0.62], [0, 0.82, -0.18]); tube([0, 0.34, -0.62], [0, 0.82, -0.18]); tube([0, 0.34, -0.62], [0, 0.62, 0.15]); tube([0, 0.82, -0.18], [0, 0.98, -0.34]); mk(new THREE.CylinderGeometry(0.012, 0.012, 0.58, 6).rotateZ(Math.PI / 2), mt.dark, bik, 0, 1.0, -0.36); mk(new THREE.BoxGeometry(0.16, 0.05, 0.28), AM.seat, bik, 0, 0.88, 0.2);
  mk(new THREE.BoxGeometry(0.34, 0.5, 0.2), AM.suit, bik, 0, 1.22, 0.02).rotation.x = 0.35; mk(new THREE.SphereGeometry(0.14, 12, 10), AM.helm, bik, 0, 1.62, -0.12); for (const sx of [-1, 1]) { const a = mk(new THREE.CylinderGeometry(0.04, 0.04, 0.55, 6), AM.suit, bik, sx * 0.24, 1.16, -0.2); a.rotation.x = 1.0; const l = mk(new THREE.CylinderGeometry(0.06, 0.05, 0.55, 6), AM.dark, bik, sx * 0.13, 0.65, 0.05); l.rotation.x = 0.35; } }
bik.traverse(o => { if (o.isMesh) o.castShadow = true; });
const hl = mk(new THREE.BoxGeometry(0.3, 0.12, 0.06), new THREE.MeshBasicMaterial({ color: '#fff7c8' }), atv, 0, 0.82, -1.24);
const SKN = 400; const skGeo = new THREE.PlaneGeometry(0.28, 0.9).rotateX(-Math.PI / 2); const skM = new THREE.InstancedMesh(skGeo, new THREE.MeshBasicMaterial({ color: '#111', transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), SKN); skM.frustumCulled = false; scene.add(skM); let skI = 0; const skD = new THREE.Object3D(); skM.count = 0;
function skid() { for (const sx of [-0.55, 0.55]) { skD.position.set(S.x + Math.cos(S.yaw) * sx + Math.sin(S.yaw) * -0.85 * -1, 0.06, S.z - Math.sin(S.yaw) * sx + Math.cos(S.yaw) * 0.85); skD.rotation.set(0, Math.atan2(S.vx, S.vz), 0); skD.updateMatrix(); skM.setMatrixAt(skI % SKN, skD.matrix); skI++; } skM.count = Math.min(SKN, skI); skM.instanceMatrix.needsUpdate = true; }
/* dust */
const DN = 60; const dGeo = new THREE.BufferGeometry(); const dPos = new Float32Array(DN * 3); dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
const dTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const dPts = new THREE.Points(dGeo, new THREE.PointsMaterial({ color: '#b8a888', size: 2.4, map: dTex, transparent: true, opacity: 0.5, depthWrite: false })); dPts.frustumCulled = false; scene.add(dPts);
const dLife = new Float32Array(DN); let dI = 0;
function dust(v) { for (let k = 0; k < 2; k++) { const i = dI++ % DN; dPos[i * 3] = S.x + (Math.random() - 0.5) * 1.2 + Math.sin(S.yaw) * 1.2; dPos[i * 3 + 1] = 0.25; dPos[i * 3 + 2] = S.z + (Math.random() - 0.5) * 1.2 + Math.cos(S.yaw) * 1.2; dLife[i] = 1; } }
function dustTick(dt) { for (let i = 0; i < DN; i++) { if (dLife[i] > 0) { dLife[i] -= dt * 1.4; dPos[i * 3 + 1] += dt * 1.2; } else dPos[i * 3 + 1] = -50; } dGeo.attributes.position.needsUpdate = true; }
/* ================= time of day ================= */
const TOD = [
  { n: '낮', top: '#5aa0e6', hor: '#cfe3f2', sun: '#fff3dc', si: 2.2, hemi: 0.9, night: 0, dir: [0.5, 0.8, 0.35], fog: 950 },
  { n: '노을', top: '#37508f', hor: '#f0a56e', sun: '#ffb877', si: 1.7, hemi: 0.6, night: 0.35, dir: [-0.9, 0.28, 0.3], fog: 800 },
  { n: '밤', top: '#060a1a', hor: '#1c2342', sun: '#8ea2ff', si: 0.35, hemi: 0.3, night: 1, dir: [0.3, 0.6, -0.5], fog: 600 },
];
applySat(); const credit = document.createElement('div'); credit.id = 'vcred'; credit.textContent = '지도: © OpenStreetMap contributors · 위성영상: 브이월드(국토교통부)'; document.body.appendChild(credit);
let todI = 0; const cur = { top: new THREE.Color(TOD[0].top), hor: new THREE.Color(TOD[0].hor), sun: new THREE.Color(TOD[0].sun), si: 2.2, hemi: 0.9, night: 0, dir: new THREE.Vector3(...TOD[0].dir), fog: 950 };
const tgt = { top: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), dir: new THREE.Vector3() };
function applyTod(dt) {
  const T = TOD[todI]; const k = Math.min(1, dt * 1.5);
  tgt.top.set(T.top); tgt.hor.set(T.hor); tgt.sun.set(T.sun); tgt.dir.set(...T.dir);
  cur.top.lerp(tgt.top, k); cur.hor.lerp(tgt.hor, k); cur.sun.lerp(tgt.sun, k); cur.dir.lerp(tgt.dir, k);
  cur.si = lerp(cur.si, T.si, k); cur.hemi = lerp(cur.hemi, T.hemi, k); cur.night = lerp(cur.night, T.night, k); cur.fog = lerp(cur.fog, T.fog, k);
  skyU.top.value.copy(cur.top); skyU.hor.value.copy(cur.hor); scene.fog.color.copy(cur.hor); scene.fog.far = cur.fog;
  sun.color.copy(cur.sun); sun.intensity = cur.si; hemi.intensity = cur.hemi; hemi.color.copy(cur.hor).lerp(new THREE.Color('#ffffff'), 0.4); W.uNight.value = cur.night;
  const sdn = cur.dir.clone().normalize(); const sx = Math.round(S.x / 4) * 4, sz = Math.round(S.z / 4) * 4; sun.position.set(sx + sdn.x * 260, sdn.y * 260 + 20, sz + sdn.z * 260); sun.target.position.set(sx, 0, sz); sun.target.updateMatrixWorld();
  skyU.sdir.value.copy(sdn); skyU.sunC.value.copy(cur.sun); skyU.uT.value = S.time + performance.now() / 1000; skyU.cl.value = 1 - cur.night * .85;
  for (const hl of hillL) hl.mt.color.copy(cur.hor).lerp(new THREE.Color('#3d5e48'), 1 - hl.mixf).multiplyScalar(0.5 + 0.5 * (1 - cur.night)); hills.position.set(S.x, 0, S.z);
  W.waterMat.normalMap.offset.set(performance.now() * 0.00003, performance.now() * 0.00002); W.waterMat.color.copy(cur.top).lerp(new THREE.Color('#2f6f8f'), 0.55);
  sun.castShadow = SHADOW && cur.night < 0.7;
  head.intensity = cur.night > 0.6 ? 90 * cur.night : 0;
  document.querySelector('meta[name=theme-color]').content = '#' + cur.hor.getHexString();
}

/* ================= input ================= */
const K = {}; const T = { l: false, r: false, p: false, b: false, hb: false, tilt: 0 };
let state = 'load';
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  K[e.code] = true;
  if (state === 'intro') { skipIntro(); return; }
  if (e.code === 'KeyB' && !e.repeat) bell();
  if (e.code === 'KeyV' && !e.repeat) { S.view ^= 1; toast(S.view ? '1인칭 시점' : '3인칭 시점'); }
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
$('bsat').onclick = () => { SAT = !SAT; localStorage.setItem('atv.sat', SAT ? '1' : '0'); $('bsat').textContent = '위성 지면: ' + (SAT ? '켬' : '끔'); applySat(); satUpdate(); };
$('bsat').textContent = '위성 지면: ' + (SAT ? '켬' : '끔');
const hold = (id, k) => { const b = $(id); const on = e => { e.preventDefault(); T[k] = true; audioInit(); }, off = e => { e.preventDefault(); T[k] = false; }; b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off); };
$('ts').addEventListener('pointerup', () => { }); hold('tl', 'l'); hold('tr', 'r'); hold('tp', 'p'); hold('tb', 'b'); if ($('thb')) hold('thb', 'hb');
$('ts').addEventListener('pointerdown', e => { e.preventDefault(); S.standLatch = true; audioInit(); }); $('ts').addEventListener('pointerup', () => S.standLatch = false); $('ts').addEventListener('pointerleave', () => S.standLatch = false); $('ts').addEventListener('pointercancel', () => S.standLatch = false);
$('tbell').addEventListener('pointerdown', e => { e.preventDefault(); bell(); });
$('tv').addEventListener('pointerdown', e => { e.preventDefault(); S.view ^= 1; });
if (matchMedia('(pointer:coarse)').matches) $('touch').classList.add('on');
$('bpause').onclick = () => togglePause(); $('bmap').onclick = () => toggleMap(); $('btime').onclick = () => cycleTod(); $('bsnd').onclick = () => { muted = !muted; if (AC) muted ? AC.suspend() : AC.resume(); toast(muted ? '소리 끔' : '소리 켬'); audioInit(); };
$('bresume').onclick = () => setState('ride'); $('bcred').onclick = () => $('cred').classList.add('on'); $('bcx').onclick = () => $('cred').classList.remove('on'); $('bmc').onclick = () => toggleMap();
$('dkgo').onclick = () => { $('dock').classList.remove('on'); state = 'ride'; dockCool = performance.now() + 20000; };
const vbtns = document.querySelectorAll('#vehsel button'); const setVeh = v => { S.veh = v; localStorage.setItem('atv.veh', v); vbtns.forEach(b => b.classList.toggle('on', b.dataset.v === v)); S.vx *= 0.5; S.vz *= 0.5; document.querySelector('#intro p').textContent = MAPINFO[MAPID][1]; toast('탈것: ' + VEHS[v].n); }; vbtns.forEach(b => { b.classList.toggle('on', b.dataset.v === S.veh); b.onclick = () => setVeh(b.dataset.v); }); addEventListener('keydown', e => { if (e.code === 'KeyC' && !e.repeat && state !== 'intro') setVeh(S.veh === 'atv' ? 'bike' : 'atv'); });
document.querySelectorAll('#mapsel button').forEach(b => { if (b.dataset.m === MAPID) b.classList.add('on'); b.onclick = () => { localStorage.setItem('atv.map', b.dataset.m); location.search = '?map=' + b.dataset.m; }; });
let tiltOn = false; const btilt = $('btilt');
btilt.onclick = async () => { if (!tiltOn) { try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') { toast('기울기 권한이 거부되었어요'); return; } } } catch (e) { } tiltOn = true; } else tiltOn = false; btilt.textContent = '기울기 조향: ' + (tiltOn ? '켬' : '끔'); };
addEventListener('deviceorientation', e => { if (!tiltOn || e.gamma == null) return; const a = (screen.orientation && screen.orientation.angle) || 0; let t = a === 90 ? -e.beta : a === 270 || a === -90 ? e.beta : e.gamma; if (Math.abs(t) < 3) t = 0; T.tilt = clamp(t / 24, -1, 1); });
$('bfs').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen(); if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => { }); } } catch (e) { toast('전체화면을 지원하지 않아요'); } };
let wl = null; const keepAwake = async () => { try { if (navigator.wakeLock && !wl) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => wl = null); } } catch (e) { } };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
function cycleTod() { todI = (todI + 1) % TOD.length; toast('시간대: ' + TOD[todI].n); }
function setState(s) {
  state = s; $('pause').classList.toggle('on', s === 'pause'); $('map').classList.toggle('on', s === 'map'); $('hud').classList.toggle('on', s !== 'intro' && s !== 'load');
  if (AC) { if (s === 'ride' && !muted) AC.resume(); else AC.suspend(); }
  if (s === 'map') drawBig();
}
function togglePause() { if (state === 'ride') setState('pause'); else if (state === 'pause') setState('ride'); }
function toggleMap() { if (state === 'ride' || state === 'pause') setState('map'); else if (state === 'map') setState('ride'); }

/* ================= audio ================= */
let AC = null, muted = false, windG = null, ticks = 0;
function audioInit() {
  if (AC) return; try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    const n = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = AC.createBufferSource(); src.buffer = n; src.loop = true; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; windG = AC.createGain(); windG.gain.value = 0; src.connect(lp).connect(windG).connect(AC.destination); src.start();
    if (state !== 'ride') AC.suspend();
  } catch (e) { AC = null; }
}
function tone(f, d, v, type = 'sine', when = 0) { if (!AC || muted) return; const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, AC.currentTime + when); g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + when + d); o.connect(g).connect(AC.destination); o.start(AC.currentTime + when); o.stop(AC.currentTime + when + d + 0.05); }
function bell() { tone(330, 0.35, 0.22, 'square'); tone(415, 0.35, 0.18, 'square', 0.01); const near = pedsS.some(p => Math.hypot(p.x - S.x, p.z - S.z) < 15); if (near) shout(pick(['아이고, 경적 소리!', '네네, 비켜 드릴게요~', '아, 오토바이다!'])); }
function engine(v, thr) { if (!AC || muted) return; if (!eng) { const o = AC.createOscillator(), f = AC.createBiquadFilter(), gn = AC.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 500; gn.gain.value = 0; o.connect(f).connect(gn).connect(AC.destination); o.start(); eng = { o, gn, f }; } eng.o.frequency.value = 38 + v * 5.5 + (thr ? 14 : 0); eng.gn.gain.value = 0.05 + (thr ? 0.04 : 0); eng.f.frequency.value = 300 + v * 40; }
let eng = null;
function click() { tone(1400, 0.02, 0.05, 'square'); }
function thump() { tone(90, 0.25, 0.4, 'triangle'); }

/* ================= HUD text ================= */
const SHOUTS = ['아이고, 깜짝이야!', 'ATV 조심해요!', '여기 인도예요~', '천천히 가세요!', '미사 라이더 멋지다!', '우와, 사륜 오토바이다!', '한강 가는 길이에요?', '어머, 놀랐잖아요!', '앞에 조심!', '헬멧 꼭 쓰세요!'];
let shoutT = 0; function shout(t) { const e = $('shout'); e.textContent = '“' + t + '”'; e.classList.add('on'); clearTimeout(shoutT); shoutT = setTimeout(() => e.classList.remove('on'), 2600); }
let stopT = 0; function showStop(s, n) { const e = $('stop'); e.querySelector('.k').textContent = '들른 곳 ' + n + ' / ' + stops.length; e.querySelector('b').textContent = s.title; e.querySelector('p').textContent = s.text; e.querySelector('small').textContent = s.n + ' · ' + (TYPE_KR[s.t] || ''); e.classList.add('on'); clearTimeout(stopT); stopT = setTimeout(() => e.classList.remove('on'), 9000); }
let hintT = 0; function hint(t, ms = 6000) { const e = $('hint'); e.textContent = t; e.classList.add('on'); clearTimeout(hintT); hintT = setTimeout(() => e.classList.remove('on'), ms); }

/* ================= minimap ================= */
const b = D.bounds; const BS = Math.min(0.35, 2600 / Math.max(b[2] - b[0], b[3] - b[1] + 1)); const BX = b[0] - 40, BZ = b[1] - 40;
const base = document.createElement('canvas'); base.width = Math.ceil((b[2] - b[0] + 80) * BS); base.height = Math.ceil((b[3] - b[1] + 80) * BS);
(function drawBase() {
  const x = base.getContext('2d'); x.fillStyle = '#e8ebd8'; x.fillRect(0, 0, base.width, base.height);
  const T = (px, pz) => [(px - BX) * BS, (pz - BZ) * BS];
  const poly = (p, f) => { x.beginPath(); for (let i = 0; i < p.length; i += 2) { const [a, c] = T(p[i], p[i + 1]); i ? x.lineTo(a, c) : x.moveTo(a, c); } x.closePath(); x.fillStyle = f; x.fill(); };
  const line = (p, w, s) => { x.beginPath(); for (let i = 0; i < p.length; i += 2) { const [a, c] = T(p[i], p[i + 1]); i ? x.lineTo(a, c) : x.moveTo(a, c); } x.strokeStyle = s; x.lineWidth = Math.max(0.6, w * BS); x.lineJoin = 'round'; x.lineCap = 'round'; x.stroke(); };
  D.grn.forEach(g => poly(g.p, ['#c6e1a8', '#a5cc8e', '#e0d4ae', '#d2e8c2'][g.c]));
  D.wtr.forEach(w => { if (w.a) poly(w.p, '#9ccde9'); else line(w.p, w.hw ? w.hw * 2 : (w.w >= 60 ? 520 : w.w), '#9ccde9'); });
  D.blds.forEach(bd => poly(bd.p, '#d6cdc2'));
  const order = [6, 5, 4, 3, 2, 1, 0, 7];
  for (const k of order) for (const r of rd) if (r.k === k) { const w = r.k === 7 ? 3.2 : r.k === 6 ? 1.6 : Math.max(2.5, r.w); line(r.p, w + (r.k <= 4 ? 2 : 0), r.k <= 4 ? '#ffffff' : r.k === 7 ? '#ffffff' : '#f4f1e8'); }
  for (const k of order) for (const r of rd) if (r.k === k) { const w = r.k === 7 ? 3 : r.k === 6 ? 1.2 : Math.max(2.2, r.w); line(r.p, w, r.k === 0 ? '#9a8f84' : r.k <= 2 ? '#f6c36a' : r.k === 7 ? '#2fa876' : r.k === 6 ? '#d4cfc3' : '#ffffff'); }
})();
const mmc = $('mmc'), mx = mmc.getContext('2d'); const MR = 200;
function drawMini() {
  const w = mmc.width, h = mmc.height, z = (w / 2) / MR; mx.clearRect(0, 0, w, h); mx.save(); mx.translate(w / 2, h / 2); mx.rotate(S.yaw); mx.scale(z / BS, z / BS); mx.drawImage(base, -(S.x - BX) * BS, -(S.z - BZ) * BS); mx.restore();
  const dot = (x0, z0, c, r) => { const dx = x0 - S.x, dz = z0 - S.z; if (dx * dx + dz * dz > MR * MR * 1.1) return; const cs = Math.cos(S.yaw), sn = Math.sin(S.yaw); const rx = dx * cs - dz * sn, rz = dx * sn + dz * cs; mx.beginPath(); mx.arc(w / 2 + rx * z, h / 2 + rz * z, r, 0, 7); mx.fillStyle = c; mx.fill(); mx.strokeStyle = '#fff'; mx.lineWidth = 2; mx.stroke(); };
  docks.forEach(d => dot(d.x, d.z, '#2f7be0', 6)); stops.forEach(s => { if (!s.done) dot(s.x, s.z, '#ffb300', 7); });
  mx.save(); mx.translate(w / 2, h / 2); mx.beginPath(); mx.moveTo(0, -12); mx.lineTo(9, 10); mx.lineTo(0, 5); mx.lineTo(-9, 10); mx.closePath(); mx.fillStyle = '#1b6cff'; mx.fill(); mx.strokeStyle = '#fff'; mx.lineWidth = 2.5; mx.stroke(); mx.restore();
  const N = $('mmN'); const r = mmc.clientWidth / 2 - 9; const nx = Math.sin(S.yaw), nz = -Math.cos(S.yaw); N.style.left = (mmc.clientWidth / 2 + nx * r) + 'px'; N.style.top = (mmc.clientHeight / 2 + nz * r - 7) + 'px'; N.style.transform = 'translateX(-50%)';
}
const bmcv = $('bmcv'); let bmView = null;
function drawBig() {
  const box = $('bigmap'); const w = bmcv.width = box.clientWidth * (devicePixelRatio > 1 ? 1.5 : 1), h = bmcv.height = box.clientHeight * (devicePixelRatio > 1 ? 1.5 : 1); const x = bmcv.getContext('2d');
  const s = Math.min(w / base.width, h / base.height); const ox = (w - base.width * s) / 2, oy = (h - base.height * s) / 2; bmView = { s, ox, oy, w, h };
  x.fillStyle = '#cfd8b8'; x.fillRect(0, 0, w, h); x.drawImage(base, ox, oy, base.width * s, base.height * s);
  const P = (px, pz) => [ox + (px - BX) * BS * s, oy + (pz - BZ) * BS * s];
  const dot = (px, pz, c, r) => { const [a, bb] = P(px, pz); x.beginPath(); x.arc(a, bb, r, 0, 7); x.fillStyle = c; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke(); };
  docks.forEach(d => dot(d.x, d.z, '#2f7be0', 4)); stops.forEach(sx => dot(sx.x, sx.z, sx.done ? '#aaa' : '#ffb300', 5)); dot(S.x, S.z, '#1b6cff', 8);
  x.fillStyle = '#10151c'; x.font = '600 ' + Math.round(13 * (w / box.clientWidth)) + 'px system-ui'; x.fillText('지도를 누르면 가까운 길로 이동해요', 14, h - 14);
}
bmcv.addEventListener('click', e => {
  if (!bmView) return; const r = bmcv.getBoundingClientRect(); const px = (e.clientX - r.left) * bmcv.width / r.width, py = (e.clientY - r.top) * bmcv.height / r.height;
  const wx = (px - bmView.ox) / bmView.s / BS + BX, wz = (py - bmView.oy) / bmView.s / BS + BZ; const sp = snap(wx, wz, 12);
  if (sp.id < 0 || sp.dist > 300) { toast('근처에 달릴 수 있는 길이 없어요'); return; }
  const sg = segs[sp.id]; S.x = sp.x; S.z = sp.z; S.yaw = Math.atan2(-(sg[2] - sg[0]), -(sg[3] - sg[1])); S.v = 0; S.vx = 0; S.vz = 0; setState('ride'); toast('이동했어요');
});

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

function tryMove(dx, dz) {
  const nx = S.x + dx, nz = S.z + dz; const t = terr(nx, nz);
  if (t) { S.x = nx; S.z = nz; return t; }
  const tx = terr(S.x + dx, S.z), tz = terr(S.x, S.z + dz);
  if (tx) { S.x += dx; return -1; } if (tz) { S.z += dz; return -1; }
  return 0;
}
const pHash = new Map();
function nearParked(x, z) { const k = Math.floor(x / 6) + ',' + Math.floor(z / 6); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = W.parkedHash.get((Math.floor(x / 6) + i) + ',' + (Math.floor(z / 6) + j)); if (a) for (const c of a) if (Math.hypot(c[0] - x, c[1] - z) < 1.5) return true; } return false; }

function update(dt) {
  S.time += dt;
  const pedal = K.KeyW || K.ArrowUp || T.p, brake = K.KeyS || K.ArrowDown || T.b; const sin = clamp(((K.KeyD || K.ArrowRight || T.r) ? 1 : 0) - ((K.KeyA || K.ArrowLeft || T.l) ? 1 : 0) + T.tilt, -1, 1);
  const wantBoost = (K.ShiftLeft || K.ShiftRight || S.standLatch) && pedal && S.boost > 0.02; S.stand = !!wantBoost;
  S.boost = clamp(S.boost + (wantBoost ? -0.4 : 0.15) * dt, 0, 1); $('bb').style.width = (S.boost * 100) + '%';
  const V = VEHS[S.veh]; const vtop = wantBoost ? V.vb : V.v; const vmax = vtop * 1.2; const surf = S.surf = terr(S.x, S.z) || 3;
  const cap = surf === 3 ? V.c3 * (wantBoost ? 1.2 : 1) : surf === 2 ? V.c2 * (wantBoost ? 1.2 : 1) : vtop;
  const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw), rx = Math.cos(S.yaw), rz = -Math.sin(S.yaw);
  let f = S.vx * fx + S.vz * fz, lat = S.vx * rx + S.vz * rz;
  if (pedal) f += (wantBoost ? V.ab : V.a) * (1 - clamp(f / vmax, 0, 1)) * dt;
  f -= (V.d0 + V.d1 * f * f) * dt * Math.sign(f) * (pedal ? 0.4 : 1);
  if (surf === 3) f -= (S.veh === 'atv' ? 2.2 : 1.6) * dt * Math.sign(f); if (surf === 2) f -= (S.veh === 'atv' ? 0.9 : 0.7) * dt * Math.sign(f);
  if (brake) { if (f > 0.4) f -= V.br * dt; else f = Math.max(-V.rev, f - 3 * dt); }
  if (f > cap) f -= 9 * dt;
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
  S.top = Math.max(S.top, Math.abs(S.v));
  S.phase += S.v * dt * 1.1; S.bump = Math.max(0, S.bump - dt * 3);
  if (S.v > 0.3 && !firstMove) { firstMove = true; setTimeout(() => { if (!standHint) { standHint = true; hint('Shift 부스트 · Space 드리프트 · V 시점 전환', 6000); } }, 6000); }
  // look returns
  if (!drag) { S.lookY *= Math.max(0, 1 - dt * 3); S.lookP *= Math.max(0, 1 - dt * 3); }
  // audio
  if (AC && windG) { windG.gain.value = clamp(Math.abs(S.v) / (S.veh === 'atv' ? 20 : 11), 0, 1) * 0.12; if (S.veh === 'atv') engine(Math.abs(S.v), pedal); else { if (eng) eng.gn.gain.value = 0; ticks += Math.abs(S.v) * dt * 1.6; if (ticks > 1) { ticks = 0; if (pedal) click(); } } }
  // traffic
  moveTraffic(dt);
  // stops
  for (let i = 0; i < stops.length; i++) { const s = stops[i]; if (!s.done && (s.x - S.x) ** 2 + (s.z - S.z) ** 2 < 26 * 26) { s.done = true; refreshBeams(); const n = stops.filter(q => q.done).length; showStop(s, n); tone(880, 0.25, 0.2); tone(1320, 0.3, 0.18, 'sine', 0.12); } }
  // docks
  const nowT = performance.now(); tDock -= dt;
  if (tDock <= 0) { tDock = 0.5; near = null; let bd = 1e9; for (const d of docks) { const dd = Math.hypot(d.x - S.x, d.z - S.z); if (dd < bd) { bd = dd; near = d; near.dd = dd; } } if (near) { dockBeam.position.set(near.x, 0, near.z); $('obj').innerHTML = '<b>정비소 복귀</b> ' + near.n + ' · ' + Math.round(near.dd) + 'm<br>들른 곳 ' + stops.filter(q => q.done).length + ' / ' + stops.length; } }
  if (near && nowT > dockCool && Math.hypot(near.x - S.x, near.z - S.z) < 9 && S.v < 1.6) {
    state = 'dock'; $('dkt').textContent = near.n + ' 주차 완료'; $('dkp').innerHTML = '달린 거리 <b>' + (S.dist / 1000).toFixed(2) + ' km</b> · 시간 <b>' + Math.floor(S.time / 60) + '분 ' + Math.floor(S.time % 60) + '초</b><br>최고 속도 <b>' + Math.round(S.top * 3.6) + ' km/h</b> · 들른 곳 <b>' + stops.filter(q => q.done).length + ' / ' + stops.length + '</b>'; $('dock').classList.add('on'); tone(660, 0.2, 0.2); tone(990, 0.3, 0.2, 'sine', 0.15);
  }
  lastName -= dt; if (lastName <= 0) { lastName = 0.35; updateStreet(); }
  $('spv').textContent = Math.round(S.v * 3.6);
}
function bumpFx() { if (S.bump < 0.3) { S.bump = 1; thump(); if (navigator.vibrate) navigator.vibrate(40); } }

function moveTraffic(dt) {
  // cars
  for (let i = 0; i < CARN; i++) {
    const c = carsS[i]; const far = (c.x - S.x) ** 2 + (c.z - S.z) ** 2 > 420 * 420;
    if (c.ri < 0 || far) { if (place(c, null, null, S.x, S.z, 330, 1, 4, 6)) { c.sp = 5 + Math.random() * 6; mover(c, 0, 0); c.x = c.cx; c.z = c.cz; if (Math.hypot(c.x - S.x, c.z - S.z) < 40) { c.ri = -1; c.x = 1e5; } } }
    if (c.ri < 0) { dummy.position.set(0, -50, 0); dummy.scale.setScalar(0.001); dummy.updateMatrix(); carMesh.setMatrixAt(i, dummy.matrix); continue; }
    mover(c, dt, c.sp); const off = Math.min(rd[c.ri].w / 4, 3.2); c.x = c.cx + (-c.uz) * off; c.z = c.cz + (c.ux) * off;
    dummy.position.set(c.x, 0, c.z); dummy.rotation.set(0, Math.atan2(c.ux, c.uz), 0); dummy.scale.setScalar(1); dummy.updateMatrix(); carMesh.setMatrixAt(i, dummy.matrix);
    if (state === 'ride' && (c.x - S.x) ** 2 + (c.z - S.z) ** 2 < 2.1 * 2.1 && S.v > 0.5) { S.v *= 0.15; bumpFx(); shout(pick(['빵빵!', '위험해요, 오토바이!', '어이쿠!'])); const dx = S.x - c.x, dz = S.z - c.z, l = Math.hypot(dx, dz) || 1; tryMove(dx / l * 1.2, dz / l * 1.2); }
  }
  carMesh.instanceMatrix.needsUpdate = true; if (carMesh.instanceColor) carMesh.instanceColor.needsUpdate = true;
  // pedestrians
  for (let i = 0; i < PEDN; i++) {
    const p = pedsS[i]; const far = (p.x - S.x) ** 2 + (p.z - S.z) ** 2 > 300 * 300;
    if (p.ri < 0 || far) { if (place(p, null, null, S.x, S.z, 200, 2, 6, 2)) { mover(p, 0, 0); p.x = p.cx; p.z = p.cz; if (Math.hypot(p.x - S.x, p.z - S.z) < 20) { p.ri = -1; p.x = 1e5; } } }
    if (p.ri < 0) { dummy.position.set(0, -50, 0); dummy.scale.setScalar(0.001); dummy.updateMatrix(); pedMesh.setMatrixAt(i, dummy.matrix); continue; }
    mover(p, dt, p.sp); const off = rd[p.ri].k === 6 || rd[p.ri].k === 7 ? 0.5 * p.side : rd[p.ri].w / 2 + 1.3 * p.side; p.x = p.cx + (-p.uz) * off; p.z = p.cz + (p.ux) * off;
    p.ph += dt * 6; dummy.position.set(p.x, Math.abs(Math.sin(p.ph)) * 0.04, p.z); dummy.rotation.set(0, Math.atan2(p.ux, p.uz), 0); dummy.scale.setScalar(1); dummy.updateMatrix(); pedMesh.setMatrixAt(i, dummy.matrix);
    if (state === 'ride') { const d2 = (p.x - S.x) ** 2 + (p.z - S.z) ** 2; shoutCool -= dt / PEDN; if (d2 < 3.2 * 3.2 && S.v > 2 && shoutCool <= 0) { shoutCool = 4; shout(pick(SHOUTS)); } }
  }
  pedMesh.instanceMatrix.needsUpdate = true; if (pedMesh.instanceColor) pedMesh.instanceColor.needsUpdate = true;
}

/* ================= camera + intro ================= */
const gp = new THREE.Vector3(), gq = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
function gamePose() {
  const bob = Math.sin(S.phase * 2.2) * 0.012 * clamp(S.v / 3, 0, 1) * (S.stand ? 2.2 : 1); const sway = Math.sin(S.phase * 1.1) * 0.012 * clamp(S.v / 3, 0, 1);
  const hgt = VEHS[S.veh].hgt + (S.stand ? 0.1 : 0) + bob - S.bump * 0.05; gp.set(S.x + Math.cos(S.yaw) * sway, hgt, S.z - Math.sin(S.yaw) * sway);
  if (S.view === 0 && state !== 'intro') { const a = S.yaw + S.lookY; gp.set(S.x + Math.sin(a) * 5.2, 2.7 + bob, S.z + Math.cos(a) * 5.2); eu.set(-0.2 + S.lookP, a, 0); gq.setFromEuler(eu); return; }
  eu.set(S.lookP - S.bump * 0.03, S.yaw + S.lookY, -S.steer * clamp(S.v / 8, 0, 1) * 0.07 + sway * 0.3); gq.setFromEuler(eu);
}
const introA = new THREE.Vector3(), introQ = new THREE.Quaternion(), mtx = new THREE.Matrix4(); let introT = 0; const INTRO = 9;
function startIntro() {
  gamePose(); const fwd = new THREE.Vector3(-Math.sin(S.yaw), 0, -Math.cos(S.yaw));
  introA.set(S.x - fwd.x * 260 + 90, 250, S.z - fwd.z * 260 - 120); mtx.lookAt(introA, new THREE.Vector3(S.x + fwd.x * 120, 0, S.z + fwd.z * 120), new THREE.Vector3(0, 1, 0)); introQ.setFromRotationMatrix(mtx);
  state = 'intro'; introT = 0; $('intro').classList.add('on'); $('load').style.opacity = 0; setTimeout(() => $('load').style.display = 'none', 600);
}
function skipIntro() { if (state !== 'intro') return; introT = INTRO; }
function endIntro() { keepAwake(); $('intro').classList.remove('on'); setState('ride'); hint('W 가속 · A / D 핸들 · S 브레이크 · Shift 부스트 · V 시점', 8000); audioInit(); }

let last = performance.now(), fpsAcc = 0, fpsN = 0, adapt = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  fpsAcc += dt; fpsN++; if (fpsAcc > 2) { const fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; if (fps < 24 && SHADOW && PR <= 0.9) { SHADOW = false; toast('성능을 위해 그림자를 껐어요'); } if (fps < 28 && PR > 0.7) { PR = Math.max(0.7, PR - 0.2); renderer.setPixelRatio(PR); resize(); } else if (fps > 58 && PR < Math.min(devicePixelRatio || 1, 1.5) - 0.05 && ++adapt > 2) { PR = Math.min(Math.min(devicePixelRatio || 1, 1.5), PR + 0.1); renderer.setPixelRatio(PR); resize(); adapt = 0; } }
  if (state === 'ride') update(dt);
  else if (state === 'intro') { introT += dt; moveTraffic(dt); if (introT >= INTRO) endIntro(); }
  applyTod(dt); satTimer -= dt; if (satTimer <= 0) { satTimer = 0.6; satUpdate(); }
  gamePose();
  if (state === 'intro') { const t = ease(clamp(introT / INTRO, 0, 1)); cam.position.lerpVectors(introA, gp, t); cam.quaternion.slerpQuaternions(introQ, gq, t); $('intro').style.opacity = String(1 - clamp((introT - 5.5) / 2, 0, 1)); bikeRoot.visible = false; }
  else { cam.position.copy(gp); cam.quaternion.copy(gq); bikeRoot.visible = S.view === 1; }
  sky.position.copy(cam.position);
  dockBeam.visible = state !== 'intro' && !!near;
  // bike model
  steerG.rotation.y = -S.steer * 0.32; drawDisp(Math.abs(S.v) * 3.6);
  bikeRoot.position.set(0, S.stand ? -0.03 : 0, 0); bikeRoot.rotation.z = -S.steer * 0.04;
  atv.position.set(S.x, S.bump * 0.05, S.z); atv.rotation.set(0, S.yaw, 0); atv.rotation.z = S.steer * Math.min(1, Math.abs(S.v) / 16) * 0.12; for (const t of wheels) t.parent.rotation.x -= S.v * dt * 2.6; for (const f of frontW) f.rotation.y = S.steer * 0.4 * -1;
  const isA = S.veh === 'atv'; atv.visible = isA && (S.view === 0 || state === 'intro'); bik.visible = !isA && (S.view === 0 || state === 'intro'); atvCock.visible = isA; bikeCock.visible = !isA; bik.position.set(S.x, S.bump * 0.03, S.z); bik.rotation.set(0, S.yaw, 0); bik.rotation.z = S.steer * Math.min(1, Math.abs(S.v) / 8) * 0.35; for (const wg of bikW) wg.rotation.x -= S.v * dt / 0.34; dustTick(dt);
  bikeCam.quaternion.identity(); bikeCam.position.set(0, 0, 0);
  if (state === 'ride' || state === 'pause' || state === 'map' || state === 'dock') { drawMini(); }
  renderer.clear(); renderer.render(scene, cam); renderer.clearDepth(); renderer.render(bikeScene, bikeCam);
  if (photoReq) { photoReq = false; canvas.toBlob(b => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'atv-' + MAPID + '-' + Date.now() + '.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }); }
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
addEventListener('keydown', e => { if (state !== 'pause') return; if (e.code === 'ArrowDown') { selMi(miI + 1); e.preventDefault(); } else if (e.code === 'ArrowUp') { selMi(miI - 1); e.preventDefault(); } else if (e.code === 'Enter') { mis[miI].click(); e.preventDefault(); } });
const _ss = setState; setState = function (s) { _ss(s); if (s === 'pause') { showPn(''); selMi(0); refreshFinds(); } }; 
setLoad(1, '출발 준비 완료'); window.__misa = { blocked, S, stops, docks, segs, terr, setState, W, renderer, D };
await new Promise(r => setTimeout(r, 200));
refreshBeams(); startIntro(); requestAnimationFrame(frame);
