/* 乐队空间 · 音色合成
 * 所有声音由 Web Audio 实时合成，不加载音频文件。每条轨道一条总线（音量 + 左右声像）。
 */
(function (root) {
  'use strict';
  const WB = root.WB || (root.WB = {});
  let ac = null, master = null, comp = null, nbuf = null, clickBus = null, shaper = null;
  let buses = {};
  const PAN = { melody: 0, guitar: -0.3, keys: 0.25, bass: 0, drums: 0 };
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  function init() {
    if (!ac) {
      const Ctx = root.AudioContext || root.webkitAudioContext;
      if (!Ctx) return null;
      ac = new Ctx({ latencyHint: 'interactive' });
      comp = ac.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 3.5;
      comp.connect(ac.destination);
      master = ac.createGain();
      master.gain.value = 0.85;
      master.connect(comp);
      clickBus = ac.createGain();
      clickBus.gain.value = 0.6;
      clickBus.connect(master);
      nbuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = nbuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      shaper = ac.createWaveShaper();
      const n = 1024, curve = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; curve[i] = Math.tanh(x * 4.5) * 0.8; }
      shaper.curve = curve;
    }
    if (ac.state !== 'running' && ac.resume) ac.resume();
    return ac;
  }
  function now() { return ac ? ac.currentTime : 0; }
  function outLatency() { return ac ? (ac.outputLatency || ac.baseLatency || 0) : 0; }

  function bus(id, inst) {
    if (buses[id]) return buses[id].in;
    const g = ac.createGain();
    let p = null;
    if (ac.createStereoPanner) { p = ac.createStereoPanner(); p.pan.value = PAN[inst] || 0; g.connect(p); p.connect(master); }
    else g.connect(master);
    buses[id] = { in: g, pan: p };
    return g;
  }
  function setBus(id, inst, vol, pan) {
    if (!ac) return;
    bus(id, inst);
    const b = buses[id];
    b.in.gain.setTargetAtTime(Math.max(0, vol), ac.currentTime, 0.02);
    if (b.pan && typeof pan === 'number') b.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), ac.currentTime, 0.02);
  }
  /* 停止时快速淡出所有总线，已排进去的音随旧总线一起消失 */
  function cut() {
    if (!ac) return;
    const t = ac.currentTime, old = buses;
    Object.keys(old).forEach(k => { old[k].in.gain.cancelScheduledValues(t); old[k].in.gain.setTargetAtTime(0, t, 0.015); });
    setTimeout(() => { Object.keys(old).forEach(k => { try { old[k].in.disconnect(); if (old[k].pan) old[k].pan.disconnect(); } catch (e) { /* 已断开 */ } }); }, 300);
    buses = {};
  }
  function setMaster(v) { if (master) master.gain.setTargetAtTime(v, ac.currentTime, 0.02); }
  function setClick(v) { if (clickBus) clickBus.gain.setTargetAtTime(v, ac.currentTime, 0.02); }

  function env(g, t, a, peak, dur, rel) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setTargetAtTime(0, t + Math.max(a, dur), rel || 0.06);
  }
  function osc(type, f, t, end, out) {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.connect(out);
    o.start(t);
    o.stop(end);
    return o;
  }
  function noise(t, dur, v, type, f, q, out) {
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = nbuf;
    fl.type = type;
    fl.frequency.value = f;
    if (q) fl.Q.value = q;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl);
    fl.connect(g);
    g.connect(out);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }

  /* ---------- 旋律 ---------- */
  function melody(timbre, t, m, dur, v, out) {
    const f = mtof(m), g = ac.createGain(), end = t + dur + 0.5;
    g.connect(out);
    if (timbre === 'voice') {
      const bp = ac.createBiquadFilter(), bp2 = ac.createBiquadFilter(), vib = ac.createOscillator(), vg = ac.createGain();
      bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 1.2;
      bp2.type = 'bandpass'; bp2.frequency.value = 2400; bp2.Q.value = 2;
      bp.connect(g); bp2.connect(g);
      const o1 = osc('sawtooth', f, t, end, bp), o2 = osc('sawtooth', f * 1.004, t, end, bp2);
      vib.frequency.value = 5.3; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.008, t + 0.35);
      vib.connect(vg); vg.connect(o1.frequency); vg.connect(o2.frequency); vib.start(t); vib.stop(end);
      env(g, t, 0.07, 0.11 * v, dur - 0.05, 0.08);
    } else if (timbre === 'flute') {
      const lp = ac.createBiquadFilter(), vib = ac.createOscillator(), vg = ac.createGain();
      lp.type = 'lowpass'; lp.frequency.value = 3200; lp.connect(g);
      const o1 = osc('sine', f, t, end, lp);
      osc('triangle', f * 2, t, end, lp).frequency.value = f * 2;
      vib.frequency.value = 4.8; vg.gain.value = f * 0.005; vib.connect(vg); vg.connect(o1.frequency); vib.start(t); vib.stop(end);
      noise(t, 0.08, 0.025 * v, 'bandpass', 2400, 1.5, out);
      env(g, t, 0.05, 0.16 * v, dur - 0.04, 0.07);
    } else {
      const lp = ac.createBiquadFilter(), vib = ac.createOscillator(), vg = ac.createGain();
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(3800, t); lp.frequency.exponentialRampToValueAtTime(1600, t + 0.3); lp.Q.value = 2;
      lp.connect(g);
      const o1 = osc('square', f, t, end, lp), o2 = osc('sawtooth', f * 0.997, t, end, lp);
      vib.frequency.value = 5.6; vg.gain.setValueAtTime(0, t); vg.gain.setValueAtTime(0, t + 0.2); vg.gain.linearRampToValueAtTime(f * 0.006, t + 0.45);
      vib.connect(vg); vg.connect(o1.frequency); vg.connect(o2.frequency); vib.start(t); vib.stop(end);
      env(g, t, 0.012, 0.07 * v, dur - 0.03, 0.06);
    }
  }
  /* ---------- 吉他 ---------- */
  function gNote(electric, t, m, dur, v, out) {
    const g = ac.createGain(), lp = ac.createBiquadFilter(), end = t + dur + 0.6, f = mtof(m);
    lp.type = 'lowpass';
    if (electric) {
      const pre = ac.createGain();
      pre.gain.value = 0.9;
      lp.frequency.value = 2800;
      osc('sawtooth', f, t, end, pre); osc('square', f * 1.006, t, end, pre);
      const sh = ac.createWaveShaper(); sh.curve = shaper.curve;
      pre.connect(sh); sh.connect(lp); lp.connect(g);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 * v, t + 0.006);
      g.gain.setTargetAtTime(0.03 * v, t + 0.05, 0.3); g.gain.setTargetAtTime(0, t + dur, 0.05);
    } else {
      lp.frequency.setValueAtTime(3400, t); lp.frequency.exponentialRampToValueAtTime(700, t + 0.45); lp.Q.value = 1.5;
      osc('sawtooth', f, t, end, lp); osc('triangle', f * 1.003, t, end, lp);
      lp.connect(g);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.085 * v, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.02 * v, t + 0.6); g.gain.setTargetAtTime(0, t + Math.max(0.05, dur), 0.07);
    }
    g.connect(out);
  }
  function strum(timbre, t, midis, dir, dur, v, out) {
    const el = timbre === 'electric', gap = el ? 0.008 : 0.013;
    midis.forEach((m, i) => gNote(el, t + i * gap, m, Math.max(0.12, dur - i * gap), v * (dir === 'U' ? 0.75 : 1) * (el ? 1 : 0.85), out));
    noise(t, 0.035, (el ? 0.02 : 0.05) * v, 'bandpass', dir === 'U' ? 4200 : 3000, 1.2, out);
  }
  function chuck(t, v, out) {
    noise(t, 0.05, 0.16 * v, 'bandpass', 1800, 1.6, out);
    noise(t, 0.03, 0.08 * v, 'lowpass', 500, 0, out);
  }
  /* ---------- 键盘 ---------- */
  function keys(timbre, t, m, dur, v, out) {
    const f = mtof(m), g = ac.createGain(), end = t + dur + 0.8;
    g.connect(out);
    if (timbre === 'piano') {
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(9000, f * 8), t); lp.frequency.exponentialRampToValueAtTime(Math.max(400, f * 2), t + 1.2);
      lp.connect(g);
      osc('triangle', f, t, end, lp); osc('sine', f * 2, t, end, lp); osc('sawtooth', f * 1.002, t, end, lp);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.1 * v, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.025 * v, t + 1.1); g.gain.setTargetAtTime(0, t + Math.max(0.1, dur), 0.12);
    } else if (timbre === 'pad') {
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 1300; lp.Q.value = 0.7; lp.connect(g);
      osc('sawtooth', f, t, end, lp); osc('sawtooth', f * 1.007, t, end, lp); osc('sawtooth', f * 0.993, t, end, lp);
      env(g, t, 0.18, 0.045 * v, dur, 0.25);
    } else {
      const car = ac.createOscillator(), mo = ac.createOscillator(), mg = ac.createGain();
      car.type = 'sine'; mo.type = 'sine';
      car.frequency.value = f; mo.frequency.value = f * 2.01;
      mg.gain.setValueAtTime(f * 1.5, t); mg.gain.exponentialRampToValueAtTime(f * 0.1, t + 0.6);
      mo.connect(mg); mg.connect(car.frequency); car.connect(g);
      car.start(t); mo.start(t); car.stop(end); mo.stop(end);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.15 * v, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.05 * v, t + 0.9); g.gain.setTargetAtTime(0, t + Math.max(0.1, dur), 0.1);
    }
  }
  /* ---------- 贝斯 ---------- */
  function bass(t, m, dur, v, out) {
    const g = ac.createGain(), lp = ac.createBiquadFilter(), end = t + dur + 0.3, f = mtof(m);
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(380, t + 0.25); lp.Q.value = 5;
    osc('sawtooth', f, t, end, lp); osc('sine', f, t, end, g); osc('sine', f / 2, t, end, lp);
    lp.connect(g);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.55 * v, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.25 * v, t + 0.5); g.gain.setTargetAtTime(0, t + Math.max(0.08, dur), 0.04);
    g.connect(out);
  }
  /* ---------- 鼓 ---------- */
  function tom(t, f, v, out) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.3);
    g.gain.setValueAtTime(0.7 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.5);
  }
  function drum(code, t, v, out) {
    v = v || 1;
    switch (code) {
      case 'KD': {
        const o = ac.createOscillator(), g = ac.createGain();
        o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.16);
        g.gain.setValueAtTime(1.1 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.45);
        noise(t, 0.02, 0.2 * v, 'lowpass', 1500, 0, out);
        break;
      }
      case 'SD': noise(t, 0.16, 0.42 * v, 'highpass', 1400, 0, out); tom(t, 190, 0.35 * v, out); break;
      case 'GH': noise(t, 0.08, 0.12 * v, 'highpass', 1600, 0, out); break;
      case 'HH': noise(t, 0.045, 0.2 * v, 'highpass', 7600, 0, out); break;
      case 'OH': noise(t, 0.32, 0.17 * v, 'highpass', 6600, 0, out); break;
      case 'HP': noise(t, 0.03, 0.12 * v, 'highpass', 6000, 0, out); break;
      case 'S1': tom(t, 250, v, out); break;
      case 'S2': tom(t, 190, v, out); break;
      case 'FT': tom(t, 118, v, out); break;
      case 'CC': noise(t, 1.3, 0.26 * v, 'highpass', 4200, 0, out); break;
      case 'RD': {
        noise(t, 0.7, 0.09 * v, 'bandpass', 5200, 3, out);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.05 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6); g.connect(out);
        osc('sine', 3150, t, t + 0.65, g); osc('sine', 4820, t, t + 0.65, g);
        break;
      }
      default: break;
    }
  }
  function click(t, accent) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = accent ? 1760 : 1180;
    g.gain.setValueAtTime(accent ? 0.5 : 0.32, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    o.connect(g); g.connect(clickBus); o.start(t); o.stop(t + 0.06);
  }

  /* 统一入口：按事件播放 */
  function play(track, ev, t, v) {
    const out = bus(track.id, track.inst), vel = (v || 1);
    if (ev.kind === 'drum') { drum(ev.drum, t, vel * (ev.drum === 'GH' ? 1 : 1), out); return; }
    if (ev.kind === 'strum') { strum(track.timbre, t, ev.m, ev.dir, ev.d * 60 / play.bpm, vel, out); return; }
    if (ev.kind === 'mute') { chuck(t, vel, out); return; }
    const dur = Math.max(0.08, ev.d * 60 / play.bpm);
    if (ev.kind === 'pick') { gNote(track.timbre === 'electric', t, ev.m[0], dur, vel, out); return; }
    ev.m.forEach(m => {
      if (track.inst === 'melody') melody(track.timbre, t, m, dur, vel, out);
      else if (track.inst === 'guitar') gNote(track.timbre === 'electric', t, m, dur, vel, out);
      else if (track.inst === 'keys') keys(track.timbre, t, m, dur, vel * (ev.kind === 'kchord' ? 0.8 : 1), out);
      else if (track.inst === 'bass') bass(t, m, dur, vel, out);
    });
  }
  play.bpm = 90;
  /* 自由弹奏（不跟谱子时按键直接出声） */
  function free(inst, timbre, id, kind, val, t) {
    const out = bus(id, inst);
    t = t || ac.currentTime + 0.005;
    if (inst === 'drums') drum(val, t, 1, out);
    else if (inst === 'guitar' && kind === 'strum') strum(timbre, t, val.m, val.dir, 0.9, 1, out);
    else if (inst === 'guitar' && kind === 'mute') chuck(t, 1, out);
    else if (inst === 'guitar') gNote(timbre === 'electric', t, val, 0.9, 1, out);
    else if (inst === 'keys') keys(timbre, t, val, 0.9, 1, out);
    else if (inst === 'bass') bass(t, val, 0.7, 1, out);
    else melody(timbre, t, val, 0.6, 1, out);
  }

  WB.au = {
    init, now, outLatency, bus, setBus, cut, setMaster, setClick, play, free, click,
    get ctx() { return ac; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
