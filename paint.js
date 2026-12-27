// Paint choices for the ATV and the bicycle. Recolours the loaded models in place, so every clone follows at once.
import * as THREE from './three.module.min.js';

/* a: body, b: accent (linear RGB) */
const ATV = [
  { k: 'pearl', n: '펄 화이트', a: [.80, .82, .84], b: [.42, .80, .02] },
  { k: 'stone', n: '스톤 그레이', a: [.27, .285, .30], b: [1, .20, .02] },
  { k: 'night', n: '미드나잇 블랙', a: [.020, .026, .036], b: [.02, .62, .85] },
  { k: 'navy', n: '딥 네이비', a: [.012, .050, .125], b: [.95, .50, .12] },
  { k: 'forest', n: '포레스트 그린', a: [.022, .100, .062], b: [.85, .55, .22] },
  { k: 'ice', n: '아이스 블루', a: [.26, .50, .66], b: [.85, .87, .90] },
  { k: 'red', n: '레이싱 레드', a: [.55, .010, .014], b: [.85, .87, .90] },
  { k: 'violet', n: '일렉트릭 바이올렛', a: [.130, .045, .50], b: [.42, .80, .02] },
];
/* g: frame gradient from rear to front, b: rims and small parts */
const BIKE = [
  { k: 'sunset', n: '코랄 바이올렛', g: [[1, .115, .035], [1, .045, .115], [.52, .030, .62], [.11, .045, .92]], b: [1, .10, .09] },
  { k: 'lime', n: '라임 민트', g: [[.62, .90, .02], [.18, .80, .10], [.01, .55, .38], [.01, .24, .50]], b: [.50, .85, .02] },
  { k: 'ocean', n: '오션 블루', g: [[.02, .78, .80], [.01, .42, .90], [.02, .13, .80], [.06, .02, .42]], b: [.02, .62, .85] },
  { k: 'peach', n: '선라이즈 옐로', g: [[1, .66, .03], [1, .32, .04], [1, .08, .20], [.62, .03, .45]], b: [1, .52, .03] },
  { k: 'silver', n: '실버 그라파이트', g: [[.78, .80, .84], [.45, .48, .53], [.12, .13, .15], [.022, .024, .028]], b: [.75, .78, .82] },
  { k: 'white', n: '펄 화이트', g: [[.82, .84, .87], [.82, .84, .87], [.70, .76, .84], [.46, .62, .82]], b: [.02, .42, .90] },
  { k: 'stealth', n: '스텔스 블랙', g: [[.016, .017, .020], [.016, .017, .020], [.022, .024, .028], [.040, .043, .050]], b: [1, .20, .02] },
  { k: 'red', n: '레이싱 레드', g: [[.80, .012, .014], [.72, .008, .012], [.40, .005, .012], [.12, .003, .010]], b: [.85, .87, .90] },
];
export const PAINT = { atv: ATV, bike: BIKE };
const KEY = v => 'atv.paint.' + v, now = {};
export const paintOf = v => { const L = PAINT[v]; if (!L) return null; if (!now[v]) { let s = null; try { s = localStorage.getItem(KEY(v)); } catch (e) { } now[v] = L.some(p => p.k === s) ? s : L[0].k; } return L.find(p => p.k === now[v]); };
export const setPaint = (v, k) => { if (!PAINT[v] || !PAINT[v].some(p => p.k === k)) return; now[v] = k; try { localStorage.setItem(KEY(v), k); } catch (e) { } };

const hex = c => '#' + new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace).getHexString();
/* CSS background for a swatch */
export const swatch = (v, p) => v === 'atv' ? `linear-gradient(135deg,${hex(p.a)} 0 62%,${hex(p.b)} 62%)` : `linear-gradient(135deg,${p.g.map((c, i) => hex(c) + ' ' + [8, 38, 68, 94][i] + '%').join(',')})`;

const STOP = [0, .38, .70, 1];
/* same ramp the model was painted with: along the length of the bike, a little by height */
function ramp(g, y, z, out) { const t = Math.min(1, Math.max(0, (.50 - z) / 1.02 + (.62 - y) * .18)); let i = 0; while (i < 2 && t > STOP[i + 1]) i++; const u = (t - STOP[i]) / (STOP[i + 1] - STOP[i]); for (let k = 0; k < 3; k++) out[k] = g[i][k] + (g[i + 1][k] - g[i][k]) * u; return out; }
const lin = (m, c) => m.color.setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace);

/* root: a loaded atv.glb or bike.glb scene. Clones share its materials and geometry. */
export function applyPaint(root, v) {
  const p = paintOf(v); if (!root || !p) return;
  root.traverse(o => {
    if (!o.isMesh) return; const n = o.material.name;
    if (v === 'atv') { if (n === 'pearl') lin(o.material, p.a); else if (n === 'accent') lin(o.material, p.b); return; }
    if (n === 'hotS') { lin(o.material, p.b); return; } if (n !== 'hot') return;
    let dy = 0, dz = 0; for (let q = o; q && q !== root; q = q.parent) { dy += q.position.y; dz += q.position.z; }
    const P = o.geometry.attributes.position, c = new Float32Array(P.count * 3), t = [0, 0, 0]; for (let i = 0; i < P.count; i++) { ramp(p.g, P.getY(i) + dy, P.getZ(i) + dz, t); c.set(t, i * 3); }
    const old = o.geometry.attributes.color; if (old && old.array instanceof Float32Array && old.itemSize === 3) { old.array.set(c); old.needsUpdate = true; } else o.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3));
  });
}