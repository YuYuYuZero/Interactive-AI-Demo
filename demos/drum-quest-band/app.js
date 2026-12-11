/* 鼓点闯关
 * 运行环境：普通网页，或小红书小工具容器（Chrome/WebView 61 基线，经典脚本，无内联脚本）
 * 说明：不联网、无 eval；数据优先走容器 Storage 接口，网页里退回 localStorage。
 * 曲库数据在 songs.js（来自「鼓手修炼场」），乐队房间在 room.js。
 */
(function () {
  'use strict';

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var RM = false;
  try { RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { RM = false; }
  var SVGNS = 'http://www.w3.org/2000/svg';

  function sv(tag, attrs) {
    var e = document.createElementNS(SVGNS, tag);
    if (attrs) { for (var k in attrs) { if (Object.prototype.hasOwnProperty.call(attrs, k)) e.setAttribute(k, attrs[k]); } }
    return e;
  }
  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined && txt !== null) e.textContent = txt;
    return e;
  }
  function clampBpm(v, d) {
    var n = Math.round(Number(v));
    if (!isFinite(n) || !n) n = d || 70;
    if (n < 30) n = 30;
    if (n > 240) n = 240;
    return n;
  }
  var has = function (arr, v) { return arr.indexOf(v) >= 0; };

  /* ============ 鼓定义 ============ */
  var DR = {
    CC: { n: '吊镲', s: '吊镲', kb: 'R', code: 'KeyR', hand: '右手', staff: -9, t: '段落开头“哗——”一下，常和底鼓同时砸下去。' },
    RD: { n: '叮叮镲', s: '叮叮', kb: 'U', code: 'KeyU', hand: '右手', staff: -5, t: '右上方那片厚的镲，副歌里常代替踩镲打持续的八分。' },
    HH: { n: '踩镲（闭）', s: '踩镲', kb: 'J', code: 'KeyJ', hand: '右手（交叉到左边）', staff: 0, t: '左脚踩住是“嚓”；两片镲压在一起，声音短。' },
    HO: { n: '开镲', s: '开镲', kb: 'O', code: 'KeyO', hand: '右手', staff: 0, t: '左脚松开，让两片镲打开，声音“嚓——”变长。' },
    S1: { n: '高音嗵鼓', s: '高嗵', kb: 'T', code: 'KeyT', hand: '双手', staff: 4, t: '装在底鼓上方偏左，过门常从这里开始往右走。' },
    S2: { n: '中音嗵鼓', s: '中嗵', kb: 'Y', code: 'KeyY', hand: '双手', staff: 8, t: '在高嗵右边，声音更低一些。' },
    SD: { n: '军鼓', s: '军鼓', kb: 'F', code: 'KeyF', hand: '左手', staff: 12, t: '夹在两腿之间，流行和摇滚里第 2、4 拍那声“啪”。' },
    GH: { n: '军鼓轻音', s: '轻音', kb: 'G', code: 'KeyG', hand: '左手', staff: 12, t: '鼓棒离鼓面只抬两三厘米，声音很轻，用来垫律动。' },
    FT: { n: '落地嗵鼓', s: '落地嗵', kb: 'H', code: 'KeyH', hand: '右手', staff: 16, t: '立在右腿旁边的地上，最低沉的嗵鼓。' },
    KD: { n: '底鼓', s: '底鼓', kb: '空格', code: 'Space', hand: '右脚', staff: 24, t: '最大的鼓，右脚踩踏板“咚”，谱上在最下面。' },
    HP: { n: '踩镲踏板', s: '踩镲脚', kb: 'V', code: 'KeyV', hand: '左脚', staff: 28, t: '左脚踩下踩镲踏板“哧”，爵士里常在 2、4 拍。' }
  };
  var CANON = { HH: 'HH', HO: 'HH', SD: 'SD', GH: 'SD', S1: 'S1', S2: 'S2', FT: 'FT', KD: 'KD', CC: 'CC', RD: 'RD', HP: 'HP' };
  var KITORDER = ['CC', 'RD', 'HH', 'S1', 'S2', 'SD', 'FT', 'KD', 'HP'];
  var EDITROWS = ['HH', 'SD', 'S1', 'S2', 'FT', 'KD', 'CC', 'RD'];

  /* ============ 设置与存储（容器 Storage） ============ */
  var S = { vol: 0.85, cvol: 1, off: 0, guide: true, click: true, mbpm: 100, stars: {}, best: {}, sp: {}, back: true, lastSong: '', lastShelf: '', migrated: false };
  var songs = [];   /* 旧版「我的鼓谱」存档，启动时并入谱架 */
  var shelf = [];   /* 谱架：{ id, name, text, bars, bpm, at } */
  var ST = { ok: false, kind: '' };

  function mini() {
    var x = window.xhs;
    return (x && x.miniTool) ? x.miniTool : null;
  }
  function hasMini() {
    var mt = mini();
    return !!(mt && typeof mt.getStorage === 'function' && typeof mt.setStorage === 'function');
  }
  function hasLS() {
    try {
      var k = '__dq_probe';
      window.localStorage.setItem(k, '1');
      window.localStorage.removeItem(k);
      return true;
    } catch (e) { return false; }
  }
  function stGet(key, cb) {
    if (ST.kind === 'ls') {
      var v = null;
      try { v = window.localStorage.getItem(key); } catch (e) { v = null; }
      cb(typeof v === 'string' && v.length ? v : null);
      return;
    }
    var mt = mini();
    if (!mt || typeof mt.getStorage !== 'function') { cb(null); return; }
    try {
      mt.getStorage({
        key: key,
        success: function (res) {
          var d = res && res.data;
          cb(typeof d === 'string' && d.length ? d : null);
        },
        fail: function () { cb(null); }
      });
    } catch (e) { cb(null); }
  }
  function stSet(key, str) {
    if (ST.kind === 'ls') {
      try { window.localStorage.setItem(key, str); return true; } catch (e) { return false; }
    }
    var mt = mini();
    if (!mt || typeof mt.setStorage !== 'function') return false;
    try {
      mt.setStorage({ key: key, data: str, fail: function () {} });
      return true;
    } catch (e) { return false; /* 写入失败时保留内存态，不伪造成功 */ }
  }
  function saveSettings() { stSet('drumdash2', JSON.stringify(S)); }
  function saveShelf() {
    var ok = stSet('drumdash2.shelf', JSON.stringify(shelf));
    if (!ok && ST.ok) toast('存储空间不够，这次没保存成功');
    return ok;
  }

  function mergeSettings(raw) {
    var o;
    try { o = JSON.parse(raw); } catch (e) { return; }
    if (!o || typeof o !== 'object') return;
    if (typeof o.vol === 'number') S.vol = o.vol;
    if (typeof o.cvol === 'number') S.cvol = o.cvol;
    if (typeof o.off === 'number') S.off = o.off;
    if (typeof o.guide === 'boolean') S.guide = o.guide;
    if (typeof o.click === 'boolean') S.click = o.click;
    if (typeof o.mbpm === 'number') S.mbpm = o.mbpm;
    if (o.stars && typeof o.stars === 'object') S.stars = o.stars;
    if (o.best && typeof o.best === 'object') S.best = o.best;
    if (o.sp && typeof o.sp === 'object') S.sp = o.sp;
    if (typeof o.back === 'boolean') S.back = o.back;
    if (typeof o.lastSong === 'string') S.lastSong = o.lastSong;
    if (typeof o.lastShelf === 'string') S.lastShelf = o.lastShelf;
    if (typeof o.migrated === 'boolean') S.migrated = o.migrated;
  }

  /* ============ 音频 ============ */
  var ac = null, master = null, nbuf = null;
  function initAudio() {
    if (!ac) {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      ac = new Ctx();
      master = ac.createGain();
      master.gain.value = S.vol;
      master.connect(ac.destination);
      nbuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      var d = nbuf.getChannelData(0), i;
      for (i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state !== 'running' && ac.resume) ac.resume();
    return ac;
  }
  function aNow() { return ac.currentTime - (ac.outputLatency || 0); }

  function tone(t, f, dur, v, type) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + dur + 0.03);
  }
  function noise(t, dur, v, type, f) {
    var s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = nbuf;
    fl.type = type;
    fl.frequency.value = f;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(master);
    s.start(t, Math.random() * 0.4);
    s.stop(t + dur + 0.03);
  }
  function tom(t, f, v) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.58, t + 0.3);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + 0.5);
    noise(t, 0.03, 0.14, 'bandpass', f * 4);
  }
  function kick(t) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(145, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.18);
    g.gain.setValueAtTime(1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + 0.45);
    noise(t, 0.02, 0.22, 'lowpass', 1500);
  }
  var SND = {
    HH: function (t) { noise(t, 0.05, 0.26, 'highpass', 7200); },
    HO: function (t) { noise(t, 0.34, 0.22, 'highpass', 6400); },
    SD: function (t) { noise(t, 0.16, 0.44, 'highpass', 1400); tone(t, 190, 0.09, 0.26, 'triangle'); },
    GH: function (t) { noise(t, 0.07, 0.1, 'highpass', 2000); tone(t, 200, 0.05, 0.06, 'triangle'); },
    S1: function (t) { tom(t, 250, 0.8); },
    S2: function (t) { tom(t, 190, 0.8); },
    FT: function (t) { tom(t, 118, 0.85); },
    KD: kick,
    CC: function (t) { noise(t, 1.3, 0.32, 'highpass', 4200); noise(t, 0.45, 0.18, 'bandpass', 7600); },
    RD: function (t) { noise(t, 0.55, 0.12, 'highpass', 8200); tone(t, 5300, 0.4, 0.05, 'triangle'); tone(t, 3500, 0.3, 0.04, 'sine'); },
    HP: function (t) { noise(t, 0.04, 0.2, 'highpass', 5200); noise(t, 0.03, 0.09, 'bandpass', 900); }
  };
  function playDrum(d, when) {
    if (!initAudio()) return;
    var t = (typeof when === 'number') ? when : ac.currentTime;
    if (SND[d]) SND[d](t);
  }
  function playClick(t, lvl) {
    var v = [0.26, 0.46, 0.72][lvl] * S.cvol;
    if (v <= 0) return;
    tone(t, [880, 1200, 1760][lvl], 0.05, v, 'sine');
  }

  /* ============ 节奏型（闯关用） ============ */
  var PAT = {
    q: { n: '四分音符', c: '1', on: [0], lab: ['1'] },
    e: { n: '八分音符', c: '1 &', on: [0, 0.5], lab: ['1', '&'] },
    s: { n: '十六分音符', c: '1 e & a', on: [0, 0.25, 0.5, 0.75], lab: ['1', 'e', '&', 'a'] },
    es: { n: '前八后十六', c: '1 ·& a', on: [0, 0.5, 0.75], lab: ['1', '&', 'a'] },
    se: { n: '前十六后八', c: '1 e &·', on: [0, 0.25, 0.5], lab: ['1', 'e', '&'] },
    syn: { n: '小切分', c: '1 e · a', on: [0, 0.25, 0.75], lab: ['1', 'e', 'a'] },
    de: { n: '附点八分+十六', c: '1 · · a', on: [0, 0.75], lab: ['1', 'a'] },
    off: { n: '后半拍八分', c: '· &', on: [0.5], lab: ['&'] },
    tri: { n: '三连音', c: '1 la li', on: [0, 1 / 3, 2 / 3], lab: ['1', 'la', 'li'] }
  };
  var LV = [
    { n: '稳稳的四分', set: ['q'], bpm: 70, m: 'one' },
    { n: '八分音符', set: ['e'], bpm: 72, m: 'one' },
    { n: '四分 ↔ 八分', set: ['q', 'e'], bpm: 72, m: 'swap' },
    { n: '十六分音符', set: ['s'], bpm: 58, m: 'one' },
    { n: '前八后十六', set: ['es'], bpm: 64, m: 'one' },
    { n: '前十六后八', set: ['se'], bpm: 64, m: 'one' },
    { n: '八分 ↔ 前八后十六', set: ['e', 'es'], bpm: 72, m: 'swap' },
    { n: '前八后十六 ↔ 前十六后八', set: ['es', 'se'], bpm: 70, m: 'swap' },
    { n: '小切分', set: ['syn'], bpm: 60, m: 'one' },
    { n: '附点节奏', set: ['de', 'se'], bpm: 62, m: 'swap' },
    { n: '反拍与正拍', set: ['e', 'off'], bpm: 76, m: 'swap' },
    { n: '八分 ↔ 三连音', set: ['e', 'tri'], bpm: 66, m: 'swap' },
    { n: '十六分家族混搭', set: ['s', 'es', 'se', 'syn'], bpm: 72, m: 'mix' },
    { n: '综合大考', set: ['q', 'e', 's', 'es', 'se', 'syn', 'de', 'off'], bpm: 84, m: 'mix' }
  ];

  /* ============ 鼓课讲义数据 ============ */
  var COURSE_A = [
    'x---x---x---x---', 'x-------x-------', 'x-x-----x-x-----', 'x-------x-x-----',
    'x---------x-----', 'x-----x---x-----', 'x-x---x---x-----', 'x-x---x---x---x-',
    'x-x---x-x-x---x-', 'x-----x---------', '--x---x-x-------', '--x---x---x---x-',
    'x--x----x--x----', 'xx------xx------', 'x-xx----x-xx----', 'xxx-----xxx-----',
    'xx-x----xx-x----', 'x--x--x-x-------', 'x--x--x---x-----', 'x-x----xx-------',
    'x--x---xx-x-----', 'x--x---x-xx-----', 'x--x---xx--x---x', 'xx----xx--x-----',
    'xx----xx--xx----', 'x--x-x-xx-x---x-', 'xxx---xx-xxx----', 'x-xx-x-x-xxx--x-',
    'xx-x---x-xx--x--', 'xx-x---x-xx--x-x', '-xxx-x-x-xxx----', '-xxx-x-x-xxx-x-x'
  ];
  var COURSE_B = [
    { n: '八分律动', d: '八分踩镲，军鼓在 2、4 拍。最基础的一条，先把它打熟。', L: { HH: 'x-x-x-x-x-x-x-x-', SD: '----x-------x---' } },
    { n: '八分律动（重复）', d: '同 B1，练稳后加快 5 BPM。', L: { HH: 'x-x-x-x-x-x-x-x-', SD: '----x-------x---' } },
    { n: '反拍开镲', d: '原谱的 ⊗ 记成开镲 o：每拍后半拍左脚松开踩镲，正拍再踩紧。', L: { HH: 'x-o-x-o-x-o-x-o-', SD: '----x-------x---' } },
    { n: '反拍变化音色', d: '原谱反拍是实心菱形符头（比如打镲帽），这里按普通踩镲判定。', L: { HH: 'x-x-x-x-x-x-x-x-', SD: '----x-------x---' } },
    { n: '十六分单手', d: '十六分踩镲全用右手 RRRR，军鼓在 2、4 拍。', L: { HH: 'xxxxxxxxxxxxxxxx', SD: '----x-------x---' } },
    { n: '十六分单手（重复）', d: '同 B5，熟练后试着改成 RLRL 交替。', L: { HH: 'xxxxxxxxxxxxxxxx', SD: '----x-------x---' } },
    { n: '十六分双手 RLRL', d: '双手交替：第 2、4 拍第一下由左手打军鼓，代替踩镲。', L: { HH: 'xxxx-xxxxxxx-xxx', SD: '----x-------x---' } },
    { n: '十六分 + 开镲', d: '每拍最后一个十六分开镲（⊗ 记成 o）。', L: { HH: 'xxxo-xxoxxxo-xxo', SD: '----x-------x---' } },
    { n: '前十六后八 + 开镲', d: '每拍“哒哒嚓——”，八分音符那一下开镲。', L: { HH: 'xxo--xo-xxo--xo-', SD: '----x-------x---' } },
    { n: '前八后十六踩镲', d: '踩镲打前八后十六：嚓——嚓嚓。', L: { HH: 'x-xxx-xxx-xxx-xx', SD: '----x-------x---' } },
    { n: 'Ghost Note ①', d: '括号里的军鼓是轻音，要非常轻；重音只在 2、4 拍。', L: { HH: 'x-xxx-xxx-xxx-xx', SD: '-gg-x-gg-gg-x-gg' } },
    { n: 'Ghost Note ②', d: '注意第 2、4 拍后面轻音的位置变了。', L: { HH: 'x-xxx-xxx-xxx-xx', SD: '-gg-xg-g-gg-xg-g' } },
    { n: 'Ghost Note ③', d: '空着的十六分都填上轻音，拉开重音和轻音的音量差。', L: { HH: 'x-xxx-xxx-xxx-xx', SD: '-gggxggg-gggxggg' } },
    { n: 'Half-time Shuffle', d: '每拍分 6 份（十六分三连音），踩镲打每组三连音的第 1、3 个。', cpc: 24, L: { HH: 'x-xx-xx-xx-xx-xx-xx-xx-x', SD: '------x-----------x-----' } },
    { n: 'Shuffle + 轻音', d: '三连音中间那一下左手轻点军鼓，2、4 拍重音。', cpc: 24, L: { HH: 'x-xx-xx-xx-xx-xx-xx-xx-x', SD: '-g--g-xg--g--g--g-xg--g-' } },
    { n: '十六分三连音', d: '每拍 6 下，第 2、4 拍左手打军鼓。', cpc: 24, L: { HH: 'xxxxxxx-xxxxxxxxxxx-xxxx', SD: '------x-----------x-----' } },
    { n: '复合跳 RLRR LRLL', d: '右手踩镲、左手打军鼓轻音；第 2、4 拍左手重音。', L: { HH: 'x-xx-x--x-xx-x--', SD: '-g--x-gg-g--x-gg' } },
    { n: '复合跳 RLRR LRLL（踩镲）', d: '同样的手顺全打在踩镲上，第 2、4 拍左手打军鼓。', L: { HH: 'xxxx-xxxxxxx-xxx', SD: '----x-------x---' } },
    { n: '复合跳 RLLR LRRL', d: '右手踩镲、左手轻音；两个 L 连在一起，要均匀。', L: { HH: 'x--x-xx-x--x-xx-', SD: '-gg-x--g-gg-x--g' } },
    { n: '复合跳 RLLR LRRL（踩镲）', d: '同 B19 的手顺全打在踩镲上，第 2、4 拍左手打军鼓。', L: { HH: 'xxxx-xxxxxxx-xxx', SD: '----x-------x---' } },
    { n: '六连音 RLRRLL', d: '每拍 6 下，手顺 R L R R L L；第 2、4 拍右手打军鼓重音。', cpc: 24, L: { HH: 'x-xx----xx--x-xx----xx--', SD: '-g--ggxg--gg-g--ggxg--gg' } },
    { n: '六连音 RLRLRR LRLRLL', d: '进阶六连音，先慢速把手顺念出来再打。', cpc: 24, L: { HH: 'x-x-xx-x-x--x-x-xx-x-x--', SD: '-g-g--x-g-gg-g-g--x-g-gg' } }
  ];

  /* ============ 谱面模型 ============ */
  function chartBars(chart) {
    var mx = 1, d;
    for (d in chart.lines) {
      if (Object.prototype.hasOwnProperty.call(chart.lines, d) && chart.lines[d].length > mx) mx = chart.lines[d].length;
    }
    return mx;
  }
  function makeChart(name, bpm, lines, cpc, beats) {
    var chart = { name: name, bpm: bpm, cpc: cpc || 16, beats: beats || 4, lines: {} };
    for (var d in lines) {
      if (Object.prototype.hasOwnProperty.call(lines, d)) chart.lines[d] = [lines[d]];
    }
    return chart;
  }
  function cellChar(chart, drum, bar, i) {
    var arr = chart.lines[drum];
    if (!arr || !arr[bar]) return '-';
    return arr[bar].charAt(i) || '-';
  }
  function padTo(s, n) {
    while (s.length < n) s += '-';
    return s.slice(0, n);
  }
  function setCell(chart, drum, bar, i, ch) {
    if (!chart.lines[drum]) {
      var n = chartBars(chart), k;
      chart.lines[drum] = [];
      for (k = 0; k < n; k++) chart.lines[drum].push(new Array(chart.cpc + 1).join('-'));
    }
    var arr = chart.lines[drum];
    while (arr.length <= bar) arr.push(new Array(chart.cpc + 1).join('-'));
    arr[bar] = padTo(arr[bar], chart.cpc);
    arr[bar] = arr[bar].slice(0, i) + ch + arr[bar].slice(i + 1);
  }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function rests(n) { return new Array(n + 1).join('-'); }
  /* 一小节有几格：同一小节里各鼓格数相同（导入时已对齐），不同小节可以不同（十六分 16 格、三连音 24 格…） */
  function barLen(chart, bi) {
    var L = 0, d, s;
    for (d in chart.lines) {
      if (!own(chart.lines, d)) continue;
      s = chart.lines[d][bi];
      if (s && s.length > L) L = s.length;
    }
    return L || chart.cpc || 16;
  }
  function noteDrum(d, ch) {
    if (ch === 'o') return d === 'HH' ? 'HO' : d;
    if (ch === 'g') return d === 'SD' ? 'GH' : d;
    return d;
  }
  function isHit(ch) { return ch === 'x' || ch === 'o' || ch === 'g'; }
  function chartNotes(chart) {
    var out = [], d, s, bi, i, ch, drum, L, beats = chart.beats || 4;
    for (d in chart.lines) {
      if (!own(chart.lines, d)) continue;
      for (bi = 0; bi < chart.lines[d].length; bi++) {
        s = chart.lines[d][bi] || '';
        L = s.length || 1;
        for (i = 0; i < s.length; i++) {
          ch = s.charAt(i);
          if (!isHit(ch)) continue;
          drum = noteDrum(d, ch);
          if (!DR[drum]) continue;
          out.push({ beat: bi * beats + i / L * beats, d: drum, ch: ch });
        }
      }
    }
    out.sort(function (a, b) {
      if (a.beat === b.beat) return DR[b.d].staff - DR[a.d].staff;
      return a.beat - b.beat;
    });
    return out;
  }
  function uniformLen(chart) {
    var n = chartBars(chart), L = barLen(chart, 0), i;
    for (i = 1; i < n; i++) if (barLen(chart, i) !== L) return 0;
    return L;
  }

  /* ============ 文本鼓谱：导出 ============ */
  var TEXT_ORDER = ['CC', 'RD', 'HH', 'HP', 'S1', 'S2', 'SD', 'FT', 'KD'];
  function chartToText(chart) {
    var out = ['# ' + chart.name, 'bpm=' + chart.bpm];
    if ((chart.beats || 4) !== 4) out.push('beats=' + chart.beats);
    var n = chartBars(chart);
    var secs = (chart.sections && chart.sections.length) ? chart.sections : [{ name: '', from: 0, to: n - 1 }];
    secs.forEach(function (sec) {
      out.push('');
      if (sec.name) out.push('[' + sec.name + ']');
      var from = sec.from, to = sec.to, k, b;
      if (chart.chords) {
        var chs = [];
        for (b = from; b <= to; b++) chs.push(chart.chords[b] || '-');
        if (chs.join('').replace(/-/g, '')) out.push('和弦: ' + chs.join(' | '));
      }
      TEXT_ORDER.forEach(function (d) {
        var arr = chart.lines[d];
        if (!arr) return;
        var seg = [];
        for (b = from; b <= to; b++) seg.push(arr[b] || rests(barLen(chart, b)));
        if (!seg.join('').replace(/-/g, '')) return;
        for (k = 0; k < seg.length; k += 4) out.push(d + ': ' + seg.slice(k, k + 4).join(' | '));
      });
    });
    return out.join('\n');
  }

  /* ============ 文本鼓谱：导入 ============
   * 支持 [段落] / [段落 x2]、同一鼓分多行续写、% 重复上一小节、中英文鼓件别名、和弦行、``` 代码块、// 注释。
   * 同一小节各鼓格数不一致时按整倍数拉伸（8 格底鼓 + 16 格踩镲），否则补齐并提示。 */
  var ALIAS = {
    HH: 'HH', H: 'HH', HAT: 'HH', HIHAT: 'HH', CH: 'HH', CHH: 'HH', '踩镲': 'HH', '闭镲': 'HH',
    HO: 'HO', OH: 'HO', OHH: 'HO', '开镲': 'HO',
    SD: 'SD', SN: 'SD', S: 'SD', SNARE: 'SD', '军鼓': 'SD', '小军鼓': 'SD',
    GH: 'GH', GHOST: 'GH', '轻音': 'GH',
    KD: 'KD', BD: 'KD', K: 'KD', B: 'KD', KICK: 'KD', '底鼓': 'KD', '大鼓': 'KD',
    S1: 'S1', T1: 'S1', HT: 'S1', TOM1: 'S1', '高嗵': 'S1', '高音嗵鼓': 'S1', '一嗵': 'S1',
    S2: 'S2', T2: 'S2', MT: 'S2', TOM2: 'S2', '中嗵': 'S2', '中音嗵鼓': 'S2', '二嗵': 'S2',
    FT: 'FT', T3: 'FT', LT: 'FT', F: 'FT', FLOOR: 'FT', FLOORTOM: 'FT', '落地嗵': 'FT', '落地嗵鼓': 'FT', '地嗵': 'FT',
    CC: 'CC', CR: 'CC', C: 'CC', CRASH: 'CC', '吊镲': 'CC', '碎音镲': 'CC',
    RD: 'RD', RC: 'RD', R: 'RD', RIDE: 'RD', '叮叮镲': 'RD', '节奏镲': 'RD',
    HP: 'HP', HF: 'HP', P: 'HP', PEDAL: 'HP', HHP: 'HP', '踩镲脚': 'HP', '踩镲踏板': 'HP'
  };
  var CHORD_KEYS = { '和弦': 1, CHORD: 1, CHORDS: 1 };
  function normKey(k) { return String(k).replace(/[\s\-_.]/g, '').toUpperCase(); }
  function cleanBar(raw, code, warn) {
    var s = String(raw).replace(/\s+/g, ''), out = '', i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charAt(i);
      if (c === 'x' || c === 'X' || c === '×' || c === '✕') out += (code === 'HO' ? 'o' : code === 'GH' ? 'g' : 'x');
      else if (c === 'o' || c === 'O') out += (code === 'HH' || code === 'HO') ? 'o' : 'x';
      else if (c === 'g' || c === 'G') out += (code === 'SD' || code === 'GH') ? 'g' : 'x';
      else if (c === '-' || c === '.' || c === '_' || c === '0' || c === '·' || c === '－') out += '-';
      else if (/[fFrR*@#>^]/.test(c)) out += 'x';
      else { out += '-'; warn.bad++; }
    }
    return out;
  }
  function stretch(s, L) {
    if (!s) return rests(L);
    if (s.length === L) return s;
    if (s.length < L && L % s.length === 0) {
      var k = L / s.length, out = '', i;
      for (i = 0; i < s.length; i++) out += s.charAt(i) + rests(k - 1);
      return out;
    }
    return padTo(s, L);
  }
  function mergeInto(base, add, L) {
    var a = stretch(base, L), b = stretch(add, L), out = '', i;
    for (i = 0; i < L; i++) out += isHit(b.charAt(i)) ? b.charAt(i) : a.charAt(i);
    return out;
  }
  function parseScore(text) {
    var res = { chart: null, warnings: [], errors: [], notes: [] };
    var meta = { name: '', bpm: 0, beats: 4 };
    var blocks = [], cur = null, bad = { bad: 0 }, unknown = [], lastBar = {};
    function block(name, rep) { cur = { name: name, rep: rep, rows: {}, chords: [], seen: {}, last: '', gs: 0, groups: 0, gshort: [] }; blocks.push(cur); }
    /* 按谱面一行一组对齐：同一个鼓（不是紧接着续写）再次出现，说明进入了原谱的下一行。
       新的一组从上一组最长的位置开始，这一组里第一次出现的鼓会先补休止再接上，
       所以 AI 在某一行省略了整行休止的鼓，也不会错位。 */
    function groupFor(code) {
      if (cur.seen[code] && cur.last !== code) {
        var mx = 0, c, sh = [];
        for (c in cur.rows) if (own(cur.rows, c) && cur.rows[c].length > mx) mx = cur.rows[c].length;
        for (c in cur.seen) if (own(cur.seen, c) && cur.rows[c] && cur.rows[c].length < mx) sh.push(c);
        cur.groups++;
        if (sh.length) cur.gshort.push('第 ' + cur.groups + ' 行的 ' + sh.join('、'));
        cur.gs = mx;
        cur.seen = {};
      }
      cur.seen[code] = 1;
      cur.last = code;
    }
    String(text || '').split(/\r?\n/).forEach(function (raw, ln) {
      var line = raw.replace(/^\s+|\s+$/g, '');
      if (/^\/\//.test(line)) { var nt = line.replace(/^\/\/\s*/, ''); if (nt && res.notes.length < 8) res.notes.push(nt); return; }
      if (!line || /^```/.test(line)) return;
      var m = line.match(/^[\[【]\s*(.+?)\s*[\]】]$/);
      if (m) {
        var nm = m[1], rep = 1, r = nm.match(/^(.*?)\s*(?:[x×X*]\s*(\d+)|[（(]\s*[x×X*]?\s*(\d+)\s*遍?\s*[)）])$/);
        if (r) { nm = r[1]; rep = Number(r[2] || r[3]) || 1; }
        block(nm.replace(/^\s+|\s+$/g, ''), Math.max(1, Math.min(16, rep)));
        return;
      }
      if (line.charAt(0) === '#') {
        if (!meta.name && !blocks.length) meta.name = line.replace(/^#+\s*/, '');
        return;
      }
      m = line.match(/^(name|title|曲名|歌名|bpm|tempo|速度|beats|拍号|time)\s*[=:：]\s*(.+)$/i);
      if (m) {
        var k = m[1].toLowerCase(), v = m[2].replace(/^\s+|\s+$/g, '');
        if (k === 'name' || k === 'title' || k === '曲名' || k === '歌名') meta.name = v;
        else if (k === 'bpm' || k === 'tempo' || k === '速度') { var bn = v.match(/\d+/); if (bn) meta.bpm = clampBpm(bn[0], 80); }
        else { var bt = v.match(/^(\d+)/); if (bt) meta.beats = Math.max(2, Math.min(7, Number(bt[1]))); }
        return;
      }
      m = line.match(/^([^:：|｜]{1,12}?)\s*[:：]\s*(.*)$/) || line.match(/^([A-Za-z]{1,8}\d?)\s+([xXoOgG\-.|｜ %]+)$/);
      if (!m) { if (/[xo\-]{4,}/i.test(line)) unknown.push(ln + 1); return; }
      var key = normKey(m[1]), body = m[2];
      if (!CHORD_KEYS[key] && !CHORD_KEYS[m[1]] && !ALIAS[key] && !ALIAS[m[1].replace(/\s+/g, '')]) {
        if (/[xo\-]{4,}/i.test(body)) unknown.push(ln + 1);
        return;
      }
      if (!cur) block('', 1);
      var parts = body.split(/[|｜¦]/).map(function (x) { return x.replace(/^\s+|\s+$/g, ''); });
      while (parts.length && !parts[0]) parts.shift();
      while (parts.length && !parts[parts.length - 1]) parts.pop();
      if (CHORD_KEYS[key] || CHORD_KEYS[m[1]]) {
        if (parts.length === 1) parts = parts[0].split(/\s+/);
        groupFor('_CH');
        while (cur.chords.length < cur.gs) cur.chords.push('');
        parts.forEach(function (c) { cur.chords.push(c === '-' || c === '%' ? '' : c); });
        return;
      }
      var code = ALIAS[key] || ALIAS[m[1].replace(/\s+/g, '')];
      if (!code) { unknown.push(ln + 1); return; }
      groupFor(code);
      var row = cur.rows[code] || (cur.rows[code] = []);
      if (row.length < cur.gs) { while (row.length < cur.gs) row.push(null); lastBar[code] = ''; }
      parts.forEach(function (p) {
        var bar;
        if (/^[%％／]+$/.test(p) || p === '//') bar = lastBar[code] || '';
        else bar = cleanBar(p, code, bad);
        row.push(bar);
        lastBar[code] = bar;
      });
    });
    if (unknown.length) res.warnings.push('第 ' + unknown.slice(0, 5).join('、') + (unknown.length > 5 ? ' 等' : '') + ' 行没认出鼓件代号，已跳过。');
    if (bad.bad) res.warnings.push('有 ' + bad.bad + ' 个不认识的符号，按休止处理。');

    var lines = {}, chords = [], sections = [], total = 0, hasChord = false, stretched = 0, padded = 0, cut = false;
    blocks.forEach(function (bk, bi) {
      var codes = Object.keys(bk.rows), nb = 0, k, b, L, c;
      codes.forEach(function (c2) { if (bk.rows[c2].length > nb) nb = bk.rows[c2].length; });
      if (!nb) { if (bk.name) res.warnings.push('段落「' + bk.name + '」里没有鼓的行，已跳过。'); return; }
      var short = codes.filter(function (c2) { return bk.rows[c2].length < nb && bk.seen[c2]; });
      if (bk.gshort.length) res.warnings.push('段落「' + (bk.name || '第 ' + (bi + 1) + ' 段') + '」' + bk.gshort.join('；') + ' 比同一行的其他鼓少写了小节，按休止补齐。');
      if (short.length) res.warnings.push('段落「' + (bk.name || '第 ' + (bi + 1) + ' 段') + '」有 ' + nb + ' 小节，但 ' + short.join('、') + ' 只写了 ' + short.map(function (c2) { return bk.rows[c2].length; }).join('/') + ' 小节，后面按休止补齐。');
      var barsOut = [];
      for (b = 0; b < nb; b++) {
        L = 0;
        codes.forEach(function (c2) { var s = bk.rows[c2][b]; if (s && s.length > L) L = s.length; });
        if (!L) L = 4 * (meta.beats || 4);
        var one = {};
        codes.forEach(function (c2) {
          var s = bk.rows[c2][b] || '';
          if (s && s.length !== L) { if (L % s.length === 0) stretched++; else padded++; }
          var tgt = c2 === 'HO' ? 'HH' : c2 === 'GH' ? 'SD' : c2;
          one[tgt] = one[tgt] ? mergeInto(one[tgt], s, L) : stretch(s, L);
        });
        barsOut.push({ L: L, rows: one });
      }
      for (var rep = 0; rep < bk.rep; rep++) {
        if (total + nb > 400) { cut = true; break; }
        var from = total;
        for (b = 0; b < nb; b++) {
          var bar = barsOut[b];
          for (c in bar.rows) {
            if (!own(bar.rows, c)) continue;
            if (!lines[c]) { lines[c] = []; for (k = 0; k < total; k++) lines[c].push(null); }
            lines[c][total] = bar.rows[c];
          }
          var ch = bk.chords.length ? (bk.chords[b] !== undefined ? bk.chords[b] : bk.chords[b % bk.chords.length]) : '';
          chords[total] = ch || '';
          if (ch) hasChord = true;
          total++;
        }
        sections.push({ name: (bk.name || (blocks.length > 1 ? '第 ' + (bi + 1) + ' 段' : '全曲')) + (bk.rep > 1 ? ' · 第' + (rep + 1) + '遍' : ''), from: from, to: total - 1 });
      }
    });
    if (cut) res.warnings.push('谱子超过 400 小节，后面的部分没有导入。');
    if (stretched) res.warnings.push(stretched + ' 处同一小节里各鼓格数不同（比如底鼓写了 8 格、踩镲 16 格），已按比例对齐。');
    if (padded) res.warnings.push(padded + ' 处小节格数对不上，已在末尾补休止。最好回到原文检查一下这些小节。');
    if (!total) { res.errors.push('没有认出任何小节。每行要写成「鼓件代号: 小节 | 小节」，例如 HH: x-x-x-x-x-x-x-x-'); return res; }

    var chart = { name: meta.name || '导入的鼓谱', bpm: meta.bpm || 80, beats: meta.beats || 4, cpc: 16, lines: {}, sections: sections, chords: hasChord ? chords : null };
    var lens = {}, d, i, Lb;
    for (i = 0; i < total; i++) {
      Lb = 0;
      for (d in lines) { if (own(lines, d) && lines[d][i] && lines[d][i].length > Lb) Lb = lines[d][i].length; }
      lens[Lb] = (lens[Lb] || 0) + 1;
      for (d in lines) { if (own(lines, d)) lines[d][i] = lines[d][i] ? stretch(lines[d][i], Lb) : rests(Lb); }
      if (Lb % chart.beats) res.warnings.push('第 ' + (i + 1) + ' 小节有 ' + Lb + ' 格，不能被 ' + chart.beats + ' 拍均分，节奏可能不准。');
    }
    for (d in lines) {
      if (own(lines, d) && lines[d].join('').replace(/-/g, '')) chart.lines[d] = lines[d];
    }
    var best = 16, bc = -1;
    Object.keys(lens).forEach(function (l) { if (lens[l] > bc) { bc = lens[l]; best = Number(l); } });
    chart.cpc = best;
    if (!chartNotes(chart).length) { res.errors.push('认出了 ' + total + ' 个小节，但里面一个音都没有。检查一下是不是用 x 表示打击。'); return res; }
    if (res.warnings.length > 8) res.warnings = res.warnings.slice(0, 8).concat(['……还有 ' + (res.warnings.length - 8) + ' 条提示']);
    res.chart = chart;
    return res;
  }

  /* ============ 曲库：songs.js 的歌转成谱面 ============ */
  function songChart(r) {
    var seq = [], sections = [], chords = [], tips = {}, hasChord = false;
    (r.S || []).forEach(function (s) {
      var ids = s[1].split(' '), chs = s[3] ? s[3].split(' ') : null, from = seq.length;
      ids.forEach(function (id, k) {
        seq.push(id);
        var c = chs ? chs[k % chs.length] : '';
        chords.push(c);
        if (c) hasChord = true;
      });
      sections.push({ name: s[0], from: from, to: seq.length - 1, tip: s[2] || '' });
    });
    var used = {};
    seq.forEach(function (id) { var p = r.P[id], d; for (d in p) if (own(p, d)) used[d] = 1; });
    var lines = {};
    Object.keys(used).forEach(function (d) {
      lines[d] = seq.map(function (id) {
        var p = r.P[id], L = 16, k;
        for (k in p) if (own(p, k) && p[k].length > L) L = p[k].length;
        return p[d] ? padTo(p[d], L) : rests(L);
      });
    });
    return {
      id: 'song:' + r.id, sid: r.id, name: r.name, bpm: r.bpm, beats: 4, cpc: 16, lines: lines,
      sections: sections, chords: hasChord ? chords : null, pids: seq, desc: r.desc, pop: r.pop || null, N: r.N || null, g: r.g, P: r.P
    };
  }
  function levelChart(li) {
    var L = LV[li], lines = { SD: [] }, bar, pats, k, s, b, cells, cells2;
    for (bar = 0; bar < 8; bar++) {
      if (L.m === 'one') pats = [L.set[0], L.set[0], L.set[0], L.set[0]];
      else if (L.m === 'swap') {
        k = Math.floor(bar / 2) % 2 ? L.set[1] : L.set[0];
        pats = [k, k, k, k];
      } else {
        pats = [0, 0, 0, 0].map(function () { return bar === 0 ? L.set[0] : L.set[Math.floor(Math.random() * L.set.length)]; });
      }
      s = '';
      for (b = 0; b < 4; b++) {
        cells = ['-', '-', '-', '-'];
        cells2 = PAT[pats[b]].on;
        for (k = 0; k < cells2.length; k++) cells[Math.round(cells2[k] * 4)] = 'x';
        s += cells.join('');
      }
      lines.SD.push(s);
    }
    return { name: '第 ' + (li + 1) + ' 关 · ' + L.n, bpm: L.bpm, cpc: 16, beats: 4, lines: lines };
  }

  /* ============ 电子鼓 SVG ============ */
  var KIT_SVG = '<svg class="kit" viewBox="-20 10 700 420" role="img" aria-label="电子架子鼓，点鼓面试听">'
    + '<defs>'
    + '<linearGradient id="kShell" x1="0" x2="1"><stop offset="0" stop-color="#5e0c15"/><stop offset=".42" stop-color="#d23a48"/><stop offset="1" stop-color="#560a13"/></linearGradient>'
    + '<radialGradient id="kBrass" cx=".4" cy=".35"><stop offset="0" stop-color="#ffe9a8"/><stop offset=".6" stop-color="#e0a526"/><stop offset="1" stop-color="#94660a"/></radialGradient>'
    + '<radialGradient id="kHead" cx=".45" cy=".4"><stop offset="0" stop-color="#fffdf8"/><stop offset="1" stop-color="#cec2b3"/></radialGradient>'
    + '</defs>'
    + '<ellipse cx="330" cy="412" rx="310" ry="11" fill="rgba(0,0,0,.42)"/>'
    + '<g stroke="#9a9aa2" stroke-width="4" stroke-linecap="round" fill="none">'
    + '<path d="M150 96V404M150 404L120 409M150 404L180 409"/>'
    + '<path d="M512 108V404M512 404L482 409M512 404L542 409"/>'
    + '<path d="M72 190V404M72 404L44 409M72 404L100 409"/>'
    + '<path d="M160 268V404M160 404L136 409M160 404L184 409"/>'
    + '<path d="M452 320L448 405M560 320L564 405"/>'
    + '</g>'
    + '<g class="dr" data-drum="CC"><ellipse class="hitarea" cx="150" cy="76" rx="88" ry="18" transform="rotate(-8 150 76)"/><ellipse cx="150" cy="80" rx="84" ry="15" fill="url(#kBrass)" stroke="#94660a" transform="rotate(-8 150 80)"/><circle cx="150" cy="80" r="4" fill="#6b4a08"/><text class="kl" x="150" y="34">吊镲</text><text class="kl2" x="150" y="52">R · 右手</text></g>'
    + '<g class="dr" data-drum="RD"><ellipse class="hitarea" cx="508" cy="86" rx="96" ry="19" transform="rotate(7 508 86)"/><ellipse cx="508" cy="92" rx="92" ry="16" fill="url(#kBrass)" stroke="#94660a" transform="rotate(7 508 92)"/><circle cx="508" cy="92" r="4" fill="#6b4a08"/><text class="kl" x="508" y="42">叮叮镲</text><text class="kl2" x="508" y="60">U · 右手</text></g>'
    + '<g class="dr" data-drum="HH"><ellipse class="hitarea" cx="72" cy="170" rx="70" ry="16"/><ellipse cx="72" cy="176" rx="62" ry="10" fill="url(#kBrass)" stroke="#94660a"/><ellipse cx="72" cy="166" rx="62" ry="10" fill="url(#kBrass)" stroke="#94660a"/><text class="kl" x="72" y="128">踩镲</text><text class="kl2" x="72" y="146">J 闭 / O 开</text></g>'
    + '<g class="dr" data-drum="S1"><rect class="hitarea" x="218" y="140" width="102" height="56"/><rect x="222" y="158" width="94" height="42" fill="url(#kShell)"/><ellipse cx="269" cy="200" rx="47" ry="12" fill="#5e0c15"/><ellipse cx="269" cy="158" rx="47" ry="12" fill="url(#kHead)" stroke="#5e0c15" stroke-width="2"/><text class="kl" x="269" y="116">高嗵</text><text class="kl2" x="269" y="134">T</text></g>'
    + '<g class="dr" data-drum="S2"><rect class="hitarea" x="332" y="140" width="102" height="56"/><rect x="336" y="158" width="94" height="42" fill="url(#kShell)"/><ellipse cx="383" cy="200" rx="47" ry="12" fill="#5e0c15"/><ellipse cx="383" cy="158" rx="47" ry="12" fill="url(#kHead)" stroke="#5e0c15" stroke-width="2"/><text class="kl" x="383" y="116">中嗵</text><text class="kl2" x="383" y="134">Y</text></g>'
    + '<g class="dr" data-drum="SD"><rect class="hitarea" x="96" y="214" width="128" height="60"/><rect x="100" y="238" width="120" height="34" fill="url(#kShell)"/><ellipse cx="160" cy="272" rx="60" ry="13" fill="#5e0c15"/><ellipse cx="160" cy="238" rx="60" ry="13" fill="url(#kHead)" stroke="#5e0c15" stroke-width="2"/><text class="kl" x="160" y="198">军鼓</text><text class="kl2" x="160" y="216">F · 轻音 G</text></g>'
    + '<g class="dr" data-drum="FT"><rect class="hitarea" x="446" y="214" width="132" height="104"/><rect x="450" y="238" width="122" height="78" fill="url(#kShell)"/><ellipse cx="511" cy="316" rx="61" ry="14" fill="#5e0c15"/><ellipse cx="511" cy="238" rx="61" ry="14" fill="url(#kHead)" stroke="#5e0c15" stroke-width="2"/><text class="kl" x="511" y="196">落地嗵</text><text class="kl2" x="511" y="214">H</text></g>'
    + '<g class="dr" data-drum="KD"><circle class="hitarea" cx="330" cy="292" r="104"/><circle cx="330" cy="292" r="98" fill="url(#kShell)"/><circle cx="330" cy="292" r="86" fill="url(#kHead)"/><text x="330" y="288" text-anchor="middle" font-size="27" font-weight="900" fill="#7c111d">底鼓</text><text x="330" y="316" text-anchor="middle" font-size="14" fill="#6b4c50">空格 · 右脚</text></g>'
    + '<g class="dr" data-drum="HP"><rect class="hitarea" x="34" y="374" width="92" height="34"/><path d="M52 404 L104 404 L98 388 L58 388Z" fill="#9a9aa2"/><text class="kl" x="80" y="366">踩镲脚</text><text class="kl2" x="80" y="384">V</text></g>'
    + '</svg>';

  function mountKit(host, onPick) {
    host.innerHTML = KIT_SVG;
    var svgEl = host.querySelector('svg.kit');
    svgEl.addEventListener('pointerdown', function (e) {
      var node = e.target, g = null;
      while (node && node !== svgEl) {
        if (node.getAttribute && node.getAttribute('data-drum') && node.classList && node.classList.contains('dr')) { g = node; break; }
        node = node.parentNode;
      }
      if (!g) return;
      e.preventDefault();
      onPick(g.getAttribute('data-drum'));
    });
    return svgEl;
  }
  function kitFlash(drum, soft) {
    var cls = soft ? 'auto' : 'press';
    $$('.kit .dr').forEach(function (g) {
      if (g.getAttribute('data-drum') === CANON[drum] || g.getAttribute('data-drum') === drum) {
        g.classList.add(cls);
        setTimeout(function () { g.classList.remove(cls); }, soft ? 140 : 110);
      }
    });
  }
  function kitTarget(drum) {
    $$('.kit .dr').forEach(function (g) {
      var on = drum && (g.getAttribute('data-drum') === (CANON[drum] || drum));
      if (on) g.classList.add('on'); else g.classList.remove('on');
    });
  }

  /* ============ 小节谱表 ============ */
  var lastNotaKey = '', previewBar = 0;
  function renderNota(barIdx, cell) {
    var box = $('#nota');
    var chart = G.chart;
    if (!box) return;
    if (!chart) { box.innerHTML = ''; lastNotaKey = ''; return; }
    var rows = EDITROWS.filter(function (d) {
      return chart.lines[d] && chart.lines[d].join('').replace(/-/g, '') !== '';
    });
    if (!rows.length) { box.innerHTML = ''; return; }
    var beats = chart.beats || 4, L = barLen(chart, barIdx), per = L / beats, even = per % 1 === 0, i;
    var key = (chart.id || chart.name) + '|' + barIdx + '|' + L + '|' + rows.join(',');
    if (lastNotaKey !== key) {
      lastNotaKey = key;
      box.innerHTML = '';
      var g = el('div', 'notagrid');
      g.style.gridTemplateColumns = 'auto repeat(' + L + ', minmax(' + (L > 24 ? 8 : 14) + 'px, 1fr))';
      g.appendChild(el('div', 'notarow', ''));
      for (i = 0; i < L; i++) g.appendChild(el('div', 'notabeat', (even && i % per === 0) ? String(i / per + 1) : ''));
      rows.forEach(function (d) {
        g.appendChild(el('div', 'notarow', DR[d].s + ' ' + DR[d].kb));
        for (var j = 0; j < L; j++) {
          var ch = cellChar(chart, d, barIdx, j);
          var c = el('div', 'notacell' + (ch === 'x' ? ' on' : ch === 'g' ? ' on g' : ch === 'o' ? ' on o' : ''));
          if (even && j % per === 0) c.classList.add('b4');
          g.appendChild(c);
        }
      });
      box.appendChild(g);
      var sec = secIndex(chart, barIdx);
      $('#notaBar').textContent = '第 ' + (barIdx + 1) + ' 小节' + (sec >= 0 && chart.sections.length > 1 ? ' · ' + chart.sections[sec].name : '');
    }
    var heads = box.querySelectorAll('.notabeat');
    for (i = 0; i < heads.length; i++) heads[i].classList.toggle('now', i === cell);
  }
  function clearNota() {
    var box = $('#nota');
    if (box) box.innerHTML = '';
    lastNotaKey = '';
  }
  function previewChart(chart, bar) {
    G.chart = chart;
    previewBar = bar || 0;
    clearNota();
    renderNota(previewBar, null);
  }
  function secIndex(chart, bar) {
    var s = chart && chart.sections, i;
    if (!s) return -1;
    for (i = 0; i < s.length; i++) if (bar >= s[i].from && bar <= s[i].to) return i;
    return -1;
  }

  /* ============ 游戏状态 ============
   * 小节时间线：每小节一个 { sb 原谱小节, start, bpm, dur, pass, L }，边播边往后追加，
   * 这样循环、逐遍提速、只练一段都走同一套逻辑。 */
  var WIN = { p: 0.035, g: 0.075, o: 0.15 };
  var PTS = { p: 100, g: 75, o: 40, m: 0, w: 0 };
  var JL = {
    p: ['完美', '#ffd25a'], g: ['很好', '#ffffff'], o: ['还行', '#efbcab'],
    m: ['漏了', '#9c8a8a'], w: ['打错鼓', '#ff8a7a'], x: ['多打', '#ff8a7a']
  };
  var G = {
    run: false, chart: null, seq: [], pos: 0, pass: 0, bars: [], notes: [], ni: 0, si: 0, hb: 0, cb: 0, cbt: 0, bi: -1,
    barBeats: 4, bpm: 80, target: 80, loop: false, climb: false, step: 3, mine: null, listen: false,
    pts: 0, n: 0, cnt: {}, combo: 0, maxC: 0, dts: [], per: {}, fx: [], jd: null,
    end: 0, t0: 0, oneDrum: null, mode: 'level', lv: null, id: null, flash: 0, timer: null,
    bus: null, lp: null, curSb: -1, curBi: -1, curCell: -1, scLine: -1, last: null
  };

  function startChart(chart, opts) {
    opts = opts || {};
    if (!initAudio()) { toast('这个浏览器不支持网页音频'); return; }
    stopMetro();
    stopGame(false);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    var nb = chartBars(chart);
    var from = Math.max(0, Math.min(nb - 1, opts.from || 0));
    var to = (opts.to === undefined || opts.to === null) ? nb - 1 : Math.max(from, Math.min(nb - 1, opts.to));
    var mine = null, listen = !!opts.listen, d, b, s, i;
    if (opts.mine && opts.mine.length) { mine = {}; opts.mine.forEach(function (x) { mine[x] = 1; }); }
    var all = 0, my = 0, drumSet = {};
    for (d in chart.lines) {
      if (!own(chart.lines, d)) continue;
      for (b = from; b <= to; b++) {
        s = chart.lines[d][b] || '';
        for (i = 0; i < s.length; i++) {
          if (!isHit(s.charAt(i))) continue;
          all++;
          var cd = CANON[noteDrum(d, s.charAt(i))];
          if (!mine || mine[cd]) { my++; drumSet[cd] = 1; }
        }
      }
    }
    if (!all) { toast('这段谱是空的，先写几个音'); return; }
    if (!listen && !my) { toast('这一段里没有你负责的鼓：换一个「你负责打」，或者用「听示范」'); return; }
    var drumKeys = Object.keys(drumSet);

    G.run = true;
    G.chart = chart;
    G.seq = [];
    for (b = from; b <= to; b++) G.seq.push(b);
    G.pos = 0; G.pass = 0; G.bars = []; G.notes = [];
    G.ni = 0; G.si = 0; G.hb = 0; G.cb = 0; G.cbt = 0; G.bi = -1;
    G.barBeats = chart.beats || 4;
    G.bpm = clampBpm(opts.bpm || chart.bpm, 80);
    G.target = clampBpm(opts.target || chart.bpm, 80);
    G.loop = !!opts.loop;
    G.climb = !!opts.climb;
    G.step = Math.max(1, Math.min(20, Number(opts.step) || 3));
    G.mine = mine;
    G.listen = listen;
    G.pts = 0; G.n = 0;
    G.cnt = { p: 0, g: 0, o: 0, m: 0, w: 0, x: 0 };
    G.combo = 0; G.maxC = 0; G.dts = []; G.per = {}; G.fx = []; G.jd = null;
    G.end = 0; G.flash = 0; G.curSb = -1; G.curBi = -1; G.curCell = -1; G.scLine = -1;
    G.oneDrum = (!listen && drumKeys.length === 1) ? drumKeys[0] : null;
    G.mode = opts.mode || 'level';
    G.lv = (opts.lv !== undefined) ? opts.lv : null;
    G.id = opts.id || null;
    G.last = { chart: chart, opts: opts };

    var spb = 60 / G.bpm;
    G.t0 = ac.currentTime + 0.45 + G.barBeats * spb;
    for (i = 0; i < G.barBeats; i++) playClick(G.t0 - (G.barBeats - i) * spb, i ? 1 : 2);
    backOn(!!(opts.back && chart.chords));
    if (G.mode === 'deck') staffResetAll();
    addBar();
    sched();
    clearInterval(G.timer);
    G.timer = setInterval(sched, 25);

    $('#go').textContent = '停止';
    $('#go').classList.add('on');
    $('#hMode').textContent = chart.name + (listen ? ' · 听示范' : '');
    $('#hBpm').textContent = G.bars[0] ? G.bars[0].bpm : G.bpm;
    var pad = $('#pad');
    pad.innerHTML = '';
    pad.appendChild(document.createTextNode(listen ? '听' : (G.oneDrum ? DR[G.oneDrum].n : '敲')));
    pad.appendChild(el('small', null, listen ? '示范中，按停止结束' : (G.oneDrum ? ('点这里 / ' + DR[G.oneDrum].kb) : '空格 = 底鼓')));
    clearNota();
    renderNota(from, 0);
    updateHud();
    keepOn(true);
  }

  function addBar() {
    if (G.pos >= G.seq.length) {
      if (!G.loop) return false;
      G.pos = 0;
      G.pass++;
      if (G.climb && G.bpm < G.target) {
        G.bpm = Math.min(G.target, G.bpm + G.step);
      }
    }
    var sb = G.seq[G.pos++], pv = G.bars[G.bars.length - 1];
    var start = pv ? pv.start + pv.dur : G.t0;
    var bpm = G.bpm, dur = G.barBeats * 60 / bpm, L = barLen(G.chart, sb);
    var ns = [], d, s, i, ch, drum;
    G.bars.push({ sb: sb, start: start, bpm: bpm, dur: dur, pass: G.pass, L: L });
    for (d in G.chart.lines) {
      if (!own(G.chart.lines, d)) continue;
      s = G.chart.lines[d][sb] || '';
      for (i = 0; i < s.length; i++) {
        ch = s.charAt(i);
        if (!isHit(ch)) continue;
        drum = noteDrum(d, ch);
        if (!DR[drum]) continue;
        ns.push({ t: start + i / s.length * dur, d: drum, row: d, sb: sb, i: i, mine: !G.listen && (!G.mine || !!G.mine[CANON[drum]]), j: null });
      }
    }
    ns.sort(function (a, b) { return a.t === b.t ? DR[b.d].staff - DR[a.d].staff : a.t - b.t; });
    for (i = 0; i < ns.length; i++) G.notes.push(ns[i]);
    if (G.pass > 0) staffReset(sb);
    if (!G.loop && G.pos >= G.seq.length) G.end = start + dur + 0.45;
    return true;
  }

  function sched() {
    if (!G.run || !ac) return;
    var now = ac.currentTime, last = G.bars[G.bars.length - 1];
    while (last && last.start < now + Math.max(2.5, last.dur * 1.5) && addBar()) last = G.bars[G.bars.length - 1];
    for (;;) {
      var b = G.bars[G.cb];
      if (!b) break;
      var t = b.start + G.cbt * 60 / b.bpm;
      if (t > now + 0.14) break;
      if (S.click && t > now - 0.05) playClick(t, G.cbt ? 1 : 2);
      if (++G.cbt >= G.barBeats) { G.cbt = 0; G.cb++; }
    }
    while (G.hb < G.bars.length && G.bars[G.hb].start < now + 0.15) { backBar(G.bars[G.hb]); G.hb++; }
    while (G.si < G.notes.length) {
      var n = G.notes[G.si];
      if (n.t > now + 0.14) break;
      if (!n.j && (!n.mine || S.guide) && n.t > now - 0.05) playDrum(n.d, Math.max(n.t, now));
      G.si++;
    }
  }

  function stopGame(show, done) {
    if (!G.run) return;
    G.run = false;
    clearInterval(G.timer);
    backOff();
    $('#go').textContent = '开始';
    $('#go').classList.remove('on');
    kitTarget(null);
    keepOn(false);
    var cur = $('#scur');
    if (cur) cur.hidden = true;
    $$('#dkMap .sg').forEach(function (e) { e.classList.remove('on'); });
    if (show && G.n && !G.listen) results(done !== false);
  }

  function judge(n, r, dt) {
    n.j = r;
    G.n++;
    G.pts += PTS[r];
    G.cnt[r] = (G.cnt[r] || 0) + 1;
    var p = G.per[n.d] || (G.per[n.d] = { s: 0, c: 0 });
    p.s += PTS[r];
    p.c++;
    if (r === 'm' || r === 'w') G.combo = 0;
    else {
      G.combo++;
      if (G.combo > G.maxC) G.maxC = G.combo;
      G.dts.push(dt);
      G.fx.push({ at: now(), c: JL[r][1] });
    }
    G.jd = { r: r, dt: dt, at: now() };
    staffMark(n, r);
    updateHud();
  }

  function nextMine() {
    for (var i = G.ni; i < G.notes.length; i++) { if (!G.notes[i].j && G.notes[i].mine) return G.notes[i]; }
    return null;
  }

  function hitDrum(drum) {
    if (!G.run) { startCurrent(); return; }
    playDrum(drum);
    G.flash = now();
    if (G.listen) { kitFlash(drum); return; }
    var t = aNow() - S.off / 1000;
    if (t < G.t0 - 0.3) return;
    var can = CANON[drum];
    var same = null, sd = 9, any = null, ad = 9;
    for (var i = G.ni; i < G.notes.length; i++) {
      var n = G.notes[i];
      var d = n.t - t;
      if (d > WIN.o) break;
      if (n.j || !n.mine) continue;
      var a = Math.abs(d);
      if (a < ad) { ad = a; any = n; }
      if (CANON[n.d] === can && a < sd) { sd = a; same = n; }
    }
    if (same && sd <= WIN.o) judge(same, sd <= WIN.p ? 'p' : (sd <= WIN.g ? 'g' : 'o'), t - same.t);
    else if (any && ad <= WIN.o) judge(any, 'w', null);
    else {
      G.cnt.x = (G.cnt.x || 0) + 1;
      G.combo = 0;
      G.jd = { r: 'x', dt: null, at: now() };
      updateHud();
    }
  }

  function updateHud() {
    var c = G.cnt || {};
    $('#hAcc').textContent = G.n ? Math.round(G.pts / G.n) + '%' : '—';
    $('#hCombo').textContent = String(G.combo || 0);
    $('#hCnt').textContent = G.n
      ? '完美 ' + (c.p || 0) + ' · 很好 ' + (c.g || 0) + ' · 还行 ' + (c.o || 0)
        + ' · 漏 ' + (c.m || 0) + ' · 错鼓 ' + (c.w || 0) + ' · 多打 ' + (c.x || 0)
      : '';
  }

  function now() { return (window.performance && performance.now) ? performance.now() : new Date().getTime(); }

  /* ============ 贝斯与和弦伴奏（来自鼓手修炼场：贝斯跟着底鼓走，和弦铺底） ============ */
  var NT = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var QL = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], '6': [0, 4, 7, 9], m6: [0, 3, 7, 9], sus2: [0, 2, 7], sus4: [0, 5, 7], dim: [0, 3, 6], add9: [0, 4, 7, 14], '9': [0, 4, 7, 10, 14] };
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function chordOf(nm) {
    var m = /^([A-G])([#b]?)(maj7|m7|m6|m|7|9|6|sus4|sus2|dim|add9)?(?:\/[A-G][#b]?)?$/.exec(String(nm || '').replace(/\s+/g, '').replace('♯', '#').replace('♭', 'b'));
    if (!m) return null;
    return { r: (NT[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12, iv: QL[m[3] || ''] };
  }
  function backOn(on) {
    backOff();
    if (!on || !ac) return;
    G.bus = ac.createGain();
    G.bus.gain.value = 0.85;
    G.bus.connect(master);
    G.lp = ac.createBiquadFilter();
    G.lp.type = 'lowpass';
    G.lp.frequency.value = 1500;
    G.lp.connect(G.bus);
  }
  function backOff() {
    var b = G.bus;
    if (!b) return;
    G.bus = null;
    G.lp = null;
    try { b.gain.setTargetAtTime(0, ac.currentTime, 0.03); } catch (e) { /* 已断开 */ }
    setTimeout(function () { try { b.disconnect(); } catch (e) { /* 已断开 */ } }, 600);
  }
  function backBar(bar) {
    if (!G.bus || !G.chart.chords) return;
    var c = chordOf(G.chart.chords[bar.sb]);
    if (!c) return;
    var L = bar.L, st = bar.dur / L, t = bar.start, dur = bar.dur, bus = G.bus, lp = G.lp;
    var pm = 60 + c.r - (c.r > 6 ? 12 : 0), bm = 36 + c.r - (c.r > 7 ? 12 : 0);
    c.iv.forEach(function (iv) {
      [-7, 7].forEach(function (dt) {
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sawtooth';
        o.frequency.value = hz(pm + iv);
        o.detune.value = dt;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.011, t + 0.15);
        g.gain.setValueAtTime(0.011, t + dur - 0.15);
        g.gain.linearRampToValueAtTime(0, t + dur);
        o.connect(g);
        g.connect(lp);
        o.start(t);
        o.stop(t + dur + 0.05);
      });
    });
    var kd = (G.chart.lines.KD && G.chart.lines.KD[bar.sb]) || '', hs = [], i;
    for (i = 0; i < kd.length; i++) if (isHit(kd.charAt(i))) hs.push(i);
    if (!hs.length) hs = [0];
    hs.forEach(function (s, k) {
      var ts = t + s * st, nx = k < hs.length - 1 ? hs[k + 1] : L, d2 = Math.min((nx - s) * st, 0.7) * 0.9;
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = 'triangle';
      o.frequency.value = hz(bm);
      g.gain.setValueAtTime(0, ts);
      g.gain.linearRampToValueAtTime(0.42, ts + 0.01);
      g.gain.exponentialRampToValueAtTime(0.06, ts + d2);
      g.gain.linearRampToValueAtTime(0, ts + d2 + 0.03);
      o.connect(g);
      g.connect(bus);
      o.start(ts);
      o.stop(ts + d2 + 0.06);
    });
  }

  /* ============ 画布跑道 ============ */
  var cv = $('#cv'), cx = cv.getContext('2d');
  var CW = 0, CH = 0;
  var FONT = '-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
  var NOTE_COLOR = {
    CC: ['#ffe9a8', '#c08a10'], RD: ['#ffe9a8', '#c08a10'], HH: ['#ffd8a0', '#a86a10'], HO: ['#ffe9a8', '#c08a10'],
    SD: ['#ff7a74', '#8f141f'], GH: ['#e0a0a0', '#7c3a3a'], S1: ['#ffb27a', '#a3520f'], S2: ['#ffb27a', '#a3520f'],
    FT: ['#f09a6a', '#8a4410'], KD: ['#b8c8ff', '#2a3a86'], HP: ['#cfcfd6', '#4a4a55']
  };

  function resizeCanvas() {
    var r = cv.getBoundingClientRect();
    var d = window.devicePixelRatio || 1;
    if (d > 2) d = 2;
    CW = r.width;
    CH = r.height;
    cv.width = Math.max(1, Math.round(CW * d));
    cv.height = Math.max(1, Math.round(CH * d));
    cx.setTransform(d, 0, 0, d, 0, 0);
  }
  if (window.ResizeObserver) {
    new ResizeObserver(function () { resizeCanvas(); }).observe(cv);
  } else {
    window.addEventListener('resize', resizeCanvas);
  }
  window.addEventListener('orientationchange', function () { setTimeout(resizeCanvas, 120); });

  function draw() {
    if (!CW || !CH) return;
    var w = CW, h = CH;
    var hx = Math.max(54, w * 0.12), ly = Math.round(h * 0.5);
    var c = cx, pn = now();
    var bg = c.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#3a121b');
    bg.addColorStop(1, '#12060a');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.05)';
    c.fillRect(0, ly - 30, w, 60);
    c.textBaseline = 'middle';

    var fl = (G.flash && pn - G.flash < 90) ? 1 : 0;
    var hg = c.createRadialGradient(hx - 8, ly - 8, 4, hx, ly, 30);
    hg.addColorStop(0, fl ? '#fff' : '#faf5ee');
    hg.addColorStop(1, '#cbbfb2');
    c.beginPath();
    c.arc(hx, ly, 27 + fl * 3, 0, Math.PI * 2);
    c.fillStyle = hg;
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = '#e0a526';
    c.stroke();

    if (!G.run) {
      c.textAlign = 'center';
      c.fillStyle = '#f6ece6';
      c.font = '700 ' + Math.min(19, w / 24) + 'px ' + FONT;
      c.fillText('选好谱子，按「开始」或回车', w / 2 + hx / 2, ly - 10);
      c.font = '400 ' + Math.min(14, w / 30) + 'px ' + FONT;
      c.fillStyle = '#cdb6b6';
      c.fillText('音符滑到金色鼓皮时敲对应的鼓', w / 2 + hx / 2, ly + 20);
      c.textAlign = 'left';
      if (G.chart && !lastNotaKey) renderNota(previewBar, null);
      return;
    }

    var nowT = aNow();
    var cb = G.bars[Math.max(0, G.bi)] || G.bars[0];
    var bpm = cb ? cb.bpm : G.bpm;
    var ppb = Math.min(180, Math.max(104, w / 4.8));
    var X = function (t) { return hx + (t - nowT) * bpm / 60 * ppb; };

    c.textAlign = 'left';
    for (var k = Math.max(0, G.bi - 1); k < G.bars.length; k++) {
      var bar = G.bars[k];
      if (X(bar.start) > w) break;
      for (var bt = 0; bt < G.barBeats; bt++) {
        var x = X(bar.start + bt * 60 / bar.bpm);
        if (x < -140 || x > w) continue;
        c.fillStyle = bt ? 'rgba(255,255,255,.13)' : 'rgba(224,165,38,.8)';
        c.fillRect(x - (bt ? 0.5 : 1), 42, bt ? 1 : 2, ly - 14);
        if (!bt) {
          c.font = '700 12px ' + FONT;
          c.fillStyle = '#e0a526';
          c.fillText('第 ' + (bar.sb + 1) + ' 小节', x + 5, 14);
        }
        c.font = '500 12px ' + FONT;
        c.fillStyle = 'rgba(255,240,232,.7)';
        c.fillText(String(bt + 1), x + 5, 30);
      }
    }

    for (var i = Math.max(0, G.ni - 80); i < G.notes.length; i++) {
      var n = G.notes[i];
      var nx = X(n.t);
      if (nx > w + 20) break;
      if (nx < -20 || n.j) continue;
      var full = n.mine || G.listen, r = full ? 15 : 9;
      var col = NOTE_COLOR[n.d] || ['#ff7a74', '#8f141f'];
      c.globalAlpha = full ? 1 : 0.4;
      c.beginPath();
      c.arc(nx, ly, r, 0, Math.PI * 2);
      var ng = c.createRadialGradient(nx - 5, ly - 6, 2, nx, ly, r + 1);
      ng.addColorStop(0, col[0]);
      ng.addColorStop(1, col[1]);
      c.fillStyle = ng;
      c.fill();
      c.lineWidth = full ? 2 : 1;
      c.strokeStyle = 'rgba(255,255,255,.7)';
      c.stroke();
      if (full) {
        c.textAlign = 'center';
        c.font = '800 13px ' + FONT;
        c.fillStyle = '#2a1116';
        c.fillText(DR[n.d].s, nx, ly + 1);
        c.textAlign = 'left';
      }
      c.globalAlpha = 1;
    }

    G.fx = G.fx.filter(function (f) {
      var a = (pn - f.at) / 350;
      if (a > 1) return false;
      c.globalAlpha = 1 - a;
      c.lineWidth = 4;
      c.strokeStyle = f.c;
      c.beginPath();
      c.arc(hx, ly, 29 + a * 26, 0, Math.PI * 2);
      c.stroke();
      c.globalAlpha = 1;
      return true;
    });

    var jd = G.jd;
    if (jd && pn - jd.at < 700) {
      c.globalAlpha = 1 - (pn - jd.at) / 700;
      c.textAlign = 'center';
      c.font = '800 19px ' + FONT;
      c.fillStyle = JL[jd.r][1];
      var ms = (typeof jd.dt === 'number' && isFinite(jd.dt) && jd.r !== 'p' && jd.r !== 'm' && jd.r !== 'x')
        ? ' ' + (jd.dt < 0 ? '早' : '晚') + ' ' + Math.round(Math.abs(jd.dt) * 1000) + 'ms'
        : '';
      c.fillText(JL[jd.r][0] + ms, Math.max(hx, 104), Math.min(h - 16, ly + 76));
      c.globalAlpha = 1;
    }

    var nextNote = G.listen ? null : nextMine();
    if (nextNote) {
      c.textAlign = 'center';
      c.font = '700 13px ' + FONT;
      c.fillStyle = '#e0a526';
      c.fillText('下一手：' + DR[nextNote.d].n + '（' + DR[nextNote.d].kb + '）', Math.max(hx, 96), h - 14);
    }

    if (nowT < G.t0) {
      var spb0 = 60 / (G.bars[0] ? G.bars[0].bpm : G.bpm);
      var kk = Math.ceil((G.t0 - nowT) / spb0);
      c.fillStyle = 'rgba(18,6,10,.5)';
      c.fillRect(0, 0, w, h);
      c.textAlign = 'center';
      c.fillStyle = '#e0a526';
      c.font = '900 66px ' + FONT;
      c.fillText(String(Math.min(G.barBeats, kk)), w / 2, ly + 6);
      c.font = '700 14px ' + FONT;
      c.fillStyle = '#f6ece6';
      c.fillText(G.listen ? '示范马上开始' : '预备', w / 2, ly - 50);
    }
    c.textAlign = 'left';
  }

  function autoHit(n) {
    if (G.listen) {
      kitFlash(n.d);
      G.flash = now();
      G.fx.push({ at: now(), c: '#ffd25a' });
    } else {
      kitFlash(n.d, true);
    }
  }

  function onBarChange(bar) {
    var pb = G.bars[G.bi - 1];
    if (pb && bar.pass > pb.pass && bar.bpm > pb.bpm) toast('第 ' + (bar.pass + 1) + ' 遍 · 提速到 ' + bar.bpm + ' BPM');
    $('#hBpm').textContent = bar.bpm;
    var ch = G.chart, si = secIndex(ch, bar.sb);
    if (G.mode === 'deck') {
      $('#hMode').textContent = ch.name + (si >= 0 && ch.sections.length > 1 ? ' · ' + ch.sections[si].name : '')
        + (ch.chords && ch.chords[bar.sb] ? ' · ' + ch.chords[bar.sb] : '')
        + (G.loop ? ' · 第 ' + (bar.pass + 1) + ' 遍' : '') + (G.listen ? ' · 听示范' : '');
      $$('#dkMap .sg').forEach(function (e) { e.classList.toggle('on', Number(e.getAttribute('data-s')) === si); });
      if (G.climb && D.chart === ch && D.bpm !== bar.bpm) { D.bpm = bar.bpm; syncDeckBpm(false); }
    }
  }

  function frame() {
    requestAnimationFrame(frame);
    if (G.run && ac) {
      var nowT = aNow(), t = nowT - S.off / 1000, n;
      while (G.ni < G.notes.length) {
        n = G.notes[G.ni];
        if (n.j) { G.ni++; continue; }
        if (!n.mine) {
          if (nowT >= n.t) { n.j = 'a'; G.ni++; autoHit(n); continue; }
          break;
        }
        if (t - n.t > WIN.o) { judge(n, 'm'); G.ni++; continue; }
        break;
      }
      while (G.bi + 1 < G.bars.length && G.bars[G.bi + 1].start <= nowT) G.bi++;
      var bar = G.bars[G.bi];
      if (bar) {
        if (G.bi !== G.curBi) { G.curBi = G.bi; G.curSb = bar.sb; onBarChange(bar); }
        var cell = Math.max(0, Math.min(bar.L - 1, Math.floor((nowT - bar.start) / bar.dur * bar.L)));
        if (cell !== G.curCell || lastNotaKey.indexOf('|' + bar.sb + '|') < 0) {
          G.curCell = cell;
          renderNota(bar.sb, cell);
          var nn = G.listen ? null : nextMine();
          kitTarget(nn ? nn.d : null);
        }
        if (G.mode === 'deck' && G.chart === D.chart) staffCursor(bar, nowT);
      }
      var nextN = G.listen ? null : nextMine();
      if (nextN && nowT >= nextN.t - 0.05) kitFlash(nextN.d);
      if (G.end && nowT > G.end) {
        var wasListen = G.listen;
        stopGame(true, true);
        if (wasListen) toast('示范放完了，切到「跟着打」试试');
      }
    }
    if (tab !== 'metro' && tab !== 'help' && tab !== 'kit' && tab !== 'band') draw();
    if (tab === 'metro') drawMetro();
  }

  /* ============ 小结 ============ */
  function results(done) {
    var acc = G.n ? Math.round(G.pts / G.n) : 0;
    var lv = G.lv;
    if (lv !== null && lv !== undefined && done) {
      var st = acc >= 92 ? 3 : (acc >= 80 ? 2 : (acc >= 60 ? 1 : 0));
      if (st > (S.stars[lv] || 0)) { S.stars[lv] = st; saveSettings(); }
      renderLevels();
    }
    if (done && G.id) {
      var prev = S.best[G.id] || 0;
      if (acc > prev) { S.best[G.id] = acc; saveSettings(); }
    }
    var mean = 0;
    if (G.dts.length) {
      var sum = 0;
      G.dts.forEach(function (v) { sum += v; });
      mean = sum / G.dts.length * 1000;
    }
    var adv = [];
    if (G.dts.length > 4 && Math.abs(mean) > 15) {
      adv.push(mean < 0
        ? '整体偏早 ' + Math.round(-mean) + ' ms：你在抢拍。放松手腕，等节拍器的声音落下来再打。'
        : '整体偏晚 ' + Math.round(mean) + ' ms：提前抬好手；一直偏晚就去「玩法与设置」做一次延迟校准。');
    }
    if ((G.cnt.w || 0) > 0) {
      var wrong = {};
      G.notes.forEach(function (n) { if (n.j === 'w') wrong[n.d] = (wrong[n.d] || 0) + 1; });
      var wk = null, wc = 0;
      Object.keys(wrong).forEach(function (k) { if (wrong[k] > wc) { wc = wrong[k]; wk = k; } });
      if (wk) adv.push('打错了 ' + G.cnt.w + ' 下，最多错在「' + DR[wk].n + '」（' + wrong[wk] + ' 下）。去「电子鼓」页把它的位置和键位再点一遍。');
    }
    var ks = Object.keys(G.per).filter(function (k) { return G.per[k].c >= 3; });
    if (ks.length > 1) {
      var rate = function (k) { return G.per[k].s / G.per[k].c; };
      ks.sort(function (a, b) { return rate(a) - rate(b); });
      if (rate(ks[0]) < 92) adv.push('最需要加强：「' + DR[ks[0]].n + '」，这一面鼓只有 ' + Math.round(rate(ks[0])) + '%。');
    }
    if ((G.cnt.x || 0) > 4) adv.push('多打了 ' + G.cnt.x + ' 下：休止的地方也要在心里数，手别动。');
    if (!adv.length) adv.push(acc >= 92 ? '非常稳！把速度提高 5 BPM 再挑战一次。' : '放慢 10 BPM 多练几遍，准比快更重要。');

    $('#rT').textContent = (lv !== null && lv !== undefined) ? ('第 ' + (lv + 1) + ' 关小结') : '练习小结';
    var body = $('#rBody');
    body.innerHTML = '';
    var big = el('div', 'big', String(acc));
    big.appendChild(el('small', null, '% 准确率'));
    body.appendChild(big);
    body.appendChild(el('div', 'rs', '完美 ' + (G.cnt.p || 0) + ' · 很好 ' + (G.cnt.g || 0) + ' · 还行 ' + (G.cnt.o || 0)
      + ' · 漏 ' + (G.cnt.m || 0) + ' · 打错鼓 ' + (G.cnt.w || 0) + ' · 多打 ' + (G.cnt.x || 0) + ' · 最大连击 ' + G.maxC));
    if (G.mode === 'deck') {
      var lastBar = G.bars[Math.max(0, G.bi)];
      var span = G.seq.length ? ('第 ' + (G.seq[0] + 1) + '–' + (G.seq[G.seq.length - 1] + 1) + ' 小节') : '';
      body.appendChild(el('div', 'rs', span + (G.loop ? ' · 打了 ' + ((lastBar ? lastBar.pass : 0) + 1) + ' 遍' : '')
        + ' · ' + (lastBar ? lastBar.bpm : G.bpm) + ' BPM' + (G.mine ? ' · 只判定你负责的鼓' : '')));
    }
    var ul = el('ul');
    adv.forEach(function (a) { ul.appendChild(el('li', null, a)); });
    body.appendChild(ul);

    var btns = $('#rBtns');
    btns.innerHTML = '';
    var mk = function (label, r, cls) {
      var b = el('button', 'btn' + (cls ? ' ' + cls : ''), label);
      b.type = 'button';
      b.setAttribute('data-r', r);
      btns.appendChild(b);
    };
    mk('再来一次', 'again', 'go');
    mk('关闭', 'close', 'ghost');
    $('#res').hidden = false;
  }
  function closeRes() { $('#res').hidden = true; }

  /* ============ 提示 ============ */
  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.firstChild.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  /* ============ 关卡列表 ============ */
  var selLv = 0;
  function renderLevels() {
    var grid = $('#lvGrid');
    if (!grid) return;
    grid.innerHTML = '';
    LV.forEach(function (L, i) {
      var st = S.stars[i] || 0;
      var lock = i > 0 && !(S.stars[i - 1] >= 1);
      var b = el('button', 'ex' + (i === selLv ? ' sel' : '') + (lock ? ' dim' : ''));
      b.type = 'button';
      b.setAttribute('data-i', String(i));
      if (lock) b.disabled = true;
      b.appendChild(el('span', 'en', '第 ' + (i + 1) + ' 关'));
      b.appendChild(el('span', 'et', L.n));
      var eb = el('span', 'eb' + (lock ? ' lock' : ''));
      eb.textContent = lock
        ? ('完成上一关解锁 · ' + L.bpm + ' BPM')
        : (new Array(st + 1).join('★') + new Array(3 - st + 1).join('☆') + ' · ' + L.bpm + ' BPM');
      b.appendChild(eb);
      grid.appendChild(b);
    });
  }
  function selectLevelPreview() {
    var ch = levelChart(selLv);
    $('#hMode').textContent = ch.name;
    $('#hBpm').textContent = ch.bpm;
    $('#hAcc').textContent = '—';
    $('#hCombo').textContent = '0';
    $('#hCnt').textContent = '';
    var pad = $('#pad');
    pad.innerHTML = '';
    pad.appendChild(document.createTextNode('敲'));
    pad.appendChild(el('small', null, '空格 / F / J'));
    kitTarget('SD');
    previewChart(ch);
  }

  /* ============ 鼓课库 ============ */
  var crsMode = 'A', crsSel = 0;
  function courseList() {
    if (crsMode === 'A') {
      return COURSE_A.map(function (s, i) {
        return {
          id: 'A' + (i + 1),
          n: 'A' + (i + 1),
          chart: makeChart('鼓课 A · 第 ' + (i + 1) + ' 条', 70, { SD: s }, 16, 4)
        };
      });
    }
    return COURSE_B.map(function (b, i) {
      var lines = {}, k;
      for (k in b.L) { if (Object.prototype.hasOwnProperty.call(b.L, k)) lines[k] = b.L[k]; }
      var cpc = b.cpc || 16;
      var chart = { name: '鼓课 B · ' + (i + 1) + ' ' + b.n, bpm: 78, cpc: cpc, beats: 4, lines: {} };
      for (k in lines) { if (Object.prototype.hasOwnProperty.call(lines, k)) chart.lines[k] = [padTo(lines[k], cpc)]; }
      return { id: 'B' + (i + 1), n: 'B' + (i + 1) + ' ' + b.n, chart: chart };
    });
  }
  function renderCourse() {
    var grid = $('#crsGrid');
    if (!grid) return;
    grid.innerHTML = '';
    var list = courseList();
    list.forEach(function (it, i) {
      var best = S.best[it.id] || 0;
      var b = el('button', 'ex' + (i === crsSel ? ' sel' : ''));
      b.type = 'button';
      b.setAttribute('data-i', String(i));
      b.appendChild(el('span', 'en', it.id));
      b.appendChild(el('span', 'et', it.n.replace(/^[AB]\d+\s*/, '') || it.id));
      b.appendChild(el('span', 'eb', best ? ('最好 ' + best + '%') : '还没练过'));
      grid.appendChild(b);
    });
    $('#crsA').className = 'btn sm ' + (crsMode === 'A' ? 'go' : 'ghost');
    $('#crsB').className = 'btn sm ' + (crsMode === 'B' ? 'go' : 'ghost');
    $('#crsHint').textContent = crsMode === 'A'
      ? '鼓课 A：32 条单线读谱，全部打军鼓 F'
      : '鼓课 B：22 条鼓组律动，注意每一下该打哪面鼓';
  }

  /* ============ 编辑器 ============ */
  var edit = makeChart('我的节奏 1', 80, { HH: 'x-x-x-x-x-x-x-x-', SD: '----x-------x---', KD: 'x-------x-------' }, 16, 4);
  var editBar = 0;
  var editBackup = null;

  function renderEditor() {
    var n = chartBars(edit);
    if (editBar >= n) editBar = n - 1;
    if (editBar < 0) editBar = 0;
    $('#edBarLabel').textContent = '第 ' + (editBar + 1) + ' / ' + n + ' 小节';
    $('#edName').value = edit.name;
    $('#edBpm').value = edit.bpm;
    $('#edCpc').value = String(edit.cpc);
    $('#edBeats').value = String(edit.beats || 4);
    var grid = $('#edGrid');
    grid.innerHTML = '';
    grid.style.gridTemplateColumns = 'auto repeat(' + edit.cpc + ', minmax(18px, 1fr))';
    grid.appendChild(el('div', 'edrowl', ''));
    var per = edit.cpc / (edit.beats || 4);
    var i;
    for (i = 0; i < edit.cpc; i++) {
      var h = el('div', 'edrowl', i % per === 0 ? String(Math.floor(i / per) + 1) : '');
      h.style.justifyContent = 'center';
      h.style.color = '#7d6664';
      grid.appendChild(h);
    }
    EDITROWS.forEach(function (d) {
      var lab = el('div', 'edrowl');
      lab.appendChild(document.createTextNode(DR[d].s));
      lab.appendChild(el('kbd', null, DR[d].kb));
      grid.appendChild(lab);
      for (var j = 0; j < edit.cpc; j++) {
        var ch = cellChar(edit, d, editBar, j);
        var b = el('button', 'edcell' + (ch === 'x' ? ' on' : ch === 'g' ? ' on g' : ch === 'o' ? ' on o' : ''));
        b.type = 'button';
        if (j % per === 0) b.classList.add('b4');
        b.setAttribute('data-d', d);
        b.setAttribute('data-i', String(j));
        b.setAttribute('aria-label', DR[d].n + ' 第 ' + (j + 1) + ' 格');
        grid.appendChild(b);
      }
    });
  }

  /* ============ 润色规则 ============ */
  function analyzeChart(chart) {
    var out = [];
    var bars = chartBars(chart);
    var hasHat = !!(chart.lines.HH || chart.lines.RD);
    var kd = chart.lines.KD ? chart.lines.KD.join('') : '';
    var ft = chart.lines.FT ? chart.lines.FT.join('') : '';
    var s1 = chart.lines.S1 ? chart.lines.S1.join('') : '';
    var hasHit = Object.keys(chart.lines).some(function (d) { return chart.lines[d].join('').replace(/-/g, '') !== ''; });
    if (!hasHit) {
      out.push({ t: '这段谱还是空的', d: '先在一两行上点几个格子。建议顺序：军鼓（第 2、4 拍）→ 底鼓（第 1、3 拍）→ 踩镲（八分）→ 最后补镲片和嗵鼓。', fix: null });
      return out;
    }
    if (!hasHat) {
      out.push({ t: '缺踩镲：没有持续的骨架', d: '流行、摇滚的律动基本都靠踩镲把八分音符串起来。在第 1、3、5…15 格补上踩镲，整段立刻“走”起来。', fix: 'hat' });
    }
    var sdSecond = false, sdFourth = false, per = chart.cpc / (chart.beats || 4);
    for (var b = 0; b < bars; b++) {
      if (chart.lines.SD && chart.lines.SD[b]) {
        var s = chart.lines.SD[b];
        if (s.slice(per, per * 2).indexOf('x') >= 0) sdSecond = true;
        if (s.slice(per * 3, per * 4).indexOf('x') >= 0) sdFourth = true;
      }
    }
    if (chart.lines.SD && (!sdSecond || !sdFourth)) {
      out.push({ t: '军鼓没落在第 2、4 拍', d: '军鼓在 2、4 拍是绝大多数流行歌的“地心引力”。除非你就是要半拍或反拍效果，否则把主要重音放回 2、4 拍会立刻稳。', fix: null });
    }
    var kickFirst = false;
    if (chart.lines.KD) {
      chart.lines.KD.forEach(function (s) { if (s.charAt(0) === 'x') kickFirst = true; });
    }
    if (chart.lines.KD && kickFirst && kd.indexOf('x-') < 0) {
      out.push({ t: '底鼓只踩正拍，可以再加一下', d: '在第 3 拍的后半拍（十六分谱的第 11 格）加一下底鼓，是最常见的推进感来源。', fix: 'kick' });
    }
    if (chart.lines.HH && !chart.lines.SD) {
      var full = chart.lines.HH.some(function (s) { return s.replace(/-/g, '').length >= chart.cpc; });
      if (full) out.push({ t: '踩镲满十六分但没有军鼓', d: '全十六分很容易糊成一片。要么在第 2、4 拍换成军鼓，要么把踩镲改成八分。', fix: 'thin' });
    }
    if (chart.lines.HH && chart.lines.HH.join('').indexOf('o') >= 0) {
      var bad = false;
      chart.lines.HH.forEach(function (s) {
        for (var i = 0; i < s.length; i++) {
          if (s.charAt(i) === 'o' && i % per === 0) bad = true;
        }
      });
      if (bad) out.push({ t: '开镲落在正拍上了', d: '开镲放后半拍（每拍第 3、4 个十六分）更有呼吸感，落在正拍会盖住军鼓和底鼓。', fix: 'open' });
    }
    if (chart.lines.SD && chart.lines.SD.join('').indexOf('g') >= 0 && chart.lines.SD.join('').indexOf('x') < 0) {
      out.push({ t: '只有轻音没有重音', d: '轻音靠和重音的音量差才好听。至少在第 2、4 拍留一个正常力度的军鼓。', fix: null });
    }
    if (bars >= 2 && !ft && !s1 && chart.lines.SD) {
      out.push({ t: '末小节可以加过门', d: '把最后一小节后两拍换成嗵鼓下行（高嗵 → 中嗵 → 落地嗵），回到第 1 拍会更带劲。', fix: 'fill' });
    }
    if (!chart.lines.KD) {
      out.push({ t: '完全没有底鼓', d: '底鼓是低频地基。哪怕只在第 1、3 拍各踩一下，整段也会厚起来。', fix: 'kick2' });
    }
    if (!out.length) {
      out.push({ t: '这段已经挺完整', d: '骨架和音色都有了。想再进一步，试试在第 2 遍换成开镲，或者把末小节做成过门。', fix: null });
    }
    return out;
  }

  function applyFix(chart, fix) {
    var bars = chartBars(chart);
    var per = chart.cpc / (chart.beats || 4);
    var b, i;
    if (fix === 'hat') {
      for (b = 0; b < bars; b++) {
        for (i = 0; i < chart.cpc; i += 2) {
          if (!chart.lines.SD || cellChar(chart, 'SD', b, i) !== 'x') setCell(chart, 'HH', b, i, 'x');
        }
      }
      return '在第 1、3、5…格补齐了八分踩镲';
    }
    if (fix === 'kick') {
      for (b = 0; b < bars; b++) setCell(chart, 'KD', b, per * 2 + Math.round(per / 2), 'x');
      return '底鼓加了第 3 拍后半拍';
    }
    if (fix === 'kick2') {
      for (b = 0; b < bars; b++) { setCell(chart, 'KD', b, 0, 'x'); setCell(chart, 'KD', b, per * 2, 'x'); }
      return '补上了第 1、3 拍底鼓';
    }
    if (fix === 'open') {
      for (b = 0; b < bars; b++) {
        if (!chart.lines.HH || !chart.lines.HH[b]) continue;
        for (i = 0; i < chart.cpc; i++) {
          if (cellChar(chart, 'HH', b, i) === 'o') setCell(chart, 'HH', b, i, i > 0 && cellChar(chart, 'HH', b, i - 1) === 'x' ? 'x' : '-');
        }
        var pos = per * 2 - 1;
        if (cellChar(chart, 'HH', b, pos) === 'x') setCell(chart, 'HH', b, pos, 'o');
      }
      return '开镲挪到了后半拍';
    }
    if (fix === 'thin') {
      for (b = 0; b < bars; b++) {
        for (i = 0; i < chart.cpc; i++) if (i % 2) setCell(chart, 'HH', b, i, '-');
      }
      return '踩镲收敛成八分';
    }
    if (fix === 'fill') {
      b = bars - 1;
      for (i = per * 2; i < chart.cpc; i++) {
        setCell(chart, 'HH', b, i, '-');
        setCell(chart, 'SD', b, i, '-');
      }
      var seq = ['S1', 'S1', 'S2', 'S2', 'FT', 'FT', 'FT', 'FT'];
      for (i = 0; i < seq.length && per * 2 + i < chart.cpc; i++) setCell(chart, seq[i], b, per * 2 + i, 'x');
      return '末小节后两拍换成了嗵鼓过门';
    }
    return '';
  }

  /* ============ 五线谱（鼓谱渲染，来自鼓手修炼场） ============ */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var STAFF_Y = { CC: 40, RD: 50, HH: 45, S1: 55, S2: 60, SD: 65, FT: 75, KD: 85, HP: 95 };
  var XHEAD = { CC: 1, RD: 1, HH: 1, HP: 1 };
  var STAFF_ROWS = ['CC', 'RD', 'HH', 'S1', 'S2', 'SD', 'FT', 'KD', 'HP'];
  function isDown(d) { return d === 'KD' || d === 'HP'; }
  function beamsFor(du, n) { var f = du / n; return f >= 1 ? 0 : f >= 0.3 ? 1 : f >= 0.16 ? 2 : 3; }
  function barSVG(chart, sb, x0, bw, mine) {
    var L = barLen(chart, sb), beats = chart.beats || 4, n = L / beats, sw = bw / L, s = '', st, b, k;
    var X = function (q) { return x0 + q * sw + sw / 2; };
    var rowAt = function (d) { var a = chart.lines[d]; return a ? (a[sb] || '') : ''; };
    STAFF_ROWS.forEach(function (d) {
      var r = rowAt(d);
      if (!r) return;
      for (st = 0; st < L; st++) {
        var ch = r.charAt(st);
        if (!isHit(ch)) continue;
        var x = X(st), y = STAFF_Y[d];
        s += '<g class="nh' + (mine && !mine[d] ? ' acc' : '') + '" data-n="' + sb + '_' + st + '_' + d + '">'
          + (XHEAD[d]
            ? '<path class="xh" d="M' + (x - 4) + ' ' + (y - 4) + 'L' + (x + 4) + ' ' + (y + 4) + 'M' + (x + 4) + ' ' + (y - 4) + 'L' + (x - 4) + ' ' + (y + 4) + '"/>'
            : '<ellipse cx="' + x + '" cy="' + y + '" rx="5.4" ry="4" transform="rotate(-20 ' + x + ' ' + y + ')"/>')
          + (d === 'CC' ? '<line class="sl" x1="' + (x - 8) + '" x2="' + (x + 8) + '" y1="40" y2="40"/>' : '')
          + (ch === 'o' ? '<circle class="oh" cx="' + x + '" cy="31" r="3"/>' : '')
          + (ch === 'g' ? '<path class="oh" d="M' + (x - 7) + ' ' + (y - 5) + 'q-3 5 0 10M' + (x + 7) + ' ' + (y - 5) + 'q3 5 0 10"/>' : '')
          + '</g>';
      }
    });
    if (n % 1 === 0) {
      [true, false].forEach(function (up) {
        for (b = 0; b < beats; b++) {
          var on = [];
          for (st = b * n; st < b * n + n; st++) {
            var ys = [];
            STAFF_ROWS.forEach(function (d) { if ((up ? !isDown(d) : isDown(d)) && isHit(rowAt(d).charAt(st))) ys.push(STAFF_Y[d]); });
            if (ys.length) on.push({ st: st, ys: ys });
          }
          if (!on.length) continue;
          var m = on.length, du = on.map(function (o, i) { return (i < m - 1 ? on[i + 1].st : b * n + n) - o.st; });
          var bx = function (o) { return up ? X(o.st) + 4.5 : X(o.st) - 4.5; }, by = up ? 22 : 118;
          on.forEach(function (o, i) {
            var y0 = up ? Math.max.apply(null, o.ys) : Math.min.apply(null, o.ys);
            s += '<line class="stem" x1="' + bx(o) + '" x2="' + bx(o) + '" y1="' + y0 + '" y2="' + by + '"/>';
            if (n === 4 && du[i] === 3) o.ys.forEach(function (y) { s += '<circle class="bm" cx="' + (X(o.st) + 9) + '" cy="' + (y - 2) + '" r="1.8"/>'; });
          });
          var B = function (x, wd, lvl) { return '<rect class="bm" x="' + x + '" y="' + (up ? by + lvl * 7 : by - 4 - lvl * 7) + '" width="' + wd + '" height="4"/>'; };
          if (m === 1) {
            var x1 = bx(on[0]), nbm = beamsFor(du[0], n);
            for (k = 0; k < nbm; k++) {
              s += up
                ? '<path class="bm" d="M' + x1 + ' ' + (by + k * 7) + ' q2 9 9 13 q-4 -2 -9 -6z"/>'
                : '<path class="bm" d="M' + x1 + ' ' + (by - k * 7) + ' q2 -9 9 -13 q-4 2 -9 6z"/>';
            }
          } else {
            s += B(bx(on[0]), bx(on[m - 1]) - bx(on[0]) + 1.4, 0);
            for (var i2 = 0; i2 < m; i2++) {
              var nb2 = beamsFor(du[i2], n);
              if (nb2 < 2) continue;
              var xx = bx(on[i2]);
              var nx = i2 < m - 1 && beamsFor(du[i2 + 1], n) >= 2, px = i2 > 0 && beamsFor(du[i2 - 1], n) >= 2;
              for (var lv = 1; lv < nb2; lv++) {
                if (nx) s += B(xx, bx(on[i2 + 1]) - xx + 1.4, lv);
                else if (!px) s += i2 === m - 1 ? B(xx - 8, 9.4, lv) : B(xx, 9, lv);
              }
            }
          }
          if (up && n % 3 === 0 && (m > 1 || on[0].st % n || du[0] < n)) {
            var tri = n === 3 || (on.every(function (o) { return (o.st % n) % 2 === 0; }) && du.every(function (q) { return q % 2 === 0; }));
            s += '<text class="tu" x="' + ((bx(on[0]) + bx(on[m - 1])) / 2).toFixed(1) + '" y="18" text-anchor="middle">' + (tri ? 3 : 6) + '</text>';
          }
        }
      });
      if (sw >= 12) {
        var lab = n === 6 ? ['', '·', 'la', '·', 'li', '·'] : n === 4 ? ['', 'e', '&amp;', 'a'] : n === 3 ? ['', 'la', 'li'] : n === 2 ? ['', '&amp;'] : null;
        for (st = 0; st < L; st++) {
          if (st % n === 0) s += '<text class="c1" x="' + X(st) + '" y="140">' + (st / n + 1) + '</text>';
          else if (lab) s += '<text class="c2" x="' + X(st) + '" y="140">' + (lab[st % n] || '') + '</text>';
        }
      }
    }
    return s;
  }
  var GEO = [], NEL = {}, NELB = {}, LNS = [];
  function renderScore() {
    var box = $('#score');
    if (!box || !deckVisible()) return;
    var chart = D.chart;
    if (!chart) { box.innerHTML = ''; return; }
    var W = Math.floor(box.clientWidth) - 2;
    if (W < 100) return;
    box.setAttribute('data-w', String(W));
    var nb = chartBars(chart), bpl = W >= 1000 ? 4 : W >= 620 ? 2 : 1, bw = W / bpl, pad = 14, iw = bw - pad - 8;
    var mine = null, p = PARTS[D.part] && PARTS[D.part][1];
    if (p && !D.listen) { mine = {}; p.forEach(function (d) { mine[d] = 1; }); }
    var secStart = {};
    (chart.sections || []).forEach(function (x) { if (chart.sections.length > 1) secStart[x.from] = x.name; });
    var h = '', l, j, li = 0, i;
    GEO = [];
    for (l = 0; l < nb; l += bpl, li++) {
      var s = '', lb = '';
      for (i = 0; i < 5; i++) s += '<line class="sl" x1="0" x2="' + W + '" y1="' + (50 + i * 10) + '" y2="' + (50 + i * 10) + '"/>';
      for (j = 0; j < bpl && l + j < nb; j++) {
        var sb = l + j, x0 = j * bw;
        s += '<line class="bl" x1="' + (x0 + 0.5) + '" x2="' + (x0 + 0.5) + '" y1="50" y2="90"/><line class="bl" x1="' + (x0 + bw - 0.5) + '" x2="' + (x0 + bw - 0.5) + '" y1="50" y2="90"/>';
        if (secStart[sb] !== undefined) lb += '<text class="sec" x="' + (x0 + 6) + '" y="14">' + esc(secStart[sb]) + '</text>';
        lb += '<text class="bn" x="' + (x0 + bw - 6) + '" y="14" text-anchor="end">' + (sb + 1) + '</text>';
        if (chart.chords && chart.chords[sb]) lb += '<text class="chd" x="' + (x0 + bw / 2) + '" y="14" text-anchor="middle">' + esc(chart.chords[sb]) + '</text>';
        s += barSVG(chart, sb, x0 + pad, iw, mine);
        if (sb < D.from || sb > D.to) s += '<rect class="dim" x="' + x0 + '" y="-14" width="' + bw + '" height="160"/>';
        else if (sb === D.from) s += '<path class="startmk" d="M' + (x0 + 2) + ' 44 l7 6 l-7 6z"/>';
        s += '<rect class="hitb" data-b="' + sb + '" x="' + x0 + '" y="-14" width="' + bw + '" height="160"><title>第 ' + (sb + 1) + ' 小节：点一下从这里开始</title></rect>';
        GEO[sb] = { l: li, x: x0 + pad, w: iw };
      }
      h += '<div class="lnw"><svg class="ln" width="' + W + '" height="160" viewBox="0 0 ' + W + ' 160" aria-hidden="true">' + lb + '<g transform="translate(0 14)">' + s + '</g></svg></div>';
    }
    box.innerHTML = h + '<div class="scur" id="scur" hidden></div>';
    LNS = box.querySelectorAll('.lnw');
    NEL = {};
    NELB = {};
    Array.prototype.forEach.call(box.querySelectorAll('[data-n]'), function (e) {
      var k = e.getAttribute('data-n');
      NEL[k] = e;
      var b2 = k.split('_')[0];
      (NELB[b2] || (NELB[b2] = [])).push(e);
    });
    G.scLine = -1;
    var g0 = GEO[D.from];
    if (g0 && LNS[g0.l] && !G.run) box.scrollTop = Math.max(0, LNS[g0.l].offsetTop - 8);
  }
  function staffCursor(bar, nowT) {
    var g = GEO[bar.sb], cur = $('#scur');
    if (!g || !cur || !LNS[g.l]) return;
    var fr = Math.max(0, Math.min(1, (nowT - bar.start) / bar.dur)), ln = LNS[g.l];
    cur.hidden = false;
    cur.style.transform = 'translate(' + (g.x + fr * g.w).toFixed(1) + 'px,' + ln.offsetTop + 'px)';
    if (g.l !== G.scLine) {
      G.scLine = g.l;
      $('#score').scrollTop = Math.max(0, ln.offsetTop - 8);
    }
  }
  function staffMark(n, r) {
    if (G.mode !== 'deck' || G.chart !== D.chart) return;
    var e = NEL[n.sb + '_' + n.i + '_' + n.row];
    if (e) e.classList.add(r === 'm' || r === 'w' ? 'bad' : 'ok');
  }
  function staffReset(sb) {
    (NELB[sb] || []).forEach(function (e) { e.classList.remove('ok'); e.classList.remove('bad'); });
  }
  function staffResetAll() {
    for (var k in NELB) if (own(NELB, k)) staffReset(k);
  }

  /* ============ 练习台：段落、范围、速度、声部、循环（鼓手修炼场的练法 + 鼓点闯关的跑道） ============ */
  var PARTS = [
    ['全部自己打', null],
    ['只打镲（右手）', ['HH', 'RD', 'CC']],
    ['镲 + 军鼓（双手）', ['HH', 'RD', 'CC', 'SD']],
    ['镲 + 军鼓 + 双脚', ['HH', 'RD', 'CC', 'SD', 'KD', 'HP']],
    ['只练双脚', ['KD', 'HP']],
    ['只练军鼓和嗵鼓（过门）', ['SD', 'S1', 'S2', 'FT']]
  ];
  function newDeck() { return { chart: null, from: 0, to: 0, bpm: 80, part: 0, listen: false, loop: false, climb: false, step: 3, sec: -1, ref: '' }; }
  var DK = { songs: newDeck(), shelf: newDeck() }, D = DK.songs, songsSrc = 'deck';
  function deckVisible() { return !!D.chart && ((tab === 'songs' && songsSrc === 'deck') || tab === 'shelf'); }
  function updateDeckVis() { var dk = $('#deck'); if (dk) dk.hidden = !deckVisible(); }
  function secColor(n) {
    if (/前奏|intro/i.test(n)) return ['#e0a526', '#2b1a12'];
    if (/主歌|verse/i.test(n)) return ['#7c2a35', '#fff'];
    if (/导歌|预副|pre/i.test(n)) return ['#c4502d', '#fff'];
    if (/副歌|chorus|hook/i.test(n)) return ['#b51f2e', '#fff'];
    if (/桥段|间奏|bridge|solo/i.test(n)) return ['#5a3d6b', '#fff'];
    if (/尾|结尾|outro|ending/i.test(n)) return ['#3a2a2d', '#fff'];
    return ['#4a383b', '#fff'];
  }
  function clampi(v, a, b) { v = Math.round(Number(v)); if (!isFinite(v)) v = a; return Math.max(a, Math.min(b, v)); }
  function rangeSec() {
    var s = D.chart.sections || [], i;
    for (i = 0; i < s.length; i++) if (s[i].from === D.from && s[i].to === D.to) return i;
    return -1;
  }
  function resetHud() {
    $('#hAcc').textContent = '—';
    $('#hCombo').textContent = '0';
    $('#hCnt').textContent = '';
    var pad = $('#pad');
    pad.innerHTML = '';
    pad.appendChild(document.createTextNode('敲'));
    pad.appendChild(el('small', null, '空格 / F / J'));
  }
  function previewDeck() {
    if (G.run || !D.chart) return;
    previewChart(D.chart, D.from);
    $('#hMode').textContent = D.chart.name + (D.from > 0 || D.to < chartBars(D.chart) - 1 ? ' · 第 ' + (D.from + 1) + '–' + (D.to + 1) + ' 小节' : '');
    $('#hBpm').textContent = D.bpm;
    resetHud();
    kitTarget(null);
  }
  function loadDeck(chart, opt) {
    opt = opt || {};
    stopGame(false);
    var nb = chartBars(chart);
    D.chart = chart;
    D.ref = opt.ref || '';
    D.sec = -1;
    D.from = 0;
    D.to = nb - 1;
    if (typeof opt.sec === 'number' && opt.sec >= 0 && chart.sections && chart.sections[opt.sec]) {
      D.sec = opt.sec;
      D.from = chart.sections[opt.sec].from;
      D.to = chart.sections[opt.sec].to;
    } else if (typeof opt.from === 'number') {
      D.from = clampi(opt.from, 0, nb - 1);
      D.to = typeof opt.to === 'number' ? clampi(opt.to, D.from, nb - 1) : nb - 1;
      D.sec = rangeSec();
    }
    D.part = opt.part || 0;
    D.listen = !!opt.listen;
    D.loop = opt.loop !== undefined ? !!opt.loop : (D.sec >= 0 && chart.sections.length > 1);
    D.climb = !!opt.climb;
    D.bpm = clampBpm(opt.pct ? Math.round(chart.bpm * opt.pct) : (S.sp[chart.id] || chart.bpm), chart.bpm);
    updateDeckVis();
    renderDeck();
    previewDeck();
  }
  function renderDeck() {
    var ch = D.chart;
    if (!ch) return;
    var nb = chartBars(ch), secs = ch.sections || [];
    $('#dkName').textContent = ch.name;
    $('#dkMeta').textContent = '原速 ' + ch.bpm + ' BPM · ' + nb + ' 小节'
      + ((ch.beats || 4) !== 4 ? ' · 每小节 ' + ch.beats + ' 拍' : '')
      + (secs.length > 1 ? ' · ' + secs.length + ' 段' : '') + (ch.chords ? ' · 贝斯和弦伴奏' : '')
      + (D.ref === '' && tab === 'shelf' ? ' · 还没保存' : '');
    var map = $('#dkMap');
    map.innerHTML = '';
    map.classList.toggle('many', secs.length > 10);
    var all = el('button', 'sg all' + (D.from === 0 && D.to === nb - 1 ? ' sel' : ''));
    all.type = 'button';
    all.setAttribute('data-s', '-1');
    all.appendChild(el('b', null, '整首'));
    all.appendChild(el('span', null, nb + ' 小节'));
    map.appendChild(all);
    if (secs.length > 1) {
      secs.forEach(function (x, i) {
        var n = x.to - x.from + 1, c = secColor(x.name), b = el('button', 'sg' + (i === D.sec ? ' sel' : ''));
        b.type = 'button';
        b.setAttribute('data-s', String(i));
        if (secs.length <= 10) b.style.flexGrow = String(n);
        b.style.background = c[0];
        b.style.color = c[1];
        var chs = [];
        if (ch.chords) for (var k = x.from; k <= x.to; k++) if (ch.chords[k] && chs.indexOf(ch.chords[k]) < 0) chs.push(ch.chords[k]);
        b.title = x.name + '：第 ' + (x.from + 1) + '–' + (x.to + 1) + ' 小节' + (chs.length ? ' · ' + chs.join(' ') : '') + (x.tip ? '\n' + x.tip : '');
        b.appendChild(el('b', null, x.name));
        b.appendChild(el('span', null, n + ' 小节'));
        map.appendChild(b);
      });
    }
    var tip = D.sec >= 0 && secs[D.sec] && secs[D.sec].tip ? secs[D.sec].tip : (ch.desc || '');
    $('#dkTip').textContent = tip;
    $('#dkTip').hidden = !tip;
    $('#dkFrom').max = String(nb);
    $('#dkTo').max = String(nb);
    $('#dkFrom').value = String(D.from + 1);
    $('#dkTo').value = String(D.to + 1);
    $('#dkRange').max = String(Math.max(240, ch.bpm));
    $('#dkPcts').innerHTML = '';
    [0.6, 0.75, 0.9, 1].forEach(function (f) {
      var b = el('button', 'chipb', (f === 1 ? '原速' : Math.round(f * 100) + '%') + ' · ' + Math.round(ch.bpm * f));
      b.type = 'button';
      b.setAttribute('data-f', String(f));
      $('#dkPcts').appendChild(b);
    });
    syncDeckBpm(false);
    $('#dkPart').value = String(D.part);
    $('#dkPart').disabled = D.listen;
    $$('#dkMode button').forEach(function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-m') === 'listen') === D.listen)); });
    $('#dkLoop').checked = D.loop;
    $('#dkClimb').checked = D.climb;
    $('#dkStep').value = String(D.step);
    $('#dkBackL').hidden = !ch.chords;
    $('#dkBack').checked = !!S.back;
    renderScore();
  }
  function syncDeckBpm(save) {
    if (!D.chart) return;
    $('#dkBpm').value = String(D.bpm);
    $('#dkRange').value = String(D.bpm);
    $('#dkPct').textContent = '原速的 ' + Math.round(D.bpm / D.chart.bpm * 100) + '%';
    if (!G.run) $('#hBpm').textContent = D.bpm;
    $$('#dkPcts .chipb').forEach(function (b) { b.classList.toggle('sel', Math.round(D.chart.bpm * Number(b.getAttribute('data-f'))) === D.bpm); });
    if (save && !/^draft/.test(D.chart.id || '')) { S.sp[D.chart.id] = D.bpm; saveSettings(); }
  }
  function setRange(from, to) {
    if (!D.chart) return;
    var nb = chartBars(D.chart);
    from = clampi(from, 0, nb - 1);
    to = clampi(to, from, nb - 1);
    stopGame(false);
    D.from = from;
    D.to = to;
    D.sec = rangeSec();
    renderDeck();
    previewDeck();
  }
  function deckStart() {
    if (!D.chart) { toast(tab === 'shelf' ? '先导入或选一首鼓谱' : '先在下面选一首'); return; }
    startChart(D.chart, {
      mode: 'deck', id: D.chart.id, from: D.from, to: D.to, bpm: D.bpm, target: D.chart.bpm,
      loop: D.loop, climb: D.climb, step: D.step, mine: D.listen ? null : PARTS[D.part][1], listen: D.listen, back: S.back
    });
  }
  function scrollStage() {
    var st = $('#stage');
    if (st && st.scrollIntoView) {
      try { st.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'start' }); } catch (e) { st.scrollIntoView(true); }
    }
  }

  /* ============ 曲库 ============ */
  var SONGS = (window.DQ_SONGS || []).map(songChart);
  var sgGrp = 'pop', popSel = null;
  function songById(id) {
    for (var i = 0; i < SONGS.length; i++) if (SONGS[i].sid === id) return SONGS[i];
    return null;
  }
  function songsIn(g) {
    return SONGS.filter(function (s) {
      if (g === 'pop') return s.g === '流行乐';
      if (g === 'groove') return s.g === '节奏型库';
      return s.g === '教学曲目' || s.g === '风格练习曲';
    });
  }
  function stars(n) { return new Array(n + 1).join('★') + new Array(4 - n).join('☆'); }
  function firstSec(s, name) {
    for (var i = 0; i < s.sections.length; i++) if (s.sections[i].name === name) return i;
    for (i = 0; i < s.sections.length; i++) if (s.sections[i].name.indexOf(name) === 0) return i;
    return -1;
  }
  function coverHTML(s) {
    var v = -1, i, r, g = '';
    for (i = 0; i < s.sections.length; i++) if (/主歌/.test(s.sections[i].name)) { v = s.sections[i].from; break; }
    if (v < 0) v = 0;
    ['HH', 'SD', 'KD'].forEach(function (d, ri) {
      var row = d === 'HH' ? ((s.lines.HH && s.lines.HH[v]) || (s.lines.RD && s.lines.RD[v]) || (s.lines.FT && s.lines.FT[v]) || '') : ((s.lines[d] && s.lines[d][v]) || '');
      var L = row.length || 16;
      for (r = 0; r < 16; r++) {
        var on = isHit(row.charAt(Math.floor(r * L / 16)));
        g += '<rect x="' + (7 + r * 5.4) + '" y="' + (44 + ri * 9) + '" width="4.2" height="6.5" rx="1" fill="#fff" opacity="' + (on ? 0.92 : 0.16) + '"/>';
      }
    });
    return '<div class="cov" style="--c:' + esc(s.pop.col) + '"><svg viewBox="0 0 100 100" aria-hidden="true">'
      + '<circle cx="86" cy="12" r="26" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="7"/>'
      + '<circle cx="86" cy="12" r="44" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="5"/>' + g
      + '</svg><small>' + esc(s.pop.en) + '</small><b>' + esc(s.pop.style) + '</b></div>';
  }
  function miniBar(s, sb) {
    var st = '', i;
    for (i = 0; i < 5; i++) st += '<line class="sl" x1="0" x2="320" y1="' + (50 + i * 10) + '" y2="' + (50 + i * 10) + '"/>';
    return '<svg viewBox="0 8 320 142" aria-hidden="true">' + st + '<line class="bl" x1="2" x2="2" y1="50" y2="90"/><line class="bl" x1="318" x2="318" y1="50" y2="90"/>' + barSVG(s, sb, 12, 296, null) + '</svg>';
  }
  var PLAN = [
    ['听整首示范，眼睛跟着鼓谱走', '先不打。听鼓和伴奏，看光标在谱上走、哪面鼓在亮。', { listen: 1, sec: -1, pct: 1, loop: 0 }],
    ['主歌循环：只打镲', '速度 75%，你只负责右手，其余声部自动伴奏。', { sec: '主歌', part: 1, pct: 0.75, loop: 1 }],
    ['副歌循环：镲 + 军鼓 + 双脚', '速度 75%，每遍自动 +3 BPM，直到原速。', { sec: '副歌', part: 3, pct: 0.75, climb: 1, loop: 1 }],
    ['整首完整打', '所有鼓都自己打。从 80% 开始，每遍 +3 直到原速。', { sec: -1, part: 0, pct: 0.8, climb: 1, loop: 1 }],
    ['原速挑战', '原速整首打一遍，不循环，看最后的准确率。', { sec: -1, part: 0, pct: 1, loop: 0 }]
  ];
  function useSong(s, opt) {
    songsSrc = 'deck';
    D = DK.songs;
    loadDeck(s, opt);
    S.lastSong = s.sid;
    saveSettings();
  }
  function goPlan(s, o, go) {
    var si = typeof o.sec === 'string' ? firstSec(s, o.sec) : -1;
    useSong(s, { sec: si, part: o.part || 0, listen: !!o.listen, pct: o.pct || 1, climb: !!o.climb, loop: !!o.loop });
    scrollStage();
    if (go) deckStart();
  }
  function renderSongs() {
    $$('#sgTabs button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-g') === sgGrp)); });
    ['pop', 'style', 'groove', 'course'].forEach(function (g) { $('#sg-' + g).hidden = g !== sgGrp; });
    if (sgGrp === 'pop') renderPop();
    else if (sgGrp === 'style') renderStyle();
    else if (sgGrp === 'groove') renderGroove();
    else renderCourse();
  }
  function renderPop() {
    var list = songsIn('pop');
    if (!list.length) return;
    if (!popSel) { var last = songById(S.lastSong); popSel = (last && last.pop) ? last : list[0]; }
    var s = popSel;
    $('#popShelf').innerHTML = list.map(function (x) {
      return '<button type="button" class="alb' + (x === s ? ' sel' : '') + '" data-id="' + esc(x.sid) + '" aria-pressed="' + (x === s) + '">' + coverHTML(x)
        + '<span class="an">' + esc(x.name) + '</span><span class="am">' + x.bpm + ' BPM · ' + stars(x.pop.lv) + '</span></button>';
    }).join('');
    var pids = [], seen = {};
    s.pids.forEach(function (id, bi) { if (!seen[id] && s.N && s.N[id]) { seen[id] = 1; pids.push({ id: id, bar: bi }); } });
    var chordRows = [], doneSec = {};
    s.sections.forEach(function (x) {
      var key = x.name.replace(/\s*\d+$/, '');
      if (doneSec[key] || !s.chords) return;
      doneSec[key] = 1;
      var chs = [];
      for (var k = x.from; k <= x.to; k++) if (s.chords[k] && chs[chs.length - 1] !== s.chords[k]) chs.push(s.chords[k]);
      if (chs.length) chordRows.push('<li><b>' + esc(x.name) + '</b>　' + esc(chs.join(' → ')) + '</li>');
    });
    $('#popD').innerHTML = '<div class="pd1">' + coverHTML(s) + '<div><h3>' + esc(s.name) + '</h3><div class="pmeta">'
      + '<span>风格 <b>' + esc(s.pop.style) + '</b></span><span>原速 <b>' + s.bpm + '</b> BPM</span><span>调 <b>' + esc(s.pop.key) + '</b></span>'
      + '<span><b>' + chartBars(s) + '</b> 小节</span><span>难度 <b class="st">' + stars(s.pop.lv) + '</b></span></div>'
      + '<p class="note">' + esc(s.desc) + '</p><div class="rowset"><button type="button" class="btn go" data-plan="0">听整首示范</button><button type="button" class="btn" data-plan="3">跟着打整首</button></div></div></div>'
      + '<div class="pd2"><div class="card plan"><h3>推荐练法：5 步从听到原速</h3><ol>' + PLAN.map(function (p, i) {
        return '<li><div><b>' + p[0] + '</b><small>' + p[1] + '</small></div><button type="button" class="btn ghost sm" data-plan="' + i + '">开始</button></li>';
      }).join('') + '</ol></div>'
      + '<div class="card"><h3>这首练什么</h3><ul class="pts">' + s.pop.pts.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>'
      + (chordRows.length ? '<h3 style="margin-top:14px">和弦走向</h3><ul class="pts">' + chordRows.join('') + '</ul>' : '') + '</div></div>'
      + '<div class="brk"><h3>鼓谱拆解：这首歌由 ' + pids.length + ' 种小节组成</h3><p class="note">先把每种小节单独读懂、听熟，整首歌就是把它们按顺序排起来。</p><div class="pats">'
      + pids.map(function (o) {
        var nm = s.N[o.id], used = [];
        s.pids.forEach(function (id, bi) { if (id === o.id) { var sn = s.sections[secIndex(s, bi)].name; if (used.indexOf(sn) < 0) used.push(sn); } });
        return '<div class="pat"><h4>' + esc(nm[0]) + '</h4><span class="u">出现在：' + esc(used.join('、')) + '</span><div class="paper">' + miniBar(s, o.bar) + '</div><p>' + esc(nm[1]) + '</p>'
          + '<div class="rowset"><button type="button" class="btn ghost sm" data-hear="' + o.bar + '">听一遍</button><button type="button" class="btn ghost sm" data-drill="' + o.bar + '">去练这段</button></div></div>';
      }).join('') + '</div></div>';
  }
  function hearBar(chart, sb, bpm) {
    if (!initAudio()) return;
    stopGame(false);
    var t0 = ac.currentTime + 0.1, beats = chart.beats || 4, dur = beats * 60 / bpm, d, s, i, k;
    for (k = 0; k < 2; k++) {
      var b0 = t0 + k * dur;
      for (i = 0; i < beats; i++) playClick(b0 + i * 60 / bpm, i ? 0 : 1);
      for (d in chart.lines) {
        if (!own(chart.lines, d)) continue;
        s = chart.lines[d][sb] || '';
        for (i = 0; i < s.length; i++) if (isHit(s.charAt(i))) playDrum(noteDrum(d, s.charAt(i)), b0 + i / s.length * dur);
      }
    }
  }
  function renderStyle() {
    var box = $('#styleGrid');
    box.innerHTML = '';
    songsIn('style').forEach(function (s) {
      var b = el('button', 'scard' + (DK.songs.chart === s && songsSrc === 'deck' ? ' sel' : ''));
      b.type = 'button';
      b.setAttribute('data-id', s.sid);
      b.appendChild(el('span', 'en', (s.g === '教学曲目' ? '入门' : '风格') + ' · ' + s.bpm + ' BPM · ' + chartBars(s) + ' 小节'));
      b.appendChild(el('span', 'et', s.name));
      b.appendChild(el('span', 'ed', s.desc));
      var best = S.best[s.id];
      if (best) b.appendChild(el('span', 'eb', '最好 ' + best + '%'));
      box.appendChild(b);
    });
  }
  function renderGroove() {
    var box = $('#grooveList');
    box.innerHTML = '';
    songsIn('groove').forEach(function (s) {
      var wrap = el('div', 'gblock');
      wrap.appendChild(el('h3', null, s.name));
      wrap.appendChild(el('p', 'note', s.desc));
      var grid = el('div', 'grid2');
      s.sections.forEach(function (x, i) {
        var b = el('button', 'ex' + (DK.songs.chart === s && DK.songs.sec === i && songsSrc === 'deck' ? ' sel' : ''));
        b.type = 'button';
        b.setAttribute('data-id', s.sid);
        b.setAttribute('data-sec', String(i));
        b.appendChild(el('span', 'en', s.bpm + ' BPM · 循环'));
        b.appendChild(el('span', 'et', x.name.replace(/^\d+\.\s*/, '').replace(/^过门 \d+：/, '')));
        b.appendChild(el('span', 'eb', x.tip));
        grid.appendChild(b);
      });
      wrap.appendChild(grid);
      box.appendChild(wrap);
    });
  }

  /* ============ 谱架：导入、保存、查看 ============ */
  var SAMPLE_SCORE = [
    '# 示例 · 周末排练',
    'bpm=96',
    'beats=4',
    '// 42 小节的示例：[段落 x2] 表示整段反复，% 表示和上一小节一样，间奏最后一小节是三连音（每拍 6 格）',
    '',
    '[前奏]',
    '和弦: C | G | Am | F',
    'CC: x--------------- | ---------------- | % | %',
    'HH: --x-x-x-x-x-x-x- | x-x-x-x-x-x-x-x- | % | x-x-x-x---------',
    'SD: ----x-------x--- | % | % | ----x---xxxx----',
    'S1: ---------------- | % | % | ------------xx--',
    'FT: ---------------- | % | % | --------------xx',
    'KD: x-------x-x----- | % | % | x---------------',
    '',
    '[主歌 x2]',
    '和弦: C | G | Am | F',
    'HH: x-x-x-x-x-x-x-x- | % | % | x-x-x-x-x-x-x-o-',
    'SD: ----x-------x--- | % | % | %',
    'KD: x-------x-x----- | % | % | x-------xx------',
    '',
    '[导歌]',
    '和弦: Dm | Em | F | G',
    'HH: x-x-x-x-x-x-x-x- | % | % | ----------------',
    'SD: ----x-------x--- | % | ----x-------x--x | x-x-x-x-xxxxxxxx',
    'KD: x---x---x---x--- | % | % | %',
    '',
    '[副歌 x2]',
    '和弦: F | G | Em | Am',
    'CC: x--------------- | ---------------- | % | %',
    'RD: --x-x-x-x-x-x-x- | x-x-x-x-x-x-x-x- | % | x-x-x-x---------',
    'SD: ----x-------x--- | % | % | ----x---x-xx----',
    'S2: ---------------- | % | % | ------------x-x-',
    'FT: ---------------- | % | % | -------------x-x',
    'KD: x-x-----x-x----- | % | % | x---------------',
    '',
    '[间奏]',
    '和弦: Am | F | C | G',
    'HH: x-x-x-x-x-x-x-x- | % | % | x-----x-----------------',
    'SD: --------x------- | % | % | ------x-----x-x-x-x-x-x-',
    'KD: x-----x---x----- | % | % | x-----------------------',
    '',
    '[主歌 2]',
    '和弦: C | G | Am | F',
    'HH: x-x-x-x-x-x-x-x- | % | % | x-x-x-x-x-x-x-o-',
    'SD: ----x--g-g--x--- | % | % | %',
    'KD: x-----x---x--x-- | % | % | x-----x---x-----',
    '',
    '[副歌 2 x2]',
    '和弦: F | G | Em | Am',
    'CC: x--------------- | ---------------- | % | %',
    'RD: --x-x-x-x-x-x-x- | x-x-x-x-x-x-x-x- | % | x-x-x-x---------',
    'SD: ----x-------x--- | % | % | ----x---x-xx----',
    'S2: ---------------- | % | % | ------------x-x-',
    'FT: ---------------- | % | % | -------------x-x',
    'KD: x-x-----x-x----- | % | % | x---------------',
    '',
    '[尾声]',
    '和弦: C | C',
    'CC: x--------------- | x---------------',
    'KD: x--------------- | x---------------'
  ].join('\n');

  var AI_PROMPT = [
    '你是一名专业的架子鼓扒谱员。请把我发给你的鼓谱图片，逐小节转写成下面这种「文本鼓谱」，我要把它导入练鼓 App。',
    '',
    '【输出要求】',
    '只输出一个代码块，代码块里是完整的文本鼓谱；代码块外面不要写任何解释。',
    '',
    '【整体格式】',
    '# 曲名（图片里没有就写：未命名鼓谱）',
    'bpm=速度（看谱上的 ♩=数字；没有标就写 80）',
    'beats=每小节拍数（4/4 写 4，3/4 写 3，6/8 写 6）',
    '',
    '[段落名]',
    '和弦: C | G | Am | F        ← 谱上有和弦标记才写这一行，一小节一个和弦',
    'HH: x-x-x-x-x-x-x-x- | x-x-x-x-x-x-x-x-',
    'SD: ----x-------x--- | ----x-------x---',
    'KD: x-------x-x----- | x-------x-x-----',
    '',
    '【鼓件代号】只用下面这些；谱里没出现的鼓不要写那一行。',
    'CC 吊镲（Crash）  RD 叮叮镲（Ride）  HH 踩镲（手打）  HP 踩镲踏板（左脚踩）',
    'S1 高音嗵鼓  S2 中音嗵鼓  FT 落地嗵鼓  SD 军鼓  KD 底鼓',
    '',
    '【五线谱位置对照】（常见鼓谱记法，从上往下）',
    '- 上加一线上的 × ：吊镲 CC',
    '- 五线谱顶线上方的 × ：踩镲 HH；顶线上的 × ：叮叮镲 RD',
    '- 第四间（顶线下面那一间）的实心符头：高嗵 S1；第四线：中嗵 S2',
    '- 第三间（正中间那一间）：军鼓 SD',
    '- 第二间：落地嗵 FT',
    '- 第一间（最下面那一间）：底鼓 KD',
    '- 五线谱下方的 × ：踩镲踏板 HP',
    '如果谱子开头有图例（legend）说明哪个位置是哪个鼓，以图例为准。',
    '',
    '【每小节怎么写】',
    '1. 4/4 拍每小节写 16 个字符：每拍 4 格，1 格 = 1 个十六分音符。3/4 拍每小节 12 格；6/8 拍每小节 12 格（每个八分音符 2 格，bpm 写八分音符的速度，比如 ♩.=60 就写 bpm=180）。',
    '2. 这一小节里只要出现三连音，这一小节的所有鼓都改成每拍 6 格（4/4 拍就是 24 格）：八分三连音占每拍的第 1、3、5 格，十六分三连音 6 格都占。其他小节仍然写 16 格。',
    '3. 符号：x = 打一下；- = 不打；o = 开镲（只用在 HH，符头上方有小圆圈）；g = 轻音（只用在 SD，括号里的军鼓）。重音记号、装饰音、闪音、滚奏的第一下都按 x 记。',
    '4. 一个音只记在它开始的那一格，后面的时值用 - 补满。一拍里常见写法：四分音符 x---，两个八分 x-x-，前八后十六 x-xx，前十六后八 xxx-，附点八分 + 十六分 x--x，四个十六分 xxxx，八分休止 + 八分 --x-。',
    '5. 小节之间用 | 分隔。长的段落按原谱的一行一组来写：每组 4 小节左右，组里把这一段用到的每个鼓各写一行；下一组再把这些鼓按同样的顺序各写一行，会自动接在上一组后面（见示例里的 [副歌]）。',
    '6. 每一组里所有鼓的小节数必须一样。某个鼓在这一组里一下都不打，也要写一行全是 - 的占位，不要省略这一行。同一个小节里，每个鼓的格数必须一样。',
    '',
    '【段落与反复】',
    '- 按谱上的段落标记分段（前奏 / 主歌 / 副歌 / Intro / Verse / Chorus / A / B……），写成 [段落名]；谱上没有段落标记，就按谱面的行分成 [第1行] [第2行]……',
    '- 整段反复（‖: … :‖ 或 ×2）：写成 [段落名 x2]，内容只写一遍。',
    '- 一小节反复记号（像 % 的斜线加两点）：那一小节写 %，表示和前一小节一样。',
    '- 第一、二房子（1. 2.）、D.S.、D.C.、Coda：请按实际演奏顺序把小节展开写出来，不要保留这些记号。',
    '',
    '【自检】',
    '写完逐段检查：每段里各行的小节数一样；每小节都是 16 格（三连音小节 24 格）；总小节数和原谱一致。看不清的地方用 - 填，并在代码块最后加注释行说明，例如：',
    '// 第 12 小节第 3 拍看不清，按休止处理',
    '',
    '【示例】',
    '# 示例',
    'bpm=90',
    'beats=4',
    '',
    '[前奏]',
    'CC: x--------------- | ----------------',
    'HH: --x-x-x-x-x-x-x- | x-x-x-x-x-x-x-o-',
    'SD: ----x-------x--- | ----x-------x---',
    'KD: x-------x-x----- | x-------x-x-----',
    '',
    '[主歌 x2]',
    'HH: x-x-x-x-x-x-x-x- | % | x-x-x-x-x-x-x-x- | x-x-x-x---------',
    'SD: ----x-------x--- | % | ----x-------x--- | ----x---xxxx----',
    'S1: ---------------- | % | ---------------- | ------------xx--',
    'FT: ---------------- | % | ---------------- | --------------xx',
    'KD: x-------x-x----- | % | x-------x-x----- | x---------------',
    '',
    '[副歌]',
    '// 8 小节分两组写：第一组是第 1–4 小节，第二组是第 5–8 小节；军鼓在第一组没有音，也照样写一行 - 占位',
    'CC: x--------------- | ---------------- | ---------------- | ----------------',
    'HH: --x-x-x-x-x-x-x- | x-x-x-x-x-x-x-x- | % | %',
    'SD: ---------------- | % | % | %',
    'KD: x-------x-x----- | % | % | %',
    'CC: ---------------- | ---------------- | ---------------- | ----------------',
    'HH: x-x-x-x-x-x-x-x- | % | % | x-x-x-x---------',
    'SD: ----x-------x--- | % | % | ----x---xxxx----',
    'KD: x-------x-x----- | % | % | x---------------',
    '',
    '现在开始转写我发的鼓谱。有多张图片就按顺序全部写进同一个代码块。'
  ].join('\n');

  var impEditing = '', delArm = '';
  function findShelf(id) {
    for (var i = 0; i < shelf.length; i++) if (shelf[i].id === id) return shelf[i];
    return null;
  }
  function shelfChart(it) {
    var r = parseScore(it.text);
    if (!r.chart) return null;
    r.chart.id = 'shelf:' + it.id;
    return r.chart;
  }
  function fmtDate(t) {
    var d = new Date(t || 0);
    if (!t || isNaN(d.getTime())) return '';
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  function renderShelf() {
    var box = $('#shelfList');
    if (!box) return;
    box.innerHTML = '';
    $('#shelfCount').textContent = shelf.length ? '共 ' + shelf.length + ' 首' : '';
    if (!shelf.length) {
      var e = el('div', 'card shempty');
      e.appendChild(el('h3', null, '谱架还是空的'));
      e.appendChild(el('p', 'note', '在下面贴一段文本鼓谱，或者点「填入示例」，先用一首 42 小节的示例试试。拍了鼓谱照片的话，先用右边的提示词让 AI 转成文本。'));
      box.appendChild(e);
      return;
    }
    shelf.slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); }).forEach(function (it) {
      var card = el('div', 'shcard' + (DK.shelf.ref === it.id && DK.shelf.chart ? ' sel' : ''));
      var main = el('button', 'shmain');
      main.type = 'button';
      main.setAttribute('data-act', 'open');
      main.setAttribute('data-id', it.id);
      main.appendChild(el('b', null, it.name));
      main.appendChild(el('span', null, it.bars + ' 小节 · ' + it.bpm + ' BPM' + (it.secs > 1 ? ' · ' + it.secs + ' 段' : '')));
      var best = S.best['shelf:' + it.id];
      main.appendChild(el('small', null, (fmtDate(it.at) ? '保存于 ' + fmtDate(it.at) : '') + (best ? ' · 最好 ' + best + '%' : '')));
      card.appendChild(main);
      var acts = el('div', 'shacts');
      [['open', '练习'], ['edit', '改文本'], ['copy', '复制文本'], ['del', delArm === it.id ? '确认删除？' : '删除']].forEach(function (a) {
        var b = el('button', 'mini' + (a[0] === 'del' ? ' danger' : '') + (a[0] === 'del' && delArm === it.id ? ' armed' : ''), a[1]);
        b.type = 'button';
        b.setAttribute('data-act', a[0]);
        b.setAttribute('data-id', it.id);
        acts.appendChild(b);
      });
      card.appendChild(acts);
      box.appendChild(card);
    });
  }
  function openShelf(it, scroll) {
    var c = shelfChart(it);
    if (!c) { toast('这首谱解析不出来，点「改文本」看看'); return; }
    D = DK.shelf;
    loadDeck(c, { ref: it.id });
    S.lastShelf = it.id;
    saveSettings();
    renderShelf();
    if (scroll) scrollStage();
  }
  function updateImpMode() {
    var it = findShelf(impEditing);
    if (!it) impEditing = '';
    $('#impSave').textContent = impEditing ? '保存修改' : '保存到谱架';
    $('#impEditing').hidden = !impEditing;
    $('#impEditingName').textContent = it ? it.name : '';
  }
  function renderReport(r) {
    var box = $('#impReport');
    box.innerHTML = '';
    if (r.errors.length) {
      var e = el('div', 'rep err');
      e.appendChild(el('b', null, '还不能导入'));
      r.errors.forEach(function (x) { e.appendChild(el('p', null, x)); });
      box.appendChild(e);
      return;
    }
    var ch = r.chart, nb = chartBars(ch), used = [];
    TEXT_ORDER.forEach(function (d) { if (ch.lines[d]) used.push(DR[d].s); });
    var ok = el('div', 'rep ok');
    ok.appendChild(el('b', null, '认出来了：《' + ch.name + '》'));
    ok.appendChild(el('p', null, ch.bpm + ' BPM · 每小节 ' + ch.beats + ' 拍 · 共 ' + nb + ' 小节 · 用到 ' + used.join('、') + (ch.chords ? ' · 带和弦伴奏' : '')));
    if (ch.sections.length > 1) {
      ok.appendChild(el('p', null, '段落：' + ch.sections.map(function (x) { return x.name + '（' + (x.from + 1) + (x.to > x.from ? '–' + (x.to + 1) : '') + '）'; }).join(' · ')));
    }
    var go = el('button', 'btn go sm', '已装进上面的练习台，去试听 ↑');
    go.type = 'button';
    go.setAttribute('data-act', 'go');
    ok.appendChild(go);
    box.appendChild(ok);
    if (r.notes && r.notes.length) {
      var nb2 = el('div', 'rep note2');
      nb2.appendChild(el('b', null, '谱里的备注（// 开头的行）'));
      var ul2 = el('ul');
      r.notes.forEach(function (x) { ul2.appendChild(el('li', null, x)); });
      nb2.appendChild(ul2);
      box.appendChild(nb2);
    }
    if (r.warnings.length) {
      var w = el('div', 'rep warn');
      w.appendChild(el('b', null, '有 ' + r.warnings.length + ' 处自动修正，建议对照原谱看一眼'));
      var ul = el('ul');
      r.warnings.forEach(function (x) { ul.appendChild(el('li', null, x)); });
      w.appendChild(ul);
      box.appendChild(w);
    }
  }
  function impCheck() {
    var r = parseScore($('#impText').value);
    renderReport(r);
    if (r.chart) {
      var it = findShelf(impEditing);
      r.chart.id = it ? 'shelf:' + it.id : 'draft';
      D = DK.shelf;
      loadDeck(r.chart, { ref: it ? it.id : '' });
      renderShelf();
    }
    return r;
  }
  function impSave() {
    var txt = $('#impText').value.replace(/^\s+|\s+$/g, '');
    var r = parseScore(txt);
    renderReport(r);
    if (!r.chart) { toast('还不能保存：' + (r.errors[0] || '没认出鼓谱')); return; }
    var ch = r.chart, it = findShelf(impEditing), i;
    if (!it) {
      for (i = 0; i < shelf.length; i++) {
        if (shelf[i].text === txt) { toast('谱架里已经有这首了'); openShelf(shelf[i], false); return; }
      }
      if (shelf.length >= 80) { toast('谱架最多放 80 首，先删掉几首再存'); return; }
      it = { id: 's' + new Date().getTime().toString(36) };
      shelf.push(it);
    }
    it.name = ch.name;
    it.text = txt;
    it.bars = chartBars(ch);
    it.bpm = ch.bpm;
    it.secs = ch.sections.length;
    it.at = new Date().getTime();
    var ok = saveShelf();
    impEditing = '';
    updateImpMode();
    openShelf(it, false);
    toast(ok ? '已保存到谱架：' + it.name : '已放进谱架（当前环境不能长期保存，关掉页面就没了）');
  }
  function copyText(txt, okMsg) {
    function fallback() {
      var t = document.createElement('textarea');
      t.value = txt;
      t.setAttribute('readonly', '');
      t.style.position = 'fixed';
      t.style.top = '0';
      t.style.opacity = '0';
      document.body.appendChild(t);
      t.focus();
      t.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(t);
      toast(ok ? okMsg : '没能自动复制，请长按文本框全选后复制');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { toast(okMsg); }, fallback);
    } else {
      fallback();
    }
  }

  /* ============ 节拍器 ============ */
  var M = { run: false, bpm: 100, beats: 4, sub: 'q', acc: true, q: [], lit: -1, timer: null };
  function tname(b) {
    if (b < 60) return '慢板 Largo';
    if (b < 76) return '柔板 Adagio';
    if (b < 108) return '行板 Andante';
    if (b < 120) return '中板 Moderato';
    if (b < 156) return '快板 Allegro';
    if (b < 176) return '活泼 Vivace';
    return '急板 Presto';
  }
  function setBpm(v) {
    var n = Math.round(Number(v));
    if (!isFinite(n)) n = 100;
    if (n < 30) n = 30;
    if (n > 260) n = 260;
    M.bpm = n;
    $('#mBpm').textContent = String(n);
    $('#mRange').value = String(n);
    $('#mName').textContent = tname(n);
    var wt = $('#wt');
    if (wt) wt.setAttribute('y', String(58 + (n - 30) / 230 * 130));
    S.mbpm = n;
    saveSettings();
  }
  function readM() {
    M.beats = Number($('#mBeats').value) || 4;
    M.sub = $('#mSub').value;
    M.acc = $('#mAcc').checked;
    M.tr = $('#mTr').checked;
    M.trE = Math.max(1, Number($('#mTrE').value) || 4);
    M.trS = Math.max(1, Number($('#mTrS').value) || 5);
    M.trM = Number($('#mTrM').value) || 160;
    M.gap = $('#mGap').checked;
    M.gp = Math.max(1, Number($('#mGp').value) || 3);
    M.gm = Math.max(1, Number($('#mGm').value) || 1);
    if (M.b >= M.beats) M.b = 0;
    var box = $('#lights');
    box.innerHTML = '';
    for (var i = 0; i < M.beats; i++) box.appendChild(document.createElement('i'));
  }
  function startMetro() {
    if (!initAudio()) return;
    stopGame(false);
    readM();
    M.run = true;
    M.nt = ac.currentTime + 0.1;
    M.b = 0; M.bar = 0; M.k = 0; M.q = []; M.lit = -1;
    clearInterval(M.timer);
    M.timer = setInterval(mSched, 25);
    mSched();
    $('#mGo').textContent = '停止';
    $('#mGo').classList.add('on');
  }
  function stopMetro() {
    if (!M.run) return;
    M.run = false;
    clearInterval(M.timer);
    $('#mGo').textContent = '开始';
    $('#mGo').classList.remove('on');
    $$('#lights i').forEach(function (i) { i.className = ''; });
    $('#mStat').textContent = '';
  }
  function mSched() {
    if (!M.run || !ac) return;
    while (M.nt < ac.currentTime + 0.12) {
      var spb = 60 / M.bpm;
      var mute = M.gap && (M.bar % (M.gp + M.gm)) >= M.gp;
      if (!mute) {
        playClick(M.nt, (M.b === 0 && M.acc) ? 2 : 1);
        PAT[M.sub].on.forEach(function (o) { if (o > 0) playClick(M.nt + o * spb, 0); });
      }
      M.q.push({ t: M.nt, b: M.b, k: M.k, bar: M.bar, mute: mute, spb: spb });
      if (M.q.length > 12) M.q.shift();
      M.nt += spb;
      M.k++;
      M.b++;
      if (M.b >= M.beats) {
        M.b = 0;
        M.bar++;
        if (M.tr && M.bar % M.trE === 0 && M.bpm < M.trM) setBpm(Math.min(M.trM, M.bpm + M.trS));
      }
    }
  }
  function drawMetro() {
    var ang = 0;
    if (M.run && ac) {
      var nowT = aNow(), e = null, i;
      for (i = 0; i < M.q.length; i++) if (M.q[i].t <= nowT) e = M.q[i];
      if (e) {
        if (!RM) ang = 24 * Math.cos(Math.PI * (e.k + (nowT - e.t) / e.spb));
        if (M.lit !== e.k) {
          M.lit = e.k;
          var ls = $$('#lights i');
          ls.forEach(function (d, idx) {
            d.className = idx === e.b ? (e.mute ? '' : (idx === 0 && M.acc ? 'acc' : 'on')) : '';
          });
          $('#mStat').textContent = e.mute
            ? '静音中，心里继续数！'
            : ('第 ' + (e.bar + 1) + ' 小节 · 第 ' + (e.b + 1) + ' 拍');
        }
      }
    }
    var arm = $('#mtArm');
    if (arm) arm.setAttribute('transform', 'rotate(' + ang.toFixed(2) + ' 120 246)');
  }

  /* ============ 标签页 ============ */
  var tab = 'levels';
  var TABS = ['kit', 'levels', 'songs', 'shelf', 'mine', 'metro', 'band', 'help'];
  var TAB_ALIAS = { course: 'songs', pop: 'songs', import: 'shelf', setup: 'help' };
  function playTab() { return tab === 'levels' || tab === 'songs' || tab === 'shelf' || tab === 'mine'; }
  function show(t) {
    t = TAB_ALIAS[t] || t;
    if (!has(TABS, t)) t = 'levels';
    if (t !== tab) { stopGame(false); stopMetro(); }
    tab = t;
    $$('nav.tabs button').forEach(function (b) {
      b.setAttribute('aria-selected', String(b.getAttribute('data-tab') === t));
    });
    TABS.forEach(function (k) {
      var p = $('#p-' + k);
      if (p) p.hidden = (k !== t);
    });
    $('#stage').hidden = (t === 'kit' || t === 'metro' || t === 'help' || t === 'band');
    /* 房间页由 room.js 接管：切换时暂停鼓点并让它接管键盘 */
    window.__bandActive = (t === 'band');
    if (t === 'band') { stopGame(false); stopMetro(); }
    if (typeof window.__syncBand === 'function') window.__syncBand(t === 'band');
    if (t === 'kit') setDefaultKitName();
    if (t === 'levels' && !G.run) selectLevelPreview();
    if (t === 'songs') {
      D = DK.songs;
      renderSongs();
      if (songsSrc === 'course') { updateDeckVis(); var it = courseList()[crsSel]; previewChart(it.chart, 0); $('#hMode').textContent = it.chart.name; $('#hBpm').textContent = it.chart.bpm; resetHud(); }
      else if (!D.chart) { var s0 = songById(S.lastSong) || songsIn('pop')[0]; if (s0) useSong(s0, {}); }
      else { updateDeckVis(); renderDeck(); previewDeck(); }
    }
    if (t === 'shelf') {
      D = DK.shelf;
      renderShelf();
      updateImpMode();
      if (!D.chart) {
        var last = findShelf(S.lastShelf) || shelf.slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); })[0];
        if (last) openShelf(last, false);
        else { updateDeckVis(); G.chart = null; clearNota(); $('#hMode').textContent = '先在下面导入一首鼓谱'; $('#notaBar').textContent = ''; resetHud(); }
      } else { updateDeckVis(); renderDeck(); previewDeck(); }
    }
    if (t === 'mine') {
      renderEditor();
      $('#edCode').value = chartToText(edit);
      previewChart(edit, editBar);
      $('#hMode').textContent = edit.name;
      $('#hBpm').textContent = edit.bpm;
      resetHud();
    }
    updateDeckVis();
    if (window.history && history.replaceState) {
      try { history.replaceState(null, '', '#' + t); } catch (e) { /* file:// 下可能不允许 */ }
    }
  }

  /* ============ 输入 ============ */
  function startCurrent() {
    if (tab === 'songs') {
      if (songsSrc === 'course') {
        var it = courseList()[crsSel];
        previewChart(it.chart, 0);
        startChart(it.chart, { mode: 'course', id: it.id });
        return;
      }
      deckStart();
      return;
    }
    if (tab === 'shelf') { deckStart(); return; }
    if (tab === 'mine') {
      startChart(JSON.parse(JSON.stringify(edit)), { mode: 'mine' });
      return;
    }
    startChart(levelChart(selLv), { mode: 'level', lv: selLv });
  }

  /* ============ 屏幕常亮（可选能力） ============ */
  var keepTimer = null;
  function keepOn(on) {
    var mt = mini();
    if (!mt || typeof mt.setKeepScreenOn !== 'function') return;
    if (on) {
      try { mt.setKeepScreenOn({ keepScreenOn: true, fail: function () {} }); } catch (e) {}
    } else {
      clearTimeout(keepTimer);
      keepTimer = setTimeout(function () {
        try { mt.setKeepScreenOn({ keepScreenOn: false, fail: function () {} }); } catch (e) {}
      }, 400);
    }
  }

  /* ============ 校准 ============ */
  var CAL = { run: false, taps: [], clicks: [] };
  function updOff() {
    $('#off').value = String(S.off);
    $('#offV').textContent = String(S.off);
    $('#offHint').textContent = S.off ? ('延迟补偿 ' + S.off + ' ms') : '';
  }
  function calTap() {
    if (!CAL.run) return;
    CAL.taps.push(aNow());
    $('#calMsg').textContent = '已敲 ' + CAL.taps.length + ' 下';
  }
  function calEnd() {
    CAL.run = false;
    var ds = [];
    CAL.taps.forEach(function (t) {
      var bd = 9;
      CAL.clicks.forEach(function (c, i) { if (i >= 4 && Math.abs(t - c) < Math.abs(bd)) bd = t - c; });
      if (Math.abs(bd) < 0.25) ds.push(bd);
    });
    ds.sort(function (a, b) { return a - b; });
    if (ds.length < 6) { $('#calMsg').textContent = '有效敲击太少，请再试一次。'; return; }
    S.off = Math.round(ds[Math.floor(ds.length / 2)] * 1000);
    saveSettings();
    updOff();
    $('#calMsg').textContent = '完成：你的敲击平均' + (S.off >= 0 ? '晚' : '早') + ' ' + Math.abs(S.off) + ' ms，已自动补偿。';
  }

  /* ============ 鼓位页 ============ */
  function staffMini(drum) {
    var w = 86, h = 62;
    var s = sv('svg', { viewBox: '0 0 ' + w + ' ' + h, width: w, height: h, 'aria-hidden': 'true' });
    for (var i = 0; i < 5; i++) s.appendChild(sv('line', { x1: 6, y1: 20 + i * 7, x2: w - 6, y2: 20 + i * 7, stroke: 'currentColor', 'stroke-width': 1, opacity: 0.55 }));
    var y = 20 + DR[drum].staff * 7 / 4;
    var isCym = has(['CC', 'RD', 'HH', 'HO', 'HP'], drum);
    if (isCym) {
      var g = sv('g', { stroke: 'currentColor', 'stroke-width': 1.8 });
      var x0 = w / 2, r = 4;
      g.appendChild(sv('line', { x1: x0 - r, y1: y - r, x2: x0 + r, y2: y + r }));
      g.appendChild(sv('line', { x1: x0 - r, y1: y + r, x2: x0 + r, y2: y - r }));
      s.appendChild(g);
    } else {
      s.appendChild(sv('ellipse', { cx: w / 2, cy: y, rx: 4.4, ry: 3.4, fill: 'currentColor', transform: 'rotate(-20 ' + (w / 2) + ' ' + y + ')' }));
    }
    if (drum === 'GH') s.appendChild(sv('circle', { cx: w / 2, cy: y, r: 7, fill: 'none', stroke: 'currentColor', 'stroke-width': 1 }));
    if (drum === 'HO') s.appendChild(sv('circle', { cx: w / 2, cy: y - 9, r: 2.2, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4 }));
    return s;
  }
  function buildLegend() {
    var box = $('#legend');
    if (!box) return;
    box.innerHTML = '';
    var list = KITORDER.concat(['HO', 'GH']);
    list.forEach(function (d) {
      var row = el('div', 'lrow');
      var miniBox = el('div');
      miniBox.appendChild(staffMini(d));
      var mid = el('div');
      mid.appendChild(el('div', 'nm', DR[d].n));
      mid.appendChild(document.createElement('br'));
      mid.appendChild(el('span', 'ds', DR[d].hand + ' · ' + DR[d].t));
      var kb = el('span', 'kb', DR[d].kb);
      row.appendChild(miniBox);
      row.appendChild(mid);
      row.appendChild(kb);
      row.addEventListener('pointerdown', function () {
        playDrum(d);
        kitFlash(d);
        $('#kitName').textContent = DR[d].n + ' · ' + DR[d].hand;
      });
      box.appendChild(row);
    });
  }
  function setDefaultKitName() {
    var n = $('#kitName');
    if (n && (n.textContent === '—' || !n.textContent)) n.textContent = '点一面鼓试试';
  }
  var quizTarget = null;
  function quizCheck(drum) {
    if (!quizTarget) {
      playDrum(drum);
      $('#quizMsg').textContent = '先点「出一道题」';
      return;
    }
    if (CANON[drum] === CANON[quizTarget]) {
      $('#quizMsg').textContent = '对了，就是这面 ' + DR[quizTarget].n + '。再来一题？';
      playDrum(quizTarget);
      kitFlash(quizTarget);
      quizTarget = null;
    } else {
      $('#quizMsg').textContent = '这是' + DR[drum].n + '，再找找 ' + DR[quizTarget].n + '（' + DR[quizTarget].hand + '）';
      playDrum(drum);
      kitFlash(drum);
    }
  }

  /* ============ 事件绑定 ============ */
  function bind() {
    $$('nav.tabs button').forEach(function (b) {
      b.addEventListener('click', function () { show(b.getAttribute('data-tab')); });
    });

    $('#lvGrid').addEventListener('click', function (e) {
      var node = e.target, b = null;
      while (node && node !== this) {
        if (node.getAttribute && node.getAttribute('data-i') && node.classList.contains('ex')) { b = node; break; }
        node = node.parentNode;
      }
      if (!b || b.disabled) return;
      stopGame(false);
      selLv = Number(b.getAttribute('data-i'));
      renderLevels();
      selectLevelPreview();
    });

    $('#crsA').addEventListener('click', function () { crsMode = 'A'; crsSel = 0; renderCourse(); });
    $('#crsB').addEventListener('click', function () { crsMode = 'B'; crsSel = 0; renderCourse(); });

    $('#crsGrid').addEventListener('click', function (e) {
      var node = e.target, b = null;
      while (node && node !== this) {
        if (node.getAttribute && node.getAttribute('data-i') && node.classList.contains('ex')) { b = node; break; }
        node = node.parentNode;
      }
      if (!b) return;
      stopGame(false);
      crsSel = Number(b.getAttribute('data-i'));
      songsSrc = 'course';
      updateDeckVis();
      renderCourse();
      var it = courseList()[crsSel];
      previewChart(it.chart, 0);
      scrollStage();
      startChart(it.chart, { mode: 'course', id: it.id });
    });

    /* 练习台 */
    function closestAttr(node, attr, stop) {
      while (node && node !== stop) {
        if (node.getAttribute && node.getAttribute(attr) !== null) return node;
        node = node.parentNode;
      }
      return null;
    }
    $('#dkMap').addEventListener('click', function (e) {
      var b = closestAttr(e.target, 'data-s', this);
      if (!b || !D.chart) return;
      var i = Number(b.getAttribute('data-s')), sec = D.chart.sections[i];
      if (i < 0 || !sec) { setRange(0, chartBars(D.chart) - 1); return; }
      D.loop = true;
      setRange(sec.from, sec.to);
      toast('已选「' + sec.name + '」，按开始循环练这一段');
    });
    $('#dkFrom').addEventListener('change', function () { setRange(Number(this.value) - 1, Math.max(D.to, Number(this.value) - 1)); });
    $('#dkTo').addEventListener('change', function () { setRange(D.from, Number(this.value) - 1); });
    function setDeckBpm(v) {
      if (!D.chart) return;
      D.bpm = clampBpm(v, D.chart.bpm);
      syncDeckBpm(true);
      if (G.run && G.mode === 'deck') { G.bpm = D.bpm; if (G.climb) G.target = Math.max(D.chart.bpm, D.bpm); }
    }
    $('#dkBpm').addEventListener('change', function () { setDeckBpm(this.value); });
    $('#dkRange').addEventListener('input', function () { setDeckBpm(this.value); });
    $('#dkMinus').addEventListener('click', function () { setDeckBpm(D.bpm - 5); });
    $('#dkPlus').addEventListener('click', function () { setDeckBpm(D.bpm + 5); });
    $('#dkPcts').addEventListener('click', function (e) {
      var b = closestAttr(e.target, 'data-f', this);
      if (b && D.chart) setDeckBpm(Math.round(D.chart.bpm * Number(b.getAttribute('data-f'))));
    });
    $('#dkPart').addEventListener('change', function () { stopGame(false); D.part = Number(this.value) || 0; renderScore(); });
    $('#dkMode').addEventListener('click', function (e) {
      var b = closestAttr(e.target, 'data-m', this);
      if (!b) return;
      stopGame(false);
      D.listen = b.getAttribute('data-m') === 'listen';
      renderDeck();
    });
    $('#dkLoop').addEventListener('change', function () { D.loop = this.checked; if (G.run && G.mode === 'deck') G.loop = D.loop; });
    $('#dkClimb').addEventListener('change', function () {
      D.climb = this.checked;
      if (D.climb && !D.loop) { D.loop = true; $('#dkLoop').checked = true; }
      if (D.climb && D.chart && D.bpm >= D.chart.bpm) toast('已经是原速了，先把速度调慢，每遍才会往上加');
      if (G.run && G.mode === 'deck') { G.climb = D.climb; G.loop = D.loop; }
    });
    $('#dkStep').addEventListener('change', function () { D.step = clampi(this.value, 1, 20); this.value = String(D.step); if (G.run && G.mode === 'deck') G.step = D.step; });
    $('#dkBack').addEventListener('change', function () {
      S.back = this.checked;
      saveSettings();
      if (G.run && G.mode === 'deck') { if (S.back) { backOn(!!G.chart.chords); G.hb = G.bars.length; } else backOff(); }
    });
    $('#score').addEventListener('click', function (e) {
      var b = closestAttr(e.target, 'data-b', this);
      if (!b || !D.chart) return;
      var sb = Number(b.getAttribute('data-b'));
      if (e.shiftKey && sb >= D.from) setRange(D.from, sb);
      else setRange(sb, sb <= D.to ? D.to : chartBars(D.chart) - 1);
      toast('从第 ' + (sb + 1) + ' 小节开始，按开始或回车');
    });
    if (window.ResizeObserver) {
      new ResizeObserver(function () {
        var box = $('#score');
        if (box && deckVisible() && String(Math.floor(box.clientWidth) - 2) !== box.getAttribute('data-w')) renderScore();
      }).observe($('#score'));
    }

    /* 曲库 */
    $('#sgTabs').addEventListener('click', function (e) {
      var b = closestAttr(e.target, 'data-g', this);
      if (!b) return;
      sgGrp = b.getAttribute('data-g');
      renderSongs();
    });
    $('#popShelf').addEventListener('click', function (e) {
      var b = closestAttr(e.target, 'data-id', this);
      if (!b) return;
      popSel = songById(b.getAttribute('data-id'));
      useSong(popSel, {});
      renderPop();
    });
    $('#popD').addEventListener('click', function (e) {
      var b = closestAttr(e.target, 'data-plan', this) || closestAttr(e.target, 'data-hear', this) || closestAttr(e.target, 'data-drill', this);
      if (!b || !popSel) return;
      if (b.getAttribute('data-plan') !== null) { goPlan(popSel, PLAN[Number(b.getAttribute('data-plan'))][2], true); return; }
      var bar = Number(b.getAttribute('data-hear') !== null ? b.getAttribute('data-hear') : b.getAttribute('data-drill'));
      if (b.getAttribute('data-hear') !== null) { hearBar(popSel, bar, popSel.bpm); return; }
      useSong(popSel, { from: bar, to: bar, loop: true });
      scrollStage();
      deckStart();
    });
    $('#styleGrid').addEventListener('click', function (e) {
      var b = closestAttr(e.target, 'data-id', this);
      if (!b) return;
      useSong(songById(b.getAttribute('data-id')), {});
      renderStyle();
      scrollStage();
    });
    $('#grooveList').addEventListener('click', function (e) {
      var b = closestAttr(e.target, 'data-sec', this);
      if (!b) return;
      useSong(songById(b.getAttribute('data-id')), { sec: Number(b.getAttribute('data-sec')), loop: true });
      renderGroove();
      scrollStage();
      deckStart();
    });

    /* 谱架 */
    $('#shelfList').addEventListener('click', function (e) {
      var b = closestAttr(e.target, 'data-act', this);
      if (!b) return;
      var it = findShelf(b.getAttribute('data-id')), act = b.getAttribute('data-act');
      if (!it) return;
      if (act !== 'del' && delArm) { delArm = ''; renderShelf(); }
      if (act === 'open') { openShelf(it, true); return; }
      if (act === 'edit') {
        $('#impText').value = it.text;
        impEditing = it.id;
        updateImpMode();
        impCheck();
        var card = $('#impCard');
        if (card && card.scrollIntoView) card.scrollIntoView(true);
        return;
      }
      if (act === 'copy') { copyText(it.text, '已复制「' + it.name + '」的文本谱'); return; }
      if (act === 'del') {
        if (delArm !== it.id) {
          delArm = it.id;
          renderShelf();
          setTimeout(function () { if (delArm === it.id) { delArm = ''; renderShelf(); } }, 3000);
          return;
        }
        delArm = '';
        shelf = shelf.filter(function (x) { return x.id !== it.id; });
        saveShelf();
        if (impEditing === it.id) { impEditing = ''; updateImpMode(); }
        if (DK.shelf.ref === it.id) { stopGame(false); DK.shelf = newDeck(); if (tab === 'shelf') { D = DK.shelf; G.chart = null; clearNota(); $('#hMode').textContent = '先在下面导入一首鼓谱'; } }
        updateDeckVis();
        renderShelf();
        toast('已删除「' + it.name + '」');
      }
    });
    $('#impCheck').addEventListener('click', function () { impCheck(); });
    $('#impSave').addEventListener('click', impSave);
    $('#impSample').addEventListener('click', function () {
      $('#impText').value = SAMPLE_SCORE;
      impEditing = '';
      updateImpMode();
      impCheck();
    });
    $('#impClear').addEventListener('click', function () {
      $('#impText').value = '';
      $('#impReport').innerHTML = '';
      impEditing = '';
      updateImpMode();
    });
    $('#impCancel').addEventListener('click', function () { impEditing = ''; updateImpMode(); toast('已取消修改，现在保存会存成新的一首'); });
    $('#impReport').addEventListener('click', function (e) {
      if (closestAttr(e.target, 'data-act', this)) scrollStage();
    });
    $('#aiCopy').addEventListener('click', function () { copyText(AI_PROMPT, '提示词已复制，去 AI 助手里粘贴，再附上鼓谱照片'); });

    $('#edGrid').addEventListener('click', function (e) {
      var node = e.target, b = null;
      while (node && node !== this) {
        if (node.getAttribute && node.getAttribute('data-i') && node.classList.contains('edcell')) { b = node; break; }
        node = node.parentNode;
      }
      if (!b) return;
      var d = b.getAttribute('data-d'), i = Number(b.getAttribute('data-i'));
      var cur = cellChar(edit, d, editBar, i);
      var next = 'x';
      if (cur === 'x') {
        if (d === 'HH') next = 'o';
        else if (d === 'SD') next = 'g';
        else next = '-';
      } else if (cur === 'o' || cur === 'g') next = '-';
      setCell(edit, d, editBar, i, next);
      if (next !== '-' && S.guide) playDrum(next === 'o' ? 'HO' : (next === 'g' ? 'GH' : d));
      renderEditor();
    });

    ['edName', 'edBpm', 'edBeats'].forEach(function (id) {
      $('#' + id).addEventListener('change', function () {
        if (id === 'edName') edit.name = $('#edName').value.replace(/^\s+|\s+$/g, '') || '未命名';
        if (id === 'edBpm') edit.bpm = clampBpm($('#edBpm').value, 80);
        if (id === 'edBeats') edit.beats = Number($('#edBeats').value) || 4;
        renderEditor();
      });
    });

    $('#edCpc').addEventListener('change', function () {
      var nextCpc = Number($('#edCpc').value);
      if (nextCpc === edit.cpc) return;
      var ratio = nextCpc / edit.cpc;
      var out = {}, d;
      for (d in edit.lines) {
        if (!Object.prototype.hasOwnProperty.call(edit.lines, d)) continue;
        out[d] = edit.lines[d].map(function (s) {
          var r = '';
          for (var i = 0; i < nextCpc; i++) {
            var src = Math.min(edit.cpc - 1, Math.round(i / ratio));
            r += s.charAt(src) || '-';
          }
          return r;
        });
      }
      edit.cpc = nextCpc;
      edit.lines = out;
      editBar = 0;
      renderEditor();
      toast('已换成每拍 ' + (nextCpc === 24 ? 6 : 4) + ' 格');
    });

    $('#edPrev').addEventListener('click', function () { editBar = Math.max(0, editBar - 1); renderEditor(); });
    $('#edNext').addEventListener('click', function () { editBar = Math.min(chartBars(edit) - 1, editBar + 1); renderEditor(); });
    $('#edAddBar').addEventListener('click', function () {
      var n = chartBars(edit) + 1, d;
      for (d in edit.lines) {
        if (!Object.prototype.hasOwnProperty.call(edit.lines, d)) continue;
        while (edit.lines[d].length < n) edit.lines[d].push(new Array(edit.cpc + 1).join('-'));
      }
      editBar = n - 1;
      renderEditor();
    });
    $('#edDupBar').addEventListener('click', function () {
      var d;
      for (d in edit.lines) {
        if (!Object.prototype.hasOwnProperty.call(edit.lines, d)) continue;
        edit.lines[d].push(edit.lines[d][editBar] || new Array(edit.cpc + 1).join('-'));
      }
      editBar = chartBars(edit) - 1;
      renderEditor();
    });
    $('#edDelBar').addEventListener('click', function () {
      if (chartBars(edit) <= 1) { toast('至少要留一小节'); return; }
      for (var d in edit.lines) {
        if (Object.prototype.hasOwnProperty.call(edit.lines, d)) edit.lines[d].splice(editBar, 1);
      }
      editBar = Math.max(0, editBar - 1);
      renderEditor();
    });
    $('#edClearBar').addEventListener('click', function () {
      for (var d in edit.lines) {
        if (Object.prototype.hasOwnProperty.call(edit.lines, d)) edit.lines[d][editBar] = new Array(edit.cpc + 1).join('-');
      }
      renderEditor();
    });

    $('#edPlay').addEventListener('click', function () {
      if (G.run) { stopGame(true, true); return; }
      previewChart(edit);
      startChart(JSON.parse(JSON.stringify(edit)), { mode: 'mine' });
    });

    $('#edSave').addEventListener('click', function () {
      var txt = chartToText(edit), it = null, i;
      for (i = 0; i < shelf.length; i++) if (shelf[i].name === edit.name && shelf[i].fromEditor) it = shelf[i];
      if (!it) {
        if (shelf.length >= 80) { toast('谱架最多放 80 首，先删掉几首再存'); return; }
        it = { id: 's' + new Date().getTime().toString(36), fromEditor: true };
        shelf.push(it);
      }
      it.name = edit.name;
      it.text = txt;
      it.bars = chartBars(edit);
      it.bpm = edit.bpm;
      it.secs = 1;
      it.at = new Date().getTime();
      var ok = saveShelf();
      $('#edCode').value = txt;
      toast((ok ? '已保存到「我的谱架」：' : '已放进谱架（当前环境不能长期保存）：') + edit.name);
    });

    $('#edAnalyze').addEventListener('click', function () {
      var list = analyzeChart(edit);
      var box = $('#edAdv');
      box.innerHTML = '';
      list.forEach(function (a) {
        var d = el('div', 'advitem');
        d.appendChild(el('b', null, a.t));
        d.appendChild(document.createTextNode(a.d));
        box.appendChild(d);
      });
    });

    $('#edPolish').addEventListener('click', function () {
      editBackup = JSON.parse(JSON.stringify(edit));
      var before = analyzeChart(edit);
      var done = [];
      before.forEach(function (a) {
        if (!a.fix) return;
        var r = applyFix(edit, a.fix);
        if (r) done.push(r);
      });
      renderEditor();
      var box = $('#edAdv');
      box.innerHTML = '';
      var d = el('div', 'advitem');
      if (!done.length) {
        d.appendChild(el('b', null, '没有需要动的地方'));
        d.appendChild(document.createTextNode('这段谱的结构已经比较完整。想更新鲜，可以手动在第 2 遍加开镲或改末小节过门。'));
      } else {
        d.appendChild(el('b', null, '已按建议润色 ' + done.length + ' 处'));
        d.appendChild(document.createTextNode(done.join('；') + '。不满意点「撤销润色」回到原样。'));
      }
      box.appendChild(d);
    });

    $('#edUndo').addEventListener('click', function () {
      if (!editBackup) { toast('没有可撤销的润色'); return; }
      edit = JSON.parse(JSON.stringify(editBackup));
      editBackup = null;
      if (editBar > chartBars(edit) - 1) editBar = chartBars(edit) - 1;
      renderEditor();
      toast('已撤销润色');
    });

    $('#edCodeFrom').addEventListener('click', function () {
      $('#edCode').value = chartToText(edit);
      toast('已生成文本谱，可长按全选复制');
    });
    $('#edCodeLoad').addEventListener('click', function () {
      var txt = $('#edCode').value.replace(/^\s+|\s+$/g, '');
      if (!txt) { toast('文本框是空的'); return; }
      var r = parseScore(txt), next = r.chart;
      if (!next) { toast(r.errors[0] || '没认出音符，检查一下格式'); return; }
      var L = uniformLen(next);
      if (L !== 16 && L !== 24) { toast('这段谱的小节格数不统一，网格编辑器改不了；整首谱请到「我的谱架」导入'); return; }
      if (chartBars(next) > 64) { toast('超过 64 小节了，整首谱请到「我的谱架」导入'); return; }
      next.cpc = L;
      delete next.sections;
      delete next.chords;
      edit = next;
      editBar = 0;
      editBackup = null;
      renderEditor();
      previewChart(edit);
      toast('已导入：' + edit.name);
    });

    /* 节拍器 */
    $('#mGo').addEventListener('click', function () { if (M.run) stopMetro(); else startMetro(); });
    $$('#p-metro .rnd').forEach(function (b) {
      b.addEventListener('click', function () { setBpm(M.bpm + Number(b.getAttribute('data-d'))); });
    });
    $('#mRange').addEventListener('input', function (e) { setBpm(Number(e.target.value)); });
    var taps = [];
    $('#mTap').addEventListener('pointerdown', function () {
      if (!initAudio()) return;
      playClick(ac.currentTime, 1);
      var t = now();
      if (taps.length && t - taps[taps.length - 1] > 2000) taps = [];
      taps.push(t);
      if (taps.length > 6) taps.shift();
      if (taps.length > 1) setBpm(60000 * (taps.length - 1) / (taps[taps.length - 1] - taps[0]));
    });
    $$('#p-metro select,#p-metro input[type=checkbox],#p-metro input[type=number]').forEach(function (x) {
      x.addEventListener('change', readM);
    });

    /* 设置 */
    $('#off').addEventListener('input', function (e) { S.off = Number(e.target.value); updOff(); saveSettings(); });
    $('#vol').addEventListener('input', function (e) {
      S.vol = Number(e.target.value);
      if (master) master.gain.value = S.vol;
      saveSettings();
    });
    $('#cvol').addEventListener('input', function (e) { S.cvol = Number(e.target.value); saveSettings(); });
    $('#guide').addEventListener('change', function (e) { S.guide = e.target.checked; saveSettings(); });
    $('#click').addEventListener('change', function (e) { S.click = e.target.checked; saveSettings(); });

    $('#calGo').addEventListener('click', function () {
      if (!initAudio()) return;
      stopGame(false);
      stopMetro();
      var spb = 60 / 90, t0 = ac.currentTime + 0.6, i;
      CAL.clicks = [];
      for (i = 0; i < 16; i++) {
        CAL.clicks.push(t0 + i * spb);
        playClick(t0 + i * spb, i % 4 ? 1 : 2);
      }
      CAL.taps = [];
      CAL.run = true;
      $('#calMsg').textContent = '先听 4 下，然后跟着敲……';
      clearTimeout(CAL.to);
      CAL.to = setTimeout(calEnd, (0.6 + 16 * spb + 0.6) * 1000);
    });
    $('#calPad').addEventListener('pointerdown', function (e) {
      e.preventDefault();
      if (!initAudio()) return;
      playClick(ac.currentTime, 1);
      calTap();
    });

    var rsConfirm = false;
    $('#reset').addEventListener('click', function (e) {
      var btn = e.currentTarget;
      if (!rsConfirm) {
        rsConfirm = true;
        btn.textContent = '再点一次确认清除';
        setTimeout(function () { rsConfirm = false; btn.textContent = '清除闯关进度'; }, 3000);
        return;
      }
      rsConfirm = false;
      S.stars = {};
      S.best = {};
      saveSettings();
      renderLevels();
      renderCourse();
      btn.textContent = '已清除';
      setTimeout(function () { btn.textContent = '清除闯关进度'; }, 2000);
    });

    /* 跑步道与控制 */
    $('#go').addEventListener('click', function () {
      if (G.run) stopGame(true, true); else startCurrent();
    });
    var tapPad = function (e) {
      e.preventDefault();
      if (!G.run) { startCurrent(); return; }
      hitDrum(G.oneDrum || 'SD');
    };
    $('#pad').addEventListener('pointerdown', tapPad);
    $('#fig').addEventListener('pointerdown', function (e) {
      e.preventDefault();
      if (!G.run) { startCurrent(); return; }
      var nn = G.listen ? null : nextMine();
      hitDrum(nn ? nn.d : 'SD');
    });

    $('#quizGo').addEventListener('click', function () {
      var pool = ['HH', 'SD', 'KD', 'S1', 'S2', 'FT', 'CC', 'RD', 'HP'];
      quizTarget = pool[Math.floor(Math.random() * pool.length)];
      $('#quizMsg').textContent = '打一下：' + DR[quizTarget].n + '（' + DR[quizTarget].hand + '）';
    });

    $('#res').addEventListener('click', function (e) {
      var r = e.target.getAttribute ? e.target.getAttribute('data-r') : null;
      if (r) {
        closeRes();
        if (r === 'again') { if (G.last) startChart(G.last.chart, G.last.opts); else startCurrent(); }
        return;
      }
      if (e.target.id === 'res') closeRes();
    });

    /* 键盘 */
    var keymap = {};
    Object.keys(DR).forEach(function (k) { keymap[DR[k].code] = k; });
    window.addEventListener('keydown', function (e) {
      if (window.__bandActive || tab === 'band') return;
      if (!$('#res').hidden) { if (e.code === 'Escape') closeRes(); return; }
      var tag = e.target && e.target.tagName ? e.target.tagName : '';
      var typing = /INPUT|SELECT|TEXTAREA/.test(tag);
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (typing && !G.run) return;
      if (e.code === 'Escape') {
        if (G.run) stopGame(true, true);
        stopMetro();
        return;
      }
      if (e.code === 'Enter') {
        if (!G.run && playTab()) { e.preventDefault(); startCurrent(); }
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (tab === 'kit' && !G.run) { quizCheck('KD'); return; }
        if (!G.run) {
          if (tab === 'metro') { if (M.run) stopMetro(); else startMetro(); return; }
          if (playTab()) { startCurrent(); return; }
          return;
        }
        hitDrum(G.oneDrum || 'KD');
        return;
      }
      var drum = keymap[e.code];
      if (!drum) return;
      if (tab === 'kit') { e.preventDefault(); quizCheck(drum); return; }
      if (tab === 'metro') return;
      e.preventDefault();
      if (!G.run) {
        if (playTab()) startCurrent();
        return;
      }
      hitDrum(drum);
    });
  }

  /* ============ 启动 ============ */
  function bootUI() {
    /* 电子鼓：练习区 + 认位置页 */
    mountKit($('#kitStage'), function (drum) {
      if (tab === 'kit') { quizCheck(drum); return; }
      if (!G.run) { startCurrent(); return; }
      hitDrum(drum);
    });
    mountKit($('#kitLearn'), function (drum) {
      quizCheck(drum);
      var dd = DR[drum] || DR[CANON[drum]];
      $('#kitName').textContent = dd.n + ' · ' + dd.hand + ' · ' + dd.kb + ' 键';
    });

    buildLegend();

    $('#mBeats').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) {
      return '<option' + (n === 4 ? ' selected' : '') + '>' + n + '</option>';
    }).join('');
    $('#mSub').innerHTML = '<option value="q">无（只响拍点）</option>'
      + ['e', 's', 'es', 'se', 'syn', 'de', 'off', 'tri'].map(function (k) {
        return '<option value="' + k + '">' + PAT[k].n + '</option>';
      }).join('');
    var ticks = '';
    for (var i = 0; i < 11; i++) {
      var y = 66 + i * 16;
      ticks += '<line x1="104" x2="110" y1="' + y + '" y2="' + y + '"/><line x1="130" x2="136" y1="' + y + '" y2="' + y + '"/>';
    }
    $('#ticks').innerHTML = ticks;

    selLv = 0;
    for (i = 0; i < LV.length; i++) { if (!(S.stars[i] >= 1)) { selLv = i; break; } }
    if (i >= LV.length) selLv = LV.length - 1;

    renderLevels();
    renderCourse();
    renderEditor();
    $('#aiPrompt').value = AI_PROMPT;

    $('#guide').checked = !!S.guide;
    $('#click').checked = !!S.click;
    $('#vol').value = String(S.vol);
    $('#cvol').value = String(S.cvol);
    setBpm(S.mbpm || 100);
    readM();
    updOff();
    $('#edCode').value = chartToText(edit);
    $('#storeNote').textContent = ST.kind === 'ls'
      ? '星星、谱架和设置保存在这个浏览器里，清除浏览器数据会一起清掉。'
      : ST.ok ? '星星、谱架和设置保存在当前小工具内。'
        : '当前环境不能保存数据，本次修改只在这次打开内有效。';
    selectLevelPreview();
    bind();
    resizeCanvas();
    var h = (location.hash || '').replace(/^#/, '');
    show(TAB_ALIAS[h] || (has(TABS, h) ? h : 'levels'));
    requestAnimationFrame(frame);
  }

  /* 旧版「我的鼓谱」存档并入谱架（只做一次，不删除旧数据） */
  function migrateSongs() {
    if (S.migrated || !songs.length) return;
    songs.forEach(function (s, i) {
      if (!s || !s.lines) return;
      var ch = { name: s.name || ('我的鼓谱 ' + (i + 1)), bpm: s.bpm || 80, beats: s.beats || 4, cpc: s.cpc || 16, lines: s.lines };
      if (!chartNotes(ch).length) return;
      shelf.push({ id: 'm' + i + new Date().getTime().toString(36), name: ch.name, text: chartToText(ch), bars: chartBars(ch), bpm: ch.bpm, secs: 1, at: new Date().getTime(), fromEditor: true });
    });
    S.migrated = true;
    saveShelf();
    saveSettings();
  }

  function boot() {
    ST.kind = hasMini() ? 'mini' : (hasLS() ? 'ls' : '');
    ST.ok = !!ST.kind;
    if (!ST.ok) { bootUI(); return; }
    stGet('drumdash2', function (raw) {
      if (raw) mergeSettings(raw);
      stGet('drumdash2.songs', function (raw2) {
        if (raw2) {
          try {
            var o = JSON.parse(raw2);
            if (o && o.length) songs = o;
          } catch (e2) { /* 解析失败则视为无存档，不覆盖原数据 */ }
        }
        stGet('drumdash2.shelf', function (raw3) {
          if (raw3) {
            try {
              var sh = JSON.parse(raw3);
              if (sh && sh.length) shelf = sh.filter(function (x) { return x && x.id && typeof x.text === 'string'; });
            } catch (e3) { /* 同上 */ }
          }
          migrateSongs();
          bootUI();
        });
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();