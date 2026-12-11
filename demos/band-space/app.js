/* 乐队空间 · 合练台、曲库、教学、谱架 */
(function () {
  'use strict';
  const WB = window.WB, au = WB.au, INST = WB.INST;
  const $ = id => document.getElementById(id);
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC[c]);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const W = { p: 0.045, g: 0.09, o: 0.14 };
  const GRADE = { p: '完美', g: '很好', o: '还行', m: '错过' };
  const GCOL = { p: '#ffd37a', g: '#4fd1a5', o: '#6aa9ff', m: '#ef5a4c' };

  /* ==================== 存储 ==================== */
  const store = (function () {
    let ok = false;
    try { localStorage.setItem('bandspace.t', '1'); localStorage.removeItem('bandspace.t'); ok = true; } catch (e) { ok = false; }
    const mem = {};
    return {
      ok: ok,
      get(k, d) {
        try {
          const v = ok ? localStorage.getItem('bandspace.' + k) : mem[k];
          return v === null || v === undefined ? d : JSON.parse(v);
        } catch (e) { return d; }
      },
      set(k, v) {
        const s = JSON.stringify(v);
        if (!ok) { mem[k] = s; return true; }
        try { localStorage.setItem('bandspace.' + k, s); return true; } catch (e) { return false; }
      }
    };
  })();

  const SET = Object.assign({ vol: 0.85, cvol: 0.55, off: 0, loose: true, jp: true }, store.get('set', {}));
  const S = {
    song: null, src: { kind: 'lib', id: '' }, mine: -1, pref: store.get('pref', 'melody'),
    mode: 'play', guide: false, click: true,
    from: 0, to: 0, bpm: 90, loop: false, climb: false, step: 3,
    mute: {}, solo: {}, tab: 'songs',
    selSong: 'wanfeng', learnInst: store.get('learnInst', 'melody'), selLesson: null,
    stars: store.get('stars', {}), best: store.get('best', {}), shelf: store.get('shelf', []),
    editId: null, imported: null, ver: 0
  };

  /* ==================== 小工具 ==================== */
  let toastT = 0;
  function toast(msg) {
    const t = $('toast');
    t.firstChild.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), 2600);
  }
  function modal(html, wide) {
    const m = $('modal'), c = $('mcard');
    c.className = 'mcard' + (wide ? ' wide' : '');
    c.innerHTML = '<button type="button" class="x" aria-label="关闭" data-close>×</button><div class="mbody"></div>';
    const body = c.lastChild;
    body.innerHTML = html;
    m.hidden = false;
    return body;
  }
  function closeModal() { $('modal').hidden = true; $('mcard').innerHTML = ''; }
  function copyText(txt, okMsg) {
    const done = () => toast(okMsg || '已复制');
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('复制失败，请手动全选复制'); }
      document.body.removeChild(ta);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, fallback);
    else fallback();
  }
  function accOf(st) { return st && st.n ? Math.round(st.pts / st.n * 100) : 0; }
  function starsOf(acc) { return acc >= 92 ? 3 : acc >= 80 ? 2 : acc >= 60 ? 1 : 0; }
  function starStr(n) { return '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n); }
  function instName(tr) { return tr ? tr.name : ''; }
  function keyText(song) {
    const t = WB.pcName(song.tonic, song.tonic);
    return song.minor ? (song.keyName || '') + ' 小调' : '1=' + t;
  }
  function songMeta(song) {
    return keyText(song) + ' · ' + song.bpm + ' BPM · ' + song.beats + '/4 · ' + song.bars + ' 小节';
  }

  /* ==================== 加载曲子 ==================== */
  const prepCache = new WeakMap();
  function rangeOf(ti) {
    const tr = S.song.tracks[ti];
    let r = prepCache.get(tr);
    if (r && r.v === S.ver) return r;
    let lo = 999, hi = -999;
    for (let b = 0; b < S.song.bars; b++) {
      WB.barEvents(S.song, ti, b).forEach(e => {
        if (!e.m) return;
        e.m.forEach(m => { if (m < lo) lo = m; if (m > hi) hi = m; });
      });
    }
    if (lo > hi) { lo = 55; hi = 72; }
    if (hi - lo < 10) { const c = (hi + lo) / 2; lo = Math.floor(c - 5); hi = Math.ceil(c + 5); }
    r = { v: S.ver, lo: lo, hi: hi };
    prepCache.set(tr, r);
    return r;
  }
  function pickMine(song, inst) {
    const want = inst || S.pref;
    if (want === 'none') return -1;
    for (let i = 0; i < song.tracks.length; i++) if (song.tracks[i].inst === want) return i;
    return -1;
  }
  function load(song, src, opt) {
    stop(false);
    opt = opt || {};
    S.song = song;
    S.src = src;
    S.mute = {}; S.solo = {};
    S.from = clamp(opt.from || 0, 0, song.bars - 1);
    S.to = clamp(opt.to === undefined ? song.bars - 1 : opt.to, S.from, song.bars - 1);
    S.bpm = opt.bpm || song.bpm;
    S.loop = !!opt.loop;
    S.climb = false;
    S.mine = opt.mine !== undefined ? opt.mine : pickMine(song, opt.inst);
    if (opt.guide !== undefined) S.guide = opt.guide;
    if (opt.mode) S.mode = opt.mode;
    S.ver++;
    E.marks = {};
    E.stat = null;
    song.tracks.forEach(t => WB.touch(t));
    refresh(true);
    if (!opt.keepScroll) $('tlView').scrollLeft = 0;
  }
  function refresh(full) {
    if (!S.song) return;
    S.ver++;
    if (S.mine >= S.song.tracks.length) S.mine = -1;
    S.from = clamp(S.from, 0, S.song.bars - 1);
    S.to = clamp(S.to, S.from, S.song.bars - 1);
    renderStageHead();
    renderHeads();
    renderMineSelect();
    renderDeck();
    if (full !== false) renderPanel();
    layout();
    draw();
    hud();
    lyric(S.from);
  }

  /* ==================== 舞台头部 ==================== */
  const SRC = { lib: '曲库', lesson: '教学', shelf: '谱架', draft: '写歌', import: '导入' };
  function renderStageHead() {
    const s = S.song;
    $('sSrc').textContent = SRC[S.src.kind] || '曲库';
    $('sName').textContent = s.name;
    $('sMeta').textContent = songMeta(s);
  }

  /* ==================== 时间线 ==================== */
  const G = { ppb: 36, rh: 46, ruler: 22, chord: 26, pad: 14 };
  const SEC_COL = [['前奏', '#2f8f83'], ['主歌', '#3d68c9'], ['副歌', '#c9503c'], ['间奏', '#8459cc'], ['桥', '#b7831c'], ['尾', '#5d6170'], ['solo', '#b0407a'], ['练习', '#3d68c9'], ['A', '#3d68c9'], ['B', '#c9503c'], ['第一', '#3d68c9'], ['第二', '#c9503c']];
  const PALETTE = ['#3d68c9', '#c9503c', '#2f8f83', '#8459cc', '#b7831c', '#b0407a', '#5d6170'];
  function secColor(sec, i) {
    const n = String(sec.base || sec.name);
    for (let k = 0; k < SEC_COL.length; k++) if (n.indexOf(SEC_COL[k][0]) >= 0) return SEC_COL[k][1];
    return PALETTE[i % PALETTE.length];
  }
  const top = () => G.ruler + G.chord;
  const barW = () => S.song.beats * G.ppb;
  const xOf = (b, beat) => G.pad + (b + beat / S.song.beats) * barW();
  let dpr = 1;
  function layout() {
    if (!S.song) return;
    G.ppb = window.innerWidth < 760 ? 26 : 36;
    const view = $('tlView'), cv = $('tlCv'), inner = $('tlIn');
    const w = Math.max(view.clientWidth, 200);
    const h = top() + S.song.tracks.length * G.rh;
    inner.style.width = (G.pad * 2 + S.song.bars * barW()) + 'px';
    inner.style.height = h + 'px';
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
  }
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function draw(pos) {
    const song = S.song;
    if (!song) return;
    const view = $('tlView'), cv = $('tlCv');
    const ctx = cv.getContext('2d');
    const w = cv.width / dpr, h = cv.height / dpr, sx = view.scrollLeft;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(-sx, 0);
    const bw = barW(), T = top();
    const b0 = Math.max(0, Math.floor((sx - G.pad) / bw)), b1 = Math.min(song.bars - 1, Math.floor((sx + w - G.pad) / bw));
    const editing = WB.writer && WB.writer.canEdit();

    /* 行底色 */
    ctx.fillStyle = '#1a1320';
    ctx.fillRect(sx, 0, w, G.ruler);
    ctx.fillStyle = '#17111c';
    ctx.fillRect(sx, G.ruler, w, G.chord);
    song.tracks.forEach((tr, ti) => {
      const y = T + ti * G.rh;
      ctx.fillStyle = ti === S.mine ? 'rgba(245,184,61,.09)' : ti % 2 ? '#150f19' : '#130e17';
      ctx.fillRect(sx, y, w, G.rh);
    });

    /* 段落 */
    song.sections.forEach((sec, i) => {
      if (sec.to < b0 || sec.from > b1) return;
      const x0 = xOf(sec.from, 0), x1 = xOf(sec.to + 1, 0);
      const c = secColor(sec, i);
      ctx.fillStyle = hexA(c, 0.85);
      rr(ctx, x0 + 1, 3, x1 - x0 - 2, G.ruler - 6, 5);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '700 11px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textBaseline = 'middle';
      const lx = Math.max(x0 + 6, Math.min(sx + 6, x1 - 60));
      ctx.save();
      ctx.beginPath(); ctx.rect(x0, 0, x1 - x0, G.ruler); ctx.clip();
      ctx.fillText(sec.name + '  ' + (sec.from + 1) + '–' + (sec.to + 1), lx, G.ruler / 2 + 0.5);
      ctx.restore();
      ctx.strokeStyle = hexA(c, 0.7);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x0 + 0.5, G.ruler); ctx.lineTo(x0 + 0.5, h); ctx.stroke();
    });

    /* 小节线与和弦 */
    ctx.textBaseline = 'middle';
    for (let b = b0; b <= b1; b++) {
      const x = xOf(b, 0);
      ctx.strokeStyle = 'rgba(255,255,255,.13)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + 0.5, G.ruler); ctx.lineTo(x + 0.5, h); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.04)';
      for (let k = 1; k < song.beats; k++) {
        const xx = x + k * G.ppb + 0.5;
        ctx.beginPath(); ctx.moveTo(xx, T); ctx.lineTo(xx, h); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.font = '600 9px ui-monospace,Menlo,monospace';
      ctx.fillText(String(b + 1), x + 3, G.ruler + 7);
      const cs = song.chords[b] || [];
      cs.forEach((c, k) => {
        const cx = x + c.at * bw;
        const nxt = k + 1 < cs.length ? x + cs[k + 1].at * bw : x + bw;
        ctx.fillStyle = editing ? '#ffe2a6' : '#f6eef4';
        ctx.font = '800 ' + (nxt - cx < 40 ? 11 : 13) + 'px -apple-system,"PingFang SC",sans-serif';
        ctx.save();
        ctx.beginPath(); ctx.rect(cx, G.ruler, nxt - cx - 2, G.chord); ctx.clip();
        ctx.fillText(c.name, cx + (b === 0 && k === 0 ? 14 : 4) + (k === 0 ? 10 : 0), G.ruler + G.chord / 2 + 3);
        ctx.restore();
      });
      if (editing && !cs.length) {
        ctx.fillStyle = 'rgba(255,226,166,.35)';
        ctx.font = '700 12px -apple-system,sans-serif';
        ctx.fillText('+', x + 14, G.ruler + G.chord / 2 + 3);
      }
    }

    /* 各轨事件 */
    song.tracks.forEach((tr, ti) => {
      const y = T + ti * G.rh, col = INST[tr.inst].color;
      const off = S.mute[tr.id] || (Object.keys(S.solo).some(k => S.solo[k]) && !S.solo[tr.id]);
      ctx.globalAlpha = off ? 0.28 : 1;
      const rg = tr.inst === 'drums' || tr.inst === 'guitar' ? null : rangeOf(ti);
      for (let b = b0; b <= b1; b++) {
        const evs = WB.barEvents(song, ti, b);
        if (!tr.bars[b] && editing) {
          ctx.strokeStyle = 'rgba(255,255,255,.08)';
          ctx.setLineDash([3, 3]);
          ctx.strokeRect(xOf(b, 0) + 3.5, y + 6.5, bw - 7, G.rh - 13);
          ctx.setLineDash([]);
        }
        evs.forEach((e, i) => {
          const x = xOf(b, e.s);
          const mk = ti === S.mine ? E.marks[b + ':' + i] : null;
          drawEv(ctx, tr, e, x, y, col, rg);
          if (mk) {
            ctx.fillStyle = GCOL[mk];
            ctx.beginPath();
            ctx.arc(x + 1, y + 5, mk === 'm' ? 3 : 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,255,255,.05)';
      ctx.beginPath(); ctx.moveTo(sx, y + 0.5); ctx.lineTo(sx + w, y + 0.5); ctx.stroke();
    });

    /* 练习范围外变暗 */
    ctx.fillStyle = 'rgba(10,7,12,.62)';
    if (S.from > 0) { const x = xOf(S.from, 0); if (x > sx) ctx.fillRect(sx, G.ruler, x - sx, h - G.ruler); }
    if (S.to < song.bars - 1) { const x = xOf(S.to + 1, 0); if (x < sx + w) ctx.fillRect(x, G.ruler, sx + w - x, h - G.ruler); }
    ctx.strokeStyle = '#f5b83d';
    ctx.lineWidth = 2;
    [xOf(S.from, 0), xOf(S.to + 1, 0)].forEach(x => { ctx.beginPath(); ctx.moveTo(x, G.ruler); ctx.lineTo(x, h); ctx.stroke(); });

    /* 播放头 */
    if (pos) {
      const x = xOf(pos.b, Math.max(pos.beat, -song.beats));
      ctx.strokeStyle = '#ffd37a';
      ctx.lineWidth = 2;
      ctx.shadowColor = 'rgba(255,211,122,.8)';
      ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }
  function drawEv(ctx, tr, e, x, y, col, rg) {
    const bw = G.ppb, H = G.rh;
    const len = Math.max(3, e.d * bw - 2);
    if (e.kind === 'drum') {
      const lane = (WB.DR[e.drum] || WB.DR.SD).lane;
      const cy = y + 10 + lane * 13;
      ctx.fillStyle = lane === 0 ? '#f5b83d' : lane === 1 ? col : '#ff8a80';
      ctx.beginPath();
      if (e.drum === 'OH') { ctx.strokeStyle = '#f5b83d'; ctx.lineWidth = 1.5; ctx.arc(x + 3, cy, 3.2, 0, Math.PI * 2); ctx.stroke(); }
      else if (e.drum === 'CC' || e.drum === 'RD') { ctx.moveTo(x + 3, cy - 5); ctx.lineTo(x + 7, cy); ctx.lineTo(x + 3, cy + 5); ctx.lineTo(x - 1, cy); ctx.fill(); }
      else { ctx.arc(x + 3, cy, e.drum === 'GH' ? 2 : 3.4, 0, Math.PI * 2); ctx.fill(); }
      return;
    }
    if (e.kind === 'strum' || e.kind === 'mute') {
      const cx = x + 4, a = y + 10, z = y + H - 10;
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2;
      if (e.kind === 'mute') {
        ctx.beginPath(); ctx.moveTo(cx - 4, y + H / 2 - 4); ctx.lineTo(cx + 4, y + H / 2 + 4); ctx.moveTo(cx + 4, y + H / 2 - 4); ctx.lineTo(cx - 4, y + H / 2 + 4); ctx.stroke();
        return;
      }
      const down = e.dir === 'D';
      const y0 = down ? a : z - 8, y1 = down ? z : a + 8;
      ctx.beginPath(); ctx.moveTo(cx, down ? y0 : y0 + 8); ctx.lineTo(cx, down ? y1 - 5 : y1 - 3); ctx.stroke();
      ctx.beginPath();
      if (down) { ctx.moveTo(cx - 4, y1 - 6); ctx.lineTo(cx + 4, y1 - 6); ctx.lineTo(cx, y1); }
      else { ctx.moveTo(cx - 4, y1 - 2); ctx.lineTo(cx + 4, y1 - 2); ctx.lineTo(cx, y1 - 8); }
      ctx.fill();
      ctx.globalAlpha *= 0.25;
      ctx.fillRect(cx, y + H / 2 - 1, Math.max(0, len - 4), 2);
      ctx.globalAlpha /= 0.25;
      return;
    }
    if (e.kind === 'pick') {
      const str = e.m && e.m[0] ? clamp(Math.round((e.m[0] - 40) / 5), 0, 5) : 3;
      const cy = y + H - 8 - str * ((H - 16) / 5);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(x + 3, cy, 3.2, 0, Math.PI * 2); ctx.fill();
      return;
    }
    if (!rg) return;
    const span = rg.hi - rg.lo || 1;
    const yy = m => y + H - 8 - (m - rg.lo) / span * (H - 16);
    if (e.kind === 'kchord') {
      const ys = e.m.map(yy);
      const t = Math.min.apply(null, ys) - 2, bt = Math.max.apply(null, ys) + 2;
      ctx.fillStyle = hexA(col, 0.35);
      rr(ctx, x + 1, t, len, Math.max(5, bt - t), 3);
      ctx.fill();
      ctx.fillStyle = col;
      e.m.forEach(m => { ctx.fillRect(x + 1, yy(m) - 1, len, 2); });
      return;
    }
    ctx.fillStyle = e.kind === 'kbass' ? hexA(col, 0.45) : col;
    (e.m || []).forEach(m => {
      rr(ctx, x + 1, yy(m) - 2.5, len, 5, 2.5);
      ctx.fill();
    });
  }
  function timelineHit(ev) {
    const view = $('tlView'), r = view.getBoundingClientRect();
    const x = ev.clientX - r.left + view.scrollLeft, y = ev.clientY - r.top;
    const b = Math.floor((x - G.pad) / barW());
    if (!S.song || b < 0 || b >= S.song.bars) return null;
    const beat = ((x - G.pad) / barW() - b) * S.song.beats;
    let row = 'track', ti = -1;
    if (y < G.ruler) row = 'ruler';
    else if (y < top()) row = 'chord';
    else ti = Math.floor((y - top()) / G.rh);
    if (row === 'track' && (ti < 0 || ti >= S.song.tracks.length)) return null;
    return { b: b, beat: beat, row: row, ti: ti, shift: ev.shiftKey };
  }
  function onTimelineClick(ev) {
    const h = timelineHit(ev);
    if (!h) return;
    if (WB.writer && WB.writer.canEdit() && !E.on && WB.writer.click(h)) return;
    if (h.row === 'ruler') {
      const sec = S.song.sections.filter(s => h.b >= s.from && h.b <= s.to)[0];
      if (sec) { setRange(sec.from, sec.to); return; }
    }
    if (h.shift) setRange(Math.min(S.from, h.b), Math.max(S.from, h.b));
    else setRange(h.b, Math.max(h.b, S.to));
  }
  function setRange(a, b) {
    const was = E.on;
    if (was) stop(false);
    S.from = clamp(a, 0, S.song.bars - 1);
    S.to = clamp(b, S.from, S.song.bars - 1);
    renderDeck();
    draw();
    lyric(S.from);
    panelChord(WB.chordAt(S.song, S.from, 0));
    const view = $('tlView'), x = xOf(S.from, 0);
    if (x < view.scrollLeft || x > view.scrollLeft + view.clientWidth - 40) view.scrollLeft = Math.max(0, x - 40);
  }

  /* ==================== 轨道头 ==================== */
  function renderHeads() {
    const box = $('tlHeads'), song = S.song;
    const editing = WB.writer && WB.writer.canEdit();
    const anySolo = Object.keys(S.solo).some(k => S.solo[k]);
    let h = '<div class="th hd" style="height:' + top() + 'px"><span>段落 · 小节</span><span>和弦' + (editing ? '（点击修改）' : '') + '</span></div>';
    song.tracks.forEach((tr, ti) => {
      const I = INST[tr.inst], mine = ti === S.mine;
      const off = S.mute[tr.id] || (anySolo && !S.solo[tr.id]);
      const who = mine ? (S.mode === 'listen' ? '你来弹 · 先听' : '你来弹') : off ? '已静音' : '乐队伴奏';
      h += '<div class="th' + (mine ? ' mine' : '') + (off ? ' off' : '') + '" style="height:' + G.rh + 'px;color:' + I.color + '" data-ti="' + ti + '">' +
        '<span class="ic" aria-hidden="true">' + I.icon + '</span>' +
        '<span class="tx" data-act="mine" role="button" tabindex="0" title="点一下：由你来弹这件乐器"><span class="nm">' + esc(tr.name) + '</span><span class="who">' + who + '</span></span>' +
        '<span class="tb' + (editing ? ' e3' : '') + '">' +
        (editing ? '<button type="button" class="sv" data-act="edit" title="设置这件乐器" aria-label="设置 ' + esc(tr.name) + '">✎</button>' : '') +
        '<button type="button" data-act="mute" class="' + (S.mute[tr.id] ? 'on' : '') + '" title="静音" aria-label="静音 ' + esc(tr.name) + '">M</button>' +
        '<button type="button" data-act="solo" class="' + (S.solo[tr.id] ? 'on' : '') + '" title="独奏" aria-label="只听 ' + esc(tr.name) + '">S</button>' +
        '</span></div>';
    });
    if (editing) h += '<div class="th add" style="height:40px" data-act="add" role="button" tabindex="0">＋ 加一件乐器</div>';
    box.innerHTML = h;
  }
  function onHeadClick(e) {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.getAttribute('data-act');
    if (act === 'add') { if (WB.writer) WB.writer.addMenu(); return; }
    const row = el.closest('[data-ti]');
    const ti = Number(row.getAttribute('data-ti')), tr = S.song.tracks[ti];
    if (act === 'mine') { setMine(ti === S.mine ? -1 : ti); return; }
    if (act === 'edit') { if (WB.writer) WB.writer.trackMenu(ti); return; }
    if (act === 'mute') S.mute[tr.id] = !S.mute[tr.id];
    if (act === 'solo') S.solo[tr.id] = !S.solo[tr.id];
    applyMix();
    renderHeads();
    draw();
  }
  function applyMix() {
    if (!au.ctx) return;
    const anySolo = Object.keys(S.solo).some(k => S.solo[k]);
    S.song.tracks.forEach(tr => {
      const off = S.mute[tr.id] || (anySolo && !S.solo[tr.id]);
      au.setBus(tr.id, tr.inst, off ? 0 : (tr.vol === undefined ? 1 : tr.vol));
    });
  }
  function setMine(ti) {
    if (E.on) stop(false);
    S.mine = ti;
    if (ti >= 0) { S.pref = S.song.tracks[ti].inst; store.set('pref', S.pref); }
    else { S.pref = 'none'; store.set('pref', 'none'); }
    E.marks = {};
    renderHeads();
    renderMineSelect();
    renderPanel();
    draw();
    hud();
    if (S.tab === 'songs') renderSongDetail();
  }
  function renderMineSelect() {
    const sel = $('mine');
    let h = '<option value="-1">只听，不弹</option>';
    S.song.tracks.forEach((tr, ti) => { h += '<option value="' + ti + '">' + INST[tr.inst].icon + ' ' + esc(tr.name) + '</option>'; });
    sel.innerHTML = h;
    sel.value = String(S.mine);
    $('guide').checked = S.guide;
    $('clickOn').checked = S.click;
    document.querySelectorAll('#mode button').forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute('data-m') === S.mode)));
  }

  /* ==================== 练习台 ==================== */
  function renderDeck() {
    const song = S.song;
    let h = '<button type="button" class="sg all' + (S.from === 0 && S.to === song.bars - 1 ? ' sel' : '') + '" data-a="0" data-b="' + (song.bars - 1) + '"><b>全曲</b><span>1–' + song.bars + '</span></button>';
    song.sections.forEach((sec, i) => {
      const sel = S.from === sec.from && S.to === sec.to;
      h += '<button type="button" class="sg' + (sel ? ' sel' : '') + '" style="background:' + secColor(sec, i) + '" data-a="' + sec.from + '" data-b="' + sec.to + '"><b>' + esc(sec.name) + '</b><span>' + (sec.from + 1) + '–' + (sec.to + 1) + '</span></button>';
    });
    $('smap').innerHTML = h;
    const f = $('dkFrom'), t = $('dkTo');
    f.max = t.max = song.bars;
    f.value = S.from + 1;
    t.value = S.to + 1;
    bpmUI();
    $('dkLoop').checked = S.loop;
    $('dkClimb').checked = S.climb;
    $('dkStep').value = S.step;
  }
  function bpmUI() {
    const song = S.song;
    $('dkBpm').value = S.bpm;
    $('dkRange').value = S.bpm;
    const pct = Math.round(S.bpm / song.bpm * 100);
    $('dkPct').textContent = '原速 ' + song.bpm + ' 的 ' + pct + '%';
    $('dkPcts').innerHTML = [60, 75, 90, 100].map(p => {
      const v = Math.round(song.bpm * p / 100);
      return '<button type="button" class="chipb' + (v === S.bpm ? ' sel' : '') + '" data-p="' + p + '">' + (p === 100 ? '原速' : p + '%') + '</button>';
    }).join('');
    $('hBpm').textContent = S.bpm;
  }
  function setBpm(v) {
    if (!S.song) return;
    v = clamp(Math.round(Number(v) || S.song.bpm), 30, 260);
    if (v === S.bpm) { bpmUI(); return; }
    S.bpm = v;
    if (E.on) stop(false);
    bpmUI();
  }

  /* ==================== 演奏面板 ==================== */
  const WKEY = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'];
  const WLAB = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'"];
  const WSEM = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17];
  const BKEY = [['KeyW', 'W', 1, 0], ['KeyE', 'E', 3, 1], ['KeyT', 'T', 6, 3], ['KeyY', 'Y', 8, 4], ['KeyU', 'U', 10, 5], ['KeyO', 'O', 13, 7], ['KeyP', 'P', 15, 8]];
  const DKEY = { KeyR: 'CC', KeyU: 'RD', KeyJ: 'HH', KeyO: 'OH', KeyV: 'HP', KeyT: 'S1', KeyY: 'S2', KeyF: 'SD', KeyG: 'GH', KeyH: 'FT', Space: 'KD' };
  const PADS = [['CC', 1], ['RD', 1], ['HH', 1], ['OH', 1], ['HP', 0], ['S1', 0], ['S2', 0], ['SD', 0], ['GH', 0], ['FT', 0], ['KD', 0]];
  const PADN = { OH: '开镲', GH: '轻音' };
  let P = null;
  const oct = {};
  function mineTrack() { return S.song && S.mine >= 0 ? S.song.tracks[S.mine] : null; }
  function renderPanel() {
    const box = $('ipanel'), tr = mineTrack();
    P = null;
    if (!tr) {
      box.innerHTML = '<div class="listenbox"><div><b style="color:#fff;font-size:16px">现在是纯听模式</b><br>在下面「我来弹」里选一件乐器，或者点时间线左边的乐器名，就轮到你上场了。</div></div>';
      return;
    }
    if (tr.inst === 'guitar') guitarPanel(box, tr);
    else if (tr.inst === 'drums') drumPanel(box, tr);
    else pianoPanel(box, tr);
    panelChord(WB.chordAt(S.song, S.from, 0), true);
  }
  function panelHead(tr, extra) {
    const I = INST[tr.inst];
    return '<div class="ip-h"><b style="color:' + I.color + '">' + I.icon + ' ' + esc(tr.name) + '</b><span class="hint">' + esc(I.hint) + '</span>' + (extra || '') + '</div>';
  }
  function pianoBase(tr) {
    if (oct[tr.id] !== undefined) return oct[tr.id];
    const rg = rangeOf(S.mine);
    let b = 12 * Math.floor(rg.lo / 12);
    if (rg.hi - b > 17 && rg.lo - b > 4) b += 12;
    return clamp(b, 24, 84);
  }
  function pianoPanel(box, tr) {
    const base = pianoBase(tr);
    const isKeys = tr.inst === 'keys';
    const extra = '<span class="oct" style="margin-left:auto"><button type="button" data-oct="-1" aria-label="降八度">Z ◀</button><span class="hint" id="octL">' + WB.midiName(base) + '–' + WB.midiName(base + 17) + '</span><button type="button" data-oct="1" aria-label="升八度">▶ X</button></span>';
    let h = panelHead(tr, extra);
    h += '<div class="rowset" style="align-items:stretch;flex-wrap:nowrap">';
    if (isKeys) h += '<button type="button" class="bigk" id="pkChord" data-chord="1" style="flex:none;min-width:96px">C<small>空格 · 整个和弦</small></button>';
    h += '<div class="piano" id="piano" style="flex:1"></div></div>';
    box.innerHTML = h;
    const pn = $('piano');
    const ww = 100 / WSEM.length;
    let k = '';
    WSEM.forEach((s, i) => {
      k += '<div class="pk w" data-m="' + (base + s) + '" style="left:' + (i * ww) + '%;width:' + ww + '%"><span class="dg"></span><small>' + WB.midiName(base + s) + '</small>' + WLAB[i] + '</div>';
    });
    BKEY.forEach(bk => {
      k += '<div class="pk b" data-m="' + (base + bk[2]) + '" style="left:' + ((bk[3] + 1) * ww - ww * 0.31) + '%;width:' + (ww * 0.62) + '%"><span class="dg"></span>' + bk[1] + '</div>';
    });
    pn.innerHTML = k;
    const keys = {};
    pn.querySelectorAll('.pk').forEach(el => { keys[el.getAttribute('data-m')] = el; });
    P = {
      type: 'piano', base: base, keys: keys, sig: '', chord: '',
      clear() { Object.keys(keys).forEach(m => keys[m].classList.remove('want')); const c = $('pkChord'); if (c) c.classList.remove('want'); },
      show(evs, cls) {
        evs.forEach(e => {
          const pcs = e.exp && e.exp.t === 'chord' ? e.exp.pcs : e.m ? e.m.map(m => WB.mod(m, 12)) : [];
          Object.keys(keys).forEach(m => { if (pcs.indexOf(WB.mod(Number(m), 12)) >= 0) keys[m].classList.add(cls === 'down' ? 'want' : 'want'); });
          if (e.kind === 'kchord') { const c = $('pkChord'); if (c) c.classList.add('want'); }
        });
      }
    };
    labelPiano();
  }
  function labelPiano() {
    if (!P || P.type !== 'piano') return;
    const tonic = S.song.tonic;
    Object.keys(P.keys).forEach(m => {
      const d = P.keys[m].querySelector('.dg');
      if (d) d.textContent = SET.jp ? WB.jianpu(Number(m), 60 + tonic).replace(/[',]/g, '') : '';
    });
  }
  function shiftOct(d) {
    const tr = mineTrack();
    if (!tr || !P || P.type !== 'piano') return;
    oct[tr.id] = clamp(P.base + d * 12, 24, 84);
    renderPanel();
  }
  function chordSvg(name) {
    const v = WB.gtrVoicing(name);
    if (!v) return '<svg width="62" height="74"></svg>';
    const pos = v.pos || 1, W2 = 62, top0 = 14, gap = 10, fh = 13;
    let s = '<svg width="' + W2 + '" height="76" viewBox="0 0 ' + W2 + ' 76" aria-hidden="true">';
    for (let i = 0; i < 6; i++) s += '<line x1="' + (6 + i * gap) + '" y1="' + top0 + '" x2="' + (6 + i * gap) + '" y2="' + (top0 + 4 * fh) + '" stroke="#9c8ca0" stroke-width="1"/>';
    for (let f = 0; f <= 4; f++) s += '<line x1="6" y1="' + (top0 + f * fh) + '" x2="' + (6 + 5 * gap) + '" y2="' + (top0 + f * fh) + '" stroke="' + (f === 0 && pos === 1 ? '#f6eef4' : '#6d5c72') + '" stroke-width="' + (f === 0 && pos === 1 ? 3 : 1) + '"/>';
    v.frets.forEach((f, i) => {
      const x = 6 + i * gap;
      if (f < 0) s += '<text x="' + x + '" y="10" fill="#ef5a4c" font-size="9" text-anchor="middle" font-weight="700">×</text>';
      else if (f === 0) s += '<circle cx="' + x + '" cy="7" r="3" fill="none" stroke="#f6eef4" stroke-width="1.2"/>';
      else {
        const rf = f - pos + 1;
        if (rf >= 1 && rf <= 4) s += '<circle cx="' + x + '" cy="' + (top0 + (rf - 0.5) * fh) + '" r="4.2" fill="#f5b83d"/>';
      }
    });
    if (pos > 1) s += '<text x="' + (W2 - 2) + '" y="' + (top0 + fh * 0.7) + '" fill="#b4a4b6" font-size="9" text-anchor="end">' + pos + '品</text>';
    return s + '</svg>';
  }
  function guitarPanel(box, tr) {
    let h = panelHead(tr, '<span class="hint" style="margin-left:auto">J / ↓ 下扫 · K / ↑ 上扫 · L 切音</span>');
    h += '<div class="strum"><div class="cdia" id="cdia"></div>' +
      '<div style="display:flex;flex-wrap:wrap;align-items:center">' +
      '<button type="button" class="bigk" data-dir="D">↓ 下扫<small>J / ↓</small></button>' +
      '<button type="button" class="bigk" data-dir="U">↑ 上扫<small>K / ↑</small></button>' +
      '<button type="button" class="bigk" data-dir="X">✕ 切音<small>L</small></button></div>' +
      '<div class="spad" id="spad">在这里往下滑 = 下扫，往上滑 = 上扫<br>轻点一下 = 下扫</div></div>';
    box.innerHTML = h;
    const btn = {};
    box.querySelectorAll('[data-dir]').forEach(b => { btn[b.getAttribute('data-dir')] = b; });
    P = {
      type: 'guitar', btn: btn, sig: '', chord: '',
      clear() { Object.keys(btn).forEach(k => btn[k].classList.remove('want')); },
      show(evs) {
        evs.forEach(e => {
          const d = e.exp ? e.exp.dir : e.dir;
          const k = d === 'P' ? 'D' : d || (e.kind === 'mute' ? 'X' : 'D');
          if (btn[k]) btn[k].classList.add('want');
        });
      }
    };
  }
  function drumPanel(box, tr) {
    let h = panelHead(tr, '<span class="hint" style="margin-left:auto">R 吊镲 · J 踩镲 · O 开镲 · F 军鼓 · 空格 底鼓 · T Y H 嗵鼓</span>');
    h += '<div class="pads">';
    PADS.forEach(p => {
      const d = WB.DR[p[0]];
      h += '<button type="button" class="pad' + (p[1] ? ' cy' : '') + '" data-drum="' + p[0] + '"' + (p[0] === 'KD' ? ' style="grid-column:span 2;border-radius:28px"' : '') + '>' + (PADN[p[0]] || d.n) + '<small>' + d.kb + '</small></button>';
    });
    box.innerHTML = h + '</div>';
    const pads = {};
    box.querySelectorAll('[data-drum]').forEach(b => { pads[b.getAttribute('data-drum')] = b; });
    P = {
      type: 'drums', pads: pads, sig: '', chord: '',
      clear() { Object.keys(pads).forEach(k => pads[k].classList.remove('want')); },
      show(evs) { evs.forEach(e => { const el = pads[e.drum]; if (el) el.classList.add('want'); }); }
    };
  }
  function panelChord(name, force) {
    if (!P || (!force && P.chord === name)) return;
    P.chord = name;
    if (P.type === 'guitar') {
      const box = $('cdia');
      if (!box) return;
      let nx = '';
      if (E.on) {
        const pos = posAt(au.now() - au.outLatency());
        for (let b = pos.b, k = 0; b < S.song.bars && k < 3; b++, k++) {
          const cs = S.song.chords[b] || [];
          for (let j = 0; j < cs.length; j++) if (cs[j].name !== name && (b > pos.b || cs[j].at * S.song.beats > pos.beat)) { nx = cs[j].name; break; }
          if (nx) break;
        }
      }
      box.innerHTML = '<div class="cd"><b>' + esc(name) + '</b>' + chordSvg(name) + '</div>' + (nx ? '<div class="cd nx"><b>' + esc(nx) + '</b>' + chordSvg(nx) + '</div>' : '');
    } else if (P.type === 'piano') {
      const ci = WB.chordInfo(name);
      const pcs = ci ? WB.chordPcs(ci) : [];
      const tr = mineTrack();
      const showTones = tr && tr.inst !== 'melody';
      Object.keys(P.keys).forEach(m => P.keys[m].classList.toggle('tone', showTones && pcs.indexOf(WB.mod(Number(m), 12)) >= 0));
      const c = $('pkChord');
      if (c) c.innerHTML = esc(name) + '<small>空格 · 整个和弦</small>';
    }
  }
  function flash(inp) {
    if (!P) return;
    let el = null;
    if (inp.k === 'pc' && P.type === 'piano') el = P.keys[String(inp.midi)];
    else if (inp.k === 'chord') el = $('pkChord');
    else if (inp.k === 'dir' && P.type === 'guitar') el = P.btn[inp.dir];
    else if (inp.k === 'drum' && P.type === 'drums') el = P.pads[inp.drum];
    if (!el) return;
    el.classList.add('down');
    setTimeout(() => el.classList.remove('down'), 110);
  }

  /* ==================== 播放引擎 ==================== */
  const E = { on: false, sch: [], exp: [], vis: [], timer: 0, raf: 0, next: null, end: 0, stat: null, marks: {}, rec: null, countT: 0, lastBar: -1, lastChord: '' };
  function start(opt) {
    if (!S.song || !S.song.tracks.length) { toast('这首歌还没有乐器'); return; }
    if (!au.init()) { toast('这个浏览器不支持网页音频'); return; }
    stop(false);
    opt = opt || {};
    au.setMaster(SET.vol);
    au.setClick(SET.cvol);
    applyMix();
    E.on = true;
    E.rec = opt.rec || null;
    E.sch = []; E.exp = []; E.vis = []; E.marks = {}; E.end = 0; E.lastBar = -1; E.lastChord = '';
    E.stat = { p: 0, g: 0, o: 0, m: 0, w: 0, pts: 0, n: 0, combo: 0, max: 0 };
    const spb = 60 / S.bpm, beats = S.song.beats;
    const t0 = au.now() + 0.15 + beats * spb;
    for (let i = 0; i < beats; i++) au.click(t0 - (beats - i) * spb, i === 0);
    E.countT = t0;
    E.next = { b: S.from, t: t0, bpm: S.bpm, pass: 0 };
    sched();
    E.timer = setInterval(sched, 25);
    E.raf = requestAnimationFrame(frame);
    goUI();
    hud();
  }
  function sched() {
    if (!E.on || !E.next) return;
    const ahead = au.now() + 0.3, song = S.song;
    while (E.next && E.next.t < ahead) {
      const n = E.next, spb = 60 / n.bpm;
      schedBar(n, spb);
      E.sch.push({ b: n.b, t: n.t, spb: spb, bpm: n.bpm, pass: n.pass });
      if (E.sch.length > 48) E.sch.shift();
      let nb = n.b + 1, bpm = n.bpm, pass = n.pass;
      const t = n.t + song.beats * spb;
      if (nb > S.to) {
        if (S.loop && !E.rec) {
          nb = S.from;
          pass++;
          if (S.climb && bpm < song.bpm) bpm = Math.min(song.bpm, bpm + S.step);
        } else { E.end = t; E.next = null; break; }
      }
      E.next = { b: nb, t: t, bpm: bpm, pass: pass };
    }
  }
  function schedBar(n, spb) {
    const song = S.song, b = n.b;
    au.play.bpm = n.bpm;
    if (S.mine >= 0) {
      const evs = WB.barEvents(song, S.mine, b);
      for (let i = 0; i < evs.length; i++) delete E.marks[b + ':' + i];
    }
    if (S.click || E.rec) for (let i = 0; i < song.beats; i++) au.click(n.t + i * spb, i === 0);
    const anySolo = Object.keys(S.solo).some(k => S.solo[k]);
    song.tracks.forEach((tr, ti) => {
      const evs = WB.barEvents(song, ti, b);
      const audible = !S.mute[tr.id] && (!anySolo || S.solo[tr.id]);
      const mine = ti === S.mine;
      evs.forEach((ev, i) => {
        const t = n.t + ev.s * spb;
        if (mine) {
          E.vis.push({ t: t, ev: ev, b: b, i: i, d: Math.max(0.12, ev.d * spb) });
          if (E.rec) return;
          if (S.mode === 'play') {
            if (ev.auto) { if (audible) au.play(tr, ev, t, 0.8); return; }
            if (ev.exp) E.exp.push({ t: t, ev: ev, b: b, i: i, g: null });
            if (S.guide && audible) au.play(tr, ev, t, 0.3);
            return;
          }
        }
        if (audible) au.play(tr, ev, t, 1);
      });
    });
  }
  function posAt(t) {
    let s = null;
    for (let i = E.sch.length - 1; i >= 0; i--) if (E.sch[i].t <= t) { s = E.sch[i]; break; }
    if (!s) {
      const f = E.sch[0] || { b: S.from, t: E.countT, spb: 60 / S.bpm, bpm: S.bpm, pass: 0 };
      return { b: f.b, beat: (t - f.t) / f.spb, bpm: f.bpm, pass: 0, count: true };
    }
    return { b: s.b, beat: Math.min(S.song.beats, (t - s.t) / s.spb), bpm: s.bpm, pass: s.pass, count: false };
  }
  function frame() {
    if (!E.on) return;
    const now = au.now(), lat = au.outLatency(), t = now - lat;
    const ta = t - SET.off / 1000;
    for (let i = 0; i < E.exp.length; i++) {
      const e = E.exp[i];
      if (e.t > ta) break;
      if (!e.g && ta > e.t + W.o) mark(e, 'm');
    }
    while (E.exp.length && E.exp[0].g && E.exp[0].t < ta - 2) E.exp.shift();
    while (E.vis.length && E.vis[0].t + E.vis[0].d < t - 2) E.vis.shift();
    if (E.end && t > E.end + 0.1) { finish(); return; }
    const pos = posAt(t);
    follow(pos);
    draw(pos);
    if (pos.b !== E.lastBar && !pos.count) { E.lastBar = pos.b; lyric(pos.b); }
    const ch = WB.chordAt(S.song, pos.b, Math.max(0, pos.beat));
    if (ch !== E.lastChord) { E.lastChord = ch; panelChord(ch); }
    panelFrame(t);
    hudPos(pos);
    E.raf = requestAnimationFrame(frame);
  }
  function follow(pos) {
    const view = $('tlView');
    const x = xOf(pos.b, Math.max(0, pos.beat));
    const want = Math.max(0, x - view.clientWidth * 0.3);
    if (Math.abs(view.scrollLeft - want) > 1) view.scrollLeft = want;
  }
  function panelFrame(t) {
    if (!P) return;
    const want = [];
    if (S.mode === 'play' && !E.rec) {
      let first = null;
      for (let i = 0; i < E.exp.length; i++) {
        const e = E.exp[i];
        if (e.g || e.t < t - W.o) continue;
        if (e.t > t + 0.55) break;
        if (first === null) first = e.t;
        if (e.t - first > 0.03) break;
        want.push(e.ev);
      }
    } else {
      for (let i = 0; i < E.vis.length; i++) {
        const v = E.vis[i];
        if (v.t > t + 0.03) break;
        if (t - v.t < Math.min(v.d, 0.35)) want.push(v.ev);
      }
    }
    const sig = want.map(e => (e.kind || '') + (e.drum || '') + (e.dir || '') + (e.m ? e.m.join(',') : '') + '@' + e.s).join('|');
    if (sig === P.sig) return;
    P.sig = sig;
    P.clear();
    P.show(want, S.mode === 'play' ? 'want' : 'down');
  }
  function stop(natural) {
    if (!E.on) return;
    E.on = false;
    clearInterval(E.timer);
    cancelAnimationFrame(E.raf);
    E.next = null;
    if (!natural) au.cut();
    if (au.ctx) setTimeout(applyMix, natural ? 600 : 320);
    const rec = E.rec;
    E.rec = null;
    if (P) { P.clear(); P.sig = ''; }
    goUI();
    draw();
    hud();
    lyric(S.from);
    if (rec && WB.writer) WB.writer.recDone(rec);
    else if (!natural && S.mode === 'play' && E.stat && E.stat.n >= 8) toast('这一遍准确率 ' + accOf(E.stat) + '%（' + E.stat.n + ' 个音）');
  }
  function finish() {
    const st = E.stat, rec = E.rec;
    stop(true);
    if (rec) return;
    if (S.mode === 'play' && S.mine >= 0 && st && st.n > 0) showResult(st);
  }
  function goUI() {
    const g = $('go');
    g.textContent = E.on ? (E.rec ? '■ 停止录制' : '■ 停止') : '开始';
    g.classList.toggle('on', E.on && !E.rec);
    g.classList.toggle('rec', !!(E.on && E.rec));
  }

  /* ==================== 判定 ==================== */
  function matchExp(e, inp) {
    const x = e.ev.exp;
    if (!x) return 0;
    if (x.t === 'drum') return inp.k === 'drum' && (WB.CANON[inp.drum] || inp.drum) === x.drum ? 2 : 0;
    if (x.t === 'pc') {
      if (inp.k !== 'pc') return 0;
      return (SET.loose ? WB.mod(inp.midi, 12) === x.pc : inp.midi === e.ev.m[0]) ? 2 : 0;
    }
    if (x.t === 'chord') {
      if (inp.k === 'chord') return 2;
      return inp.k === 'pc' && x.pcs.indexOf(WB.mod(inp.midi, 12)) >= 0 ? 2 : 0;
    }
    if (x.t === 'dir') {
      if (inp.k !== 'dir') return 0;
      if (x.dir === 'P') return inp.dir === 'X' ? 1 : 2;
      return x.dir === inp.dir ? 2 : 1;
    }
    return 0;
  }
  function judge(inp, ta) {
    let best = null, bs = 1e9, wrong = false;
    for (let i = 0; i < E.exp.length; i++) {
      const e = E.exp[i];
      if (e.t > ta + W.o) break;
      if (e.g || e.t < ta - W.o) continue;
      const m = matchExp(e, inp);
      if (!m) { wrong = true; continue; }
      const sc = Math.abs(e.t - ta) + (m === 1 ? 0.06 : 0);
      if (sc < bs) { bs = sc; best = { e: e, m: m }; }
    }
    if (best) {
      const dt = Math.abs(best.e.t - ta);
      let g = dt <= W.p ? 'p' : dt <= W.g ? 'g' : 'o';
      if (best.m === 1) g = 'o';
      mark(best.e, g);
      popGrade(best.m === 1 ? (inp.k === 'dir' ? '方向不对' : '还行') : GRADE[g], GCOL[g]);
      return best.e;
    }
    if (wrong) {
      E.stat.w++;
      E.stat.combo = 0;
      popGrade(inp.k === 'drum' ? '鼓不对' : inp.k === 'dir' ? '不对' : '音不对', '#ef5a4c');
      hudStat();
    }
    return null;
  }
  function mark(e, g) {
    e.g = g;
    const st = E.stat;
    st[g]++;
    st.n++;
    st.pts += g === 'p' ? 1 : g === 'g' ? 0.75 : g === 'o' ? 0.4 : 0;
    if (g === 'm') st.combo = 0;
    else { st.combo++; if (st.combo > st.max) st.max = st.combo; }
    E.marks[e.b + ':' + e.i] = g;
    hudStat();
  }
  let popT = 0;
  function popGrade(txt, col) {
    const m = $('hMode');
    m.textContent = txt;
    m.style.color = col;
    clearTimeout(popT);
    popT = setTimeout(() => { m.style.color = ''; hudMode(); }, 380);
  }

  /* ==================== 输入 ==================== */
  function curChord(t) {
    if (E.on) { const p = posAt(t); return WB.chordAt(S.song, p.b, Math.max(0, p.beat)); }
    return WB.chordAt(S.song, S.from, 0);
  }
  function input(inp) {
    if (!S.song) return;
    if (!au.init()) return;
    const tr = mineTrack();
    const t = au.now() - au.outLatency(), ta = t - SET.off / 1000;
    let hit = null;
    if (E.on && E.rec) { if (WB.writer) WB.writer.recHit(E.rec, inp, ta); }
    else if (E.on && S.mode === 'play' && tr) hit = judge(inp, ta);
    sound(inp, tr, hit, ta);
    flash(inp);
  }
  function sound(inp, tr, hit, ta) {
    const inst = tr ? tr.inst : 'melody', timbre = tr ? tr.timbre : 'lead', id = tr ? tr.id : '_free';
    if (tr && (S.mute[tr.id])) return;
    if (inp.k === 'drum') { au.free('drums', 'drums', id, 'drum', inp.drum); return; }
    if (inp.k === 'dir') {
      if (inp.dir === 'X') { au.free('guitar', timbre, id, 'mute'); return; }
      if (hit && hit.ev.kind === 'pick') { au.free('guitar', timbre, id, 'note', hit.ev.m[0]); return; }
      const v = WB.gtrVoicing(curChord(ta)) || WB.gtrVoicing('C');
      au.free('guitar', timbre, id, 'strum', { m: inp.dir === 'U' ? v.notes.slice(-4).reverse() : v.notes, dir: inp.dir });
      return;
    }
    if (inp.k === 'chord') {
      const ci = WB.chordInfo(curChord(ta)) || WB.chordInfo('C');
      WB.keysVoicing(ci).forEach(m => au.free('keys', timbre, id, 'note', m));
      return;
    }
    au.free(inst === 'guitar' || inst === 'drums' ? 'keys' : inst, timbre, id, 'note', inp.midi);
  }
  function onPanelDown(e) {
    const el = e.target.closest('[data-m],[data-chord],[data-dir],[data-drum],[data-oct]');
    if (!el) return;
    e.preventDefault();
    if (el.hasAttribute('data-oct')) { shiftOct(Number(el.getAttribute('data-oct'))); return; }
    if (el.hasAttribute('data-m')) input({ k: 'pc', midi: Number(el.getAttribute('data-m')) });
    else if (el.hasAttribute('data-chord')) input({ k: 'chord' });
    else if (el.hasAttribute('data-dir')) input({ k: 'dir', dir: el.getAttribute('data-dir') });
    else input({ k: 'drum', drum: el.getAttribute('data-drum') });
  }
  const SW = { id: null, y: 0, fired: false };
  function onPadDown(e) {
    if (!e.target.closest('#spad')) return;
    e.preventDefault();
    SW.id = e.pointerId; SW.y = e.clientY; SW.fired = false;
    const p = $('spad');
    if (p.setPointerCapture) try { p.setPointerCapture(e.pointerId); } catch (er) { /* 忽略 */ }
  }
  function onPadMove(e) {
    if (SW.id !== e.pointerId || SW.fired) return;
    const dy = e.clientY - SW.y;
    if (Math.abs(dy) > 10) { SW.fired = true; input({ k: 'dir', dir: dy > 0 ? 'D' : 'U' }); swipeFx(); }
  }
  function onPadUp(e) {
    if (SW.id !== e.pointerId) return;
    if (!SW.fired) { input({ k: 'dir', dir: 'D' }); swipeFx(); }
    SW.id = null;
  }
  function swipeFx() { const p = $('spad'); if (!p) return; p.classList.add('hit'); setTimeout(() => p.classList.remove('hit'), 120); }

  function typing(el) {
    if (!el) return false;
    const t = el.tagName;
    return t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || el.isContentEditable;
  }
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!$('modal').hidden) { if (e.key === 'Escape') closeModal(); return; }
    if (typing(e.target)) { if (e.key === 'Escape') e.target.blur(); return; }
    if (e.key === 'Enter') { e.preventDefault(); toggle(); return; }
    if (e.key === 'Escape') { stop(false); return; }
    const tr = mineTrack();
    if (!tr) return;
    const code = e.code || '';
    if (e.repeat) { if (code === 'Space') e.preventDefault(); return; }
    if (tr.inst === 'drums') {
      const d = DKEY[code];
      if (d) { e.preventDefault(); input({ k: 'drum', drum: d }); }
      return;
    }
    if (tr.inst === 'guitar') {
      const d = code === 'KeyJ' || code === 'ArrowDown' ? 'D' : code === 'KeyK' || code === 'ArrowUp' ? 'U' : code === 'KeyL' ? 'X' : '';
      if (d) { e.preventDefault(); input({ k: 'dir', dir: d }); }
      return;
    }
    if (code === 'KeyZ') { shiftOct(-1); return; }
    if (code === 'KeyX') { shiftOct(1); return; }
    if (code === 'Space') { e.preventDefault(); if (tr.inst === 'keys') input({ k: 'chord' }); return; }
    if (!P || P.type !== 'piano') return;
    let i = WKEY.indexOf(code);
    if (i >= 0) { e.preventDefault(); input({ k: 'pc', midi: P.base + WSEM[i] }); return; }
    for (i = 0; i < BKEY.length; i++) if (BKEY[i][0] === code) { e.preventDefault(); input({ k: 'pc', midi: P.base + BKEY[i][2] }); return; }
  }
  function toggle() {
    if (E.on) stop(false);
    else start();
  }

  /* ==================== HUD 与歌词 ==================== */
  function hudMode() {
    const tr = mineTrack();
    let t;
    if (E.on && E.rec) t = '● 正在录制：' + instName(S.song.tracks[E.rec.ti]);
    else if (!tr) t = '纯听：整支乐队演奏';
    else if (S.mode === 'listen') t = '听示范：注意「' + tr.name + '」那一行';
    else t = '你来弹：' + tr.name + (S.guide ? '（有示范音）' : '');
    $('hMode').textContent = t;
  }
  function hudStat() {
    const st = E.stat;
    $('hAcc').textContent = st && st.n ? accOf(st) + '%' : '—';
    $('hCombo').textContent = st ? st.combo : 0;
    $('hCnt').textContent = st && (st.n || st.w) ? '完美 ' + st.p + ' · 很好 ' + st.g + ' · 还行 ' + st.o + ' · 错过 ' + st.m + (st.w ? ' · 弹错 ' + st.w : '') : '';
  }
  function hud() {
    hudMode();
    hudStat();
    $('hBpm').textContent = S.bpm;
    if (!E.stat || !E.stat.n) {
      const parts = [];
      parts.push('练第 ' + (S.from + 1) + '–' + (S.to + 1) + ' 小节');
      if (S.loop) parts.push('循环' + (S.climb ? '，每遍 +' + S.step : ''));
      $('hCnt').textContent = parts.join(' · ');
    }
  }
  function hudPos(pos) {
    if (pos.count) {
      const left = Math.ceil(-pos.beat);
      $('hMode').textContent = left > 0 ? '预备…… ' + left : '';
    } else if ($('hMode').textContent.indexOf('预备') === 0) hudMode();
    if (Number($('hBpm').textContent) !== pos.bpm) $('hBpm').textContent = pos.bpm;
  }
  function lyric(b) {
    const ly = S.song && S.song.lyrics;
    const el = $('lyr');
    if (!ly) { el.innerHTML = ''; el.style.minHeight = '0'; return; }
    el.style.minHeight = '';
    let nx = '';
    for (let k = b + 1; k < Math.min(S.song.bars, b + 4); k++) if (ly[k]) { nx = ly[k]; break; }
    el.innerHTML = (ly[b] ? esc(ly[b]) : '<span style="opacity:.3">♪</span>') + (nx ? '<span class="nx">' + esc(nx) + '</span>' : '');
  }

  /* ==================== 成绩 ==================== */
  function showResult(st) {
    const acc = accOf(st), tr = mineTrack();
    const lesson = S.src.kind === 'lesson' ? findLesson(S.src.id) : null;
    const full = S.from === 0 && S.to === S.song.bars - 1 && S.bpm >= S.song.bpm;
    let stars = starsOf(acc), msg = '';
    if (lesson) {
      const old = S.stars[lesson.id] || 0;
      if (stars > old) { S.stars[lesson.id] = stars; store.set('stars', S.stars); }
      msg = stars ? (stars === 3 ? '满分！可以去下一课了。' : '过关了。想拿三星，可以再来一遍。') : '还差一点：60% 就能过关。试试降一点速度，或者打开「示范音」。';
    } else if (S.src.kind === 'lib') {
      const key = S.src.id + ':' + tr.inst;
      if (full && acc > (S.best[key] || 0)) { S.best[key] = acc; store.set('best', S.best); msg = '新纪录！'; }
      if (!full) msg = '这是' + (S.bpm < S.song.bpm ? '降速' : '') + (S.from > 0 || S.to < S.song.bars - 1 ? '分段' : '') + '练习，整首原速弹完才计入曲库纪录。';
    }
    if (!msg) msg = acc >= 90 ? '很稳。可以试试提速，或者换一件乐器。' : acc >= 70 ? '不错。错过的地方在时间线上标成了红点，可以只练那一段。' : '先把速度降到 75%，开「循环」把一段练熟。';
    let h = '<h2>' + esc(lesson ? lesson.title : S.song.name) + ' · ' + esc(tr.name) + '</h2>' +
      '<div class="res-big">' + acc + '%</div>' +
      (lesson ? '<div class="stars">' + starStr(stars) + '</div>' : '') +
      '<p class="note">完美 ' + st.p + ' · 很好 ' + st.g + ' · 还行 ' + st.o + ' · 错过 ' + st.m + (st.w ? ' · 弹错 ' + st.w : '') + ' · 最高连击 ' + st.max + '</p>' +
      '<p class="note" style="margin-top:6px">' + esc(msg) + '</p><div class="rowset" style="margin-top:14px">' +
      '<button type="button" class="btn go2" data-r="again">再来一遍</button>' +
      '<button type="button" class="btn" data-r="slow">降到 ' + Math.max(30, Math.round(S.bpm * 0.85)) + ' BPM 再来</button>';
    if (lesson) {
      const nx = nextLesson(lesson);
      if (nx && stars) h += '<button type="button" class="btn co" data-r="next">下一课：' + esc(nx.title) + '</button>';
    }
    h += '<button type="button" class="btn" data-close>关闭</button></div>';
    const c = modal(h);
    c.addEventListener('click', e => {
      const b = e.target.closest('[data-r]');
      if (!b) return;
      const r = b.getAttribute('data-r');
      closeModal();
      if (r === 'again') start();
      else if (r === 'slow') { setBpm(Math.max(30, Math.round(S.bpm * 0.85))); start(); }
      else if (r === 'next') { const nx = nextLesson(lesson); if (nx) { openLesson(nx); start(); } }
    });
    if (lesson) renderLearn();
    if (S.tab === 'songs') renderSongDetail();
  }

  /* ==================== 曲库 ==================== */
  function coverSvg(seed, col) {
    let x = 0;
    for (let i = 0; i < seed.length; i++) x = (x * 31 + seed.charCodeAt(i)) % 9973;
    const rnd = () => { x = (x * 48271 + 11) % 2147483647; return (x % 1000) / 1000; };
    let s = '<svg viewBox="0 0 160 125" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="g' + seed + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient></defs><rect width="160" height="125" fill="url(#g' + seed + ')"/>';
    WB.INST_ORDER.forEach((k, r) => {
      const y = 30 + r * 14;
      let cx = 8;
      while (cx < 152) {
        const w = 4 + Math.floor(rnd() * 18);
        if (rnd() > 0.3) s += '<rect x="' + cx + '" y="' + y + '" width="' + Math.min(w, 152 - cx) + '" height="7" rx="3.5" fill="' + INST[k].color + '" opacity="' + (0.55 + rnd() * 0.45).toFixed(2) + '"/>';
        cx += w + 3;
      }
    });
    return s + '<line x1="58" y1="22" x2="58" y2="104" stroke="#ffd37a" stroke-width="2"/></svg>';
  }
  function libSong(id) { return WB.SONGS.filter(s => s.id === id)[0]; }
  const libCache = {};
  function parsedLib(so) {
    if (!libCache[so.id]) libCache[so.id] = WB.parseScore(so.text).song;
    return libCache[so.id];
  }
  function renderSongs() {
    $('songGrid').innerHTML = WB.SONGS.map(so => {
      const s = parsedLib(so);
      return '<button type="button" class="alb' + (so.id === S.selSong ? ' sel' : '') + '" data-song="' + so.id + '"><div class="cov" style="--c:' + so.col + '">' + coverSvg(so.id, so.col) + '<small>' + esc(so.en) + ' · ' + '★★★'.slice(0, so.lv) + '</small><b>' + esc(s.name) + '</b></div>' +
        '<span class="an">' + esc(so.style) + '</span><span class="am">' + keyText(s) + ' · ' + s.bpm + ' BPM · ' + s.bars + ' 小节</span></button>';
    }).join('');
  }
  function openSong(id, opt) {
    const so = libSong(id);
    if (!so) return;
    S.selSong = id;
    const song = WB.songCopy(parsedLib(so));
    load(song, { kind: 'lib', id: id }, Object.assign({ guide: false }, opt || {}));
    renderSongs();
    renderSongDetail();
  }
  function renderSongDetail() {
    const so = libSong(S.selSong), box = $('songDet');
    if (!so) { box.innerHTML = ''; return; }
    const s = parsedLib(so);
    const isCur = S.src.kind === 'lib' && S.src.id === so.id;
    const mineInst = isCur && S.mine >= 0 ? S.song.tracks[S.mine].inst : S.pref;
    let ich = '';
    s.tracks.forEach((tr, ti) => {
      const I = INST[tr.inst], best = S.best[so.id + ':' + tr.inst];
      ich += '<button type="button" style="--c:' + I.color + '" class="' + (isCur && S.mine === ti ? 'sel' : '') + '" data-pick="' + ti + '">' + I.icon + ' ' + esc(tr.name) + '<small>' + (best ? '最好 ' + best + '%' : esc(I.hint)) + '</small></button>';
    });
    ich += '<button type="button" style="--c:#b4a4b6" class="' + (isCur && S.mine < 0 ? 'sel' : '') + '" data-pick="-1">♫ 只听<small>整支乐队演奏</small></button>';
    const tip = so.tips[mineInst];
    const chorus = s.sections.filter(x => /副歌/.test(x.name))[0] || s.sections[Math.min(1, s.sections.length - 1)];
    const h = '<div class="card"><h3>' + esc(s.name) + '</h3>' +
      '<div class="meta"><span>风格 <b>' + esc(so.style) + '</b></span><span>调 <b>' + keyText(s) + '</b></span><span>速度 <b>' + s.bpm + '</b></span><span>拍号 <b>' + s.beats + '/4</b></span><span>小节 <b>' + s.bars + '</b></span><span>难度 <b>' + '★★★'.slice(0, so.lv) + '</b></span></div>' +
      '<p class="note">' + esc(so.desc) + '</p>' +
      '<h4 style="margin:12px 0 6px;font-size:14px;color:var(--gold)">你来弹哪件？</h4><div class="ich">' + ich + '</div>' +
      (tip ? '<ul class="tipl" style="margin-top:10px"><li><b>' + esc(INST[mineInst].name) + '：</b>' + esc(tip) + '</li></ul>' : '') + '</div>' +
      '<div class="card"><h3>推荐练法</h3><ol class="plan">' +
      '<li><div><b>先听一遍</b><small>选「只听」或「听示范」，眼睛跟着时间线走</small></div><button type="button" class="btn sm" data-plan="listen">听整首</button></li>' +
      '<li><div><b>' + esc(chorus.name) + '：75% 循环</b><small>每遍 +3 BPM，自动提到原速</small></div><button type="button" class="btn sm" data-plan="loop">开始</button></li>' +
      '<li><div><b>整首原速</b><small>跟乐队完整弹一遍，计入纪录</small></div><button type="button" class="btn sm go2" data-plan="full">开始</button></li>' +
      '<li><div><b>换一件乐器</b><small>同一首歌，换个角色再来一遍</small></div><button type="button" class="btn sm" data-plan="swap">换</button></li>' +
      '</ol></div>';
    box.innerHTML = h;
  }
  function onSongDet(e) {
    const p = e.target.closest('[data-pick]');
    const so = libSong(S.selSong);
    const isCur = S.src.kind === 'lib' && S.src.id === so.id;
    if (p) {
      const ti = Number(p.getAttribute('data-pick'));
      if (!isCur) openSong(so.id, { mine: ti });
      else setMine(ti);
      renderSongDetail();
      return;
    }
    const pl = e.target.closest('[data-plan]');
    if (!pl) return;
    if (!isCur) openSong(so.id);
    const k = pl.getAttribute('data-plan');
    const song = S.song;
    if (k === 'listen') {
      S.mode = 'listen'; S.loop = false; S.climb = false;
      S.from = 0; S.to = song.bars - 1; S.bpm = song.bpm;
    } else if (k === 'loop') {
      const sec = song.sections.filter(x => /副歌/.test(x.name))[0] || song.sections[Math.min(1, song.sections.length - 1)];
      S.mode = 'play'; S.loop = true; S.climb = true; S.step = 3;
      S.from = sec.from; S.to = sec.to; S.bpm = Math.round(song.bpm * 0.75);
      if (S.mine < 0) S.mine = pickMine(song, S.pref === 'none' ? 'melody' : S.pref);
    } else if (k === 'full') {
      S.mode = 'play'; S.loop = false; S.climb = false;
      S.from = 0; S.to = song.bars - 1; S.bpm = song.bpm;
      if (S.mine < 0) S.mine = pickMine(song, S.pref === 'none' ? 'melody' : S.pref);
    } else if (k === 'swap') {
      const n = song.tracks.length;
      setMine(((S.mine < 0 ? -1 : S.mine) + 1) % n);
      renderSongDetail();
      $('stage').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    refresh();
    renderSongDetail();
    $('stage').scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => start(), 350);
  }

  /* ==================== 教学 ==================== */
  function findLesson(id) {
    let r = null;
    Object.keys(WB.LESSONS).forEach(k => WB.LESSONS[k].forEach(l => { if (l.id === id) r = l; }));
    return r;
  }
  function nextLesson(l) {
    const list = WB.LESSONS[l.inst], i = list.indexOf(l);
    return list[i + 1] || null;
  }
  function unlocked(l) {
    const list = WB.LESSONS[l.inst], i = list.indexOf(l);
    return i === 0 || (S.stars[list[i - 1].id] || 0) > 0;
  }
  const KEYHELP = {
    melody: '用电脑键盘的 A S D F G H J K L 弹白键（C 到 E），W E T Y U O P 弹黑键，Z / X 换八度。琴键上的数字是简谱。手机上直接点琴键。',
    guitar: '左手的和弦程序帮你按好了，你只管右手：J 或 ↓ 下扫，K 或 ↑ 上扫，L 切音。手机上在扫弦区往下滑 / 往上滑，或者点按钮。',
    keys: '空格一次按下整个和弦；琴键 A S D F … 弹单个音。屏幕上带绿色底边的键就是当前和弦里的音。',
    bass: '贝斯也用琴键弹，只认音名不认八度：根音就是和弦名字的那个字母（Am 弹 A）。带绿色底边的键是和弦音。',
    drums: 'J 踩镲、F 军鼓、空格 底鼓、O 开镲、G 军鼓轻音、R 吊镲、T Y H 三个嗵鼓。手机上直接点鼓。'
  };
  function renderLearn() {
    const inst = S.learnInst;
    $('ipick').innerHTML = WB.INST_ORDER.map(k => {
      const I = INST[k], list = WB.LESSONS[k];
      const got = list.filter(l => (S.stars[l.id] || 0) > 0).length;
      return '<button type="button" style="--c:' + I.color + '" class="' + (k === inst ? 'sel' : '') + '" data-inst="' + k + '"><span class="ic">' + I.icon + '</span><span><b>' + I.name + '</b><small>' + got + ' / ' + list.length + ' 课</small></span></button>';
    }).join('');
    const I = INST[inst], list = WB.LESSONS[inst];
    let sel = S.selLesson && findLesson(S.selLesson);
    if (!sel || sel.inst !== inst) sel = list.filter(l => unlocked(l) && !(S.stars[l.id] > 0))[0] || list[0];
    const intro = $('instIntro');
    intro.style.setProperty('--c', I.color);
    intro.innerHTML = '<h3 style="color:' + I.color + '">' + I.icon + ' ' + I.name + '：怎么弹</h3><p class="note">' + esc(KEYHELP[inst]) + '</p>' +
      '<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line)"><b style="font-size:16px">第 ' + (list.indexOf(sel) + 1) + ' 课 · ' + esc(sel.title) + '</b> <span class="hint">' + sel.bpm + ' BPM · ' + (S.stars[sel.id] ? starStr(S.stars[sel.id]) : '未完成') + '</span>' +
      '<p class="note" style="margin-top:4px">目标：' + esc(sel.goal) + '</p><ul class="tipl" style="margin-top:6px">' + sel.tips.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>' +
      '<div class="rowset" style="margin-top:8px"><button type="button" class="btn go2" data-les-go="' + sel.id + '"' + (unlocked(sel) ? '' : ' disabled') + '>开始这一课</button><button type="button" class="btn" data-les-listen="' + sel.id + '"' + (unlocked(sel) ? '' : ' disabled') + '>先听示范</button></div></div>';
    $('lgrid').innerHTML = list.map((l, i) => {
      const st = S.stars[l.id] || 0, ok = unlocked(l);
      return '<button type="button" class="les' + (l === sel ? ' sel' : '') + '" style="--c:' + I.color + '" data-les="' + l.id + '"' + (ok ? '' : ' disabled') + '><span class="n">第 ' + (i + 1) + ' 课' + (ok ? '' : ' · 🔒 先过上一课') + '</span><b>' + esc(l.title) + '</b><span>' + esc(l.goal) + '</span><i>' + (st ? starStr(st) : ok ? '☆☆☆' : '') + '</i></button>';
    }).join('');
  }
  function openLesson(l, mode) {
    S.selLesson = l.id;
    S.learnInst = l.inst;
    store.set('learnInst', l.inst);
    const r = WB.parseScore(l.text);
    const song = r.song;
    const ti = song.tracks.findIndex(t => t.inst === l.inst);
    load(song, { kind: 'lesson', id: l.id }, { mine: ti, guide: true, mode: mode || 'play', bpm: l.bpm });
    renderLearn();
  }
  function onLearn(e) {
    const ib = e.target.closest('[data-inst]');
    if (ib) {
      S.learnInst = ib.getAttribute('data-inst');
      store.set('learnInst', S.learnInst);
      S.selLesson = null;
      const list = WB.LESSONS[S.learnInst];
      openLesson(list.filter(x => unlocked(x) && !(S.stars[x.id] > 0))[0] || list[0]);
      return;
    }
    const lb = e.target.closest('[data-les]');
    if (lb) { const l = findLesson(lb.getAttribute('data-les')); S.selLesson = l.id; openLesson(l); return; }
    const go = e.target.closest('[data-les-go],[data-les-listen]');
    if (go) {
      const listen = go.hasAttribute('data-les-listen');
      const l = findLesson(go.getAttribute(listen ? 'data-les-listen' : 'data-les-go'));
      openLesson(l, listen ? 'listen' : 'play');
      renderMineSelect();
      $('stage').scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => start(), 350);
    }
  }

  /* ==================== 谱架与导入 ==================== */
  function saveShelf() {
    if (!store.set('shelf', S.shelf)) toast('浏览器存储满了，没能保存');
  }
  function shelfSummary(song) {
    const insts = {};
    song.tracks.forEach(t => { insts[t.inst] = (insts[t.inst] || 0) + 1; });
    return WB.INST_ORDER.filter(k => insts[k]).map(k => INST[k].icon + INST[k].name + (insts[k] > 1 ? '×' + insts[k] : '')).join(' ');
  }
  function renderShelf() {
    const list = $('shelfList');
    $('shelfCount').textContent = S.shelf.length ? '共 ' + S.shelf.length + ' 首，存在这个浏览器里' : '';
    if (!S.shelf.length) {
      list.innerHTML = '<div class="card" style="grid-column:1/-1"><p class="note">还没有保存的谱子。在下面贴入文本谱、检查后保存；或者在「写歌」里写好一首点「保存到谱架」。</p></div>';
      return;
    }
    list.innerHTML = S.shelf.map(it => {
      const on = S.src.kind === 'shelf' && S.src.id === it.id;
      return '<div class="shcard' + (on ? ' sel' : '') + '" data-id="' + it.id + '"><button type="button" class="shmain" data-sh="open"><b>' + esc(it.name) + '</b><span>' + esc(it.meta || '') + '</span><small>' + esc(it.insts || '') + '</small><small>' + new Date(it.at).toLocaleDateString() + (it.kind === 'draft' ? ' · 自己写的' : ' · 导入') + '</small></button>' +
        '<div class="shacts"><button type="button" class="mini" data-sh="open">练习</button><button type="button" class="mini" data-sh="edit">改文本</button><button type="button" class="mini" data-sh="write">拿去写歌</button><button type="button" class="mini" data-sh="copy">复制文本</button><button type="button" class="mini danger" data-sh="del">删除</button></div></div>';
    }).join('');
  }
  function shelfEntry(song, text, kind, id) {
    return { id: id || 's' + Date.now().toString(36), name: song.name, text: text, kind: kind || 'import', at: Date.now(), meta: songMeta(song), insts: shelfSummary(song) };
  }
  function putShelf(entry) {
    const i = S.shelf.findIndex(x => x.id === entry.id);
    if (i >= 0) S.shelf[i] = entry;
    else {
      if (S.shelf.length >= 80) { toast('谱架最多放 80 首，先删掉几首'); return false; }
      S.shelf.unshift(entry);
    }
    saveShelf();
    renderShelf();
    return true;
  }
  function onShelf(e) {
    const b = e.target.closest('[data-sh]');
    if (!b) return;
    const card = b.closest('[data-id]'), id = card.getAttribute('data-id');
    const it = S.shelf.filter(x => x.id === id)[0];
    if (!it) return;
    const act = b.getAttribute('data-sh');
    if (act === 'open') {
      const r = WB.parseScore(it.text);
      if (!r.song) { toast('这首谱子解析失败了，点「改文本」看看'); return; }
      load(r.song, { kind: 'shelf', id: it.id }, { guide: false });
      renderShelf();
      $('stage').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (act === 'edit') {
      $('impText').value = it.text;
      S.editId = it.id;
      editNote();
      checkImport();
      $('impCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (act === 'write') {
      const r = WB.parseScore(it.text);
      if (r.song && WB.writer) { WB.writer.adopt(r.song); show('write'); }
    } else if (act === 'copy') copyText(it.text, '已复制「' + it.name + '」的文本');
    else if (act === 'del') {
      if (!b.classList.contains('armed')) {
        b.classList.add('armed');
        b.textContent = '再点一次删除';
        setTimeout(() => { if (b.isConnected) { b.classList.remove('armed'); b.textContent = '删除'; } }, 3000);
        return;
      }
      S.shelf = S.shelf.filter(x => x.id !== id);
      if (S.editId === id) { S.editId = null; editNote(); }
      saveShelf();
      renderShelf();
      toast('已删除「' + it.name + '」');
    }
  }
  function editNote() {
    const it = S.editId && S.shelf.filter(x => x.id === S.editId)[0];
    $('impEditing').hidden = !it;
    if (it) $('impEditingName').textContent = it.name;
    $('impSave').textContent = it ? '保存修改' : '保存到谱架';
  }
  function checkImport() {
    const text = $('impText').value;
    const rep = $('impReport');
    if (!text.trim()) { rep.innerHTML = '<div class="rep err"><b>文本框是空的</b><p>把 AI 回复的代码块贴进来，或者点「填入示例」。</p></div>'; S.imported = null; return null; }
    const r = WB.parseScore(text);
    S.imported = r.song && !r.errors.length ? { song: r.song, text: text } : null;
    let h = '';
    if (r.errors.length || !r.song) {
      h += '<div class="rep err"><b>没法导入</b><ul>' + (r.errors.length ? r.errors : ['没有找到任何乐器行。']).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>';
      rep.innerHTML = h;
      return null;
    }
    const s = r.song;
    const have = {};
    s.tracks.forEach(t => { have[t.inst] = 1; });
    const miss = WB.INST_ORDER.filter(k => !have[k] && k !== 'melody');
    h += '<div class="rep ok"><b>识别成功：' + esc(s.name) + '</b><p>' + esc(songMeta(s)) + '</p><p>乐器：' + esc(shelfSummary(s)) + '</p><p>段落：' + s.sections.map(x => esc(x.name) + '（' + (x.from + 1) + '–' + (x.to + 1) + '）').join('、') + '</p>' +
      '<button type="button" class="btn sm" id="impGo">已装进上面的合练台，去试听 ↑</button></div>';
    if (r.warnings.length) h += '<div class="rep warn"><b>自动修正了这些地方，建议对照原谱看一眼</b><ul>' + r.warnings.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>';
    if (r.notes && r.notes.length) h += '<div class="rep nt"><b>谱里的备注</b><ul>' + r.notes.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>';
    if (miss.length) {
      const noChord = !s.chords.some(c => c && c.length);
      h += '<div class="rep nt"><b>这份谱没有' + miss.map(k => INST[k].name).join('、') + '</b><p>可以按和弦自动补上，变成一整支乐队；补完的文本会替换上面的文本框，你可以接着改。' + (noChord ? '（谱里没有和弦行，补出来的乐队都会停在主和弦上，建议先加一行「和弦:」。）' : '') + '</p>' +
        '<div class="rowset" style="margin-top:4px"><select id="fillStyle" aria-label="补齐用的风格">' + Object.keys(WB.STYLES).map(k => '<option value="' + k + '">' + WB.STYLES[k].name + '</option>').join('') + '</select><button type="button" class="btn sm co" id="impFill">一键补齐乐队</button></div></div>';
    }
    rep.innerHTML = h;
    load(WB.songCopy(s), { kind: 'import', id: '' }, { guide: false });
    return r;
  }
  function fillBand(song, style, insts) {
    const have = {};
    song.tracks.forEach(t => { have[t.inst] = 1; });
    (insts || WB.INST_ORDER.filter(k => !have[k] && k !== 'melody')).forEach(k => {
      const ti = WB.addTrack(song, k);
      WB.arrange(song, ti, style || 'pop', 0, song.bars - 1);
    });
    return song;
  }
  function onImportReport(e) {
    if (e.target.closest('#impGo')) { $('stage').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (e.target.closest('#impFill')) {
      if (!S.imported) return;
      const style = $('fillStyle').value;
      const song = fillBand(WB.songCopy(S.imported.song), style);
      const notes = ($('impText').value.match(/^\s*\/\/.*$/gm) || []).join('\n');
      $('impText').value = WB.toText(song) + (notes ? '\n' + notes + '\n' : '');
      checkImport();
      toast('补齐了，文本框已更新');
    }
  }
  function saveImport() {
    const r = checkImport();
    if (!r || !r.song) return;
    const text = $('impText').value;
    const entry = shelfEntry(r.song, text, 'import', S.editId || undefined);
    const old = S.editId && S.shelf.filter(x => x.id === S.editId)[0];
    if (old) entry.kind = old.kind;
    if (putShelf(entry)) {
      toast((S.editId ? '已保存修改：' : '已保存到谱架：') + r.song.name);
      S.editId = entry.id;
      editNote();
      S.src = { kind: 'shelf', id: entry.id };
      renderStageHead();
      renderShelf();
    }
  }

  /* ==================== 标签页 ==================== */
  const TABS = ['songs', 'learn', 'write', 'shelf', 'help'];
  function show(tab, noHash) {
    if (TABS.indexOf(tab) < 0) tab = 'songs';
    const was = S.tab;
    S.tab = tab;
    TABS.forEach(t => {
      $('p-' + t).hidden = t !== tab;
      const b = document.querySelector('nav.tabs [data-tab="' + t + '"]');
      if (b) b.setAttribute('aria-selected', String(t === tab));
    });
    if (!noHash && history.replaceState) history.replaceState(null, '', '#' + tab);
    if (tab === 'songs') {
      if (S.song && S.src.kind !== 'lib' && S.src.kind !== 'import' && S.src.kind !== 'shelf') openSong(S.selSong);
      else { renderSongs(); renderSongDetail(); }
    }
    if (tab === 'learn') {
      renderLearn();
      if (S.src.kind !== 'lesson') {
        const list = WB.LESSONS[S.learnInst];
        const l = (S.selLesson && findLesson(S.selLesson)) || list.filter(x => unlocked(x) && !(S.stars[x.id] > 0))[0] || list[0];
        openLesson(l);
      }
    }
    if (tab === 'shelf') renderShelf();
    if (tab === 'write' && WB.writer) WB.writer.enter();
    else if (was === 'write' && S.song) { renderHeads(); draw(); }
  }

  /* ==================== 设置 ==================== */
  function renderSettings() {
    $('vol').value = SET.vol; $('volO').textContent = Math.round(SET.vol * 100) + '%';
    $('cvol').value = SET.cvol; $('cvolO').textContent = Math.round(SET.cvol * 100) + '%';
    $('off').value = SET.off; $('offO').textContent = SET.off + ' ms';
    $('loose').checked = SET.loose;
    $('jpLabel').checked = SET.jp;
    $('storeNote').textContent = store.ok ? '进度和谱架保存在这个浏览器里，清除浏览器数据会一起清掉。' : '这个浏览器不让网页存数据（可能是无痕模式），关掉页面后谱架和进度会丢失。';
  }
  function saveSet() { store.set('set', SET); }

  /* ==================== 事件绑定 ==================== */
  function bind() {
    document.querySelector('nav.tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) show(b.getAttribute('data-tab')); });
    window.addEventListener('hashchange', () => show(location.hash.slice(1), true));
    $('go').addEventListener('click', toggle);
    $('mode').addEventListener('click', e => {
      const b = e.target.closest('[data-m]');
      if (!b) return;
      if (E.on) stop(false);
      S.mode = b.getAttribute('data-m');
      renderMineSelect(); renderHeads(); hud();
    });
    $('mine').addEventListener('change', e => setMine(Number(e.target.value)));
    $('guide').addEventListener('change', e => { S.guide = e.target.checked; if (E.on) stop(false); hud(); });
    $('clickOn').addEventListener('change', e => { S.click = e.target.checked; });
    $('tlHeads').addEventListener('click', onHeadClick);
    $('tlHeads').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-act]')) { e.preventDefault(); e.stopPropagation(); onHeadClick(e); } });
    $('tlView').addEventListener('click', onTimelineClick);
    $('tlView').addEventListener('scroll', () => { if (!E.on) draw(); }, { passive: true });
    $('ipanel').addEventListener('pointerdown', e => { onPanelDown(e); onPadDown(e); });
    $('ipanel').addEventListener('pointermove', onPadMove);
    $('ipanel').addEventListener('pointerup', onPadUp);
    $('ipanel').addEventListener('pointercancel', () => { SW.id = null; });
    $('smap').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) setRange(Number(b.getAttribute('data-a')), Number(b.getAttribute('data-b'))); });
    $('dkFrom').addEventListener('change', e => { const v = clamp(Math.round(Number(e.target.value) || 1), 1, S.song.bars) - 1; setRange(v, Math.max(v, S.to)); });
    $('dkTo').addEventListener('change', e => { const v = clamp(Math.round(Number(e.target.value) || 1), 1, S.song.bars) - 1; setRange(Math.min(S.from, v), v); });
    $('dkMinus').addEventListener('click', () => setBpm(S.bpm - 5));
    $('dkPlus').addEventListener('click', () => setBpm(S.bpm + 5));
    $('dkBpm').addEventListener('change', e => setBpm(e.target.value));
    $('dkRange').addEventListener('input', e => setBpm(e.target.value));
    $('dkPcts').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) setBpm(S.song.bpm * Number(b.getAttribute('data-p')) / 100); });
    $('dkLoop').addEventListener('change', e => { S.loop = e.target.checked; if (!S.loop) { S.climb = false; $('dkClimb').checked = false; } if (E.on) stop(false); hud(); });
    $('dkClimb').addEventListener('change', e => { S.climb = e.target.checked; if (S.climb) { S.loop = true; $('dkLoop').checked = true; } if (E.on) stop(false); hud(); });
    $('dkStep').addEventListener('change', e => { S.step = clamp(Math.round(Number(e.target.value) || 3), 1, 20); e.target.value = S.step; });
    $('songGrid').addEventListener('click', e => { const b = e.target.closest('[data-song]'); if (b) openSong(b.getAttribute('data-song')); });
    $('songDet').addEventListener('click', onSongDet);
    $('p-learn').addEventListener('click', onLearn);
    $('shelfList').addEventListener('click', onShelf);
    $('impCheck').addEventListener('click', checkImport);
    $('impSave').addEventListener('click', saveImport);
    $('impSample').addEventListener('click', () => { $('impText').value = WB.SAMPLE; S.editId = null; editNote(); checkImport(); });
    $('impClear').addEventListener('click', () => { $('impText').value = ''; $('impReport').innerHTML = ''; S.editId = null; editNote(); });
    $('impCancel').addEventListener('click', () => { S.editId = null; editNote(); });
    $('impReport').addEventListener('click', onImportReport);
    $('aiCopy').addEventListener('click', () => copyText(WB.AI_PROMPT, '提示词已复制，连同谱子照片发给 AI'));
    $('modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });
    document.addEventListener('keydown', onKey);
    $('vol').addEventListener('input', e => { SET.vol = Number(e.target.value); $('volO').textContent = Math.round(SET.vol * 100) + '%'; if (au.ctx) au.setMaster(SET.vol); saveSet(); });
    $('cvol').addEventListener('input', e => { SET.cvol = Number(e.target.value); $('cvolO').textContent = Math.round(SET.cvol * 100) + '%'; if (au.ctx) au.setClick(SET.cvol); saveSet(); });
    $('off').addEventListener('input', e => { SET.off = Number(e.target.value); $('offO').textContent = SET.off + ' ms'; saveSet(); });
    $('loose').addEventListener('change', e => { SET.loose = e.target.checked; saveSet(); });
    $('jpLabel').addEventListener('change', e => { SET.jp = e.target.checked; saveSet(); labelPiano(); });
    let rz = 0;
    window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (S.song) { layout(); draw(); } }, 120); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && E.on) stop(false); });
  }

  function boot() {
    bind();
    renderSettings();
    $('aiPrompt').value = WB.AI_PROMPT;
    editNote();
    const so = libSong(S.selSong);
    load(WB.songCopy(parsedLib(so)), { kind: 'lib', id: so.id }, {});
    show(location.hash.slice(1) || 'songs', true);
  }

  WB.app = {
    S: S, E: E, SET: SET, store: store, G: G,
    load: load, refresh: refresh, start: start, stop: stop, toggle: toggle, draw: draw, layout: layout,
    renderHeads: renderHeads, renderPanel: renderPanel, renderDeck: renderDeck, renderStageHead: renderStageHead, renderShelf: renderShelf,
    toast: toast, modal: modal, closeModal: closeModal, esc: esc, clamp: clamp, copyText: copyText,
    posAt: posAt, setRange: setRange, setMine: setMine, fillBand: fillBand, putShelf: putShelf, shelfEntry: shelfEntry,
    songMeta: songMeta, keyText: keyText, show: show, xOf: xOf, applyMix: applyMix, sound: sound, secColor: secColor
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})();
