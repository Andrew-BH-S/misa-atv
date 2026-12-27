import * as THREE from './three.module.min.js';

export const TS = 400;
const col = c => new THREE.Color(c).toArray();
let seed = 987654321;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

class Buf {
  constructor(wuv) { this.p = []; this.n = []; this.c = []; this.u = []; this.w = wuv; }
  tri(a, b, c, n, cl, ua, ub, uc) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * n[0] + cy * n[1] + cz * n[2] < 0) { const t = b; b = c; c = t; const tu = ub; ub = uc; uc = tu; }
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.n.push(n[0], n[1], n[2], n[0], n[1], n[2], n[0], n[1], n[2]);
    this.c.push(cl[0], cl[1], cl[2], cl[0], cl[1], cl[2], cl[0], cl[1], cl[2]);
    if (this.w) this.u.push(a[0] * 0.125, a[2] * 0.125, b[0] * 0.125, b[2] * 0.125, c[0] * 0.125, c[2] * 0.125); else this.u.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.computeBoundingSphere();
    return g;
  }
}
const Z0 = [0, 0];
const UP = [0, 1, 0];

export function buildWorld(D, scene, onProgress) {
  const layers = { cover: new Map(), water: new Map(), side: new Map(), road: new Map(), mark: new Map(), bld: new Map(), lamp: new Map() };
  const get = (L, x, z) => { const k = Math.floor(x / TS) + ',' + Math.floor(z / TS); let b = layers[L].get(k); if (!b) { b = new Buf(L === 'cover' || L === 'water' || L === 'side' || L === 'road' || L === 'mark'); layers[L].set(k, b); } return b; };
  const trees = new Map(), parked = new Map(), treeHash = new Map();
  const addTree = (x, z, s, c) => { getL(trees, x, z).push([x, z, s, c]); const hk = Math.floor(x / 6) + ',' + Math.floor(z / 6); (treeHash.get(hk) || treeHash.set(hk, []).get(hk)).push([x, z]); };
  const getL = (m, x, z) => { const k = Math.floor(x / TS) + ',' + Math.floor(z / TS); let a = m.get(k); if (!a) { a = []; m.set(k, a); } return a; };

  /* ---- ribbons ---- */
  function ribbon(L, pts, w, y, cl) {
    const n = pts.length / 2; if (n < 2) return;
    const nx = [], nz = [];
    const sn = [];
    for (let i = 0; i < n - 1; i++) { const dx = pts[i * 2 + 2] - pts[i * 2], dz = pts[i * 2 + 3] - pts[i * 2 + 1]; const l = Math.hypot(dx, dz) || 1; sn.push([dz / l, -dx / l]); }
    for (let i = 0; i < n; i++) {
      let ax, az;
      if (i === 0) [ax, az] = sn[0]; else if (i === n - 1) [ax, az] = sn[n - 2];
      else { ax = sn[i - 1][0] + sn[i][0]; az = sn[i - 1][1] + sn[i][1]; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l; const d = Math.max(0.55, ax * sn[i][0] + az * sn[i][1]); ax /= d; az /= d; }
      nx.push(ax * w / 2); nz.push(az * w / 2);
    }
    for (let i = 0; i < n - 1; i++) {
      const x0 = pts[i * 2], z0 = pts[i * 2 + 1], x1 = pts[i * 2 + 2], z1 = pts[i * 2 + 3];
      const b = get(L, (x0 + x1) / 2, (z0 + z1) / 2);
      const a = [x0 + nx[i], y, z0 + nz[i]], bb = [x0 - nx[i], y, z0 - nz[i]], c = [x1 + nx[i + 1], y, z1 + nz[i + 1]], d = [x1 - nx[i + 1], y, z1 - nz[i + 1]];
      b.tri(a, bb, c, UP, cl, Z0, Z0, Z0); b.tri(bb, d, c, UP, cl, Z0, Z0, Z0);
    }
  }
  function dashed(L, pts, w, y, cl, on, off, off2) {
    const n = pts.length / 2; let draw = true, rem = on;
    for (let i = 0; i < n - 1; i++) {
      const x0 = pts[i * 2], z0 = pts[i * 2 + 1], x1 = pts[i * 2 + 2], z1 = pts[i * 2 + 3];
      const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz); if (len < 0.01) continue;
      const ux = dx / len, uz = dz / len, nx = uz, nz = -ux; let pos = 0;
      while (pos < len) {
        const step = Math.min(rem, len - pos);
        if (draw) {
          const sx = x0 + ux * pos + nx * off2, sz = z0 + uz * pos + nz * off2, ex = sx + ux * step, ez = sz + uz * step, hw = w / 2;
          const b = get(L, sx, sz);
          const A = [sx + nx * hw, y, sz + nz * hw], B = [sx - nx * hw, y, sz - nz * hw], Cc = [ex + nx * hw, y, ez + nz * hw], Dd = [ex - nx * hw, y, ez - nz * hw];
          b.tri(A, B, Cc, UP, cl, Z0, Z0, Z0); b.tri(B, Dd, Cc, UP, cl, Z0, Z0, Z0);
        }
        pos += step; rem -= step; if (rem <= 1e-6) { draw = !draw; rem = draw ? on : off; }
      }
    }
  }
  const C = { side: col('#cfcac0'), a1: col('#80858b'), a2: col('#8a8e94'), a3: col('#979ba1'), foot: col('#cdc4b2'), cyc: col('#3a9470'), yel: col('#e8c445'), wht: col('#e9e9e2') };
  const roadList = [];
  D.roads.forEach((r, i) => {
    if (r.k === 0) return; // motorway not rideable, drawn darker below
    const pts = r.p; if (pts.length < 4) return;
    const w = r.w;
    if (r.k <= 4 && w >= 5) ribbon('side', pts, w + 5, 0.03, C.side);
    if (r.k === 6) ribbon('road', pts, w, 0.06, C.foot);
    else if (r.k === 7) ribbon('road', pts, w, 0.075, C.cyc);
    else ribbon('road', pts, w, 0.06, r.k <= 3 ? C.a1 : r.k === 4 ? C.a2 : C.a3);
    if (r.k <= 3 && w >= 8) { dashed('mark', pts, 0.13, 0.1, C.yel, 1e5, 0, 0.14); dashed('mark', pts, 0.13, 0.1, C.yel, 1e5, 0, -0.14); }
    else if (r.k === 4 && w >= 6.5) dashed('mark', pts, 0.12, 0.1, C.wht, 3, 6, 0);
    if (r.k === 7) dashed('mark', pts, 0.1, 0.1, C.wht, 4, 5, 0);
    roadList.push(i);
  });
  for (const r of D.roads) if (r.k === 0 && r.p.length >= 4) ribbon('road', r.p, r.w, 0.05, col('#3a3c40'));
  onProgress && onProgress(0.25);

  /* ---- polygons: green + water ---- */
  const GC = [col('#a9c98a'), col('#6f9f5f'), col('#bfc388'), col('#c8d8a8')];
  const poly = (L, flat, y, cl) => {
    const pts = []; for (let i = 0; i < flat.length; i += 2) pts.push(new THREE.Vector2(flat[i], flat[i + 1]));
    if (pts.length < 3) return;
    let tri; try { tri = THREE.ShapeUtils.triangulateShape(pts, []); } catch (e) { return; }
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cz = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    const b = get(L, cx, cz);
    for (const t of tri) b.tri([pts[t[0]].x, y, pts[t[0]].y], [pts[t[1]].x, y, pts[t[1]].y], [pts[t[2]].x, y, pts[t[2]].y], UP, cl, Z0, Z0, Z0);
  };
  const greens = [];
  for (const g of D.grn) { poly('cover', g.p, 0.015 + g.c * 0.003, GC[g.c]); if (g.c !== 2) greens.push(g); }
  const WC = col('#ffffff');
  for (const w of D.wtr) {
    if (w.a) poly('water', w.p, 0.05, WC);
    else { const ww = w.hw ? w.hw * 2 : (w.w >= 60 ? 520 : w.w); if (w.p.length >= 4) ribbon('water', w.p, ww, 0.05, WC); }
  }
  onProgress && onProgress(0.4);

  /* ---- buildings ---- */
  const PAL = ['#ece8df', '#dcd6c9', '#cfd6dc', '#e4d3c0', '#c8ced4', '#c4b3a2'].map(col);
  const ACC = ['#c7634f', '#4f7fb0', '#d0a64a', '#5f9a78', '#8b6fb0', '#cf7f9a'].map(col);
  const ROOF = col('#8d9094'), ROOF2 = col('#a8796a');
  for (const bd of D.blds) {
    const p = bd.p, n = p.length / 2; if (n < 3) continue;
    let A2 = 0, cx = 0, cz = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; A2 += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; cx += p[i * 2]; cz += p[i * 2 + 1]; }
    cx /= n; cz /= n; const sgn = A2 > 0 ? 1 : -1;
    const buf = get('bld', cx, cz);
    const base = PAL[bd.c]; const v = 0.92 + hash(Math.round(cx), Math.round(cz)) * 0.12;
    const wc = [base[0] * v, base[1] * v, base[2] * v];
    const acc = bd.t && bd.h > 20 ? ACC[(Math.abs(Math.round(cx * 3 + cz)) % 6)] : null;
    const split = acc ? bd.h - 3.6 : bd.h;
    let u = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n; const x0 = p[i * 2], z0 = p[i * 2 + 1], x1 = p[j * 2], z1 = p[j * 2 + 1];
      const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz); if (len < 0.05) continue;
      const nm = [sgn * dz / len, 0, -sgn * dx / len];
      const u1 = u + len;
      buf.tri([x0, 0, z0], [x1, 0, z1], [x1, split, z1], nm, wc, [u, 0], [u1, 0], [u1, split]);
      buf.tri([x0, 0, z0], [x1, split, z1], [x0, split, z0], nm, wc, [u, 0], [u1, split], [u, split]);
      if (acc) { buf.tri([x0, split, z0], [x1, split, z1], [x1, bd.h, z1], nm, acc, [-9999, 0], [-9999, 0], [-9999, 0]); buf.tri([x0, split, z0], [x1, bd.h, z1], [x0, bd.h, z0], nm, acc, [-9999, 0], [-9999, 0], [-9999, 0]); }
      u = u1;
    }
    const pts = []; for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(p[i * 2], p[i * 2 + 1]));
    let tri; try { tri = THREE.ShapeUtils.triangulateShape(pts, []); } catch (e) { tri = []; }
    const rc = bd.h < 12 && !bd.t ? ROOF2 : ROOF;
    for (const t of tri) buf.tri([pts[t[0]].x, bd.h, pts[t[0]].y], [pts[t[1]].x, bd.h, pts[t[1]].y], [pts[t[2]].x, bd.h, pts[t[2]].y], UP, rc, [-9999, 0], [-9999, 0], [-9999, 0]);
  }
  onProgress && onProgress(0.65);

  /* ---- trees, lamps, parked cars along roads ---- */
  let treeCount = 0, parkedCount = 0;
  const parkedHash = new Map();
  const TCOL = ['#5f9a4a', '#79a84e', '#4f8a47', '#c9a43c', '#d98f3a', '#8fb05a'];
  const LAMPC = col('#c9ccd0');
  const lampBox = (b, x, z, ang) => {
    const h = 6.5, w = 0.09; const hx = w, hz = w;
    const a = [x - hx, 0, z - hz], c = [x + hx, 0, z - hz], d = [x + hx, 0, z + hz], e = [x - hx, 0, z + hz];
    const top = h;
    const quads = [[a, c], [c, d], [d, e], [e, a]];
    for (const [p, q] of quads) { const nm = [(p[2] - q[2]), 0, -(p[0] - q[0])]; b.tri(p, q, [q[0], top, q[2]], nm, LAMPC, Z0, Z0, Z0); b.tri(p, [q[0], top, q[2]], [p[0], top, p[2]], nm, LAMPC, Z0, Z0, Z0); }
    // arm + head
    const ax = Math.cos(ang) * 1.6, az = Math.sin(ang) * 1.6;
    const hd = col('#fff1c2');
    const H = [[x, top, z], [x + ax, top, z + az], [x + ax, top - 0.25, z + az], [x, top - 0.25, z]];
    b.tri(H[0], H[1], H[2], [0, -1, 0], hd, Z0, Z0, Z0); b.tri(H[0], H[2], H[3], [0, -1, 0], hd, Z0, Z0, Z0);
    b.tri(H[0], H[1], H[2], [0, 1, 0], LAMPC, Z0, Z0, Z0); b.tri(H[0], H[2], H[3], [0, 1, 0], LAMPC, Z0, Z0, Z0);
  };
  D.roads.forEach(r => {
    if (r.k === 0 || r.k >= 6 && r.k !== 7) return; const pts = r.p; const n = pts.length / 2; if (n < 2) return;
    const half = r.w / 2;
    let acc = 0, nextTree = rnd() * 8, nextLamp = rnd() * 30, nextPark = 6 + rnd() * 10;
    for (let i = 0; i < n - 1; i++) {
      const x0 = pts[i * 2], z0 = pts[i * 2 + 1], dx = pts[i * 2 + 2] - x0, dz = pts[i * 2 + 3] - z0, len = Math.hypot(dx, dz); if (len < 0.1) continue;
      const ux = dx / len, uz = dz / len, nx = uz, nz = -ux;
      for (let s = 0; s < len;) {
        const step = Math.min(len - s, 2); s += step; acc += step;
        const px = x0 + ux * s, pz = z0 + uz * s;
        if (acc >= nextTree) {
          nextTree = acc + 9 + rnd() * 9;
          if (r.k <= 5 && r.w >= 5 && treeCount < 14000 && rnd() < 0.8) {
            for (const sd of [1, -1]) if (rnd() < 0.8) { const off = half + 1.6 + rnd() * 0.5; addTree(px + nx * off * sd, pz + nz * off * sd, 0.75 + rnd() * 0.6, (rnd() * 6) | 0); treeCount++; }
          } else if (r.k === 7 && treeCount < 14000 && rnd() < 0.45) { const sd = rnd() < 0.5 ? 1 : -1; const off = half + 2.2; addTree(px + nx * off * sd, pz + nz * off * sd, 0.8 + rnd() * 0.6, (rnd() * 6) | 0); treeCount++; }
        }
        if (r.k >= 1 && r.k <= 4 && acc >= nextLamp) {
          nextLamp = acc + 32; if (r.w >= 6) { const sd = (Math.floor(acc / 32) % 2) ? 1 : -1; const off = half + 0.9; lampBox(get('lamp', px, pz), px + nx * off * sd, pz + nz * off * sd, Math.atan2(-nz * sd, -nx * sd)); }
        }
        if ((r.k === 4 || r.k === 3 || r.k === 5) && r.w >= 4 && acc >= nextPark && parkedCount < 2600) {
          nextPark = acc + 6.5 + rnd() * 14;
          if (rnd() < 0.5) { const sd = rnd() < 0.5 ? 1 : -1; const off = half - 1.05; const X = px + nx * off * sd, Zp = pz + nz * off * sd; getL(parked, X, Zp).push([X, Zp, Math.atan2(ux, uz), (rnd() * 8) | 0]); parkedCount++; const hk = Math.floor(X / 6) + ',' + Math.floor(Zp / 6); (parkedHash.get(hk) || parkedHash.set(hk, []).get(hk)).push([X, Zp]); }
        }
      }
    }
  });
  // park/forest trees
  for (const g of greens) {
    if (g.c === 3) continue; const p = g.p, n = p.length / 2; if (n < 3) continue;
    let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9, A2 = 0;
    for (let i = 0; i < n; i++) { minx = Math.min(minx, p[i * 2]); maxx = Math.max(maxx, p[i * 2]); minz = Math.min(minz, p[i * 2 + 1]); maxz = Math.max(maxz, p[i * 2 + 1]); const j = (i + 1) % n; A2 += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; }
    const area = Math.abs(A2) / 2; if (area < 300 || area > 600000) continue;
    const per = g.c === 1 ? 110 : 520; let cnt = Math.min(Math.floor(area / per), 220);
    for (let k = 0, tries = 0; k < cnt && tries < cnt * 6; tries++) {
      const x = minx + rnd() * (maxx - minx), z = minz + rnd() * (maxz - minz); if (!pip(p, x, z) || treeCount > 16000) continue; addTree(x, z, 0.8 + rnd() * 0.9, (rnd() * 6) | 0); treeCount++; k++;
    }
  }
  onProgress && onProgress(0.85);

  /* ---- materials & meshes ---- */
  const mkTex = (size, draw, rep = true) => { const cv = document.createElement('canvas'); cv.width = cv.height = size; const x = cv.getContext('2d'); draw(x, size); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const noise = (x, s, n, a0, a1, cs) => { for (let i = 0; i < n; i++) { const v = a0 + Math.random() * (a1 - a0); x.fillStyle = cs ? cs(v) : 'rgba(' + v + ',' + v + ',' + v + ',0.5)'; const r = 0.5 + Math.random() * 1.5; x.fillRect(Math.random() * s, Math.random() * s, r, r); } };
  const texAsph = mkTex(256, (x, s) => { x.fillStyle = '#d4d4d4'; x.fillRect(0, 0, s, s); noise(x, s, 5000, 150, 255); noise(x, s, 800, 0, 70); x.strokeStyle = 'rgba(40,40,40,.35)'; x.lineWidth = 1; for (let i = 0; i < 4; i++) { x.beginPath(); let px = Math.random() * s, py = Math.random() * s; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (Math.random() - .5) * 40; py += (Math.random() - .5) * 40; x.lineTo(px, py); } x.stroke(); } });
  const texGrass = mkTex(256, (x, s) => { x.fillStyle = '#c9d0b8'; x.fillRect(0, 0, s, s); for (let i = 0; i < 3500; i++) { const g = 150 + Math.random() * 90; x.strokeStyle = 'rgba(' + (g - 50) + ',' + g + ',' + (g - 80) + ',0.45)'; x.lineWidth = 1; const px = Math.random() * s, py = Math.random() * s; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (Math.random() - .5) * 3, py - 2 - Math.random() * 4); x.stroke(); } noise(x, s, 600, 100, 160, v => 'rgba(' + (v - 40) + ',' + v + ',' + (v - 60) + ',0.4)'); });
  const texPave = mkTex(128, (x, s) => { x.fillStyle = '#d8d4cb'; x.fillRect(0, 0, s, s); noise(x, s, 1500, 150, 240); x.strokeStyle = 'rgba(90,86,80,.55)'; x.lineWidth = 1.2; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(0, i * s / 4); x.lineTo(s, i * s / 4); x.stroke(); x.beginPath(); x.moveTo(i * s / 4 + (i % 2) * 8, 0); x.lineTo(i * s / 4 + (i % 2) * 8, s); x.stroke(); } });
  const texWater = mkTex(256, (x, s) => { x.fillStyle = '#8080ff'; x.fillRect(0, 0, s, s); for (let i = 0; i < 700; i++) { const px = Math.random() * s, py = Math.random() * s, r = 4 + Math.random() * 14; const gr = x.createRadialGradient(px, py, 0, px, py, r); const a = Math.random() < .5; gr.addColorStop(0, a ? 'rgba(170,150,255,.5)' : 'rgba(90,110,255,.5)'); gr.addColorStop(1, 'rgba(128,128,255,0)'); x.fillStyle = gr; x.fillRect(px - r, py - r, r * 2, r * 2); } });
  texWater.colorSpace = THREE.NoColorSpace;
  const lam = (o) => new THREE.MeshLambertMaterial(Object.assign({ vertexColors: true }, o));
  const mats = {
    cover: lam({ map: texGrass, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 0 }),
    water: new THREE.MeshPhongMaterial({ color: '#4c88ad', specular: '#ffffff', shininess: 120, normalMap: texWater, normalScale: new THREE.Vector2(0.45, 0.45), transparent: true, opacity: 0.88, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    side: lam({ map: texPave, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    road: lam({ map: texAsph, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    mark: lam({ polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    lamp: lam({ side: THREE.DoubleSide }),
    bld: lam({ side: THREE.DoubleSide }),
  };
  const uNight = { value: 0 };
  mats.bld.onBeforeCompile = s => {
    s.uniforms.uNight = uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;uniform float uNight;')
      .replace('#include <color_fragment>', `#include <color_fragment>
float win = 0.0; float lit = 0.0;
if (vW.x > -5000.0) { vec2 f = vec2(fract(vW.x / 3.1), fract(vW.y / 3.0)); win = step(.2, f.x) * step(f.x, .8) * step(.3, f.y) * step(f.y, .82) * step(3.0, vW.y);
  vec2 id = vec2(floor(vW.x / 3.1), floor(vW.y / 3.0)); lit = step(.58, fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453));
  float fl = smoothstep(.0, .06, f.y) * smoothstep(1., .94, f.y); vec3 glass = mix(vec3(.15, .21, .29), vec3(.32, .42, .52), fract(sin(dot(id, vec2(4.1, 9.7))) * 931.7) * .8);
  diffuseColor.rgb *= mix(.7, 1., smoothstep(0., 8., vW.y)) * (.9 + .1 * fl); diffuseColor.rgb = mix(diffuseColor.rgb, glass, win * .85); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, .82, .45) * win * lit * uNight * .9;');
  };
  const root = new THREE.Group(); scene.add(root);
  const order = ['cover', 'water', 'side', 'road', 'mark', 'bld', 'lamp'];
  for (const L of order) for (const [k, b] of layers[L]) { if (!b.p.length) continue; const m = new THREE.Mesh(b.geo(), mats[L]); m.matrixAutoUpdate = false; m.frustumCulled = true; m.userData.L = L; m.receiveShadow = L !== 'water'; m.castShadow = L === 'bld' || L === 'lamp'; root.add(m); }

  // trees (instanced per tile)
  const treeGeo = makeTreeGeo(), carGeo = makeCarGeo();
  const tm = new THREE.MeshLambertMaterial({ vertexColors: true });
  const tmp = new THREE.Object3D(), cc = new THREE.Color();
  for (const [k, arr] of trees) {
    const im = new THREE.InstancedMesh(treeGeo, tm, arr.length);
    arr.forEach((t, i) => { tmp.position.set(t[0], 0, t[1]); tmp.rotation.set(0, t[0] * 7.3, 0); tmp.scale.set(t[2], t[2] * (0.9 + (t[3] % 3) * 0.12), t[2]); tmp.updateMatrix(); im.setMatrixAt(i, tmp.matrix); cc.set(TCOL[t[3]]); im.setColorAt(i, cc); });
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = true; im.receiveShadow = true; root.add(im);
  }
  const CARC = ['#f2f2f0', '#2b2e33', '#9aa0a6', '#c9372c', '#2f5d9b', '#d8d3c4', '#4a4f55', '#7a1f1f'];
  const cm = new THREE.MeshLambertMaterial({ vertexColors: true });
  for (const [k, arr] of parked) {
    const im = new THREE.InstancedMesh(carGeo, cm, arr.length);
    arr.forEach((t, i) => { tmp.position.set(t[0], 0, t[1]); tmp.rotation.set(0, t[2], 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); im.setMatrixAt(i, tmp.matrix); cc.set(CARC[t[3]]); im.setColorAt(i, cc); });
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = true; root.add(im);
  }
  onProgress && onProgress(1);
  return { root, uNight, waterMat: mats.water, texGrass, carGeo, carMat: cm, parkedHash, treeHash, treeCount, parkedCount, CARC };
}

export function pip(p, x, z) {
  let ins = false; const n = p.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = p[i * 2], zi = p[i * 2 + 1], xj = p[j * 2], zj = p[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) ins = !ins;
  }
  return ins;
}

function merge(list) {
  const P = [], N = [], Cc = [];
  for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); Cc.push(...g.attributes.color.array); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
  return g;
}
function paint(g, c) { const n = g.attributes.position.count; const a = []; for (let i = 0; i < n; i++) a.push(c[0], c[1], c[2]); g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); return g; }
export function makeTreeGeo() {
  const trunk = paint(new THREE.CylinderGeometry(0.12, 0.2, 2.6, 5).translate(0, 1.3, 0), col('#6b4f3a'));
  const crown = paint(new THREE.IcosahedronGeometry(1.9, 0).scale(1, 1.15, 1).translate(0, 4.0, 0), [1, 1, 1]);
  return merge([trunk, crown]);
}
export function makeCarGeo() {
  const body = paint(new THREE.BoxGeometry(1.8, 0.75, 4.3).translate(0, 0.65, 0), [1, 1, 1]);
  const cab = paint(new THREE.BoxGeometry(1.6, 0.62, 2.3).translate(0, 1.3, -0.2), col('#3b4048'));
  const wh = []; for (const x of [-0.9, 0.9]) for (const z of [-1.4, 1.4]) wh.push(paint(new THREE.CylinderGeometry(0.34, 0.34, 0.25, 8).rotateZ(Math.PI / 2).translate(x, 0.34, z), col('#111214')));
  return merge([body, cab, ...wh]);
}
export function makePedGeo() {
  const body = paint(new THREE.CylinderGeometry(0.2, 0.22, 0.85, 6).translate(0, 0.95, 0), [1, 1, 1]);
  const leg = paint(new THREE.CylinderGeometry(0.16, 0.16, 0.55, 6).translate(0, 0.28, 0), col('#2a2f3a'));
  const head = paint(new THREE.SphereGeometry(0.14, 8, 6).translate(0, 1.53, 0), col('#e1b894'));
  return merge([body, leg, head]);
}
