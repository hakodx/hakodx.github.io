'use strict';
/* ========== ストレージ ========== */
const store = {
  get(k, d) { try { const v = localStorage.getItem('bs_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { localStorage.setItem('bs_' + k, JSON.stringify(v)); },
};
const state = {
  level: store.get('level', 'beginner'),
  idx: store.get('idx', { beginner: 0, intermediate: 0, advanced: 0 }),
  history: store.get('history', []),
  settings: Object.assign({ rate: 0.95, voice: '', goal: 10 }, store.get('settings', {})),
  segments: store.get('segments', {}),       // videoId -> [{a,b,text,best}]
  customVideos: store.get('customVideos', []),
  range: 30,
};
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fmtT = t => (t == null ? '--' : `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`);

/* ========== 採点ロジック ========== */
const NUM = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty'];
const CONTRACT = { "i'm": 'i am', "you're": 'you are', "we're": 'we are', "they're": 'they are', "it's": 'it is', "that's": 'that is', "let's": 'let us', "i'll": 'i will', "we'll": 'we will', "you'll": 'you will', "i'd": 'i would', "we'd": 'we would', "don't": 'do not', "doesn't": 'does not', "can't": 'can not', "cannot": 'can not', "won't": 'will not', "isn't": 'is not', "aren't": 'are not', "i've": 'i have', "we've": 'we have', "what's": 'what is', "there's": 'there is', "he's": 'he is', "she's": 'she is', "wasn't": 'was not', "couldn't": 'could not', "wouldn't": 'would not', "shouldn't": 'should not', "didn't": 'did not', "ok": 'okay' };
function tokens(s) {
  return s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9'\s-]/g, ' ').replace(/-/g, ' ')
    .split(/\s+/).filter(Boolean).flatMap(w => {
      w = w.replace(/^'+|'+$/g, '');
      if (/^\d+$/.test(w) && +w <= 20) return [NUM[+w]];
      return (CONTRACT[w] || w).split(' ');
    }).filter(Boolean);
}
// 表示用（元の単語）と照合用を対応付けたまま正規化
function refTokens(s) {
  const out = [];
  s.split(/\s+/).filter(Boolean).forEach(orig => tokens(orig).forEach((n, i) => out.push({ orig: i === 0 ? orig : '', norm: n })));
  return out;
}
function align(ref, hyp) {
  const n = ref.length, m = hyp.length;
  const D = Array.from({ length: n + 1 }, (_, i) => { const r = new Array(m + 1).fill(0); r[0] = i; return r; });
  for (let j = 0; j <= m; j++) D[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const same = ref[i - 1].norm === hyp[j - 1] || near(ref[i - 1].norm, hyp[j - 1]);
    D[i][j] = Math.min(D[i - 1][j - 1] + (same ? 0 : 1), D[i - 1][j] + 1, D[i][j - 1] + 1);
  }
  const ops = []; let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const same = ref[i - 1].norm === hyp[j - 1] || near(ref[i - 1].norm, hyp[j - 1]);
      if (D[i][j] === D[i - 1][j - 1] + (same ? 0 : 1)) { ops.push({ t: same ? 'ok' : 'sub', r: ref[i - 1], h: hyp[j - 1] }); i--; j--; continue; }
    }
    if (i > 0 && D[i][j] === D[i - 1][j] + 1) { ops.push({ t: 'miss', r: ref[i - 1] }); i--; continue; }
    ops.push({ t: 'extra', h: hyp[j - 1] }); j--;
  }
  return ops.reverse();
}
// 複数形・軽微な認識ゆれを許容
function near(a, b) {
  if (a.length < 4 || b.length < 4) return false;
  if (a + 's' === b || b + 's' === a || a + 'ed' === b || b + 'ed' === a) return true;
  return lev(a, b) <= 1;
}
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
function score(refText, said, opt) {
  const ref = refTokens(refText), hyp = tokens(said);
  const ops = align(ref, hyp);
  const ok = ops.filter(o => o.t === 'ok').length;
  const recall = ref.length ? ok / ref.length : 0;
  const precision = hyp.length ? ok / hyp.length : 0;
  const acc = Math.round(100 * (0.8 * recall + 0.2 * precision));
  let rhythm = null;
  if (opt.refDur > 0.3 && opt.userDur > 0.3 && hyp.length) {
    const ratio = opt.userDur / opt.refDur;
    rhythm = Math.round(Math.max(0, 100 - Math.abs(Math.log2(ratio)) * 110));
    rhythm = Math.round(rhythm * Math.min(1, recall + 0.2));
  }
  const clarity = opt.confidence > 0 ? Math.round(Math.min(1, opt.confidence) * 100 * Math.min(1, recall + 0.15)) : null;
  const r = rhythm ?? acc, c = clarity ?? acc;
  const total = Math.round(acc * 0.7 + r * 0.15 + c * 0.15);
  return { total, acc, rhythm, clarity, ops, said };
}
function grade(t) {
  if (t >= 90) return ['Excellent! 🎉', '#22a06b'];
  if (t >= 75) return ['Great! 👍', '#2f6fed'];
  if (t >= 60) return ['Good 🙂', '#e8a317'];
  return ['Keep going 💪', '#d64545'];
}

/* ========== 音声合成（お手本） ========== */
let voices = [];
function loadVoices() {
  voices = speechSynthesis.getVoices().filter(v => /^en[-_]/i.test(v.lang));
  const sel = $('#voiceSel');
  sel.innerHTML = voices.map(v => `<option value="${esc(v.voiceURI)}">${esc(v.name)} (${v.lang})</option>`).join('') || '<option>英語音声が見つかりません</option>';
  if (!state.settings.voice) {
    const pref = voices.find(v => /en-US/i.test(v.lang) && /Samantha|Google US|Aaron|Ava|Jenny|Natural/i.test(v.name)) || voices.find(v => /en-US/i.test(v.lang)) || voices[0];
    if (pref) state.settings.voice = pref.voiceURI;
  }
  sel.value = state.settings.voice;
}
const splitSentences = t => (t.match(/[^.!?]+[.!?]+["')]*|[^.!?]+$/g) || [t]).map(x => x.trim()).filter(Boolean);
let speakId = 0, speaking = false, curEnd = null;
// 文ごとに発話キューへ積む（長文の途切れ防止＋現在の文をハイライト）。戻り値: 実再生秒数（中断時は null）
function speakAll(sentences, onIdx) {
  return new Promise(resolve => {
    if (!('speechSynthesis' in window)) return resolve(0);
    const id = ++speakId; speechSynthesis.cancel(); speaking = true;
    const v = voices.find(v => v.voiceURI === state.settings.voice);
    let t0 = 0, done = false, last = sentences.length - 1;
    const words = sentences.join(' ').split(/\s+/).length;
    const safety = setTimeout(() => end(!!t0), (words / (1.2 * state.settings.rate) + 15) * 1000); // イベントが来ない端末向けの保険
    const end = ok => { if (done) return; done = true; clearTimeout(safety); if (id === speakId) speaking = false; onIdx && onIdx(-1); resolve(ok && id === speakId && t0 ? (performance.now() - t0) / 1000 : null); };
    curEnd = end;
    sentences.forEach((text, i) => {
      const u = new SpeechSynthesisUtterance(text);
      if (v) u.voice = v; u.lang = v ? v.lang : 'en-US'; u.rate = state.settings.rate;
      u.onstart = () => { if (id !== speakId) return; if (!t0) t0 = performance.now(); onIdx && onIdx(i); };
      u.onerror = () => { if (id !== speakId) end(false); else if (i === last) end(true); };
      if (i === last) u.onend = () => end(true);
      speechSynthesis.speak(u);
    });
  });
}
const speak = text => speakAll([text]);
function stopSpeak() { speakId++; speaking = false; if (curEnd) { const f = curEnd; curEnd = null; f(false); } if ('speechSynthesis' in window) speechSynthesis.cancel(); }

/* ========== 音声認識 ========== */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, stopListening = () => {};
// 長文に対応：認識が途中で切れても自動で再開し、完了ボタン・無音・時間上限で終了
function listen({ maxSec = 15, onStart, silenceStop = 0 } = {}) {
  return new Promise(resolve => {
    if (!SR) { alert('この端末のブラウザは音声認識に対応していません。Android は Chrome、iPhone は Safari をご利用ください。'); return resolve(null); }
    const overlay = $('#recOverlay'), interimEl = $('#recInterim'), statusEl = $('#recStatus'), timeEl = $('#recTime');
    let finals = [], confs = [], interim = '', tStart = 0, tSpeech = 0, tFirst = 0, tLast = 0;
    let finished = false, userStopped = false, started = false, restarts = 0, ticker;
    overlay.classList.remove('hidden'); interimEl.textContent = ''; timeEl.textContent = ''; statusEl.textContent = '準備中…';
    $('.pulse').classList.add('wait');
    const finish = () => {
      if (finished) return; finished = true; clearInterval(ticker);
      overlay.classList.add('hidden'); stopListening = () => {};
      const said = (finals.join(' ') + ' ' + interim).replace(/\s+/g, ' ').trim();
      const confidence = confs.length ? confs.reduce((a, b) => a + b, 0) / confs.length : 0;
      // 発話開始（speechstart、無ければ認識開始+0.3秒）から最後の認識結果まで。結果通知の遅延分を差し引く
      const begin = tSpeech || (tStart + 300);
      const userDur = tLast && tLast > begin ? Math.max(0.3, (tLast - begin) / 1000 - 0.25) : 0;
      resolve({ said, confidence, userDur, tStart });
    };
    const stopNow = () => { userStopped = true; try { rec.stop(); } catch { finish(); } setTimeout(finish, 1500); };
    stopListening = stopNow;
    const startRec = () => {
      rec = new SR();
      rec.lang = 'en-US'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
      rec.onstart = () => {
        if (started) return; started = true;
        tStart = performance.now(); statusEl.textContent = '🎙 聞き取り中… 話してください';
        $('.pulse').classList.remove('wait');
        onStart && onStart();
        ticker = setInterval(() => {
          const el = (performance.now() - tStart) / 1000;
          timeEl.textContent = `${Math.floor(el / 60)}:${String(Math.floor(el % 60)).padStart(2, '0')}`;
          if (el > maxSec) stopNow();
          if (silenceStop && tLast && performance.now() - tLast > silenceStop * 1000) stopNow();
        }, 250);
      };
      rec.onspeechstart = () => { if (!tSpeech) tSpeech = performance.now(); };
      rec.onresult = e => {
        const now = performance.now();
        if (!tFirst) tFirst = now; tLast = now;
        interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) { finals.push(r[0].transcript.trim()); if (r[0].confidence) confs.push(r[0].confidence); }
          else interim += r[0].transcript;
        }
        interimEl.textContent = (finals.join(' ') + ' ' + interim).trim().slice(-160);
      };
      rec.onerror = e => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { userStopped = true; alert('マイクの使用が許可されていません。ブラウザの設定でマイクを許可してください。'); }
      };
      rec.onend = () => {
        // 途中で切れた場合は自動再開（確定前の途中結果は保持）
        if (interim) { finals.push(interim.trim()); interim = ''; }
        if (!userStopped && !finished && restarts < 40) { restarts++; try { startRec(); return; } catch {} }
        finish();
      };
      rec.start();
    };
    $('#recStop').onclick = stopNow;
    try { startRec(); } catch { finish(); }
  });
}

/* ========== 結果表示・履歴 ========== */
function renderResult(el, res, extra = '') {
  const [g, col] = grade(res.total);
  const diff = res.ops.map(o => {
    if (o.t === 'ok') return o.r.orig ? `<span class="w ok">${esc(o.r.orig)}</span>` : '';
    if (o.t === 'miss') return o.r.orig ? `<span class="w miss">${esc(o.r.orig)}</span>` : '';
    if (o.t === 'sub') return o.r.orig ? `<span class="w sub" title="認識: ${esc(o.h)}">${esc(o.r.orig)}</span>` : '';
    return '';
  }).join(' ');
  const misses = res.ops.filter(o => o.t !== 'ok' && o.t !== 'extra' && o.r.orig).map(o => o.r.orig.replace(/[^\w']/g, ''));
  let tip = '';
  if (!res.said) tip = '音声が認識されませんでした。マイクに近づいて、はっきり話してみましょう。';
  else if (res.acc < 60) tip = 'まずは「リピート」モードや、文をタップして1文ずつ練習しましょう。設定で速度を下げるのも効果的です。';
  else if (res.rhythm != null && res.rhythm < 60) tip = 'お手本とのテンポ差が大きいようです。音の強弱やつながり（リンキング）を意識して真似しましょう。';
  else if (misses.length) tip = `「${misses.slice(0, 3).join('」「')}」を重点的に練習しましょう。`;
  else tip = '完璧です！ 次は英文を隠して挑戦してみましょう。';
  const bar = (label, v) => `<div class="bar">${label} ${v == null ? '<small>(−)</small>' : v}<div><span style="width:${v ?? 0}%;background:${col}"></span></div></div>`;
  el.innerHTML = `
    <div class="score-head">
      <div class="score-ring"><canvas width="192" height="192" style="width:96px;height:96px"></canvas><b style="color:${col}">${res.total}</b></div>
      <div class="bars"><div class="grade" style="color:${col}">${g}</div>${bar('正確さ', res.acc)}${bar('リズム', res.rhythm)}${bar('明瞭さ', res.clarity)}</div>
    </div>
    <div class="diff">${diff}</div>
    <p class="said">認識結果: ${esc(res.said || '（なし）')}</p>
    <div class="tip">💡 ${tip}</div>${extra}`;
  el.classList.remove('hidden');
  ring(el.querySelector('canvas'), res.total / 100, col);
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function ring(cv, p, col) {
  const c = cv.getContext('2d'), w = cv.width, r = w / 2 - 12;
  c.clearRect(0, 0, w, w); c.lineWidth = 14; c.lineCap = 'round';
  c.strokeStyle = getComputedStyle(document.body).getPropertyValue('--line'); c.beginPath(); c.arc(w / 2, w / 2, r, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = col; c.beginPath(); c.arc(w / 2, w / 2, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.001, Math.min(1, p))); c.stroke();
}
function addHistory(entry) {
  state.history.push(Object.assign({ ts: Date.now(), date: dayKey() }, entry));
  if (state.history.length > 5000) state.history = state.history.slice(-5000);
  store.set('history', state.history);
  const today = state.history.filter(h => h.date === dayKey()).length;
  if (today === state.settings.goal) setTimeout(() => alert(`🎉 今日の目標 ${state.settings.goal} 回を達成しました！`), 400);
}

/* ========== 例文練習 ========== */
const levelPhrases = () => PHRASES.filter(p => p.level === state.level);
function curPhrase() { const list = levelPhrases(); const i = (state.idx[state.level] || 0) % list.length; return { p: list[i], i, n: list.length }; }
function renderPractice() {
  stopSpeak();
  const { p, i, n } = curPhrase(), L = LEVELS[state.level];
  $('#pLevel').textContent = `${L.label} ${L.cefr}`; $('#pLevel').style.background = L.color;
  $('#pCat').textContent = p.cat;
  const best = Math.max(-1, ...state.history.filter(h => h.itemId === p.id).map(h => h.score));
  $('#pCounter').textContent = `${i + 1} / ${n}　約${estSec(p.en, state.settings.rate)}秒` + (best >= 0 ? `　ベスト ${best}` : '');
  $('#pSelect').innerHTML = levelPhrases().map((q, k) => {
    const b = Math.max(-1, ...state.history.filter(h => h.itemId === q.id).map(h => h.score));
    return `<option value="${k}" ${k === i ? 'selected' : ''}>${k + 1}. ${esc(q.title)}${b >= 0 ? `（ベスト ${b}）` : ''}</option>`;
  }).join('');
  $('#pEn').innerHTML = splitSentences(p.en).map((t, k) => `<span class="sent" data-s="${k}">${esc(t)}</span>`).join(' ');
  $('#pJa').textContent = p.ja;
  $('#pEn').classList.toggle('blur', $('#hideText').checked);
  $('#pResult').classList.add('hidden');
  setListenBtn(false);
}
function highlight(k) {
  $$('#pEn .sent').forEach(el => el.classList.toggle('cur', +el.dataset.s === k));
  const el = k >= 0 && $(`#pEn .sent[data-s="${k}"]`);
  if (el && !$('#pEn').classList.contains('blur')) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function setListenBtn(on) { $('#pListen').textContent = on ? '⏹ 停止' : '🔊 お手本を聞く'; }
async function listenModel() {
  if (speaking) { stopSpeak(); setListenBtn(false); return; }
  const { p } = curPhrase(); setListenBtn(true);
  const d = await speakAll(splitSentences(p.en), highlight);
  setListenBtn(false);
  if (d) lastRefDur[p.id + state.settings.rate] = d;
}
function step(d) { const n = levelPhrases().length; state.idx[state.level] = ((state.idx[state.level] || 0) + d + n) % n; store.set('idx', state.idx); renderPractice(); window.scrollTo(0, 0); }
let lastRefDur = {};
async function practice() {
  const { p } = curPhrase(), sents = splitSentences(p.en);
  const mode = document.querySelector('input[name=mode]:checked').value;
  const key = p.id + state.settings.rate, est = estSec(p.en, state.settings.rate);
  let refDur = lastRefDur[key] || 0;
  stopSpeak(); setListenBtn(false);
  if (mode === 'repeat') {
    $('#pRecord').disabled = true; $('#pRecord').textContent = '🔊 お手本を再生中…（終わったら話してください）';
    const d = await speakAll(sents, highlight);
    $('#pRecord').disabled = false; $('#pRecord').textContent = '🎙 練習して採点';
    if (d == null) return; refDur = d || refDur; if (d) lastRefDur[key] = d;
  }
  let speakP = null;
  const r = await listen({
    maxSec: est * 2 + 15, silenceStop: mode === 'repeat' ? 4 : 0,
    onStart: () => { if (mode === 'shadow') speakP = speakAll(sents, highlight).then(d => { setTimeout(stopListening, 2500); return d; }); },
  });
  if (speakP) { if (speaking) stopSpeak(); const d = await speakP; if (d) { refDur = d; lastRefDur[key] = d; } }
  highlight(-1);
  if (!r) return;
  const res = score(p.en, r.said, { refDur: refDur || est, userDur: r.userDur, confidence: r.confidence });
  if (r.said) addHistory({ level: state.level, source: 'phrase', itemId: p.id, text: p.title || p.en, said: r.said, score: res.total, acc: res.acc, rhythm: res.rhythm, clarity: res.clarity, mode });
  renderResult($('#pResult'), res, `<div class="row"><button class="btn" onclick="practice()">もう一度</button><button class="btn primary" onclick="step(1)">次の教材 ›</button></div>`);
}

/* ========== YouTube ========== */
let player = null, ytReady = false, cur = null, seg = { a: null, b: null }, abTimer = null, ytApiLoading = false;
const allVideos = () => VIDEOS.concat(state.customVideos);
function renderVideos() {
  const list = allVideos().filter(v => v.level === state.level || v.custom);
  $('#videoGrid').innerHTML = list.map(v => {
    const segs = state.segments[v.id] || [];
    const tries = state.history.filter(h => h.itemId && h.itemId.startsWith('yt:' + v.id)).length;
    return `<button class="vcard" data-id="${esc(v.id)}"><img loading="lazy" src="https://i.ytimg.com/vi/${esc(v.id)}/mqdefault.jpg" alt="">
      <div><b>${esc(v.title)}</b><small>${v.custom ? 'マイ動画' : esc(v.topic)}${tries ? ` ・ <span class="done">${tries}回練習</span>` : ''}${segs.length ? ` ・ 区間${segs.length}` : ''}</small></div></button>`;
  }).join('');
}
function parseYtId(url) {
  const m = String(url).match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/) || String(url).match(/^([\w-]{11})$/);
  return m && m[1];
}
function loadYtApi() {
  if (window.YT && YT.Player) return Promise.resolve();
  return new Promise(res => {
    window.onYouTubeIframeAPIReady = res;
    if (!ytApiLoading) { ytApiLoading = true; const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s); }
  });
}
async function openVideo(id) {
  cur = allVideos().find(v => v.id === id); seg = { a: null, b: null };
  $('#ytList').classList.add('hidden'); $('#ytPlayerView').classList.remove('hidden');
  $('#ytTitle').textContent = cur.title; $('#ytOpen').href = `https://www.youtube.com/watch?v=${id}`;
  $('#segText').value = ''; $('#ytResult').classList.add('hidden'); updateAB(); renderSegs();
  window.scrollTo(0, 0);
  await loadYtApi();
  if (player) { player.loadVideoById(id); player.pauseVideo && setTimeout(() => player.pauseVideo(), 600); return; }
  player = new YT.Player('ytPlayer', {
    videoId: id, playerVars: { playsinline: 1, rel: 0, modestbranding: 1, cc_load_policy: 1, cc_lang_pref: 'en' },
    events: {
      onReady: () => { ytReady = true; player.setPlaybackRate(+$('#ytRate').value); },
      onError: e => { if (e.data === 101 || e.data === 150) alert('この動画は埋め込み再生が許可されていません。「YouTubeアプリで開く」から視聴し、英文を入力すれば採点は可能です。'); },
    },
  });
}
function closeVideo() { clearInterval(abTimer); player && ytReady && player.pauseVideo(); $('#ytPlayerView').classList.add('hidden'); $('#ytList').classList.remove('hidden'); renderVideos(); }
const now = () => (player && ytReady ? player.getCurrentTime() : 0);
function updateAB() { $('#aTime').textContent = fmtT(seg.a); $('#bTime').textContent = fmtT(seg.b); }
function playAB(onEnd) {
  if (!ytReady) return;
  if (seg.a == null) seg.a = Math.max(0, now() - 3);
  if (seg.b == null || seg.b <= seg.a) seg.b = seg.a + 4;
  updateAB(); clearInterval(abTimer);
  player.setPlaybackRate(+$('#ytRate').value);
  player.seekTo(seg.a, true); player.playVideo();
  abTimer = setInterval(() => {
    if (now() >= seg.b) {
      if ($('#ytLoop').checked && !onEnd) { player.seekTo(seg.a, true); return; }
      player.pauseVideo(); clearInterval(abTimer); onEnd && onEnd();
    }
  }, 80);
}
function renderSegs() {
  const segs = state.segments[cur.id] || [];
  $('#segList').innerHTML = segs.length ? segs.map((s, i) => `<li><span class="t">${fmtT(s.a)}–${fmtT(s.b)}</span><span class="x" data-i="${i}">${esc(s.text || '（英文未入力）')}</span><span class="best">${s.best != null ? s.best : ''}</span><button class="del" data-del="${i}" aria-label="削除">×</button></li>`).join('')
    : '<li class="hint">まだありません。区間を指定して保存すると、何度でも練習できます。</li>';
}
function saveSeg(silent) {
  if (seg.a == null || seg.b == null) { if (!silent) alert('A（開始）とB（終了）を指定してください。'); return -1; }
  const segs = state.segments[cur.id] = state.segments[cur.id] || [];
  const text = $('#segText').value.trim();
  let i = segs.findIndex(s => Math.abs(s.a - seg.a) < 0.3 && Math.abs(s.b - seg.b) < 0.3);
  if (i < 0) { segs.push({ a: seg.a, b: seg.b, text }); i = segs.length - 1; } else segs[i].text = text;
  store.set('segments', state.segments); renderSegs(); return i;
}
async function ytPractice() {
  const text = $('#segText').value.trim();
  if (!ytReady) return alert('動画の読み込みを待ってください。');
  if (seg.a == null || seg.b == null) return alert('まず A（開始）と B（終了）で練習する区間を指定してください。');
  if (!text) return alert('採点のため、区間の英文を入力してください（字幕を見ながら入力できます）。');
  const mode = document.querySelector('input[name=ytmode]:checked').value;
  const refDur = (seg.b - seg.a) / (+$('#ytRate').value);
  if (mode === 'repeat') await new Promise(res => playAB(res));
  const r = await listen({ maxSec: refDur * 2 + 6, silenceStop: mode === 'repeat' ? 3 : 0, onStart: () => { if (mode === 'shadow') playAB(() => setTimeout(stopListening, 1500)); } });
  if (!r) return;
  const res = score(text, r.said, { refDur, userDur: r.userDur, confidence: r.confidence });
  const i = saveSeg(true);
  if (r.said) {
    const s = state.segments[cur.id][i]; s.best = Math.max(s.best ?? 0, res.total); store.set('segments', state.segments); renderSegs();
    addHistory({ level: cur.custom ? state.level : cur.level, source: 'youtube', itemId: `yt:${cur.id}:${seg.a.toFixed(1)}`, text, said: r.said, score: res.total, acc: res.acc, rhythm: res.rhythm, clarity: res.clarity, mode });
  }
  renderResult($('#ytResult'), res, `<div class="row"><button class="btn" onclick="ytPractice()">もう一度</button><button class="btn primary" onclick="nextSeg()">次の区間へ ›</button></div>`);
}
function nextSeg() {
  // 現在の区間の終わりから続きを再生。次の文の終わりで「B 終了」を押す
  seg.a = seg.b; seg.b = null; updateAB();
  $('#segText').value = ''; $('#ytResult').classList.add('hidden');
  clearInterval(abTimer); player.seekTo(seg.a, true); player.playVideo();
}

/* ========== 記録・グラフ ========== */
function daysBack(n) { const arr = []; const d = new Date(); d.setHours(12); for (let i = n - 1; i >= 0; i--) { const x = new Date(d); x.setDate(d.getDate() - i); arr.push(dayKey(x)); } return arr; }
function byDay() { const m = {}; state.history.forEach(h => (m[h.date] = m[h.date] || []).push(h)); return m; }
function streak(m) {
  let s = 0; const d = new Date(); d.setHours(12);
  if (!m[dayKey(d)]) d.setDate(d.getDate() - 1); // 今日まだなら昨日から数える
  while (m[dayKey(d)]) { s++; d.setDate(d.getDate() - 1); }
  return s;
}
const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
function setupCanvas(cv, h) {
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 300;
  cv.width = w * dpr; cv.height = h * dpr; cv.style.height = h + 'px';
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
  return { c, w, h };
}
const css = v => getComputedStyle(document.body).getPropertyValue(v).trim();
function renderStats() {
  const m = byDay(), today = dayKey(), td = m[today] || [];
  const last7 = daysBack(7).flatMap(d => m[d] || []);
  $('#kpis').innerHTML = [
    ['今日の練習', td.length, '回'], ['連続日数', streak(m), '日 🔥'],
    ['平均スコア(7日)', last7.length ? Math.round(avg(last7.map(h => h.score))) : '-', ''], ['総練習回数', state.history.length, '回'],
  ].map(([k, v, u]) => `<div class="kpi"><small>${k}</small><b>${v}<em>${u}</em></b></div>`).join('');
  // 目標
  const g = state.settings.goal, p = Math.min(1, td.length / g);
  ring($('#goalRing'), p, p >= 1 ? '#22a06b' : '#2f6fed');
  $('#goalText').textContent = p >= 1 ? `達成！ ${td.length} / ${g} 回 🎉` : `${td.length} / ${g} 回（あと ${g - td.length} 回）`;
  drawScore(m); drawCount(m); drawHeat(m); drawBreakdown(); drawHistory();
}
function drawScore(m) {
  const days = daysBack(state.range), { c, w, h } = setupCanvas($('#scoreChart'), 190);
  const pad = { l: 28, r: 8, t: 10, b: 22 }, iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
  const x = i => pad.l + (days.length === 1 ? iw / 2 : (i / (days.length - 1)) * iw), y = v => pad.t + ih - (v / 100) * ih;
  c.font = '10px sans-serif'; c.fillStyle = css('--sub'); c.strokeStyle = css('--line'); c.lineWidth = 1;
  [0, 25, 50, 75, 100].forEach(v => { c.beginPath(); c.moveTo(pad.l, y(v)); c.lineTo(w - pad.r, y(v)); c.stroke(); c.fillText(v, 2, y(v) + 3); });
  const step = Math.ceil(days.length / 6);
  days.forEach((d, i) => { if (i % step === 0 || i === days.length - 1) { c.textAlign = 'center'; c.fillText(d.slice(5).replace('-', '/'), x(i), h - 6); } });
  c.textAlign = 'left';
  const vals = days.map(d => (m[d] ? avg(m[d].map(h => h.score)) : null));
  // 日別平均（点＋細線）
  c.strokeStyle = '#9db7f5'; c.fillStyle = '#9db7f5'; c.lineWidth = 1.5; c.beginPath(); let started = false;
  vals.forEach((v, i) => { if (v == null) return; started ? c.lineTo(x(i), y(v)) : c.moveTo(x(i), y(v)); started = true; });
  c.stroke();
  vals.forEach((v, i) => { if (v == null) return; c.beginPath(); c.arc(x(i), y(v), 2.5, 0, 7); c.fill(); });
  // 7日移動平均（練習回数で加重）
  c.strokeStyle = '#2f6fed'; c.lineWidth = 2.5; c.beginPath(); started = false;
  days.forEach((d, i) => {
    const win = daysBack(state.range + 7).slice(i + 1, i + 8).flatMap(k => m[k] || []);
    if (!win.length) return; const v = avg(win.map(h => h.score));
    started ? c.lineTo(x(i), y(v)) : c.moveTo(x(i), y(v)); started = true;
  });
  c.stroke();
  if (!vals.some(v => v != null)) { c.fillStyle = css('--sub'); c.textAlign = 'center'; c.font = '13px sans-serif'; c.fillText('練習するとここにグラフが表示されます', w / 2, h / 2); }
}
function drawCount(m) {
  const days = daysBack(state.range), { c, w, h } = setupCanvas($('#countChart'), 160);
  const pad = { l: 28, r: 8, t: 10, b: 22 }, iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
  const counts = days.map(d => (m[d] || []).length), max = Math.max(state.settings.goal, ...counts, 1);
  const bw = iw / days.length;
  c.font = '10px sans-serif'; c.fillStyle = css('--sub');
  c.fillText(max, 2, pad.t + 8); c.fillText(0, 2, pad.t + ih);
  // 目標ライン
  const gy = pad.t + ih - (state.settings.goal / max) * ih;
  c.strokeStyle = '#e8a317'; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(pad.l, gy); c.lineTo(w - pad.r, gy); c.stroke(); c.setLineDash([]);
  c.fillStyle = '#e8a317'; c.fillText('目標', w - pad.r - 24, gy - 3);
  const lv = days.map(d => { const o = { beginner: 0, intermediate: 0, advanced: 0 }; (m[d] || []).forEach(h => (o[h.level] = (o[h.level] || 0) + 1)); return o; });
  lv.forEach((o, i) => {
    let base = pad.t + ih;
    ['beginner', 'intermediate', 'advanced'].forEach(k => {
      const hh = (o[k] / max) * ih; if (!hh) return;
      c.fillStyle = LEVELS[k].color; c.fillRect(pad.l + i * bw + bw * 0.15, base - hh, bw * 0.7, hh); base -= hh;
    });
  });
  c.fillStyle = css('--sub'); c.textAlign = 'center';
  const step = Math.ceil(days.length / 6);
  days.forEach((d, i) => { if (i % step === 0 || i === days.length - 1) c.fillText(d.slice(5).replace('-', '/'), pad.l + i * bw + bw / 2, h - 6); });
  c.textAlign = 'left';
}
function drawHeat(m) {
  const weeks = 16, cv = $('#heatmap'), w = cv.clientWidth || 300;
  const cell = Math.min(18, (w - 24) / weeks - 3), gap = 3, h = 7 * (cell + gap) + 18;
  const { c } = setupCanvas(cv, h);
  const end = new Date(); end.setHours(12); const start = new Date(end); start.setDate(end.getDate() - end.getDay() - (weeks - 1) * 7);
  const goal = state.settings.goal;
  c.font = '9px sans-serif'; c.fillStyle = css('--sub');
  ['日', '', '火', '', '木', '', '土'].forEach((t, i) => t && c.fillText(t, 0, 14 + i * (cell + gap) + cell * 0.7));
  for (let wk = 0; wk < weeks; wk++) for (let dw = 0; dw < 7; dw++) {
    const d = new Date(start); d.setDate(start.getDate() + wk * 7 + dw); if (d > end) continue;
    const n = (m[dayKey(d)] || []).length, lvl = n === 0 ? 0 : n >= goal ? 4 : n >= goal * 0.6 ? 3 : n >= goal * 0.3 ? 2 : 1;
    c.fillStyle = ['', '#c6dbff', '#8db4ff', '#4d86f5', '#1f55c9'][lvl] || css('--line');
    const px = 14 + wk * (cell + gap), py = 12 + dw * (cell + gap);
    c.beginPath(); c.roundRect ? c.roundRect(px, py, cell, cell, 3) : c.rect(px, py, cell, cell); c.fill();
    if (d.getDate() === 1) { c.fillStyle = css('--sub'); c.fillText((d.getMonth() + 1) + '月', px, 9); }
  }
}
function drawBreakdown() {
  const set = new Set(daysBack(30)), rs = state.history.filter(h => set.has(h.date));
  const items = [['正確さ', avg(rs.map(h => h.acc))], ['リズム', avg(rs.filter(h => h.rhythm != null).map(h => h.rhythm))], ['明瞭さ', avg(rs.filter(h => h.clarity != null).map(h => h.clarity))]];
  Object.entries(LEVELS).forEach(([k, L]) => { const a = rs.filter(h => h.level === k); items.push([`${L.label}`, avg(a.map(h => h.score)), L.color, a.length]); });
  $('#breakdown').innerHTML = items.map(([k, v, col, n]) => `<div class="bd-row"><span>${k}${n != null ? `<small> (${n})</small>` : ''}</span><div class="track"><i style="width:${v ?? 0}%;${col ? 'background:' + col : ''}"></i></div><b>${v == null ? '-' : Math.round(v)}</b></div>`).join('');
}
function drawHistory() {
  const list = state.history.slice(-30).reverse();
  $('#historyList').innerHTML = list.length ? list.map(h => {
    const [, col] = grade(h.score), d = new Date(h.ts);
    return `<li><span class="sc" style="color:${col}">${h.score}</span><span class="tx">${h.source === 'youtube' ? '▶️ ' : ''}${esc(h.text)}</span><span class="dt">${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}</span></li>`;
  }).join('') : '<li class="hint">まだ記録がありません。</li>';
}

/* ========== 画面制御 ========== */
function renderLevelSwitch() {
  $('#levelSwitch').innerHTML = Object.entries(LEVELS).map(([k, L]) => `<button data-level="${k}" class="${k === state.level ? 'on' : ''}">${L.label}<small>${L.cefr}</small></button>`).join('');
}
function show(view) {
  $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + view));
  $$('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  $('#levelSwitch').style.display = view === 'stats' || view === 'settings' ? 'none' : 'flex';
  if (view === 'stats') requestAnimationFrame(renderStats);
  if (view === 'youtube') renderVideos();
  window.scrollTo(0, 0);
}
function bind() {
  $('#levelSwitch').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    state.level = b.dataset.level; store.set('level', state.level); renderLevelSwitch(); renderPractice();
    if (!$('#ytPlayerView').classList.contains('hidden')) closeVideo(); renderVideos();
  };
  $$('.tabbar button').forEach(b => (b.onclick = () => show(b.dataset.view)));
  $('#pPrev').onclick = () => step(-1); $('#pNext').onclick = () => step(1);
  $('#pListen').onclick = listenModel;
  $('#pSelect').onchange = e => { state.idx[state.level] = +e.target.value; store.set('idx', state.idx); renderPractice(); };
  $('#pEn').addEventListener('click', e => {
    const el = e.target.closest('.sent'); if (!el) return;
    if ($('#pEn').classList.contains('blur')) { $('#pEn').classList.remove('blur'); return; }
    const k = +el.dataset.s; setListenBtn(true);
    speakAll([el.textContent], i => highlight(i < 0 ? -1 : k)).then(() => setListenBtn(false));
  });
  $('#pRecord').onclick = practice;
  $('#hideText').onchange = () => $('#pEn').classList.toggle('blur', $('#hideText').checked);
  // YouTube
  $('#videoGrid').onclick = e => { const b = e.target.closest('.vcard'); b && openVideo(b.dataset.id); };
  $('#ytBack').onclick = closeVideo;
  $('#setA').onclick = () => { seg.a = Math.max(0, now() - 0.2); if (seg.b != null && seg.b <= seg.a) seg.b = null; updateAB(); };
  $('#setB').onclick = () => { seg.b = now(); if (seg.a == null || seg.a >= seg.b) seg.a = Math.max(0, seg.b - 4); updateAB(); player && player.pauseVideo(); };
  $$('[data-nudge]').forEach(b => (b.onclick = () => { const [k, d] = b.dataset.nudge.split(':'); if (seg[k] == null) seg[k] = now(); seg[k] = Math.max(0, seg[k] + +d); updateAB(); }));
  $('#playAB').onclick = () => playAB();
  $('#ytRate').onchange = () => player && ytReady && player.setPlaybackRate(+$('#ytRate').value);
  $('#saveSeg').onclick = () => saveSeg(false);
  $('#ytRecord').onclick = ytPractice;
  $('#segList').onclick = e => {
    const del = e.target.closest('[data-del]'), it = e.target.closest('[data-i]');
    if (del) { if (confirm('この区間を削除しますか？')) { state.segments[cur.id].splice(+del.dataset.del, 1); store.set('segments', state.segments); renderSegs(); } return; }
    if (it) { const s = state.segments[cur.id][+it.dataset.i]; seg = { a: s.a, b: s.b }; $('#segText').value = s.text; updateAB(); playAB(); }
  };
  $('#addCustom').onclick = () => {
    const id = parseYtId($('#customUrl').value.trim()); if (!id) return alert('YouTubeのURLを正しく入力してください。');
    if (!allVideos().some(v => v.id === id)) { state.customVideos.push({ id, title: $('#customTitle').value.trim() || 'マイ動画 ' + id, level: state.level, topic: 'マイ動画', custom: true }); store.set('customVideos', state.customVideos); }
    $('#customUrl').value = $('#customTitle').value = ''; renderVideos(); openVideo(id);
  };
  // 記録
  $('#rangeSwitch').onclick = e => { const b = e.target.closest('button'); if (!b) return; state.range = +b.dataset.range; $$('#rangeSwitch button').forEach(x => x.classList.toggle('on', x === b)); renderStats(); };
  window.addEventListener('resize', () => $('#view-stats').classList.contains('active') && renderStats());
  // 設定
  const saveSettings = () => store.set('settings', state.settings);
  $('#rate').value = state.settings.rate; $('#rateVal').textContent = state.settings.rate + 'x';
  $('#rate').oninput = e => { state.settings.rate = +e.target.value; $('#rateVal').textContent = state.settings.rate + 'x'; saveSettings(); renderPractice(); };
  $('#voiceSel').onchange = e => { state.settings.voice = e.target.value; saveSettings(); speak('Hello, nice to meet you.'); };
  $('#goalInput').value = state.settings.goal;
  $('#goalInput').onchange = e => { state.settings.goal = Math.max(1, +e.target.value || 10); saveSettings(); };
  $('#exportBtn').onclick = () => {
    const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), history: state.history, segments: state.segments, customVideos: state.customVideos, settings: state.settings }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `shadowing-${dayKey()}.json`; a.click();
  };
  $('#importFile').onchange = async e => {
    try {
      const d = JSON.parse(await e.target.files[0].text());
      const seen = new Set(state.history.map(h => h.ts + h.text));
      (d.history || []).forEach(h => !seen.has(h.ts + h.text) && state.history.push(h));
      state.history.sort((a, b) => a.ts - b.ts);
      Object.assign(state.segments, d.segments || {});
      (d.customVideos || []).forEach(v => !state.customVideos.some(x => x.id === v.id) && state.customVideos.push(v));
      ['history', 'segments', 'customVideos'].forEach(k => store.set(k, state[k]));
      alert('インポートしました。');
    } catch { alert('ファイルを読み込めませんでした。'); }
  };
  $('#resetBtn').onclick = () => { if (confirm('練習記録をすべて削除します。よろしいですか？')) { state.history = []; store.set('history', []); alert('削除しました。'); } };
}
function init() {
  renderLevelSwitch(); bind(); renderPractice(); renderVideos();
  if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
  const notes = [];
  if (!SR) notes.push('⚠️ このブラウザは音声認識に未対応のため採点できません（Android: Chrome / iPhone: Safari 推奨）。');
  if (!('speechSynthesis' in window)) notes.push('⚠️ 音声合成に未対応です。');
  $('#supportNote').textContent = notes.join(' ');
  if (notes.length) { const n = document.createElement('p'); n.className = 'hint card'; n.textContent = notes.join(' '); $('#view-practice').prepend(n); }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
}
init();
