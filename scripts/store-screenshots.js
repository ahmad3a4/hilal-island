// Makes the Microsoft Store pictures, 1920x1080: docs/store-screenshots/en and /ar.
//   npm run store-pictures      (about a minute and a half; an island shows on your screen meanwhile)
// It starts Hilal with this file loaded first (electron -r), a throwaway profile and a fixed clock,
// keeps everything about this PC away from the page, shows it made-up songs, calls and files instead,
// photographs the island, and lays the pictures out in a second, hidden window.
'use strict';
if (!process.versions.electron) {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE; // VS Code sets this, and Electron would act like plain Node
  const child = require('child_process').spawn(require('electron'), ['-r', __filename, require('path').join(__dirname, '..')], { env, stdio: 'inherit' });
  child.on('exit', (code) => process.exit(code ?? 1));
  return;
}

const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = process.env.PICTURES_DIR || path.join(ROOT, 'docs', 'store-screenshots');
const LANGS = (process.env.PICTURES_LANG || 'en,ar').split(','); // one language at a time, if you like
const WORK = path.join(os.tmpdir(), `hilal-store-pictures-${LANGS.join('-')}`);
const PROFILE = path.join(WORK, 'profile');
const ZONE = 'Africa/Cairo'; // the clock of the city in the pictures, not of this PC
const NOW = Date.UTC(2027, 0, 14, 14, 48, 0); // a Thursday, 4:48 PM in Giza, half an hour before Maghrib
const MB = 1024 * 1024;
const GB = 1024 * MB;

fs.rmSync(WORK, { recursive: true, force: true });
fs.mkdirSync(PROFILE, { recursive: true });
fs.writeFileSync(path.join(PROFILE, 'settings.json'), JSON.stringify({
  location: { cityId: 'eg-giza', name: 'Giza', ar: 'الجيزة', lat: 30.0131, lon: 31.2089, confirmed: true },
  azan: { mode: 'silent', volume: 0, pauseMedia: false },
  azkar: { enabled: false },
  mic: { shortcut: 'off', sound: false },
  downloads: { clipboard: false, watchBrowser: false },
}));
process.env.TZ = ZONE;
process.env.DI_USER_DATA = PROFILE;
process.env.DI_DEMO = 'nomedia'; // no key hooks, no clipboard, no update check, no call watch

const RealDate = Date;
const shift = NOW - RealDate.now();
global.Date = class extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + shift); }
  static now() { return RealDate.now() + shift; }
};
const PAGE_CLOCK = `(() => { const R = Date, d = ${shift}; window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + d); } static now() { return R.now() + d; } }; })()`;

const { app, BrowserWindow } = require('electron');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------- made-up content

const COVER = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
  <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb060"/><stop offset="1" stop-color="#d2588c"/></linearGradient>
  <linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#703a80"/><stop offset="1" stop-color="#221640"/></linearGradient></defs>
  <rect width="512" height="318" fill="url(#s)"/><circle cx="256" cy="290" r="87" fill="#ffe4a0"/><rect y="318" width="512" height="194" fill="url(#w)"/>
  ${Array.from({ length: 11 }, (_, i) => `<rect x="${256 - 76 + i * 6.8}" y="${322 + i * 17}" width="${152 - i * 13.6}" height="6" rx="3" fill="#ffc48c" opacity=".6"/>`).join('')}
</svg>`)}`;

const TEXT = {
  en: {
    song: { title: 'Golden Hour', artist: 'Morning Sessions' },
    lines: ['Paper boats along the shore', 'Somebody left the porch light on', 'The lake is folding up the sun', 'Hold the evening by the hand', 'We still have half the sky to cross', 'And every window hums along', 'Paint the water gold for me'],
    at: 3,
    files: ['Golden Hour - Live at the Lake (4K).mp4', 'Linux-Workstation-24.04.iso', 'Holiday photos.zip'],
    earbuds: 'Wireless earbuds', pad: 'Game controller', mouse: 'Travel mouse', speakers: 'Speakers', games: ['Sky Racers', 'Tower Keepers'],
    lang: { what: 'lang', code: 'ar', name: 'العربية' },
  },
  ar: {
    song: { title: 'هدأة المساء', artist: 'جلسات الصباح' },
    lines: ['قوارب من ورقٍ على الشاطئ', 'والغيم يطوي ما بقي من النهار', 'والبحيرة تهمس للمساء', 'ابقَ قليلًا، فالليل لم يبدأ', 'ما زال في السماء لونٌ لم نره', 'وكل نافذةٍ تغنّي معنا', 'فلوّن الماء ذهبًا لي'],
    at: 3,
    files: ['هدأة المساء - حفلة البحيرة.mp4', 'Linux-Workstation-24.04.iso', 'صور العطلة.zip'],
    earbuds: 'Wireless Earbuds', pad: 'ذراع تحكم', mouse: 'فأرة السفر', speakers: 'مكبرات الصوت', games: ['سباق الغيوم', 'حراس البرج'],
    lang: { what: 'lang', code: 'en', name: 'English' },
  },
};

let edgeIcon = '';
const DISCORD = 'C:\\Demo\\Discord.exe';
const media = (t) => ({
  current: 'demo',
  sessions: [{
    id: 'demo', aumid: 'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify', ...t.song, album: '', status: 'playing', pos: 83, dur: 214, upd: Date.now(),
    canPlay: true, canPause: true, canNext: true, canPrev: true, canSeek: true, thumb: 'demo-cover',
  }],
});
const mixer = (call) => ({
  device: 'Speakers',
  apps: [
    ...(call ? [{ pid: 4, name: 'Discord', path: DISCORD, volume: 1, muted: false, active: true, system: false, icon: '' }] : []),
    { pid: 1, name: 'Spotify', path: 'a', volume: call ? 0.3 : 0.55, muted: false, active: true, system: false, icon: '' },
    { pid: 2, name: 'Microsoft Edge', path: 'b', volume: 0.8, muted: false, active: true, system: false, icon: edgeIcon },
    ...(call ? [] : [{ pid: 4, name: 'Discord', path: DISCORD, volume: 1, muted: false, active: false, system: false, icon: '' }]),
    { pid: 0, name: 'System sounds', path: '', volume: 1, muted: false, active: false, system: true, icon: '' },
  ],
});
const files = (t) => [
  { id: '1', kind: 'direct', name: t.files[0], size: 1100 * MB, received: 679 * MB, status: 'downloading', speed: 8.2 * MB, eta: 51, connections: 8, resumable: true },
  { id: '2', kind: 'direct', name: t.files[1], size: 5530 * MB, received: 1546 * MB, status: 'downloading', speed: 10.7 * MB, eta: 373, connections: 8, resumable: true },
  { id: '3', kind: 'direct', name: t.files[2], size: 94 * MB, received: 94 * MB, status: 'completed', speed: 0, eta: 0, connections: 0 },
];
const system = (i) => {
  const w = (f, p) => 0.5 + 0.5 * Math.sin(-i * f + p);
  return {
    cpu: { usage: Math.round(18 + 14 * w(0.31, 0)), model: 'Intel(R) Core(TM) i7-12700 CPU', threads: 20 },
    mem: { total: 32 * GB, free: (13.4 - 0.4 * w(0.3, 1)) * GB },
    gpu: { name: 'NVIDIA GeForce RTX 4070', util: Math.round(46 + 20 * w(0.23, 2)), temp: 61, memUsed: 5.2 * GB, memTotal: 12 * GB },
    net: { rx: Math.round((2.6 + 1.6 * w(0.37, 3) * w(0.11, 1)) * MB), tx: Math.round((180 + 90 * w(0.29, 4)) * 1024) },
    disks: [{ name: 'C:', label: 'Windows', total: 1024 * GB, free: 412 * GB }, { name: 'D:', label: 'Games', total: 2000 * GB, free: 186 * GB }],
    uptime: 3 * 86400 + 5 * 3600 + 12 * 60,
  };
};

// ------------------------------------------------------------------- the island

// Only what this script sends reaches the page: nothing about this PC ends up in a picture.
let page = null;
let mine = false;
const PASS = new Set(['settings', 'prayer']);
app.on('web-contents-created', (_e, wc) => {
  const real = wc.send.bind(wc);
  wc.send = (channel, ...a) => { if (mine || PASS.has(channel)) real(channel, ...a); };
});
const say = (channel, data) => { mine = true; page.send(channel, data); mine = false; };
const run = (code) => page.executeJavaScript(`(() => { ${code} })()`);

const SHOTS = [];
async function shot(lang, name) {
  await wait(900); // let the island come to rest
  const r = await run(`const b = document.getElementById('bubble'); const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    return { island: box(document.getElementById('island')), bubble: b.classList.contains('show') ? box(b) : null };`);
  const all = [r.island, r.bubble].filter(Boolean);
  const x1 = Math.min(...all.map((b) => b.x)); const y1 = Math.min(...all.map((b) => b.y));
  const x2 = Math.max(...all.map((b) => b.x + b.w)); const y2 = Math.max(...all.map((b) => b.y + b.h));
  const pad = 44;
  const clip = { x: Math.max(0, x1 - pad), y: Math.max(0, y1 - pad), width: x2 - x1 + 2 * pad, height: y2 - y1 + 2 * pad, scale: 1 };
  const png = await page.debugger.sendCommand('Page.captureScreenshot', { format: 'png', clip });
  const file = `${lang}-${name}.png`;
  fs.writeFileSync(path.join(WORK, file), Buffer.from(png.data, 'base64'));
  SHOTS.push({ lang, name, file, w: clip.width, h: clip.height, left: x1 - clip.x, top: y1 - clip.y, cw: x2 - x1, ch: y2 - y1 });
}

async function photograph(lang) {
  const t = TEXT[lang];
  const look = (general) => run(`api.settings.update({ general: ${JSON.stringify(general)} }); return 1;`);
  const open = async (tab) => { say('ui:open', tab); await wait(500); };
  const close = async () => { await run(`ui.queue = []; ui.hover = false; if (ui.current || ui.azan) dismissOverlay(); collapse('pictures'); return 1;`); await wait(700); };
  const hold = () => run('clearTimeout(ui.hudTimer); return 1;');
  const sing = (on) => run(`Object.assign(S.settings.lyrics, { enabled: ${on}, island: true, panel: true }); const s = activeSession();
    if (${on} && s) Object.assign(LY, { key: songKey(s), dur: s.dur, status: 'timed', asking: false, at: -1, lines: ${JSON.stringify(t.lines)}.map((text, i) => ({ t: 83 + (i - ${t.at}) * 40 - 5, text })) });
    syncLyrics(); renderCompact(); return LY.status;`);
  const music = async (on) => { say('thumb', { key: 'demo-cover', data: COVER }); say('media', on ? media(t) : { current: null, sessions: [] }); await wait(200); await sing(on); };
  const call = (seconds) => say('call', seconds ? { name: 'Discord', path: DISCORD, icon: '', since: Date.now() - seconds * 1000 } : null);

  await look({ language: lang, theme: 'black', color: 'gold' });
  say('window:visible', true);
  say('sound:volume', { ok: true, level: 0.64, muted: false, device: t.speakers, source: 'demo' });
  say('brightness', { supported: true, level: 70, method: 'ddc', source: 'demo' });
  say('mic', { ok: true, muted: false, device: 'Microphone', source: 'demo', shortcutOk: true });
  say('devices', [{ id: 'a', name: t.earbuds, connected: true, battery: 80, charging: false, kind: 'headphones' }, { id: 'b', name: t.pad, connected: true, battery: 55, charging: false, kind: 'controller' }, { id: 'c', name: t.mouse, connected: true, battery: 64, charging: false, kind: 'mouse' }]);
  say('downloads', []);
  await close();

  // a song with lyrics, then a call on top
  await music(true);
  await shot(lang, 'small-lyrics');
  await open('music');
  await shot(lang, 'lyrics');
  await close();
  call(12 * 60 + 41);
  await shot(lang, 'small-call');
  say('sound:mixer', mixer(true));
  await run('S.settings.calls.quietMusic = true; return 1;');
  await open('sound');
  say('sound:mixer', mixer(true));
  say('sound:peaks', { master: 0.52, apps: { 1: 0.2, 2: 0.45, 4: 0.6, system: 0 } });
  await shot(lang, 'call');
  await close();
  call(0);

  // looks
  await sing(false);
  await look({ theme: 'glass', color: 'purple', transparency: 45 });
  await open('music');
  await shot(lang, 'glass');
  await close();
  if (lang === 'ar') await music(false); // the next prayer in Arabic, the song in English
  for (const [theme, color] of [['black', 'gold'], ['graphite', 'orange'], ['navy', 'blue'], ['emerald', 'green'], ['plum', 'pink'], ['light', 'purple']]) {
    await look({ theme, color });
    await shot(lang, `small-${theme}`);
  }
  await look({ theme: 'black', color: 'gold' });
  await music(false);

  // the pets, each doing something else
  const live = async (pet, { near = false, busy = false, song = false, secs = 0 } = {}) => {
    await look({ pet });
    if (song) { say('thumb', { key: 'demo-cover', data: COVER }); say('media', media(t)); } else say('media', { current: null, sessions: [] });
    call(secs);
    await run(`pet.surprise = null; pet.nextSurprise = Infinity; pet.lovedUntil = 0; pet.busy = ${busy}; pet.cpu = ${busy ? 88 : 12}; pet.seen = ${near ? 'Date.now() + 60000' : '0'}; syncPet(); return 1;`);
    await shot(lang, `pet-${pet}`);
  };
  await live('mishmish', { song: true });
  await live('kiwi');
  await live('fanak', { near: true });
  await live('batriq', { busy: true });
  await live('dino', { song: true });
  await live('qamar');
  await live('robo', { secs: 12 * 60 + 41 });
  call(0);
  await music(false);
  await look({ pet: 'off' });

  // sound
  say('sound:mixer', mixer(false));
  await open('sound');
  say('sound:mixer', mixer(false));
  say('sound:peaks', { master: 0.52, apps: { 1: 0.4, 2: 0.55, 4: 0, system: 0 } });
  await shot(lang, 'sound');
  await close();
  say('sound:volume', { ok: true, level: 0.42, muted: false, device: t.speakers, source: 'key' });
  await wait(300);
  await hold();
  await shot(lang, 'volume');
  await close();

  // system and games
  await open('system');
  for (let i = 59; i >= 0; i--) say('system', system(i));
  say('fps', { available: true, reason: '', app: 'demo', title: t.games[0], fps: 144, requested: true, inGames: 'top-left' });
  say('playtime', { today: 5100, playing: 'a', week: [5400, 2700, 0, 7200, 3600, 1800, 5100].map((secs, i) => ({ day: `2027-01-${String(8 + i).padStart(2, '0')}`, secs })), games: [{ key: 'a', name: t.games[0], today: 3900, week: 18300, playing: true, icon: '' }, { key: 'b', name: t.games[1], today: 1200, week: 6600, playing: false, icon: '' }] });
  await shot(lang, 'system');
  await close();

  // downloads
  say('downloads', files(t));
  await open('downloads');
  await shot(lang, 'downloads');
  await close();
  await shot(lang, 'small-download');
  say('downloads', []);
  say('clipboard:link', { url: 'https://example.com/files/Linux-Workstation-24.04.iso', name: 'Linux-Workstation-24.04.iso', host: 'example.com' });
  await wait(300);
  await hold();
  await shot(lang, 'link');
  await close();

  // short pop-ups
  say('mic', { ok: true, muted: true, device: 'Microphone', source: 'key', shortcutOk: true });
  await wait(300);
  await hold();
  await shot(lang, 'mic');
  await close();
  say('mic', { ok: true, muted: false, device: 'Microphone', source: 'demo', shortcutOk: true });
  const words = (en, v) => run(`return tr(${JSON.stringify(en)}, ${JSON.stringify(v)});`);
  say('toast', { icon: 'headphones', tone: 'blue', title: await words('{name} connected', { name: t.earbuds }), text: await words('Battery {n}%', { n: 80 }), duration: 60, tab: 'system' });
  await shot(lang, 'earbuds');
  await close();
  say('toast', { icon: 'gamepad', tone: 'bad', title: await words('{name}: battery low', { name: t.pad }), text: await words('{n}% left', { n: 10 }), duration: 60, tab: 'system' });
  await shot(lang, 'battery');
  await close();
  say('kbd', t.lang);
  await wait(300);
  await hold();
  await shot(lang, 'keyboard');
  await close();
  say('download:done', { id: 'demo', name: t.files[0], path: null, size: 1100 * MB });
  await shot(lang, 'done');
  await close();

  // prayer times
  await open('prayer');
  await shot(lang, 'prayer');
  await close();
  await shot(lang, 'small-prayer');
  const next = await run('return JSON.parse(JSON.stringify(nextPrayer()));');
  say('prayer:pre-alert', { ...next, time: Date.now() + 10 * 60e3, minutes: 10 });
  await shot(lang, 'soon');
  await close();
  say('azan:start', { event: next, sound: null, mode: 'silent', volume: 0, test: false, paused: 1 });
  await shot(lang, 'azan');
  await run('stopAudio(); ui.azan = null; return 1;');
  await close();
  const ayat = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'data', 'ayat.json'), 'utf8')).items;
  const ayah = ayat.find((a) => a.id === '2:186') || ayat[0];
  say('reminder', { ...ayah, type: 'ayah', durationSeconds: 60 });
  await shot(lang, 'verse');
  await close();
}

app.whenReady().then(async () => {
  try {
    const edge = path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe');
    if (fs.existsSync(edge)) edgeIcon = (await app.getFileIcon(edge, { size: 'large' })).toDataURL();
    let win = null;
    for (let i = 0; i < 100 && !win; i++) { await wait(100); win = BrowserWindow.getAllWindows().find((w) => /renderer\/index\.html/.test(w.webContents.getURL())); }
    page = win.webContents;
    page.setAudioMuted(true);
    page.debugger.attach('1.3');
    await wait(3500); // Hilal's own demo step ends first
    await page.debugger.sendCommand('Page.enable');
    await page.debugger.sendCommand('Page.addScriptToEvaluateOnNewDocument', { source: PAGE_CLOCK });
    await page.debugger.sendCommand('Emulation.setTimezoneOverride', { timezoneId: ZONE });
    await page.debugger.sendCommand('Emulation.setDeviceMetricsOverride', { width: 900, height: 640, deviceScaleFactor: 3, mobile: false });
    await page.debugger.sendCommand('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    const loaded = new Promise((r) => { page.once('did-finish-load', r); });
    page.reload();
    await loaded;
    await wait(1200);
    await page.insertCSS('#stage { margin-top: 48px }'); // room for the shadow above the island
    for (const lang of LANGS) await photograph(lang);
    fs.writeFileSync(path.join(WORK, 'shots.json'), JSON.stringify(SHOTS));
    if (!process.env.PICTURES_RAW) await require('./store-layout').layOut({ shots: SHOTS, work: WORK, out: OUT, root: ROOT, langs: LANGS });
    console.log('Done.');
    app.exit(0);
  } catch (err) {
    console.error(err);
    app.exit(1);
  }
});
