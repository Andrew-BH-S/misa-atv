/* soft riding sounds, synthesised at runtime: bicycle and skateboard each have their own voices */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function noise(ac, sec, kind) { // seamless loop: the tail is cross-faded into the head
  const n = Math.floor(ac.sampleRate * sec), x = Math.floor(ac.sampleRate * 0.25), r = new Float32Array(n + x); let a = 0, b = 0, c = 0, e = 0;
  for (let i = 0; i < n + x; i++) { const w = Math.random() * 2 - 1; if (kind === 'brown') { a = (a + 0.02 * w) / 1.02; r[i] = a * 3.5; } else { a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; r[i] = (a + b + c + w * 0.1848) * 0.16; } }
  const buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) { if (i < x) { const t = i / x; d[i] = r[i] * Math.sqrt(t) + r[n + i] * Math.sqrt(1 - t); } else d[i] = r[i]; }
  for (let i = 0; i < n; i++) e += d[i]; e /= n; for (let i = 0; i < n; i++) d[i] -= e; return buf;
}
export class RideSound {
  constructor(ac, dest) {
    this.ac = ac; this.pink = noise(ac, 5, 'pink'); this.brown = noise(ac, 6, 'brown');
    this.out = ac.createGain(); const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3600; lp.Q.value = 0.3; this.out.connect(lp).connect(dest);
    this.b = { tire: this.loop(this.pink, 'bandpass', 520, 0.6), chain: this.loop(this.pink, 'bandpass', 1500, 1.4), air: this.loop(this.pink, 'bandpass', 480, 0.5) };
    this.s = { low: this.loop(this.brown, 'lowpass', 190, 0.5), roll: this.loop(this.brown, 'bandpass', 430, 0.8), air: this.loop(this.pink, 'lowpass', 380, 0.3) };
    // one freewheel pawl: a tiny rounded tick, no hard edge
    const n = Math.floor(ac.sampleRate * 0.022); this.pawl = ac.createBuffer(1, n, ac.sampleRate); const d = this.pawl.getChannelData(0);
    for (let i = 0; i < n; i++) { const t = i / ac.sampleRate; d[i] = Math.min(1, t / 0.0012) * Math.exp(-t / 0.0035) * (Math.sin(t * 2 * Math.PI * 1750) + 0.35 * Math.sin(t * 2 * Math.PI * 2650)); }
    this.coast = 0; this.tick = 0; this.ph = 0; this.dist = 0; this.next = 4; this.last = 1; this.wob = 0;
  }
  loop(buf, type, f, q) { const a = this.ac, s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain(); s.buffer = buf; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(this.out); s.start(0, Math.random() * 3); return { s, f: fl, g }; }
  set(v, gain, freq, tc = 0.08) { const t = this.ac.currentTime; v.g.gain.setTargetAtTime(gain, t, tc); if (freq) v.f.frequency.setTargetAtTime(freq, t, 0.12); }
  hush() { for (const g of [this.b, this.s]) for (const k in g) this.set(g[k], 0, 0, 0.1); this.coast = 0; }
  puff(buf, type, f0, f1, q, peak, at, rise, fall) {
    const a = this.ac, s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain(); s.buffer = buf; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, at); fl.frequency.linearRampToValueAtTime(f1, at + rise + fall);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + rise); g.gain.setTargetAtTime(0, at + rise, fall / 3); s.connect(fl).connect(g).connect(this.out); s.start(at, Math.random() * 3); s.stop(at + rise + fall * 1.8);
  }
  knock(at, vol) {
    const a = this.ac, o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(175, at); o.frequency.exponentialRampToValueAtTime(95, at + 0.07); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.005); g.gain.setTargetAtTime(0, at + 0.005, 0.022);
    o.connect(g).connect(this.out); o.start(at); o.stop(at + 0.2); this.puff(this.pink, 'bandpass', 620, 420, 0.9, vol * 0.8, at, 0.004, 0.06);
  }
  /* q: veh, v (m/s, signed), pedal, surf (1 paved, 2 grass, 3 dirt), push (0..1 phase of the kick animation, or -1) */
  update(dt, q) {
    const v = Math.abs(q.v), t = this.ac.currentTime;
    if (q.veh === 'bike') this.bike(dt, q, v, t); else { for (const k in this.b) this.set(this.b[k], 0); this.coast = 0; }
    if (q.veh === 'skate') this.skate(dt, q, v, t); else { for (const k in this.s) this.set(this.s[k], 0); this.last = 1; }
  }
  bike(dt, q, v, t) {
    const n = clamp(v / 11, 0, 1.3), soft = q.surf > 1;
    this.set(this.b.tire, 0.075 * Math.pow(n, 0.8) * (soft ? 1.7 : 1), soft ? 380 + 240 * n : 420 + 380 * n);
    this.set(this.b.air, 0.07 * n * n);
    this.ph += dt * Math.min(1.7, 0.45 + v * 0.12) * 2; const turn = q.pedal && v > 0.3;
    this.set(this.b.chain, turn ? 0.02 * (0.55 + 0.45 * Math.sin(this.ph * Math.PI * 2)) : 0, 1300 + 350 * n, 0.05);
    // freewheel ticks only while coasting forward
    this.coast = !q.pedal && q.v > 0.7 ? Math.min(1, this.coast + dt * 3) : 0; if (!this.coast) { this.tick = 0; return; }
    const rate = clamp(v / 2.17 * 12, 3, 30); if (this.tick < t) this.tick = t + 0.01;
    while (this.tick < t + 0.1) {
      const s = this.ac.createBufferSource(), g = this.ac.createGain(); s.buffer = this.pawl; s.playbackRate.value = 0.96 + Math.random() * 0.08; g.gain.value = 0.03 * this.coast * (0.8 + Math.random() * 0.4) * (1 - 0.35 * clamp(rate / 30, 0, 1));
      s.connect(g).connect(this.out); s.start(this.tick); this.tick += 1 / rate * (0.97 + Math.random() * 0.06);
    }
  }
  skate(dt, q, v, t) {
    const n = clamp(v / 8, 0, 1.35), soft = q.surf > 1; this.wob += dt * (1.2 + n * 2); const w = 1 + 0.1 * Math.sin(this.wob * 2.1) + 0.07 * Math.sin(this.wob * 5.3);
    this.set(this.s.low, 0.1 * Math.pow(n, 0.7) * w, 150 + 90 * n); this.set(this.s.roll, (soft ? 0.1 : 0.17) * Math.pow(n, 0.9) * w, soft ? 280 : 340 + 230 * n); this.set(this.s.air, 0.03 * n * n);
    // front and back trucks roll over a pavement joint: tok-tok
    this.dist += v * dt;
    if (this.dist > this.next) { this.dist = 0; this.next = 5 + Math.random() * 5; if (!soft && v > 1) { const k = 0.026 + 0.022 * Math.min(1, n); this.knock(t + 0.01, k); this.knock(t + 0.01 + Math.min(0.3, 0.45 / v), k * 0.75); } }
    // shoe on the ground, in time with the kick
    const p = q.push; if (p >= 0 && this.last >= 0 && p < this.last - 0.5) this.puff(this.pink, 'bandpass', 700, 1150, 0.8, 0.075, t + 0.01, 0.13, 0.26); this.last = p;
  }
}
