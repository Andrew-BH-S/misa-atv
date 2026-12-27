// Real terrain: Copernicus GLO-30 heights (bare-ground filtered) + smoothed road profiles. See elev_<map>.bin
const sm = t => t * t * (3 - 2 * t);
const unz = v => (v & 1) ? -((v + 1) >> 1) : v >> 1;
const PRI = [1, 0.6, 0.35, 0.14, 0.05, 0.012, 0.004, 0.006].map(v => v); // bigger roads win where levels disagree
const M = 6, B = 22, HC = 32; // flat shoulder beside a road, blend width back to the natural ground, hash cell

export async function loadTerrain(url, D) {
  const r = await fetch(url); if (!r.ok) throw new Error('elev ' + r.status); let b = new Uint8Array(await r.arrayBuffer());
  if (b[0] === 0x1f && b[1] === 0x8b) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return new Terrain(b, D);
}
export class Terrain {
  constructor(b, D) {
    const hl = b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24; const h = this.h = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + hl))); let o = 4 + hl;
    const plane = n => { const a = new Uint16Array(n); for (let i = 0; i < n; i++) a[i] = b[o + i] << 8 | b[o + n + i]; o += n * 2; return a; };
    const grid = (w, hh, k) => { const d = plane(w * hh), q = new Uint16Array(w * hh), f = new Float32Array(w * hh); for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const i = y * w + x, l = x ? q[i - 1] : 0, u = y ? q[i - w] : 0, ul = x && y ? q[i - w - 1] : 0; q[i] = unz(d[i]) + (x && y ? l + u - ul : l + u); f[i] = q[i] / k; } return f; };
    this.g = grid(h.w, h.h, 20); this.f = grid(h.fw, h.fh, 4); const rs = plane(h.n);
    /* road samples -> sub-segments */
    const R = D.roads, st = h.step; let nv = 0; for (const r of R) nv += r.p.length / 2; this.ro = new Int32Array(R.length + 1); this.vo = new Int32Array(nv); this.ry = new Float32Array(h.n);
    const tun = new Uint8Array(h.n); for (let i = 0; i < h.tun.length; i += 2) tun.fill(1, h.tun[i], h.tun[i + 1] + 1);
    const n = h.n - R.length; const X0 = this.X0 = new Float32Array(n), Z0 = this.Z0 = new Float32Array(n), X1 = this.X1 = new Float32Array(n), Z1 = this.Z1 = new Float32Array(n), Y0 = this.Y0 = new Float32Array(n), Y1 = this.Y1 = new Float32Array(n), HW = this.HW = new Float32Array(n), RI = this.RI = new Int32Array(n), K = this.K = new Uint8Array(n); // K: 0 ground, 1 bridge, 2 tunnel
    let v = 0, s = 0, e = 0;
    R.forEach((r, ri) => {
      this.ro[ri] = v; const p = r.p, m = p.length / 2; let y = unz(rs[s]) & 65535; this.ry[s] = y / 50; this.vo[v++] = s; s++;
      for (let i = 0; i < m - 1; i++) { const x0 = p[i * 2], z0 = p[i * 2 + 1], dx = p[i * 2 + 2] - x0, dz = p[i * 2 + 3] - z0, k = Math.max(1, Math.ceil(Math.hypot(dx, dz) / st));
        for (let j = 1; j <= k; j++) { const y2 = (y + unz(rs[s])) & 65535; this.ry[s] = y2 / 50; X0[e] = x0 + dx * (j - 1) / k; Z0[e] = z0 + dz * (j - 1) / k; X1[e] = x0 + dx * j / k; Z1[e] = z0 + dz * j / k; Y0[e] = y / 50; Y1[e] = y2 / 50; HW[e] = r.w / 2; RI[e] = ri; K[e] = r.b ? 1 : tun[s] || tun[s - 1] ? 2 : 0; e++; y = y2; s++; }
        this.vo[v++] = s - 1; }
    }); this.ro[R.length] = v; this.n = e; if (s !== h.n) console.warn('road samples', s, h.n);
    this.gG = this.hash(k => k < 2, M + B); this.gD = this.hash(k => k > 0, 3.2);
    this._r = new Int32Array(64); this._d = new Float32Array(64); this._o = new Float32Array(64); this._y = new Float32Array(64); this._h = new Float32Array(64); this.pr = Float32Array.from(R, r => PRI[r.k] ?? 0.01);
  }
  hash(ok, pad) { // compressed cell lists
    const C = HC, q = this.h, x0 = Math.floor(q.x / C) - 2, z0 = Math.floor(q.z / C) - 2, w = Math.ceil(q.w * q.c / C) + 5, h = Math.ceil(q.h * q.c / C) + 5, cnt = new Int32Array(w * h + 1);
    const each = f => { for (let i = 0; i < this.n; i++) { if (!ok(this.K[i])) continue; const p = this.HW[i] + pad, a = Math.max(0, Math.floor((Math.min(this.X0[i], this.X1[i]) - p) / C) - x0), b = Math.min(w - 1, Math.floor((Math.max(this.X0[i], this.X1[i]) + p) / C) - x0), c = Math.max(0, Math.floor((Math.min(this.Z0[i], this.Z1[i]) - p) / C) - z0), d = Math.min(h - 1, Math.floor((Math.max(this.Z0[i], this.Z1[i]) + p) / C) - z0); for (let z = c; z <= d; z++) for (let x = a; x <= b; x++) f(z * w + x, i); } };
    each(k => cnt[k + 1]++); for (let i = 0; i < w * h; i++) cnt[i + 1] += cnt[i]; const at = cnt.slice(), L = new Int32Array(cnt[w * h]); each((k, i) => { L[at[k]++] = i; }); return { x0, z0, w, h, cnt, L };
  }
  far(x, z) { const q = this.h, fx = Math.max(0, Math.min(q.fw - 1.001, (x - q.fx) / q.fc)), fz = Math.max(0, Math.min(q.fh - 1.001, (z - q.fz) / q.fc)), a = Math.floor(fx), b = Math.floor(fz), u = fx - a, v = fz - b, g = this.f, i = b * q.fw + a; return (g[i] * (1 - u) + g[i + 1] * u) * (1 - v) + (g[i + q.fw] * (1 - u) + g[i + q.fw + 1] * u) * v; }
  base(x, z) { const q = this.h, fx = (x - q.x) / q.c, fz = (z - q.z) / q.c, ed = Math.min(fx, fz, q.w - 1 - fx, q.h - 1 - fz); if (ed <= 0.01) return this.far(x, z); const a = Math.floor(fx), b = Math.floor(fz), g = this.g, w = q.w, i = b * w + a; let u = fx - a, v = fz - b;
    const y = (g[i] * (1 - u) + g[i + 1] * u) * (1 - v) + (g[i + w] * (1 - u) + g[i + w + 1] * u) * v; if (ed >= 8) return y; const t = sm(ed / 8); return this.far(x, z) * (1 - t) + y * t; }
  /* ground surface: natural ground, levelled where a road runs over it */
  H(x, z) {
    const G = this.gG, cx = Math.floor(x / HC) - G.x0, cz = Math.floor(z / HC) - G.z0; let y0 = this.base(x, z); if (cx < 0 || cz < 0 || cx >= G.w || cz >= G.h) return y0;
    const k = cz * G.w + cx, L = G.L, R = this._r, Dd = this._d, O = this._o, Y = this._y, Hh = this._h; let n = 0, cd = 1e9, cy = 0;
    for (let j = G.cnt[k]; j < G.cnt[k + 1]; j++) { const i = L[j], ax = this.X0[i], az = this.Z0[i], dx = this.X1[i] - ax, dz = this.Z1[i] - az, l2 = dx * dx + dz * dz; let t = l2 > 0 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; const tc = t < 0 ? 0 : t > 1 ? 1 : t, qx = x - ax - dx * tc, qz = z - az - dz * tc, d = Math.sqrt(qx * qx + qz * qz); if (d >= this.HW[i] + M + B) continue; if (this.K[i] === 1) { const e = d - this.HW[i]; if (e < cd) { cd = e; cy = this.Y0[i] + (this.Y1[i] - this.Y0[i]) * tc; } continue; } const ri = this.RI[i], ov = Math.abs(t - tc) * Math.sqrt(l2);
      let s = -1; for (let q = n - 1; q >= 0; q--) if (R[q] === ri) { s = q; break; } if (s < 0) { if (n >= 64) continue; s = n++; R[s] = ri; Dd[s] = 1e9; } if (d < Dd[s] - 1e-4 || d < Dd[s] + 1e-4 && ov < O[s]) { Dd[s] = d; O[s] = ov; Y[s] = this.Y0[i] + (this.Y1[i] - this.Y0[i]) * tc; Hh[s] = this.HW[i]; } }
    const cut = y => { if (cd < M + B && y > cy - 0.35) { const q = (cd - M) / B; y -= (y - cy + 0.35) * (q <= 0 ? 1 : sm(1 - q)); } return y; }; y0 = cut(y0); // open cut where a bridge meets a hillside
    if (!n) return y0; let sw = 0, sy = 0, W = 0, on = 0;
    for (let s = 0; s < n; s++) { const e = (Dd[s] - Hh[s] - M) / B, f = e <= 0 ? 1 : e >= 1 ? 0 : sm(1 - e); if (f > W) W = f; const a = Math.max(0, Math.min(1, 1 - (Dd[s] - Hh[s]) / 5)) * Math.max(0, 1 - O[s] / 4); if (a > on) on = a; const c = Math.max(0, Dd[s] + 0.7 * O[s] - Hh[s] * 0.5), w = this.pr[R[s]] * f * f / ((c * c + 1) * (c * c + 1)); sw += w; sy += w * Y[s]; }
    const y = sw > 0 ? y0 + (sy / sw - y0) * W : y0; return on >= 1 ? y : y * on + cut(y) * (1 - on);
  }
  /* height of road ri between its vertices vi and vi+1; bridges never sink into the ground */
  roadY(ri, vi, t, x, z) { const a = this.vo[this.ro[ri] + vi], k = this.vo[this.ro[ri] + vi + 1] - a; const f = Math.max(0, Math.min(k, t * k)), i = Math.min(k - 1, Math.floor(f)), s = a + i, kd = this.K[s - ri]; if (kd === 0) return this.H(x, z); const y = this.ry[s] + (this.ry[s + 1] - this.ry[s]) * (f - i); return kd === 1 ? Math.max(y, this.H(x, z)) : y; }
  kind(ri, vi, t) { const a = this.vo[this.ro[ri] + vi], k = this.vo[this.ro[ri] + vi + 1] - a; return this.K[a + Math.max(0, Math.min(k - 1, Math.floor(t * k))) - ri]; }
  parts(ri, vi) { return this.vo[this.ro[ri] + vi + 1] - this.vo[this.ro[ri] + vi]; }
  /* floor height of a mountain tunnel at this spot, or null */
  tunnel(x, z, pad = 0) { const G = this.gD, cx = Math.floor(x / HC) - G.x0, cz = Math.floor(z / HC) - G.z0; if (cx < 0 || cz < 0 || cx >= G.w || cz >= G.h) return null; const k = cz * G.w + cx; let b = 1e9, y = null; for (let j = G.cnt[k]; j < G.cnt[k + 1]; j++) { const i = G.L[j]; if (this.K[i] !== 2) continue; const ax = this.X0[i], az = this.Z0[i], dx = this.X1[i] - ax, dz = this.Z1[i] - az, l2 = dx * dx + dz * dz || 1, t = ((x - ax) * dx + (z - az) * dz) / l2; if (t < -0.05 || t > 1.05) continue; const d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < this.HW[i] + 1.2 + pad && d < b) { b = d; y = this.Y0[i] + (this.Y1[i] - this.Y0[i]) * t; } } return y; }
  /* the surface a vehicle at height y stands on: ground, bridge deck or tunnel floor (y undefined: deck, else ground) */
  surf(x, z, y) {
    const h = this.H(x, z), G = this.gD, cx = Math.floor(x / HC) - G.x0, cz = Math.floor(z / HC) - G.z0; this.deck = 0; if (cx < 0 || cz < 0 || cx >= G.w || cz >= G.h) return h; const k = cz * G.w + cx; if (G.cnt[k] === G.cnt[k + 1]) return h;
    let b1 = 1e9, y1 = 0, b2 = 1e9, y2 = 0; for (let j = G.cnt[k]; j < G.cnt[k + 1]; j++) { const i = G.L[j], ax = this.X0[i], az = this.Z0[i], dx = this.X1[i] - ax, dz = this.Z1[i] - az, l2 = dx * dx + dz * dz, t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0, d = Math.hypot(x - ax - dx * t, z - az - dz * t) - this.HW[i]; if (d > 2.6) continue; const yy = this.Y0[i] + (this.Y1[i] - this.Y0[i]) * t; if (this.K[i] === 1) { const c = (d + this.HW[i]) * 0.5 + (y === undefined ? 0 : Math.abs(yy - y)); if (c < b1) { b1 = c; y1 = yy; } } else { const c = (d + this.HW[i]) * 0.5 + (y === undefined ? 0 : Math.abs(yy - y)); if (c < b2) { b2 = c; y2 = yy; } } }
    let best = h; if (b1 < 1e9) { y1 = Math.max(y1, h); if (y === undefined || Math.abs(y1 - y) - 0.5 < Math.abs(best - y)) { best = y1; this.deck = 1; } } if (b2 < 1e9 && y !== undefined && Math.abs(y2 - y) - 0.8 < Math.abs(best - y)) { best = y2; this.deck = 2; } return best;
  }
}
