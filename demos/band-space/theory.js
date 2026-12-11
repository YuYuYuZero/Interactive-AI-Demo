/* 乐队空间 · 乐理与文本谱
 * 一份文本谱同时写主旋律、吉他、键盘、贝斯、架子鼓；曲库、导入、写歌都用这一种格式。
 * 不依赖页面，可在 Node 里直接测试。只用 ES2015，避开 Chrome 61 不支持的写法。
 */
(function (root) {
  'use strict';
  const WB = root.WB || (root.WB = {});

  /* ==================== 乐器 ==================== */
  const INST = {
    melody: { name: '主旋律', color: '#4fd1a5', icon: '♪', base: 60, hint: '用钢琴键弹（也可以跟着唱）' },
    guitar: { name: '吉他', color: '#6aa9ff', icon: '◎', base: 48, hint: '和弦自动按好，你负责扫弦' },
    keys: { name: '键盘', color: '#a3e635', icon: '▤', base: 60, hint: '空格按整个和弦，琴键弹单音' },
    bass: { name: '贝斯', color: '#a78bfa', icon: '∿', base: 36, hint: '用琴键弹低音，只认音名不认八度' },
    drums: { name: '架子鼓', color: '#e5454f', icon: '◉', base: 0, hint: '键位和鼓点闯关一样' }
  };
  const INST_ORDER = ['melody', 'guitar', 'keys', 'bass', 'drums'];

  function instOf(name) {
    const n = String(name).toLowerCase();
    if (/吉他|guitar|gtr/.test(n)) return 'guitar';
    if (/贝斯|bass|低音/.test(n)) return 'bass';
    if (/键盘|钢琴|电钢|合成器|风琴|琴|keys|key|piano|synth|pad|organ|弦乐|strings/.test(n)) return 'keys';
    if (/架子鼓|鼓|drum|perc|打击/.test(n)) return 'drums';
    if (/主旋律|旋律|主唱|人声|唱|vocal|voice|melody|lead|笛|口琴|小提琴|萨克斯|sax|flute|violin|主音/.test(n)) return 'melody';
    return '';
  }
  function timbreOf(inst, name) {
    const n = String(name).toLowerCase();
    if (inst === 'melody') return /人声|主唱|唱|vocal|voice/.test(n) ? 'voice' : /笛|flute/.test(n) ? 'flute' : 'lead';
    if (inst === 'guitar') return /电|electric|失真|dist|e-?gtr/.test(n) ? 'electric' : 'acoustic';
    if (inst === 'keys') return /钢琴|piano/.test(n) ? 'piano' : /合成|pad|垫|synth|弦乐|strings|风琴|organ/.test(n) ? 'pad' : 'epiano';
    return inst;
  }
  const TIMBRES = {
    melody: [['lead', '合成主音'], ['voice', '人声'], ['flute', '长笛']],
    guitar: [['acoustic', '木吉他'], ['electric', '电吉他']],
    keys: [['epiano', '电钢琴'], ['piano', '钢琴'], ['pad', '合成垫']],
    bass: [['bass', '电贝斯']],
    drums: [['drums', '架子鼓']]
  };

  /* ==================== 鼓 ==================== */
  const DR = {
    CC: { n: '吊镲', kb: 'R', lane: 0 }, RD: { n: '叮叮镲', kb: 'U', lane: 0 },
    HH: { n: '踩镲', kb: 'J', lane: 0 }, OH: { n: '开镲', kb: 'O', lane: 0 }, HP: { n: '踩镲脚', kb: 'V', lane: 2 },
    S1: { n: '高嗵', kb: 'T', lane: 1 }, S2: { n: '中嗵', kb: 'Y', lane: 1 }, SD: { n: '军鼓', kb: 'F', lane: 1 },
    GH: { n: '轻音', kb: 'G', lane: 1 }, FT: { n: '落地嗵', kb: 'H', lane: 1 }, KD: { n: '底鼓', kb: '空格', lane: 2 }
  };
  const CANON = { OH: 'HH', GH: 'SD' };
  const DRUM_ROWS = ['CC', 'RD', 'HH', 'S1', 'S2', 'SD', 'FT', 'KD', 'HP'];
  const DALIAS = {
    HH: 'HH', H: 'HH', HAT: 'HH', HIHAT: 'HH', CH: 'HH', CHH: 'HH', '踩镲': 'HH', '闭镲': 'HH',
    HO: 'HO', OH: 'HO', OHH: 'HO', '开镲': 'HO',
    SD: 'SD', SN: 'SD', S: 'SD', SNARE: 'SD', '军鼓': 'SD', '小军鼓': 'SD',
    GH: 'GH', GHOST: 'GH', '轻音': 'GH',
    KD: 'KD', BD: 'KD', K: 'KD', KICK: 'KD', '底鼓': 'KD', '大鼓': 'KD',
    S1: 'S1', T1: 'S1', HT: 'S1', TOM1: 'S1', '高嗵': 'S1', '高音嗵鼓': 'S1',
    S2: 'S2', T2: 'S2', MT: 'S2', TOM2: 'S2', '中嗵': 'S2', '中音嗵鼓': 'S2',
    FT: 'FT', T3: 'FT', LT: 'FT', FLOOR: 'FT', FLOORTOM: 'FT', '落地嗵': 'FT', '落地嗵鼓': 'FT', '地嗵': 'FT',
    CC: 'CC', CR: 'CC', CRASH: 'CC', '吊镲': 'CC', '碎音镲': 'CC',
    RD: 'RD', RC: 'RD', RIDE: 'RD', '叮叮镲': 'RD', '节奏镲': 'RD',
    HP: 'HP', HF: 'HP', PEDAL: 'HP', HHP: 'HP', '踩镲脚': 'HP', '踩镲踏板': 'HP'
  };
  function normKey(k) { return String(k).replace(/[\s\-_.·]/g, '').toUpperCase(); }
  function rests(n) { return new Array(n + 1).join('-'); }
  function isHit(c) { return c === 'x' || c === 'o' || c === 'g'; }
  function cleanDrum(raw, code, bad) {
    const s = String(raw).replace(/\s+/g, '');
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const c = s.charAt(i);
      if (c === 'x' || c === 'X' || c === '×' || c === '✕') out += code === 'HO' ? 'o' : code === 'GH' ? 'g' : 'x';
      else if (c === 'o' || c === 'O') out += (code === 'HH' || code === 'HO') ? 'o' : 'x';
      else if (c === 'g' || c === 'G') out += (code === 'SD' || code === 'GH') ? 'g' : 'x';
      else if ('-._0·－'.indexOf(c) >= 0) out += '-';
      else if (/[fFrR*@#>^]/.test(c)) out += 'x';
      else { out += '-'; bad.n++; }
    }
    return out;
  }
  function stretch(s, L) {
    if (!s) return rests(L);
    if (s.length === L) return s;
    if (s.length < L && L % s.length === 0) {
      const k = L / s.length;
      let out = '';
      for (let i = 0; i < s.length; i++) out += s.charAt(i) + rests(k - 1);
      return out;
    }
    return s.length > L ? s.slice(0, L) : s + rests(L - s.length);
  }
  function mergeRow(base, add, L) {
    const a = stretch(base, L), b = stretch(add, L);
    let out = '';
    for (let i = 0; i < L; i++) out += isHit(b.charAt(i)) ? b.charAt(i) : a.charAt(i);
    return out;
  }

  /* ==================== 音高 ==================== */
  const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const MAJ = [0, 2, 4, 5, 7, 9, 11];
  const DEG = ['1', '#1', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'];
  const mod = (a, n) => ((a % n) + n) % n;
  function flatKey(t) { return t === 5 || t === 10 || t === 3 || t === 8 || t === 1; }
  function pcName(pc, tonic) { return (flatKey(tonic || 0) ? FLAT : SHARP)[mod(pc, 12)]; }
  function midiName(m) { return SHARP[mod(m, 12)] + (Math.floor(m / 12) - 1); }
  function accOf(s) {
    let a = 0;
    for (let i = 0; i < s.length; i++) { const c = s.charAt(i); if (c === '#' || c === '♯') a++; else if (c === 'b' || c === '♭') a--; }
    return a;
  }
  /* 简谱「中音 1」所在的音：C–F 调放在 base 的八度，F#–B 调降一个八度，让常用音区居中 */
  function trackBase(inst, tonic) {
    const b = (INST[inst] || INST.melody).base + tonic;
    return tonic >= 6 ? b - 12 : b;
  }
  function parseKey(v) {
    const m = String(v).trim().match(/^([A-Ga-g])([#b♯♭]?)\s*(m|min|minor|小调)?/);
    if (!m) return null;
    let pc = mod(LETTER[m[1].toUpperCase()] + accOf(m[2]), 12);
    const minor = !!m[3];
    const label = m[1].toUpperCase() + m[2].replace('♯', '#').replace('♭', 'b') + (minor ? 'm' : '');
    if (minor) pc = mod(pc + 3, 12);
    return { tonic: pc, minor: minor, label: label };
  }
  function keyLabel(song) {
    const t = pcName(song.tonic, song.tonic);
    return song.minor ? (song.keyName || '') + ' 小调（1=' + t + '）' : '1=' + t;
  }
  /* 一个音：简谱 3 / #4 / 5, / 1' ，或音名 C4 / F#3 / Bb（不写八度就取离上一个音最近的） */
  function noteMidi(tok, base, prev) {
    let m = tok.match(/^([#b♯♭]*)([1-7])([',’‘，^ˊ.·]*)$/);
    if (m) {
      let o = 0;
      for (let i = 0; i < m[3].length; i++) { const c = m[3].charAt(i); if (c === ',' || c === '，') o--; else if (c === '.' || c === '·') { /* 忽略 */ } else o++; }
      return base + MAJ[Number(m[2]) - 1] + accOf(m[1]) + o * 12;
    }
    m = tok.match(/^([A-Ga-g])([#b♯♭]?)(-?\d)?$/);
    if (m) {
      const pc = mod(LETTER[m[1].toUpperCase()] + accOf(m[2]), 12);
      if (m[3] !== undefined) return 12 * (Number(m[3]) + 1) + pc;
      const ref = prev || base;
      let best = 0, bd = 99;
      for (let o = -1; o <= 1; o++) {
        const c = 12 * Math.floor(ref / 12) + pc + o * 12;
        if (Math.abs(c - ref) < bd) { bd = Math.abs(c - ref); best = c; }
      }
      return best;
    }
    return null;
  }
  function degreeOf(midi, tonic, base) {
    const off = midi - base, pc = mod(off, 12);
    const o = Math.floor(off / 12) + (DEG[pc].length > 1 && DEG[pc].charAt(0) === 'b' && pc === 11 ? 1 : 0);
    return { d: DEG[pc], o: Math.floor(off / 12) + (o - Math.floor(off / 12)) };
  }
  function jianpu(midi, base) {
    const off = midi - base, pc = mod(off, 12), o = Math.floor(off / 12);
    return DEG[pc] + (o > 0 ? new Array(o + 1).join("'") : o < 0 ? new Array(-o + 1).join(',') : '');
  }

  /* ==================== 和弦 ==================== */
  const QUAL = [
    ['maj7', [0, 4, 7, 11]], ['M7', [0, 4, 7, 11]], ['Δ7', [0, 4, 7, 11]], ['Δ', [0, 4, 7, 11]],
    ['maj9', [0, 4, 7, 11, 14]], ['m7b5', [0, 3, 6, 10]], ['m7-5', [0, 3, 6, 10]], ['ø', [0, 3, 6, 10]],
    ['dim7', [0, 3, 6, 9]], ['madd9', [0, 3, 7, 14]], ['add9', [0, 4, 7, 14]], ['add2', [0, 2, 4, 7]],
    ['7sus4', [0, 5, 7, 10]], ['sus4', [0, 5, 7]], ['sus2', [0, 2, 7]], ['sus', [0, 5, 7]],
    ['m11', [0, 3, 7, 10, 14]], ['m9', [0, 3, 7, 10, 14]], ['m7', [0, 3, 7, 10]], ['m6', [0, 3, 7, 9]],
    ['min', [0, 3, 7]], ['dim', [0, 3, 6]], ['aug', [0, 4, 8]], ['+', [0, 4, 8]],
    ['13', [0, 4, 7, 10, 14]], ['11', [0, 4, 7, 10, 14]], ['9', [0, 4, 7, 10, 14]], ['7', [0, 4, 7, 10]],
    ['6', [0, 4, 7, 9]], ['5', [0, 7]], ['m', [0, 3, 7]], ['-', [0, 3, 7]], ['', [0, 4, 7]]
  ];
  const CH_CACHE = {};
  function chordInfo(name) {
    if (!name) return null;
    if (CH_CACHE[name] !== undefined) return CH_CACHE[name];
    const m = String(name).replace(/♯/g, '#').replace(/♭/g, 'b').match(/^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/);
    let out = null;
    if (m) {
      const root = mod(LETTER[m[1]] + accOf(m[2]), 12);
      const rest = m[3];
      for (let i = 0; i < QUAL.length; i++) {
        if (rest === QUAL[i][0]) {
          out = { name: name, root: root, q: QUAL[i][0], ivs: QUAL[i][1], bass: m[4] ? mod(LETTER[m[4]] + accOf(m[5]), 12) : root };
          break;
        }
      }
    }
    CH_CACHE[name] = out;
    return out;
  }
  function isChord(tok) { return !!chordInfo(tok); }
  function chordPcs(ci) { const s = {}; ci.ivs.forEach(i => { s[mod(ci.root + i, 12)] = 1; }); s[ci.bass] = 1; return Object.keys(s).map(Number); }
  function qClass(ci) {
    const q = ci.q, iv = ci.ivs;
    if (q === '5') return 'p5';
    if (q === 'dim' || q === 'dim7' || q === 'm7b5' || q === 'm7-5' || q === 'ø') return 'dim';
    if (/sus2/.test(q)) return 'sus2';
    if (/sus/.test(q)) return 'sus4';
    const minor = iv.indexOf(3) >= 0;
    if (iv.indexOf(11) >= 0) return minor ? 'm7' : 'maj7';
    if (iv.indexOf(10) >= 0) return minor ? 'm7' : '7';
    return minor ? 'm' : 'maj';
  }
  /* 吉他：常用开放和弦按表，其余用横按（E 型 / A 型） */
  const STR = [40, 45, 50, 55, 59, 64];
  const OPEN = {
    C: 'x32010', Cmaj7: 'x32000', C7: 'x32310', Cadd9: 'x32033', Csus2: 'x30013', Csus4: 'x33011', 'C/E': '032010', 'C/G': '332010',
    D: 'xx0232', Dm: 'xx0231', D7: 'xx0212', Dm7: 'xx0211', Dsus4: 'xx0233', Dsus2: 'xx0230', Dmaj7: 'xx0222', 'D/F#': '200232',
    E: '022100', Em: '022000', E7: '020100', Em7: '022030', Esus4: '022200', Emaj7: '021100',
    F: '133211', Fmaj7: 'xx3210', F7: '131211', Fm: '133111', 'F/C': 'x33211',
    G: '320003', G7: '320001', Gmaj7: '320002', Gsus4: '330013', 'G/B': 'x20003', G6: '320000',
    A: 'x02220', Am: 'x02210', A7: 'x02020', Am7: 'x02010', Asus4: 'x02230', Asus2: 'x02200', Amaj7: 'x02120', 'Am/G': '3x2210',
    B7: 'x21202', Bm: 'x24432', B: 'x24442', Bb: 'x13331', Bm7: 'x20202', Em9: '022032'
  };
  const SHAPE_E = { maj: [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], 7: [0, 2, 0, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0], maj7: [0, 2, 1, 1, 0, 0], sus4: [0, 2, 2, 2, 0, 0], p5: [0, 2, 2, -1, -1, -1] };
  const SHAPE_A = { maj: [-1, 0, 2, 2, 2, 0], m: [-1, 0, 2, 2, 1, 0], 7: [-1, 0, 2, 0, 2, 0], m7: [-1, 0, 2, 0, 1, 0], maj7: [-1, 0, 2, 1, 2, 0], sus4: [-1, 0, 2, 2, 3, 0], sus2: [-1, 0, 2, 2, 0, 0], dim: [-1, 0, 1, 2, 1, -1], p5: [-1, 0, 2, 2, -1, -1] };
  const GV = {};
  function gtrVoicing(name) {
    if (GV[name]) return GV[name];
    const ci = chordInfo(name);
    if (!ci) return null;
    let frets = null;
    const key = pcName(ci.root, ci.root === 10 || ci.root === 3 || ci.root === 8 || ci.root === 1 ? 5 : 0) + ci.q + (ci.bass !== ci.root ? '/' + pcName(ci.bass, 5) : '');
    const tab = OPEN[name] || OPEN[key] || OPEN[key.replace('#', 'b')];
    if (tab) frets = tab.split('').map(c => c === 'x' ? -1 : Number(c));
    if (!frets) {
      const qc = qClass(ci);
      const fe = mod(ci.root - 4, 12), fa = mod(ci.root - 9, 12);
      const useA = !SHAPE_E[qc] || (SHAPE_A[qc] && (fa < fe || fe === 0 && false) && fa > 0) || fe > 7;
      const shape = useA ? SHAPE_A[qc] || SHAPE_A.maj : SHAPE_E[qc] || SHAPE_E.maj;
      const f = useA ? (fa === 0 ? 12 : fa) : fe;
      frets = shape.map(v => v < 0 ? -1 : v + (f > 9 ? f - 12 : f));
      if (frets.some(v => v < -1)) frets = shape.map(v => v < 0 ? -1 : v + f);
    }
    if (ci.bass !== ci.root && !OPEN[name] && !OPEN[key]) {
      for (let s = 0; s < 3; s++) {
        if (frets[s] < 0) continue;
        const want = STR[s] + mod(ci.bass - STR[s], 12);
        if (want - STR[s] <= 5) { frets[s] = want - STR[s]; for (let k = 0; k < s; k++) frets[k] = -1; }
        break;
      }
    }
    const notes = [], strs = [];
    frets.forEach((f, s) => { if (f >= 0) { notes.push(STR[s] + f); strs.push(s); } });
    const played = frets.filter(f => f > 0);
    const lo = played.length ? Math.min.apply(null, played) : 1;
    GV[name] = { frets: frets, notes: notes, strs: strs, pos: Math.max(...frets) > 4 ? lo : 1 };
    return GV[name];
  }
  function keysVoicing(ci) {
    let r = 48 + ci.root;
    while (r < 55) r += 12;
    return ci.ivs.map(i => r + (i >= 12 ? i - 12 : i)).sort((a, b) => a - b);
  }
  function bassRoot(pc) { return 28 + mod(pc - 4, 12); }
  function keysBass(pc) { return 36 + mod(pc, 12); }
  function diatonic(tonic, minor) {
    const n = pc => pcName(mod(tonic + pc, 12), tonic);
    const base = [n(0), n(2) + 'm', n(4) + 'm', n(5), n(7), n(9) + 'm'];
    const ext = [n(7) + '7', n(5) + 'maj7', n(2) + 'm7', n(9) + 'm7', n(0) + 'maj7', n(4) + '7', n(10), n(7) + 'sus4', n(0) + 'add9', n(11) + 'dim'];
    return minor ? [base[5], base[3], base[0], base[4], base[1], base[2]].concat(ext) : base.concat(ext);
  }

  /* ==================== 节奏型（吉他 / 键盘 / 贝斯） ==================== */
  const PAT_RE = {
    guitar: /^[DUXdux\-.123456Bb↓↑×✕·]+$/,
    keys: /^[xXb13578\-.·]+$/,
    bass: /^[Rr35789\-.·]+$/
  };
  function isPattern(raw, inst) {
    const re = PAT_RE[inst];
    if (!re || /\s|_/.test(raw) || raw.length < 4) return false;
    if (!re.test(raw)) return false;
    if (inst === 'keys' && !/[xXb]/.test(raw) && /^[13578\-.]+$/.test(raw) && raw.replace(/[-.]/g, '').length < 2) return false;
    return true;
  }
  function normPattern(raw, inst) {
    let s = String(raw).replace(/·/g, '-');
    if (inst === 'guitar') s = s.replace(/↓/g, 'D').replace(/↑/g, 'U').replace(/[×✕]/g, 'X').replace(/d/g, 'D').replace(/u/g, 'U').replace(/x/g, 'X').replace(/b/g, 'B');
    if (inst === 'bass') s = s.replace(/r/g, 'R').replace(/9/g, '8');
    return s;
  }
  const PAT_NAMES = {
    guitar: [
      ['D---------------', '全音符一下'], ['D-------D-------', '二分音符'], ['D---D---D---D---', '四分下扫'],
      ['D-U-D-U-D-U-D-U-', '八分上下扫'], ['D---D-U---U-D-U-', '民谣万能型'], ['D-X-D-X-D-X-D-X-', '下扫 + 切音'],
      ['X-U-X-U-X-U-X-U-', '反拍切音'], ['D-XUD-XUD-XUD-XU', '放克切音'], ['D-D-D-D-D-D-D-D-', '八分强力'],
      ['B-3-2-3-1-3-2-3-', '分解和弦'], ['B---3-2-1-2-3-2-', '慢分解'], ['--U---U---U---U-', '雷鬼反拍']
    ],
    keys: [
      ['x---------------', '全音符长音'], ['X-------x-------', '二分 + 左手低音'], ['X---x---x---x---', '四分柱式'],
      ['b---x-x-b---x-x-', '低音 + 和弦'], ['1-3-5-8-5-3-1-3-', '分解和弦'], ['1-5-8-5-3-5-8-5-', '抒情分解'],
      ['x--x--x---x--x--', '切分和弦'], ['--x---x---x---x-', '反拍和弦'], ['x-x-x-x-x-x-x-x-', '八分柱式']
    ],
    bass: [
      ['R---------------', '全音符根音'], ['R-------R-------', '二分根音'], ['R---R---R---R---', '四分根音'],
      ['R-R-R-R-R-R-R-R-', '八分根音'], ['R---5---R---5---', '根音 + 五音'], ['R-----R-R---5---', '跟着底鼓'],
      ['R--8--R-5--7R-8-', '放克'], ['R-8-R-8-R-8-R-8-', '八度跳'], ['R---3---5---3---', '琶音行走']
    ]
  };

  /* ==================== 风格模板 ==================== */
  const STYLES = {
    pop: {
      name: '流行', bpm: 96, prog: ['C', 'G', 'Am', 'F'],
      guitar: 'D---D-U---U-D-U-', keys: 'X---x---X---x---', bass: 'R-----R-R---5---',
      drums: { HH: 'x-x-x-x-x-x-x-x-', SD: '----x-------x---', KD: 'x-----x-x-------' }
    },
    folk: {
      name: '民谣', bpm: 84, prog: ['C', 'G', 'Am', 'F'],
      guitar: 'B-3-2-3-1-3-2-3-', keys: 'x---------------', bass: 'R-------5-------',
      drums: { HH: 'x---x---x---x---', SD: '--------x-------', KD: 'x-------x-x-----' }
    },
    rock: {
      name: '摇滚', bpm: 132, prog: ['C', 'G', 'Am', 'F'],
      guitar: 'D-D-D-D-D-D-D-D-', keys: 'x-------x-------', bass: 'R-R-R-R-R-R-R-R-',
      drums: { HH: 'x-x-x-x-x-x-x-x-', SD: '----x-------x---', KD: 'x------xx-x-----' }
    },
    funk: {
      name: '放克', bpm: 104, prog: ['Am7', 'D7', 'Am7', 'D7'],
      guitar: 'D-XUD-XUD-XUD-XU', keys: '--x--x----x--x--', bass: 'R--8--R-5--7R-8-',
      drums: { HH: 'xxxxxxxxxxxxxxxx', SD: '----x--g-g--x---', KD: 'x--x--x---x--x--' }
    },
    ballad: {
      name: '抒情', bpm: 72, prog: ['C', 'Am', 'F', 'G'],
      guitar: 'B---3-2-1-2-3-2-', keys: '1-5-8-5-3-5-8-5-', bass: 'R---------------',
      drums: { HH: 'x---x---x---x---', SD: '----x-------x---', KD: 'x-------x-------' }
    },
    dance: {
      name: '舞曲', bpm: 120, prog: ['Am', 'F', 'C', 'G'],
      guitar: 'X-U-X-U-X-U-X-U-', keys: '--x---x---x---x-', bass: 'R-8-R-8-R-8-R-8-',
      drums: { HH: '--o---o---o---o-', SD: '----x-------x---', KD: 'x---x---x---x---' }
    },
    reggae: {
      name: '雷鬼', bpm: 80, prog: ['C', 'F', 'G', 'F'],
      guitar: '--U---U---U---U-', keys: '--x---x---x---x-', bass: 'R-----5-8---5---',
      drums: { HH: 'x-x-x-x-x-x-x-x-', SD: '--------x-------', KD: '--------x-------' }
    }
  };
  function stylePattern(style, inst, beats) {
    const st = STYLES[style] || STYLES.pop;
    if (beats === 4) return inst === 'drums' ? Object.assign({}, st.drums) : st[inst];
    const n = beats * 4;
    const at = (cells, ch) => { let s = ''; for (let i = 0; i < n; i++) s += cells.indexOf(i) >= 0 ? ch : '-'; return s; };
    const beatsAt = k => { const a = []; for (let i = 0; i < beats; i++) if (i % k === 0) a.push(i * 4); return a; };
    if (inst === 'guitar') { let s = ''; for (let i = 0; i < beats; i++) s += i === 0 ? 'D-' + '--' : 'D-U-'; return s; }
    if (inst === 'keys') return 'X' + rests(3) + (function () { let s = ''; for (let i = 1; i < beats; i++) s += 'x---'; return s; })();
    if (inst === 'bass') return beats === 6 ? 'R-----------5-----------'.slice(0, n) : at([0], 'R').slice(0, 8) + at([], '-').slice(0, n - 8);
    if (inst === 'drums') {
      const kd = at(beats === 6 ? [0, 12] : [0], 'x'), sd = at(beats === 6 ? [] : beatsAt(1).filter(c => c > 0), 'x');
      let hh = ''; for (let i = 0; i < n; i++) hh += i % 2 ? '-' : 'x';
      return { HH: hh, SD: beats === 6 ? at([12], 'x') : sd, KD: kd };
    }
    return '';
  }

  /* ==================== 解析文本谱 ==================== */
  const CHORD_KEYS = /^(和弦|chord|chords|ch)$/i;
  const LYRIC_KEYS = /^(歌词|词|lyric|lyrics)$/i;
  const META_RE = /^(name|title|曲名|歌名|bpm|tempo|速度|beats|拍号|time|key|调|调号)\s*[=:：]\s*(.+)$/i;

  function parseChordBar(raw) {
    const toks = String(raw).trim().split(/\s+/).filter(Boolean);
    if (!toks.length) return [];
    const out = [];
    toks.forEach((t, i) => {
      if (t === '-' || t === '—' || t === '%') return;
      if (/^(N\.?C\.?|NC|无)$/i.test(t)) { out.push({ at: i / toks.length, name: '' }); return; }
      out.push({ at: i / toks.length, name: t.replace(/♯/g, '#').replace(/♭/g, 'b') });
    });
    return out;
  }

  function parseNotesBar(raw, inst, base, beats, ctx) {
    const s = String(raw).trim();
    if (!s) return null;
    if (isPattern(s, inst)) return { k: 'p', pat: normPattern(s, inst) };
    let toks = s.split(/\s+/);
    if (toks.length !== beats) {
      if (toks.length > beats && toks.length % beats === 0) {
        const k = toks.length / beats, g = [];
        for (let i = 0; i < beats; i++) g.push(toks.slice(i * k, i * k + k).join('_'));
        toks = g;
      } else {
        ctx.beatWarn++;
        if (toks.length < beats) while (toks.length < beats) toks.push('0');
        else toks = toks.slice(0, beats);
      }
    }
    const ev = [];
    let last = null, tieIn = 0;
    toks.forEach((tok, bi) => {
      const els = tok.split(/[_＿]/);
      els.forEach((e, j) => {
        const st = bi + j / els.length, du = 1 / els.length;
        if (e === '-' || e === '—' || e === '－' || e === '~') {
          if (last) last.d += du;
          else if (!ev.length) tieIn += du;
          return;
        }
        if (e === '0' || e === '.' || e === 'r' || e === 'R' || e === '') { last = null; return; }
        const ms = [];
        e.replace(/[()（）\[\]]/g, '').split('+').forEach(p => {
          const m = noteMidi(p, base, ctx.prev);
          if (m === null) ctx.bad++;
          else { ms.push(m); ctx.prev = m; }
        });
        if (!ms.length) { last = null; return; }
        last = { s: st, d: du, m: ms };
        ev.push(last);
      });
    });
    return { k: 'n', ev: ev, tie: tieIn };
  }

  function parseScore(text) {
    const res = { song: null, warnings: [], errors: [], notes: [] };
    const meta = { name: '', bpm: 0, beats: 4, tonic: 0, minor: false, keyName: 'C' };
    const blocks = [], tracks = {}, order = [], unknown = [], lastBar = {};
    const ctx = { bad: 0, beatWarn: 0, prev: 0 };
    let cur = null;
    function block(name, rep) {
      cur = { name: name, rep: rep, rows: {}, seen: {}, last: '', gs: 0, groups: 0, gshort: [], cnt: {}, wg: {}, single: {} };
      blocks.push(cur);
    }
    /* 节奏型、鼓、和弦这类行，只写一小节就铺满这一组 */
    function repeatable(rk, bar) {
      if (rk === '_CH' || rk.charAt(0) === 'D') return true;
      if (rk.charAt(0) !== 'T') return false;
      const t = tracks[rk.slice(2)];
      return !!(t && bar && isPattern(String(bar).trim(), t.inst));
    }
    function maxLen() {
      let mx = 0;
      Object.keys(cur.rows).forEach(c => { if (c !== '_LY' && cur.rows[c].length > mx) mx = cur.rows[c].length; });
      return mx;
    }
    function closeGroup() {
      const mx = maxLen(), sh = [];
      Object.keys(cur.seen).forEach(c => {
        const row = cur.rows[c];
        if (!row || c === '_LY') return;
        if (cur.cnt[c] === 1 && repeatable(c, row[row.length - 1])) {
          const one = row[row.length - 1];
          while (row.length < mx) row.push(one);
          if (cur.wg[c] === 1) cur.single[c] = one;
        } else if (row.length < mx) sh.push(rowLabel(c));
      });
      return { mx: mx, sh: sh };
    }
    function groupFor(code) {
      if (cur.seen[code] && cur.last !== code) {
        const r = closeGroup();
        cur.groups++;
        if (r.sh.length) cur.gshort.push('第 ' + cur.groups + ' 行的 ' + r.sh.join('、'));
        cur.gs = r.mx;
        cur.seen = {};
        cur.cnt = {};
      }
      if (!cur.seen[code]) cur.wg[code] = (cur.wg[code] || 0) + 1;
      cur.seen[code] = 1;
      cur.last = code;
    }
    function rowLabel(rk) {
      if (rk === '_CH') return '和弦';
      if (rk === '_LY') return '歌词';
      const p = rk.split('|');
      return p[0] === 'D' ? (p[1] === '架子鼓' ? '' : p[1] + ' ') + p[2] : p[1];
    }
    function track(name, inst) {
      const id = name.replace(/\s+/g, '').toLowerCase();
      if (!tracks[id]) {
        tracks[id] = { id: id, name: name.trim(), inst: inst, timbre: timbreOf(inst, name) };
        order.push(id);
      }
      return tracks[id];
    }

    String(text || '').split(/\r?\n/).forEach((raw, ln) => {
      const line = raw.trim();
      if (/^\/\//.test(line)) { const nt = line.replace(/^\/\/\s*/, ''); if (nt && res.notes.length < 8) res.notes.push(nt); return; }
      if (!line || /^```/.test(line)) return;
      let m = line.match(/^[\[【]\s*(.+?)\s*[\]】]$/);
      if (m) {
        let nm = m[1], rep = 1;
        const r = nm.match(/^(.*?)\s*(?:[x×X*]\s*(\d+)|[（(]\s*[x×X*]?\s*(\d+)\s*遍?\s*[)）])$/);
        if (r) { nm = r[1]; rep = Number(r[2] || r[3]) || 1; }
        block(nm.trim(), Math.max(1, Math.min(16, rep)));
        return;
      }
      if (line.charAt(0) === '#') { if (!meta.name && !blocks.length) meta.name = line.replace(/^#+\s*/, ''); return; }
      m = line.match(/^1\s*=\s*([A-Ga-g][#b♯♭]?)/);
      if (m) { const k = parseKey(m[1]); if (k) { meta.tonic = k.tonic; meta.keyName = k.label; } return; }
      m = line.match(META_RE);
      if (m) {
        const k = m[1].toLowerCase(), v = m[2].trim();
        if (/name|title|曲名|歌名/.test(k)) meta.name = v;
        else if (/bpm|tempo|速度/.test(k)) { const bn = v.match(/\d+/); if (bn) meta.bpm = Math.max(30, Math.min(260, Number(bn[0]))); }
        else if (/key|调/.test(k)) {
          const kk = parseKey(v.replace(/^1\s*=\s*/, ''));
          if (kk) { meta.tonic = kk.tonic; meta.minor = kk.minor; meta.keyName = kk.label; }
        } else { const bt = v.match(/^(\d+)/); if (bt) meta.beats = Math.max(2, Math.min(7, Number(bt[1]))); }
        return;
      }
      m = line.match(/^([^:：|｜]{1,16}?)\s*[:：]\s*(.*)$/);
      if (!m) { if (/[xo\-]{4,}|[1-7]\s+[1-7]/.test(line)) unknown.push(ln + 1); return; }
      const key = m[1].trim(), body = m[2];
      let rk = '', kind = '';
      if (CHORD_KEYS.test(key)) { rk = '_CH'; kind = 'ch'; }
      else if (LYRIC_KEYS.test(key)) { rk = '_LY'; kind = 'ly'; }
      else if (DALIAS[normKey(key)]) { track('架子鼓', 'drums'); rk = 'D|架子鼓|' + DALIAS[normKey(key)]; kind = 'dr'; }
      else {
        const dm = key.match(/^(.+?)[\s.·:]+([A-Za-z0-9一-龥]+)$/);
        if (dm && instOf(dm[1]) === 'drums' && DALIAS[normKey(dm[2])]) {
          const tn = /^(架子鼓|鼓|鼓组|drums?|drum\s*kit|kit)$/i.test(dm[1].trim()) ? '架子鼓' : dm[1].trim();
          track(tn, 'drums');
          rk = 'D|' + tn + '|' + DALIAS[normKey(dm[2])];
          kind = 'dr';
        } else {
          const inst = instOf(key);
          if (inst && inst !== 'drums') { const t = track(key, inst); rk = 'T|' + t.id; kind = 'tr'; }
          else if (inst === 'drums') { return; }
        }
      }
      if (!rk) { if (/[xo\-]{4,}|[1-7]\s+[1-7]|\|/.test(body)) unknown.push(ln + 1); return; }
      if (!cur) block('', 1);
      let parts;
      if (kind === 'ch' && !/[|｜]/.test(body)) parts = body.trim().split(/\s+/).filter(Boolean);
      else parts = body.split(/[|｜¦]/).map(x => x.trim());
      while (parts.length && !parts[0] && kind !== 'ly') parts.shift();
      while (parts.length && !parts[parts.length - 1]) parts.pop();
      groupFor(rk);
      const row = cur.rows[rk] || (cur.rows[rk] = []);
      if (row.length < cur.gs) { while (row.length < cur.gs) row.push(kind === 'ly' ? '' : null); lastBar[rk] = ''; }
      parts.forEach(p => {
        let bar = p;
        if (/^[%％]+$/.test(p) && kind !== 'ly') bar = lastBar[rk] !== undefined ? lastBar[rk] : '';
        row.push(bar);
        if (kind !== 'ly') lastBar[rk] = bar;
      });
      cur.cnt[rk] = (cur.cnt[rk] || 0) + parts.length;
    });

    if (unknown.length) res.warnings.push('第 ' + unknown.slice(0, 5).join('、') + (unknown.length > 5 ? ' 等' : '') + ' 行没认出乐器名，已跳过。');

    /* 组装 */
    const beats = meta.beats;
    const tlist = order.map(id => tracks[id]);
    tlist.forEach(t => { t.bars = []; });
    const chords = [], lyrics = [], sections = [];
    let total = 0, cut = false;
    const drumBad = { n: 0 };
    blocks.forEach((bk, bi) => {
      cur = bk;
      const last = closeGroup();
      const keys = Object.keys(bk.rows);
      let nb = 0;
      keys.forEach(k => { if (bk.rows[k].length > nb) nb = bk.rows[k].length; });
      if (!nb) { if (bk.name) res.warnings.push('段落「' + bk.name + '」里没有内容，已跳过。'); return; }
      const label = bk.name || (blocks.length > 1 ? '第 ' + (bi + 1) + ' 段' : '全曲');
      const short = [];
      keys.forEach(k => {
        const row = bk.rows[k];
        if (k === '_LY') return;
        if (bk.single[k] !== undefined && bk.wg[k] === 1) { while (row.length < nb) row.push(bk.single[k]); return; }
        if (row.length < nb && bk.seen[k] && last.sh.indexOf(rowLabel(k)) < 0) short.push(rowLabel(k) + ' ' + row.length);
        else if (row.length < nb && bk.seen[k]) short.push(rowLabel(k) + ' ' + row.length);
      });
      if (bk.gshort.length) res.warnings.push('段落「' + label + '」' + bk.gshort.join('；') + ' 比同一行的其他乐器少写了小节，按休止补齐。');
      if (short.length) res.warnings.push('段落「' + label + '」有 ' + nb + ' 小节，但 ' + short.join('、') + ' 小节，后面按休止补齐。');
      const out = [];
      for (let b = 0; b < nb; b++) {
        const one = { ch: [], ly: '', t: {} };
        if (bk.rows._CH) one.ch = bk.rows._CH[b] ? parseChordBar(bk.rows._CH[b]) : [];
        if (bk.rows._LY) one.ly = bk.rows._LY[b] || '';
        tlist.forEach(t => {
          if (t.inst === 'drums') {
            const rs = {};
            let L = 0, any = false;
            keys.forEach(k => {
              const p = k.split('|');
              if (p[0] !== 'D' || p[1].replace(/\s+/g, '').toLowerCase() !== t.id) return;
              const v = bk.rows[k][b];
              if (v === null || v === undefined || v === '') return;
              rs[p[2]] = cleanDrum(v, p[2], drumBad);
              if (rs[p[2]].length > L) L = rs[p[2]].length;
              any = true;
            });
            if (!any) return;
            const merged = {};
            Object.keys(rs).forEach(c => {
              const tgt = c === 'HO' ? 'HH' : c === 'GH' ? 'SD' : c;
              merged[tgt] = merged[tgt] ? mergeRow(merged[tgt], rs[c], L) : stretch(rs[c], L);
            });
            Object.keys(merged).forEach(c => { if (!/[xog]/.test(merged[c])) delete merged[c]; });
            if (!Object.keys(merged).length) return;
            one.t[t.id] = { k: 'd', L: L, rows: merged };
          } else {
            const row = bk.rows['T|' + t.id];
            if (!row || row[b] === null || row[b] === undefined) return;
            const c = parseNotesBar(row[b], t.inst, trackBase(t.inst, meta.tonic), beats, ctx);
            if (c) one.t[t.id] = c;
          }
        });
        out.push(one);
      }
      for (let r = 0; r < bk.rep; r++) {
        if (total + nb > 400) { cut = true; break; }
        const from = total;
        out.forEach(o => {
          const c = JSON.parse(JSON.stringify(o));
          chords[total] = c.ch;
          lyrics[total] = c.ly;
          tlist.forEach(t => { t.bars[total] = c.t[t.id] || null; });
          total++;
        });
        sections.push({ name: label + (bk.rep > 1 ? ' · 第' + (r + 1) + '遍' : ''), base: label, ri: r, rn: bk.rep, from: from, to: total - 1 });
      }
    });
    if (cut) res.warnings.push('谱子超过 400 小节，后面的部分没有导入。');
    if (drumBad.n || ctx.bad) res.warnings.push('有 ' + (drumBad.n + ctx.bad) + ' 个不认识的符号，按休止处理。');
    if (ctx.beatWarn) res.warnings.push('有 ' + ctx.beatWarn + ' 个小节的拍数和 beats=' + beats + ' 对不上，已补休止或截掉多余的拍。');
    if (!total || !tlist.length) {
      res.errors.push('没有认出任何乐器的小节。每行要写成「乐器名: 小节 | 小节」，例如：主旋律: 3 2 1 2 | 5 - - -');
      return res;
    }
    const song = {
      name: meta.name || '导入的曲子', bpm: meta.bpm || 90, beats: beats, tonic: meta.tonic, minor: meta.minor, keyName: meta.keyName,
      bars: total, sections: sections, chords: chords, lyrics: lyrics.some(Boolean) ? lyrics : null,
      tracks: tlist.map(t => ({ id: t.id, name: t.name, inst: t.inst, timbre: t.timbre, vol: 1, bars: t.bars.slice(0, total).concat([]) }))
    };
    for (let i = 0; i < total; i++) song.tracks.forEach(t => { if (t.bars[i] === undefined) t.bars[i] = null; });
    song.tracks.sort((a, b) => INST_ORDER.indexOf(a.inst) - INST_ORDER.indexOf(b.inst));
    fixTies(song);
    const nEv = song.tracks.reduce((a, t) => a + t.bars.filter(Boolean).length, 0);
    if (!nEv) { res.errors.push('认出了 ' + total + ' 个小节，但里面没有音。'); return res; }
    if (res.warnings.length > 8) res.warnings = res.warnings.slice(0, 8).concat(['……还有 ' + (res.warnings.length - 8) + ' 条提示']);
    res.song = song;
    return res;
  }
  /* 小节开头的 - 接住上一小节最后一个音 */
  function fixTies(song) {
    song.tracks.forEach(t => {
      for (let b = 1; b < t.bars.length; b++) {
        const c = t.bars[b];
        if (!c || c.k !== 'n' || !c.tie) continue;
        const p = t.bars[b - 1];
        if (p && p.k === 'n' && p.ev.length) {
          const l = p.ev[p.ev.length - 1];
          if (Math.abs(l.s + l.d - song.beats) < 1e-6) l.d += c.tie;
        }
      }
    });
  }

  /* ==================== 展开成演奏事件 ==================== */
  const EVC = new WeakMap();
  function touch(track) { EVC.delete(track); }
  function chordAt(song, b, s) {
    for (let i = b; i >= 0; i--) {
      const cs = song.chords[i];
      if (!cs || !cs.length) continue;
      let pick = null;
      for (let k = 0; k < cs.length; k++) {
        const at = cs[k].at * song.beats;
        if (i < b || at <= s + 1e-6) pick = cs[k];
      }
      if (pick) return pick.name;
    }
    return pcName(song.tonic, song.tonic) + (song.minor ? '' : '');
  }
  function expPc(m) { return { t: 'pc', pc: mod(m, 12) }; }
  function barEvents(song, ti, b) {
    const tr = song.tracks[ti];
    if (!tr) return [];
    let cache = EVC.get(tr);
    if (!cache) { cache = []; EVC.set(tr, cache); }
    if (cache[b]) return cache[b];
    const c = tr.bars[b], beats = song.beats, ev = [];
    if (!c) { cache[b] = ev; return ev; }
    if (c.k === 'd') {
      const L = c.L || 16;
      Object.keys(c.rows).forEach(code => {
        const r = c.rows[code];
        for (let i = 0; i < r.length; i++) {
          const ch = r.charAt(i);
          if (!isHit(ch)) continue;
          const drum = ch === 'o' && code === 'HH' ? 'OH' : ch === 'g' && code === 'SD' ? 'GH' : code;
          ev.push({ s: i / L * beats, d: 0, kind: 'drum', drum: drum, cell: i, row: code, exp: { t: 'drum', drum: CANON[drum] || drum } });
        }
      });
    } else if (c.k === 'n') {
      c.ev.forEach((e, i) => {
        ev.push({ s: e.s, d: e.d, kind: 'note', m: e.m, idx: i, exp: e.m.length > 1 ? { t: 'chord', pcs: e.m.map(x => mod(x, 12)) } : expPc(e.m[0]) });
      });
    } else if (c.k === 'p') {
      const pat = c.pat, n = pat.length, cell = beats / n;
      const ends = (i, group) => {
        for (let j = i + 1; j < n; j++) {
          const q = pat.charAt(j);
          if (q === '.') return j * cell;
          if (q === '-') continue;
          if (!group || group(q)) return j * cell;
        }
        return beats;
      };
      for (let i = 0; i < n; i++) {
        const q = pat.charAt(i);
        if (q === '-' || q === '.') continue;
        const s = i * cell, name = chordAt(song, b, s), ci = chordInfo(name) || chordInfo('C');
        if (tr.inst === 'guitar') {
          const v = gtrVoicing(name) || gtrVoicing('C');
          const d = ends(i) - s;
          if (q === 'D') ev.push({ s: s, d: d, kind: 'strum', dir: 'D', m: v.notes, ch: name, cell: i, exp: { t: 'dir', dir: 'D' } });
          else if (q === 'U') ev.push({ s: s, d: d, kind: 'strum', dir: 'U', m: v.notes.slice(-4).reverse(), ch: name, cell: i, exp: { t: 'dir', dir: 'U' } });
          else if (q === 'X') ev.push({ s: s, d: 0.06, kind: 'mute', ch: name, cell: i, exp: { t: 'dir', dir: 'X' } });
          else {
            let note;
            if (q === 'B') note = v.notes[0];
            else {
              const si = 6 - Number(q), f = v.frets[si];
              note = f >= 0 ? STR[si] + f : v.notes[Math.min(v.notes.length - 1, Math.max(0, v.notes.length - Number(q)))];
            }
            ev.push({ s: s, d: Math.min(d, beats - s), kind: 'pick', m: [note], ch: name, cell: i, exp: { t: 'dir', dir: 'P' } });
          }
        } else if (tr.inst === 'keys') {
          const right = keysVoicing(ci);
          const isR = x => x !== 'b';
          if (q === 'x' || q === 'X') {
            const d = ends(i, isR) - s;
            ev.push({ s: s, d: d, kind: 'kchord', m: right, ch: name, cell: i, exp: { t: 'chord', pcs: chordPcs(ci) } });
            if (q === 'X') ev.push({ s: s, d: ends(i, x => x === 'b' || x === 'X') - s, kind: 'kbass', m: [keysBass(ci.bass)], ch: name, cell: i, auto: true });
          } else if (q === 'b') {
            ev.push({ s: s, d: ends(i, x => x === 'b' || x === 'X') - s, kind: 'note', m: [keysBass(ci.bass)], ch: name, cell: i, exp: expPc(ci.bass) });
          } else {
            const deg = q === '1' || q === '8' ? 0 : q === '3' ? ci.ivs[1] : q === '5' ? (ci.ivs[2] !== undefined ? ci.ivs[2] : 7) : q === '7' ? (ci.ivs[3] !== undefined ? ci.ivs[3] : 10) : 0;
            let r = right[0] - mod(right[0] - (48 + ci.root), 12);
            while (r < 55) r += 12;
            const mm = r + deg + (q === '8' ? 12 : 0);
            ev.push({ s: s, d: ends(i, isR) - s, kind: 'note', m: [mm], ch: name, cell: i, exp: expPc(mm) });
          }
        } else if (tr.inst === 'bass') {
          const r = bassRoot(ci.bass);
          const iv = q === 'R' ? 0 : q === '3' ? ci.ivs[1] : q === '5' ? (ci.ivs[2] !== undefined ? ci.ivs[2] : 7) : q === '7' ? (ci.ivs[3] !== undefined ? ci.ivs[3] : 10) : 12;
          const mm = q === 'R' || q === '8' ? r + iv : bassRoot(ci.root) + iv;
          ev.push({ s: s, d: Math.max(0.1, ends(i) - s - 0.03), kind: 'note', m: [mm], ch: name, cell: i, exp: expPc(mm) });
        }
      }
    }
    ev.sort((a, b2) => a.s - b2.s);
    cache[b] = ev;
    return ev;
  }

  /* ==================== 导出文本 ==================== */
  function fmtBeat(evs, bs, beats, base) {
    const starts = [], bounds = [];
    evs.forEach(e => {
      if (e.s >= bs - 1e-6 && e.s < bs + 1 - 1e-6) starts.push(e);
      const end = e.s + e.d;
      if (end > bs + 1e-6 && end < bs + 1 - 1e-6) bounds.push(end - bs);
    });
    const pts = starts.map(e => e.s - bs).concat(bounds);
    let div = 1;
    for (const d of [1, 2, 3, 4, 6, 8]) { if (pts.every(p => Math.abs(p * d - Math.round(p * d)) < 1e-4)) { div = d; break; } div = 8; }
    const els = [];
    for (let j = 0; j < div; j++) {
      const t = bs + j / div;
      const st = starts.filter(e => Math.abs(e.s - t) < 1e-4);
      if (st.length) { els.push(st[0].m.map(m => jianpu(m, base)).join('+')); continue; }
      const on = evs.some(e => e.s < t - 1e-4 && e.s + e.d > t + 1e-4);
      els.push(on ? '-' : '0');
    }
    return els.join('_');
  }
  function barText(song, tr, b) {
    const c = tr.bars[b];
    if (!c) return tr.inst === 'drums' ? '' : rests(song.beats).split('').map(() => '0').join(' ');
    if (c.k === 'p') return c.pat;
    if (c.k === 'n') {
      const base = trackBase(tr.inst, song.tonic), toks = [];
      for (let i = 0; i < song.beats; i++) toks.push(fmtBeat(c.ev, i, song.beats, base));
      return toks.join(' ');
    }
    return '';
  }
  function chordText(song, b) {
    const cs = song.chords[b] || [];
    if (!cs.length) return '-';
    if (cs.length === 1 && cs[0].at === 0) return cs[0].name || 'NC';
    let div = 1;
    for (const d of [1, 2, 4, 8]) { if (cs.every(c => Math.abs(c.at * d - Math.round(c.at * d)) < 1e-4)) { div = d; break; } div = 8; }
    const t = [];
    for (let j = 0; j < div; j++) { const c = cs.filter(x => Math.abs(x.at - j / div) < 1e-4)[0]; t.push(c ? (c.name || 'NC') : '-'); }
    return t.join(' ');
  }
  /* 一行写成文本：整段都一样的只写一小节（导入时会铺满整段），和上一小节一样的写 % */
  function rowCells(sec, fn, canSingle) {
    const all = [];
    for (let b = sec.from; b <= sec.to; b++) all.push(fn(b));
    const single = canSingle && all.length > 1 && all.every(v => v === all[0]);
    return { all: all, single: single };
  }
  function emit(out, label, rc, g, per) {
    if (rc.single) { if (g === 0) out.push(label + ': ' + rc.all[0]); return; }
    const cells = [];
    for (let i = g; i < Math.min(rc.all.length, g + per); i++) cells.push(i > 0 && rc.all[i] === rc.all[i - 1] && rc.all[i] !== '' ? '%' : rc.all[i]);
    out.push(label + ': ' + cells.join(' | '));
  }
  function sectionLines(song, sec) {
    const out = [];
    const nb = sec.to - sec.from + 1, per = 4;
    const inSec = b => b >= sec.from && b <= sec.to;
    const hasCh = song.chords.some((c, i) => inSec(i) && c && c.length);
    const chRow = hasCh ? rowCells(sec, b => chordText(song, b), true) : null;
    const rows = [];
    song.tracks.forEach(tr => {
      let any = false;
      for (let b = sec.from; b <= sec.to; b++) if (tr.bars[b]) any = true;
      if (!any) return;
      if (tr.inst === 'drums') {
        const prefix = tr.name === '架子鼓' ? '' : tr.name + ' ';
        DRUM_ROWS.forEach(code => {
          let used = false;
          for (let b = sec.from; b <= sec.to; b++) { const c = tr.bars[b]; if (c && c.rows[code] && /[xog]/.test(c.rows[code])) used = true; }
          if (!used && !(code === 'HH' || code === 'SD' || code === 'KD')) return;
          rows.push([prefix + code, rowCells(sec, b => { const c = tr.bars[b]; return c ? (c.rows[code] || rests(c.L || 16)) : rests(16); }, true)]);
        });
      } else {
        rows.push([tr.name, rowCells(sec, b => barText(song, tr, b), tr.inst !== 'melody' && tr.bars.slice(sec.from, sec.to + 1).every(c => c && c.k === 'p'))]);
      }
    });
    for (let g = 0; g < nb; g += per) {
      if (chRow) emit(out, '和弦', chRow, g, per);
      if (song.lyrics) {
        const ly = [];
        for (let b = sec.from + g; b <= Math.min(sec.to, sec.from + g + per - 1); b++) ly.push(song.lyrics[b] || '');
        if (ly.some(Boolean)) out.push('歌词: ' + ly.join(' | '));
      }
      rows.forEach(r => emit(out, r[0], r[1], g, per));
    }
    return out;
  }
  function toText(song) {
    const L = ['# ' + song.name, 'bpm=' + song.bpm, 'key=' + (song.minor ? song.keyName : pcName(song.tonic, song.tonic))];
    if (song.beats !== 4) L.push('beats=' + song.beats);
    const secs = song.sections && song.sections.length ? song.sections : [{ name: '全曲', base: '全曲', ri: 0, rn: 1, from: 0, to: song.bars - 1 }];
    for (let i = 0; i < secs.length; i++) {
      const s = secs[i], lines = sectionLines(song, s);
      let rep = 1;
      if (s.rn > 1 && s.ri === 0) {
        const body = lines.join('\n');
        while (i + rep < secs.length && secs[i + rep].base === s.base && secs[i + rep].ri === rep && sectionLines(song, secs[i + rep]).join('\n') === body) rep++;
      }
      L.push('');
      L.push('[' + (s.base || s.name) + (rep > 1 ? ' x' + rep : '') + ']');
      lines.forEach(l => L.push(l));
      i += rep - 1;
    }
    return L.join('\n') + '\n';
  }

  /* ==================== 编配与创作 ==================== */
  function uniqueName(song, inst) {
    const base = INST[inst].name;
    if (!song.tracks.some(t => t.name === base)) return base;
    for (let i = 2; i < 20; i++) if (!song.tracks.some(t => t.name === base + ' ' + i)) return base + ' ' + i;
    return base + ' ' + Date.now() % 100;
  }
  function addTrack(song, inst, name) {
    const nm = name || uniqueName(song, inst);
    let id = nm.replace(/\s+/g, '').toLowerCase(), k = 2;
    while (song.tracks.some(x => x.id === id)) id = nm.replace(/\s+/g, '').toLowerCase() + '_' + (k++);
    const t = { id: id, name: nm, inst: inst, timbre: timbreOf(inst, nm) === inst ? TIMBRES[inst][0][0] : timbreOf(inst, nm), vol: 1, bars: [] };
    for (let i = 0; i < song.bars; i++) t.bars.push(null);
    let at = song.tracks.length;
    for (let i = song.tracks.length - 1; i >= 0; i--) { if (INST_ORDER.indexOf(song.tracks[i].inst) <= INST_ORDER.indexOf(inst)) { at = i + 1; break; } if (i === 0) at = 0; }
    song.tracks.splice(at, 0, t);
    return at;
  }
  function arrange(song, ti, style, from, to) {
    const tr = song.tracks[ti];
    if (!tr) return;
    if (tr.inst === 'melody') { melodyIdea(song, ti, from, to, Date.now() % 9973); return; }
    for (let b = from; b <= to; b++) {
      const sec = song.sections.filter(s => b >= s.from && b <= s.to)[0];
      const last = sec && b === sec.to;
      if (tr.inst === 'drums') {
        const p = stylePattern(style, 'drums', song.beats), rows = {};
        Object.keys(p).forEach(k => { rows[k] = p[k]; });
        const L = p.HH.length;
        if (sec && b === sec.from && sec.from > 0) rows.CC = 'x' + rests(L - 1);
        if (last && song.beats === 4 && sec.to - sec.from >= 3) {
          rows.SD = '----x-----' + 'xx' + '----';
          rows.S1 = rests(12) + 'xx--';
          rows.FT = rests(14) + 'xx';
          rows.HH = rows.HH.slice(0, 10) + rests(6);
        }
        tr.bars[b] = { k: 'd', L: L, rows: rows };
      } else {
        tr.bars[b] = { k: 'p', pat: stylePattern(style, tr.inst, song.beats) };
      }
    }
    touch(tr);
  }
  /* 旋律灵感：强拍落和弦音，弱拍级进，段落最后一小节回到主音 */
  function melodyIdea(song, ti, from, to, seed) {
    const tr = song.tracks[ti];
    let x = (seed || 1) % 2147483647;
    const rnd = () => { x = (x * 48271) % 2147483647; return x / 2147483647; };
    const base = trackBase(tr.inst, song.tonic);
    const scale = [];
    for (let o = -1; o <= 1; o++) MAJ.forEach(s => scale.push(base + s + o * 12));
    const lo = base - 5, hi = base + 16;
    const inScale = scale.filter(m => m >= lo && m <= hi);
    const RHY = [[1, 1, 1, 1], [1, 1, 2], [0.5, 0.5, 1, 1, 1], [1, 0.5, 0.5, 2], [1.5, 0.5, 1, 1], [2, 1, 1], [0.5, 0.5, 0.5, 0.5, 2], [1, 1, 0.5, 0.5, 1]];
    let prev = base + 4;
    for (let b = from; b <= to; b++) {
      const sec = song.sections.filter(s => b >= s.from && b <= s.to)[0];
      const last = sec ? b === sec.to : b === to;
      let rh = last ? [2, 2] : RHY[Math.floor(rnd() * RHY.length)].slice();
      if (song.beats !== 4) { rh = []; for (let i = 0; i < song.beats; i++) rh.push(1); }
      const ev = [];
      let s = 0;
      rh.forEach((d, i) => {
        const ci = chordInfo(chordAt(song, b, s)) || chordInfo('C');
        const tones = inScale.filter(m => chordPcs(ci).indexOf(mod(m, 12)) >= 0);
        let m;
        if (last && i === rh.length - 1) {
          m = inScale.filter(q => mod(q, 12) === song.tonic).sort((a, c) => Math.abs(a - prev) - Math.abs(c - prev))[0];
        } else if (Math.abs(s - Math.round(s)) < 1e-6 && (Math.round(s) % 2 === 0 || rnd() < 0.5)) {
          const near = tones.slice().sort((a, c) => Math.abs(a - prev) - Math.abs(c - prev));
          m = near[Math.min(near.length - 1, rnd() < 0.7 ? 0 : 1)];
        } else {
          const idx = inScale.indexOf(inScale.slice().sort((a, c) => Math.abs(a - prev) - Math.abs(c - prev))[0]);
          const dir = prev > base + 9 ? -1 : prev < base ? 1 : (rnd() < 0.5 ? -1 : 1);
          m = inScale[Math.max(0, Math.min(inScale.length - 1, idx + dir))];
        }
        if (m === undefined) m = prev;
        ev.push({ s: s, d: d * 0.95 > 0 ? d : d, m: [m] });
        prev = m;
        s += d;
      });
      tr.bars[b] = { k: 'n', ev: ev, tie: 0 };
    }
    touch(tr);
  }
  function newSong(o) {
    o = o || {};
    const st = STYLES[o.style] || STYLES.pop;
    const k = parseKey(o.key || 'C') || { tonic: 0, minor: false, label: 'C' };
    const form = o.form || [['前奏', 4], ['主歌', 8], ['副歌', 8], ['尾声', 2]];
    const song = { name: o.name || '我的新歌', bpm: o.bpm || st.bpm, beats: o.beats || 4, tonic: k.tonic, minor: k.minor, keyName: k.label, bars: 0, sections: [], chords: [], lyrics: null, tracks: [] };
    const shift = k.tonic;
    const prog = st.prog.map(n => {
      const ci = chordInfo(n);
      return pcName(mod(ci.root + shift, 12), k.tonic) + ci.q;
    });
    form.forEach(f => {
      const from = song.bars;
      for (let i = 0; i < f[1]; i++) {
        const isEnd = f[0] === '尾声' && i === f[1] - 1;
        song.chords.push([{ at: 0, name: isEnd ? pcName(k.tonic, k.tonic) : prog[i % prog.length] }]);
        song.bars++;
      }
      song.sections.push({ name: f[0], base: f[0], ri: 0, rn: 1, from: from, to: song.bars - 1 });
    });
    (o.insts || INST_ORDER).forEach(inst => {
      const ti = addTrack(song, inst);
      if (inst === 'melody') { if (o.melody) melodyIdea(song, ti, 0, song.bars - 1, o.seed || 7); }
      else arrange(song, ti, o.style || 'pop', 0, song.bars - 1);
    });
    return song;
  }
  function songCopy(song) {
    const c = JSON.parse(JSON.stringify(song));
    return c;
  }

  Object.assign(WB, {
    INST, INST_ORDER, TIMBRES, DR, CANON, DRUM_ROWS, STYLES, PAT_NAMES,
    instOf, timbreOf, pcName, midiName, trackBase, jianpu, parseKey, keyLabel, noteMidi, degreeOf,
    chordInfo, isChord, chordPcs, gtrVoicing, keysVoicing, bassRoot, diatonic, chordAt,
    isPattern, parseScore, toText, barEvents, touch, addTrack, arrange, melodyIdea, newSong, songCopy,
    stylePattern, rests, isHit, mod
  });
})(typeof window !== 'undefined' ? window : globalThis);
