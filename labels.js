import * as THREE from './three.module.min.js';

const COL = { area: '#1c2836', station: '#0b5fd0', gov: '#5a4636', school: '#8a5a12', med: '#c23a4a', park: '#2a7a3a', sight: '#7a3fa8', apt: '#46505c', bridge: '#28708a', shop: '#b0522a', peak: '#4a6a34', water: '#1f6fb0', poi: '#4a4f58' };
const DOT = { area: '#ffffff', station: '#3f9bff', gov: '#d8b48a', school: '#ffc35a', med: '#ff7a88', park: '#7ddc8a', sight: '#d49bff', apt: '#c4ccd6', bridge: '#7fd4ee', shop: '#ffa070', peak: '#a8d47f', water: '#7fc4ff', poi: '#dfe3e8' };
const C = 400, key = (a, b) => a + ',' + b;
const FONT = '"Pretendard","Noto Sans KR","Malgun Gothic",system-ui,sans-serif';

export class Labels {
  constructor(names, roads, hud, scene, gap, coarse) {
    this.on = true; this.coarse = coarse; this.roads = roads; this.names = names.map(n => ({ n: n[0], x: n[1], z: n[2], r: n[3], k: n[4] }));
    this.g = new Map(); for (const n of this.names) { const k = key(Math.floor(n.x / C), Math.floor(n.z / C)); (this.g.get(k) || this.g.set(k, []).get(k)).push(n); }
    // road pieces that carry a name
    this.rg = new Map(); this.byName = new Map(); this.sg = new Map();
    for (const r of roads) {
      if (!r.n || r.k > 5) continue; const nm = r.n.split(';').pop(), p = r.p; let len = 0, next = 18;
      for (let i = 0; i < p.length / 2 - 1; i++) {
        const x0 = p[i * 2], z0 = p[i * 2 + 1], dx = p[i * 2 + 2] - x0, dz = p[i * 2 + 3] - z0, l = Math.hypot(dx, dz); if (l < 0.5) continue; const a = Math.atan2(dz, dx);
        for (let s = Math.min(l / 2, 30); s < l; s += 60) { const o = { n: nm, x: x0 + dx / l * s, z: z0 + dz / l * s, a, k: r.k, l }; const k = key(Math.floor(o.x / C), Math.floor(o.z / C)); (this.rg.get(k) || this.rg.set(k, []).get(k)).push(o); }
        while (r.k >= 1 && next < len + l) { const s = next - len, sd = 1, off = r.w / 2 + 1.1; const x = x0 + dx / l * s - dz / l * off * sd, z = z0 + dz / l * s + dx / l * off * sd; next += 160; if (gap(x, z) > 0.4) { const k = key(Math.floor(x / C), Math.floor(z / C)); (this.sg.get(k) || this.sg.set(k, []).get(k)).push({ n: nm, x, z, yaw: Math.atan2(dx, dz) }); } }
        len += l;
      }
      const b = this.byName.get(nm); if (!b || len > b.len) this.byName.set(nm, { len, r });
    }
    // floating names in the riding view
    this.box = document.createElement('div'); this.box.id = 'wl'; hud.prepend(this.box); this.pool = [];
    for (let i = 0; i < (coarse ? 7 : 11); i++) { const d = document.createElement('div'); const t = document.createElement('i'), s = document.createElement('span'), m = document.createElement('small'); d.append(t, s, m); this.box.append(d); this.pool.push({ d, t, s, m, it: null, w: 0 }); }
    this.v = new THREE.Vector3(); this.tick = 0; this.mt = 0; this.mini = []; this.miniR = [];
    // blue street-name signs standing next to the road
    this.tex = new Map(); this.signs = []; const pole = new THREE.CylinderGeometry(0.045, 0.045, 3.7, 8).translate(0, 1.85, 0), pm = new THREE.MeshLambertMaterial({ color: '#8d959c' }), plate = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < (coarse ? 8 : 14); i++) { const g = new THREE.Group(); const a = new THREE.Mesh(pole, pm); a.castShadow = true; g.add(a); const mt = new THREE.MeshLambertMaterial({ emissive: '#ffffff', emissiveIntensity: 0.35 }); const p1 = new THREE.Mesh(plate, mt), p2 = new THREE.Mesh(plate, mt); p1.position.set(0, 3.35, 0.05); p2.position.set(0, 3.35, -0.05); p2.rotation.y = Math.PI; g.add(p1, p2); g.visible = false; scene.add(g); this.signs.push({ g, mt, p1, p2, id: null }); }
  }
  near(G, x, z, R) { const o = [], a = Math.floor((x - R) / C), b = Math.floor((x + R) / C), c = Math.floor((z - R) / C), d = Math.floor((z + R) / C); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const q = G.get(key(i, j)); if (q) for (const n of q) { const e = Math.hypot(n.x - x, n.z - z); if (e <= R) o.push([e, n]); } } return o; }
  signTex(n) {
    let t = this.tex.get(n); if (t) return t; const c = document.createElement('canvas'), x = c.getContext('2d'); x.font = '700 62px ' + FONT; const w = Math.ceil(x.measureText(n).width) + 70; c.width = w; c.height = 104;
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, 104); x.fillStyle = '#1550a8'; x.fillRect(5, 5, w - 10, 94); x.font = '700 62px ' + FONT; x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, w / 2, 55);
    const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8; t = { m, w: w / 104 * 0.62 }; this.tex.set(n, t); if (this.tex.size > 90) { const k = this.tex.keys().next().value; if (!this.signs.some(s => s.id && s.id.n === k)) { this.tex.get(k).m.dispose(); this.tex.delete(k); } } return t;
  }
  get dbg() { return { signs: this.signs.filter(s => s.id).map(s => [s.id.n, Math.round(s.id.x), Math.round(s.id.z)]), names: this.pool.filter(p => p.it).map(p => p.it.n) }; }
  world(S, cam, w, h, dt, show) {
    this.box.style.display = this.on && show ? '' : 'none'; this.tick -= dt;
    if (this.tick <= 0) { this.tick = 0.3; this.pick(S, cam, w, h); this.placeSigns(S); }
    if (!this.on || !show) return;
    for (const p of this.pool) { if (!p.it) continue; const q = this.proj(p.it, S, cam, w, h); if (!q) { p.d.style.opacity = 0; p.xy = null; continue; } p.xy = q; p.d.style.opacity = p.op; p.d.style.transform = 'translate(' + (q[0] - p.w / 2).toFixed(1) + 'px,' + q[1].toFixed(1) + 'px)'; }
  }
  stamp(x, k) { if (!this.on) return; x.textAlign = 'center'; x.textBaseline = 'middle'; for (const p of this.pool) { if (!p.it || !p.xy) continue; const f = (p.it.r <= 1 ? 16 : 13) * k; x.font = '700 ' + f + 'px ' + FONT; const w = x.measureText(p.it.n).width + 22 * k, h = f * 1.75, a = p.xy[0] * k, b = p.xy[1] * k + h / 2; x.fillStyle = 'rgba(13,17,23,.74)'; x.beginPath(); x.roundRect(a - w / 2, b - h / 2, w, h, h / 2); x.fill(); x.fillStyle = '#fff'; x.fillText(p.it.n, a, b); } }
  proj(n, S, cam, w, h) {
    const d = Math.hypot(n.x - S.x, n.z - S.z); if (n.y === undefined) n.y = this.E ? this.E.H(n.x, n.z) : 0; const y = n.y + (n.k === 'peak' ? 14 + d * 0.02 : n.k === 'area' ? 22 + d * 0.045 : 7 + d * 0.03); const v = this.v.set(n.x, y, n.z).project(cam); if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.02) return null;
    return [(v.x + 1) / 2 * w, Math.max(h * 0.13, Math.min(h * 0.62, (1 - v.y) / 2 * h)), d];
  }
  pick(S, cam, w, h) {
    cam.updateMatrixWorld(); const R = [2600, 1700, 800, 420, 170], cur = new Set(this.pool.map(p => p.it)), c = [];
    for (const [d, n] of this.near(this.g, S.x, S.z, 2600)) { if (/[군시구]$/.test(n.n) && n.k === 'area') continue; if (d > (n.k === 'area' ? [2600, 2100, 1900][n.r] : n.k === 'peak' ? 2600 : R[n.r]) || d < 14) continue; c.push([n.r * 260 + d * (n.k === 'area' || n.k === 'peak' ? 0.5 : 1) - (cur.has(n) ? 160 : 0), n]); }
    c.sort((a, b) => a[0] - b[0]); const got = [], rc = []; const seen = new Set();
    for (const [, n] of c) { if (got.length >= this.pool.length) break; if (seen.has(n.n)) continue; const q = this.proj(n, S, cam, w, h); if (!q) continue; const big = n.r <= 1; const tw = n.n.length * (big ? 17 : 14) + 74, th = big ? 32 : 27; const x0 = q[0] - tw / 2, y0 = q[1]; if (x0 < 6 || x0 + tw > w - 6) continue; if (y0 < h * 0.2 && (x0 + tw > w - 330 || x0 < 220)) continue; if (rc.some(r => x0 < r[2] + 6 && x0 + tw > r[0] - 6 && y0 < r[3] + 5 && y0 + th > r[1] - 5)) continue; rc.push([x0, y0, x0 + tw, y0 + th]); got.push([n, q[2]]); seen.add(n.n); }
    const keep = new Map(got.map(g => [g[0], g[1]])); const free = []; for (const p of this.pool) { if (p.it && keep.has(p.it)) { this.fill(p, p.it, keep.get(p.it)); keep.delete(p.it); } else { p.it = null; p.d.style.opacity = 0; free.push(p); } }
    for (const [n, d] of keep) this.fill(free.pop(), n, d);
  }
  fill(p, n, d) { const nw = p.it !== n; p.it = n; if (nw) { p.s.textContent = n.n; p.t.style.background = DOT[n.k] || '#fff'; p.d.className = n.r <= 1 ? 'b' : ''; } p.m.textContent = d >= 1000 ? (d / 1000).toFixed(1) + 'km' : Math.round(d / 10) * 10 + 'm'; p.op = d > 900 ? 0.78 : 0.96; p.w = p.d.offsetWidth; }
  placeSigns(S) {
    const a = this.near(this.sg, S.x, S.z, 190).sort((p, q) => p[0] - q[0]).slice(0, this.signs.length).map(e => e[1]); const want = new Set(a); const free = [];
    for (const s of this.signs) { if (s.id && want.has(s.id)) want.delete(s.id); else { s.id = null; s.g.visible = false; free.push(s); } }
    for (const n of want) { const s = free.pop(); if (!s) break; const t = this.signTex(n.n); s.id = n; s.mt.map = t.m; s.mt.emissiveMap = t.m; s.mt.needsUpdate = true; s.p1.scale.set(t.w, 0.62, 1); s.p2.scale.set(t.w, 0.62, 1); s.g.position.set(n.x, this.E ? this.E.H(n.x, n.z) : 0, n.z); s.g.rotation.y = n.yaw; s.g.visible = true; }
  }
  /* round minimap: x = context, w = canvas px, R = metres shown from the centre, dpr = canvas px per css px */
  minimap(x, w, S, R, dpr, dt) {
    if (!this.on) return; const z = w / 2 / R, cs = Math.cos(S.yaw), sn = Math.sin(S.yaw), H = w / 2; const T = (px, pz) => { const dx = px - S.x, dz = pz - S.z; return [H + (dx * cs - dz * sn) * z, H + (dx * sn + dz * cs) * z]; };
    this.mt -= dt; const redo = this.mt <= 0; if (redo) this.mt = 0.35; const f1 = 11.5 * dpr, f2 = 10.5 * dpr;
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    if (redo) {
      const rc = [[H - 13 * dpr, H - 13 * dpr, H + 13 * dpr, H + 13 * dpr]]; const inC = (a, b, c, d) => Math.max(Math.hypot(a - H, b - H), Math.hypot(c - H, b - H), Math.hypot(a - H, d - H), Math.hypot(c - H, d - H)) < H - 3 * dpr; const hit = q => rc.some(r => q[0] < r[2] && q[2] > r[0] && q[1] < r[3] && q[3] > r[1]);
      const keepN = new Set(this.mini.map(m => m.n)), keepR = new Set(this.miniR.map(m => m.o)); this.mini = []; this.miniR = []; const seen = new Set();
      const c = this.near(this.g, S.x, S.z, R).map(([d, n]) => [n.r * 90 + d * 0.5 - (keepN.has(n) ? 60 : 0), n]).sort((a, b) => a[0] - b[0]);
      const addN = max => { for (const [, n] of c) { if (this.mini.length >= max) break; if (seen.has(n.n)) continue; x.font = '700 ' + (n.r <= 1 ? f1 : f2) + 'px ' + FONT; const tw = x.measureText(n.n).width + 6 * dpr, th = 14 * dpr; let [a, b] = T(n.x, n.z); if (n.r <= 2) { const l = Math.hypot(a - H, b - H), m = H - tw / 2 - 5 * dpr; if (l > m && l < H) { a = H + (a - H) * m / l; b = H + (b - H) * m / l; } } const q = [a - tw / 2, b - th / 2, a + tw / 2, b + th / 2]; if (!inC(...q) || hit(q)) continue; rc.push(q); seen.add(n.n); this.mini.push({ n, ox: a - T(n.x, n.z)[0], oy: b - T(n.x, n.z)[1] }); } };
      addN(3); const rs = this.near(this.rg, S.x, S.z, R * 0.85).map(([d, o]) => [Math.abs(d - R * 0.42) + o.k * 14 - Math.min(o.l, 120) * 0.4 - (keepR.has(o) ? 90 : 0), o]).sort((a, b) => a[0] - b[0]);
      for (const [, o] of rs) { if (this.miniR.length >= 5) break; if (seen.has(o.n)) continue; x.font = '700 ' + f2 + 'px ' + FONT; const tw = x.measureText(o.n).width; const [a, b] = T(o.x, o.z); let an = o.a + S.yaw; const ex = Math.abs(Math.cos(an)) * tw / 2 + 6 * dpr, ey = Math.abs(Math.sin(an)) * tw / 2 + 6 * dpr; const q = [a - ex, b - ey, a + ex, b + ey]; if (!inC(...q) || hit(q)) continue; rc.push(q); seen.add(o.n); this.miniR.push({ o }); }
      addN(this.coarse ? 6 : 8);
    }
    for (const { o } of this.miniR) { const [a, b] = T(o.x, o.z); let an = (o.a + S.yaw) % Math.PI; if (an > Math.PI / 2) an -= Math.PI; if (an < -Math.PI / 2) an += Math.PI; x.save(); x.translate(a, b); x.rotate(an); this.text(x, o.n, 0, 0, '700 ' + f2 + 'px ' + FONT, '#5b4a1f', 3.2 * dpr); x.restore(); }
    for (const { n, ox, oy } of this.mini) { const [a, b] = T(n.x, n.z); this.text(x, n.n, a + ox, b + oy, '700 ' + (n.r <= 1 ? f1 : f2) + 'px ' + FONT, COL[n.k], 3.4 * dpr); }
  }
  text(x, t, a, b, font, col, lw) { x.font = font; x.lineWidth = lw; x.strokeStyle = 'rgba(255,255,255,.95)'; x.strokeText(t, a, b); x.fillStyle = col; x.fillText(t, a, b); }
  /* full map: P = metres -> px, mpp = metres per css px, vb = visible bounds, rc = rectangles already taken */
  bigmap(x, w, h, P, mpp, vb, dpr, rc) {
    if (!this.on) return; const lim = mpp > 22 ? 1 : mpp > 7 ? 2 : mpp > 2.2 ? 3 : 4; const f = r => (r === 0 ? 17 : r === 1 ? 14.5 : r === 2 ? 12.5 : 11.5) * dpr; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    const hit = q => rc.some(r => q[0] < r[2] && q[2] > r[0] && q[1] < r[3] && q[3] > r[1]); const inV = n => n.x > vb[0] && n.x < vb[2] && n.z > vb[1] && n.z < vb[3]; let cnt = 0; const pad = (mpp > 7 ? 12 : 5) * dpr;
    const put = n => { const [a, b] = P(n.x, n.z); x.font = '700 ' + f(n.r) + 'px ' + FONT; const tw = x.measureText(n.n).width / 2 + pad, th = f(n.r) / 2 + pad * 0.6; const q = [a - tw, b - th, a + tw, b + th]; if (q[0] < 0 || q[2] > w || q[1] < 0 || q[3] > h || hit(q)) return; rc.push(q); cnt++; if (n.r >= 2 && n.k !== 'area') { x.beginPath(); x.arc(a, b - f(n.r) * 0.95, 2.6 * dpr, 0, 7); x.fillStyle = COL[n.k]; x.fill(); } this.text(x, n.n, a, b, '700 ' + f(n.r) + 'px ' + FONT, COL[n.k], 4 * dpr); };
    const vis = this.names.filter(n => n.r <= lim && inV(n)).sort((a, b) => a.r - b.r || (a.k === 'area' ? 0 : 1) - (b.k === 'area' ? 0 : 1)); for (const n of vis) if (n.r <= 2) put(n);
    if (mpp < 9) { const kl = mpp > 4 ? 3 : mpp > 1.6 ? 4 : 5; const cx = (vb[0] + vb[2]) / 2, cz = (vb[1] + vb[3]) / 2, R = Math.hypot(vb[2] - vb[0], vb[3] - vb[1]) / 2; const used = new Map();
      for (const [, o] of this.near(this.rg, cx, cz, R).filter(e => e[1].k <= kl && inV(e[1])).map(e => [e[1].k * 300 - Math.min(e[1].l, 250) + e[0] * 0.2, e[1]]).sort((a, b) => a[0] - b[0])) { const us = used.get(o.n) || []; if (us.some(u => Math.hypot(u.x - o.x, u.z - o.z) < 420 * mpp)) continue; const [a, b] = P(o.x, o.z); x.font = '700 ' + 11.5 * dpr + 'px ' + FONT; const tw = x.measureText(o.n).width / 2; let an = o.a % Math.PI; if (an > Math.PI / 2) an -= Math.PI; if (an < -Math.PI / 2) an += Math.PI; const ex = Math.abs(Math.cos(an)) * tw + 7 * dpr, ey = Math.abs(Math.sin(an)) * tw + 7 * dpr, q = [a - ex, b - ey, a + ex, b + ey]; if (hit(q)) continue; rc.push(q); us.push(o); used.set(o.n, us); x.save(); x.translate(a, b); x.rotate(an); this.text(x, o.n, 0, 0, '700 ' + 11.5 * dpr + 'px ' + FONT, '#7a5a10', 3.6 * dpr); x.restore(); } }
    for (const n of vis) if (n.r > 2) { if (cnt > 160) break; put(n); }
  }
}
