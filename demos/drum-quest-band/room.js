/* 乐队房间 · 鼓点闯关
 * 普通网页版：六轨同轴编辑 + 本地建议引擎 + 合拍度 + 分享口令 + 视频导出
 * 无服务端：队友声部由程序演奏，界面标注为「本地建议 / 模拟」。
 */
'use strict';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const el = (tag, cls, txt) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
};

/* ==================== 数据模型 ==================== */
const BARS = 8;
const BEATS = 4;

const CHORD = {
  C: [48, 52, 55], Cmaj7: [48, 52, 55, 59], Cadd9: [48, 52, 55, 62],
  Dm: [50, 53, 57], D: [50, 54, 57], Dm7: [50, 53, 57, 60],
  Em: [52, 55, 59], E: [52, 56, 59], Em7: [52, 55, 59, 62],
  F: [53, 57, 60], Fmaj7: [53, 57, 60, 64],
  G: [55, 59, 62], G7: [55, 59, 62, 65],
  Am: [57, 60, 64], Am7: [57, 60, 64, 67],
  Bm: [59, 62, 66], Bb: [58, 62, 65]
};

const PARTS = [
  { id: 'lyrics', name: '歌词', who: '小鹿 · 我', color: '#4fd1a5', icon: '✎', h: 58 },
  { id: 'vocal', name: '人声', who: '小鹿 唱', color: '#4fd1a5', icon: '♪', h: 62 },
  { id: 'guitar', name: '吉他', who: '阿哲', color: '#6aa9ff', icon: '◎', h: 62 },
  { id: 'keys', name: '键盘', who: 'Momo', color: '#a3e635', icon: '▤', h: 58 },
  { id: 'bass', name: '贝斯', who: '待认领', color: '#a78bfa', icon: '∿', h: 58, claim: true },
  { id: 'drums', name: '架子鼓', who: '我', color: '#e5454f', icon: '◉', h: 84 }
];

function makeDemo() {
  const song = {
    title: '放学后的晚风',
    bpm: 96,
    key: 'C',
    bars: BARS,
    sections: [
      { name: '主歌 A', start: 0, bars: 4 },
      { name: '副歌', start: 4, bars: 4 }
    ],
    lyrics: [
      { bar: 0, span: 2, text: '晚风吹过操场的尽头' },
      { bar: 2, span: 2, text: '我们把心跳打成鼓点' },
      { bar: 4, span: 2, text: '一起数着拍子' },
      { bar: 6, span: 2, text: '把这个夏天唱成歌', ghost: true }
    ],
    chords: ['C', 'G', 'Am', 'F', 'F', 'G', 'Em', 'Am'],
    vocal: [], keys: [], bass: [], drums: []
  };

  /* 人声：按和弦音写一条可唱的旋律 */
  const mel = [
    [76, 74, 72, 74], [74, 72, 71, 72], [72, 71, 69, 71], [72, 74, 76, 74],
    [77, 76, 74, 72], [74, 72, 71, 72], [71, 72, 74, 72], [72, 71, 69, 72]
  ];
  for (let b = 0; b < BARS; b++) {
    for (let i = 0; i < 4; i++) {
      song.vocal.push({ beat: b * 4 + i, midi: mel[b][i], dur: 0.9 });
    }
  }

  /* 键盘：每小节两个长音和弦 */
  for (let b = 0; b < BARS; b++) {
    const ch = CHORD[song.chords[b]] || CHORD.C;
    ch.forEach((m, i) => {
      song.keys.push({ beat: b * 4, midi: m + 12, dur: 1.9, v: 0.5 });
      song.keys.push({ beat: b * 4 + 2, midi: m + 12, dur: 1.9, v: 0.42 });
    });
  }

  /* 贝斯：根音 + 五音，跟着底鼓走 */
  for (let b = 0; b < BARS; b++) {
    const ch = CHORD[song.chords[b]] || CHORD.C;
    const root = ch[0] - 12;
    song.bass.push({ beat: b * 4, midi: root, dur: 0.9 });
    if (b !== 2) song.bass.push({ beat: b * 4 + 1.5, midi: root, dur: 0.7 });
    song.bass.push({ beat: b * 4 + 2, midi: root + 7, dur: 0.9 });
    song.bass.push({ beat: b * 4 + 3.5, midi: root, dur: 0.6 });
  }

  /* 鼓：八分踩镲 + 2/4 拍军鼓 + 底鼓 */
  for (let b = 0; b < BARS; b++) {
    for (let i = 0; i < 8; i++) {
      const beat = b * 4 + i * 0.5;
      const open = (b === 4 || b === 5) && i === 7;
      song.drums.push({ beat, type: open ? 'OH' : 'HH' });
    }
    song.drums.push({ beat: b * 4 + 1, type: 'SD' });
    song.drums.push({ beat: b * 4 + 3, type: 'SD' });
    song.drums.push({ beat: b * 4, type: 'KD' });
    song.drums.push({ beat: b * 4 + 2, type: 'KD' });
    if (b === 3 || b === 7) song.drums.push({ beat: b * 4 + 3.5, type: 'KD' });
    if (b === 7) {
      song.drums.push({ beat: b * 4 + 2.5, type: 'S1' });
      song.drums.push({ beat: b * 4 + 2.75, type: 'S2' });
      song.drums.push({ beat: b * 4 + 3.25, type: 'FT' });
    }
  }
  song.drums.sort((a, b) => a.beat - b.beat);
  return song;
}

let song = makeDemo();
let versions = [];
let curVersion = 1;
const ST = { solo: false, loop: true, showGhost: true, punch: false };
const VU = { mode: 'default' };

/* ==================== 音频引擎 ==================== */
let ac = null, master = null, nbuf = null, recDest = null, comp = null;

function initAudio() {
  if (!ac) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    ac = new Ctx({ latencyHint: 'interactive' });
    comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    comp.connect(ac.destination);
    master = ac.createGain();
    master.gain.value = 0.9;
    master.connect(comp);
    recDest = ac.createMediaStreamDestination();
    master.connect(recDest);
    nbuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = nbuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state !== 'running') ac.resume();
  return ac;
}
const aNow = () => ac.currentTime - (ac.outputLatency || 0);

function panner(pan) {
  const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
  if (p) { p.pan.value = clamp(pan, -1, 1); return p; }
  const g = ac.createGain();
  return g;
}
function noise(t, dur, v, type, f, q) {
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = nbuf;
  fl.type = type;
  fl.frequency.value = f;
  if (q) fl.Q.value = q;
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl).connect(g);
  g.connect(master);
  s.start(t, Math.random() * 0.4);
  s.stop(t + dur + 0.03);
}
function tone(t, f, dur, v, type, out) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine';
  o.frequency.value = f;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out || master);
  o.start(t); o.stop(t + dur + 0.03);
}
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

/* 鼓 */
function dKick(t, v) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.frequency.setValueAtTime(148, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.17);
  g.gain.setValueAtTime(v || 1, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + 0.42);
  noise(t, 0.018, 0.2 * (v || 1), 'lowpass', 1600);
}
function dSnare(t, v) {
  noise(t, 0.15, 0.4 * (v || 1), 'highpass', 1500);
  tone(t, 188, 0.085, 0.24 * (v || 1), 'triangle');
}
function dHat(t, v, open) {
  noise(t, open ? 0.3 : 0.042, (open ? 0.17 : 0.2) * (v || 1), 'highpass', open ? 6600 : 7600);
}
function dTom(t, f, v) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.28);
  g.gain.setValueAtTime(0.7 * (v || 1), t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + 0.46);
}
function dCrash(t, v) {
  noise(t, 1.2, 0.26 * (v || 1), 'highpass', 4200);
}
const DRUMFN = {
  KD: (t, v) => dKick(t, v),
  SD: (t, v) => dSnare(t, v),
  HH: (t, v) => dHat(t, v, false),
  OH: (t, v) => dHat(t, v, true),
  S1: (t, v) => dTom(t, 250, v),
  S2: (t, v) => dTom(t, 190, v),
  FT: (t, v) => dTom(t, 118, v),
  CC: (t, v) => dCrash(t, v)
};

/* 贝斯 */
function playBass(t, midi, dur, v) {
  const p = panner(0.05);
  p.connect(master);
  const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
  o.type = 'sawtooth'; o2.type = 'sine';
  o.frequency.value = mtof(midi);
  o2.frequency.value = mtof(midi - 12);
  lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 6;
  const amp = (v || 0.9);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(amp, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.12, dur));
  o.connect(lp); o2.connect(lp);
  lp.connect(g).connect(p);
  o.start(t); o2.start(t);
  o.stop(t + dur + 0.1); o2.stop(t + dur + 0.1);
}

/* 吉他：扫弦质感（多音快速错开 + 带通噪声拨片声） */
function playGuitar(t, midis, dur, v) {
  const p = panner((typeof S !== 'undefined' && S && typeof S.panG === 'number') ? S.panG / 100 : -0.28);
  p.connect(master);
  midis.forEach((m, i) => {
    const st = t + i * 0.014;
    const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
    o.type = 'sawtooth'; o2.type = 'triangle';
    o.frequency.value = mtof(m + 12);
    o2.frequency.value = mtof(m + 12) * 1.004;
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2600, st);
    lp.frequency.exponentialRampToValueAtTime(720, st + 0.34);
    g.gain.setValueAtTime(0, st);
    g.gain.linearRampToValueAtTime(0.075 * (v || 1), st + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, st + Math.max(0.25, dur * 0.9));
    o.connect(lp); o2.connect(lp);
    lp.connect(g).connect(p);
    o.start(st); o2.start(st);
    o.stop(st + dur + 0.1); o2.stop(st + dur + 0.1);
    noise(st, 0.03, 0.05, 'bandpass', 3200, 1.2);
  });
}

/* 键盘：电钢质感（FM） */
function playKeys(t, midi, dur, v) {
  const p = panner(0.14);
  p.connect(master);
  const f = mtof(midi);
  const car = ac.createOscillator(), mod = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain();
  car.type = 'sine'; mod.type = 'sine';
  car.frequency.value = f;
  mod.frequency.value = f * 2.01;
  mg.gain.setValueAtTime(f * 1.6, t);
  mg.gain.exponentialRampToValueAtTime(f * 0.12, t + 0.5);
  mod.connect(mg).connect(car.frequency);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.16 * (v || 1), t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.3, dur));
  car.connect(g).connect(p);
  car.start(t); mod.start(t);
  car.stop(t + dur + 0.1); mod.stop(t + dur + 0.1);
}

/* 人声：带颤音的合成声 */
function playVocal(t, midi, dur, v) {
  const p = panner(0);
  p.connect(master);
  const f = mtof(midi);
  const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), bp = ac.createBiquadFilter(), vib = ac.createOscillator(), vg = ac.createGain();
  o.type = 'sawtooth'; o2.type = 'sine';
  o.frequency.value = f;
  o2.frequency.value = f * 1.005;
  vib.frequency.value = 5.2;
  vg.gain.value = f * 0.006;
  vib.connect(vg);
  vg.connect(o.frequency);
  bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 1.4;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.1 * (v || 1), t + 0.06);
  g.gain.setValueAtTime(0.1 * (v || 1), t + Math.max(0.1, dur - 0.08));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(bp); o2.connect(bp);
  bp.connect(g).connect(p);
  o.start(t); o2.start(t); vib.start(t);
  o.stop(t + dur + 0.1); o2.stop(t + dur + 0.1); vib.stop(t + dur + 0.1);
}

/* ==================== 时间映射 ==================== */
const spb = () => 60 / song.bpm;
const totalBeats = () => song.bars * BEATS;
const pct = beat => (beat / totalBeats()) * 100;

/* ==================== 渲染 ==================== */
const gridEl = $('#grid');
let laneEls = {};

function sectionOf(bar) {
  let name = '';
  song.sections.forEach(s => { if (bar >= s.start && bar < s.start + s.bars) name = s.name; });
  return name;
}

function buildGrid() {
  gridEl.innerHTML = '';
  laneEls = {};
  gridEl.style.minWidth = '900px';

  /* 表头：小节号 */
  const head = el('div', 'row');
  head.style.cssText = 'display:flex;align-items:stretch';
  const h0 = el('div', 'rowhdr hdrline');
  h0.style.cssText = 'width:170px;flex:0 0 170px;min-height:34px';
  h0.appendChild(el('div', 't', '小节'));
  head.appendChild(h0);
  const hb = el('div', 'barhdr');
  hb.style.cssText = 'flex:1;position:relative;display:flex;align-items:flex-end';
  for (let b = 0; b < song.bars; b++) {
    const cell = el('div', 'n', String(b + 1));
    cell.style.flex = '1';
    cell.style.borderLeft = '1px solid rgba(255,255,255,.2)';
    cell.style.padding = '0 0 2px 6px';
    hb.appendChild(cell);
    const sec = sectionOf(b);
    if (sec && (b === 0 || sectionOf(b - 1) !== sec)) {
      const tag = el('div', 'sec', sec);
      tag.style.position = 'absolute';
      tag.style.left = (b / song.bars * 100) + '%';
      tag.style.top = '0';
      tag.style.background = sec.indexOf('副歌') >= 0 ? '#7d2230' : '#4a3a12';
      tag.style.color = sec.indexOf('副歌') >= 0 ? '#ffd7dc' : '#f2d78a';
      hb.appendChild(tag);
    }
  }
  head.appendChild(hb);
  gridEl.appendChild(head);

  /* 各声部行 */
  PARTS.forEach(part => {
    const row = el('div', 'row');
    row.style.cssText = 'display:flex;align-items:stretch;border-top:1px solid rgba(255,255,255,.06)';

    const hdr = el('div', 'rowhdr');
    hdr.style.cssText = 'width:170px;flex:0 0 170px';
    const ic = el('div', 'ic', part.icon);
    ic.style.color = part.color;
    const txt = el('div');
    txt.appendChild(el('div', 'nm', part.name));
    const who = el('div', 'who');
    const bassFilled = (song.bass || []).length > 0;
    if (part.id === 'bass') {
      part.claim = !bassFilled;
      if (bassFilled) part.who = '我 · 已认领';
    }
    if (part.claim) {
      const a = el('span', 'claimBtn', '+ 认领贝斯声部');
      a.style.cssText = 'color:#c4b5fd;cursor:pointer;border-bottom:1px dashed #7c5cd6';
      a.addEventListener('click', () => claimBass());
      who.appendChild(a);
    } else if (part.id === 'drums') {
      who.innerHTML = '<b>我</b>';
    } else {
      who.textContent = part.who;
    }
    txt.appendChild(who);
    hdr.appendChild(ic);
    hdr.appendChild(txt);
    row.appendChild(hdr);

    const lane = el('div', 'lane');
    lane.style.flex = '1';
    lane.style.minHeight = part.h + 'px';
    lane.dataset.part = part.id;
    /* 拍线 */
    const beats = el('div', 'beats');
    beats.style.cssText = 'position:absolute;inset:0;display:grid;pointer-events:none';
    beats.style.gridTemplateColumns = `repeat(${song.bars * BEATS}, 1fr)`;
    for (let i = 0; i < song.bars * BEATS; i++) {
      const b = el('i');
      if (i % BEATS === 0) b.className = 'b';
      beats.appendChild(b);
    }
    lane.appendChild(beats);

    const holder = el('div', 'holder');
    holder.style.cssText = 'position:absolute;inset:0';
    lane.appendChild(holder);

    lane.appendChild(makePlayhead());
    row.appendChild(lane);
    gridEl.appendChild(row);
    laneEls[part.id] = { lane, holder, head: hdr };
  });

  renderLyrics();
  renderPitch();
  renderChords();
  renderStrips('keys');
  renderStrips('bass');
  renderDrums();
  updateMeta();
}

function makePlayhead() {
  const ph = el('div', 'playhead');
  ph.style.left = '0%';
  ph.style.display = 'none';
  const cap = el('div', 'cap');
  ph.appendChild(cap);
  return ph;
}

/* 歌词块 */
function renderLyrics() {
  if (!laneEls.lyrics) return;
  const box = laneEls.lyrics.holder;
  box.innerHTML = '';
  const wrap = el('div', 'lyr');
  wrap.style.position = 'absolute';
  wrap.style.inset = '4px 0';
  song.lyrics.forEach(l => {
    if (l.ghost && !ST.showGhost) return;
    const cell = el('div', 'lyrcell');
    cell.style.cssText = 'position:absolute;top:0;bottom:0;display:flex;align-items:center;padding:0 4px';
    cell.style.left = pct(l.bar * BEATS) + '%';
    cell.style.width = pct((l.span || 2) * BEATS) + '%';
    const b = el('div', 'lyrbox' + (l.ghost ? ' ghost' : ''), l.text);
    b.addEventListener('click', () => editLyric(l));
    cell.appendChild(b);
    wrap.appendChild(cell);
  });
  box.appendChild(wrap);
}

/* 人声音高 */
function renderPitch() {
  if (!laneEls.vocal) return;
  const box = laneEls.vocal.holder;
  box.innerHTML = '';
  const lo = 62, hi = 82;
  song.vocal.forEach(n => {
    const y = 1 - clamp((n.midi - lo) / (hi - lo), 0, 1);
    const d = el('div');
    d.style.cssText = `position:absolute;border-radius:3px;background:#4fd1a5;opacity:.92`;
    d.style.left = pct(n.beat) + '%';
    const w = pct(n.dur);
    d.style.width = 'calc(' + w + '% - 3px)';
    d.style.height = '8px';
    d.style.top = 'calc(' + (y * 100) + '% - 4px)';
    d.style.boxShadow = '0 0 6px rgba(79,209,165,.4)';
    box.appendChild(d);
  });
}

/* 和弦卡 */
function renderChords() {
  if (!laneEls.guitar) return;
  const box = laneEls.guitar.holder;
  box.innerHTML = '';
  const wrap = el('div', 'chd');
  wrap.style.cssText = 'position:absolute;inset:4px 0;display:flex';
  song.chords.forEach((c, i) => {
    const cell = el('div', 'chdcell');
    cell.style.flex = '1';
    cell.style.padding = '0 3px';
    const card = el('div', 'chdcard');
    card.textContent = c;
    card.appendChild(el('small', null, '↓↑↓↑'));
    card.style.cursor = 'pointer';
    card.addEventListener('click', () => pickChord(i));
    cell.appendChild(card);
    wrap.appendChild(cell);
  });
  box.appendChild(wrap);
}

/* 键盘 / 贝斯 条 */
function renderStrips(id) {
  if (!laneEls[id]) return;
  const box = laneEls[id].holder;
  box.innerHTML = '';
  const notes = song[id] || [];
  if (!notes.length) {
    const hint = el('div');
    hint.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;color:#7d6672;font-size:12px';
    hint.textContent = id === 'bass' ? '空轨 · 点击这里认领，让程序按你的鼓写一条贝斯线' : '空轨';
    if (id === 'bass') {
      hint.style.cursor = 'pointer';
      hint.style.color = '#c4b5fd';
      hint.addEventListener('click', claimBass);
    }
    box.appendChild(hint);
    return;
  }
  const midis = notes.map(n => n.midi);
  const lo = Math.min(...midis) - 2, hi = Math.max(...midis) + 2;
  notes.forEach(n => {
    const y = 1 - clamp((n.midi - lo) / Math.max(1, hi - lo), 0, 1);
    const d = el('div');
    const isBass = id === 'bass';
    d.style.cssText = 'position:absolute;border-radius:4px;' +
      'background:' + (isBass ? '#a78bfa' : '#a3e635') + ';' +
      'opacity:' + (isBass ? .9 : .78);
    d.style.left = pct(n.beat) + '%';
    d.style.width = 'calc(' + pct(n.dur) + '% - 2px)';
    d.style.height = isBass ? '7px' : '6px';
    d.style.top = 'calc(' + (y * 100) + '% - 3px)';
    box.appendChild(d);
  });
}

/* 鼓 */
const DRUMROWS = ['CC', 'HH', 'OH', 'S1', 'S2', 'SD', 'FT', 'KD'];
function renderDrums() {
  if (!laneEls.drums) return;
  const box = laneEls.drums.holder;
  box.innerHTML = '';
  const rows = 6;
  song.drums.forEach(n => {
    const rowIdx = { CC: 0, HH: 0, OH: 0, S1: 1, S2: 2, SD: 3, FT: 4, KD: 5 }[n.type] || 0;
    const d = el('div');
    d.style.cssText = 'position:absolute;border-radius:3px;background:#e5454f';
    d.style.left = pct(n.beat) + '%';
    d.style.width = '7px';
    d.style.marginLeft = '-3px';
    d.style.height = (n.type === 'KD' ? 12 : 8) + 'px';
    d.style.top = 'calc(' + ((rowIdx + 0.5) / rows * 100) + '% - 4px)';
    d.style.opacity = n.type === 'HH' ? .75 : 1;
    d.dataset.beat = String(n.beat);
    box.appendChild(d);
  });
  box.classList.add('drm');
}

function updateMeta() {
  $('#bpmIn').value = song.bpm;
  $('#songTitle').value = song.title;
  $('#keyLabel').textContent = `4/4 · ${song.key} 大调`;
  $('#verLabel').textContent = `第 ${curVersion} 版`;
  $('#timeLabel').textContent = '00:00 / ' + fmt(song.bars * BEATS * spb());
}
function fmt(s) {
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
}

/* ==================== 播放 ==================== */
const P = { playing: false, startAt: 0, startBeat: 0, timer: null, raf: 0, sched: {}, hitNotes: [] };

function startPlay(fromBeat, punchMode) {
  if (!initAudio()) { toast('这个浏览器不支持 Web Audio'); return; }
  stopPlay();
  P.playing = true;
  P.startBeat = fromBeat || 0;
  P.startAt = ac.currentTime + 0.12;
  P.sched = {};
  P.hitNotes = [];
  P.punch = !!punchMode;
  if (P.punch) {
    SCORE.reset();
  }
  $('#playBtn').textContent = '■';
  P.timer = setInterval(tickSchedule, 25);
  P.raf = requestAnimationFrame(drawTick);
  document.querySelectorAll('.playhead').forEach(p => { p.style.display = ''; });
}

function stopPlay() {
  P.playing = false;
  clearInterval(P.timer);
  cancelAnimationFrame(P.raf);
  $('#playBtn').textContent = '▶';
  document.querySelectorAll('.playhead').forEach(p => { p.style.display = 'none'; });
  updateTime(P.startBeat || 0);
  if (P.punch && SCORE.notes.length) showPunchResult();
}

function beatToTime(beat) {
  return P.startAt + (beat - P.startBeat) * spb();
}
function curBeat() {
  if (!P.playing || !ac) return 0;
  return P.startBeat + (aNow() - P.startAt) / spb();
}

function tickSchedule() {
  if (!P.playing) return;
  const ahead = Math.max(0.3, spb() * 1.2);
  const t0 = aNow();
  const beatFrom = curBeat();
  const beatTo = beatFrom + ahead / spb();

  const fire = (key, beat, fn) => {
    if (beat < beatFrom - 0.2) return;
    if (beat > beatTo) return;
    const k = key + '@' + beat.toFixed(3);
    if (P.sched[k]) return;
    P.sched[k] = 1;
    fn(beatToTime(beat));
  };

  if (!ST.solo) {
    song.vocal.forEach((n, i) => fire('v' + i, n.beat, t => playVocal(t, n.midi, n.dur * spb() * 0.95)));
    song.keys.forEach((n, i) => fire('k' + i, n.beat, t => playKeys(t, n.midi, n.dur * spb(), n.v)));
    song.bass.forEach((n, i) => fire('b' + i, n.beat, t => playBass(t, n.midi, n.dur * spb() * 0.92, 0.35 + (S.volB / 100) * 0.75)));
    song.chords.forEach((c, bar) => {
      const notes = (CHORD[c] || CHORD.C).map(m => m);
      for (let s = 0; s < 4; s++) {
        fire('g' + bar + '_' + s, bar * BEATS + s * 0.5, t => playGuitar(t, notes, s % 2 ? 0.22 : 0.3, 1));
      }
    });
  }
  song.drums.forEach((n, i) => fire('d' + i, n.beat, t => {
    const fn = DRUMFN[n.type];
    if (fn) fn(t, 0.9);
  }));

  if (P.punch) {
    song.drums.forEach((n, i) => {
      if (n.beat >= beatFrom - 0.05 && n.beat < beatTo) {
        SCORE.addTarget(n, beatToTime(n.beat));
      }
    });
  }

  const end = totalBeats();
  if (beatFrom > end - 0.01 && beatFrom < end + 3) {
    if (ST.loop && !P.punch) {
      const back = P.startBeat;
      P.startAt = P.startAt + (end - back) * spb();
      P.sched = {};
    } else {
      stopPlay();
    }
  }
}

function drawTick() {
  if (!P.playing) return;
  const b = curBeat();
  const p = pct(clamp(b, 0, totalBeats()));
  document.querySelectorAll('.playhead').forEach(ph => { ph.style.left = p + '%'; });
  updateTime(b);
  curLyricHighlight(b);
  SCORE.expire(b);
  if (P.punch) {
    P.frameCount = (P.frameCount || 0) + 1;
    if (P.frameCount % 8 === 0) updatePunchList(SCORE.stats());
  }
  P.raf = requestAnimationFrame(drawTick);
}

function updateTime(b) {
  const t = clamp(b, 0, totalBeats()) * spb();
  $('#timeLabel').textContent = fmt(t) + ' / ' + fmt(totalBeats() * spb());
}

let lastLyrBar = -1;
function curLyricHighlight(b) {
  const bar = Math.floor(b / BEATS);
  if (bar === lastLyrBar) return;
  lastLyrBar = bar;
  const cells = laneEls.lyrics ? laneEls.lyrics.holder.querySelectorAll('.lyrbox') : [];
  let idx = -1;
  song.lyrics.forEach((l, i) => {
    if (bar >= l.bar && bar < l.bar + (l.span || 2)) idx = i;
  });
  cells.forEach((c, i) => c.classList.toggle('cur', i === idx));
}

/* ==================== 判定计分 ==================== */
const SCORE = {
  targets: [], notes: [], startAt: 0,
  reset() { this.targets = []; this.notes = []; },
  addTarget(n, t) {
    const key = n.type + '@' + n.beat;
    if (this.targets.some(x => x.key === key)) return;
    this.targets.push({ key, type: n.type, beat: n.beat, t, done: false, judged: null });
  },
  expire(beat) {
    const now = aNow();
    this.targets.forEach(tg => {
      if (!tg.done && now - tg.t > 0.16) {
        tg.done = true;
        tg.judged = 'miss';
        this.notes.push({ d: 'miss', type: tg.type });
      }
    });
  },
  hit(type) {
    if (!P.punch) return null;
    /* 只用「已经到点」的音符判定：提前最多 0.18 秒，避免抢按命中还没到的音符 */
    const now = aNow() + 0.18;
    let best = null, bd = 9;
    this.targets.forEach(tg => {
      if (tg.done) return;
      if (tg.t > now) return;
      const d = Math.abs(aNow() - tg.t);
      if (d < bd) { bd = d; best = tg; }
    });
    if (!best || bd > 0.17) {
      this.notes.push({ d: 'extra', type });
      return 'extra';
    }
    best.done = true;
    let r;
    if (bd <= 0.042) r = 'perfect';
    else if (bd <= 0.085) r = 'good';
    else r = 'ok';
    /* 打错鼓：时值对但鼓位不对 */
    const same = best.type === type || (best.type === 'HH' && type === 'OH') || (best.type === 'OH' && type === 'HH');
    if (!same) r = 'wrong';
    best.judged = r;
    this.notes.push({ d: r, type, dt: now - best.t });
    return r;
  },
  stats() {
    const n = this.notes.length;
    if (!n) return { acc: 0, perfect: 0, good: 0, ok: 0, miss: 0, wrong: 0, extra: 0, total: this.targets.length };
    const c = { perfect: 0, good: 0, ok: 0, miss: 0, wrong: 0, extra: 0 };
    this.notes.forEach(x => { c[x.d] = (c[x.d] || 0) + 1; });
    const pts = c.perfect * 100 + c.good * 78 + c.ok * 48;
    const denom = Math.max(n, this.targets.length);
    return { acc: Math.round(pts / Math.max(1, denom)), ...c, total: this.targets.length };
  }
};

/* ==================== 输入 ==================== */
const KEYMAP = {
  Space: 'KD', KeyF: 'SD', KeyJ: 'HH', KeyO: 'OH', KeyH: 'FT',
  KeyT: 'S1', KeyY: 'S2', KeyR: 'CC', KeyK: 'KD'
};

function drumHit(type) {
  if (!initAudio()) return;
  const fn = DRUMFN[type];
  if (fn) fn(ac.currentTime, 0.95);
  flashDrum(type);
  if (P.punch && P.playing) {
    const r = SCORE.hit(type);
    if (r) floatJudge(r);
  }
}
function flashDrum(type) {
  const lane = laneEls.drums;
  if (!lane) return;
  lane.lane.style.background = 'rgba(229,69,79,.12)';
  clearTimeout(lane._t);
  lane._t = setTimeout(() => { lane.lane.style.background = ''; }, 90);
}
let judgeTO = null;
function floatJudge(r) {
  const map = { perfect: ['完美', '#ffd25a'], good: ['很好', '#fff'], ok: ['还行', '#efbcab'], wrong: ['打错鼓', '#ff8a7a'], extra: ['多打', '#ff8a7a'], miss: ['漏了', '#9c8a8a'] };
  const [txt, color] = map[r] || ['', '#fff'];
  let tag = $('#judgeFloat');
  if (!tag) {
    tag = el('div');
    tag.id = 'judgeFloat';
    tag.style.cssText = 'position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);z-index:50;font-weight:900;font-size:30px;pointer-events:none;transition:opacity .2s';
    document.querySelector('.roomroot').appendChild(tag);
  }
  tag.textContent = txt;
  tag.style.color = color;
  tag.style.opacity = '1';
  clearTimeout(judgeTO);
  judgeTO = setTimeout(() => { tag.style.opacity = '0'; }, 320);
}

/* ==================== 建议引擎（本地规则） ==================== */
const Suggest = {
  progressions: [
    { name: 'I–V–vi–IV', map: [0, 7, 9, 5] },
    { name: 'vi–IV–I–V', map: [9, 5, 0, 7] },
    { name: 'I–vi–IV–V', map: [0, 9, 5, 7] },
    { name: 'IV–V–iii–vi', map: [5, 7, 4, 9] }
  ],
  chordFor(deg) {
    const map = { 0: 'C', 2: 'Dm', 4: 'Em', 5: 'F', 7: 'G', 9: 'Am', 11: 'Bm' };
    return map[deg] || 'C';
  },
  suggestChords(section) {
    const p = this.progressions[1];
    const degrees = [6, 4, 1, 5];
    const names = p.map.map(d => this.chordFor(d));
    const roman = ['vi', 'IV', 'I', 'V'];
    const lastRoman = roman[degrees.indexOf(degrees[3])] || roman[3];
    return {
      title: '副歌试试 ' + names.slice(0, 4).join(' → '),
      detail: '「vi–IV–I–V」是流行里最稳的一条进行，最后落在 ' + lastRoman + '（' + names[3] + '）会把副歌推回主歌。和你鼓谱里反拍开镲的位置也合得上。',
      chords: [names[0], names[1], names[2], names[3], names[0], names[1], names[2], names[3]],
      bars: [4, 7]
    };
  },
  suggestBass(chords) {
    const out = [];
    for (let b = 0; b < song.bars; b++) {
      const c = CHORD[chords[b]] || CHORD.C;
      const root = c[0] - 12;
      /* 让贝斯跟着底鼓落点走 */
      const kicks = song.drums.filter(n => n.type === 'KD' && Math.floor(n.beat / BEATS) === b).map(n => n.beat - b * BEATS);
      const beats = kicks.length ? kicks : [0, 2];
      beats.forEach(bt => out.push({ beat: b * BEATS + bt, midi: root, dur: 0.8 }));
      if (b % 2 === 1) out.push({ beat: b * BEATS + 3.5, midi: root + 7, dur: 0.45 });
    }
    return out;
  },
  lyricCandidates(keywords) {
    const kw = keywords && keywords.length ? keywords : ['晚风', '操场', '毕业', '心跳'];
    const a = kw[0], b = kw[1] || '操场', c = kw[2] || '心跳';
    return [
      '把' + a + '唱成一首还没写完的歌',
      '让' + c + '一直响到' + b + '熄灯',
      '我们数着拍子把夏天留在' + b
    ];
  }
};

/* ==================== 交互 ==================== */
const S = { panG: -28, volB: 80 };

function pickChord(bar) {
  const opts = ['C', 'G', 'Am', 'F', 'Dm', 'Em', 'G7', 'Cmaj7'];
  openModal('换第 ' + (bar + 1) + ' 小节的和弦', 
    '<div class="row" style="flex-wrap:wrap">' + opts.map(c =>
      `<button class="mini" data-chord="${c}" style="min-width:56px;padding:8px 12px">${c}</button>`
    ).join('') + '</div>',
    () => {
      $$('#mcard [data-chord]').forEach(b => {
        b.addEventListener('click', () => {
          song.chords[bar] = b.dataset.chord;
          renderChords();
          closeModal();
          toast('第 ' + (bar + 1) + ' 小节改成 ' + b.dataset.chord);
        });
      });
    });
}

function editLyric(l) {
  openModal('改这一句歌词',
    `<p>当前：${l.text}</p><textarea id="lyEdit">${l.text}</textarea>`,
    () => {
      $('#lyEdit').focus();
      const btn = el('button', 'dbtn go', '保存');
      btn.style.marginTop = '12px';
      btn.addEventListener('click', () => {
        const v = $('#lyEdit').value.trim();
        if (v) { l.text = v; renderLyrics(); toast('已更新歌词'); }
        closeModal();
      });
      $('#rm-mcard').appendChild(btn);
    });
}

function claimBass() {
  song.bass = Suggest.suggestBass(song.chords);
  renderStrips('bass');
  const part = PARTS.find(p => p.id === 'bass');
  part.claim = false;
  part.who = '我 · 已认领';
  rebuildHeaders();
  toast('已认领贝斯声部：按你底鼓的落点写了一条贝斯线');
}

function rebuildHeaders() {
  PARTS.forEach(p => {
    const l = laneEls[p.id];
    if (!l) return;
    const who = l.head.querySelector('.who');
    if (!who) return;
    if (p.id === 'bass') {
      p.claim = (song.bass || []).length === 0;
      if (!p.claim) p.who = '我 · 已认领';
    }
    if (p.claim) {
      who.innerHTML = '';
      const a = el('span', null, '+ 认领贝斯声部');
      a.style.cssText = 'color:#c4b5fd;cursor:pointer;border-bottom:1px dashed #7c5cd6';
      a.addEventListener('click', claimBass);
      who.appendChild(a);
    } else if (p.id === 'drums') {
      who.innerHTML = '<b>我</b>';
    } else {
      who.textContent = p.who;
    }
  });
}

/* ==================== 弹窗 ==================== */
function openModal(title, body, after) {
  const card = $('#rm-mcard');
  card.innerHTML = `<h2>${title}</h2>${body}`;
  const row = el('div', 'row');
  const close = el('button', 'dbtn', '关闭');
  close.addEventListener('click', closeModal);
  row.appendChild(close);
  card.appendChild(row);
  $('#rm-modal').hidden = false;
  if (after) after();
}
function closeModal() { $('#rm-modal').hidden = true; }

/* 合奏闯关结果 */
function showPunchResult() {
  const st = SCORE.stats();
  const stars = st.acc >= 92 ? 3 : st.acc >= 80 ? 2 : st.acc >= 60 ? 1 : 0;
  const adv = [];
  if (st.miss > st.total * 0.25) adv.push('漏音偏多：先把速度降到 80 BPM，只打军鼓和底鼓两轨。');
  if (st.wrong > 0) adv.push('有 ' + st.wrong + ' 下打错鼓：注意高嗵、中嗵、落地嗵的手顺，过门是从高往低走。');
  if (st.extra > 3) adv.push('多打了 ' + st.extra + ' 下：休止的地方手要停下来。');
  if (!adv.length) adv.push(st.acc >= 92 ? '很稳，可以试副歌换开镲的版本。' : '再练两遍，把八分踩镲压得更平均。');
  openModal('合奏闯关 · 小结',
    `<div class="big" style="font-size:46px;font-weight:800;font-family:var(--m);color:#e5454f">${st.acc}<small style="font-size:14px;color:#a8949c"> % 合拍度</small></div>
     <p>${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</p>
     <p>完美 ${st.perfect} · 很好 ${st.good} · 还行 ${st.ok} · 漏 ${st.miss} · 打错鼓 ${st.wrong} · 多打 ${st.extra}</p>
     <ul style="padding-left:1.2em;color:#d8c6cc;font-size:14px">${adv.map(a => '<li>' + a + '</li>').join('')}</ul>`,
    null);
  updatePunchList(st);
}

function updatePunchList(st) {
  const box = $('#punchList');
  if (!box) return;
  const data = [
    { n: '我 · 鼓', v: (st && st.total) ? st.acc : null, c: '#e5454f' },
    { n: '鹿 · 唱', v: 88, c: '#4fd1a5' },
    { n: '哲 · 吉他', v: 91, c: '#6aa9ff' },
    { n: 'M · 键盘', v: 96, c: '#a3e635' }
  ];
  box.innerHTML = '';
  data.forEach(d => {
    const it = el('div', 'it');
    it.appendChild(el('div', null, d.n));
    const bar = el('div', 'bar');
    const i = el('i');
    i.style.width = (d.v === null ? 0 : d.v) + '%';
    i.style.background = d.c;
    bar.appendChild(i);
    it.appendChild(bar);
    it.appendChild(el('div', 'v', d.v === null ? '—' : d.v + '%'));
    it.lastChild.style.color = d.c;
    box.appendChild(it);
  });
}

/* ==================== 分享口令 ==================== */
function encodeSong() {
  const pack = {
    t: song.title,
    b: song.bpm,
    k: song.key,
    c: song.chords,
    l: song.lyrics.map(x => [x.bar, x.span || 2, x.text]),
    v: song.vocal.map(n => [n.beat, n.midi, n.dur]),
    y: song.keys.map(n => [n.beat, n.midi, n.dur]),
    s: song.bass.map(n => [n.beat, n.midi, n.dur]),
    d: song.drums.map(n => [n.beat, n.type])
  };
  const json = JSON.stringify(pack);
  return 'RM1.' + btoa(unescape(encodeURIComponent(json)));
}
function decodeSong(code) {
  const raw = code.trim().replace(/^RM1\./, '');
  const json = decodeURIComponent(escape(atob(raw)));
  const p = JSON.parse(json);
  const out = {
    title: p.t || '未命名', bpm: clamp(+p.b || 96, 40, 200), key: p.k || 'C',
    bars: BARS, sections: song.sections, chords: p.c || [], lyrics: [],
    vocal: [], keys: [], bass: [], drums: []
  };
  out.lyrics = (p.l || []).map(x => ({ bar: x[0], span: x[1], text: x[2] }));
  out.vocal = (p.v || []).map(x => ({ beat: x[0], midi: x[1], dur: x[2] }));
  out.keys = (p.y || []).map(x => ({ beat: x[0], midi: x[1], dur: x[2], v: 0.5 }));
  out.bass = (p.s || []).map(x => ({ beat: x[0], midi: x[1], dur: x[2] }));
  out.drums = (p.d || []).map(x => ({ beat: x[0], type: x[1] }));
  return out;
}

function openShare() {
  const code = encodeSong();
  openModal('分享这首歌',
    `<p>把下面这串口令发出去，对方打开这个页面、粘贴进「导入」就能载入同一份编曲。整首歌就藏在口令里，不需要服务器。</p>
     <textarea id="shareCode" readonly>${code}</textarea>
     <div class="row"><button class="dbtn go" id="copyCode">复制口令</button>
     <button class="dbtn" id="importBtn">导入别人的口令</button></div>
     <h3>为什么不做二维码</h3>
     <p>整首编曲数据量偏大，二维码会密到扫不出来。口令更稳，也方便贴在聊天里。</p>`,
    () => {
      $('#copyCode').addEventListener('click', async () => {
        const ta = $('#shareCode');
        ta.select();
        try { await navigator.clipboard.writeText(code); toast('已复制'); }
        catch (e) { document.execCommand('copy'); toast('已复制'); }
      });
      $('#importBtn').addEventListener('click', openImport);
    });
}

function openImport() {
  openModal('导入别人的口令',
    `<p>把你收到的口令整段粘进来。</p>
     <textarea id="importCode" placeholder="RM1.……"></textarea>
     <div class="row"><button class="dbtn go" id="doImport">载入</button></div>`,
    () => {
      $('#doImport').addEventListener('click', () => {
        const v = $('#importCode').value.trim();
        if (!v) { toast('口令是空的'); return; }
        try {
          const s = decodeSong(v);
          song = s;
          curVersion++;
          buildGrid();
          renderPanels();
          closeModal();
          toast('已载入：' + s.title);
        } catch (e) {
          toast('口令解析失败，检查有没有复制完整');
        }
      });
    });
}

/* ==================== 版本记录 ==================== */
function snapshot(label) {
  versions.push({
    v: curVersion,
    at: new Date().toLocaleString('zh-CN', { hour12: false }),
    label: label || '手动保存',
    data: JSON.parse(JSON.stringify({ chords: song.chords, lyrics: song.lyrics, bass: song.bass, vocal: song.vocal, keys: song.keys, drums: song.drums, bpm: song.bpm }))
  });
  if (versions.length > 20) versions.shift();
}
function openVersions() {
  const list = versions.length
    ? versions.slice().reverse().map((x, i) =>
        `<button class="ver" data-vi="${versions.length - 1 - i}">
          <b>第 ${x.v} 版</b><span>${x.label} · ${x.at}</span><i>恢复</i>
        </button>`).join('')
    : '<p>还没有历史版本。播放或修改后会自动记一版。</p>';
  openModal('版本记录',
    `<p>每次播放会存一版，最多保留 20 版。点一下就能回到当时的样子。</p>
     <div class="verlist">${list}</div>
     <div class="row"><button class="dbtn" id="snapNow">存一版当前状态</button></div>`,
    () => {
      const b = $('#snapNow');
      if (b) b.addEventListener('click', () => { snapshot('手动'); openVersions(); });
      $$('#mcard .ver').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = +btn.dataset.vi;
          const v = versions[idx];
          if (!v) return;
          Object.assign(song, JSON.parse(JSON.stringify(v.data)));
          buildGrid(); renderPanels(); closeModal();
          toast('已回到第 ' + v.v + ' 版');
        });
      });
    });
}

/* ==================== 视频导出 ==================== */
const EXP = { rec: null, canvas: null, ctx: null, chunks: [], running: false };

function buildStageCanvas() {
  const c = document.createElement('canvas');
  c.width = 1280; c.height = 720;
  EXP.canvas = c;
  EXP.ctx = c.getContext('2d');
  return c;
}

function drawStage(b) {
  const c = EXP.ctx, W = 1280, H = 720;
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2a1119');
  g.addColorStop(1, '#0b0709');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);

  /* 标题 */
  c.fillStyle = '#f6ece8';
  c.font = '800 34px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
  c.fillText(song.title, 48, 58);
  c.fillStyle = '#a8949c';
  c.font = '600 18px ui-monospace,Menlo,monospace';
  c.fillText(song.bpm + ' BPM · 4/4 · ' + song.key + ' 大调', 48, 88);
  c.textAlign = 'right';
  c.fillText(fmt(clamp(b, 0, totalBeats()) * spb()), W - 48, 62);
  c.textAlign = 'left';

  /* 六轨条带 */
  const top = 130, laneH = 78, gap = 8, left = 48, right = W - 48;
  PARTS.forEach((p, i) => {
    const y = top + i * (laneH + gap);
    c.fillStyle = 'rgba(255,255,255,.04)';
    c.fillRect(left, y, right - left, laneH);
    c.fillStyle = p.color;
    c.font = '700 16px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
    c.fillText(p.name, left + 12, y + 24);

    const x0 = left + 110, w = right - left - 126;
    const barW = w / song.bars;
    /* 小节线 */
    c.strokeStyle = 'rgba(255,255,255,.10)';
    for (let k = 0; k <= song.bars; k++) {
      c.beginPath();
      c.moveTo(x0 + k * barW, y + 8);
      c.lineTo(x0 + k * barW, y + laneH - 8);
      c.stroke();
    }

    if (p.id === 'lyrics') {
      song.lyrics.forEach(l => {
        const on = b >= l.bar * BEATS && b < (l.bar + (l.span || 2)) * BEATS;
        c.fillStyle = on ? '#4fd1a5' : 'rgba(79,209,165,.25)';
        c.fillRect(x0 + l.bar * barW + 2, y + 30, barW * (l.span || 2) - 4, 30);
        c.fillStyle = on ? '#0d1f1a' : 'rgba(220,255,245,.85)';
        c.font = '800 16px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
        c.fillText(l.text, x0 + l.bar * barW + 10, y + 51);
      });
    } else if (p.id === 'vocal' || p.id === 'keys' || p.id === 'bass') {
      const notes = song[p.id] || [];
      notes.forEach(n => {
        const x = x0 + (n.beat / totalBeats()) * w;
        const nw = Math.max(3, (n.dur / totalBeats()) * w);
        const on = b >= n.beat && b < n.beat + n.dur;
        const midis = notes.map(m => m.midi);
        const lo = Math.min(...midis) - 3, hi = Math.max(...midis) + 3;
        const yy = y + laneH - 14 - ((n.midi - lo) / Math.max(1, hi - lo)) * (laneH - 32);
        c.fillStyle = on ? p.color : 'rgba(255,255,255,.28)';
        c.fillRect(x, yy, Math.max(4, nw - 2), 8);
      });
    } else if (p.id === 'guitar') {
      song.chords.forEach((ch, bi) => {
        const on = Math.floor(b / BEATS) === bi;
        c.fillStyle = on ? 'rgba(106,169,255,.85)' : 'rgba(106,169,255,.22)';
        c.fillRect(x0 + bi * barW + 3, y + 26, barW - 6, laneH - 46);
        c.fillStyle = on ? '#08101f' : '#cfe0ff';
        c.font = '900 26px ui-monospace,Menlo,monospace';
        c.textAlign = 'center';
        c.fillText(ch, x0 + bi * barW + barW / 2, y + laneH - 26);
        c.textAlign = 'left';
      });
    } else if (p.id === 'drums') {
      song.drums.forEach(n => {
        const x = x0 + (n.beat / totalBeats()) * w;
        const on = Math.abs(b - n.beat) < 0.16;
        const rowIdx = { CC: 0, HH: 0, OH: 0, S1: 1, S2: 2, SD: 3, FT: 4, KD: 5 }[n.type] || 0;
        c.fillStyle = on ? '#ffd25a' : 'rgba(229,69,79,.85)';
        const hh = on ? 12 : 8;
        c.fillRect(x - 2, y + 22 + rowIdx * 9, 6, hh);
      });
    }
  });

  /* 播放头 */
  const px = 48 + 110 + (clamp(b, 0, totalBeats()) / totalBeats()) * (W - 48 - (48 + 110) - 16);
  c.fillStyle = 'rgba(224,165,38,.9)';
  c.fillRect(px, 120, 2, H - 120 - 40);
}

async function exportVideo() {
  if (EXP.running) { toast('正在录制，先等它结束'); return; }
  if (!initAudio()) { toast('这个浏览器不支持录音'); return; }
  if (!window.MediaRecorder) { toast('这个浏览器不支持录制，换 Chrome 或 Edge'); return; }

  const canvas = buildStageCanvas();
  const stream = canvas.captureStream(30);
  recDest.stream.getAudioTracks().forEach(t => stream.addTrack(t));

  let mime = 'video/webm;codecs=vp9,opus';
  if (!MediaRecorder.isTypeSupported(mime)) mime = 'video/webm;codecs=vp8,opus';
  if (!MediaRecorder.isTypeSupported(mime)) mime = 'video/webm';
  let rec;
  try {
    rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4000000 });
  } catch (e) {
    toast('这个浏览器无法创建录制器');
    return;
  }
  EXP.rec = rec;
  EXP.chunks = [];
  EXP.running = true;
  rec.ondataavailable = e => { if (e.data && e.data.size) EXP.chunks.push(e.data); };
  rec.onstop = () => {
    const blob = new Blob(EXP.chunks, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = song.title + ' · 乐队房间.webm';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    EXP.running = false;
    toast('视频已导出（WebM），约 ' + (blob.size / 1048576).toFixed(1) + ' MB');
  };

  openModal('正在导出演奏视频',
    `<p>会把整首（8 小节）录成一段 1280×720 的视频，含演奏画面和全部声部音频。</p>
     <p id="expProg" style="color:#ffd25a;font-weight:700">准备中……</p>
     <p style="font-size:13px">用的是浏览器自带录制，输出 WebM 格式。手机相册可能不认这个格式，需要转成 MP4 才能直接发。</p>`,
    null);

  startPlay(0, false);
  rec.start(200);
  const total = totalBeats() * spb();
  const t0 = performance.now();
  const loop = () => {
    const b = clamp((performance.now() - t0) / 1000 / spb(), 0, totalBeats());
    drawStage(b);
    const prog = $('#expProg');
    if (prog) prog.textContent = '录制中 ' + Math.round(b / totalBeats() * 100) + '%';
    if (b < totalBeats() - 0.02) {
      requestAnimationFrame(loop);
    } else {
      setTimeout(() => {
        try { rec.stop(); } catch (e) {}
        stopPlay();
        closeModal();
      }, 400);
    }
  };
  requestAnimationFrame(loop);
}

/* ==================== 右侧面板 ==================== */
function renderPanels() {
  /* 歌词灵感 */
  const tags = ['晚风', '操场', '毕业', '心跳'];
  const tb = $('#lyTags');
  tb.innerHTML = '';
  tags.forEach(t => tb.appendChild(el('span', 'tag', t)));
  const cands = Suggest.lyricCandidates(tags);
  const lb = $('#lyCands');
  lb.innerHTML = '';
  cands.forEach((c, i) => {
    const box = el('div', 'cand' + (i ? ' g' : ''));
    box.textContent = c;
    const row = el('div', 'candrow');
    const use = el('button', 'mini gold', '采纳');
    use.addEventListener('click', () => {
      const ghost = song.lyrics.find(l => l.ghost);
      const target = ghost || song.lyrics[song.lyrics.length - 1];
      if (target) { target.text = c; target.ghost = false; renderLyrics(); }
      else song.lyrics.push({ bar: 6, span: 2, text: c });
      renderLyrics();
      toast('已写入副歌最后一句');
    });
    const re = el('button', 'mini', '换一句');
    re.addEventListener('click', () => {
      const list = Suggest.lyricCandidates(tags);
      box.textContent = list[Math.floor(Math.random() * list.length)];
    });
    row.appendChild(use);
    row.appendChild(re);
    box.appendChild(row);
    lb.appendChild(box);
  });

  /* 和弦与贝斯 */
  const sug = Suggest.suggestChords();
  $('#chordTip').textContent = sug.detail;

  /* 合拍度 */
  const st = SCORE.stats();
  updatePunchList(st);
}

/* ==================== 事件绑定 ==================== */
function bind() {
  $('#playBtn').addEventListener('click', () => {
    if (P.playing) { stopPlay(); return; }
    startPlay(0, false);
  });

  $('#btnPunch').addEventListener('click', () => startPunch());
  $('#btnPunch2').addEventListener('click', () => startPunch());
  function startPunch() {
    ST.solo = false;
    $('#btnSolo').classList.remove('on');
    snapshot('开始闯关前');
    startPlay(0, true);
    toast('合奏闯关开始：跟着蓝色和弦和红色鼓点打，空格=底鼓 J=踩镲 F=军鼓');
  }

  $('#btnSolo').addEventListener('click', e => {
    ST.solo = !ST.solo;
    e.currentTarget.classList.toggle('on', ST.solo);
    toast(ST.solo ? '只听我的声部（鼓）' : '已恢复全乐队');
  });

  $('#btnVers').addEventListener('click', openVersions);
  $('#btnShare').addEventListener('click', openShare);
  $('#btnExport').addEventListener('click', exportVideo);
  $('#btnHelp').addEventListener('click', () => openModal('怎么用',
    `<h3>一个人也能排歌</h3>
     <p>六条轨道对齐同一小节网格。点歌词改词，点和弦卡换和弦，点「认领贝斯声部」会按你鼓的底鼓落点写一条贝斯线。</p>
     <h3>合奏闯关</h3>
     <p>点「合奏闯关」从头播一遍，同时给你打鼓评分。键位：空格/底鼓、J/踩镲、F/军鼓、H/落地嗵、T/高嗵、Y/中嗵、O/开镲、R/吊镲。</p>
     <h3>分享与导出</h3>
     <p>「分享歌曲」把整首编曲压成一串口令，对方粘贴即可载入。「导出视频」用浏览器录制 1280×720 演奏视频。</p>
     <h3>诚实的边界</h3>
     <p>这是单人版：右侧的「千问建议」是本地规则引擎，不是联网大模型；队友声部由程序演奏，「合拍度」里只有我的鼓是真数据。真·四人实时同编需要服务端。</p>`, null));

  $('#applyChord').addEventListener('click', () => {
    const sug = Suggest.suggestChords();
    for (let b = sug.bars[0]; b <= sug.bars[1]; b++) {
      song.chords[b] = sug.chords[b] || song.chords[b];
    }
    song.bass = Suggest.suggestBass(song.chords);
    renderChords(); renderStrips('bass');
    const part = PARTS.find(p => p.id === 'bass');
    if (part.claim) { part.claim = false; part.who = '我 · 已认领'; rebuildHeaders(); }
    snapshot('采纳和弦建议');
    toast('已把 F→G→Em→Am 用到副歌，并重写贝斯线');
  });

  $('#playTry').addEventListener('click', () => startPlay(4 * BEATS, false));

  $('#panG').addEventListener('input', e => {
    S.panG = +e.target.value;
    $('#panGv').textContent = (S.panG === 0 ? 'C' : (S.panG < 0 ? 'L' : 'R') + Math.abs(S.panG));
  });
  $('#volB').addEventListener('input', e => {
    S.volB = +e.target.value;
    $('#volBv').textContent = S.volB;
  });

  $('#bpmIn').addEventListener('change', e => {
    song.bpm = clamp(+e.target.value || 96, 40, 200);
    updateMeta();
    if (P.playing) { stopPlay(); }
  });
  $('#songTitle').addEventListener('change', e => {
    song.title = e.target.value.trim() || '未命名';
  });

  $('#btnNote').addEventListener('click', () => {
    openModal('写一条房间留言',
      `<p>单人版里留言只存在你本地，相当于给自己或队友留备注。</p>
       <textarea id="noteText" placeholder="比如：副歌这里键盘停一小节"></textarea>
       <div class="row"><button class="dbtn go" id="doNote">留下</button></div>`,
      () => {
        $('#doNote').addEventListener('click', () => {
          const v = $('#noteText').value.trim();
          if (!v) { closeModal(); return; }
          const box = $('#btnNote').parentElement.parentElement;
          const d = el('div', 'cand g', '我 留言：' + v);
          box.insertBefore(d, box.querySelector('.candrow'));
          closeModal();
          toast('已记下');
        });
      });
  });

  $('#rm-modal').addEventListener('click', e => {
    if (e.target.id === 'modal') closeModal();
  });

  window.addEventListener('keydown', e => {
    var bandSec = document.getElementById('p-band');
    if (!bandSec || bandSec.hidden) return;
    if (!$('#rm-modal').hidden) {
      if (e.key === 'Escape') closeModal();
      return;
    }
    const tag = e.target.tagName;
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if (e.code === 'Space') { e.preventDefault(); drumHit('KD'); return; }
    const t = KEYMAP[e.code];
    if (t) { e.preventDefault(); drumHit(t); }
    if (e.code === 'Escape' && P.playing) stopPlay();
  });

  let rt = null;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { /* 布局是百分比，无需重绘数据 */ }, 120);
  });
}

/* ==================== 提示 ==================== */
let toastTimer = null;
function toast(msg) {
  const t = $('#rm-toast');
  t.firstChild.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ==================== 启动 ==================== */
function boot() {
  buildGrid();
  renderPanels();
  snapshot('打开时的初始版本');
  bind();
  updateMeta();
}
window.__syncBand = function (active) {
  if (!active && P.playing) { try { stopPlay(); } catch (e) {} }
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();