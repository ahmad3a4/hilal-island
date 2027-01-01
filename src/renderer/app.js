'use strict';
/* The island UI. Talks to the main process through window.island (see preload.js). */

const api = window.island;
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ic = (name, cls) => window.icon(name, cls);

const S = {
  settings: null,
  meta: null,
  prayer: null,
  media: { current: null, sessions: [] },
  thumbs: new Map(),
  colors: new Map(),
  downloads: [],
  fullscreen: false,
  sound: { master: null, brightness: null, mixer: null }, // see sound.js
  system: null, // see system.js
  fps: null, // see system.js
  mic: null, // see sound.js
  call: null, // see calls.js
  playtime: null, // see system.js
};

const ui = {
  mode: 'compact',
  tab: 'prayer',
  lastTab: 'prayer',
  queue: [],
  current: null,
  azan: null,
  zItem: null,
  sheet: null,
  showAdjust: false,
  tasbih: { phase: 0, count: 0 },
  hover: false,
  inputFocused: false,
  islandSize: null,
  pinnedSession: null,
  preview: null,
};

const E = {
  island: $('#island'),
  compact: $('#compact'),
  compactMain: $('#compact-main'),
  expanded: $('#expanded'),
  bar: $('#bar'),
  views: {
    music: $('#view-music'),
    downloads: $('#view-downloads'),
    prayer: $('#view-prayer'),
    azkar: $('#view-azkar'),
    sound: $('#view-sound'),
    system: $('#view-system'),
    settings: $('#view-settings'),
  },
  reminder: $('#reminder'),
  azan: $('#azan'),
  toast: $('#toast'),
  osd: $('#osd'),
  bubble: $('#bubble'),
  audio: $('#azan-audio'),
};

// ================================================================ formatting

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arNum = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);
const is12h = () => !S.settings || S.settings.general.timeFormat !== '24h';

// The interface can be in Arabic (tr() and trError() come from i18n.js), which runs right to left.
const isAr = () => I18N.language === 'ar';
// Marks that keep "8.2 MB/s" in that order inside Arabic text.
const ltr = (s) => (isAr() ? `\u2066${s}\u2069` : s);
// A name inside a line: its brackets and numbers stay with it.
const bdi = (s) => `<bdi>${esc(s)}</bdi>`;
// For an element with just a name (a file, a song): it runs in its own direction, so a long English
// one is still cut at its end.
const auto = () => (isAr() ? ' dir="auto"' : '');
const mins = (n) => tr('{n}m', { n });
const secs = (n) => tr('{n}s', { n });

const dateFormats = new Map();
// Arabic uses the month names of your city's country (or of Windows, if the city isn't on the list):
// February is فبراير in Egypt and شباط in Jordan.
function fmtDate(date, options) {
  let locale = 'en-US';
  if (isAr()) {
    const country = /^([a-z]{2})-/.exec(S.settings.location.cityId || '') || /^ar-([a-z]{2})\b/i.exec(S.meta.systemLanguage || '');
    locale = `ar${country ? `-${country[1].toUpperCase()}` : ''}-u-ca-gregory-nu-latn`;
  }
  const key = locale + JSON.stringify(options);
  if (!dateFormats.has(key)) dateFormats.set(key, new Intl.DateTimeFormat(locale, options));
  return dateFormats.get(key).format(date);
}

function fmtTime(ms) {
  const d = new Date(ms);
  const m = String(d.getMinutes()).padStart(2, '0');
  if (!is12h()) return `${String(d.getHours()).padStart(2, '0')}:${m}`;
  const h = d.getHours() % 12 || 12;
  if (isAr()) return `\u2067${h}:${m} ${d.getHours() >= 12 ? 'م' : 'ص'}\u2069`;
  return `${h}:${m} ${d.getHours() >= 12 ? 'PM' : 'AM'}`;
}

function fmtDuration(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

const fmtCountdown = (ms) => fmtDuration(Math.ceil(Math.max(0, ms) / 1000));

// For a long wait on the closed island: hours and minutes ("3 س 12 د"), so it's redrawn once a minute.
function countdownHtml(ms) {
  if (ms <= 3600e3) return `<span class="c-count" dir="ltr">${fmtCountdown(ms)}</span>`;
  const min = Math.ceil(ms / 60e3);
  return `<span class="c-count">${Math.floor(min / 60)} س${min % 60 ? ` ${min % 60} د` : ''}</span>`;
}

function fmtBytes(b) {
  if (!(b >= 0)) return '-';
  if (b < 1024) return ltr(`${b} B`);
  if (b < 1024 ** 2) return ltr(`${Math.round(b / 1024)} KB`);
  if (b < 1024 ** 3) return ltr(`${(b / 1024 ** 2).toFixed(1)} MB`);
  return ltr(`${(b / 1024 ** 3).toFixed(2)} GB`);
}
const fmtSpeed = (bps) => ltr(`${fmtBytes(Math.round(bps))}/s`);

function minutesAr(n) {
  if (n === 60) return 'ساعة';
  if (n === 90) return 'ساعة ونصف';
  if (n === 1) return 'دقيقة';
  if (n === 2) return 'دقيقتين';
  if (n <= 10) return `${arNum(n)} دقائق`;
  return `${arNum(n)} دقيقة`;
}

const getPath = (obj, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), obj);
function patchFor(p, value) {
  const keys = p.split('.');
  const out = {};
  let cur = out;
  keys.forEach((k, i) => {
    if (i === keys.length - 1) cur[k] = value;
    else cur = cur[k] = {};
  });
  return out;
}

// ================================================================ data helpers

// A new install has no city yet: until you choose one there are no prayer times to show.
const cityChosen = () => !S.settings || S.settings.location.confirmed !== false;
const cityName = () => { const l = S.settings.location; return (isAr() && l.ar) || l.name; };

function nextPrayer() {
  const p = S.prayer;
  if (!p || !cityChosen()) return null;
  const now = Date.now();
  return p.upcoming.find((x) => x.time > now) || p.next;
}

// In Ramadan: what you're waiting for now, iftar or the end of suhoor, and since when.
function currentFast() {
  const r = S.settings && S.settings.ramadan;
  if (!S.prayer || !r || !r.enabled || !cityChosen()) return null;
  const now = Date.now();
  const f = (S.prayer.fasts || []).find((x) => now >= x.night && now < x.iftar);
  if (!f) return null;
  return now < f.suhoor
    ? { kind: 'suhoor', name: 'نهاية السحور', from: f.night, time: f.suhoor }
    : { kind: 'iftar', name: 'الإفطار', from: f.suhoor, time: f.iftar };
}

function prayerCountdownActive() {
  const np = nextPrayer();
  const a = S.settings && S.settings.azan;
  if (!np || !np.azan || !a || !a.enabled || !a.prayers[np.key] || a.preAlertMinutes <= 0) return false;
  const left = np.time - Date.now();
  return left > 0 && left <= a.preAlertMinutes * 60e3;
}

function appName(aumid) {
  const a = String(aumid || '').toLowerCase();
  const known = [
    ['spotify', 'Spotify'], ['chrome', 'Chrome'], ['msedge', 'Edge'], ['firefox', 'Firefox'], ['zunemusic', 'Media Player'],
    ['vlc', 'VLC'], ['brave', 'Brave'], ['opera', 'Opera'], ['applemusic', 'Apple Music'], ['itunes', 'iTunes'],
    ['youtube', 'YouTube Music'], ['deezer', 'Deezer'], ['tidal', 'TIDAL'], ['soundcloud', 'SoundCloud'], ['anghami', 'Anghami'],
    ['foobar', 'foobar2000'], ['aimp', 'AIMP'], ['musicbee', 'MusicBee'], ['winamp', 'Winamp'], ['potplayer', 'PotPlayer'],
  ];
  for (const [k, v] of known) if (a.includes(k)) return v;
  if (/^[0-9a-f]{16}$/.test(a)) return 'Firefox';
  const bang = /!([^!]+)$/.exec(aumid || '');
  if (bang) return bang[1];
  const exe = /([^\\/]+?)(\.exe)?$/i.exec(aumid || '');
  return exe ? exe[1] : tr('Media');
}

function activeSession() {
  const ss = S.media.sessions || [];
  if (ui.pinnedSession) {
    const p = ss.find((s) => s.id === ui.pinnedSession);
    if (p) return p;
  }
  return ss.find((s) => s.status === 'playing' && s.id === S.media.current)
    || ss.find((s) => s.status === 'playing')
    || ss.find((s) => s.id === S.media.current)
    || ss[0] || null;
}
const isPlaying = () => { const s = activeSession(); return !!s && s.status === 'playing'; };
const thumbUrl = (s) => (s && s.thumb ? S.thumbs.get(s.thumb) || null : null);

function sessionPos(s) {
  let p = s.pos || 0;
  if (s.status === 'playing' && s.upd) p += (Date.now() - s.upd) / 1000;
  return clamp(p, 0, s.dur > 0 ? s.dur : p);
}

// The player answers a jump up to a second later. Until then, show the place you chose.
function seekTo(s, seconds) {
  const jump = { id: s.id, title: s.title, pos: seconds, upd: Date.now(), before: { pos: s.pos, upd: s.upd } };
  ui.jump = jump;
  Object.assign(s, { pos: jump.pos, upd: jump.upd });
  api.media('seek', s.id, seconds.toFixed(2));
  refreshMedia();
  setTimeout(() => {
    if (ui.jump !== jump) return;
    ui.jump = null; // it never answered: back to where it was
    const now = (S.media.sessions || []).find((x) => x.id === jump.id && x.upd === jump.upd);
    if (!now) return;
    Object.assign(now, jump.before);
    refreshMedia();
  }, 2500);
}
// News from before the jump keeps the place you chose.
function keepJump() {
  const jump = ui.jump;
  const s = jump && (S.media.sessions || []).find((x) => x.id === jump.id && x.title === jump.title);
  if (s && s.upd < jump.upd) Object.assign(s, { pos: jump.pos, upd: jump.upd });
  else ui.jump = null;
}

const activeDownloads = () => S.downloads.filter((d) => d.status === 'downloading' || d.status === 'merging');
const totalSpeed = () => activeDownloads().reduce((a, d) => a + (d.speed || 0), 0);
function overallProgress() {
  const ds = activeDownloads().filter((d) => d.size > 0);
  if (!ds.length) return null;
  const size = ds.reduce((a, d) => a + d.size, 0);
  return clamp(ds.reduce((a, d) => a + d.received, 0) / size, 0, 1);
}

const KINDS = [
  [['mp4', 'mkv', 'avi', 'mov', 'webm', 'wmv', 'flv', 'm4v'], 'linear-gradient(165deg,#f8b26a 0%,#c0587a 55%,#4a2c80 100%)'],
  [['mp3', 'm4a', 'flac', 'wav', 'aac', 'ogg', 'opus'], 'linear-gradient(160deg,#f472b6,#8b5cf6 70%,#4c1d95)'],
  [['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz'], 'linear-gradient(160deg,#f5a524,#b45309)'],
  [['iso', 'img', 'dmg', 'bin'], 'linear-gradient(160deg,#b7791f,#5b3713)'],
  [['exe', 'msi', 'msix', 'appx', 'apk', 'jar', 'deb', 'rpm'], 'linear-gradient(160deg,#60a5fa,#1d4ed8)'],
  [['pdf'], 'linear-gradient(160deg,#f87171,#b91c1c)'],
  [['doc', 'docx', 'txt', 'rtf', 'epub', 'md'], 'linear-gradient(160deg,#7aa7ff,#2747b0)'],
  [['xls', 'xlsx', 'csv'], 'linear-gradient(160deg,#4ade80,#15803d)'],
  [['ppt', 'pptx'], 'linear-gradient(160deg,#fb923c,#c2410c)'],
  [['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'heic'], 'linear-gradient(160deg,#2dd4bf,#0f766e)'],
];
function fileKind(name) {
  const ext = (/\.([a-z0-9]{1,5})$/i.exec(name || '') || [])[1];
  const e = ext ? ext.toLowerCase() : '';
  const hit = KINDS.find(([exts]) => exts.includes(e));
  return { label: e ? e.toUpperCase().slice(0, 4) : tr('FILE'), tile: hit ? hit[1] : 'linear-gradient(160deg,#5b5b66,#2a2a30)' };
}

// ================================================================ geometry & modes

function setGeometry() {
  let w;
  let h;
  let r;
  switch (ui.mode) {
    case 'expanded': w = 680; h = E.expanded.offsetHeight; r = 30; break;
    case 'reminder': w = 780; h = E.reminder.offsetHeight; r = 38; break;
    case 'azan': w = 560; h = E.azan.offsetHeight; r = 40; break;
    case 'toast': w = 440; h = E.toast.offsetHeight; r = 28; break;
    case 'osd': w = E.osd.querySelector('.note') ? 236 : 340; h = 44; r = 22; break; // short notes are narrower
    default: w = Math.max(110, E.compact.offsetWidth); h = 36; r = 18; // styles.css sets the most it can be
  }
  h = Math.min(h, 524);
  E.island.style.width = `${w}px`;
  E.island.style.height = `${h}px`;
  E.island.style.borderRadius = `${r}px`;
  E.bubble.style.translate = `${w / 2 + 8}px 0`;
  ui.islandSize = { w, h };
  reportRects();
}

// The numbers in the small island (CPU, FPS) change without drawing it again. When one needs
// more room the island has to follow, or both of its ends would be cut off.
new ResizeObserver(() => {
  if (ui.mode === 'compact' && E.compact.offsetWidth) setGeometry();
}).observe(E.compact);

// Tells the app where the island (and its bubble) will be, so clicks there reach us and
// clicks anywhere else in this transparent window pass through to the apps underneath.
function reportRects() {
  if (!ui.islandSize) return;
  const { w, h } = ui.islandSize;
  const mid = window.innerWidth / 2;
  const island = { x: mid - w / 2, y: 8, w, h };
  const bubble = E.bubble.classList.contains('show') ? { x: mid + w / 2 + 8, y: 8, w: 36, h: 36 } : null;
  api.reportRects({ island, bubble });
}

function setMode(mode) {
  const changed = ui.mode !== mode;
  ui.mode = mode;
  E.island.dataset.mode = mode;
  E.island.classList.remove('peek');
  if (changed) api.uiState({ expanded: mode === 'expanded', mode });
  if (mode !== 'expanded') {
    ui.sheet = null;
    releaseFocus();
  }
  renderCompact();
  setGeometry();
  if (typeof syncSoundWatch === 'function') syncSoundWatch(); // sound.js
  if (typeof syncSystemWatch === 'function') syncSystemWatch(); // system.js
}

function contextualTab() {
  if (activeDownloads().length) return 'downloads';
  if (isPlaying()) return 'music';
  if (S.call) return 'sound';
  return ui.lastTab || 'prayer';
}

function expand(tab) {
  if (ui.mode === 'azan') return;
  if (!tab && !cityChosen() && !S.call && !activeDownloads().length && !isPlaying()) {
    askCity();
    return;
  }
  if (ui.mode === 'reminder' || ui.mode === 'toast') ui.current = null;
  ui.tab = tab || contextualTab();
  if (ui.tab !== 'settings') ui.lastTab = ui.tab;
  renderExpanded();
  setMode('expanded');
  // Opened from the tray (mouse elsewhere)? Close again if it's never hovered.
  if (!ui.hover) scheduleCollapse(6000);
}

// Opens the list of cities right away (first start).
function askCity() {
  ui.sheet = { id: 'city', query: '' };
  expand('settings');
}

function collapse(reason = '') {
  clearTimeout(ui.collapseTimer);
  if (ui.mode === 'azan') return;
  if (S.meta && S.meta.debug) console.warn(`collapse: ${reason}`);
  ui.current = null;
  stopPreview();
  setMode('compact');
  setTimeout(processQueue, 500);
}

function scheduleCollapse(delay = 1100) {
  clearTimeout(ui.collapseTimer);
  ui.collapseTimer = setTimeout(() => {
    if (ui.mode === 'expanded' && !ui.hover && !ui.inputFocused && !ui.sheet) collapse(`timer ${delay}ms`);
  }, delay);
}

// Overlays (reminders, toasts) wait their turn and never interrupt the azan
// or an island you're using.
function present(kind, data) {
  if (kind === 'azan') {
    ui.queue = ui.queue.filter((q) => q.kind !== 'reminder');
    showAzan(data);
    return;
  }
  data.queuedAt = Date.now();
  if (ui.mode !== 'compact') {
    if (kind === 'reminder') ui.queue = ui.queue.filter((q) => q.kind !== 'reminder');
    ui.queue.push({ kind, data });
    return;
  }
  show(kind, data);
}

function show(kind, data) {
  if (kind === 'reminder') showReminder(data);
  else if (kind === 'toast') showToast(data);
}

function processQueue() {
  if (ui.mode !== 'compact') return;
  ui.queue = ui.queue.filter((q) => Date.now() - q.data.queuedAt < 3 * 60e3 && !(q.data.countdownTo && q.data.countdownTo < Date.now()));
  const next = ui.queue.shift();
  if (next) show(next.kind, next.data);
}

function dismissOverlay() {
  ui.current = null;
  setMode('compact');
  setTimeout(processQueue, 550);
}

// ================================================================ compact

function eqHtml(paused) {
  return `<div class="eq${paused ? ' paused' : ''}"><i></i><i></i><i></i><i></i></div>`;
}

function ringHtml(p) {
  const r = 9;
  const c = 2 * Math.PI * r;
  const off = p == null ? c * 0.7 : c * (1 - p);
  return `<div class="ring${p == null ? ' spin' : ''}"><svg class="rsvg" viewBox="0 0 22 22"><circle class="track" cx="11" cy="11" r="${r}"/><circle class="fill" cx="11" cy="11" r="${r}" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}"/></svg>${ic('arrowDown')}</div>`;
}

function activities() {
  const list = [];
  if (prayerCountdownActive()) list.push('countdown');
  if (activeDownloads().length) list.push('download');
  if (isPlaying()) list.push('music');
  return list;
}

function renderCompact() {
  if (!S.settings) return;
  if (typeof syncPet === 'function') syncPet(); // pet.js
  const acts = activities();
  const primary = acts[0] || 'idle';
  const moon = S.settings.general.pet === 'qamar' && !S.fullscreen ? '' : ic('moon', 'gold'); // one moon is enough
  let html;
  if (primary === 'countdown') {
    const np = nextPrayer();
    const fast = currentFast();
    html = `<div class="compact" dir="rtl">${moon}<span class="c-name">${esc(fast && fast.time === np.time ? fast.name : np.name)}</span><span class="c-sub">بعد</span><span class="c-count" dir="ltr">${fmtCountdown(np.time - Date.now())}</span></div>`;
  } else if (primary === 'download') {
    const ds = activeDownloads();
    const p = overallProgress();
    const name = ds.length > 1 ? tr('{n} downloads', { n: ds.length }) : downloadName(ds[0]);
    html = `<div class="compact">${ringHtml(p)}<span class="c-title"${auto()}>${esc(name)}</span><span class="c-gap"></span>`
      + `<span class="c-sub">${fmtSpeed(totalSpeed())}</span>${p != null ? `<span class="c-pct">${Math.floor(p * 100)}%</span>` : ''}</div>`
      + `${p != null ? `<div class="c-progress"><i style="width:${(p * 100).toFixed(1)}%"></i></div>` : ''}`;
  } else if (primary === 'music') {
    const s = activeSession();
    const art = thumbUrl(s);
    const color = S.colors.get(s.thumb) || 'var(--strong)';
    html = `<div class="compact" style="--accent:${color}"><div class="c-art"${art ? ` style="background-image:url('${art}')"` : ''}>${art ? '' : ic('music')}</div>`
      + `${islandLyricHtml(s) || `<span class="c-title"${auto()}>${esc(s.title || appName(s.aumid))}</span><span class="c-gap"></span>`}${eqHtml(false)}</div>`;
  } else {
    const np = nextPrayer();
    const fast = currentFast();
    html = fast && (S.settings.ramadan.allDay || fast.time === np.time)
      ? `<div class="compact idle" dir="rtl">${moon}<span class="c-name">${fast.name}</span><span class="c-sub">بعد</span>${countdownHtml(fast.time - Date.now())}</div>`
      : np ? `<div class="compact idle" dir="rtl">${moon}<span class="c-name">${esc(np.name)}</span><span class="c-sub" dir="ltr">${fmtTime(np.time)}</span></div>`
      : cityChosen() ? '<div class="compact idle"><span class="c-idle-dot"></span></div>'
        : `<div class="compact idle">${ic('pin', 'gold')}<span class="c-title">${tr('Choose your city')}</span></div>`;
  }
  // CPU / GPU readout after the usual content, if turned on (system.js fills in the numbers)
  const readout = typeof sysReadoutHtml === 'function' ? sysReadoutHtml() : '';
  // a red mic in front while the microphone is muted
  const mic = S.mic && S.mic.muted ? `<span class="c-mic" title="${tr('Microphone muted')}">${ic('micOff')}</span>` : '';
  // the game's FPS, when the island stays on screen over a fullscreen game (system.js fills it in)
  const fps = ui.compactFps ? '<span class="c-fps"><b data-fps-island>--</b><small>FPS</small></span>' : '';
  if (readout || mic || fps) html = `<div class="c-row">${mic}${html}${fps}${readout}</div>`;
  if (html !== ui.compactHtml) {
    ui.compactHtml = html;
    E.compactMain.innerHTML = html;
    if (typeof updateSysReadout === 'function') updateSysReadout();
    if (typeof fillIslandFps === 'function') fillIslandFps();
    fillIslandLyric();
    if (ui.mode === 'compact') setGeometry();
  }
  // a call always has the circle, and leaves the island to what you'd see without it
  renderBubble(ui.mode === 'compact' ? (S.call ? 'call' : acts[1]) : null);
}

function renderBubble(kind) {
  let html = '';
  if (kind === 'music') {
    const art = thumbUrl(activeSession());
    html = art ? `<div class="c-art" style="background-image:url('${art}')"></div>` : ic('music');
  } else if (kind === 'download') {
    html = ringHtml(overallProgress());
  } else if (kind === 'call') {
    html = callRingHtml();
  } else if (kind === 'countdown') {
    html = ic('moon');
  }
  if (html !== ui.bubbleHtml) {
    ui.bubbleHtml = html;
    E.bubble.innerHTML = html;
    fillCallTime();
  }
  E.bubble.dataset.kind = kind || '';
  if (E.bubble.classList.contains('show') !== !!html) {
    E.bubble.classList.toggle('show', !!html);
    reportRects();
  }
}

// ================================================================ expanded

function statusInfo() {
  if (ui.flash && ui.flash.until > Date.now()) return { cls: 'sound', label: ui.flash.label }; // e.g. "Volume 40%"
  if (ui.azan) return { cls: 'prayer', label: tr('Azan') };
  if (S.call) return { cls: 'call', label: tr('In a call') };
  if (activeDownloads().length) return { cls: 'downloading', label: tr('Downloading') };
  if (isPlaying()) return { cls: 'playing', label: tr('Playing') };
  if (prayerCountdownActive()) return { cls: 'prayer', label: tr('Prayer soon') };
  return { cls: '', label: tr('Idle') };
}

function renderBar() {
  const st = statusInfo();
  const tabs = [['music', 'music', tr('Music')], ['sound', 'volume', tr('Sound')], ['downloads', 'download', tr('Downloads')], ['prayer', 'moon', tr('Prayer')], ['azkar', 'book', tr('Azkar')], ['system', 'activity', tr('System')]];
  const dlDot = activeDownloads().length > 0 && ui.tab !== 'downloads';
  const html = `<div class="status-chip ${st.cls}"><span class="dot"></span>${st.label}</div>
    <nav class="tabs">${tabs.map(([id, iconName, label]) => `<button class="tab${ui.tab === id ? ' active' : ''}" data-act="tab" data-tab="${id}" title="${label}">${ic(iconName)}<span class="label">${label}</span>${id === 'downloads' && dlDot ? '<span class="badge-dot"></span>' : ''}</button>`).join('')}</nav>
    <button class="icon-btn${ui.tab === 'settings' ? ' on' : ''}" data-act="tab" data-tab="settings" title="${tr('Settings')}">${ic('settings')}</button>
    <div class="clock"><b id="clock-time"></b><span id="clock-date"></span></div>`;
  if (html !== ui.barHtml) {
    ui.barHtml = html;
    E.bar.innerHTML = html;
  }
  updateClock();
}

function updateClock() {
  const t = $('#clock-time');
  if (!t) return;
  const now = new Date();
  t.textContent = fmtTime(now.getTime());
  $('#clock-date').textContent = fmtDate(now, { weekday: 'short', month: 'short', day: 'numeric' });
}

function renderExpanded() {
  renderBar();
  for (const [k, v] of Object.entries(E.views)) v.classList.toggle('active', k === ui.tab);
  renderView(ui.tab);
  if (typeof syncSoundWatch === 'function') syncSoundWatch(); // sound.js
  if (typeof syncSystemWatch === 'function') syncSystemWatch(); // system.js
}

function renderView(tab) {
  if (tab === 'music') renderMusic();
  else if (tab === 'downloads') renderDownloads();
  else if (tab === 'prayer') renderPrayer();
  else if (tab === 'azkar') renderAzkar();
  else if (tab === 'sound') renderSound();
  else if (tab === 'system') renderSystem();
  else if (tab === 'settings') renderSettings(true);
}

// ---------------------------------------------------------------- music

function musicKey() {
  const s = activeSession();
  if (!s) return 'none';
  return [s.id, s.title, s.artist, s.status, s.thumb, S.thumbs.has(s.thumb), S.colors.get(s.thumb), s.canPrev, s.canNext, s.canSeek, s.dur > 0, lyricsViewKey(),
    (S.media.sessions || []).map((x) => x.id).join('|')].join('~');
}

function renderMusic() {
  const v = E.views.music;
  const s = activeSession();
  ui.musicKey = musicKey();
  if (!s) {
    v.innerHTML = `<div class="empty">${ic('music')}<b>${tr('Nothing playing')}</b><span>${tr('Play something in Spotify, YouTube or any media app. It shows up here, and it pauses by itself when the azan starts.')}</span></div>`;
    return;
  }
  const art = thumbUrl(s);
  const color = S.colors.get(s.thumb) || 'var(--strong)';
  const sessions = S.media.sessions || [];
  const pos = sessionPos(s);
  v.innerHTML = `<div class="music" style="--accent:${color}">
    ${art ? `<div class="m-glow" style="background-image:url('${art}')"></div>` : ''}
    <div class="m-art"${art ? ` style="background-image:url('${art}')"` : ''}>${art ? '' : ic('music')}</div>
    <div class="m-info">
      <div class="m-top">
        <div class="m-app"><span class="dot"></span>${bdi(appName(s.aumid))}${s.status !== 'playing' ? ` · ${tr('Paused')}` : ''}</div>
        ${sessions.length > 1 ? `<div class="m-sessions">${sessions.slice(0, 4).map((x) => `<button class="m-session${x.id === s.id ? ' on' : ''}" data-act="session" data-id="${esc(x.id)}">${esc(appName(x.aumid))}</button>`).join('')}</div>` : ''}
      </div>
      <div class="m-title"${auto()}>${esc(s.title || tr('Unknown title'))}</div>
      <div class="m-artist"${auto()}>${esc(s.artist || s.album || '')}</div>
      ${s.dur > 0 ? `<div class="m-progress"><span id="m-pos">${fmtDuration(pos)}</span><div class="m-bar${s.canSeek ? ' seekable' : ''}" data-act="seek"><i id="m-fill" style="width:${((pos / s.dur) * 100).toFixed(2)}%"></i></div><span id="m-left">-${fmtDuration(s.dur - pos)}</span></div>` : ''}
      <div class="m-controls">
        <button class="m-btn" data-act="media" data-cmd="prev" title="${tr('Previous')}"${s.canPrev ? '' : ' disabled'}>${ic('prev')}</button>
        <button class="m-btn big" data-act="media" data-cmd="toggle" title="${s.status === 'playing' ? tr('Pause') : tr('Play')}">${ic(s.status === 'playing' ? 'pause' : 'play')}</button>
        <button class="m-btn" data-act="media" data-cmd="next" title="${tr('Next')}"${s.canNext ? '' : ' disabled'}>${ic('next')}</button>
        ${lyricsButtonHtml()}
      </div>
    </div>
  </div>${lyricsHtml(s)}`;
  markLyric(false);
}

function updateMusicProgress() {
  const s = activeSession();
  const fill = $('#m-fill');
  if (!s || !fill || !(s.dur > 0)) return;
  const pos = sessionPos(s);
  fill.style.width = `${((pos / s.dur) * 100).toFixed(2)}%`;
  $('#m-pos').textContent = fmtDuration(pos);
  $('#m-left').textContent = `-${fmtDuration(s.dur - pos)}`;
}

function refreshMedia() {
  syncLyrics();
  renderCompact();
  if (ui.mode !== 'expanded') return;
  renderBar();
  if (ui.tab === 'music') {
    if (musicKey() !== ui.musicKey) {
      renderMusic();
      setGeometry();
    } else {
      updateMusicProgress();
    }
  } else if (ui.tab === 'sound') showGlow();
}

function extractColor(key, dataUrl) {
  if (S.colors.has(key)) return;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, 24, 24);
    const d = g.getImageData(0, 0, 24, 24).data;
    let r = 0;
    let gr = 0;
    let b = 0;
    let wsum = 0;
    for (let i = 0; i < d.length; i += 4) {
      const max = Math.max(d[i], d[i + 1], d[i + 2]);
      const min = Math.min(d[i], d[i + 1], d[i + 2]);
      const sat = max ? (max - min) / max : 0;
      const w = sat * sat * (max > 60 ? 1 : 0.1) + 0.004;
      r += d[i] * w; gr += d[i + 1] * w; b += d[i + 2] * w; wsum += w;
    }
    r /= wsum; gr /= wsum; b /= wsum;
    const m = Math.max(r, gr, b, 1);
    const k = m < 190 ? 190 / m : 1;
    S.colors.set(key, `rgb(${Math.min(255, Math.round(r * k))},${Math.min(255, Math.round(gr * k))},${Math.min(255, Math.round(b * k))})`);
    refreshMedia();
  };
  img.src = dataUrl;
}

// ---------------------------------------------------------------- downloads

// The browser hasn't named it yet
const downloadName = (d) => (d.name === 'Preparing download...' ? tr('Preparing download...') : d.name);

function renderDownloads() {
  const v = E.views.downloads;
  if (!v.dataset.ready) {
    v.innerHTML = `
      <div class="dl-head"><div class="dl-summary" id="dl-summary"></div>
        <div class="actions"><button class="btn small ghost" data-act="dl-clear" id="dl-clear">${tr('Clear finished')}</button>
        <button class="btn small" data-act="dl-folder">${ic('folder')}${tr('Open folder')}</button></div></div>
      <form class="dl-add" id="dl-form" autocomplete="off">${ic('link')}<input id="dl-url" type="text" placeholder="${tr('Paste a link to download...')}" spellcheck="false" />
        <button class="btn primary small" type="submit">${tr('Download')} ${ic('arrowDown')}</button></form>
      <div class="dl-error" id="dl-error" hidden></div>
      <div class="dl-list" id="dl-list"></div>`;
    v.dataset.ready = '1';
    $('#dl-form').addEventListener('submit', onDownloadSubmit);
  }
  const act = activeDownloads();
  const summary = act.length
    ? `<b>${tr('{n} downloading', { n: act.length })}</b> · ${fmtSpeed(totalSpeed())}`
    : S.downloads.length ? tr('{n} finished', { n: S.downloads.filter((d) => d.status === 'completed').length }) : tr('Downloads');
  $('#dl-summary').innerHTML = summary;
  $('#dl-clear').hidden = !S.downloads.some((d) => ['completed', 'failed', 'canceled'].includes(d.status));
  const err = $('#dl-error');
  err.hidden = !ui.dlError;
  err.textContent = ui.dlError || '';
  renderDownloadList();
}

function dlButton(op, iconName, title) {
  return `<button class="icon-btn" data-act="dl" data-op="${op}" title="${title}">${ic(iconName)}</button>`;
}

function dlParts(d) {
  const p = d.size > 0 ? clamp(d.received / d.size, 0, 1) : null;
  const sizeTxt = d.size > 0 ? tr('{a} of {b}', { a: fmtBytes(d.received), b: fmtBytes(d.size) }) : fmtBytes(d.received);
  let bar = '';
  let meta = '';
  let actions = '';
  let width = p != null ? p * 100 : 0;
  switch (d.status) {
    case 'downloading':
      bar = p == null ? 'indeterminate' : '';
      meta = [sizeTxt, d.speed > 0 ? fmtSpeed(d.speed) : null, d.eta != null && Number.isFinite(d.eta) ? tr('{time} left', { time: fmtDuration(d.eta) }) : null].filter(Boolean).join(' · ');
      if (d.kind === 'browser') meta += ` <span class="tag">· ${tr('in {browser}', { browser: esc(d.browser || tr('browser')) })}</span>`;
      else if (d.connections > 1) meta += ` <span class="tag">· ${tr('{n} connections', { n: d.connections })}</span>`;
      actions = d.kind === 'direct' ? dlButton('pause', 'pause', tr('Pause')) + dlButton('cancel', 'x', tr('Cancel')) : '';
      break;
    case 'merging':
      bar = 'indeterminate';
      meta = tr('Finishing...');
      break;
    case 'queued':
      bar = 'paused';
      meta = tr('Waiting for a free slot...');
      actions = dlButton('cancel', 'x', tr('Cancel'));
      break;
    case 'paused':
      bar = 'paused';
      meta = `${tr('Paused')} · ${sizeTxt}`;
      actions = dlButton('resume', 'play', tr('Resume')) + dlButton('cancel', 'x', tr('Cancel'));
      break;
    case 'stalled':
      bar = 'paused';
      meta = `${sizeTxt} · ${tr('paused in {browser}', { browser: esc(d.browser || tr('browser')) })}`;
      break;
    case 'failed':
      bar = 'failed';
      meta = `<span class="err">${esc(d.error ? trError(d.error) : tr('Download failed'))}</span>`;
      actions = dlButton('retry', 'retry', tr('Try again')) + dlButton('remove', 'x', tr('Remove'));
      break;
    case 'canceled':
      bar = 'failed';
      width = 0;
      meta = tr('Canceled');
      actions = dlButton('retry', 'retry', tr('Start again')) + dlButton('remove', 'x', tr('Remove'));
      break;
    case 'completed':
      bar = 'done';
      width = 100;
      meta = `${fmtBytes(d.size)} · ${tr('Done')}${d.kind === 'browser' ? ` · ${bdi(d.browser || tr('browser'))}` : ''}`;
      actions = dlButton('open', 'external', tr('Open')) + dlButton('show', 'folder', tr('Show in folder')) + dlButton('remove', 'x', tr('Remove from list'));
      break;
    default:
      meta = esc(d.status);
  }
  return { bar, meta, actions, width };
}

function renderDownloadList() {
  const list = $('#dl-list');
  if (!list) return;
  if (!S.downloads.length) {
    if (list.dataset.empty !== '1') {
      list.dataset.empty = '1';
      list.innerHTML = `<div class="empty" style="min-height:120px">${ic('download')}<b>${tr('No downloads yet')}</b><span>${tr('Paste a link above. Copy a file link anywhere and the island offers to download it. Downloads from Chrome, Edge and Firefox show up here too.')}</span></div>`;
    }
    return;
  }
  if (list.dataset.empty === '1') { list.innerHTML = ''; list.dataset.empty = ''; }
  const existing = new Map([...list.children].map((el) => [el.dataset.id, el]));
  let prev = null;
  for (const d of S.downloads) {
    const parts = dlParts(d);
    const shape = [d.status, d.name, parts.actions, parts.bar].join('|');
    let el = existing.get(d.id);
    if (!el || el.dataset.shape !== shape) {
      const k = fileKind(d.name);
      const fresh = document.createElement('div');
      fresh.className = `dl-item${d.status === 'failed' ? ' failed' : ''}`;
      fresh.dataset.id = d.id;
      fresh.dataset.shape = shape;
      fresh.innerHTML = `<div class="ftile" style="--tile:${k.tile}">${esc(k.label)}</div>
        <div class="dl-main"><div class="dl-name"${auto()} title="${esc(d.name)}">${esc(downloadName(d))}</div>
        <div class="dl-bar ${parts.bar}"><i style="width:${parts.width.toFixed(1)}%"></i></div>
        <div class="dl-meta">${parts.meta}</div></div>
        <div class="dl-actions">${parts.actions}</div>`;
      if (el) el.replaceWith(fresh);
      el = fresh;
    } else {
      el.querySelector('.dl-bar > i').style.width = `${parts.width.toFixed(1)}%`;
      const meta = el.querySelector('.dl-meta');
      if (meta.innerHTML !== parts.meta) meta.innerHTML = parts.meta;
    }
    existing.delete(d.id);
    const want = prev ? prev.nextSibling : list.firstChild;
    if (want !== el) list.insertBefore(el, want);
    prev = el;
  }
  for (const el of existing.values()) el.remove();
}

async function onDownloadSubmit(e) {
  e.preventDefault();
  const input = $('#dl-url');
  const url = input.value.trim();
  if (!url) return;
  const r = await api.downloads.add(url);
  ui.dlError = r.ok ? '' : trError(r.error);
  if (r.ok) input.value = '';
  renderDownloads();
  setGeometry();
}

function refreshDownloads() {
  renderCompact();
  if (ui.mode !== 'expanded') return;
  renderBar();
  if (ui.tab === 'downloads') {
    renderDownloads();
    setGeometry();
  }
}

// ---------------------------------------------------------------- prayer

function renderPrayer() {
  const v = E.views.prayer;
  const p = S.prayer;
  if (!p) {
    v.innerHTML = `<div class="empty">${ic('moon')}<b>${tr('Calculating prayer times...')}</b></div>`;
    return;
  }
  if (!cityChosen()) {
    v.innerHTML = `<div class="empty">${ic('pin')}<b>${tr('Where are you?')}</b><span>${tr('Prayer times and the azan start once you choose your city.')}</span><button class="btn gold" data-act="choose-city">${tr('Choose your city')}</button></div>`;
    return;
  }
  const now = Date.now();
  const np = nextPrayer();
  const az = S.settings.azan;
  const fast = currentFast();
  ui.prayerKey = prayerKey(np, fast);
  const rows = p.list.map((x) => {
    const cls = ['p-row', x.key === 'sunrise' ? 'sun' : '', x.key === np.key && x.time === np.time ? 'next' : '', x.time <= now ? 'past' : ''].filter(Boolean).join(' ');
    const off = x.azan && (!az.enabled || !az.prayers[x.key]) ? ic('bellOff') : '';
    return `<div class="${cls}"><span class="t">${fmtTime(x.time)}</span><span class="n" dir="rtl">${esc(x.name)}${off}</span></div>`;
  }).join('');
  v.innerHTML = `<div class="prayer">
    ${fast ? `<div class="p-fast" dir="rtl">${ic('moon')}<span class="f-name">${fast.name} بعد</span><div class="f-bar"><i id="f-bar"></i></div><b class="f-count" id="f-count" dir="ltr"></b></div>` : ''}
    <div>
      <div class="p-list">${rows}</div>
      <div class="p-foot">${ic('pin')}<button data-act="tab" data-tab="settings" title="${tr('Change location')}">${esc(cityName())} · ${esc(isAr() ? p.method.ar : p.method.name)}</button></div>
    </div>
    <div class="p-card">
      <div class="crescent"><svg viewBox="0 0 100 100"><path fill="currentColor" d="M64 8a44 44 0 1 0 0 84a36 36 0 1 1 0-84z"/></svg></div>
      <div class="label">الصلاة القادمة</div>
      <div class="name">${esc(np.name)}</div>
      <div class="count" id="p-count">${fmtCountdown(np.time - now)}</div>
      <div class="at">${np.tomorrow ? 'غدًا' : 'اليوم'} <span dir="ltr">${fmtTime(np.time)}</span></div>
      <div class="bottom">
        <div class="hijri">${p.hijri ? esc(p.hijri.text) : ''}</div>
        <button class="bell-pill${az.enabled ? '' : ' off'}" data-act="toggle-azan" title="${tr('Azan alerts on/off')}">${ic(az.enabled ? 'bell' : 'bellOff')}التنبيهات</button>
      </div>
    </div>
  </div>`;
  updateFast(fast);
}

const prayerKey = (np, fast) => [np.key, np.time, S.prayer.computedAt, fast && fast.time].join('-');

function updateFast(fast) {
  if (!fast || !$('#f-count')) return;
  $('#f-count').textContent = fmtCountdown(fast.time - Date.now());
  $('#f-bar').style.width = `${(clamp((Date.now() - fast.from) / (fast.time - fast.from), 0, 1) * 100).toFixed(1)}%`;
}

function updatePrayerCountdown() {
  const np = nextPrayer();
  if (!np) return;
  const fast = currentFast();
  if (prayerKey(np, fast) !== ui.prayerKey) {
    renderPrayer();
    setGeometry(); // the Ramadan bar comes and goes
    return;
  }
  const el = $('#p-count');
  if (el) el.textContent = fmtCountdown(np.time - Date.now());
  updateFast(fast);
}

// ---------------------------------------------------------------- azkar

const TASBIH = [['سبحان الله', 33], ['الحمد لله', 33], ['الله أكبر', 34]];

function reminderRef(item) {
  if (!item) return '';
  if (item.type === 'ayah') return `${esc(item.surahName)} ${arNum(item.from)}${item.to > item.from ? `–${arNum(item.to)}` : ''}`;
  return [item.note, item.source].filter(Boolean).map(esc).join(' · ');
}

function ayahHtml(item) {
  const many = item.verses.length > 1;
  const body = item.verses.map((v) => `${esc(v.text)}${many ? `<span class="ayah-no">${arNum(v.n)}</span>` : ''}`).join(' ');
  return `<span class="orn">﴿</span>${body}<span class="orn">﴾</span>`;
}

const badgeFor = (type) => ({ ayah: ['آية', 'moon'], dhikr: ['ذكر', 'sparkle'], dua: ['دعاء', 'hand'] })[type] || ['ذكر', 'sparkle'];

function renderAzkar() {
  const v = E.views.azkar;
  if (!ui.zItem) {
    api.reminder.pick().then((item) => {
      if (!item) return;
      ui.zItem = item;
      if (ui.mode === 'expanded' && ui.tab === 'azkar') { renderAzkar(); setGeometry(); }
    });
  }
  const item = ui.zItem;
  const t = ui.tasbih;
  const [label, target] = TASBIH[t.phase];
  const r = 56;
  const c = 2 * Math.PI * r;
  const [badge, badgeIcon] = badgeFor(item ? item.type : 'dhikr');
  const len = item ? (item.type === 'ayah' ? item.verses.map((x) => x.text).join(' ') : item.text).length : 0;
  const size = len > 260 ? 16 : len > 190 ? 18 : len > 120 ? 20 : 23;
  v.innerHTML = `<div class="azkar">
    <div class="z-card">
      <div class="z-top">
        <span class="badge small">${ic(badgeIcon)}${badge}</span>
        <div style="display:flex;gap:4px">
          <button class="btn small ghost" data-act="z-next">${ic('refresh')}${tr('Another')}</button>
          <button class="btn small gold" data-act="z-popup" title="${tr('Show it as a pop-up')}">${ic('sparkle')}${tr('Pop up')}</button>
        </div>
      </div>
      <div class="z-text" style="font-size:${size}px">${item ? (item.type === 'ayah' ? ayahHtml(item) : esc(item.text)) : ''}</div>
      <div class="z-ref">${reminderRef(item)}</div>
    </div>
    <div class="tasbih">
      <button class="t-ring" data-act="tasbih" title="${tr('Tap to count')}">
        <svg viewBox="0 0 124 124"><circle class="track" cx="62" cy="62" r="${r}"/><circle class="fill" id="t-fill" cx="62" cy="62" r="${r}" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - t.count / target)).toFixed(2)}"/></svg>
        <div class="t-inner"><div class="t-count" id="t-count">${t.count}</div><div class="t-of">${tr('of {n}', { n: target })}</div></div>
      </button>
      <div class="t-label">${label}</div>
      <button class="t-reset" data-act="tasbih-reset">${tr('Reset')}</button>
    </div>
    <div class="z-foot">
      <div class="left">${switchHtml('azkar.enabled')}<span>${tr('Pop up every')}</span>${segHtml('azkar.intervalMinutes', [[1, mins(1)], [5, mins(5)], [15, mins(15)], [30, mins(30)], [60, tr('1h')]])}</div>
      <button class="btn small ghost" data-act="z-snooze">${ic('bellOff')}${tr('Pause for 1 hour')}</button>
    </div>
  </div>`;
}

function tasbihTap() {
  const t = ui.tasbih;
  const target = TASBIH[t.phase][1];
  t.count += 1;
  if (t.count >= target) {
    t.phase = (t.phase + 1) % TASBIH.length;
    t.count = 0;
    playChime(0.25, [880, 1320]);
    renderAzkar();
    return;
  }
  const r = 56;
  const c = 2 * Math.PI * r;
  $('#t-count').textContent = t.count;
  $('#t-fill').setAttribute('stroke-dashoffset', (c * (1 - t.count / target)).toFixed(2));
}

// ---------------------------------------------------------------- settings controls

function switchHtml(p) {
  return `<button class="switch" role="switch" aria-checked="${!!getPath(S.settings, p)}" data-act="set-toggle" data-path="${p}"></button>`;
}

function segHtml(p, options) {
  const val = getPath(S.settings, p);
  return `<div class="seg">${options.map(([v, label]) => `<button class="${String(val) === String(v) ? 'on' : ''}" data-act="set-value" data-path="${p}" data-value="${esc(v)}" data-type="${typeof v}">${esc(label)}</button>`).join('')}</div>`;
}

const FORMATS = {
  days: (v) => {
    if (v === 0) return tr('None');
    const n = Math.abs(v);
    if (isAr()) return `${v > 0 ? '+' : '−'} ${n === 1 ? 'يوم' : n === 2 ? 'يومان' : `${n} أيام`}`;
    return `${v > 0 ? '+' : ''}${v} day${n === 1 ? '' : 's'}`;
  },
  min: (v) => tr('{n} min', { n: `${v > 0 ? '+' : ''}${v}` }),
  plain: (v) => String(v),
};

function stepperHtml(p, min, max, fmt = 'plain') {
  return `<div class="stepper"><button data-act="step" data-path="${p}" data-delta="-1" data-min="${min}" data-max="${max}" title="${tr('Less')}">${ic('minus')}</button>`
    + `<output data-path="${p}" data-fmt="${fmt}">${FORMATS[fmt](getPath(S.settings, p))}</output>`
    + `<button data-act="step" data-path="${p}" data-delta="1" data-min="${min}" data-max="${max}" title="${tr('More')}">${ic('plus')}</button></div>`;
}

const THEME_NAMES = {
  auto: () => tr('Automatic'), black: () => tr('Black'), graphite: () => tr('Graphite'), navy: () => tr('Night blue'), emerald: () => tr('Emerald'), plum: () => tr('Plum'), glass: () => tr('Glass (see-through)'), light: () => tr('Light'),
};
const COLOR_NAMES = {
  gold: () => tr('Gold'), green: () => tr('Green'), blue: () => tr('Blue'), purple: () => tr('Purple'), pink: () => tr('Pink'), orange: () => tr('Orange'),
};

const PET_NAMES = {
  off: () => tr('None'), mishmish: () => tr('Mishmish'), kiwi: () => tr('Kiwi'), fanak: () => tr('Fanak'), qamar: () => tr('Qamar'), dino: () => tr('Dino'), batriq: () => tr('Batriq'), robo: () => tr('Robo'),
};

// Small previews to pick from. data-theme and data-hl give each one the colors it stands for.
function swatchesHtml(p, names, label, look) {
  const val = getPath(S.settings, p);
  return `<div class="swatches" role="radiogroup" aria-label="${label}">${Object.entries(names).map(([v, name]) => {
    const { attrs = '', cls = '', html = '' } = look(v);
    return `<button class="swatch${cls}${v === val ? ' on' : ''}" role="radio" aria-checked="${v === val}" title="${name()}" aria-label="${name()}" data-act="set-value" data-path="${p}" data-value="${v}" data-type="string" ${attrs}>${html}</button>`;
  }).join('')}</div>`;
}
const themeSwatch = (v) => (v === 'auto'
  ? { cls: ' auto', html: '<i data-theme="black"></i><i data-theme="light"></i>' }
  : { attrs: `data-theme="${v}" data-hl="${S.settings.general.color}"`, html: '<i></i><b></b>' });
const colorSwatch = (v) => ({ cls: ' color', attrs: `data-hl="${v}"` });
const petSwatch = (v) => ({ cls: ' pet', html: v === 'off' ? ic('x') : PET.face(v) });

function chipHtml(p, label, ar = false) {
  return `<button class="chip${ar ? ' ar' : ''}${getPath(S.settings, p) ? ' on' : ''}" data-act="set-toggle" data-path="${p}">${esc(label)}</button>`;
}

function rangeHtml(p, min, max, step) {
  const v = getPath(S.settings, p);
  return `<input class="range" type="range" min="${min}" max="${max}" step="${step}" value="${v}" data-path="${p}" style="--p:${((v - min) / (max - min)) * 100}%" />`;
}

function row(label, desc, control) {
  return `<div class="s-row"><div class="s-label"><b>${label}</b>${desc ? `<span>${desc}</span>` : ''}</div><div class="s-ctrl">${control}</div></div>`;
}

function section(title, iconName, rows, note = '') {
  return `<div class="s-section"><div class="s-title">${ic(iconName)}${title}</div><div class="s-group">${rows}</div>${note ? `<div class="s-note">${note}</div>` : ''}</div>`;
}

function settingsStructureKey() {
  const s = S.settings;
  return [s.lyrics.enabled, s.calls.enabled, s.general.theme, s.general.color, s.general.pet, S.prayer && S.prayer.ramadanStart, s.location.cityId === 'custom', s.azan.voice === 'custom', s.azan.fajrVoice === 'custom', ui.showAdjust, s.azan.customFile, s.azan.fajrCustomFile, s.downloads.folder, ui.sheet && ui.sheet.id, !!s.general.islandOffset, s.general.lockPosition, s.general.hideInFullscreen, S.fps && S.fps.available, S.fps && S.fps.requested, ui.update && JSON.stringify(ui.update), S.mic && S.mic.muted, S.mic && S.mic.ok, S.mic && S.mic.shortcutOk, s.mic.shortcut, ui.recShortcut, ui.recPreview, ui.recError].join('|');
}

function renderSettings(force = false) {
  const v = E.views.settings;
  const key = settingsStructureKey();
  if (!force && key === ui.settingsKey) {
    syncSettings();
    return;
  }
  ui.settingsKey = key;
  const s = S.settings;
  const scroller = v.querySelector('.settings');
  const scroll = scroller ? scroller.scrollTop : 0;
  const found = S.meta.methods.find((m) => m.id === s.prayer.method);
  const method = found ? (isAr() ? found.ar : found.name) : s.prayer.method;
  const voices = S.meta.voices.map((x, i) => [x.id, tr('Voice {n}', { n: i + 1 })]);
  const fileName = (f) => (f ? f.split(/[\\/]/).pop() : '');
  const NAMES = S.meta.names.ar;

  const language = section('Language · اللغة', 'globe', row('Language · اللغة', tr('Automatic uses the language of Windows'),
    segHtml('general.language', [['auto', tr('Automatic')], ['en', 'English'], ['ar', 'العربية']])));

  const appearance = section(tr('Appearance'), 'palette', [
    row(tr('Theme'), s.general.theme === 'auto' ? tr('Light when Windows is light, black when it is dark') : THEME_NAMES[s.general.theme](),
      swatchesHtml('general.theme', THEME_NAMES, tr('Theme'), themeSwatch)),
    row(tr('Color'), COLOR_NAMES[s.general.color](), swatchesHtml('general.color', COLOR_NAMES, tr('Color'), colorSwatch)),
    s.general.theme === 'glass' ? row(tr('Transparency'), tr('More shows more of what is behind the island, but is harder to read'), rangeHtml('general.transparency', 10, 70, 5)) : '',
    row(tr('Island pet'), s.general.pet === 'off' ? tr('Sleeps on the island, dances to your music and runs when your PC works hard') : PET_NAMES[s.general.pet](),
      swatchesHtml('general.pet', PET_NAMES, tr('Island pet'), petSwatch)),
  ].join(''));

  const location = section(tr('Location & prayer times'), 'pin', [
    row(tr('City'), `${s.location.ar && !isAr() ? `<bdi>${esc(s.location.ar)}</bdi> · ` : ''}<span dir="ltr">${s.location.lat.toFixed(4)}, ${s.location.lon.toFixed(4)}</span>`,
      `<button class="select-btn" data-act="sheet" data-sheet="city"><span>${esc(cityName())}</span>${ic('chevronDown')}</button>
       <button class="btn small" data-act="detect-location" id="detect-btn">${ic('locate')}${tr('Detect')}</button>`),
    s.location.cityId === 'custom' ? row(tr('Coordinates'), tr('Latitude and longitude in degrees'),
      `<input class="text-in" type="text" data-coord="lat" value="${s.location.lat}" /><input class="text-in" type="text" data-coord="lon" value="${s.location.lon}" />`) : '',
    row(tr('Calculation method'), tr('Picked automatically from your city; change it if your mosque differs'),
      `<button class="select-btn" data-act="sheet" data-sheet="method"><span>${esc(method)}</span>${ic('chevronDown')}</button>`),
    row(tr('Asr time'), tr('Hanafi starts Asr later'), segHtml('prayer.asr', [['Standard', tr('Standard')], ['Hanafi', tr('Hanafi')]])),
    row(tr('Hijri date'), tr('Shift it if your country sighted the moon a day earlier or later'), stepperHtml('prayer.hijriOffset', -3, 3, 'days')),
    row(tr('Time format'), '', segHtml('general.timeFormat', [['12h', tr('12-hour')], ['24h', tr('24-hour')]])),
    row(tr('Fine-tune times'), tr('Add or remove minutes to match your local mosque'), `<button class="btn small" data-act="toggle-adjust">${ui.showAdjust ? tr('Hide') : tr('Adjust')}</button>`),
    ui.showAdjust ? `<div class="adjust-grid">${['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map((k) => `<div class="cell"><span class="ar">${NAMES[k]}</span>${stepperHtml(`prayer.adjust.${k}`, -30, 30, 'min')}</div>`).join('')}</div>` : '',
  ].join(''));

  const azan = section(tr('Azan'), 'bell', [
    row(tr('Azan alerts'), tr('Play the azan and show it on the island at prayer time'), switchHtml('azan.enabled')),
    row(tr('Voice'), s.azan.voice === 'custom' ? bdi(fileName(s.azan.customFile)) : tr('Choose a recording, or your own file'),
      `${segHtml('azan.voice', [...voices, ['custom', tr('My file...')]])}<button class="icon-btn" data-act="preview" data-kind="main" title="${tr('Listen')}">${ic(ui.preview && ui.preview.kind === 'main' ? 'stop' : 'play')}</button>`),
    row(tr('Fajr voice'), s.azan.fajrVoice === 'custom' ? bdi(fileName(s.azan.fajrCustomFile)) : tr('Many people prefer a different azan for Fajr'),
      `${segHtml('azan.fajrVoice', [['same', tr('Same')], ...voices, ['custom', tr('My file...')]])}<button class="icon-btn" data-act="preview" data-kind="fajr" title="${tr('Listen')}">${ic(ui.preview && ui.preview.kind === 'fajr' ? 'stop' : 'play')}</button>`),
    row(tr('Length'), tr('Short plays the first 30 seconds'), segHtml('azan.mode', [['full', tr('Full')], ['short', tr('Short')], ['tone', tr('Chime')], ['silent', tr('Silent')]])),
    row(tr('Volume'), '', rangeHtml('azan.volume', 0, 1, 0.05)),
    row(tr('Heads-up before azan'), tr('A reminder and countdown before each prayer'), segHtml('azan.preAlertMinutes', [[0, tr('Off')], [5, mins(5)], [10, mins(10)], [15, mins(15)], [20, mins(20)], [30, mins(30)]])),
    row(tr('Prayers'), tr('Turn the azan on or off per prayer'), `<div class="chips">${['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].map((k) => chipHtml(`azan.prayers.${k}`, NAMES[k], true)).join('')}</div>`),
    row(tr('Pause music at azan'), tr('Pauses Spotify, YouTube and other media apps'), switchHtml('azan.pauseMedia')),
    row(tr('Mute other apps too'), tr('For apps that cannot be paused (games, some players); unmuted when the azan ends'), switchHtml('azan.muteOthers')),
    row(tr('Resume music afterwards'), tr('Off by default, so you can go and pray'), switchHtml('azan.resumeAfter')),
    row(tr('Dua after azan'), tr('Shows the dua after the azan finishes'), switchHtml('azan.duaAfter')),
    row(tr('Try it'), tr('Plays the azan now with these settings'), `<button class="btn small gold" data-act="test-azan">${ic('play')}${tr('Test azan')}</button>`),
  ].join(''));

  const start = S.prayer && S.prayer.ramadanStart;
  const longDate = (ms) => fmtDate(ms, { weekday: 'long', month: 'long', day: 'numeric' });
  const ramadan = section(tr('Ramadan'), 'moon', [
    row(tr('Ramadan mode'), tr('Counts down to iftar and to the end of suhoor. It turns on by itself in Ramadan'), switchHtml('ramadan.enabled')),
    row(tr('Countdown all day'), tr('On the closed island. When off, it shows once Maghrib or Fajr is the next prayer'), switchHtml('ramadan.allDay')),
    row(tr('Suhoor reminder'), tr('A pop-up before Fajr, when suhoor ends'), segHtml('ramadan.suhoorMinutes', [[0, tr('Off')], [30, mins(30)], [45, mins(45)], [60, tr('1h')], [90, tr('1.5h')]])),
  ].join(''), !start ? ''
    : start <= Date.now() ? tr("In Hilal's calendar, Ramadan started on {date}. If your country starts a day earlier or later, change <b>Hijri date</b> above.", { date: longDate(start) })
      : tr("In Hilal's calendar, Ramadan starts on {date}. If your country starts a day earlier or later, change <b>Hijri date</b> above.", { date: longDate(start) }));

  const azkar = section(tr('Ayat & azkar'), 'book', [
    row(tr('Pop-up reminders'), tr('A verse, dhikr or dua appears on the island now and then'), switchHtml('azkar.enabled')),
    row(tr('Every'), '', segHtml('azkar.intervalMinutes', [[1, mins(1)], [2, mins(2)], [5, mins(5)], [10, mins(10)], [15, mins(15)], [30, mins(30)], [60, tr('1h')]])),
    row(tr('Stays on screen for'), tr('Hover over it to keep it open while you read'), segHtml('azkar.durationSeconds', [[10, secs(10)], [15, secs(15)], [20, secs(20)], [30, secs(30)], [45, secs(45)], [60, secs(60)]])),
    row(tr('Show'), '', `<div class="chips">${chipHtml('azkar.ayah', 'آيات', true)}${chipHtml('azkar.dhikr', 'أذكار', true)}${chipHtml('azkar.dua', 'أدعية', true)}</div>`),
    row(tr('Quiet in fullscreen'), tr('No pop-ups while you watch or play in fullscreen'), switchHtml('azkar.quietInFullscreen')),
    row(tr('Show one now'), '', `<button class="btn small gold" data-act="z-popup">${ic('sparkle')}${tr('Show')}</button>`),
  ].join(''), tr('Quran text: Tanzil Uthmani (verbatim). Azkar from the authentic Sunnah collections.'));

  const downloads = section(tr('Downloads'), 'download', [
    row(tr('Save to'), `<span class="path" title="${esc(s.downloads.folder)}">${esc(s.downloads.folder)}</span>`, `<button class="btn small" data-act="pick-folder">${ic('folder')}${tr('Change')}</button>`),
    row(tr('Connections per file'), tr('More connections are usually faster'), stepperHtml('downloads.connections', 1, 16)),
    row(tr('Downloads at once'), '', stepperHtml('downloads.maxActive', 1, 6)),
    row(tr('Show browser downloads'), tr('Chrome, Edge and Firefox downloads appear on the island'), switchHtml('downloads.watchBrowser')),
    row(tr('Offer to download copied links'), tr('Copy a link to a file and the island asks to download it'), switchHtml('downloads.clipboard')),
  ].join(''));

  const sound = section(tr('Sound & display'), 'volume', [
    row(tr('Volume pop-up'), tr('The island shows the volume when you press the volume keys, instead of the Windows pop-up'), switchHtml('general.volumeHud')),
    row(tr('Scroll to change the volume'), tr('Scroll on the island; hold Shift to change the screen brightness'), switchHtml('general.scrollVolume')),
  ].join(''));

  const lyrics = section(tr('Lyrics'), 'lyrics', [
    row(tr('Show lyrics'), tr('Hilal finds them by sending the name of the song and the artist to lrclib.net, a free lyrics site'), switchHtml('lyrics.enabled')),
    ...(s.lyrics.enabled ? [
      row(tr('On the small island'), tr('The line being sung, in place of the title'), switchHtml('lyrics.island')),
      row(tr('Browsers and other apps too'), tr('For songs on YouTube. It also sends the titles of videos and other things you play there'), switchHtml('lyrics.otherApps')),
    ] : []),
  ].join(''));

  const calls = section(tr('Calls'), 'phone', [
    row(tr('Show calls on the island'), tr('Discord, Teams, Zoom and others: the time, mute and volume. Hilal only sees which app uses the microphone'), switchHtml('calls.enabled')),
    ...(s.calls.enabled ? [row(tr('Quieter music in calls'), tr('Lowers the app that plays, and gives its volume back after'), switchHtml('calls.quietMusic'))] : []),
  ].join(''));

  const fps = S.fps || {};
  const keyboard = section(tr('Keyboard'), 'keyboard', [
    row(tr('Typing language'), tr('A short pop-up when you switch language, like Arabic and English'), switchHtml('keyboard.language')),
    row(tr('Caps Lock'), tr('A short pop-up when Caps Lock turns on or off'), switchHtml('keyboard.capsLock')),
  ].join(''));

  const mic = S.mic || {};
  const microphone = section(tr('Microphone'), 'mic', [
    row(tr('Mute shortcut'), typeof shortcutHelp === 'function' ? shortcutHelp(mic) : '', typeof shortcutControlHtml === 'function' ? shortcutControlHtml() : ''),
    row(tr('Microphone'), mic.ok ? bdi(mic.device || tr('Default microphone')) : tr('No microphone found'),
      mic.ok ? `<button class="btn small${mic.muted ? ' danger' : ''}" data-act="mic-toggle">${ic(mic.muted ? 'micOff' : 'mic')}${mic.muted ? tr('Unmute') : tr('Mute')}</button>` : ''),
    row(tr('Sound when it changes'), tr('A short tone for muted and unmuted'), switchHtml('mic.sound')),
    row(tr('Show over games while muted'), tr('A small red mic in the corner of fullscreen games'), switchHtml('mic.overlay')),
  ].join(''));

  const bluetooth = section(tr('Bluetooth devices'), 'bluetooth', [
    row(tr('Show when a device connects'), tr('Your headphones or controller and their battery, for a few seconds'), switchHtml('devices.connectPopup')),
    row(tr('Warn when a battery is low'), tr('Once at 20% and again at 10%'), switchHtml('devices.lowBattery')),
  ].join(''));

  const system = section(tr('System'), 'activity', [
    row(tr('Show on the island'), tr('CPU use and GPU temperature (or memory) next to what the island shows'), switchHtml('system.islandReadout')),
    fps.available === true
      ? row(tr('FPS in games'), tr('Where the FPS shows while a fullscreen game is in front: a corner, or inside the island'), segHtml('system.fpsInGames', [['off', tr('Off')], ['island', tr('In the island')], ['top-left', tr('Top left')], ['top-right', tr('Top right')]]))
      : row(tr('FPS counter'), typeof fpsHelp === 'function' ? fpsHelp(fps) : '', fps.requested && fps.reason === 'permission' ? '' : `<button class="btn small" data-act="fps-allow">${tr('Allow')}</button>`),
  ].join(''));

  const general = section(tr('General'), 'settings', [
    S.meta.store
      ? row(tr('Start with Windows'), tr('Turn it on or off in Task Manager → Startup apps'), '')
      : row(tr('Start with Windows'), '', switchHtml('general.launchAtStartup')),
    row(tr('Hide in fullscreen apps'), tr('Gets out of the way of games and videos (the azan still shows)'), switchHtml('general.hideInFullscreen')),
    row(tr('Position'), s.general.lockPosition ? tr('Locked. Turn off Lock position to move it') : tr('Drag the island up or down, or set it here'),
      `${rangeHtml('general.islandOffset', 0, Math.max(40, (window.screen.availHeight || 1040) - 540), 1).replace('<input', s.general.lockPosition ? '<input disabled' : '<input')}<button class="btn small" data-act="reset-position"${s.general.islandOffset && !s.general.lockPosition ? '' : ' disabled'}>${tr('Reset')}</button>`),
    row(tr('Lock position'), tr("Keeps the island where it is, so it can't be dragged by accident"), switchHtml('general.lockPosition')),
    row(tr('Hide the island'), tr('Bring it back from the tray icon'), `<button class="btn small" data-act="hide-island">${ic('eyeOff')}${tr('Hide')}</button>`),
    ...(S.meta.store ? [row(tr('Updates'), tr('The Microsoft Store keeps Hilal up to date'), '')] : [
      row(tr('Updates'), updateText(), updateButton()),
      row(tr('Check for updates automatically'), tr('Once a day, Hilal asks GitHub if there is a new version (nothing else is sent)'), switchHtml('general.checkUpdates')),
    ]),
    row(tr('Quit'), tr('Hilal {v}', { v: esc(S.meta.version) }), `<button class="btn small danger" data-act="quit">${ic('power')}${tr('Quit')}</button>`),
  ].join(''));

  v.innerHTML = `<div class="settings">${language}${appearance}${location}${azan}${ramadan}${azkar}${downloads}${sound}${lyrics}${calls}${microphone}${keyboard}${system}${bluetooth}${general}</div>${ui.sheet ? sheetHtml() : ''}`;
  const sc = v.querySelector('.settings');
  sc.scrollTop = scroll;
  if (ui.sheet) {
    const inp = v.querySelector('.sheet input');
    if (inp) inp.value = ui.sheet.query || '';
  }
}

function syncSettings() {
  const root = E.views.settings;
  for (const scope of [root, E.views.azkar]) {
    scope.querySelectorAll('[data-path]').forEach((el) => {
      const val = getPath(S.settings, el.dataset.path);
      if (el.classList.contains('switch')) el.setAttribute('aria-checked', String(!!val));
      else if (el.dataset.act === 'set-toggle') el.classList.toggle('on', !!val);
      else if (el.dataset.act === 'set-value') el.classList.toggle('on', String(val) === el.dataset.value);
      else if (el.tagName === 'OUTPUT') el.textContent = FORMATS[el.dataset.fmt || 'plain'](val);
      else if (el.type === 'range' && document.activeElement !== el) {
        el.value = val;
        el.style.setProperty('--p', `${((val - el.min) / (el.max - el.min)) * 100}%`);
      }
    });
  }
}

function sheetHtml() {
  const sh = ui.sheet;
  if (sh.id === 'city') {
    const first = !cityChosen();
    const note = sh.error || (first ? tr('Prayer times and the azan start once you choose.') : '');
    return `<div class="sheet"><div class="sheet-head"><b>${first ? tr('Choose your city') : tr('City')}</b><label class="search">${ic('search')}<input type="text" id="sheet-q" placeholder="${tr('Search cities (English or Arabic)')}" spellcheck="false" /></label>
      ${first ? `<button class="btn small" data-act="detect-location">${ic('locate')}${tr('Detect')}</button>` : ''}
      <button class="icon-btn" data-act="sheet-close" title="${tr('Close')}">${ic('x')}</button></div>${note ? `<div class="sheet-note${sh.error ? ' bad' : ''}">${esc(note)}</div>` : ''}<div class="sheet-list" id="sheet-list">${cityOptions(sh.query)}</div></div>`;
  }
  const opts = S.meta.methods.map((m) => `<button class="opt${m.id === S.settings.prayer.method ? ' on' : ''}" data-act="pick-method" data-id="${m.id}">${namePair(m, '')}</button>`).join('');
  return `<div class="sheet"><div class="sheet-head"><b>${tr('Calculation method')}</b><span style="flex:1"></span><button class="icon-btn" data-act="sheet-close" title="${tr('Close')}">${ic('x')}</button></div><div class="sheet-list">${opts}</div></div>`;
}

// A city or method in both languages, yours first
const namePair = (x, after) => (isAr()
  ? `<span>${esc(x.ar)}${after}</span><span class="en" dir="ltr">${esc(x.name)}</span>`
  : `<span>${esc(x.name)}${after}</span><span class="ar">${esc(x.ar)}</span>`);

// "القاهره" and "الاسكندرية" find القاهرة and الإسكندرية too
const plainAr = (s) => s.replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

function cityOptions(query = '') {
  const q = query.trim().toLowerCase();
  const list = S.meta.cities.filter((c) => !q || c.name.toLowerCase().includes(q) || plainAr(c.ar).includes(plainAr(q)) || c.country.toLowerCase() === q);
  if (!list.length) return `<div class="empty" style="min-height:120px"><span>${tr('No city found. Use Detect, or pick a nearby city and fine-tune the times.')}</span></div>`;
  return list.map((c) => `<button class="opt${c.id === S.settings.location.cityId ? ' on' : ''}" data-act="pick-city" data-id="${c.id}">${namePair(c, ` <small>${c.country}</small>`)}</button>`).join('');
}

// ================================================================ reminder (ayah / dhikr)

function showReminder(item) {
  const [badge, badgeIcon] = badgeFor(item.type);
  const text = item.type === 'ayah' ? ayahHtml(item) : esc(item.text);
  const len = item.type === 'ayah' ? item.verses.map((v) => v.text).join(' ').length : item.text.length;
  const size = len > 300 ? 23 : len > 220 ? 26 : len > 150 ? 29 : len > 90 ? 32 : 35;
  const ref = reminderRef(item);
  ui.current = { kind: 'reminder', item };
  ui.zItem = item;
  E.reminder.style.setProperty('--dur', `${item.durationSeconds || 15}s`);
  E.reminder.innerHTML = `
    <div class="r-top">
      <button class="r-close" data-act="dismiss" title="${tr('Close')}">${ic('x')}</button>
      <span class="badge">${ic(badgeIcon)}${badge}</span>
    </div>
    <div class="r-text" style="--rsize:${size}px">${text}</div>
    ${ref ? `<div class="r-ref">${ref}</div>` : ''}
    <div class="r-progress"><i></i></div>`;
  E.reminder.querySelector('.r-progress > i').addEventListener('animationend', () => {
    if (ui.current && ui.current.item === item) dismissOverlay();
  }, { once: true });
  setMode('reminder');
}

// ================================================================ toasts

function showToast(t) {
  ui.current = { kind: 'toast', toast: t };
  E.toast.style.setProperty('--dur', `${t.duration || 7}s`);
  E.toast.innerHTML = `<div class="toast"${t.rtl ? ' dir="rtl"' : ''}>
      <div class="t-icon ${t.tone || ''}">${ic(t.icon || 'bell')}</div>
      <div class="t-body"><div class="t-title${t.rtl ? ' ar' : ''}">${esc(t.title)}</div>${t.text ? `<div class="t-text${t.rtl ? ' ar' : ''}${t.wrap ? ' wrap' : ''}"${t.isName ? auto() : ''}>${esc(t.text)}</div>` : ''}</div>
      ${t.countdownTo ? `<div class="t-big" dir="ltr" id="t-countdown">${fmtCountdown(t.countdownTo - Date.now())}</div>` : ''}
      <div class="t-actions">${(t.actions || []).map((a, i) => (a.label
        ? `<button class="btn small${a.primary ? ' primary' : ''}" data-act="toast" data-i="${i}">${a.icon ? ic(a.icon) : ''}${esc(a.label)}</button>`
        : `<button class="icon-btn" data-act="toast" data-i="${i}" title="${esc(a.title || '')}">${ic(a.icon)}</button>`)).join('')}</div>
    </div><div class="t-progress"><i></i></div>`;
  E.toast.querySelector('.t-progress > i').addEventListener('animationend', () => {
    if (ui.current && ui.current.toast === t) dismissOverlay();
  }, { once: true });
  setMode('toast'); // and the pet moves in, if there is a part for it (t.pet)
  if (t.chime && S.settings.azan.mode !== 'silent') playChime(clamp(S.settings.azan.volume, 0.1, 1) * 0.6, [660, 990]);
}

function downloadDoneToast(item) {
  const actions = [];
  if (item.path) {
    actions.push({ label: tr('Open'), primary: true, run: () => api.downloads.action(item.id, 'open') });
    actions.push({ icon: 'folder', title: tr('Show in folder'), run: () => api.downloads.action(item.id, 'show') });
  }
  return { icon: 'check', tone: 'ok', pet: 'jump', title: tr('Download complete'), text: item.name, isName: true, duration: 8, actions, tab: 'downloads' };
}

// In an Arabic line a long file name would lose its beginning, so it's cut in the middle instead
const shortName = (s) => (isAr() && s.length > 22 ? `${s.slice(0, 12)}…${s.slice(-9)}` : s);

function downloadFailedToast(item) {
  return {
    icon: 'x', tone: 'bad', pet: 'sad', title: tr('Download failed: {name}', { name: shortName(item.name) }), text: trError(item.error), wrap: true, duration: 12, tab: 'downloads',
    actions: [
      { label: tr('Retry'), primary: true, run: () => api.downloads.action(item.id, 'retry') },
      { icon: 'x', title: tr('Dismiss'), run: () => {} },
    ],
  };
}

function preAlertToast(e) {
  const fast = currentFast();
  const isFast = fast && fast.time === e.time;
  return {
    icon: 'moon', tone: 'gold', rtl: true,
    title: `${isFast ? fast.name : e.name} بعد ${minutesAr(e.minutes)}`,
    text: isFast ? `استعد لصلاة ${e.name}` : 'استعد للصلاة',
    countdownTo: e.time,
    duration: 12,
    chime: true,
    tab: 'prayer',
  };
}

function suhoorToast(e) {
  return {
    icon: 'moon', tone: 'gold', rtl: true,
    title: `نهاية السحور بعد ${minutesAr(e.minutes)}`,
    text: `الفجر \u2066${fmtTime(e.time)}\u2069`, // the marks keep "4:57 AM" together in Arabic text
    countdownTo: e.time,
    duration: 15,
    chime: true,
    tab: 'prayer',
  };
}

function clipboardToast(link) {
  return {
    icon: 'link', tone: 'blue', title: tr('Download this file?'), text: `${link.name} · ${link.host}`, isName: true, duration: 12, tab: 'downloads',
    actions: [
      {
        label: tr('Download'), primary: true,
        run: async () => {
          const r = await api.downloads.add(link.url);
          if (!r.ok) present('toast', { icon: 'x', title: tr("Couldn't start the download"), text: trError(r.error), duration: 6 });
        },
      },
      { icon: 'x', title: tr('Dismiss'), run: () => {} },
    ],
  };
}

// ================================================================ azan

let audioCtx = null;
function playChime(volume = 0.5, notes = [660, 880, 1320]) {
  try {
    audioCtx = audioCtx || new AudioContext();
    const t0 = audioCtx.currentTime + 0.02;
    notes.forEach((f, i) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      const t = t0 + i * 0.22;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, 0.3 * volume), t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
      o.connect(g).connect(audioCtx.destination);
      o.start(t);
      o.stop(t + 1.9);
    });
  } catch {
    // audio not available
  }
  return new Promise((r) => setTimeout(r, 2300));
}

function showAzan(d) {
  ui.azan = d;
  ui.current = { kind: 'azan' };
  const e = d.event;
  const loc = S.settings.location;
  E.azan.innerHTML = `<div class="az-glow"></div>
    <div class="az-top"><button class="r-close" data-act="azan-stop" title="${tr('Stop')}">${ic('x')}</button><span class="badge small">${ic('moon')}أذان</span></div>
    <div class="az-pre">${d.test ? 'تجربة الأذان' : 'حان الآن موعد أذان'}</div>
    <div class="az-name">${esc(e.name)}</div>
    <div class="az-wave${d.mode === 'silent' || d.volume === 0 ? ' still' : ''}">${'<i></i>'.repeat(11)}</div>
    <div class="az-meta"><span>${fmtTime(e.time)}</span><span>·</span><span class="ar">${esc(loc.ar || loc.name)}</span>${d.paused ? `<span>·</span>${ic('pause')}<span>${d.paused === 1 ? tr('Music paused') : tr('{n} apps paused', { n: d.paused })}</span>` : ''}</div>
    <div class="az-actions"><button class="btn gold ar" data-act="azan-stop">${ic('stop')}إيقاف الأذان</button></div>`;
  setMode('azan');
  playAzan(d);
}

function playAzan(d) {
  const a = E.audio;
  stopAudio();
  const done = () => finishAzan();
  if (d.mode === 'silent') {
    ui.azanTimer = setTimeout(done, 25000);
    return;
  }
  if (d.mode === 'tone') {
    playChime(d.volume).then(() => { ui.azanTimer = setTimeout(done, 6000); });
    return;
  }
  a.src = d.sound;
  a.volume = clamp(d.volume, 0, 1);
  a.onended = done;
  const fallback = () => { playChime(d.volume); ui.azanTimer = setTimeout(done, 8000); };
  a.onerror = fallback;
  a.play().catch(fallback);
  if (d.mode === 'short') ui.azanTimer = setTimeout(() => fadeOut(done), 30000);
}

function fadeOut(then) {
  const a = E.audio;
  if (a.paused) { then(); return; }
  const start = a.volume;
  const t0 = performance.now();
  const step = () => {
    const k = (performance.now() - t0) / 1500;
    if (k >= 1) {
      a.pause();
      a.volume = start;
      then();
      return;
    }
    a.volume = start * (1 - k);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function stopAudio() {
  clearTimeout(ui.azanTimer);
  const a = E.audio;
  a.onended = null;
  a.onerror = null;
  try { a.pause(); } catch { /* ignore */ }
}

function finishAzan() {
  if (!ui.azan) return;
  stopAudio();
  ui.azan = null;
  api.azan.ended();
}

function stopAzanByUser() {
  if (!ui.azan) {
    if (ui.mode === 'azan') dismissOverlay();
    return;
  }
  ui.azan = null;
  fadeOut(() => stopAudio());
  api.azan.stop();
}

// voice preview in settings
function fileUrl(p) {
  const parts = p.replace(/\\/g, '/').split('/');
  return `file:///${parts.map((seg, i) => (i === 0 && /^[a-zA-Z]:$/.test(seg) ? seg : encodeURIComponent(seg))).join('/')}`;
}

function stopPreview() {
  if (!ui.preview) return;
  try { ui.preview.audio.pause(); } catch { /* ignore */ }
  clearTimeout(ui.preview.timer);
  ui.preview = null;
}

function togglePreview(kind) {
  const wasSame = ui.preview && ui.preview.kind === kind;
  stopPreview();
  if (!wasSame) {
    const a = S.settings.azan;
    let voice = kind === 'fajr' && a.fajrVoice !== 'same' ? a.fajrVoice : a.voice;
    let file = null;
    if (voice === 'custom') file = kind === 'fajr' && a.fajrVoice === 'custom' ? a.fajrCustomFile : a.customFile;
    const known = S.meta.voices.find((x) => x.id === voice);
    const url = file ? fileUrl(file) : known ? known.url : S.meta.voices[0].url;
    const audio = new Audio(url);
    audio.volume = clamp(a.volume, 0.05, 1);
    audio.play().catch(() => {});
    ui.preview = { kind, audio, timer: setTimeout(() => { stopPreview(); renderSettings(true); }, 20000) };
    audio.onended = () => { stopPreview(); renderSettings(true); };
  }
  renderSettings(true);
}

// ================================================================ interaction

// Hover comes from two places: the app, which follows the cursor and tells us when it is over
// the island ('pointer'), and the page's own mouse events. Both lead here, so either is enough.
function pointerEnter() {
  if (ui.hover) return;
  ui.hover = true;
  E.island.classList.add('hovering');
  clearTimeout(ui.collapseTimer);
  if (ui.mode === 'compact') E.island.classList.add('peek');
  syncPet(); // wakes up
}

function pointerLeave() {
  if (!ui.hover) return;
  if (S.meta && S.meta.debug) console.warn('mouse left the island');
  ui.hover = false;
  E.island.classList.remove('peek', 'hovering');
  if (ui.mode === 'expanded') scheduleCollapse();
}

E.island.addEventListener('mouseenter', pointerEnter);
E.island.addEventListener('mouseleave', (e) => {
  // moving onto the bubble next to the island still counts as being on the island
  if (e.relatedTarget && E.bubble.contains(e.relatedTarget)) return;
  pointerLeave();
});

const TEXT_INPUT = 'input[type="text"], input[type="search"], textarea';
document.addEventListener('pointerdown', async (e) => {
  const input = e.target.closest(TEXT_INPUT);
  if (!input) return;
  if (document.activeElement === input) return;
  e.preventDefault();
  await api.focusInput(true);
  ui.inputFocused = true;
  input.focus();
}, true);

document.addEventListener('focusout', () => {
  setTimeout(() => {
    const a = document.activeElement;
    if (!a || !a.matches(TEXT_INPUT)) ui.inputFocused = false;
  }, 0);
});

function releaseFocus() {
  ui.inputFocused = false;
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  api.focusInput(false);
}

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (ui.sheet) { ui.sheet = null; renderSettings(true); return; }
  if (ui.mode === 'expanded' || ui.mode === 'toast' || ui.mode === 'reminder') {
    if (ui.mode === 'expanded') collapse(); else dismissOverlay();
  }
});

// The closed island opens as soon as you press on it, not on "click": a click needs the press and
// the release to land on the same element, and the compact content is redrawn every second while a
// countdown or a download is showing, so a click that straddled a redraw used to be lost.
// The closed island opens when you let go - unless you dragged it, which moves it up or down.
// The island holds on to the pointer from press to release (pointer capture), so a click can't be
// lost when the content under it is redrawn in between (the prayer countdown redraws every second).
E.island.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  api.activity(`press on the island (${ui.mode})`);
  if (e.target.closest('[data-act]')) return; // buttons do their own thing on click
  if (ui.mode === 'compact' || ui.mode === 'osd') {
    ui.press = { id: e.pointerId, y: e.screenY, offset: (S.settings && S.settings.general.islandOffset) || 0, moved: false, target: 0, raf: 0 };
    try { E.island.setPointerCapture(e.pointerId); } catch { /* still works as a click */ }
    return;
  }
  // Pressing a notice (not one of its buttons) opens what it is about.
  if (ui.mode === 'toast' && ui.current && ui.current.toast) expand(ui.current.toast.tab);
});

E.island.addEventListener('pointermove', (e) => {
  const p = ui.press;
  if (!p || e.pointerId !== p.id) return;
  const dy = e.screenY - p.y;
  if (!p.moved && Math.abs(dy) < 5) return;
  if (S.settings && S.settings.general.lockPosition) {
    if (!p.locked) {
      p.locked = true;
      shakeIsland();
    }
    return;
  }
  if (!p.moved) {
    p.moved = true;
    E.island.classList.add('dragging');
    E.island.classList.remove('peek');
  }
  p.target = Math.round(p.offset + dy);
  if (!p.raf) {
    p.raf = requestAnimationFrame(() => {
      p.raf = 0;
      if (ui.press === p) api.moveIsland(p.target, false);
    });
  }
});

function endPress(e, cancelled) {
  const p = ui.press;
  if (!p || (e && e.pointerId !== p.id)) return;
  ui.press = null;
  if (p.raf) cancelAnimationFrame(p.raf);
  E.island.classList.remove('dragging');
  if (p.moved) {
    api.moveIsland(p.target, true);
    return;
  }
  if (cancelled || p.locked) return;
  if (ui.mode === 'compact') expand();
  else if (ui.mode === 'osd') expand('sound');
}

// "Lock position" is on: a small shake says the island won't move.
function shakeIsland() {
  E.island.classList.remove('locked-shake');
  void E.island.offsetWidth; // restart the animation
  E.island.classList.add('locked-shake');
}
E.island.addEventListener('animationend', (e) => {
  if (e.animationName === 'locked-shake') E.island.classList.remove('locked-shake');
});

E.island.addEventListener('pointerup', (e) => endPress(e, false));
E.island.addEventListener('pointercancel', (e) => endPress(e, true));
E.island.addEventListener('lostpointercapture', (e) => endPress(e, true));

function openFromBubble() {
  const kind = E.bubble.dataset.kind;
  expand({ music: 'music', download: 'downloads', call: 'sound' }[kind] || 'prayer');
}
E.bubble.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  e.stopPropagation();
  api.activity('press on the bubble');
  openFromBubble();
});
E.bubble.addEventListener('click', (e) => { if (e.detail === 0) openFromBubble(); }); // keyboard

// Keep the app's idea of where the island is in step with the page.
window.addEventListener('resize', reportRects);

document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-act]');
  if (!t) return;
  const act = t.dataset.act;
  const s = S.settings;
  switch (act) {
    case 'tab':
      ui.tab = t.dataset.tab;
      if (ui.tab !== 'settings') ui.lastTab = ui.tab;
      ui.sheet = null;
      renderExpanded();
      setGeometry();
      break;
    case 'media':
      api.media(t.dataset.cmd, activeSession() && activeSession().id);
      break;
    case 'session':
      ui.pinnedSession = t.dataset.id;
      refreshMedia();
      break;
    case 'seek': {
      const sess = activeSession();
      if (!sess || !sess.canSeek || !(sess.dur > 0)) break;
      const rect = t.getBoundingClientRect();
      const k = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      seekTo(sess, k * sess.dur);
      break;
    }
    case 'dl': {
      const id = t.closest('.dl-item').dataset.id;
      api.downloads.action(id, t.dataset.op);
      break;
    }
    case 'dl-folder': api.downloads.openFolder(); break;
    case 'dl-clear': api.downloads.clear(); break;
    case 'toggle-azan': api.settings.update({ azan: { enabled: !s.azan.enabled } }); break;
    case 'dismiss': dismissOverlay(); break;
    case 'azan-stop': stopAzanByUser(); break;
    case 'toast': {
      const toast = ui.current && ui.current.toast;
      const action = toast && toast.actions && toast.actions[Number(t.dataset.i)];
      dismissOverlay();
      if (action && action.run) action.run();
      break;
    }
    case 'z-next':
      ui.zItem = await api.reminder.pick();
      renderAzkar();
      setGeometry();
      break;
    case 'z-popup':
      collapse();
      setTimeout(() => {
        if (ui.zItem && ui.tab === 'azkar') present('reminder', { ...ui.zItem, durationSeconds: s.azkar.durationSeconds });
        else api.reminder.now();
      }, 450);
      break;
    case 'z-snooze':
      api.reminder.snooze(60);
      present('toast', { icon: 'bellOff', title: tr('Reminders paused for an hour'), text: tr('They come back by themselves'), duration: 4 });
      collapse();
      break;
    case 'tasbih': tasbihTap(); break;
    case 'tasbih-reset': ui.tasbih = { phase: 0, count: 0 }; renderAzkar(); break;
    case 'set-toggle': {
      const p = t.dataset.path;
      const next = !getPath(s, p);
      if (t.classList.contains('switch')) t.setAttribute('aria-checked', String(next));
      else t.classList.toggle('on', next);
      await api.settings.update(patchFor(p, next));
      break;
    }
    case 'set-value': {
      const p = t.dataset.path;
      let value = t.dataset.type === 'number' ? Number(t.dataset.value) : t.dataset.value;
      if ((p === 'azan.voice' || p === 'azan.fajrVoice') && value === 'custom') {
        stopPreview();
        await api.settings.pickFile(p === 'azan.fajrVoice' ? 'fajr' : 'main');
        break;
      }
      if (value === 'true' || value === 'false') value = value === 'true';
      t.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === t));
      await api.settings.update(patchFor(p, value));
      break;
    }
    case 'step': {
      const p = t.dataset.path;
      const v = clamp(Number(getPath(s, p)) + Number(t.dataset.delta), Number(t.dataset.min), Number(t.dataset.max));
      await api.settings.update(patchFor(p, v));
      break;
    }
    case 'sheet':
      ui.sheet = { id: t.dataset.sheet, query: '' };
      renderSettings(true);
      break;
    case 'sheet-close':
      ui.sheet = null;
      renderSettings(true);
      break;
    case 'pick-city': {
      const c = S.meta.cities.find((x) => x.id === t.dataset.id);
      const first = !cityChosen();
      ui.sheet = null;
      if (c) await api.settings.update({ location: { cityId: c.id, name: c.name, ar: c.ar, lat: c.lat, lon: c.lon }, prayer: { method: c.method } });
      cityPicked(first);
      break;
    }
    case 'pick-method':
      ui.sheet = null;
      await api.settings.update({ prayer: { method: t.dataset.id } });
      renderSettings(true);
      break;
    case 'detect-location': {
      const first = !cityChosen();
      t.disabled = true;
      t.innerHTML = `${ic('locate')}${tr('Detecting...')}`;
      const r = await api.settings.detectLocation();
      t.disabled = false;
      t.innerHTML = `${ic('locate')}${tr('Detect')}`;
      if (r.ok) ui.sheet = null;
      else if (ui.sheet) ui.sheet.error = `${tr("Couldn't find your location")}. ${trError(r.error)}`;
      else present('toast', { icon: 'pin', title: tr("Couldn't find your location"), text: trError(r.error), duration: 8 });
      cityPicked(first && r.ok);
      break;
    }
    case 'choose-city': askCity(); break;
    case 'toggle-adjust':
      ui.showAdjust = !ui.showAdjust;
      renderSettings(true);
      break;
    case 'preview': togglePreview(t.dataset.kind); break;
    case 'test-azan':
      stopPreview();
      collapse();
      api.azan.test('dhuhr');
      break;
    case 'pick-folder': await api.settings.pickFolder(); break;
    case 'hide-island': collapse(); api.app.hide(); break;
    case 'reset-position': api.settings.update({ general: { islandOffset: 0 } }); break;
    case 'quit': api.app.quit(); break;
    case 'update-check': checkUpdate(); break;
    case 'update-install': installUpdate(); break;
    default: break;
  }
});

// After choosing a city: the first time, show its prayer times; later, stay in Settings.
function cityPicked(first) {
  if (first && ui.mode === 'expanded') expand('prayer');
  else renderSettings(true);
}

// A latitude or longitude as typed, or null if it isn't one (an empty box is not 0).
function parseCoord(text, limit) {
  const s = String(text).trim().replace(/[٠-٩]/g, (d) => AR_DIGITS.indexOf(d)).replace(/[,٫]/, '.');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Math.abs(n) <= limit ? n : null;
}

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.classList.contains('range')) {
    t.style.setProperty('--p', `${((t.value - t.min) / (t.max - t.min)) * 100}%`);
    if (t.dataset.path === 'general.transparency') showTransparency(Number(t.value)); // while you drag
    if (ui.preview && t.dataset.path === 'azan.volume') ui.preview.audio.volume = clamp(Number(t.value), 0.05, 1);
  }
  if (t.id === 'sheet-q') {
    ui.sheet.query = t.value;
    $('#sheet-list').innerHTML = cityOptions(t.value);
  }
  if (t.id === 'dl-url' && ui.dlError) {
    ui.dlError = '';
    $('#dl-error').hidden = true;
  }
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.classList.contains('range')) api.settings.update(patchFor(t.dataset.path, Number(t.value)));
  if (t.dataset.coord) {
    const lat = parseCoord($('[data-coord="lat"]').value, 90);
    const lon = parseCoord($('[data-coord="lon"]').value, 180);
    if (lat === null || lon === null) {
      t.value = S.settings.location[t.dataset.coord]; // not a coordinate: put back the one in use
      return;
    }
    api.settings.update({ location: { cityId: 'custom', name: 'Custom location', ar: 'موقع مخصص', lat, lon } });
  }
});

// ================================================================ language

// Follows Settings > Language. True if it changed, so everything has to be drawn again.
function applyLanguage() {
  const lang = I18N.resolve(S.settings.general.language, S.meta.systemLanguage);
  if (E.island.dir && lang === I18N.language) return false;
  I18N.use(lang);
  document.documentElement.lang = lang;
  E.island.dir = isAr() ? 'rtl' : 'ltr';
  E.bubble.setAttribute('aria-label', tr('Second activity'));
  E.views.downloads.dataset.ready = '';
  return true;
}

// ================================================================ theme

const lightWindows = window.matchMedia('(prefers-color-scheme: light)');

// Follows Settings > Appearance. The stylesheet does the rest, nothing has to be drawn again.
function applyTheme() {
  const { theme, color, transparency } = S.settings.general;
  document.documentElement.dataset.theme = THEMES.resolve(theme, lightWindows.matches);
  document.documentElement.dataset.hl = color;
  showTransparency(theme === 'glass' ? transparency : null);
}
function showTransparency(percent) {
  if (percent === null) document.documentElement.style.removeProperty('--see');
  else document.documentElement.style.setProperty('--see', percent / 100);
}
lightWindows.addEventListener('change', () => { if (S.settings) applyTheme(); });

// ================================================================ ticking clock

function tick() {
  updateClock();
  syncLyrics();
  renderCompact();
  if (ui.mode === 'expanded') {
    renderBar();
    if (ui.tab === 'prayer') updatePrayerCountdown();
    if (ui.tab === 'music') updateMusicProgress();
  }
  const tc = $('#t-countdown');
  if (tc && ui.current && ui.current.toast && ui.current.toast.countdownTo) tc.textContent = fmtCountdown(ui.current.toast.countdownTo - Date.now());
}

// ================================================================ start

(async function init() {
  const st = await api.init();
  S.settings = st.settings;
  S.meta = st.meta;
  applyLanguage();
  applyTheme();
  S.prayer = st.prayer;
  S.media = st.media || S.media;
  S.downloads = st.downloads || [];
  S.fullscreen = st.fullscreen;
  if (st.sound) Object.assign(S.sound, st.sound);
  if (st.fps) S.fps = st.fps;
  if (st.devices) S.devices = st.devices;
  if (st.mic) S.mic = st.mic;
  if (st.call) S.call = st.call;
  for (const [k, v] of Object.entries(st.thumbs || {})) {
    S.thumbs.set(k, v);
    extractColor(k, v);
  }

  api.on('settings', (s) => {
    S.settings = s;
    const redraw = applyLanguage();
    applyTheme();
    syncLyrics();
    renderCompact();
    if (ui.mode === 'expanded') {
      if (redraw) renderExpanded();
      else if (ui.tab === 'settings') renderSettings();
      else if (ui.tab === 'prayer') renderPrayer();
      else if (ui.tab === 'azkar') syncSettings();
      else if (ui.tab === 'music') refreshMedia();
      else if (ui.tab === 'sound') updateSound();
      setGeometry();
    }
  });
  api.on('call', onCall);
  api.on('prayer', (p) => {
    S.prayer = p;
    renderCompact();
    if (ui.mode !== 'expanded') return;
    if (ui.tab === 'prayer') renderPrayer();
    else if (ui.tab === 'settings') renderSettings(); // the first day of Ramadan
    else return;
    setGeometry();
  });
  api.on('media', (m) => {
    S.media = m;
    keepJump();
    if (ui.pinnedSession && !(m.sessions || []).some((s) => s.id === ui.pinnedSession)) ui.pinnedSession = null;
    refreshMedia();
  });
  api.on('thumb', ({ key, data }) => {
    S.thumbs.delete(key);
    S.thumbs.set(key, data);
    while (S.thumbs.size > 40) S.thumbs.delete(S.thumbs.keys().next().value);
    S.colors.delete(key);
    extractColor(key, data);
    refreshMedia();
  });
  api.on('downloads', (list) => {
    S.downloads = list;
    refreshDownloads();
  });
  api.on('download:done', (item) => present('toast', downloadDoneToast(item)));
  api.on('download:failed', (item) => present('toast', downloadFailedToast(item)));
  api.on('reminder', (item) => { if (item) present('reminder', item); });
  api.on('azan:start', (d) => present('azan', d));
  api.on('azan:end', () => {
    stopAudio();
    ui.azan = null;
    if (ui.mode === 'azan') dismissOverlay();
  });
  api.on('prayer:pre-alert', (e) => present('toast', preAlertToast(e)));
  api.on('prayer:suhoor', (e) => present('toast', suhoorToast(e)));
  api.on('clipboard:link', (link) => present('toast', clipboardToast(link)));
  api.on('fullscreen', (v) => { S.fullscreen = v; renderCompact(); });
  api.on('pointer', (over) => (over ? pointerEnter() : pointerLeave()));
  api.on('window:visible', (visible) => {
    // Nothing is drawn while the island is off screen (the music bars would otherwise keep
    // animating during a game). Coming back, measure everything again.
    document.body.classList.toggle('away', !visible);
    if (visible) {
      ui.compactHtml = '';
      renderCompact();
      if (ui.mode === 'expanded') renderExpanded();
      setGeometry();
      return;
    }
    // Hidden for a fullscreen app (or from the tray): come back as a calm, closed island.
    ui.hover = false;
    E.island.classList.remove('peek', 'hovering');
    if (ui.mode === 'expanded') collapse('window hidden');
  });
  api.on('window:blur', () => {
    ui.inputFocused = false;
    if (ui.mode === 'expanded' && !ui.hover) collapse('window lost focus');
  });
  api.on('ui:open', (tab) => {
    if (tab === '__collapse') collapse();
    else expand(tab || undefined);
  });

  renderCompact();
  setGeometry();
  if (!cityChosen()) askCity();
  setInterval(tick, 1000);
  document.fonts.ready.then(() => { ui.compactHtml = ''; renderCompact(); setGeometry(); });
})();

// ================================================================ updates

// ui.update: { checking, info, progress, error }
function updateText() {
  const u = ui.update || {};
  const v = tr('Hilal {v}', { v: S.meta.version });
  if (u.error) return `${v} · ${esc(trError(u.error))}`;
  if (u.progress != null) return tr('Downloading {v}... {n}%', { v: u.info ? u.info.latest : '', n: Math.round(u.progress * 100) });
  if (u.checking) return `${v} · ${tr('Checking...')}`;
  if (u.info && u.info.available) return `${v} · ${tr('Version {v} is available', { v: esc(u.info.latest) })}`;
  if (u.info) return `${v} · ${tr('You have the latest version')}`;
  return v;
}

function updateButton() {
  const u = ui.update || {};
  if (u.progress != null) return '';
  if (u.info && u.info.available) return `<button class="btn small primary" data-act="update-install">${ic('download')}${tr('Update to {v}', { v: esc(u.info.latest) })}</button>`;
  return `<button class="btn small" data-act="update-check"${u.checking ? ' disabled' : ''}>${ic('refresh')}${tr('Check now')}</button>`;
}

function refreshUpdateRow() {
  if (ui.mode === 'expanded' && ui.tab === 'settings') renderSettings(true);
}

async function checkUpdate() {
  ui.update = { checking: true };
  refreshUpdateRow();
  const r = await api.updateCheck();
  ui.update = r && r.error ? { error: "Couldn't reach GitHub. Check your internet and try again" } : { info: r };
  refreshUpdateRow();
}

async function installUpdate() {
  ui.update = { ...(ui.update || {}), progress: 0, error: '' };
  refreshUpdateRow();
  const r = await api.updateInstall();
  if (r && r.error) {
    ui.update = { info: (ui.update || {}).info, error: r.error };
    refreshUpdateRow();
  }
  // otherwise the installer opens and Hilal closes
}

api.on('update:progress', (p) => {
  ui.update = { ...(ui.update || {}), progress: p };
  // update just the text, without redrawing all of Settings 4 times a second
  const rows = [...document.querySelectorAll('.s-row')].filter((r) => r.querySelector('b') && r.querySelector('b').textContent === tr('Updates'));
  const span = rows[0] && rows[0].querySelector('.s-label > span');
  if (span) span.textContent = updateText();
});

// The daily look found a new version.
api.on('update:available', (info) => {
  ui.update = { info };
  present('toast', {
    icon: 'download', tone: 'blue', title: tr('Hilal {v} is available', { v: info.latest }), text: tr('Update now, or later from Settings'), duration: 15, tab: 'settings',
    actions: [{ label: tr('Update'), primary: true, run: () => { expand('settings'); installUpdate(); } }],
  });
});
