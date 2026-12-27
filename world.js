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

export function roadGrid(D) { // distance from a point to the closest road edge (negative = on a road)
  const C = 24, g = new Map(); for (const r of D.roads) { const p = r.p, h = r.w / 2; for (let i = 0; i < p.length / 2 - 1; i++) { const s = [p[i * 2], p[i * 2 + 1], p[i * 2 + 2], p[i * 2 + 3], h]; const x0 = Math.floor((Math.min(s[0], s[2]) - h - 3) / C), x1 = Math.floor((Math.max(s[0], s[2]) + h + 3) / C), z0 = Math.floor((Math.min(s[1], s[3]) - h - 3) / C), z1 = Math.floor((Math.max(s[1], s[3]) + h + 3) / C); for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = x * 100003 + z; const a = g.get(k); a ? a.push(s) : g.set(k, [s]); } } }
  return (x, z) => { const a = g.get(Math.floor(x / C) * 100003 + Math.floor(z / C)); let b = 99; if (a) for (const s of a) { const dx = s[2] - s[0], dz = s[3] - s[1], l = dx * dx + dz * dz; let t = l ? ((x - s[0]) * dx + (z - s[1]) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t) - s[4]; if (d < b) b = d; } return b; };
}
export function buildWorld(D, scene, onProgress, E) {
  const gap = roadGrid(D), onCourse = roadGrid({ roads: (D.courses || []).map(c => ({ p: c.p, w: 5 })) }); let trL = 0, pkL = 0; for (const r of D.roads) { let l = 0; for (let i = 2; i < r.p.length; i += 2) l += Math.hypot(r.p[i] - r.p[i - 2], r.p[i + 1] - r.p[i - 1]); if (r.k >= 1 && r.k <= 5 && r.w >= 5) trL += l; if (r.k >= 3 && r.k <= 4 && r.w >= 6) pkL += l; }
  const TK = Math.min(1, 13000 / (trL / 13.5 * 1.28)), PK = Math.min(1, 2500 / (pkL / 13.5 * 0.5));
  const layers = { deck: new Map(), tube: new Map(), side: new Map(), shd: new Map(), road: new Map(), mark: new Map(), bld: new Map(), lamp: new Map() };
  const get = (L, x, z) => { const k = Math.floor(x / TS) + ',' + Math.floor(z / TS); let b = layers[L].get(k); if (!b) { b = new Buf(L === 'side' || L === 'shd' || L === 'road' || L === 'mark'); layers[L].set(k, b); } return b; };
  const trees = new Map(), parked = new Map(), treeHash = new Map();
  const addTree = (x, z, s, c) => { if (gap(x, z) < 0.7) return; getL(trees, x, z).push([x, z, s, c, E.H(x, z) - 0.12]); const hk = Math.floor(x / 6) + ',' + Math.floor(z / 6); (treeHash.get(hk) || treeHash.set(hk, []).get(hk)).push([x, z]); };
  const getL = (m, x, z) => { const k = Math.floor(x / TS) + ',' + Math.floor(z / TS); let a = m.get(k); if (!a) { a = []; m.set(k, a); } return a; };

  /* ---- roads draped over the terrain ----
     fine(ri): the road's centre line with the height of both edges, split only where the ground bends */
  const fineC = new Map();
  function fine(ri) {
    let F = fineC.get(ri); if (F) return F; const r = D.roads[ri], p = r.p, n = p.length / 2, hw = r.w / 2, pt = [];
    const push = (x, z, nx, nz, vi, t, kd) => { if (kd) { const y = E.roadY(ri, vi, t, x, z); pt.push([x, z, y, y, kd]); } else pt.push([x, z, E.H(x + nx * hw, z + nz * hw), E.H(x - nx * hw, z - nz * hw), 0]); };
    for (let i = 0; i < n - 1; i++) {
      const x0 = p[i * 2], z0 = p[i * 2 + 1], dx = p[i * 2 + 2] - x0, dz = p[i * 2 + 3] - z0, l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l, k = E.parts(ri, i), run = [];
      const at = t => { const x = x0 + dx * t, z = z0 + dz * t, kd = E.kind(ri, i, Math.min(t, 0.9999)) || (t > 0 ? E.kind(ri, i, t - 1e-4) : i > 0 ? E.kind(ri, i - 1, 0.9999) : 0) || (t === 1 && i < n - 2 ? E.kind(ri, i + 1, 0) : 0); if (kd) { const y = E.roadY(ri, i, t, x, z), y2 = E.kind(ri, i, Math.min(t, 0.9999)) ? y : E.roadY(ri, i, Math.max(0, t - 1e-4), x, z); return [x, z, Math.max(y, y2), Math.max(y, y2), kd, t]; } return [x, z, E.H(x + nx * hw, z + nz * hw), E.H(x - nx * hw, z - nz * hw), 0, t]; };
      const split = (a, b, d) => { const m = at((a[5] + b[5]) / 2); if (d < 3 && l * (b[5] - a[5]) > 3 && Math.max(Math.abs(m[2] - (a[2] + b[2]) / 2), Math.abs(m[3] - (a[3] + b[3]) / 2)) > 0.045) { split(a, m, d + 1); run.push(m); split(m, b, d + 1); } };
      let a = at(0); run.push(a); for (let j = 1; j <= k; j++) { const b = at(j / k); if (!a[4] || !b[4]) split(a, b, 0); run.push(b); a = b; }
      const out = [run[0]]; let s0 = 0; for (let e = 2; e < run.length; e++) { const A = run[s0], B = run[e]; let ok = A[4] === B[4]; for (let q = s0 + 1; q < e && ok; q++) { const t = (run[q][5] - A[5]) / (B[5] - A[5] || 1); if (run[q][4] !== A[4] || Math.abs(run[q][2] - A[2] - (B[2] - A[2]) * t) > 0.03 || Math.abs(run[q][3] - A[3] - (B[3] - A[3]) * t) > 0.03) ok = false; } if (!ok) { s0 = e - 1; out.push(run[s0]); } } out.push(run[run.length - 1]);
      for (let q = i ? 1 : 0; q < out.length; q++) pt.push(out[q]);
    }
    F = { p: new Float64Array(pt.length * 2), l: new Float32Array(pt.length), r: new Float32Array(pt.length), k: new Uint8Array(pt.length) }; pt.forEach((q, i) => { F.p[i * 2] = q[0]; F.p[i * 2 + 1] = q[1]; F.l[i] = q[2]; F.r[i] = q[3]; F.k[i] = q[4]; }); fineC.set(ri, F); return F;
  }
  const normals = pts => { const n = pts.length / 2, nx = [], nz = [], sn = []; for (let i = 0; i < n - 1; i++) { const dx = pts[i * 2 + 2] - pts[i * 2], dz = pts[i * 2 + 3] - pts[i * 2 + 1]; const l = Math.hypot(dx, dz) || 1; sn.push([dz / l, -dx / l]); }
    for (let i = 0; i < n; i++) { let ax, az; if (i === 0) [ax, az] = sn[0]; else if (i === n - 1) [ax, az] = sn[n - 2]; else { ax = sn[i - 1][0] + sn[i][0]; az = sn[i - 1][1] + sn[i][1]; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l; const d = Math.max(0.55, ax * sn[i][0] + az * sn[i][1]); ax /= d; az /= d; } nx.push(ax); nz.push(az); } return [nx, nz]; };
  function ribbon(L, F, w, y, cl) {
    const pts = F.p, n = pts.length / 2; if (n < 2) return; const [nx, nz] = F.n || (F.n = normals(pts)), h = w / 2;
    for (let i = 0; i < n - 1; i++) {
      const x0 = pts[i * 2], z0 = pts[i * 2 + 1], x1 = pts[i * 2 + 2], z1 = pts[i * 2 + 3], b = get(L, (x0 + x1) / 2, (z0 + z1) / 2);
      const a = [x0 + nx[i] * h, F.l[i] + y, z0 + nz[i] * h], bb = [x0 - nx[i] * h, F.r[i] + y, z0 - nz[i] * h], c = [x1 + nx[i + 1] * h, F.l[i + 1] + y, z1 + nz[i + 1] * h], d = [x1 - nx[i + 1] * h, F.r[i + 1] + y, z1 - nz[i + 1] * h];
      b.tri(a, bb, c, UP, cl, Z0, Z0, Z0); b.tri(bb, d, c, UP, cl, Z0, Z0, Z0);
    }
  }
  function dashed(L, F, w, y, cl, on, off, off2) {
    const pts = F.p, n = pts.length / 2; let draw = true, rem = on;
    for (let i = 0; i < n - 1; i++) {
      const x0 = pts[i * 2], z0 = pts[i * 2 + 1], dx = pts[i * 2 + 2] - x0, dz = pts[i * 2 + 3] - z0, len = Math.hypot(dx, dz); if (len < 0.01) continue; const h0 = (F.l[i] + F.r[i]) / 2 + y, hs = ((F.l[i + 1] + F.r[i + 1]) / 2 + y - h0) / len;
      const ux = dx / len, uz = dz / len, nx = uz, nz = -ux; let pos = 0;
      while (pos < len) {
        const step = Math.min(rem, len - pos);
        if (draw) { const sx = x0 + ux * pos + nx * off2, sz = z0 + uz * pos + nz * off2, ex = sx + ux * step, ez = sz + uz * step, hw = w / 2, ya = h0 + hs * pos, yb = h0 + hs * (pos + step), b = get(L, sx, sz);
          const A = [sx + nx * hw, ya, sz + nz * hw], B = [sx - nx * hw, ya, sz - nz * hw], Cc = [ex + nx * hw, yb, ez + nz * hw], Dd = [ex - nx * hw, yb, ez - nz * hw]; b.tri(A, B, Cc, UP, cl, Z0, Z0, Z0); b.tri(B, Dd, Cc, UP, cl, Z0, Z0, Z0); }
        pos += step; rem -= step; if (rem <= 1e-6) { draw = !draw; rem = draw ? on : off; }
      }
    }
  }
  const CON = col('#b4b2ab'), COD = col('#8d8b85'), TUB = col('#77746d'), TUL = col('#fff0c0');
  const quad = (b, p, q, r, t, n, c) => { b.tri(p, q, r, n, c, Z0, Z0, Z0); b.tri(p, r, t, n, c, Z0, Z0, Z0); };
  function deck(F, hw) { // side walls, underside and piers of a bridge that really stands above the ground
    const pts = F.p, n = pts.length / 2, [nx, nz] = F.n; let acc = 0;
    for (let i = 0; i < n - 1; i++) { if (F.k[i] !== 1 || F.k[i + 1] !== 1) continue; const x0 = pts[i * 2], z0 = pts[i * 2 + 1], x1 = pts[i * 2 + 2], z1 = pts[i * 2 + 3], mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, my = (F.l[i] + F.l[i + 1]) / 2, gy = E.H(mx, mz), l = Math.hypot(x1 - x0, z1 - z0); if (my - gy < 1) continue; const b = get('deck', mx, mz), ya = F.l[i], yb = F.l[i + 1];
      for (const sd of [1, -1]) { const w = hw * sd, w2 = (hw + 0.28) * sd, N = [nx[i] * sd, 0, nz[i] * sd], P = (k, ww, y) => [k ? x1 + nx[i + 1] * ww : x0 + nx[i] * ww, y, k ? z1 + nz[i + 1] * ww : z0 + nz[i] * ww];
        quad(b, P(0, w2, ya - 1), P(1, w2, yb - 1), P(1, w2, yb + 0.95), P(0, w2, ya + 0.95), N, CON); quad(b, P(0, w, ya), P(1, w, yb), P(1, w, yb + 0.95), P(0, w, ya + 0.95), [-N[0], 0, -N[2]], CON); quad(b, P(0, w, ya + 0.95), P(1, w, yb + 0.95), P(1, w2, yb + 0.95), P(0, w2, ya + 0.95), UP, CON); }
      const w = hw + 0.28; quad(b, [x0 + nx[i] * w, ya - 1, z0 + nz[i] * w], [x1 + nx[i + 1] * w, yb - 1, z1 + nz[i + 1] * w], [x1 - nx[i + 1] * w, yb - 1, z1 - nz[i + 1] * w], [x0 - nx[i] * w, ya - 1, z0 - nz[i] * w], [0, -1, 0], COD);
      acc += l; if (my - gy > 3 && acc > 28) { acc = 0; const ux = (x1 - x0) / l, uz = (z1 - z0) / l, a = 0.9, c = hw * 0.75, q = [[-a, -c], [a, -c], [a, c], [-a, c]].map(([u, v]) => [mx + ux * u + nx[i] * v, mz + uz * u + nz[i] * v]); for (let e = 0; e < 4; e++) { const A = q[e], B = q[(e + 1) % 4]; quad(b, [A[0], gy - 2, A[1]], [B[0], gy - 2, B[1]], [B[0], my - 1, B[1]], [A[0], my - 1, A[1]], [B[1] - A[1], 0, A[0] - B[0]], COD); } }
    }
  }
  function tube(F, hw) { // lining of a mountain tunnel
    const pts = F.p, n = pts.length / 2, [nx, nz] = F.n, W = hw + 1.4, S2 = [[-W, -0.2], [-W, 3.6], [-W * 0.62, 5.6], [0, 6.2], [W * 0.62, 5.6], [W, 3.6], [W, -0.2]];
    for (let i = 0; i < n - 1; i++) { if (F.k[i] !== 2 || F.k[i + 1] !== 2) continue; const x0 = pts[i * 2], z0 = pts[i * 2 + 1], x1 = pts[i * 2 + 2], z1 = pts[i * 2 + 3], b = get('tube', (x0 + x1) / 2, (z0 + z1) / 2), P = (k, q) => [k ? x1 + nx[i + 1] * q[0] : x0 + nx[i] * q[0], (k ? F.l[i + 1] : F.l[i]) + q[1], k ? z1 + nz[i + 1] * q[0] : z0 + nz[i] * q[0]];
      for (let e = 0; e < 6; e++) quad(b, P(0, S2[e]), P(1, S2[e]), P(1, S2[e + 1]), P(0, S2[e + 1]), [0, -1, 0], e === 0 || e === 5 ? CON : TUB); for (const w of [-0.5, 0.5]) { const u = W * w; quad(b, P(0, [u - 0.18, 5.55]), P(1, [u - 0.18, 5.55]), P(1, [u + 0.18, 5.55]), P(0, [u + 0.18, 5.55]), [0, -1, 0], TUL); } }
  }
  const C = { side: col('#cfcac0'), a1: col('#80858b'), a2: col('#8a8e94'), a3: col('#979ba1'), foot: col('#cdc4b2'), cyc: col('#3a9470'), yel: col('#e8c445'), wht: col('#e9e9e2') };
  C.shoulder = col('#9a9486'); const towns = (D.pois || []).filter(p => /군청|면사무소|읍사무소|율곡농협/.test(p.n)); const inTown = p => { const m = (p.length >> 2) * 2; return towns.some(t => Math.hypot(t.x - p[m], t.z - p[m + 1]) < (/군청|읍/.test(t.n) ? 900 : 260)); };
  const roadList = [];
  D.roads.forEach((r, i) => {
    if (r.p.length < 4) return; const pts = r.p, w = r.w, F = fine(i); let ow = w / 2 + 0.3;
    if (r.k === 0) ribbon('road', F, w, 0.09, col('#4a4d52'));
    else {
      if (r.k <= 4 && w >= 5) { if (!D.rural || inTown(pts)) { ribbon('side', F, w + 5, 0.05, C.side); ow = w / 2 + 2.5; } else { ribbon('shd', F, w + 1.6, 0.05, C.shoulder); ow = w / 2 + 0.8; } }
      if (r.k === 6) ribbon('road', F, w, 0.1, C.foot);
      else if (r.k === 7) ribbon('road', F, w, 0.115, C.cyc);
      else ribbon('road', F, w, 0.1, r.k <= 3 ? C.a1 : r.k === 4 ? C.a2 : C.a3);
      if (r.k <= 3 && w >= 8) { dashed('mark', F, 0.13, 0.14, C.yel, 1e5, 0, 0.14); dashed('mark', F, 0.13, 0.14, C.yel, 1e5, 0, -0.14); }
      else if (r.k === 4 && w >= 6.5) dashed('mark', F, 0.12, 0.14, C.wht, 3, 6, 0);
      if (r.k === 7) dashed('mark', F, 0.1, 0.14, C.wht, 4, 5, 0);
      roadList.push(i);
    }
    if (r.b) deck(F, ow); if (F.k.includes(2)) tube(F, w / 2 + (r.k <= 4 ? 0.8 : 0.3)); fineC.delete(i);
  });
  onProgress && onProgress(0.25);

  const greens = D.grn.filter(g => g.c !== 2);
  onProgress && onProgress(0.4);

  /* ---- buildings ---- */
  const PAL = ['#ece8df', '#dcd6c9', '#cfd6dc', '#e4d3c0', '#c8ced4', '#c4b3a2'].map(col);
  const ACC = ['#c7634f', '#4f7fb0', '#d0a64a', '#5f9a78', '#8b6fb0', '#cf7f9a'].map(col);
  const RTILE = ['#3d5f8a', '#a5533a', '#5d636b', '#3f6b52', '#7d4a36', '#4a5058'].map(col);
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
    let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i += Math.max(1, n >> 3)) { const y = E.H(p[i * 2], p[i * 2 + 1]); if (y < lo) lo = y; if (y > hi) hi = y; } const g0 = Math.min(lo + 1.2, (lo + hi) / 2), top = g0 + bd.h, foot = lo - 0.8; const split = acc ? top - 3.6 : top; const vo = bd.h < 7 ? 3 : 0;
    let u = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n; const x0 = p[i * 2], z0 = p[i * 2 + 1], x1 = p[j * 2], z1 = p[j * 2 + 1];
      const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz); if (len < 0.05) continue;
      const nm = [sgn * dz / len, 0, -sgn * dx / len];
      const u1 = u + len;
      const vf = foot - g0 + vo, vs = split - g0 + vo; buf.tri([x0, foot, z0], [x1, foot, z1], [x1, split, z1], nm, wc, [u, vf], [u1, vf], [u1, vs]);
      buf.tri([x0, foot, z0], [x1, split, z1], [x0, split, z0], nm, wc, [u, vf], [u1, vs], [u, vs]);
      if (acc) { buf.tri([x0, split, z0], [x1, split, z1], [x1, top, z1], nm, acc, [-9999, 0], [-9999, 0], [-9999, 0]); buf.tri([x0, split, z0], [x1, top, z1], [x0, top, z0], nm, acc, [-9999, 0], [-9999, 0], [-9999, 0]); }
      u = u1;
    }
    if (n === 4 && (bd.r || D.rural && bd.h < 7)) { // pitched roof with eaves
      const q = [0, 1, 2, 3].map(i => [p[i * 2], p[i * 2 + 1]]); if (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) > Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1])) q.push(q.shift());
      const w = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), L = Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]); if (w > 2 && w < 16) {
        const lx = (q[2][0] - q[1][0]) / L, lz = (q[2][1] - q[1][1]) / L, wx = (q[1][0] - q[0][0]) / w, wz = (q[1][1] - q[0][1]) / w, e = 0.55, rh = Math.min(2.3, w * 0.27), y0 = top - rh * e / (w / 2), y1 = top + rh;
        const P = (i, a, b2, y) => [q[i][0] + wx * a + lx * b2, y, q[i][1] + wz * a + lz * b2]; const A = P(0, -e, -e, y0), B = P(1, e, -e, y0), Cc = P(2, e, e, y0), Dd = P(3, -e, e, y0), hip = Math.min(L * 0.22, w * 0.32) * ((bd.r || bd.c) % 2);
        const R0 = [cx - lx * (L / 2 + e - hip), y1, cz - lz * (L / 2 + e - hip)], R1 = [cx + lx * (L / 2 + e - hip), y1, cz + lz * (L / 2 + e - hip)]; const rc = RTILE[(bd.r || bd.c) % 6], sl = rh / (w / 2), N = (x, z) => { const l = Math.hypot(1, sl); return [x * sl / l, 1 / l, z * sl / l]; }, X9 = [-9999, 0];
        const nr = N(wx, wz), nl = N(-wx, -wz); buf.tri(B, Cc, R1, nr, rc, X9, X9, X9); buf.tri(B, R1, R0, nr, rc, X9, X9, X9); buf.tri(A, Dd, R1, nl, rc, X9, X9, X9); buf.tri(A, R1, R0, nl, rc, X9, X9, X9);
        const gc = hip ? rc : wc, f = hip ? 0.7 : 0; buf.tri(A, B, R0, [-lx, f, -lz], gc, X9, X9, X9); buf.tri(Dd, Cc, R1, [lx, f, lz], gc, X9, X9, X9); buf.tri(A, B, Cc, [0, -1, 0], wc, X9, X9, X9); buf.tri(A, Cc, Dd, [0, -1, 0], wc, X9, X9, X9); continue; } }
    const pts = []; for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(p[i * 2], p[i * 2 + 1]));
    let tri; try { tri = THREE.ShapeUtils.triangulateShape(pts, []); } catch (e) { tri = []; }
    const rc = bd.h < 12 && !bd.t ? ROOF2 : ROOF;
    for (const t of tri) buf.tri([pts[t[0]].x, top, pts[t[0]].y], [pts[t[1]].x, top, pts[t[1]].y], [pts[t[2]].x, top, pts[t[2]].y], UP, rc, [-9999, 0], [-9999, 0], [-9999, 0]);
  }
  onProgress && onProgress(0.65);

  /* ---- trees, lamps, parked cars along roads ---- */
  let treeCount = 0, parkedCount = 0;
  const parkedHash = new Map();
  const TCOL = ['#5f9a4a', '#79a84e', '#4f8a47', '#c9a43c', '#d98f3a', '#8fb05a'];
  const LAMPC = col('#c9ccd0');
  const lampBox = (b, x, z, ang, g) => {
    const h = g + 6.5, w = 0.09; const hx = w, hz = w;
    const f = g - 0.4, a = [x - hx, f, z - hz], c = [x + hx, f, z - hz], d = [x + hx, f, z + hz], e = [x - hx, f, z + hz];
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
  D.roads.forEach((r, ri) => {
    if (r.k === 0 || r.k >= 6 && r.k !== 7) return; const pts = r.p; const n = pts.length / 2; if (n < 2) return;
    const half = r.w / 2;
    let acc = 0, nextTree = rnd() * 8, nextLamp = rnd() * 30, nextPark = 6 + rnd() * 10;
    for (let i = 0; i < n - 1; i++) {
      const x0 = pts[i * 2], z0 = pts[i * 2 + 1], dx = pts[i * 2 + 2] - x0, dz = pts[i * 2 + 3] - z0, len = Math.hypot(dx, dz); if (len < 0.1) continue;
      const ux = dx / len, uz = dz / len, nx = uz, nz = -ux;
      for (let s = 0; s < len;) {
        const step = Math.min(len - s, 2); s += step; acc += step;
        const px = x0 + ux * s, pz = z0 + uz * s, kd = r.b ? 1 : E.kind(ri, i, Math.min(0.999, s / len)); if (kd === 2) continue;
        if (acc >= nextTree && !kd) {
          nextTree = acc + 9 + rnd() * 9;
          if (r.k <= 5 && r.w >= 5 && treeCount < 14000 && rnd() < 0.8 * TK) {
            for (const sd of [1, -1]) if (rnd() < 0.8) { const off = half + 1.6 + rnd() * 0.5; addTree(px + nx * off * sd, pz + nz * off * sd, 0.75 + rnd() * 0.6, (rnd() * 6) | 0); treeCount++; }
          } else if (r.k === 7 && treeCount < 14000 && rnd() < 0.45) { const sd = rnd() < 0.5 ? 1 : -1; const off = half + 2.2; addTree(px + nx * off * sd, pz + nz * off * sd, 0.8 + rnd() * 0.6, (rnd() * 6) | 0); treeCount++; }
        }
        if (r.k >= 1 && r.k <= 4 && acc >= nextLamp) {
          nextLamp = acc + 32; if (r.w >= 6) { const sd = (Math.floor(acc / 32) % 2) ? 1 : -1; const off = half + 0.9; if (kd || gap(px + nx * off * sd, pz + nz * off * sd) > 0.4) lampBox(get('lamp', px, pz), px + nx * off * sd, pz + nz * off * sd, Math.atan2(-nz * sd, -nx * sd), kd ? E.roadY(ri, i, s / len, px, pz) : E.H(px + nx * off * sd, pz + nz * off * sd)); }
        }
        if ((r.k === 4 || r.k === 3) && r.w >= 6 && !kd && acc >= nextPark && parkedCount < 2600) {
          nextPark = acc + 6.5 + rnd() * 14;
          if (rnd() < 0.5 * PK) { const sd = rnd() < 0.5 ? 1 : -1; const off = half - 0.75; const X = px + nx * off * sd, Zp = pz + nz * off * sd; if (onCourse(X, Zp) < 0) continue; const y1 = E.H(X + ux * 1.4, Zp + uz * 1.4), y2 = E.H(X - ux * 1.4, Zp - uz * 1.4); getL(parked, X, Zp).push([X, Zp, Math.atan2(ux, uz), (rnd() * 8) | 0, (y1 + y2) / 2 + 0.09, -Math.atan((y1 - y2) / 2.8)]); parkedCount++; const hk = Math.floor(X / 6) + ',' + Math.floor(Zp / 6); (parkedHash.get(hk) || parkedHash.set(hk, []).get(hk)).push([X, Zp]); }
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
  const texPave = mkTex(128, (x, s) => { x.fillStyle = '#d8d4cb'; x.fillRect(0, 0, s, s); noise(x, s, 1500, 150, 240); x.strokeStyle = 'rgba(90,86,80,.55)'; x.lineWidth = 1.2; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(0, i * s / 4); x.lineTo(s, i * s / 4); x.stroke(); x.beginPath(); x.moveTo(i * s / 4 + (i % 2) * 8, 0); x.lineTo(i * s / 4 + (i % 2) * 8, s); x.stroke(); } });
  texPave.repeat.set(4, 4); texAsph.repeat.set(2.5, 2.5);
  const lam = (o) => new THREE.MeshLambertMaterial(Object.assign({ vertexColors: true }, o));
  const mats = {
    deck: lam({ side: THREE.DoubleSide }),
    tube: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    side: lam({ map: texPave, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 }),
    shd: lam({ map: texAsph, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 }),
    road: lam({ map: texAsph, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -16 }),
    mark: lam({ polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -24 }),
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
  const root = new THREE.Group(); scene.add(root); const tag = (m, L, k) => { const [a, b] = k.split(',').map(Number); m.userData.L = L; m.userData.c = [(a + 0.5) * TS, (b + 0.5) * TS]; };
  const FAR = { deck: 3000, tube: 1200, side: 1700, shd: 1700, road: 3200, mark: 700, bld: 3200, lamp: 650, tree: D.lite ? 800 : 1300, park: 600 }; const cull = (x, z) => { for (const m of root.children) { const u = m.userData, d = Math.max(Math.abs(u.c[0] - x), Math.abs(u.c[1] - z)) - TS / 2; m.visible = d < FAR[u.L]; } };
  const order = ['deck', 'tube', 'side', 'shd', 'road', 'mark', 'bld', 'lamp'];
  for (const L of order) for (const [k, b] of layers[L]) { if (!b.p.length) continue; const m = new THREE.Mesh(b.geo(), mats[L]); m.matrixAutoUpdate = false; m.frustumCulled = true; tag(m, L, k); m.receiveShadow = true; m.castShadow = L === 'bld' || L === 'lamp' || L === 'deck'; root.add(m); }

  // trees (instanced per tile)
  const treeGeo = makeTreeGeo(D.lite), carGeo = makeCarGeo();
  const tm = new THREE.MeshLambertMaterial({ vertexColors: true });
  const tmp = new THREE.Object3D(), cc = new THREE.Color();
  for (const [k, arr] of trees) {
    const im = new THREE.InstancedMesh(treeGeo, tm, arr.length);
    arr.forEach((t, i) => { tmp.position.set(t[0], t[4], t[1]); tmp.rotation.set(0, t[0] * 7.3, 0); tmp.scale.set(t[2], t[2] * (0.9 + (t[3] % 3) * 0.12), t[2]); tmp.updateMatrix(); im.setMatrixAt(i, tmp.matrix); cc.set(TCOL[t[3]]); im.setColorAt(i, cc); });
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = true; im.receiveShadow = true; tag(im, 'tree', k); root.add(im);
  }
  const CARC = ['#f2f2f0', '#2b2e33', '#9aa0a6', '#c9372c', '#2f5d9b', '#d8d3c4', '#4a4f55', '#7a1f1f'];
  const cm = new THREE.MeshLambertMaterial({ vertexColors: true }), lowCars = new Map();
  for (const [k, arr] of parked) {
    const im = new THREE.InstancedMesh(carGeo, cm, arr.length);
    arr.forEach((t, i) => { tmp.rotation.order = 'YXZ'; tmp.position.set(t[0], t[4], t[1]); tmp.rotation.set(t[5], t[2], 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); im.setMatrixAt(i, tmp.matrix); cc.set(CARC[t[3]]); im.setColorAt(i, cc); });
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = true; tag(im, 'park', k); root.add(im); lowCars.set(k, { im, arr });
  }
  onProgress && onProgress(1);
  return { lowCars, root, cull, uNight, carGeo, carMat: cm, parkedHash, treeHash, treeCount, parkedCount, CARC };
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
export function makeTreeGeo(lite) {
  const trunk = paint(new THREE.CylinderGeometry(0.12, 0.2, 2.6, 5).translate(0, 1.3, 0), col('#6b4f3a'));
  const blobs = [[0, 4.3, 0, 1.7], [0.85, 3.5, 0.35, 1.25], [-0.7, 3.55, -0.55, 1.3]].slice(0, lite ? 2 : 3).map(([x, y, z, r], bi) => { const g = new THREE.IcosahedronGeometry(r, lite && bi ? 0 : 1); const P = g.attributes.position, N = g.attributes.normal, c = [];
    for (let i = 0; i < P.count; i++) { let a = P.getX(i), b = P.getY(i), d = P.getZ(i); const l = Math.hypot(a, b, d), j = 1 + (Math.sin(a * 7.1 + b * 3.3 + bi) * Math.cos(d * 6.3 - b * 4.7)) * 0.2; a *= j; b *= j * 0.95; d *= j; P.setXYZ(i, a + x, b + y, d + z); N.setXYZ(i, a / l * 0.8 + x * 0.2, b / l + 0.15, d / l * 0.8 + z * 0.2); const hy = (b + y - 2.4) / 3.6, k = 0.5 + Math.max(0, Math.min(1, hy)) * 0.62 + (Math.sin(a * 23 + d * 17 + b * 11) * 0.09); c.push(k, k, k * 0.95); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; });
  return merge([trunk, ...blobs]);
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
