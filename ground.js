// Ground surface: height-displaced satellite tiles (V-World WMTS, fetched at runtime, never stored).
// Finer layers are drawn first and mark the stencil, so coarser layers only fill what is left over.
import * as THREE from './three.module.min.js';

const tx2lon = (x, z) => x / 2 ** z * 360 - 180, ty2lat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / 2 ** z; return 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); };
export class Ground {
  constructor(scene, E, o) {
    this.E = E; this.o = o; this.g = new THREE.Group(); scene.add(this.g); this.t = new Map(); this.q = []; this.sat = o.sat; this.tl = new THREE.TextureLoader(); this.tl.setCrossOrigin('anonymous'); this.ix = {}; this.errs = 0;
    const c = o.coarse; // zoom, ring, grid step (m), metres lowered, keep distance
    this.L = [{ z: 13, r: 2, s: 105, d: 9, keep: 12500, ref: 1 }, { z: 16, r: 3, s: 15, d: 0.6, keep: 2500, ref: 2 }, { z: 18, r: 3, s: 5, d: 0, keep: 560, ref: 3 }, { z: 19, r: c ? 1 : 2, s: 5, d: 0, keep: 270, ref: 4 }];
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 9000; i++) { const v = 128 + (Math.random() - 0.5) * 150; x.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',.42)'; const r = 0.6 + Math.random() * 2.2, px = Math.random() * 256, py = Math.random() * 256; for (const ox of [0, 256, -256]) x.fillRect(px + ox, py, r, r * (1 + Math.random() * 2)); }
    const det = new THREE.CanvasTexture(cv); det.wrapS = det.wrapT = THREE.RepeatWrapping; det.anisotropy = o.an;
    this.shader = s => { s.uniforms.uDet = { value: det };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform sampler2D uDet;').replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 q = fract(vWp.xz / 512.) * 512.; float d = distance(vWp, cameraPosition); float a = texture2D(uDet, q / 2.).r, b = texture2D(uDet, q / 8. + .37).r, c = texture2D(uDet, q / 32. + .11).r; float k = (a - .5) * 1.1 * smoothstep(40., 4., d) + (b - .5) * 1.2 * smoothstep(140., 15., d) + (c - .5) * .8 * smoothstep(420., 60., d); float g = dot(diffuseColor.rgb, vec3(.3, .59, .11)); diffuseColor.rgb = mix(vec3(g), diffuseColor.rgb, .86) * 1.18 + vec3(.012, .014, .004); diffuseColor.rgb *= 1. + k; }'); };
  }
  h(L, x, z) { const E = this.E; if (L.z === 13) return Math.min(E.far(x, z), E.base(x, z)) - L.d; if (L.z === 16) return Math.min(E.H(x, z), E.H(x + 6, z), E.H(x - 6, z), E.H(x, z + 6), E.H(x, z - 6)) - L.d; return E.H(x, z); }
  want(S) { // tiles needed around the player, coarse and close first
    const o = this.o, lo = o.lon0 + S.x / o.KX, la = o.lat0 - S.z / o.KZ, need = [];
    this.L.forEach((L, li) => { if (!this.sat && L.z === 19) return; const n = 2 ** L.z, cx = Math.floor((lo + 180) / 360 * n), cy = Math.floor((1 - Math.log(Math.tan(la * Math.PI / 180) + 1 / Math.cos(la * Math.PI / 180)) / Math.PI) / 2 * n); for (let i = -L.r; i <= L.r; i++) for (let j = -L.r; j <= L.r; j++) { const k = L.z + '/' + (cx + i) + '/' + (cy + j); if (!this.t.has(k)) need.push([li * 10 + Math.hypot(i, j), L, cx + i, cy + j, k]); } });
    need.sort((a, b) => b[0] - a[0]); this.q = need;
    for (const [k, m] of this.t) if (Math.hypot(m.userData.cx - S.x, m.userData.cz - S.z) > m.userData.L.keep) this.drop(k, m);
  }
  drop(k, m) { this.g.remove(m); m.userData.dead = true; m.geometry.dispose(); if (m.material.map) m.material.map.dispose(); m.material.dispose(); this.t.delete(k); }
  tick(ms) { const t0 = performance.now(); while (this.q.length && performance.now() - t0 < ms) { const [, L, x, y, k] = this.q.pop(); if (!this.t.has(k)) this.tile(L, x, y, k); } }
  tile(L, tx, ty, k) {
    const o = this.o, lx = lo => (lo - o.lon0) * o.KX, lz = la => -(la - o.lat0) * o.KZ, x0 = lx(tx2lon(tx, L.z)), x1 = lx(tx2lon(tx + 1, L.z)), z0 = lz(ty2lat(ty, L.z)), z1 = lz(ty2lat(ty + 1, L.z)); const n = L.n || (L.n = Math.max(4, Math.round((x1 - x0) / L.s))), N = n + 3, sx = (x1 - x0) / n, sz = (z1 - z0) / n, h = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = this.h(L, x0 + (i - 1) * sx, z0 + (j - 1) * sz);
    const V = n + 1, P = new Float32Array(V * V * 3), Q = new Float32Array(V * V * 3), U = new Float32Array(V * V * 2), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; const flat = L.z === 13 ? 1.5 : 0.8;
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { const a = j * V + i, b = (j + 1) * N + i + 1; P[a * 3] = i * sx - (cx - x0); P[a * 3 + 1] = h[b]; P[a * 3 + 2] = j * sz - (cz - z0); const gx = (h[b + 1] - h[b - 1]) / 2 / sx * flat, gz = (h[b + N] - h[b - N]) / 2 / sz * flat, l = Math.hypot(gx, 1, gz); Q[a * 3] = -gx / l; Q[a * 3 + 1] = 1 / l; Q[a * 3 + 2] = -gz / l; U[a * 2] = i / n; U[a * 2 + 1] = 1 - j / n; }
    let ix = this.ix[n]; if (!ix) { const a = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = j * V + i; a.push(p, p + V, p + 1, p + 1, p + V, p + V + 1); } ix = this.ix[n] = new THREE.BufferAttribute(new Uint16Array(a), 1); }
    if (L.z !== 13) { let cut = null; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const xx = x0 + (i + 0.5) * sx, zz = z0 + (j + 0.5) * sz, y = this.E.tunnel(xx, zz, L.s * 0.5); if (y !== null) { const p = (j + 1) * N + i + 1; if (h[p] - y < 9) (cut || (cut = new Set())).add(j * n + i); } } if (cut) { const a = []; for (let q = 0; q < n * n; q++) if (!cut.has(q)) for (let e = 0; e < 6; e++) a.push(ix.array[q * 6 + e]); ix = new THREE.BufferAttribute(new Uint16Array(a), 1); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geo.setIndex(ix); geo.computeBoundingSphere();
    const mt = new THREE.MeshLambertMaterial({ color: '#7f8a62', stencilWrite: true, stencilRef: L.ref, stencilFunc: THREE.GreaterEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp }); mt.onBeforeCompile = this.shader; const m = new THREE.Mesh(geo, mt); m.position.set(cx, 0, cz); m.updateMatrix(); m.matrixAutoUpdate = false; m.receiveShadow = L.z !== 13; m.renderOrder = -4 - L.ref; m.visible = L.z <= 16; m.userData = { cx, cz, L, b: [x0, z0, x1, z1] }; this.g.add(m); this.t.set(k, m); if (this.sat) this.photo(m, L, tx, ty); else this.draw(m);
  }
  photo(m, L, tx, ty) { this.tl.load('https://api.vworld.kr/req/wmts/1.0.0/' + this.o.key + '/Satellite/' + L.z + '/' + ty + '/' + tx + '.jpeg', t => { if (m.userData.dead) { t.dispose(); return; } this.set(m, t); }, undefined, () => { this.errs++; if (m.userData.dead) return; if (L.z <= 16) this.draw(m); }); }
  draw(m) { const b = m.userData.b, cv = this.o.paint(b[0], b[1], b[2] - b[0], b[3] - b[1]); this.set(m, new THREE.CanvasTexture(cv)); }
  set(m, t) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.o.an; m.material.map = t; m.material.color.set('#ffffff'); m.material.needsUpdate = true; m.visible = true; }
  setSat(on, S) { this.sat = on; for (const [k, m] of this.t) this.drop(k, m); this.want(S); this.tick(400); }
}
