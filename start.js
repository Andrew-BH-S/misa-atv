// Start screen: region, course, vehicle. Builds its own DOM in #start and removes everything when the ride starts.
import * as THREE from './three.module.min.js';
import { GLTFLoader } from './GLTFLoader.js';
import { applyPaint } from './paint.js?v=20261228d';

const REG = [
  { k: 'misa', n: '하남 미사', from: '센텀팰리스 정문', d: '한강공원 자전거길과 조정경기장' },
  { k: 'gwanggyo', n: '수원 광교', from: '아주대 정문', d: '호수공원과 수원화성' },
  { k: 'hapcheon', n: '합천', from: '율곡농협 정문', d: '산길을 올라 합천댐까지' },
  { k: 'jinju', n: '진주', from: '대아고 정문', d: '진주성과 남강 둔치' },
];
const svg = (d, s = 24, w = 1.7) => `<svg viewBox="${s === 24 ? '0 0 24 24' : s}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const VEH = [
  { k: 'atv', n: 'ATV', v: 76, i: svg('<circle cx="11" cy="24" r="6"/><circle cx="37" cy="24" r="6"/><circle cx="11" cy="24" r="1.6"/><circle cx="37" cy="24" r="1.6"/><path d="M4 15.5c2-3 6-4 10-3.2l3.5 2.2h9l4-4.5h7.5c3 .4 5 2.2 6 5"/><path d="M17.5 23h13M31 10l-3-6h-4M14 12l-1-2.500h-6"/>', '0 0 48 32', 2) },
  { k: 'bike', n: '자전거', v: 40, i: svg('<circle cx="10.500" cy="22" r="7.500"/><circle cx="37.500" cy="22" r="7.500"/><path d="M10.500 22 17 10h15.500L23 22zM17 10l6 12M37.500 22 31 5h5M14 6.500h6M17 10l-1.200-3.500"/>', '0 0 48 32', 2) },
  { k: 'skate', n: '스케이트보드', v: 28, i: svg('<path d="M3 11c2.500 4.500 5 6 9 6h24c4 0 6.500-1.500 9-6"/><circle cx="14" cy="23" r="3.200"/><circle cx="34" cy="23" r="3.200"/><path d="M14 17v2.500M34 17v2.500"/>', '0 0 48 32', 2) },
];
const IC = {
  home: svg('<path d="M4 11 12 4l8 7v8.500a.5.5 0 0 1-.5.500H15v-5.500H9V20H4.500a.5.5 0 0 1-.5-.5z"/>'),
  keys: svg('<rect x="2.500" y="6" width="19" height="12.500" rx="2.500"/><path d="M6.500 10h.01M10.200 10h.01M13.800 10h.01M17.500 10h.01M8 14.500h8"/>'),
  info: svg('<circle cx="12" cy="12" r="8.700"/><path d="M12 11.300V16M12 8h.01"/>'),
  full: svg('<path d="M4 9V4.500h4.500M20 9V4.500h-4.500M4 15v4.500h4.500M20 15v4.500h-4.500"/>'),
  play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.200c0-.9 1-1.500 1.800-1l10 6.300c.8.500.8 1.600 0 2.100l-10 6.300c-.8.500-1.800-.1-1.800-1z" transform="translate(-1.500 .4)"/></svg>',
  x: svg('<path d="m6 6 12 12M18 6 6 18"/>'),
  free: svg('<circle cx="12" cy="12" r="8.700"/><path d="m15.500 8.500-2 5-5 2 2-5z"/>'),
};
const km = m => (m / 1000).toFixed(1) + 'km', mmss = t => Math.floor(t / 60) + '분 ' + String(Math.floor(t % 60)).padStart(2, '0') + '초';
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; if (tag === 'button') e.type = 'button'; return e; };
const txt = (tag, cls, t) => { const e = el(tag, cls); e.textContent = t; return e; };

/* course line drawn from its own polyline; north is up like the in-game map */
function sketch(c, W, H, pad, big) {
  const p = c.p; if (!p || p.length < 4) return ''; let a = 1e9, b = 1e9, x = -1e9, y = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); x = Math.max(x, p[i]); b = Math.min(b, p[i + 1]); y = Math.max(y, p[i + 1]); }
  const s = Math.min((W - pad * 2) / (x - a || 1), (H - pad * 2) / (y - b || 1)), ox = (W - (x - a) * s) / 2, oy = (H - (y - b) * s) / 2, P = (u, v) => [ox + (u - a) * s, oy + (v - b) * s];
  let d = '', lx = 1e9, ly = 1e9; for (let i = 0; i < p.length; i += 2) { const [u, v] = P(p[i], p[i + 1]); if (i && i < p.length - 2 && Math.hypot(u - lx, v - ly) < (big ? 1.2 : 1)) continue; d += (i ? 'L' : 'M') + u.toFixed(1) + ' ' + v.toFixed(1); lx = u; ly = v; }
  const w = big ? 3 : 2, st = c.c.filter(q => q.x !== undefined).map(q => P(q.x, q.z)); let o = ''; if (big) { const q = [250, 500, 1000, 2000, 5000].find(v => v * s >= 40) || 5000, g = q * s, [zx, zy] = P(p[0], p[1]); let m = ''; for (let u = zx % g; u < W; u += g) m += `M${u.toFixed(1)} 0V${H}`; for (let v = zy % g; v < H; v += g) m += `M0 ${v.toFixed(1)}H${W}`; o = `<path class="gd" d="${m}"/><text class="gt" x="${W - 10}" y="${H - 9}">한 칸 ${q < 1000 ? q + 'm' : q / 1000 + 'km'}</text>`; } o += `<path class="r0" d="${d}" stroke-width="${w + (big ? 4 : 2)}"/><path class="r1" d="${d}" stroke-width="${w}"${big ? ' pathLength="1"' : ''}/>`;
  if (big) { const used = []; st.forEach(([u, v], i) => { const near = used.find(q => Math.hypot(q[0] - u, q[1] - v) < 17); let X = u, Y = v; if (near) { X = near[0] + (near[0] > W - 26 ? -18 : 18); Y = near[1]; } used.push([X, Y]); o += `<g><circle class="${i === 0 ? 's' : i === st.length - 1 ? 'e' : 'm'}" cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="8"/><text x="${X.toFixed(1)}" y="${(Y + 3.6).toFixed(1)}">${i + 1}</text></g>`; }); }
  else if (st.length) { const e = st[st.length - 1]; o += `<circle class="s" cx="${st[0][0].toFixed(1)}" cy="${st[0][1].toFixed(1)}" r="3"/><circle class="e" cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="3"/>`; }
  return `<svg class="rt" viewBox="0 0 ${W} ${H}" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${o}</svg>`;
}

const KEYS = [['W ↑', '가속'], ['A D ← →', '핸들'], ['S ↓', '브레이크'], ['R', '후진'], ['Shift', '부스트'], ['Space', '드리프트'], ['V', '시점 전환'], ['C', '탈것 전환'], ['M', '지도'], ['T', '낮 · 노을 · 밤'], ['N', '지명 표시'], ['P', '일시정지']];
const TOUCH = '<p>왼쪽 화살표로 방향을 잡고, 오른쪽 노란 버튼으로 가속합니다. 후진, 부스트, 드리프트 버튼은 그 위에 있습니다. 화면을 가로로 돌리면 더 넓게 보입니다.</p>';
const PANEL = {
  keys: ['조작 안내', () => (matchMedia('(pointer:coarse)').matches ? '<h4>휴대폰</h4>' + TOUCH : '') + `<h4>키보드</h4><dl class="ks">${KEYS.map(([k, t]) => `<div><dt>${k.split(' ').map(q => `<kbd>${q}</kbd>`).join('')}</dt><dd>${t}</dd></div>`).join('')}</dl>` + (matchMedia('(pointer:coarse)').matches ? '' : '<h4>휴대폰</h4>' + TOUCH)],
  info: ['출처', () => '<p><b>지도</b>거리, 건물, 하천은 © OpenStreetMap 기여자(ODbL 1.0) 자료입니다. 높이 자료가 없는 건물은 추정해서 세웠습니다.</p><p><b>위성영상</b>브이월드(국토교통부)</p><p><b>지형 높이</b>Copernicus DEM GLO-30, © DLR e.V. 2010-2014, © Airbus Defence and Space GmbH 2014-2018, 유럽연합과 ESA의 Copernicus 프로그램 제공</p><p><b>사람 모델과 동작</b>Microsoft Rocketbox (MIT)</p><p><b>3D 엔진</b>three.js (MIT)</p><p><b>시작 화면 배경</b>AI로 만든 그림이며 실제 풍경과 다릅니다.</p>'],
};

export async function runStart(o) {
  const host = document.getElementById('start'), best = o.best || (() => 0), art = new URL('./art/', import.meta.url).href;
  let map = REG.some(r => r.k === o.map) ? o.map : 'misa', veh = VEH.some(v => v.k === o.veh) ? o.veh : 'atv', course = String(o.course ?? '0'); const list = () => (o.courses && o.courses[map]) || []; const fix = () => { if (course !== 'free' && !list()[+course]) course = list().length ? '0' : 'free'; }; fix();
  host.innerHTML = ''; const root = el('div', 'ls'); host.append(root); host.classList.add('on'); const calm = matchMedia('(prefers-reduced-motion:reduce)').matches; if (calm) root.classList.add('calm');

  /* rail + tools */
  const rail = el('nav', 'rail'); rail.setAttribute('aria-label', '메뉴'); const tools = el('div', 'tools'); const tool = (k, n, f) => [rail, tools].forEach(h => { if (h === tools && k === 'home') return; const b = el('button', 'ib', IC[k] + `<span>${n}</span>`); b.setAttribute('aria-label', n); b.dataset.t = k; b.onclick = () => f(b); h.append(b); });
  tool('home', '시작', () => close()); tool('keys', '조작', b => open('keys', b)); tool('info', '출처', b => open('info', b)); if (document.documentElement.requestFullscreen && !window.PlaceApp) tool('full', '전체화면', async () => { try { document.fullscreenElement ? await document.exitFullscreen() : await document.documentElement.requestFullscreen(); } catch (e) { } });
  const rgo = el('button', 'rgo', IC.play); rgo.setAttribute('aria-label', '출발'); rail.append(rgo);

  /* region tabs */
  const tabs = el('div', 'tabs'); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', '지역'); for (const r of REG) { const b = txt('button', '', r.n); b.dataset.m = r.k; b.onclick = () => { if (map === r.k) return; map = r.k; course = '0'; fix(); draw(); }; tabs.append(b); }

  /* hero */
  const hero = el('section', 'hero'); hero.setAttribute('aria-label', '미리보기'); const arts = el('div', 'arts'), cv = el('canvas', 'cv'), shade = el('div', 'shade'); cv.setAttribute('aria-hidden', 'true');
  const cap = el('div', 'cap'); const h1 = el('h1', '', "<span>Andrew's</span> <span>place tour</span>"); const cp = el('p'); cap.append(h1, cp); const pick = el('div', 'pick'); pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', '탈것');
  for (const v of VEH) { const b = el('button', '', v.i + `<span><b>${v.n}</b><small>최고 ${v.v}km/h</small></span>`); b.dataset.v = v.k; b.onclick = () => { if (veh === v.k) return; veh = v.k; draw(); if (show) show.set(veh); }; pick.append(b); }
  const notch = el('div', 'notch'); notch.append(pick); hero.append(arts, shade, cv, cap, tools, notch);

  /* courses + details */
  const side = el('section', 'side'); side.setAttribute('aria-label', '코스'); const cs = el('div', 'cs'); cs.setAttribute('role', 'group'); cs.setAttribute('aria-label', '코스 선택'); const det = el('div', 'det'); side.append(txt('h2', '', '코스'), cs, det);

  /* start bar */
  const go = el('div', 'go'), sum = el('div', 'sum'), gb = el('button', 'gb', IC.play + '<span>출발</span>'); go.append(sum, gb);
  root.append(rail, tabs, hero, side, go);

  /* info panel */
  const pan = el('div', 'pan'); pan.hidden = true; host.append(pan); let back = null;
  const mark = k => root.querySelectorAll('.ib').forEach(b => { b.classList.toggle('on', b.dataset.t === k); });
  const close = () => { if (pan.hidden) return; pan.hidden = true; root.inert = false; mark('home'); if (back) back.focus(); };
  const open = (k, b) => { back = b; const [t, f] = PANEL[k]; pan.innerHTML = ''; const c = el('div', 'pc'); c.setAttribute('role', 'dialog'); c.setAttribute('aria-modal', 'true'); c.setAttribute('aria-label', t); const x = el('button', 'px', IC.x); x.setAttribute('aria-label', '닫기'); x.onclick = close; const hd = el('header'); hd.append(txt('h3', '', t), x); c.append(hd, el('div', 'pb', f())); pan.append(c); pan.hidden = false; root.inert = true; mark(k); x.focus(); };
  pan.addEventListener('pointerdown', e => { if (e.target === pan) close(); }); mark('home');

  /* art cross-fade */
  const imgs = {}; const setArt = () => { let m = imgs[map]; if (!m) { m = imgs[map] = new Image(); m.alt = ''; m.decoding = 'async'; m.draggable = false; m.dataset.m = map; m.src = art + map + '.webp'; arts.append(m); } const want = map; const on = () => { if (map === want) for (const k in imgs) imgs[k].classList.toggle('on', k === want); }; m.complete && m.naturalWidth ? requestAnimationFrame(on) : m.addEventListener('load', on, { once: true }); };

  let dmc = null; const route = () => { if (!dmc) return; const [d, c] = dmc, w = d.clientWidth, h = d.clientHeight; if (w > 40 && h > 40) d.innerHTML = sketch(c, w, h, 34, true); }; const dro = new ResizeObserver(route); dro.observe(det);
  const draw = () => {
    const r = REG.find(q => q.k === map), L = list(), v = VEH.find(q => q.k === veh); root.dataset.map = map;
    for (const b of tabs.children) { const on = b.dataset.m === map; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } for (const b of pick.children) { const on = b.dataset.v === veh; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
    cp.textContent = r.d; const f = cs.contains(document.activeElement); cs.innerHTML = '';
    [...L, null].forEach((c, i) => { const k = c ? String(i) : 'free', on = course === k, b = el('button', 'cb' + (on ? ' on' : '')); b.dataset.c = k; b.setAttribute('aria-pressed', on); const pb = c ? best(map, i, veh) : 0; b.append(el('i', 'th', c ? sketch(c, 56, 56, 9) : IC.free)); const t = el('span', 'ct'); t.append(txt('b', '', c ? c.n : '자유 주행')); const st = el('span', 'mt'); if (c) { st.append(txt('em', '', km(c.len))); if (c.up !== undefined) st.append(txt('em', '', '오르막 ' + c.up + 'm')); if (pb) st.append(txt('em', 'pb', '최고 ' + mmss(pb))); } else st.append(txt('em', '', '정해진 길 없이 달립니다')); t.append(st); if (c) t.append(txt('small', '', c.c.map(q => q.n).join(' → '))); b.append(t); b.onclick = () => { if (course !== k) { course = k; draw(); } }; cs.append(b); if (on && f) b.focus({ preventScroll: true }); });
    const c = course === 'free' ? null : L[+course]; det.innerHTML = ''; dmc = null;
    if (c) { const dm = el('div', 'dm'); det.append(dm); dmc = [dm, c]; const ol = el('ol'); c.c.forEach(q => ol.append(txt('li', '', q.n))); det.append(ol); const s = el('dl', 'ds'); const add = (a, b) => { const d = el('div'); d.append(txt('dt', '', a), txt('dd', '', b)); s.append(d); }; if (c.up !== undefined) { add('오르막', c.up + 'm'); add('내리막', c.dn + 'm'); add('높이', c.lo + '~' + c.hi + 'm'); } if (s.children.length) det.append(s); route(); }
    else det.append(el('div', 'df', '<b>가고 싶은 곳으로 가시면 됩니다</b><p>지도(M)를 열고 길을 누르면 그 자리로 이동합니다. 달리다가 들른 곳은 메뉴에 기록됩니다.</p>'));
    const pb = c ? best(map, +course, veh) : 0; sum.innerHTML = ''; sum.append(el('i', 'vi', v.i)); const t = el('div'); t.append(txt('b', '', r.n + ' · ' + (c ? c.n : '자유 주행')), txt('span', '', r.from + ' 출발 · ' + v.n + (c ? ' · ' + km(c.len) : '') + (pb ? ' · 최고 ' + mmss(pb) : ''))); sum.append(t); gb.setAttribute('aria-label', '출발, ' + r.n + ' ' + (c ? c.n : '자유 주행') + ', ' + v.n); setArt();
  };
  /* arrow keys move inside a group */
  const onKey = e => { if (e.key === 'Escape') { close(); return; } if (!pan.hidden) return; const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; const a = document.activeElement, g = a && a.closest && a.closest('.tabs,.pick,.cs'); if (!g) return; e.preventDefault(); const bs = [...g.children], i = (bs.indexOf(a) + d + bs.length) % bs.length, key = bs[i].dataset.c; bs[i].focus(); bs[i].click(); if (key !== undefined) g.querySelector('[data-c="' + key + '"]').focus(); };
  addEventListener('keydown', onKey, true);
  let show = null; draw(); try { show = new Stage(cv, hero, veh, o.ver ? '?v=' + o.ver : '', calm); } catch (e) { cv.remove(); }
  const pre = setTimeout(() => REG.forEach(r => { if (!imgs[r.k]) { const m = new Image(); m.src = art + r.k + '.webp'; } }), 2500);
  if (!matchMedia('(pointer:coarse)').matches) gb.focus({ preventScroll: true, focusVisible: false });
  await new Promise(r => { gb.onclick = rgo.onclick = r; });
  clearTimeout(pre); dro.disconnect(); removeEventListener('keydown', onKey, true); if (show) show.dispose(); host.classList.remove('on'); host.innerHTML = ''; return { map, veh, course };
}

/* ---- the rider on the chosen vehicle ---- */
const VIEW = { atv: { r: 4.3, y: 0.98, yaw: -0.62 }, bike: { r: 4.15, y: 0.92, yaw: -0.72 }, skate: { r: 4.3, y: 0.95, yaw: -0.5 } };
export class Stage {
  constructor(cv, hero, veh, ver, calm) {
    this.cv = cv; this.hero = hero; this.ver = ver; this.calm = calm; this.M = {}; this.dead = false; this.drag = 0; this.vel = 0; this.t = 0; this.fade = 0; this.want = veh; this.cur = null;
    const r = this.r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, powerPreference: 'low-power' }); r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); r.setClearColor(0, 0); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const s = this.s = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(27, 1, 0.1, 30); this.g = new THREE.Group(); s.add(this.g);
    s.add(new THREE.HemisphereLight('#ffe9cf', '#7d6552', 1.15)); const k = new THREE.DirectionalLight('#ffcf9c', 1.55); k.position.set(-2.4, 2.2, 4.4); s.add(k); const rim = new THREE.DirectionalLight('#ffb060', 3.2); rim.position.set(-3.2, 2.6, -4); s.add(rim); const fill = new THREE.DirectionalLight('#dfe8ff', 0.55); fill.position.set(4, 2, 3); s.add(fill);
    rim.castShadow = true; rim.shadow.mapSize.set(1024, 1024); Object.assign(rim.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 12 }); rim.shadow.radius = 6; rim.shadow.bias = -0.0006; rim.shadow.normalBias = 0.03;
    const gr = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: '#1a0f08', opacity: 0.42 })); gr.receiveShadow = true; s.add(gr);
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), q = x.createRadialGradient(64, 64, 4, 64, 64, 62); q.addColorStop(0, 'rgba(12,8,5,.78)'); q.addColorStop(0.45, 'rgba(12,8,5,.42)'); q.addColorStop(1, 'rgba(12,8,5,0)'); x.fillStyle = q; x.fillRect(0, 0, 128, 128); this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); this.blob.position.y = 0.004; this.g.add(this.blob);
    const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){vec3 d=normalize(p);float h=d.y;vec3 c=h>0.?mix(vec3(1.15,.86,.58),vec3(.42,.52,.72),pow(h,.55)):mix(vec3(.45,.36,.28),vec3(.12,.1,.09),min(1.,-h*2.));c+=vec3(5.,3.4,1.9)*pow(max(dot(d,normalize(vec3(-.8,.35,-.4))),0.),40.);gl_FragColor=vec4(c,1.);}' }))); const pm = new THREE.PMREMGenerator(r); this.envT = pm.fromScene(es, 0.02); this.env = this.envT.texture; pm.dispose();
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(hero); this.size(); this.pd = e => { if (e.target.closest('button')) return; this.px = e.clientX; this.on = true; hero.setPointerCapture(e.pointerId); hero.classList.add('dr'); }; this.pm = e => { if (!this.on) return; const d = (e.clientX - this.px) * 0.009; this.px = e.clientX; this.drag += d; this.vel = d * 60; }; this.pu = () => { this.on = false; hero.classList.remove('dr'); }; hero.addEventListener('pointerdown', this.pd); hero.addEventListener('pointermove', this.pm); hero.addEventListener('pointerup', this.pu); hero.addEventListener('pointercancel', this.pu);
    this.last = performance.now(); this.f = n => { this.raf = requestAnimationFrame(this.f); this.tick(Math.min(0.05, (n - this.last) / 1000)); this.last = n; }; this.raf = requestAnimationFrame(this.f);
    this.L = new GLTFLoader(); this.load('rider').then(g => { if (!g || this.dead) return; g.scene.traverse(o => { if (o.isMesh) { o.material = new THREE.MeshLambertMaterial({ map: o.material.map, alphaTest: 0.5, side: THREE.DoubleSide }); o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } if (o.isBone && /Head$/.test(o.name)) this.head = o; }); this.rider = g.scene; this.mix = new THREE.AnimationMixer(g.scene); this.A = {}; for (const c of g.animations) this.A[c.name] = this.mix.clipAction(c); this.g.add(g.scene); this.swap(); });
    this.need(veh).then(() => { this.swap(); for (const k of ['atv', 'bike', 'skate']) this.need(k); });
  }
  async load(n) { try { return await new Promise((ok, no) => this.L.load(new URL('./models/' + n + '.glb', import.meta.url).href + this.ver, ok, undefined, no)); } catch (e) { console.warn('start model', n); return null; } }
  need(k) { return this.M[k] || (this.M[k] = this.load(k).then(g => { if (!g || this.dead) return null; const w = []; applyPaint(g.scene, k); g.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.material.envMap = this.env; o.material.envMapIntensity = 0.95; } if ((o.name === 'steer' || /^w(f|0|1)$/.test(o.name)) && o.parent === g.scene) { o.rotation.order = 'YXZ'; if (k !== 'skate') o.rotation.y = 0.2; } }); g.scene.visible = false; this.g.add(g.scene); return g.scene; })); }
  async paint(k) { const m = await (this.M[k] || null); if (m && !this.dead) { applyPaint(m, k); this.still = 0; } }
  set(k) { this.want = k; this.need(k).then(() => { if (this.want === k) this.out = true; }); }
  async swap() { const k = this.want; if (!this.rider) return; const v = await this.need(k); if (this.dead || k !== this.want) return; for (const q of ['atv', 'bike', 'skate']) { const s = this.M[q] && await this.M[q]; if (s) s.visible = q === k; } if (this.dead || k !== this.want) return; if (v) v.visible = true;
    for (const n in this.A) this.A[n].stop(); const a = this.A[k]; if (a) { a.reset().play(); if (k !== 'skate') a.timeScale = 0; this.mix.update(0); } this.hq = this.head && this.head.quaternion.clone(); this.cur = k; this.out = false; this.drag = this.vel = 0; this.blob.scale.set(k === 'atv' ? 2 : k === 'bike' ? 0.85 : 0.75, 1, k === 'atv' ? 2.9 : k === 'bike' ? 2.3 : 1.5); this.frame(); }
  size() { const w = this.w = this.hero.clientWidth, h = this.h = this.hero.clientHeight; if (!w || !h) return; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.frame(); }
  frame() { const V = VIEW[this.cur || this.want], w = this.w, h = this.h; if (!w) return; const a = w / h, cs = getComputedStyle(this.hero), up = parseFloat(cs.getPropertyValue('--lift')) || 0, sh = parseFloat(cs.getPropertyValue('--shift')) || 0, z = parseFloat(cs.getPropertyValue('--zoom')) || 1; const r = V.r * 1.12 / z * Math.max(1, 0.92 / a); this.cam.position.set(0, 1.28, r); this.cam.lookAt(0, V.y, 0); this.cam.setViewOffset(w, h, -w * sh, h * up, w, h); this.cam.updateProjectionMatrix(); }
  tick(dt) {
    if (document.hidden || this.dead || !this.w) return; const tf = this.cur && !this.out ? 1 : 0; this.fade += Math.sign(tf - this.fade) * Math.min(Math.abs(tf - this.fade), dt / 0.17); this.cv.style.opacity = this.fade.toFixed(3); if (this.out && this.fade <= 0.001) { this.out = false; this.cur = null; this.swap(); } if (!this.cur) return;
    this.t += dt; if (!this.on) { this.drag += this.vel * dt; this.vel *= Math.exp(-dt * 4); } if (this.calm && this.fade === 1 && !this.on && Math.abs(this.vel) < 0.01 && this.still > 3) { return; } this.still = this.calm && !this.on ? (this.still || 0) + 1 : 0;
    const V = VIEW[this.cur]; this.g.rotation.y = V.yaw + this.drag + (this.calm ? 0 : Math.sin(this.t * 0.45) * 0.09); if (this.mix && !this.calm) this.mix.update(dt * 0.8);
    if (this.head && this.hq && this.cur !== 'skate' && !this.calm) { this._q = this._q || new THREE.Quaternion(); this._e = this._e || new THREE.Euler(); this.head.quaternion.copy(this.hq).multiply(this._q.setFromEuler(this._e.set(Math.sin(this.t * 0.9) * 0.035, 0, Math.sin(this.t * 0.7 + 1) * 0.02))); }
    this.r.render(this.s, this.cam);
  }
  dispose() { this.dead = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); for (const [e, f] of [['pointerdown', this.pd], ['pointermove', this.pm], ['pointerup', this.pu], ['pointercancel', this.pu]]) this.hero.removeEventListener(e, f); this.s.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.skeleton) o.skeleton.dispose(); for (const m of [].concat(o.material || [])) { if (m.map) m.map.dispose(); m.dispose(); } }); this.envT.dispose(); this.r.dispose(); this.r.forceContextLoss(); }
}
