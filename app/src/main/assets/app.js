/* The player: channel list, watching, last channels, choice of stream, checking of streams, app updates. */
'use strict';
const $ = id => document.getElementById(id);
const all = s => [...document.querySelectorAll(s)];
const v = $('v');
const TOKEN = new URLSearchParams(location.search).get('k') || '';
const store = {
  get(k, d) { try { const x = JSON.parse(localStorage.getItem(k)); return x === null ? d : x; } catch (e) { return d; } },
  set(k, x) { try { localStorage.setItem(k, JSON.stringify(x)); } catch (e) { /* storage full or unavailable */ } },
};
const HOUR = 3600e3, CHECK_EVERY = 6 * HOUR;
const { SECTIONS, LT } = Catalog;
const ALL = 'Все', FAV = '★ Избранное';

let channels = store.get('channels', []), shown = [], cur = -1, playingKey = null, curStream = null;
let group = store.get('group', ALL), favs = store.get('favs', []), recent = store.get('recent', []);
let health = store.get('health', {}); // stream address -> [works 1|0, when it was checked]

// ---------------------------------------------------------------- addresses that go through the relay
const relay = s => `/p?k=${TOKEN}&u=${encodeURIComponent(s.u)}` + (s.r ? '&r=' + encodeURIComponent(s.r) : '') + (s.a ? '&a=' + encodeURIComponent(s.a) : '');
const isDash = s => /\.mpd(\?|$)/i.test(s.u);

// ---------------------------------------------------------------- does a stream work
function mark(s, ok) { health[s.u] = [ok ? 1 : 0, Date.now()]; }
function works(s) { const h = health[s.u]; return h && Date.now() - h[1] < 24 * HOUR ? h[0] : null; }
const isDead = c => c.streams.every(s => works(s) === 0);
/** Working streams first, then unchecked, then those that failed; inside a group the best one first. */
function ordered(c) {
  const score = s => { const w = works(s); return w === 1 ? 0 : w === null ? 1 : 2; };
  return c.streams.map((s, i) => [score(s), i, s]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
}
function saveHealth() {
  const known = new Set(channels.flatMap(c => c.streams.map(s => s.u)));
  for (const u of Object.keys(health)) if (!known.has(u)) delete health[u];
  store.set('health', health);
}
function paintDead() { all('.ch').forEach(b => { const c = shown[+b.dataset.i]; if (c) b.classList.toggle('dead', isDead(c)); }); }

let checking = false;
async function checkStreams(byHand) {
  if (checking || !channels.length) return;
  const list = channels.flatMap(c => c.streams).filter(s => { const h = health[s.u]; return byHand || !h || Date.now() - h[1] > CHECK_EVERY; });
  if (!list.length) return;
  checking = true;
  let done = 0;
  const say = () => { $('chkText').textContent = `Проверяю потоки: ${done} из ${list.length}…`; };
  say();
  try {
    const r = await fetch('/probe?k=' + TOKEN, { method: 'POST', body: list.map(s => [s.u, s.r, s.a].join('\t')).join('\n') });
    const reader = r.body.getReader(), dec = new TextDecoder();
    const early = [];
    let rest = '', online = false;
    // If nothing at all answers, the internet is down rather than every channel: results count from the first success.
    const take = (s, ok) => {
      done++;
      if (ok) online = true;
      early.push([s, ok]);
      if (online) early.splice(0).forEach(([x, y]) => { if (!curStream || x.u !== curStream.u) mark(x, y); });
    };
    for (;;) {
      const x = await reader.read();
      if (x.done) break;
      const lines = (rest + dec.decode(x.value, { stream: true })).split('\n');
      rest = lines.pop();
      lines.forEach(l => { const [i, ok] = l.split(' '); if (list[i]) take(list[i], ok === '1'); });
      say();
      paintDead();
    }
    if (online) saveHealth();
  } catch (e) { /* checked again next time */ }
  checking = false;
  paintDead();
  showCounts();
}
function showCounts() {
  const alive = channels.filter(c => !isDead(c)).length;
  const checked = channels.some(c => c.streams.some(s => works(s) !== null));
  status(channels.length ? `Каналов: ${channels.length}` + (checked ? ` · сейчас отвечают: ${alive}` : '') : 'Не удалось загрузить список каналов. Проверьте интернет.');
  if (!checking) $('chkText').textContent = !checked ? 'Каналы ещё не проверены.' : `Отвечают ${alive} из ${channels.length} каналов. Проверка идёт сама при запуске; неработающие каналы показаны бледными.`;
}
const status = t => { $('status').textContent = t; };

// ---------------------------------------------------------------- the channel list
const MIRRORS = ['https://iptv-org.github.io/iptv/', 'https://raw.githubusercontent.com/iptv-org/iptv/gh-pages/', 'https://cdn.jsdelivr.net/gh/iptv-org/iptv@gh-pages/'];
const FREETV = ['https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8', 'https://cdn.jsdelivr.net/gh/Free-TV/IPTV@master/playlist.m3u8'];
async function getText(urls) {
  for (const u of urls) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 40000);
    try {
      const r = await fetch(u, { cache: 'no-cache', signal: stop.signal });
      const text = r.ok ? await r.text() : '';
      if (text.includes('#EXTINF')) return text;
    } catch (e) { /* the next mirror */ } finally { clearTimeout(t); }
  }
  return '';
}
/** LRT's own service gives a fresh link to its live channels. */
async function lrtLinks() {
  const out = [];
  await Promise.all([['LTV1', 'LRTTV.lt'], ['LTV2', 'LRTPlius.lt'], ['WORLD', 'LRTLituanica.lt']].map(async ([code, id]) => {
    try {
      const j = await (await fetch(relay({ u: 'https://www.lrt.lt/servisai/stream_url/live/get_live_url.php?channel=' + code }))).json();
      const url = String(j.response.data.content || '').trim();
      if (/^https?:/.test(url)) out.push({ name: '', id, feed: '', logo: '', group: '', url });
    } catch (e) { /* the catalogue has these channels too */ }
  }));
  return out;
}
function useList(list) {
  if (!list.length) return;
  channels = list;
  store.set('channels', channels);
  renderLists();
  filter();
  showCounts();
}
async function load() {
  if (channels.length) { renderLists(); filter(); showCounts(); } else status('Загружаю каналы…'); // the last known list opens at once
  const F = Catalog.CATALOG, src = {};
  const part = async (key, urls) => { src[key] = Catalog.parse(await getText(urls)); };
  const org = key => part(key, MIRRORS.map(m => m + F[key]));
  await Promise.all(['ruLang', 'ru', 'by', 'lt', 'ltLang'].map(org));
  if (!channels.length) useList(Catalog.build(src));
  await Promise.all([org('all'), part('free', FREETV), lrtLinks().then(x => { src.official = x; })]);
  const list = Catalog.build(src);
  // A half-loaded catalogue must not replace a good list.
  if (list.length >= channels.length * 0.7) useList(list);
  if (!channels.length) showCounts();
  checkStreams(false);
}

const sections = () => [ALL, FAV, ...SECTIONS, LT].filter(g => g === ALL || g === FAV || channels.some(c => c.group === g));
function renderLists() {
  const box = $('lists'), had = box.contains(document.activeElement);
  box.textContent = '';
  sections().forEach(g => {
    const b = document.createElement('button');
    b.className = 'pl' + (g === group ? ' on' : '');
    b.textContent = g;
    b.onclick = () => { group = g; store.set('group', g); $('q').value = ''; renderLists(); filter(); };
    box.append(b);
  });
  if (had) box.querySelector('.on').focus();
}
function initials(c) {
  const p = document.createElement('div');
  p.className = 'ph';
  p.textContent = c.name.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2);
  return p;
}
function logoEl(c) {
  const src = [c.logo, c.alt].filter(Boolean).flatMap(u => [u, relay({ u })]);
  if (!src.length) return initials(c);
  const im = document.createElement('img');
  let k = 0;
  im.alt = '';
  im.loading = 'lazy';
  im.onerror = () => { if (++k < src.length) im.src = src[k]; else im.replaceWith(initials(c)); };
  im.src = src[0];
  return im;
}
function filter() {
  const q = $('q').value.trim().toLowerCase(), g = $('grid');
  const had = g.contains(document.activeElement) ? shown[+document.activeElement.dataset.i] : null;
  shown = channels.filter(c => (group === LT ? c.group === LT : c.group !== LT && (group === ALL || (group === FAV ? favs.includes(c.key) : c.group === group))) && (!q || c.name.toLowerCase().includes(q)));
  cur = shown.findIndex(c => c.key === playingKey);
  $('count').textContent = `Каналы (${shown.length})`;
  g.textContent = '';
  if (!shown.length) {
    const d = document.createElement('div');
    d.className = 'empty';
    d.textContent = !channels.length ? 'Список каналов загружается.' : group === FAV ? 'Здесь пока пусто. Включите канал и нажмите «В избранное».' : 'Ничего не найдено.';
    g.append(d);
  }
  shown.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'ch' + (isDead(c) ? ' dead' : '') + (c.key === playingKey ? ' playing' : '');
    b.dataset.i = i;
    const s = document.createElement('span');
    s.textContent = c.name;
    b.append(logoEl(c), s);
    if (favs.includes(c.key)) { const st = document.createElement('i'); st.textContent = '★'; b.append(st); }
    b.onclick = () => { if (c.key === playingKey && !v.paused) { enterFull(); return; } autoSkip = 0; play(i); enterFull(); };
    g.append(b);
  });
  if (had) { const i = shown.findIndex(c => c.key === had.key); focusTile(i < 0 ? 0 : i); }
  else if (document.activeElement === document.body && !document.body.classList.contains('full')) focusTile(cur < 0 ? 0 : cur);
}
function focusTile(i) { const b = document.querySelector(`.ch[data-i="${i}"]`) || document.querySelector('.pl.on'); if (b) { b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); } }

// ---------------------------------------------------------------- watching
let hls = null, dash = null, timer = null, autoSkip = 0, attempt = 0, osdT = null, hidden = false;
function msg(t, sub, spin) { $('load').hidden = !t; $('loadT').textContent = t || ''; $('loadS').textContent = sub || ''; $('spin').hidden = spin === false; }
function flashOsd() { document.body.classList.add('osdon'); clearTimeout(osdT); osdT = setTimeout(() => document.body.classList.remove('osdon'), 4000); }
function enterFull() { if (cur < 0) return; document.body.classList.add('full'); if (document.activeElement) document.activeElement.blur(); flashOsd(); }
function leaveFull() { document.body.classList.remove('full'); focusTile(cur); }
function stopPlayers() {
  attempt++; // whatever the previous stream still reports is ignored from now on
  clearTimeout(timer);
  if (hls) { hls.destroy(); hls = null; }
  if (dash) { dash.destroy(); dash = null; }
}
/** Next channel in the given direction, passing over those known not to work. */
function step(dir) {
  if (!shown.length) return;
  autoSkip = 0;
  const n = shown.length, from = cur < 0 ? (dir > 0 ? -1 : n) : cur;
  let i = from + dir;
  for (let k = 0; k < n && isDead(shown[((i % n) + n) % n]); k++) i += dir;
  play(i, dir);
}
function play(i, dir = 1) {
  if (!shown.length) return;
  cur = ((i % shown.length) + shown.length) % shown.length;
  const c = shown[cur];
  playingKey = c.key;
  all('.ch').forEach(b => b.classList.toggle('playing', +b.dataset.i === cur));
  $('osd').textContent = c.name;
  const sm = document.createElement('small');
  sm.textContent = c.group;
  $('osd').append(sm);
  flashOsd();
  favUi();
  tryStream(c, ordered(c), 0, dir);
}
function tryStream(c, list, k, dir) {
  stopPlayers();
  const my = attempt, live = () => my === attempt;
  if (k >= list.length) {
    paintDead();
    if (autoSkip < 12) {
      autoSkip++;
      msg(`«${c.name}» сейчас недоступен`, 'переключаю на следующий канал…');
      timer = setTimeout(() => { if (live()) play(cur + dir, dir); }, 1200);
    } else msg('Несколько каналов подряд не открылись', 'Попробуйте позже или выберите другой канал', false);
    return;
  }
  const s = list[k];
  if (k === 0 || works(s) !== 0 || list.every(x => works(x) === 0)) { /* worth trying */ } else { tryStream(c, list, k + 1, dir); return; }
  let started = false, repairs = 0;
  curStream = s;
  streamUi();
  msg(`Подключаюсь к «${c.name}»…`, c.streams.length > 1 ? streamName(c) : '');
  const next = () => { if (!live()) return; mark(s, false); saveHealth(); tryStream(c, list.length > 1 && started ? ordered(c) : list, started ? 0 : k + 1, dir); };
  const guard = ms => { clearTimeout(timer); timer = setTimeout(next, ms); };
  v.onplaying = () => {
    if (!live()) return;
    clearTimeout(timer);
    msg('');
    if (!started) { started = true; autoSkip = 0; mark(s, true); saveHealth(); addRecent(c.key); paintDead(); }
  };
  v.onwaiting = () => { if (live() && started && !v.paused) { msg('Загрузка…'); guard(20000); } }; // a stream that hangs is replaced
  v.onended = next;
  v.onerror = () => { if (!hls && !dash) next(); };
  guard(14000);
  if (isDash(s)) startDash(s, live, next);
  else if (window.Hls && Hls.isSupported()) {
    hls = new Hls({ maxBufferLength: 20, backBufferLength: 20, enableWebVTT: false, enableIMSC1: false, enableCEA708Captions: false, manifestLoadingTimeOut: 12000 });
    hls.on(Hls.Events.ERROR, (e, d) => {
      if (!d.fatal || !live()) return;
      if (repairs++ < 3 && d.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
      else if (started && repairs < 3) hls.startLoad();
      else next();
    });
    hls.on(Hls.Events.MANIFEST_PARSED, () => { if (live()) { hls.subtitleDisplay = false; start(); } });
    hls.loadSource(relay(s));
    hls.attachMedia(v);
  } else { v.src = relay(s); start(); }
}
function start() { v.muted = muted; const p = v.play(); if (p) p.catch(() => { /* onplaying or the timer decides */ }); }

// DASH streams (TV1, Info TV, 2TV…) use another player, loaded when first needed
let dashLib = null;
function loadDash() {
  if (!dashLib) dashLib = new Promise((ok, no) => { const x = document.createElement('script'); x.src = 'shaka.dash.js'; x.onload = ok; x.onerror = no; document.head.append(x); }).then(() => shaka.polyfill.installAll());
  return dashLib;
}
async function startDash(s, live, next) {
  try {
    await loadDash();
    if (!live()) return;
    const p = dash = new shaka.Player();
    await p.attach(v);
    if (!live()) return;
    const net = p.getNetworkingEngine(), real = new Map();
    net.registerRequestFilter((type, req) => {
      req.uris = req.uris.map(u => { if (!/^https?:/i.test(u) || u.startsWith(location.origin)) return u; const r = relay({ u, r: s.r, a: s.a }); real.set(new URL(r, location.href).href, u); return r; });
    });
    // Links inside the manifest are relative to its real address, not to the relay.
    net.registerResponseFilter((type, res) => { res.uri = (res.headers && res.headers['x-final-url']) || real.get(res.uri) || res.uri; });
    p.configure({ streaming: { bufferingGoal: 20, bufferBehind: 20 } });
    p.addEventListener('error', e => { if (live() && e.detail && e.detail.severity === 2) next(); });
    await p.load(s.u, null, 'application/dash+xml');
    if (live()) start();
  } catch (e) { if (live()) next(); }
}

// ---------------------------------------------------------------- streams of one channel
const streamAt = c => c.streams.findIndex(s => curStream && s.u === curStream.u); // the list may have been reloaded meanwhile
function streamName(c) {
  const i = streamAt(c);
  return `Поток ${i + 1} из ${c.streams.length}` + (curStream && curStream.h ? ` · время +${curStream.h} ч` : '');
}
const current = () => { const c = shown[cur]; return c && c.key === playingKey ? c : channels.find(x => x.key === playingKey); };
function streamUi() {
  const c = current(), many = c && c.streams.length > 1;
  all('.sinfo').forEach(e => { e.textContent = !c ? '' : many ? streamName(c) : 'Один поток'; });
  all('.sbtn').forEach(b => { b.disabled = !many; });
}
function switchStream(d) {
  const c = current();
  if (!c || c.streams.length < 2) return;
  const n = c.streams.length, i = Math.max(0, streamAt(c)), list = [];
  for (let k = 1; k <= n; k++) list.push(c.streams[(((i + d * k) % n) + n) % n]);
  autoSkip = 0;
  tryStream(c, list, 0, 1);
}

// ---------------------------------------------------------------- sound, favourites
let muted = store.get('muted', false);
function soundUi() { v.muted = muted; $('snd').textContent = muted ? '🔇 Звук выкл.' : '🔊 Звук вкл.'; $('mute').hidden = !muted; }
function toggleSound() { muted = !muted; store.set('muted', muted); soundUi(); }
function favUi() {
  const c = current();
  $('fav').hidden = !!c && c.group === LT;
  $('fav').textContent = c && favs.includes(c.key) ? '★ Убрать из избранного' : '☆ В избранное';
}
function toggleFav() {
  const c = current();
  if (!c || c.group === LT) return;
  favs = favs.includes(c.key) ? favs.filter(k => k !== c.key) : favs.concat(c.key);
  store.set('favs', favs);
  favUi();
  filter();
}

// ---------------------------------------------------------------- last 10 channels (only those that really played)
let recentT = null;
function addRecent(k) { recent = [k, ...recent.filter(x => x !== k)].slice(0, 10); store.set('recent', recent); }
const recentTimer = () => { clearTimeout(recentT); recentT = setTimeout(closeRecent, 10000); };
function openRecent() {
  const box = $('recentList');
  box.textContent = '';
  recent.map(k => channels.find(c => c.key === k)).filter(Boolean).forEach(c => {
    const b = document.createElement('button'), s = document.createElement('span');
    b.className = 'rc';
    s.textContent = c.name;
    b.append(logoEl(c), s);
    if (c.key === playingKey) { const e = document.createElement('em'); e.textContent = '▶ сейчас'; b.append(e); }
    b.onclick = () => { closeRecent(); if (c.key !== playingKey) playKey(c.key); };
    box.append(b);
  });
  if (!box.children.length) { const p = document.createElement('p'); p.className = 'hint'; p.textContent = 'Пока пусто'; box.append(p); }
  $('recent').hidden = false;
  document.body.classList.add('panel');
  streamUi();
  const f = box.querySelector('button') || document.querySelector('#recent .sbtn:not(:disabled)');
  if (f) f.focus();
  recentTimer();
}
function closeRecent() { clearTimeout(recentT); $('recent').hidden = true; document.body.classList.remove('panel'); if (document.activeElement) document.activeElement.blur(); }
function playKey(k) {
  let i = shown.findIndex(c => c.key === k);
  if (i < 0) {
    const c = channels.find(x => x.key === k);
    if (!c) return;
    group = c.group === LT ? LT : ALL;
    $('q').value = '';
    renderLists();
    filter();
    i = shown.findIndex(x => x.key === k);
  }
  autoSkip = 0;
  play(i);
}

// ---------------------------------------------------------------- app updates from the Releases page
const REPO = 'strikkz/yuriytv';
const N = window.Native || null;
const up = { url: '', busy: false };
const version = N ? String(N.version()) : '2.0';
const number = x => { const m = String(x).match(/(\d+)\.(\d+)/); return m ? +m[1] * 10000 + +m[2] : 0; };
function upUi(text) {
  $('upText').textContent = text;
  $('upBtn').textContent = up.url ? 'Скачать и установить' : 'Проверить обновления';
  $('upBtn').disabled = up.busy;
  $('about').textContent = up.url ? '⬆ Есть обновление' : '⚙ О приложении';
  $('about').classList.toggle('new', !!up.url);
}
async function checkUpdate(byHand) {
  up.busy = true;
  upUi('Проверяю обновления…');
  let text = byHand ? 'Не удалось проверить обновления. Попробуйте позже.' : '';
  up.url = '';
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=20`, { cache: 'no-cache' });
    if (r.status === 404) text = 'Новых версий пока нет.';
    else if (r.ok) {
      const newer = (await r.json()).filter(x => !x.draft && !x.prerelease).map(x => ({
        n: number(x.tag_name), name: x.name || x.tag_name, notes: (x.body || '').trim(),
        url: ((x.assets || []).find(a => a.name.endsWith('.apk')) || {}).browser_download_url,
      })).filter(x => x.url && x.n > number(version)).sort((a, b) => b.n - a.n);
      if (newer.length) { up.url = newer[0].url; text = 'Вышла новая версия: ' + newer[0].name + (newer[0].notes ? '\n' + newer[0].notes : ''); }
      else text = 'У вас последняя версия.';
    }
  } catch (e) { /* the text already says so */ }
  up.busy = false;
  up.text = text;
  upUi(text);
}
function installUpdate() { up.busy = true; upUi('Скачиваю…'); N.install(up.url); }
window.onProgress = p => { if (up.busy) $('upText').textContent = `Скачиваю… ${p}%`; };
window.onInstall = ok => { up.busy = false; upUi(ok ? 'Скачано. Подтвердите установку на экране телевизора.\nЕсли Android просит разрешение, разрешите ЮрийТВ установку приложений и нажмите кнопку ещё раз.' : 'Не удалось скачать. Попробуйте ещё раз.'); $('upBtn').focus(); };
function openSheet() { $('sheet').hidden = false; $('upBtn').focus(); }
function closeSheet() { $('sheet').hidden = true; $('about').focus(); }

// ---------------------------------------------------------------- remote control
/** Moves the focus to the nearest control in the direction of the arrow. */
function move(key, area) {
  const a = document.activeElement;
  if (!a || a === document.body || !document.querySelector(area).contains(a)) { const f = document.querySelector(area + ' .ch,' + area + ' button:not(:disabled)'); if (f) f.focus(); return true; }
  const across = key === 'ArrowLeft' || key === 'ArrowRight', sign = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
  if (a.tagName === 'INPUT' && across && a.value) return false;
  const r = a.getBoundingClientRect();
  let best = null, least = Infinity;
  for (const e of document.querySelectorAll(`${area} button:not(:disabled),${area} input`)) {
    if (e === a || e.offsetParent === null) continue;
    const q = e.getBoundingClientRect();
    // distance along the arrow between the edges, and how far the control is off to the side
    const along = across ? (sign > 0 ? q.left - r.right : r.left - q.right) : (sign > 0 ? q.top - r.bottom : r.top - q.bottom);
    if (along < -4) continue;
    const side = across ? Math.max(0, q.top - r.bottom + 1, r.top - q.bottom + 1) : Math.max(0, q.left - r.right + 1, r.left - q.right + 1);
    const offset = across ? Math.abs(q.top + q.bottom - r.top - r.bottom) / 2 : Math.abs(q.left - r.left);
    const d = Math.max(0, along) + side * 4 + offset * 0.3;
    if (d < least) { least = d; best = e; }
  }
  if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: best.closest('#grid') ? 'nearest' : 'center' }); }
  return true;
}
document.addEventListener('keydown', e => {
  const k = e.key, stop = () => e.preventDefault();
  if (e.repeat && k === 'Enter') { stop(); return; }
  if (k === 'AudioVolumeMute') { toggleSound(); stop(); return; }
  if (!N && (k === 'Escape' || k === 'Backspace') && e.target.tagName !== 'INPUT') { window.onBack(); stop(); return; }
  if (!$('sheet').hidden) { if (k.startsWith('Arrow') && move(k, '#sheet')) stop(); return; }
  if (!$('recent').hidden) { recentTimer(); if (k.startsWith('Arrow') && move(k, '#recent')) stop(); return; }
  if (document.body.classList.contains('full')) {
    if (['ArrowUp', 'ArrowRight', 'ChannelUp', 'PageUp', 'MediaTrackNext'].includes(k)) { step(1); stop(); }
    else if (['ArrowDown', 'ArrowLeft', 'ChannelDown', 'PageDown', 'MediaTrackPrevious'].includes(k)) { step(-1); stop(); }
    else if (k === 'Enter' || k === ' ') { openRecent(); stop(); }
    return;
  }
  if (k.startsWith('Arrow') && move(k, 'body')) stop();
});
/** The Back button; false means there is nothing to close and the app may exit. */
window.onBack = () => {
  if (!$('sheet').hidden) { closeSheet(); return true; }
  if (!$('recent').hidden) { closeRecent(); return true; }
  if (document.body.classList.contains('full')) { leaveFull(); return true; }
  return false;
};
// The app went to the background or came back: stop, then continue from the live moment.
window.onHide = () => { hidden = !!playingKey; stopPlayers(); v.pause(); };
window.onShow = () => { if (hidden) { hidden = false; const c = current(); if (c) tryStream(c, ordered(c), 0, 1); } };

document.addEventListener('click', e => { const b = e.target.closest('.sbtn'); if (b && !b.disabled) { switchStream(+b.dataset.s); if (!$('recent').hidden) recentTimer(); } });
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('full').onclick = enterFull;
$('snd').onclick = toggleSound;
$('fav').onclick = toggleFav;
$('q').oninput = filter;
$('about').onclick = openSheet;
$('closeBtn').onclick = closeSheet;
$('chkBtn').onclick = () => checkStreams(true);
$('upBtn').onclick = () => (up.url ? installUpdate() : checkUpdate(true));
$('ver').textContent = version;
soundUi();
streamUi();
load();
checkUpdate(false);
