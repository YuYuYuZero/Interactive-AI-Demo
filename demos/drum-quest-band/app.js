/* 鼓点闯关 · 小工具版
 * 目标运行环境：小红书小工具容器（Chrome/WebView 61 基线，经典脚本，无内联脚本）
 * 说明：不联网、无 eval、无剪贴板；数据只走容器 Storage 接口。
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
  var S = { vol: 0.85, cvol: 1, off: 0, guide: true, click: true, mbpm: 100, stars: {}, best: {} };
  var songs = [];
  var ST = { ok: false };

  function mini() {
    var x = window.xhs;
    return (x && x.miniTool) ? x.miniTool : null;
  }
  function stGet(key, cb) {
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
    var mt = mini();
    if (!mt || typeof mt.setStorage !== 'function') return;
    try {
      mt.setStorage({ key: key, data: str, fail: function () {} });
    } catch (e) { /* 写入失败时保留内存态，不伪造成功 */ }
  }
  function saveSettings() { stSet('drumdash2', JSON.stringify(S)); }
  function saveSongs() { stSet('drumdash2.songs', JSON.stringify(songs)); }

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
  function chartNotes(chart) {
    var out = [], bars = chartBars(chart), d, s, bi, i, ch, drum;
    for (d in chart.lines) {
      if (!Object.prototype.hasOwnProperty.call(chart.lines, d)) continue;
      for (bi = 0; bi < chart.lines[d].length; bi++) {
        s = chart.lines[d][bi];
        for (i = 0; i < s.length; i++) {
          ch = s.charAt(i);
          if (ch === '-' || ch === ' ') continue;
          drum = d;
          if (ch === 'o') drum = (d === 'HH') ? 'HO' : d;
          if (ch === 'g') drum = (d === 'SD') ? 'GH' : d;
          if (!DR[drum]) continue;
          out.push({ beat: bi * chart.beats + i / chart.cpc * chart.beats, d: drum, ch: ch });
        }
      }
    }
    out.sort(function (a, b) {
      if (a.beat === b.beat) return DR[b.d].staff - DR[a.d].staff;
      return a.beat - b.beat;
    });
    return out;
  }
  function chartToText(chart) {
    var out = ['# ' + chart.name, 'bpm=' + chart.bpm], d;
    for (d in chart.lines) {
      if (Object.prototype.hasOwnProperty.call(chart.lines, d)) out.push(d + ':' + chart.lines[d].join('|'));
    }
    return out.join('\n');
  }
  function parseChart(text) {
    var chart = { name: '导入的谱', bpm: 80, cpc: 16, beats: 4, lines: {} };
    var maxLen = 16;
    var lines = String(text).split(/\r?\n/);
    lines.forEach(function (raw) {
      var line = raw.replace(/^\s+|\s+$/g, '');
      if (!line) return;
      if (line.charAt(0) === '#') { chart.name = line.replace(/^#\s*/, '') || '导入的谱'; return; }
      var kv = line.match(/^(name|bpm|beats)\s*=\s*(.+)$/i);
      if (kv) {
        var k = kv[1].toLowerCase(), v = kv[2].replace(/^\s+|\s+$/g, '');
        if (k === 'name') chart.name = v;
        else if (k === 'bpm') chart.bpm = clampBpm(v, 80);
        else if (k === 'beats') chart.beats = Math.max(2, Math.min(6, Number(v) || 4));
        return;
      }
      var m = line.match(/^([A-Za-z]{2})\s*:\s*(.+)$/);
      if (!m) return;
      var d = m[1].toUpperCase();
      if (!DR[d]) return;
      var bars = m[2].split('|').map(function (x) { return x.replace(/[^xoXOgG\-]/g, '-'); });
      bars.forEach(function (b) { if (b.length > maxLen) maxLen = b.length; });
      chart.lines[d] = bars;
    });
    chart.cpc = maxLen > 16 ? 24 : 16;
    var n = chartBars(chart);
    for (var d in chart.lines) {
      if (!Object.prototype.hasOwnProperty.call(chart.lines, d)) continue;
      chart.lines[d] = chart.lines[d].map(function (s) { return padTo(s, chart.cpc); });
      while (chart.lines[d].length < n) chart.lines[d].push(new Array(chart.cpc + 1).join('-'));
    }
    return chart;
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
    + '<g class="dr" data-drum="HH"><ellipse class="hitarea" cx="72" cy="170" rx="70" ry="16"/><ellipse cx="72" cy="176" rx="62" ry="10" fill="url(#kBrass)" stroke="#94660a"/><ellipse cx="72" cy="166" rx="62" ry="10" fill="url(#kBrass)" stroke="#94660a"/><text class="kl" x="72" y="138">踩镲</text><text class="kl2" x="72" y="154">J 闭 / O 开</text></g>'
    + '<g class="dr" data-drum="S1"><rect class="hitarea" x="218" y="140" width="102" height="56"/><rect x="222" y="158" width="94" height="42" fill="url(#kShell)"/><ellipse cx="269" cy="200" rx="47" ry="12" fill="#5e0c15"/><ellipse cx="269" cy="158" rx="47" ry="12" fill="url(#kHead)" stroke="#5e0c15" stroke-width="2"/><text class="kl" x="269" y="132">高嗵</text><text class="kl2" x="269" y="150">T</text></g>'
    + '<g class="dr" data-drum="S2"><rect class="hitarea" x="332" y="140" width="102" height="56"/><rect x="336" y="158" width="94" height="42" fill="url(#kShell)"/><ellipse cx="383" cy="200" rx="47" ry="12" fill="#5e0c15"/><ellipse cx="383" cy="158" rx="47" ry="12" fill="url(#kHead)" stroke="#5e0c15" stroke-width="2"/><text class="kl" x="383" y="132">中嗵</text><text class="kl2" x="383" y="150">Y</text></g>'
    + '<g class="dr" data-drum="SD"><rect class="hitarea" x="96" y="214" width="128" height="60"/><rect x="100" y="238" width="120" height="34" fill="url(#kShell)"/><ellipse cx="160" cy="272" rx="60" ry="13" fill="#5e0c15"/><ellipse cx="160" cy="238" rx="60" ry="13" fill="url(#kHead)" stroke="#5e0c15" stroke-width="2"/><text class="kl" x="160" y="210">军鼓</text><text class="kl2" x="160" y="228">F · 轻音 G</text></g>'
    + '<g class="dr" data-drum="FT"><rect class="hitarea" x="446" y="214" width="132" height="104"/><rect x="450" y="238" width="122" height="78" fill="url(#kShell)"/><ellipse cx="511" cy="316" rx="61" ry="14" fill="#5e0c15"/><ellipse cx="511" cy="238" rx="61" ry="14" fill="url(#kHead)" stroke="#5e0c15" stroke-width="2"/><text class="kl" x="511" y="210">落地嗵</text><text class="kl2" x="511" y="228">H</text></g>'
    + '<g class="dr" data-drum="KD"><circle class="hitarea" cx="330" cy="292" r="104"/><circle cx="330" cy="292" r="98" fill="url(#kShell)"/><circle cx="330" cy="292" r="86" fill="url(#kHead)"/><text x="330" y="288" text-anchor="middle" font-size="27" font-weight="900" fill="#7c111d">底鼓</text><text x="330" y="316" text-anchor="middle" font-size="14" fill="#6b4c50">空格 · 右脚</text></g>'
    + '<g class="dr" data-drum="HP"><rect class="hitarea" x="34" y="374" width="92" height="34"/><path d="M52 404 L104 404 L98 388 L58 388Z" fill="#9a9aa2"/><text class="kl" x="72" y="368">踩镲脚</text><text class="kl2" x="72" y="386" fill="#cfb9b4">V</text></g>'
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
  function kitFlash(drum) {
    $$('.kit .dr').forEach(function (g) {
      if (g.getAttribute('data-drum') === CANON[drum] || g.getAttribute('data-drum') === drum) {
        g.classList.add('press');
        setTimeout(function () { g.classList.remove('press'); }, 110);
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
  var lastNotaKey = '';
  function renderNota(barIdx, beatInBar) {
    var box = $('#nota');
    var chart = G.chart;
    if (!box) return;
    if (!chart) { box.innerHTML = ''; lastNotaKey = ''; return; }
    var rows = EDITROWS.filter(function (d) {
      return chart.lines[d] && chart.lines[d].join('').replace(/-/g, '') !== '';
    });
    if (!rows.length) { box.innerHTML = ''; return; }
    var cpc = chart.cpc, per = cpc / (chart.beats || 4);
    var key = barIdx + '|' + cpc + '|' + rows.join(',');
    if (lastNotaKey !== key) {
      lastNotaKey = key;
      box.innerHTML = '';
      var g = el('div', 'notagrid');
      g.style.gridTemplateColumns = 'auto repeat(' + cpc + ', minmax(14px, 1fr))';
      g.appendChild(el('div', 'notarow', ''));
      var i;
      for (i = 0; i < cpc; i++) g.appendChild(el('div', 'notabeat', i % per === 0 ? String(i / per + 1) : ''));
      rows.forEach(function (d) {
        g.appendChild(el('div', 'notarow', DR[d].s + ' ' + DR[d].kb));
        for (var j = 0; j < cpc; j++) {
          var ch = cellChar(chart, d, barIdx, j);
          var c = el('div', 'notacell' + (ch === 'x' ? ' on' : ch === 'g' ? ' on g' : ch === 'o' ? ' on o' : ''));
          if (j % per === 0) c.classList.add('b4');
          g.appendChild(c);
        }
      });
      box.appendChild(g);
    }
    var col = (beatInBar === null || beatInBar === undefined) ? -1 : Math.floor(beatInBar * per / (chart.beats || 4));
    var beats = box.querySelectorAll('.notabeat');
    for (i = 0; i < beats.length; i++) beats[i].style.color = (i === col + 1) ? '#c62a37' : '';
  }
  function clearNota() {
    var box = $('#nota');
    if (box) box.innerHTML = '';
    lastNotaKey = '';
  }
  function previewChart(chart) {
    G.chart = chart;
    clearNota();
    renderNota(0, null);
  }

  /* ============ 游戏状态 ============ */
  var WIN = { p: 0.035, g: 0.075, o: 0.15 };
  var PTS = { p: 100, g: 75, o: 40, m: 0, w: 0 };
  var JL = {
    p: ['完美', '#ffd25a'], g: ['很好', '#ffffff'], o: ['还行', '#efbcab'],
    m: ['漏了', '#9c8a8a'], w: ['打错鼓', '#ff8a7a'], x: ['多打', '#ff8a7a']
  };
  var G = {
    run: false, notes: [], ni: 0, bars: 0, barBeats: 4, spb: 0, t0: 0, bpm: 80,
    pts: 0, n: 0, cnt: {}, combo: 0, maxC: 0, dts: [], per: {}, fx: [], jd: null,
    cur: -2, cb: 0, cbt: 0, end: 0, chart: null, oneDrum: null, mode: 'level', lv: null, id: null,
    flash: 0, timer: null
  };

  function sylOf(beat) {
    var f = beat - Math.floor(beat);
    return ['1', 'e', '&', 'a'][Math.round(f * 4) % 4];
  }

  function startChart(chart, opts) {
    initAudio();
    stopMetro();
    stopGame(false);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    var notes = chartNotes(chart);
    if (!notes.length) { toast('这段谱是空的，先写几个音'); return; }
    var bpm = clampBpm(chart.bpm, 80);
    var spb = 60 / bpm;
    var t0 = ac.currentTime + 0.45 + 4 * spb;
    var drumSet = {};
    notes.forEach(function (n) { drumSet[CANON[n.d]] = 1; });
    var drumKeys = Object.keys(drumSet);

    G.run = true;
    G.notes = [];
    G.ni = 0;
    G.bars = chartBars(chart);
    G.barBeats = chart.beats || 4;
    G.spb = spb;
    G.t0 = t0;
    G.bpm = bpm;
    G.pts = 0; G.n = 0;
    G.cnt = { p: 0, g: 0, o: 0, m: 0, w: 0, x: 0 };
    G.combo = 0; G.maxC = 0; G.dts = []; G.per = {}; G.fx = []; G.jd = null;
    G.cur = -2; G.cb = 0; G.cbt = 0; G.flash = 0;
    G.chart = chart;
    G.oneDrum = drumKeys.length === 1 ? drumKeys[0] : null;
    G.mode = (opts && opts.mode) || 'level';
    G.lv = (opts && opts.lv !== undefined) ? opts.lv : null;
    G.id = (opts && opts.id) || null;
    G.end = t0 + (G.bars) * G.barBeats * spb + 0.45;

    notes.forEach(function (n) {
      G.notes.push({ t: t0 + n.beat * spb, d: n.d, beat: n.beat, j: null, sy: sylOf(n.beat) });
    });

    var i;
    for (i = 0; i < 4; i++) playClick(t0 - (4 - i) * spb, i ? 1 : 2);

    clearInterval(G.timer);
    G.timer = setInterval(sched, 25);
    $('#go').textContent = '停止';
    $('#go').classList.add('on');
    $('#hMode').textContent = chart.name;
    $('#hBpm').textContent = bpm;
    var pad = $('#pad');
    pad.innerHTML = '';
    pad.appendChild(document.createTextNode(G.oneDrum ? DR[G.oneDrum].n : '敲'));
    var sm = el('small', null, G.oneDrum ? ('点这里 / 空格 / ' + DR[G.oneDrum].kb) : '空格 = 底鼓');
    pad.appendChild(sm);
    clearNota();
    renderNota(0, 0);
    updateHud();
    keepOn(true);
  }

  function sched() {
    if (!G.run || !ac) return;
    var spb = G.spb, bb = G.barBeats;
    while (ac && G.t0 + (G.cb * bb + G.cbt) * spb < ac.currentTime + 0.14) {
      if (G.cb >= G.bars + 1) break;
      var t = G.t0 + (G.cb * bb + G.cbt) * spb;
      if (S.click) playClick(t, G.cbt ? 1 : 2);
      if (S.guide) {
        var beat = G.cb * bb + G.cbt;
        for (var i = 0; i < G.notes.length; i++) {
          var n = G.notes[i];
          if (n.j) continue;
          if (n.beat >= beat && n.beat < beat + 1) playDrum(n.d, t + (n.beat - beat) * spb);
        }
      }
      G.cbt++;
      if (G.cbt >= bb) { G.cbt = 0; G.cb++; }
    }
  }

  function stopGame(show, done) {
    if (!G.run) return;
    G.run = false;
    clearInterval(G.timer);
    $('#go').textContent = '开始';
    $('#go').classList.remove('on');
    kitTarget(null);
    keepOn(false);
    if (show && G.n) results(done !== false);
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
    updateHud();
  }

  function hitDrum(drum) {
    if (!G.run) { startCurrent(); return; }
    playDrum(drum);
    G.flash = now();
    var t = aNow() - S.off / 1000;
    if (t < G.t0 - 0.3) return;
    var can = CANON[drum];
    var same = null, sd = 9, any = null, ad = 9;
    for (var i = G.ni; i < G.notes.length; i++) {
      var n = G.notes[i];
      if (n.j) continue;
      var d = n.t - t;
      if (d > WIN.o) break;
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
      if (G.chart && !lastNotaKey) renderNota(0, null);
      return;
    }

    var nowT = aNow();
    var ppb = Math.min(180, Math.max(104, w / 4.8));
    var X = function (t) { return hx + (t - nowT) * G.bpm / 60 * ppb; };

    c.textAlign = 'left';
    var startBeat = Math.floor((nowT - G.t0) / G.spb) - 1;
    for (var beat = startBeat; beat < G.bars * G.barBeats + 1; beat++) {
      if (beat < 0) continue;
      var x = hx + (G.t0 + beat * G.spb - nowT) * G.bpm / 60 * ppb;
      if (x < -140 || x > w) continue;
      var inBar = beat % G.barBeats;
      c.fillStyle = inBar ? 'rgba(255,255,255,.13)' : 'rgba(224,165,38,.8)';
      c.fillRect(x - (inBar ? 0.5 : 1), 42, inBar ? 1 : 2, ly - 14);
      if (!inBar) {
        c.font = '700 12px ' + FONT;
        c.fillStyle = '#e0a526';
        c.fillText('第 ' + (Math.floor(beat / G.barBeats) + 1) + ' 小节', x + 5, 14);
      }
      c.font = '500 12px ' + FONT;
      c.fillStyle = 'rgba(255,240,232,.7)';
      c.fillText(sylOf(beat), x + 5, 30);
    }

    for (var i = Math.max(0, G.ni - 60); i < G.notes.length; i++) {
      var n = G.notes[i];
      var nx = X(n.t);
      if (nx > w + 20) break;
      if (nx < -20 || n.j) continue;
      var col = NOTE_COLOR[n.d] || ['#ff7a74', '#8f141f'];
      c.beginPath();
      c.arc(nx, ly, 15, 0, Math.PI * 2);
      var ng = c.createRadialGradient(nx - 5, ly - 6, 2, nx, ly, 16);
      ng.addColorStop(0, col[0]);
      ng.addColorStop(1, col[1]);
      c.fillStyle = ng;
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = 'rgba(255,255,255,.7)';
      c.stroke();
      c.textAlign = 'center';
      c.font = '800 13px ' + FONT;
      c.fillStyle = '#2a1116';
      c.fillText(DR[n.d].s, nx, ly + 1);
      c.textAlign = 'left';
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
      var ms = (jd.dt !== null && jd.r !== 'p')
        ? ' ' + (jd.dt < 0 ? '早' : '晚') + ' ' + Math.round(Math.abs(jd.dt) * 1000) + 'ms'
        : '';
      c.fillText(JL[jd.r][0] + ms, Math.max(hx, 104), Math.min(h - 16, ly + 76));
      c.globalAlpha = 1;
    }

    var nextNote = null;
    for (i = G.ni; i < G.notes.length; i++) { if (!G.notes[i].j) { nextNote = G.notes[i]; break; } }
    if (nextNote) {
      c.textAlign = 'center';
      c.font = '700 13px ' + FONT;
      c.fillStyle = '#e0a526';
      c.fillText('下一手：' + DR[nextNote.d].n + '（' + DR[nextNote.d].kb + '）', Math.max(hx, 96), 22);
    }

    if (nowT < G.t0) {
      var k = Math.ceil((G.t0 - nowT) / G.spb);
      c.fillStyle = 'rgba(18,6,10,.5)';
      c.fillRect(0, 0, w, h);
      c.textAlign = 'center';
      c.fillStyle = '#e0a526';
      c.font = '900 66px ' + FONT;
      c.fillText(String(Math.min(4, k)), w / 2, ly + 6);
      c.font = '700 14px ' + FONT;
      c.fillStyle = '#f6ece6';
      c.fillText('预备', w / 2, ly - 50);
    }
    c.textAlign = 'left';
  }

  function frame() {
    requestAnimationFrame(frame);
    if (G.run && ac) {
      var nowT = aNow(), t = nowT - S.off / 1000;
      while (G.ni < G.notes.length) {
        var n = G.notes[G.ni];
        if (n.j) { G.ni++; continue; }
        if (t - n.t > WIN.o) { judge(n, 'm'); G.ni++; continue; }
        break;
      }
      var curBeat = Math.floor((nowT - G.t0) / G.spb);
      if (curBeat !== G.cur) {
        G.cur = curBeat;
        var nn = null;
        for (var i = G.ni; i < G.notes.length; i++) { if (!G.notes[i].j) { nn = G.notes[i]; break; } }
        kitTarget(nn ? nn.d : null);
        if (G.chart) {
          var bi = Math.max(0, Math.floor(curBeat / G.barBeats));
          renderNota(bi, curBeat - bi * G.barBeats);
        }
      }
      var nextN = null;
      for (var k = G.ni; k < G.notes.length; k++) { if (!G.notes[k].j) { nextN = G.notes[k]; break; } }
      if (nextN && nowT >= nextN.t - 0.05) kitFlash(nextN.d);
      if (G.end && nowT > G.end) stopGame(true, true);
    }
    if (tab !== 'metro' && tab !== 'help' && tab !== 'kit') draw();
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
  var TABS = ['kit', 'levels', 'course', 'mine', 'band', 'metro', 'help'];
  function show(t) {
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
    if (t === 'course') renderCourse();
    if (t === 'mine') {
      renderEditor();
      renderMine();
      $('#edCode').value = chartToText(edit);
      previewChart(edit);
    }
  }

  /* ============ 输入 ============ */
  function startCurrent() {
    if (tab === 'course') {
      var it = courseList()[crsSel];
      previewChart(it.chart);
      startChart(it.chart, { mode: 'course', id: it.id });
      return;
    }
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

  /* ============ 我的鼓谱列表 ============ */
  function renderMine() {
    var box = $('#mineList');
    if (!box) return;
    box.innerHTML = '';
    if (!songs.length) {
      var d = el('div', 'card');
      d.appendChild(el('h3', null, '还没有存下的鼓谱'));
      d.appendChild(el('p', 'note', '在编辑区写好之后点「保存到我的鼓谱」。'));
      box.appendChild(d);
      return;
    }
    songs.forEach(function (s) {
      var b = el('button', 'ex');
      b.type = 'button';
      b.setAttribute('data-id', s.id);
      b.appendChild(el('span', 'en', (s.bpm || 80) + ' BPM · ' + (s.cpc === 24 ? '三连音' : '十六分')));
      b.appendChild(el('span', 'et', s.name));
      b.appendChild(el('span', 'eb', '载入编辑区 →'));
      box.appendChild(b);
    });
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
      renderCourse();
      var it = courseList()[crsSel];
      previewChart(it.chart);
      startChart(it.chart, { mode: 'course', id: it.id });
    });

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
      var id = 'u' + new Date().getTime();
      songs.push({
        id: id, name: edit.name, bpm: edit.bpm, cpc: edit.cpc, beats: edit.beats || 4,
        lines: JSON.parse(JSON.stringify(edit.lines))
      });
      saveSongs();
      renderMine();
      toast('已保存：' + edit.name);
      $('#edCode').value = chartToText(edit);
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
      var next = parseChart(txt);
      if (!chartNotes(next).length) { toast('没认出音符，检查一下格式'); return; }
      edit = next;
      editBar = 0;
      editBackup = null;
      renderEditor();
      previewChart(edit);
      toast('已导入：' + edit.name);
    });

    $('#mineList').addEventListener('click', function (e) {
      var node = e.target, b = null;
      while (node && node !== this) {
        if (node.getAttribute && node.getAttribute('data-id')) { b = node; break; }
        node = node.parentNode;
      }
      if (!b) return;
      var id = b.getAttribute('data-id'), s = null;
      songs.forEach(function (x) { if (x.id === id) s = x; });
      if (!s) return;
      edit = { name: s.name, bpm: s.bpm, cpc: s.cpc || 16, beats: s.beats || 4, lines: JSON.parse(JSON.stringify(s.lines)) };
      editBar = 0;
      editBackup = null;
      renderEditor();
      previewChart(edit);
      toast('已载入：' + s.name);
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
      var nn = null;
      for (var i = G.ni; i < G.notes.length; i++) { if (!G.notes[i].j) { nn = G.notes[i]; break; } }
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
        if (r === 'again') startCurrent();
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
        if (!G.run && (tab === 'levels' || tab === 'course' || tab === 'mine')) { e.preventDefault(); startCurrent(); }
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (tab === 'kit' && !G.run) { quizCheck('KD'); return; }
        if (!G.run) {
          if (tab === 'metro') { if (M.run) stopMetro(); else startMetro(); return; }
          if (tab === 'levels' || tab === 'course' || tab === 'mine') { startCurrent(); return; }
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
        if (tab === 'levels' || tab === 'course' || tab === 'mine') startCurrent();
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
    renderMine();

    $('#guide').checked = !!S.guide;
    $('#click').checked = !!S.click;
    $('#vol').value = String(S.vol);
    $('#cvol').value = String(S.cvol);
    setBpm(S.mbpm || 100);
    readM();
    updOff();
    $('#edCode').value = chartToText(edit);
    $('#storeNote').textContent = ST.ok
      ? '星星、谱子和设置保存在当前小工具内。'
      : '当前环境未检测到容器存储，本次修改只在本次打开内有效。';
    selectLevelPreview();
    bind();
    resizeCanvas();
    requestAnimationFrame(frame);
  }

  function boot() {
    var mt = mini();
    ST.ok = !!(mt && typeof mt.getStorage === 'function' && typeof mt.setStorage === 'function');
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
        bootUI();
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();