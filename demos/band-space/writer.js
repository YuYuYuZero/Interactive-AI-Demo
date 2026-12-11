/* 乐队空间 · 写歌：新建、改和弦、逐小节编辑、加减乐器、录制、段落 */
(function () {
  'use strict';
  const WB = window.WB, A = WB.app, INST = WB.INST, au = WB.au;
  const $ = id => document.getElementById(id);
  const esc = A.esc, clamp = A.clamp;
  const S = A.S;
  const undo = [];
  let prev = null, ED = null, CH = null, body = null, dirty = false;

  const KEYS_MAJ = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const KEYS_MIN = ['Am', 'Bbm', 'Bm', 'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m'];
  const FORMS = {
    short: [['前奏', 4], ['主歌', 8], ['副歌', 8], ['尾声', 2]],
    full: [['前奏', 4], ['主歌', 8], ['副歌', 8], ['主歌 2', 8], ['副歌 2', 8], ['尾声', 2]],
    loop: [['循环', 8]]
  };
  const CYC = { guitar: ['-', 'D', 'U', 'X', 'B', '3', '2', '1'], keys: ['-', 'x', 'X', 'b', '1', '3', '5', '8'], bass: ['-', 'R', '5', '8', '3', '7', '.'] };
  const CYC_TIP = {
    guitar: 'D 下扫 · U 上扫 · X 切音 · B 低音弦 · 3 2 1 第几弦',
    keys: 'x 右手和弦 · X 低音 + 和弦 · b 左手低音 · 1 3 5 8 和弦里的单音',
    bass: 'R 根音 · 5 五音 · 8 高八度根音 · 3 三音 · 7 七音 · . 停'
  };

  function song() { return S.song; }
  function canEdit() { return S.tab === 'write' && S.src.kind === 'draft'; }
  function persist() { A.store.set('draft', S.song); }
  function snap() { undo.push(JSON.stringify(S.song)); if (undo.length > 40) undo.shift(); }
  function touchAll() { S.song.tracks.forEach(t => WB.touch(t)); }
  function soft() { S.ver++; A.draw(); persist(); }
  function hard() { touchAll(); A.refresh(); persist(); renderTools(); }

  /* ==================== 进入写歌 ==================== */
  function enter() {
    if (S.src.kind !== 'draft') {
      if (S.song) prev = { song: S.song, name: S.song.name };
      const saved = A.store.get('draft', null);
      const sg = saved && saved.tracks && saved.bars ? saved : WB.newSong({ name: '我的新歌', style: 'pop', key: 'C', melody: true, seed: 7 });
      A.load(sg, { kind: 'draft', id: 'draft' }, { guide: false, mode: 'play' });
      persist();
    } else { A.renderHeads(); A.draw(); }
    renderTools();
  }
  function adopt(sg, keepView) {
    if (S.src.kind === 'draft') snap();
    const opt = { guide: false, mode: 'play' };
    if (keepView) Object.assign(opt, { from: S.from, to: S.to, bpm: S.bpm, mine: Math.min(S.mine, sg.tracks.length - 1), keepScroll: true });
    A.load(sg, { kind: 'draft', id: 'draft' }, opt);
    persist();
    renderTools();
  }

  /* ==================== 工具区 ==================== */
  function opts(list, val) { return list.map(o => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(val) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join(''); }
  function renderTools() {
    const sg = song();
    const styles = Object.keys(WB.STYLES).map(k => [k, WB.STYLES[k].name + ' · ' + WB.STYLES[k].bpm]);
    if (!$('nwStyle').options.length) {
      $('nwStyle').innerHTML = opts(styles, 'pop');
      $('nwKey').innerHTML = opts(KEYS_MAJ.map(k => [k, k + ' 大调']).concat(KEYS_MIN.map(k => [k, k.slice(0, -1) + ' 小调'])), 'C');
      $('arStyle').innerHTML = opts(styles, 'pop');
    }
    $('nwCopy').textContent = prev ? '把「' + prev.name + '」拿来改' : '把曲库里的歌拿来改';
    if (!sg || S.src.kind !== 'draft') return;
    $('wName').value = sg.name;
    $('wBpm').value = sg.bpm;
    const kl = sg.minor ? KEYS_MIN : KEYS_MAJ;
    const cur = sg.minor ? WB.pcName(sg.tonic - 3, sg.tonic) + 'm' : WB.pcName(sg.tonic, sg.tonic);
    let kv = kl.filter(k => { const p = WB.parseKey(k); return p && p.tonic === sg.tonic; })[0] || cur;
    $('wKey').innerHTML = opts(kl.map(k => [k, sg.minor ? k.slice(0, -1) + ' 小调' : k + ' 大调（1=' + k + '）']), kv);
    const trs = sg.tracks.map((t, i) => [i, INST[t.inst].icon + ' ' + t.name]);
    const keepAr = $('arTrack').value, keepRec = $('recTrack').value;
    $('arTrack').innerHTML = opts(trs, keepAr !== '' && Number(keepAr) < trs.length ? keepAr : Math.max(0, S.mine));
    $('recTrack').innerHTML = opts(trs, keepRec !== '' && Number(keepRec) < trs.length ? keepRec : Math.max(0, S.mine));
    $('addInst').innerHTML = WB.INST_ORDER.map(k => '<button type="button" class="mini" data-add="' + k + '" style="border-color:' + INST[k].color + '">' + INST[k].icon + ' ' + INST[k].name + '</button>').join('');
    $('secList').innerHTML = sg.sections.map((s, i) =>
      '<div class="secrow" data-sec="' + i + '"><span class="bn" style="color:' + A.secColor(s, i) + '">第 ' + (s.from + 1) + '–' + (s.to + 1) + ' 小节</span>' +
      '<input type="text" value="' + esc(s.name) + '" data-sec-name aria-label="段落名">' +
      '<button type="button" class="mini" data-sec-act="sel">选中</button><button type="button" class="mini" data-sec-act="dup">复制到最后</button>' +
      (sg.sections.length > 1 ? '<button type="button" class="mini danger" data-sec-act="del">删除</button>' : '') + '</div>').join('');
    $('wUndo').disabled = !undo.length;
  }

  /* ==================== 新建 / 属性 ==================== */
  function newSong() {
    const sg = WB.newSong({
      name: '我的新歌', style: $('nwStyle').value, key: $('nwKey').value,
      bpm: clamp(Math.round(Number($('nwBpm').value) || 96), 40, 220), beats: Number($('nwBeats').value),
      form: FORMS[$('nwForm').value] || FORMS.short, melody: $('nwMel').checked, seed: Date.now() % 9973
    });
    adopt(sg);
    A.toast('新歌骨架生成好了，点「开始」听听');
  }
  function shiftChord(name, d, tonic) {
    const ci = WB.chordInfo(name);
    if (!ci) return name;
    const r = WB.pcName(ci.root + d, tonic) + ci.q;
    return ci.bass !== ci.root ? r + '/' + WB.pcName(ci.bass + d, tonic) : r;
  }
  function transpose(to) {
    const sg = song(), k = WB.parseKey(to);
    if (!k) return;
    let d = WB.mod(k.tonic - sg.tonic, 12);
    if (d > 6) d -= 12;
    if (!d) return;
    snap();
    sg.chords.forEach(cs => { if (cs) cs.forEach(c => { c.name = shiftChord(c.name, d, k.tonic); }); });
    sg.tracks.forEach(t => t.bars.forEach(c => { if (c && c.k === 'n') c.ev.forEach(e => { e.m = e.m.map(m => m + d); }); }));
    sg.tonic = k.tonic;
    sg.keyName = k.label;
    hard();
    A.toast('已移到 ' + (sg.minor ? k.label.slice(0, -1) + ' 小调' : k.label + ' 大调'));
  }

  /* ==================== 乐器 ==================== */
  function addInst(inst) {
    const sg = song();
    snap();
    const ti = WB.addTrack(sg, inst);
    if (S.mine >= ti) S.mine++;
    if (inst !== 'melody') WB.arrange(sg, ti, $('arStyle').value || 'pop', 0, sg.bars - 1);
    hard();
    A.toast(inst === 'melody' ? '加了一条空的主旋律：点格子写音符，或者点「旋律灵感」' : '加了「' + sg.tracks[ti].name + '」，按' + WB.STYLES[$('arStyle').value || 'pop'].name + '风格编好了');
  }
  function addMenu() {
    if (!canEdit()) return;
    A.closeModal();
    const b = A.modal('<h2>加一件乐器</h2><p class="hint">同一种乐器可以加好几件，比如木吉他 + 电吉他、钢琴 + 合成器。</p><div class="ipick" style="margin-top:10px">' +
      WB.INST_ORDER.map(k => '<button type="button" style="--c:' + INST[k].color + '" data-add="' + k + '"><span class="ic">' + INST[k].icon + '</span><span><b>' + INST[k].name + '</b><small>' + esc(INST[k].hint) + '</small></span></button>').join('') + '</div>');
    b.addEventListener('click', e => { const x = e.target.closest('[data-add]'); if (x) { A.closeModal(); addInst(x.getAttribute('data-add')); } });
  }
  function trackMenu(ti) {
    const sg = song(), tr = sg.tracks[ti];
    if (!tr) return;
    snap();
    dirty = false;
    const tims = WB.TIMBRES[tr.inst];
    const h = '<h2 style="color:' + INST[tr.inst].color + '">' + INST[tr.inst].icon + ' ' + esc(tr.name) + '</h2>' +
      '<div class="frm" style="margin-top:10px"><label for="tmName">名称</label><input type="text" id="tmName" value="' + esc(tr.name) + '">' +
      (tims.length > 1 ? '<label for="tmTim">音色</label><select id="tmTim">' + opts(tims, tr.timbre) + '</select>' : '') +
      '<label for="tmVol">音量</label><input type="range" id="tmVol" min="0" max="1.5" step="0.05" value="' + (tr.vol === undefined ? 1 : tr.vol) + '"></div>' +
      '<div class="rowset" style="margin-top:14px"><button type="button" class="btn sm" data-tm="dup">再加一件一样的</button><button type="button" class="btn sm" data-tm="clear">清空所有小节</button><button type="button" class="btn sm co" data-tm="del">删除这件乐器</button><button type="button" class="btn sm go2" data-tm="ok">完成</button></div>';
    const b = A.modal(h);
    const close = () => { if (!dirty) undo.pop(); A.closeModal(); hard(); };
    b.addEventListener('input', e => {
      dirty = true;
      if (e.target.id === 'tmName') tr.name = e.target.value.trim() || INST[tr.inst].name;
      if (e.target.id === 'tmVol') { tr.vol = Number(e.target.value); A.applyMix(); }
      persist();
    });
    b.addEventListener('change', e => { if (e.target.id === 'tmTim') { dirty = true; tr.timbre = e.target.value; persist(); au.init(); A.sound({ k: tr.inst === 'guitar' ? 'dir' : 'pc', dir: 'D', midi: 60 }, tr, null, 0); } });
    b.addEventListener('click', e => {
      const x = e.target.closest('[data-tm]');
      if (!x) return;
      const act = x.getAttribute('data-tm');
      if (act === 'ok') { close(); return; }
      dirty = true;
      if (act === 'dup') {
        const c = JSON.parse(JSON.stringify(tr));
        const at = WB.addTrack(sg, tr.inst, tr.name + ' 2');
        const nt = sg.tracks[at];
        nt.bars = c.bars; nt.timbre = c.timbre; nt.vol = c.vol;
        if (S.mine >= at) S.mine++;
        A.closeModal(); hard();
      } else if (act === 'clear') {
        tr.bars = tr.bars.map(() => null);
        WB.touch(tr);
        A.closeModal(); hard();
      } else if (act === 'del') {
        if (!x.classList.contains('armed')) { x.classList.add('armed'); x.textContent = '再点一次确认删除'; return; }
        sg.tracks.splice(ti, 1);
        if (S.mine === ti) S.mine = -1; else if (S.mine > ti) S.mine--;
        A.closeModal(); hard();
        A.toast('已删除「' + tr.name + '」，可以点「撤销」找回');
      }
    });
  }
  function arrangeTrack() {
    const sg = song(), ti = Number($('arTrack').value), tr = sg.tracks[ti];
    if (!tr) return;
    snap();
    WB.arrange(sg, ti, $('arStyle').value, S.from, S.to);
    hard();
    A.toast('「' + tr.name + '」第 ' + (S.from + 1) + '–' + (S.to + 1) + ' 小节已按' + WB.STYLES[$('arStyle').value].name + '风格编好');
  }
  function melodyIdea() {
    const sg = song();
    let ti = Number($('arTrack').value);
    if (!sg.tracks[ti] || sg.tracks[ti].inst !== 'melody') ti = sg.tracks.findIndex(t => t.inst === 'melody');
    snap();
    if (ti < 0) { ti = WB.addTrack(sg, 'melody'); if (S.mine >= ti) S.mine++; }
    WB.melodyIdea(sg, ti, S.from, S.to, Date.now() % 9973);
    hard();
    A.toast('第 ' + (S.from + 1) + '–' + (S.to + 1) + ' 小节写了一段旋律，不满意就再点一次');
  }
  function fillBand() {
    const sg = song();
    const have = {};
    sg.tracks.forEach(t => { have[t.inst] = 1; });
    const miss = WB.INST_ORDER.filter(k => !have[k]);
    if (!miss.length) { A.toast('五件乐器都齐了'); return; }
    snap();
    A.fillBand(sg, $('arStyle').value, miss.filter(k => k !== 'melody'));
    if (!have.melody) { const ti = WB.addTrack(sg, 'melody'); WB.melodyIdea(sg, ti, 0, sg.bars - 1, Date.now() % 9973); }
    S.mine = Math.min(S.mine, sg.tracks.length - 1);
    hard();
    A.toast('补上了：' + miss.map(k => INST[k].name).join('、'));
  }

  /* ==================== 段落 ==================== */
  function spliceBars(at, n, fill) {
    const sg = song();
    const ins = (arr, mk) => { const add = []; for (let i = 0; i < n; i++) add.push(mk(i)); arr.splice.apply(arr, [at, 0].concat(add)); };
    ins(sg.chords, i => JSON.parse(JSON.stringify(fill.chords[i] || [])));
    if (sg.lyrics || fill.lyrics) { if (!sg.lyrics) sg.lyrics = new Array(sg.bars).fill(''); ins(sg.lyrics, i => (fill.lyrics && fill.lyrics[i]) || ''); }
    sg.tracks.forEach((t, ti) => ins(t.bars, i => { const c = fill.track(ti, i); return c ? JSON.parse(JSON.stringify(c)) : null; }));
    sg.bars += n;
  }
  function sectionAct(i, act) {
    const sg = song(), sec = sg.sections[i];
    if (!sec) return;
    if (act === 'sel') { A.setRange(sec.from, sec.to); return; }
    snap();
    const n = sec.to - sec.from + 1;
    if (act === 'dup') {
      const at = sg.bars;
      spliceBars(at, n, {
        chords: sg.chords.slice(sec.from, sec.to + 1),
        lyrics: sg.lyrics ? sg.lyrics.slice(sec.from, sec.to + 1) : null,
        track: (ti, k) => sg.tracks[ti].bars[sec.from + k]
      });
      const nm = /\d$/.test(sec.name) ? sec.name.replace(/\d+$/, m => String(Number(m) + 1)) : sec.name + ' 2';
      sg.sections.push({ name: nm, base: nm, ri: 0, rn: 1, from: at, to: at + n - 1 });
      A.toast('「' + sec.name + '」复制到了最后');
    } else if (act === 'del') {
      sg.chords.splice(sec.from, n);
      if (sg.lyrics) sg.lyrics.splice(sec.from, n);
      sg.tracks.forEach(t => t.bars.splice(sec.from, n));
      sg.bars -= n;
      sg.sections.splice(i, 1);
      sg.sections.forEach(s => { if (s.from > sec.to) { s.from -= n; s.to -= n; } });
      A.toast('删掉了「' + sec.name + '」，可以点「撤销」找回');
    }
    S.from = 0; S.to = sg.bars - 1;
    hard();
  }
  function addSection() {
    const sg = song();
    const nm = ($('secName').value || '').trim() || '新段落';
    const n = clamp(Math.round(Number($('secBars').value) || 4), 1, 32);
    if (sg.bars + n > 400) { A.toast('最多 400 小节'); return; }
    snap();
    const last = sg.sections[sg.sections.length - 1];
    const src = last ? last.from : 0;
    const prog = sg.chords.slice(0, Math.min(4, sg.bars));
    spliceBars(sg.bars, n, {
      chords: (function () { const a = []; for (let i = 0; i < n; i++) a.push(prog[i % Math.max(1, prog.length)] || []); return a; })(),
      lyrics: null,
      track: ti => { const c = sg.tracks[ti].bars[src]; return c && c.k !== 'n' ? c : null; }
    });
    sg.sections.push({ name: nm, base: nm, ri: 0, rn: 1, from: sg.bars - n, to: sg.bars - 1 });
    $('secName').value = '';
    S.from = sg.bars - n; S.to = sg.bars - 1;
    hard();
    A.toast('加了「' + nm + '」' + n + ' 小节：伴奏照最后一段铺好了，旋律是空的');
  }

  /* ==================== 和弦 ==================== */
  function chordPicker(b) {
    const sg = song();
    snap(); dirty = false;
    const cs = sg.chords[b] || [];
    CH = { b: b, split: cs.length > 1, slot: 0, a: cs[0] ? cs[0].name : '', c: cs[1] ? cs[1].name : (cs[0] ? cs[0].name : '') };
    body = A.modal('<div id="chBody"></div>');
    renderChord();
    body.addEventListener('click', onChordClick);
    body.addEventListener('change', e => {
      if (e.target.id === 'chSplit') { CH.split = e.target.checked; CH.slot = CH.split ? 1 : 0; applyChord(); renderChord(); }
    });
    body.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'chFree') { e.preventDefault(); freeChord(); } });
  }
  function renderChord() {
    const sg = song(), b = CH.b;
    const list = WB.diatonic(sg.tonic, sg.minor);
    const cur = CH.slot ? CH.c : CH.a;
    const h = '<h2>第 ' + (b + 1) + ' 小节的和弦</h2>' +
      '<p class="hint">前 6 个是这个调里最常用的和弦，后面是常见的七和弦和变化和弦。</p>' +
      '<label class="chk" style="margin-top:6px"><input type="checkbox" id="chSplit"' + (CH.split ? ' checked' : '') + '>这一小节换两个和弦（前半 / 后半）</label>' +
      (CH.split ? '<div class="seg" style="margin:6px 0"><button type="button" data-slot="0" aria-pressed="' + (CH.slot === 0) + '">前半：' + esc(CH.a || '无') + '</button><button type="button" data-slot="1" aria-pressed="' + (CH.slot === 1) + '">后半：' + esc(CH.c || '无') + '</button></div>' : '') +
      '<div class="chpick" style="margin-top:8px">' + list.map((n, i) => '<button type="button" class="btn sm' + (n === cur ? ' go2' : '') + '" data-ch="' + esc(n) + '"' + (i === 6 ? ' style="margin-left:12px"' : '') + '>' + esc(n) + '</button>').join('') + '</div>' +
      '<div class="rowset" style="margin-top:10px"><input type="text" id="chFree" placeholder="其他和弦：E7、Bbmaj7、C/E" style="width:14em"><button type="button" class="btn sm" data-chfree>用这个</button></div>' +
      '<div class="rowset" style="margin-top:12px"><button type="button" class="btn sm" data-chop="prev">和上一小节一样</button><button type="button" class="btn sm" data-chop="none">不弹和弦（NC）</button><button type="button" class="btn sm" data-chop="next">下一小节 →</button><button type="button" class="btn sm go2" data-chop="ok">完成</button></div>';
    $('chBody').innerHTML = h;
  }
  function applyChord() {
    const sg = song(), b = CH.b;
    const out = [];
    if (CH.a) out.push({ at: 0, name: CH.a });
    if (CH.split && CH.c) out.push({ at: 0.5, name: CH.c });
    if (!CH.split && !CH.a && CH.c) out.push({ at: 0, name: CH.c });
    sg.chords[b] = out;
    dirty = true;
    touchAll();
    soft();
  }
  function pickChord(name) {
    if (CH.slot) CH.c = name; else CH.a = name;
    applyChord();
    renderChord();
    const ci = WB.chordInfo(name);
    if (ci && au.init()) WB.keysVoicing(ci).forEach(m => au.free('keys', 'epiano', '_preview', 'note', m));
  }
  function freeChord() {
    const v = ($('chFree').value || '').trim().replace(/♯/g, '#').replace(/♭/g, 'b');
    if (!v) return;
    const nm = v.charAt(0).toUpperCase() + v.slice(1);
    if (!WB.chordInfo(nm)) { A.toast('认不出「' + v + '」，试试 C、Am、G7、Fmaj7、C/E 这样的写法'); return; }
    pickChord(nm);
  }
  function onChordClick(e) {
    const c = e.target.closest('[data-ch]');
    if (c) { pickChord(c.getAttribute('data-ch')); return; }
    const sl = e.target.closest('[data-slot]');
    if (sl) { CH.slot = Number(sl.getAttribute('data-slot')); renderChord(); return; }
    if (e.target.closest('[data-chfree]')) { freeChord(); return; }
    const op = e.target.closest('[data-chop]');
    if (!op) return;
    const k = op.getAttribute('data-chop'), sg = song();
    if (k === 'prev' && CH.b > 0) {
      const p = sg.chords[CH.b - 1] || [];
      CH.split = p.length > 1; CH.a = p[0] ? p[0].name : ''; CH.c = p[1] ? p[1].name : '';
      applyChord(); renderChord();
    } else if (k === 'none') { CH.a = ''; CH.c = ''; CH.split = false; applyChord(); renderChord(); }
    else if (k === 'next') {
      if (CH.b + 1 >= sg.bars) { A.toast('已经是最后一小节'); return; }
      const nb = CH.b + 1, cs = sg.chords[nb] || [];
      CH = { b: nb, split: cs.length > 1, slot: 0, a: cs[0] ? cs[0].name : '', c: cs[1] ? cs[1].name : '' };
      renderChord();
    } else if (k === 'ok') { if (!dirty) undo.pop(); A.closeModal(); hard(); }
  }

  /* ==================== 小节编辑器 ==================== */
  function rollRange(tr) {
    const sg = song();
    if (tr.inst === 'bass') return [28, 52];
    if (tr.inst === 'keys') return [48, 79];
    if (tr.inst === 'guitar') return [40, 76];
    const b = WB.trackBase('melody', sg.tonic);
    return [b - 8, b + 17];
  }
  function stretchPat(p, n) {
    if (!p) return WB.rests(n);
    if (p.length === n) return p;
    if (p.length * 2 === n) return p.split('').map(c => c + '-').join('');
    if (p.length > n) return p.slice(0, n);
    return p + WB.rests(n - p.length);
  }
  function barEditor(ti, b) {
    const sg = song(), tr = sg.tracks[ti];
    if (!tr) return;
    snap(); dirty = false;
    const c = tr.bars[b];
    const mode = tr.inst === 'drums' ? 'drum' : c && c.k === 'n' ? 'notes' : c && c.k === 'p' ? 'pat' : tr.inst === 'melody' ? 'notes' : 'pat';
    ED = { ti: ti, b: b, mode: mode, len: tr.inst === 'bass' || tr.inst === 'melody' ? 1 : 2, chroma: false };
    body = A.modal('<div id="edBody"></div>', true);
    renderEd();
    body.addEventListener('click', onEdClick);
  }
  function chordsLine(b) {
    const sg = song(), cs = sg.chords[b] || [];
    return cs.length ? cs.map(c => c.name).join(' → ') : WB.chordAt(sg, b, 0) + '（沿用前面）';
  }
  function renderEd() {
    const sg = song(), tr = sg.tracks[ED.ti], b = ED.b, I = INST[tr.inst];
    let h = '<h2 style="color:' + I.color + '">' + I.icon + ' ' + esc(tr.name) + ' · 第 ' + (b + 1) + ' 小节</h2>' +
      '<p class="hint">和弦：' + esc(chordsLine(b)) + ' · 改完直接生效，可以在背景里看到时间线变化</p>';
    if (tr.inst !== 'drums' && tr.inst !== 'melody') {
      h += '<div class="seg" style="margin:8px 0"><button type="button" data-mode="pat" aria-pressed="' + (ED.mode === 'pat') + '">节奏型（跟着和弦走）</button><button type="button" data-mode="notes" aria-pressed="' + (ED.mode === 'notes') + '">具体音符</button></div>';
    }
    if (ED.mode === 'drum') h += drumEd(tr, b);
    else if (ED.mode === 'pat') h += patEd(tr, b);
    else h += rollEd(tr, b);
    h += '<div class="rowset" style="margin-top:12px;border-top:1px solid var(--line);padding-top:10px">' +
      '<button type="button" class="btn sm" data-ed="play">▶ 试听这一小节</button>' +
      '<button type="button" class="btn sm" data-ed="prevbar"' + (b > 0 ? '' : ' disabled') + '>复制上一小节</button>' +
      '<button type="button" class="btn sm" data-ed="sec">复制到本段每一小节</button>' +
      '<button type="button" class="btn sm" data-ed="range">复制到练习范围（' + (S.from + 1) + '–' + (S.to + 1) + '）</button>' +
      '<button type="button" class="btn sm" data-ed="clear">清空</button>' +
      '<span style="flex:1"></span>' +
      '<button type="button" class="btn sm" data-ed="left"' + (b > 0 ? '' : ' disabled') + '>← 上一小节</button>' +
      '<button type="button" class="btn sm" data-ed="right"' + (b < sg.bars - 1 ? '' : ' disabled') + '>下一小节 →</button>' +
      '<button type="button" class="btn sm go2" data-ed="ok">完成</button></div>';
    $('edBody').innerHTML = h;
  }
  function rollEd(tr, b) {
    const sg = song(), c = tr.bars[b], evs = c && c.k === 'n' ? c.ev : [];
    const rg = rollRange(tr), base = WB.trackBase(tr.inst === 'guitar' ? 'keys' : tr.inst, sg.tonic);
    const pcsScale = [0, 2, 4, 5, 7, 9, 11].map(x => WB.mod(x + sg.tonic, 12));
    const ci = WB.chordInfo(WB.chordAt(sg, b, 0));
    const ct = ci ? WB.chordPcs(ci) : [];
    const rows = [];
    const used = {};
    evs.forEach(e => e.m.forEach(m => { used[m] = 1; }));
    for (let m = rg[1]; m >= rg[0]; m--) if (ED.chroma || pcsScale.indexOf(WB.mod(m, 12)) >= 0 || used[m]) rows.push(m);
    const n = sg.beats * 4;
    let h = '<div class="rowset" style="margin:4px 0 8px"><span class="hint">点一下放音符，再点一下删掉。新音符长度：</span>' +
      [[0.25, '1/16'], [0.5, '半拍'], [1, '1 拍'], [2, '2 拍'], [sg.beats, '整小节']].map(o => '<button type="button" class="chipb' + (ED.len === o[0] ? ' sel' : '') + '" data-len="' + o[0] + '">' + o[1] + '</button>').join('') +
      '<label class="chk" style="margin-left:8px"><input type="checkbox" data-chroma' + (ED.chroma ? ' checked' : '') + '>显示升降音</label></div>';
    h += '<div class="roll" style="--c:' + INST[tr.inst].color + '"><table>';
    rows.forEach(m => {
      const isCt = ct.indexOf(WB.mod(m, 12)) >= 0;
      h += '<tr' + (WB.mod(m, 12) === sg.tonic ? ' class="blk"' : '') + '><td class="k' + (isCt ? ' ct' : '') + '">' + WB.jianpu(m, base) + ' ' + WB.midiName(m) + '</td>';
      for (let i = 0; i < n; i++) {
        const s = i / 4;
        let cls = i % 4 === 0 ? 'bt' : '';
        for (let k = 0; k < evs.length; k++) {
          const e = evs[k];
          if (e.m.indexOf(m) < 0) continue;
          if (Math.abs(e.s - s) < 0.13) { cls += ' on'; break; }
          if (s > e.s && s < e.s + e.d - 0.01) { cls += ' cont'; break; }
        }
        if (isCt && cls.indexOf('on') < 0 && cls.indexOf('cont') < 0) cls += ' ctrow';
        h += '<td class="' + cls + '" data-m="' + m + '" data-c="' + i + '"></td>';
      }
      h += '</tr>';
    });
    h += '</table></div><p class="hint" style="margin-top:6px">左边绿色的是当前和弦里的音，放在强拍上最稳。数字是简谱（1=' + WB.pcName(sg.tonic, sg.tonic) + '）。</p>';
    return h;
  }
  function rollClick(m, col) {
    const sg = song(), tr = sg.tracks[ED.ti], b = ED.b;
    let bar = tr.bars[b];
    if (!bar || bar.k !== 'n') bar = tr.bars[b] = { k: 'n', ev: [], tie: 0 };
    const s = col / 4;
    const hit = bar.ev.filter(e => e.m.indexOf(m) >= 0 && s >= e.s - 0.13 && s < e.s + e.d - 0.01)[0];
    if (hit) {
      hit.m = hit.m.filter(x => x !== m);
      if (!hit.m.length) bar.ev.splice(bar.ev.indexOf(hit), 1);
    } else {
      const d = Math.min(ED.len, sg.beats - s);
      const mono = tr.inst === 'melody' || tr.inst === 'bass';
      if (mono) {
        bar.ev = bar.ev.filter(e => !(e.s >= s - 1e-6 && e.s < s + d - 1e-6));
        bar.ev.forEach(e => { if (e.s < s && e.s + e.d > s) e.d = s - e.s; });
        bar.ev.push({ s: s, d: d, m: [m] });
      } else {
        const same = bar.ev.filter(e => Math.abs(e.s - s) < 1e-6 && Math.abs(e.d - d) < 1e-6)[0];
        if (same) { same.m.push(m); same.m.sort((x, y) => x - y); }
        else bar.ev.push({ s: s, d: d, m: [m] });
      }
      bar.ev.sort((x, y) => x.s - y.s);
      if (au.init()) au.free(tr.inst === 'guitar' ? 'guitar' : tr.inst, tr.timbre, tr.id, 'note', m);
    }
    if (!bar.ev.length) tr.bars[b] = null;
    edChanged(tr);
  }
  function patEd(tr, b) {
    const sg = song(), c = tr.bars[b], n = sg.beats * 4;
    const pat = stretchPat(c && c.k === 'p' ? c.pat : '', n);
    let h = '<div class="pre">' + (WB.PAT_NAMES[tr.inst] || []).map(p => '<button type="button" class="mini' + (stretchPat(p[0], n) === pat || p[0].slice(0, n) === pat ? ' sel' : '') + '" data-pat="' + p[0] + '" title="' + p[0] + '">' + esc(p[1]) + '</button>').join('') + '</div>';
    h += '<div class="pcells" style="--c:' + INST[tr.inst].color + '">';
    for (let i = 0; i < n; i++) {
      const ch = pat.charAt(i);
      h += '<button type="button" class="' + (i % 4 === 0 && i ? 'bt ' : '') + (ch !== '-' && ch !== '.' ? 'hit' : '') + '" data-cell="' + i + '" aria-label="第 ' + (Math.floor(i / 4) + 1) + ' 拍第 ' + (i % 4 + 1) + ' 格">' + (ch === '-' ? '·' : esc(ch)) + '</button>';
    }
    h += '</div><p class="hint">点格子轮换：' + esc(CYC_TIP[tr.inst]) + '。每 4 格是一拍，和弦取自上面的「和弦」行。</p>';
    return h;
  }
  function setPat(tr, pat) {
    const b = ED.b;
    tr.bars[b] = /^[-.]+$/.test(pat) ? null : { k: 'p', pat: pat };
    edChanged(tr);
  }
  function cellClick(i) {
    const sg = song(), tr = sg.tracks[ED.ti], c = tr.bars[ED.b], n = sg.beats * 4;
    const pat = stretchPat(c && c.k === 'p' ? c.pat : '', n);
    const cyc = CYC[tr.inst];
    const cur = pat.charAt(i);
    const nx = cyc[(cyc.indexOf(cur) + 1) % cyc.length];
    setPat(tr, pat.slice(0, i) + nx + pat.slice(i + 1));
  }
  function drumEd(tr, b) {
    const sg = song(), c = tr.bars[b], L = c && c.k === 'd' ? c.L || 16 : sg.beats * 4;
    const rows = c && c.k === 'd' ? c.rows : {};
    let h = '<div class="pre">' + Object.keys(WB.STYLES).map(k => '<button type="button" class="mini" data-dpre="' + k + '">' + WB.STYLES[k].name + '</button>').join('') +
      '<button type="button" class="mini" data-dpre="_fill">过门</button><button type="button" class="mini" data-dpre="_crash">加吊镲</button></div>';
    h += '<div class="roll" style="margin-top:8px"><table class="dgrid">';
    WB.DRUM_ROWS.forEach(code => {
      const r = rows[code] || '';
      h += '<tr><td class="k">' + WB.DR[code].n + ' ' + WB.DR[code].kb + '</td>';
      for (let i = 0; i < L; i++) {
        const ch = r.charAt(i);
        h += '<td class="' + (i % (L / sg.beats) === 0 ? 'bt ' : '') + (ch === 'x' ? 'on' : ch === 'o' ? 'op' : ch === 'g' ? 'gh' : '') + '" data-drow="' + code + '" data-c="' + i + '"></td>';
      }
      h += '</tr>';
    });
    h += '</table></div><p class="hint" style="margin-top:6px">点格子打一下。踩镲再点一次变开镲（金色），军鼓再点一次变轻音（灰紫）。</p>';
    return h;
  }
  function drumClick(code, i) {
    const sg = song(), tr = sg.tracks[ED.ti], b = ED.b;
    let c = tr.bars[b];
    if (!c || c.k !== 'd') c = tr.bars[b] = { k: 'd', L: sg.beats * 4, rows: {} };
    const L = c.L || 16;
    const r = (c.rows[code] || WB.rests(L)).split('');
    const cur = r[i] || '-';
    const cyc = code === 'HH' ? ['-', 'x', 'o'] : code === 'SD' ? ['-', 'x', 'g'] : ['-', 'x'];
    r[i] = cyc[(cyc.indexOf(cur) + 1) % cyc.length];
    const s = r.join('');
    if (/^-+$/.test(s)) delete c.rows[code]; else c.rows[code] = s;
    if (!Object.keys(c.rows).length) tr.bars[b] = null;
    if (r[i] !== '-' && au.init()) au.free('drums', 'drums', tr.id, 'drum', r[i] === 'o' ? 'OH' : r[i] === 'g' ? 'GH' : code);
    edChanged(tr);
  }
  function drumPreset(k) {
    const sg = song(), tr = sg.tracks[ED.ti], b = ED.b;
    let c = tr.bars[b];
    if (k === '_crash') {
      if (!c || c.k !== 'd') c = tr.bars[b] = { k: 'd', L: sg.beats * 4, rows: {} };
      const L = c.L || 16;
      c.rows.CC = 'x' + WB.rests(L - 1);
    } else if (k === '_fill') {
      const keep = JSON.parse(JSON.stringify(tr.bars));
      WB.arrange(sg, ED.ti, 'pop', b, b);
      const st = tr.bars[b];
      if (sg.beats === 4) st.rows = { HH: 'x-x-x-x-x-------', SD: '----x---xxxx----', S1: '------------xx--', FT: '--------------xx', KD: 'x-------x-------' };
      keep[b] = st;
      tr.bars = keep;
    } else {
      const p = WB.stylePattern(k, 'drums', sg.beats);
      tr.bars[b] = { k: 'd', L: p.HH.length, rows: p };
    }
    edChanged(tr);
  }
  function edChanged(tr) {
    dirty = true;
    WB.touch(tr);
    soft();
    renderEd();
  }
  function copyBarTo(targets) {
    const sg = song(), tr = sg.tracks[ED.ti], src = tr.bars[ED.b];
    targets.forEach(b => { if (b !== ED.b) tr.bars[b] = src ? JSON.parse(JSON.stringify(src)) : null; });
    dirty = true;
    WB.touch(tr);
    soft();
    A.toast('复制到了 ' + targets.filter(b => b !== ED.b).length + ' 个小节');
  }
  function previewBar() {
    const sg = song(), tr = sg.tracks[ED.ti];
    if (!au.init()) return;
    au.play.bpm = sg.bpm;
    const spb = 60 / sg.bpm, t0 = au.now() + 0.08;
    au.setBus(tr.id, tr.inst, tr.vol === undefined ? 1 : tr.vol);
    WB.barEvents(sg, ED.ti, ED.b).forEach(ev => au.play(tr, ev, t0 + ev.s * spb, 1));
    for (let i = 0; i < sg.beats; i++) au.click(t0 + i * spb, i === 0);
  }
  function onEdClick(e) {
    const t = e.target;
    const cell = t.closest('[data-m][data-c]');
    if (cell) { rollClick(Number(cell.getAttribute('data-m')), Number(cell.getAttribute('data-c'))); return; }
    const dc = t.closest('[data-drow]');
    if (dc) { drumClick(dc.getAttribute('data-drow'), Number(dc.getAttribute('data-c'))); return; }
    const pc = t.closest('[data-cell]');
    if (pc) { cellClick(Number(pc.getAttribute('data-cell'))); return; }
    const pp = t.closest('[data-pat]');
    if (pp) { const sg = song(); setPat(sg.tracks[ED.ti], stretchPat(pp.getAttribute('data-pat'), sg.beats * 4)); previewBar(); return; }
    const dp = t.closest('[data-dpre]');
    if (dp) { drumPreset(dp.getAttribute('data-dpre')); previewBar(); return; }
    const ln = t.closest('[data-len]');
    if (ln) { ED.len = Number(ln.getAttribute('data-len')); renderEd(); return; }
    if (t.closest('[data-chroma]')) { ED.chroma = t.checked; renderEd(); return; }
    const md = t.closest('[data-mode]');
    if (md) {
      const sg = song(), tr = sg.tracks[ED.ti], m = md.getAttribute('data-mode');
      if (m === ED.mode) return;
      ED.mode = m;
      const c = tr.bars[ED.b];
      if (m === 'pat' && (!c || c.k !== 'p')) { tr.bars[ED.b] = { k: 'p', pat: WB.stylePattern('pop', tr.inst, sg.beats) }; edChanged(tr); }
      else if (m === 'notes' && c && c.k === 'p') {
        tr.bars[ED.b] = { k: 'n', ev: WB.barEvents(sg, ED.ti, ED.b).filter(x => x.m && !x.auto).map(x => ({ s: x.s, d: x.d, m: x.m.slice() })), tie: 0 };
        if (!tr.bars[ED.b].ev.length) tr.bars[ED.b] = null;
        edChanged(tr);
      } else renderEd();
      return;
    }
    const act = t.closest('[data-ed]');
    if (!act) return;
    const k = act.getAttribute('data-ed'), sg = song(), tr = sg.tracks[ED.ti];
    if (k === 'play') previewBar();
    else if (k === 'prevbar' && ED.b > 0) { const p = tr.bars[ED.b - 1]; tr.bars[ED.b] = p ? JSON.parse(JSON.stringify(p)) : null; edChanged(tr); }
    else if (k === 'sec') { const sec = sg.sections.filter(s => ED.b >= s.from && ED.b <= s.to)[0]; if (sec) { const a = []; for (let i = sec.from; i <= sec.to; i++) a.push(i); copyBarTo(a); } }
    else if (k === 'range') { const a = []; for (let i = S.from; i <= S.to; i++) a.push(i); copyBarTo(a); }
    else if (k === 'clear') { tr.bars[ED.b] = null; edChanged(tr); }
    else if (k === 'left' || k === 'right') {
      ED.b = clamp(ED.b + (k === 'left' ? -1 : 1), 0, sg.bars - 1);
      const c = tr.bars[ED.b];
      if (tr.inst !== 'drums' && c) ED.mode = c.k === 'n' ? 'notes' : 'pat';
      renderEd();
    } else if (k === 'ok') { if (!dirty) undo.pop(); A.closeModal(); hard(); }
  }

  /* ==================== 时间线点击 ==================== */
  function click(h) {
    if (h.row === 'chord') { chordPicker(h.b); return true; }
    if (h.row === 'track') { barEditor(h.ti, h.b); return true; }
    return false;
  }

  /* ==================== 录制 ==================== */
  function recStart() {
    const sg = song(), ti = Number($('recTrack').value);
    if (!sg.tracks[ti]) return;
    if (A.E.on) A.stop(false);
    if (S.mine !== ti) A.setMine(ti);
    S.mode = 'play';
    A.start({ rec: { ti: ti, q: Number($('recQ').value) || 4, hits: [], from: S.from, to: S.to } });
    $('stage').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function recHit(rec, inp, ta) {
    const p = A.posAt(ta);
    if (p.count && p.beat < -0.25) return;
    rec.hits.push({ b: p.b, beat: Math.max(0, p.beat), inp: inp, ch: WB.chordAt(S.song, p.b, Math.max(0, p.beat)) });
  }
  function recDone(rec) {
    const sg = song(), tr = sg.tracks[rec.ti];
    if (!tr) return;
    if (!rec.hits.length) { A.toast('没有录到任何音，范围内的小节没有改动'); return; }
    snap();
    const q = rec.q, n = sg.beats * q, per = {};
    rec.hits.forEach(h => {
      let b = h.b, c = Math.round(h.beat * q);
      if (c >= n) { c = 0; b++; }
      if (b < rec.from || b > rec.to) return;
      (per[b] || (per[b] = [])).push({ c: c, inp: h.inp, ch: h.ch });
    });
    let count = 0;
    for (let b = rec.from; b <= rec.to; b++) {
      const hs = per[b] || [];
      count += hs.length;
      if (!hs.length) { tr.bars[b] = null; continue; }
      if (tr.inst === 'drums') {
        const rows = {};
        hs.forEach(h => {
          const d = h.inp.drum, row = d === 'OH' ? 'HH' : d === 'GH' ? 'SD' : d;
          const r = (rows[row] || WB.rests(n)).split('');
          r[h.c] = d === 'OH' ? 'o' : d === 'GH' ? 'g' : 'x';
          rows[row] = r.join('');
        });
        tr.bars[b] = { k: 'd', L: n, rows: rows };
      } else if (tr.inst === 'guitar') {
        const r = WB.rests(n).split('');
        hs.forEach(h => { if (h.inp.k === 'dir') r[h.c] = h.inp.dir; });
        tr.bars[b] = { k: 'p', pat: r.join('') };
      } else {
        const groups = {};
        hs.forEach(h => {
          const ms = h.inp.k === 'chord' ? WB.keysVoicing(WB.chordInfo(h.ch) || WB.chordInfo('C')) : h.inp.k === 'pc' ? [h.inp.midi] : [];
          const g = groups[h.c] || (groups[h.c] = []);
          ms.forEach(m => { if (g.indexOf(m) < 0) g.push(m); });
        });
        const cs = Object.keys(groups).map(Number).sort((x, y) => x - y);
        const ev = cs.map((c, i) => {
          const s = c / q, e = i + 1 < cs.length ? cs[i + 1] / q : sg.beats;
          return { s: s, d: Math.max(1 / q, Math.min(e - s, 2)), m: groups[c].sort((x, y) => x - y) };
        }).filter(x => x.m.length);
        tr.bars[b] = ev.length ? { k: 'n', ev: ev, tie: 0 } : null;
      }
    }
    WB.touch(tr);
    hard();
    A.toast('录好了：「' + tr.name + '」第 ' + (rec.from + 1) + '–' + (rec.to + 1) + ' 小节，' + count + ' 个音。不满意可以点「撤销」');
  }

  /* ==================== 文本编辑 / 保存 ==================== */
  function textEdit() {
    const sg = song();
    const b = A.modal('<h2>用文本编辑整首歌</h2><p class="hint">格式和「我的谱架」导入的一样。改完点「应用」，会替换当前草稿（可以撤销）。</p>' +
      '<textarea class="codebox tall" id="wtText" spellcheck="false">' + esc(WB.toText(sg)) + '</textarea><div id="wtRep"></div>' +
      '<div class="rowset"><button type="button" class="btn go2" data-wt="apply">应用</button><button type="button" class="btn" data-wt="copy">复制文本</button><button type="button" class="btn" data-close>取消</button></div>', true);
    b.addEventListener('click', e => {
      const x = e.target.closest('[data-wt]');
      if (!x) return;
      const txt = $('wtText').value;
      if (x.getAttribute('data-wt') === 'copy') { A.copyText(txt); return; }
      const r = WB.parseScore(txt);
      if (!r.song || r.errors.length) {
        $('wtRep').innerHTML = '<div class="rep err"><b>没法应用</b><ul>' + (r.errors.length ? r.errors : ['没有找到任何乐器行。']).map(m => '<li>' + esc(m) + '</li>').join('') + '</ul></div>';
        return;
      }
      r.song.shelfId = sg.shelfId;
      A.closeModal();
      adopt(r.song, true);
      A.toast(r.warnings.length ? '已应用，自动修正了 ' + r.warnings.length + ' 处' : '已应用');
    });
  }
  function saveToShelf() {
    const sg = song();
    const text = WB.toText(sg);
    const exists = sg.shelfId && S.shelf.some(x => x.id === sg.shelfId);
    const entry = A.shelfEntry(sg, text, 'draft', exists ? sg.shelfId : undefined);
    if (A.putShelf(entry)) {
      sg.shelfId = entry.id;
      persist();
      A.toast(exists ? '已更新谱架里的「' + sg.name + '」' : '已保存到谱架：' + sg.name);
    }
  }
  function doUndo() {
    if (!undo.length) return;
    const sg = JSON.parse(undo.pop());
    A.load(sg, { kind: 'draft', id: 'draft' }, { from: Math.min(S.from, sg.bars - 1), to: Math.min(S.to, sg.bars - 1), bpm: S.bpm, mine: Math.min(S.mine, sg.tracks.length - 1), keepScroll: true, guide: S.guide });
    persist();
    renderTools();
    A.toast('撤销了一步');
  }

  /* ==================== 绑定 ==================== */
  function bind() {
    $('nwGo').addEventListener('click', newSong);
    $('nwStyle').addEventListener('change', e => { $('nwBpm').value = WB.STYLES[e.target.value].bpm; });
    $('nwCopy').addEventListener('click', () => {
      if (!prev) { A.show('songs'); A.toast('先在曲库里选一首，再回到「写歌」点这个按钮'); return; }
      const c = WB.songCopy(prev.song);
      c.name = prev.name + '（改编）';
      delete c.shelfId;
      adopt(c);
      A.toast('「' + prev.name + '」已复制到草稿，随便改');
    });
    $('wName').addEventListener('change', e => { if (!canEdit()) return; snap(); song().name = e.target.value.trim() || '我的新歌'; A.renderStageHead(); persist(); });
    $('wBpm').addEventListener('change', e => {
      if (!canEdit()) return;
      snap();
      const v = clamp(Math.round(Number(e.target.value) || 96), 30, 260);
      song().bpm = v; S.bpm = v; e.target.value = v;
      hard();
    });
    $('wKey').addEventListener('change', e => { if (canEdit()) transpose(e.target.value); });
    $('wUndo').addEventListener('click', doUndo);
    $('wText').addEventListener('click', textEdit);
    $('wSave').addEventListener('click', saveToShelf);
    $('arGo').addEventListener('click', arrangeTrack);
    $('arMel').addEventListener('click', melodyIdea);
    $('arFill').addEventListener('click', fillBand);
    $('addInst').addEventListener('click', e => { const b = e.target.closest('[data-add]'); if (b) addInst(b.getAttribute('data-add')); });
    $('recGo').addEventListener('click', recStart);
    $('secAdd').addEventListener('click', addSection);
    $('secList').addEventListener('click', e => {
      const b = e.target.closest('[data-sec-act]');
      if (!b) return;
      const i = Number(b.closest('[data-sec]').getAttribute('data-sec'));
      if (b.getAttribute('data-sec-act') === 'del' && !b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = '再点一次'; return; }
      sectionAct(i, b.getAttribute('data-sec-act'));
    });
    $('secList').addEventListener('change', e => {
      if (!e.target.hasAttribute('data-sec-name')) return;
      const i = Number(e.target.closest('[data-sec]').getAttribute('data-sec'));
      const sec = song().sections[i], v = e.target.value.trim();
      if (!sec || !v) return;
      snap();
      sec.name = v; sec.base = v; sec.ri = 0; sec.rn = 1;
      hard();
    });
  }

  WB.writer = { canEdit: canEdit, enter: enter, adopt: adopt, click: click, addMenu: addMenu, trackMenu: trackMenu, recHit: recHit, recDone: recDone };
  bind();
})();
