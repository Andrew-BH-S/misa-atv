import * as THREE from './three.module.min.js';
import { GLTFLoader } from './GLTFLoader.js';
import { clone as skClone } from './SkeletonUtils.js';

const loader = new GLTFLoader();
const load = n => new Promise((ok, no) => loader.load('./models/' + n + '.glb?v=20261228a', ok, undefined, no));
export async function loadModels(names, onOne) {
  const out = {};
  await Promise.all(names.map(async n => { try { out[n] = await load(n); } catch (e) { console.warn('model', n, e); } onOne && onOne(); }));
  return out;
}
export function makeEnv(renderer) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){float h=normalize(p).y;vec3 c=h>0.?mix(vec3(.95,1.,1.05),vec3(.30,.52,.9),pow(h,.6)):mix(vec3(.42,.42,.40),vec3(.16,.16,.16),min(1.,-h*2.));c+=vec3(3.,2.8,2.4)*pow(max(dot(normalize(p),normalize(vec3(.5,.8,.35))),0.),60.);gl_FragColor=vec4(c,1.);}' })));
  const g = new THREE.PMREMGenerator(renderer); const t = g.fromScene(s, 0.02).texture; g.dispose(); return t;
}

/* ---- cars: one merged geometry per surface kind, drawn with instancing ---- */
const KIND = { paint: 'paint', glass: 'glass', lightF: 'light', lightR: 'light', amber: 'light' };
function split(gltf) {
  const A = {}; gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o => {
    if (!o.isMesh) return; const g = o.geometry.clone().applyMatrix4(o.matrixWorld); const k = KIND[o.material.name] || 'rest';
    const a = A[k] || (A[k] = { p: [], n: [], c: [], i: [] }); const b0 = a.p.length / 3; const c = o.material.color, P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) { a.p.push(P.getX(i), P.getY(i), P.getZ(i)); a.n.push(N.getX(i), N.getY(i), N.getZ(i)); if (k === 'paint') a.c.push(1, 1, 1); else a.c.push(c.r, c.g, c.b); }
    const ix = g.index; for (let i = 0; i < ix.count; i++) a.i.push(ix.getX(i) + b0);
  });
  const out = {}; for (const k in A) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A[k].p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(A[k].n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(A[k].c, 3)); g.setIndex(A[k].i); out[k] = g; }
  return out;
}
export class Fleet {
  constructor(scene, gltfs, env, max) {
    this.max = max; this.types = {}; this.o = new THREE.Object3D(); this.c = new THREE.Color();
    this.mats = {
      paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.35, envMap: env, envMapIntensity: 0.9 }),
      glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.2, envMap: env, envMapIntensity: 1.1 }),
      rest: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15, envMap: env, envMapIntensity: 0.6 }),
      light: new THREE.MeshBasicMaterial({ vertexColors: true }) };
    for (const t in gltfs) { const parts = split(gltfs[t]); const ms = {}; for (const k in parts) { const m = new THREE.InstancedMesh(parts[k], this.mats[k], max); m.frustumCulled = false; m.castShadow = k === 'paint' || k === 'rest'; m.receiveShadow = k === 'paint'; m.count = 0; if (k === 'paint') m.setColorAt(0, this.c.set('#fff')); scene.add(m); ms[k] = m; } this.types[t] = { ms, n: 0 }; }
  }
  begin() { for (const t in this.types) this.types[t].n = 0; }
  add(type, x, z, yaw, color, y = 0, pitch = 0) {
    if (type === 'truck') color = (color.charCodeAt(1) + color.charCodeAt(3)) % 3 ? '#e9eaec' : '#2456a6';
    const T = this.types[type]; if (!T || T.n >= this.max) return false; const o = this.o; o.rotation.order = 'YXZ'; o.position.set(x, y, z); o.rotation.set(pitch, yaw, 0); o.updateMatrix();
    for (const k in T.ms) { T.ms[k].setMatrixAt(T.n, o.matrix); if (k === 'paint') T.ms[k].setColorAt(T.n, this.c.set(color)); } T.n++; return true;
  }
  end() { for (const t in this.types) { const T = this.types[t]; for (const k in T.ms) { const m = T.ms[k]; m.count = T.n; m.visible = T.n > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } } }
  night(v) { this.mats.light.color.setScalar(0.8 + v * 1.4); for (const k of ['paint', 'glass', 'rest']) this.mats[k].envMapIntensity = (k === 'rest' ? 0.6 : 1) * (1 - v * 0.88); }
}

/* ---- pedestrians: Rocketbox avatars with captured walk cycles ---- */
const STRIDE = [1.5, 1.44, 1.5, 1.44, 1.6, 1.63, 1.6, 1.63];
const skinMat = (root, Mat = THREE.MeshLambertMaterial) => root.traverse(o => { if (o.isMesh) { const m = o.material; o.material = new Mat({ map: m.map, alphaTest: 0.5, side: THREE.DoubleSide }); o.castShadow = true; } });
export class Walkers {
  constructor(scene, list, n) {
    this.w = []; list.forEach(l => skinMat(l.g.scene));
    for (let i = 0; i < n; i++) {
      const l = list[i % list.length]; const root = new THREE.Group(); const m = skClone(l.g.scene); root.add(m); root.scale.setScalar(0.96 + (i * 37 % 10) * 0.008); root.visible = false; scene.add(root);
      const mix = new THREE.AnimationMixer(m); const clip = l.g.animations[0]; const act = mix.clipAction(clip); act.play(); mix.update(clip.duration * ((i * 0.37) % 1)); this.w.push({ root, mix, rate: clip.duration / STRIDE[l.i], acc: 0 });
    }
  }
  set(i, x, z, yaw, sp, dt, dist, y = 0) { const w = this.w[i]; if (!w) return; const r = w.root; r.visible = dist < 170; if (!r.visible) return; r.position.set(x, y + 0.09, z); r.rotation.y = yaw; w.acc += dt; if (dist < 45 || w.acc > (dist < 90 ? 0.05 : 0.12)) { w.mix.update(w.acc * sp * w.rate); w.acc = 0; } }
  hide(i) { const w = this.w[i]; if (w) w.root.visible = false; }
}

/* ---- the player's vehicles and rider, for the world view and for the first-person view ---- */
function rig(gltf, env) {
  const root = gltf.scene.clone(true); const r = { root, wheels: [], front: [], steer: null, crank: null };
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.material.envMap = env; o.material.envMapIntensity = 0.85; } const n = o.name; if (/^w(\d|f|r)/.test(n) && o.parent === root) { o.rotation.order = 'YXZ'; r.wheels.push(o); if (n[1] === 'f' || (n[1] === '0' || n[1] === '1')) r.front.push(o); } if (n === 'steer') r.steer = o; if (n === 'crank') r.crank = o; });
  return r;
}
function armsOnly(root) {
  root.traverse(o => {
    if (!o.isSkinnedMesh) return; const ok = o.skeleton.bones.map(b => /Forearm|Hand|Finger/.test(b.name)); const g = o.geometry.clone(), si = g.attributes.skinIndex, sw = g.attributes.skinWeight, ix = g.index, keep = [];
    const dom = i => { let b = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; b = si.getComponent(i, k); } } return ok[b]; };
    for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2); if (dom(a) && dom(b) && dom(c)) keep.push(a, b, c); } g.setIndex(keep); o.geometry = g; o.frustumCulled = false; o.material = o.material.clone(); o.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(.30, .33, .35);'); };
  });
}
const WR = { atv: 0.31, bike: 0.345, skate: 0.03 };
const EYE = { atv: [1.56, -0.42], bike: [1.52, -0.34], skate: [1.6, 0] };
const MAXS = { atv: 0.42, bike: 0.3, skate: 0 };
export class Player {
  constructor(scene, cockScene, G, env, dash) {
    this.world = new THREE.Group(); this.world.rotation.order = 'YXZ'; scene.add(this.world); const inner = new THREE.Group(); inner.rotation.y = Math.PI; this.world.add(inner); this.inner = inner;
    this.cockP = new THREE.Group(); cockScene.add(this.cockP); this.cock = new THREE.Group(); this.cockP.add(this.cock); const ci = new THREE.Group(); ci.rotation.y = Math.PI; this.cock.add(ci); this.ci = ci;
    this.v = {}; this.cv = {}; this.spin = 0; this.ph = 0; this.push = 0; this.kt = -1; this.rest = 0; this.kick = -1; this.cur = '';
    for (const k of ['atv', 'bike', 'skate']) if (G[k]) { const a = rig(G[k], env), b = rig(G[k], env); inner.add(a.root); ci.add(b.root); a.root.visible = b.root.visible = false; this.v[k] = a; this.cv[k] = b; }
    for (const [k, w, y, z, t] of [['atv', 0.125, 0.128, 0.002, -0.75], ['bike', 0.075, 0.286, 0.095, -0.9]]) { const s = this.cv[k] && this.cv[k].steer; if (!s) continue; const p = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.5), new THREE.MeshBasicMaterial({ map: dash })); p.rotation.order = 'YXZ'; p.rotation.set(t, Math.PI, 0); p.position.set(0, y, z); s.add(p); }
    if (G.rider) {
      skinMat(G.rider.scene); this.r = this.mk(G.rider, inner, false); this.pv = new THREE.Group(); ci.add(this.pv); this.cr = this.mk(G.rider, this.pv, true);
    }
  }
  mk(g, parent, arms) { const m = skClone(g.scene); if (arms) armsOnly(m); m.traverse(o => { if (o.isMesh) o.frustumCulled = false; }); parent.add(m); const mix = new THREE.AnimationMixer(m); const A = {}; for (const c of g.animations) { const a = mix.clipAction(c); a.play(); a.setEffectiveWeight(0); A[c.name] = a; } return { m, mix, A }; }
  update(S, dt, pedal, first) {
    const k = S.veh, v = this.v[k]; if (!v) return;
    if (this.cur !== k) { for (const q in this.v) { this.v[q].root.visible = q === k; this.cv[q].root.visible = q === k; } this.cur = k; }
    this.world.visible = !first; this.cock.visible = first && k !== 'skate';
    const sp = Math.abs(S.v), st = -S.steer * MAXS[k] / (1 + sp * 0.12);
    this.spin += S.v * dt / WR[k];
    for (const r of [v, this.cv[k]]) { for (const w of r.wheels) w.rotation.x = this.spin % (Math.PI * 2); for (const f of r.front) f.rotation.y = st; if (r.steer) r.steer.rotation.y = st; if (k === 'bike' && pedal) { } }
    if (k === 'bike') { if (pedal || S.v < -0.2) this.ph += dt * Math.PI * 2 * Math.min(1.7, 0.45 + sp * 0.12) * Math.sign(S.v || 1); if (v.crank) v.crank.rotation.x = this.cv.bike.crank.rotation.x = this.ph; }
    this.kickTick(k === 'skate', S, dt, pedal, sp);
    const lean = k === 'atv' ? 0.03 * S.steer * Math.min(1, sp / 12) : -(k === 'bike' ? 0.38 : 0.28) * S.steer * Math.min(1, sp / 7);
    this.world.position.set(S.x, S.y + 0.1 + S.bump * 0.05, S.z); this.world.rotation.set(S.pitch + S.bump * 0.02, S.yaw, lean + S.roll * (k === 'bike' ? 0.25 : 1)); this.cockP.rotation.x = S.pitch - S.cp * 0.72;
    if (k === 'skate') { v.root.rotation.z = 0; }
    for (const r of [this.r, this.cr]) { if (!r) continue; const A = r.A; const pw = k === 'skate' ? this.push : 0;
      for (const n in A) A[n].setEffectiveWeight(n === k ? 1 - pw : n === 'push' ? pw : 0);
      if (k === 'bike' && A.bike) { const d = A.bike.getClip().duration; const f = this.ph / (Math.PI * 2); A.bike.timeScale = 0; A.bike.time = (f - Math.floor(f)) * d; }
      if (A.push) { A.push.timeScale = 0; A.push.time = Math.min(this.kpos || 0, A.push.getClip().duration - 0.001); }
      r.mix.update(dt); }
    if (this.pv && v.steer) { const p = v.steer.position; this.pv.position.copy(p); this.cr.m.position.copy(p).multiplyScalar(-1); this.pv.rotation.y = st; }
    const e = EYE[k]; this.cock.position.set(0, -e[0], e[1]); this.cock.rotation.z = lean * 0.4;
  }
  /* skateboard kick clip: 0-.60 step off, .60-1.16 plant + push, 1.16-1.85 swing to the next plant, 1.85-2.50 step back on.
     Builds speed with back-to-back kicks, then glides and kicks once in a while. */
  kickTick(on, S, dt, pedal, sp) {
    const go = on && pedal && S.v > -0.3, was = this.kt; this.rest -= dt;
    if (!on) this.kt = -1;
    else if (this.kt < 0) { if (go && sp < 9.5 && this.rest <= 0 && this.push < 0.04) this.kt = 0; }
    else {
      this.kt += dt * (this.kt < 0.6 ? 1.2 : 1) * (S.stand ? 1.15 : 1);
      if (!go && (this.kt < 0.5 || this.kt > 1.16 && this.kt < 1.85)) { this.kt = -1; this.rest = 0.25; }
      else if (was < 1.16 && this.kt >= 1.16 && !(go && sp < 5)) this.kt += 0.69;
      else if (was < 1.85 && this.kt >= 1.85) this.kt -= 1.25;
      else if (this.kt >= 2.49) { this.kt = -1; this.rest = sp < 5 ? 0.1 : 1.3 + sp * 0.14 + Math.random() * 0.8; }
    }
    if (this.kt >= 0) this.kpos = this.kt;
    this.push += ((this.kt >= 0 ? 1 : 0) - this.push) * Math.min(1, dt * (this.kt >= 0 ? 16 : 9));
    this.kick = this.kt < 0 || this.kt >= 1.85 ? -1 : (this.kt - 0.6 + 1.25) % 1.25 / 1.25;
  }
  night(n) { for (const s of [this.v, this.cv]) for (const k in s) s[k].root.traverse(o => { if (o.isMesh) o.material.envMapIntensity = 0.85 * (1 - n * 0.85); }); }
}
