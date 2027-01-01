// Lays out the Store pictures from the photographs of the island (see store-screenshots.js, which calls this):
// a night sky, a title in two lines, and the island itself. Arabic is the mirror image.
'use strict';
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const W = 1920;
const H = 1080;

// Colors: [accent, end of the title's gradient]
const LOOK = {
  hero: ['#f3c36b', '#ff9f7a'], calls: ['#3ddc97', '#5cc8ff'], lyrics: ['#ffb27a', '#ff86b0'], pets: ['#ffb066', '#ff8fb8'], themes: ['#e2a6ff', '#ff9ac6'], sound: ['#7cc4ff', '#a99bff'],
  system: ['#5ee0b0', '#7cc4ff'], downloads: ['#6fb1ff', '#8ee6ff'], prayer: ['#5ee0a8', '#f3c36b'], azan: ['#f3c36b', '#ffd9a0'],
};

// name: [small heading, title line 1, title line 2, text, [short facts]]
const WORDS = {
  en: {
    hero: ['Hilal', 'A Dynamic Island', 'for Windows', 'Music, calls, downloads, games and prayer times, in one small island at the top of your screen.', ['Free', 'No ads', 'No account', 'Open source']],
    calls: ['Voice calls', 'See your call', 'at a glance', 'A small ring counts the minutes. Click it for the rest.', ['Mute', 'Call volume', 'Quieter music']],
    lyrics: ['Live lyrics', 'Follow the song', 'line by line', 'The line being sung on the island, and the whole song in the Music tab.', ['Moves with the song', 'Off until you turn it on', 'From lrclib.net']],
    pets: ['Island pets', 'A small friend', 'on your island', 'It sleeps, dances to your music, and runs when your PC works hard.', ['7 pets', 'Pet it with your mouse', 'Off until you pick one']],
    themes: ['Themes and colors', 'Make the island', 'your own', 'Seven themes. One is glass, and you choose how clear it is.', ['7 themes', '6 colors', 'Follows Windows']],
    sound: ['Sound', 'A volume', 'for every app', 'And the brightness of your screen, all in one place.', ['Mixer', 'Brightness', 'Scroll to change']],
    system: ['Games and system', 'See what your PC', 'is doing', 'Frames per second, processor, graphics, memory and network at a glance.', ['FPS counter', 'Play time', 'GPU temperature']],
    downloads: ['Downloads', 'Copy a link,', 'download it', 'The island asks, you click once, and it shows how far it is.', ['Pause and resume', 'Speed', 'Time left']],
    prayer: ['Prayer', 'Prayer times', 'for your city', 'The next prayer on the island, and a reminder before it.', ['Works offline', 'Hijri date', 'Ramadan mode']],
    azan: ['Azan and azkar', 'The azan,', 'and music pauses', 'In the voice you choose. And short verses and azkar during the day.', ['Four voices', 'Verses', 'Azkar']],
  },
  ar: {
    hero: ['هلال', 'جزيرة ديناميكية', 'لويندوز', 'الموسيقى والمكالمات والتنزيلات والألعاب ومواقيت الصلاة، في جزيرة صغيرة أعلى شاشتك.', ['مجاني', 'بلا إعلانات', 'بلا حساب', 'مفتوح المصدر']],
    calls: ['المكالمات', 'مكالمتك', 'أمام عينيك', 'حلقة صغيرة تعدّ الدقائق. اضغطها لترى الباقي.', ['كتم الميكروفون', 'صوت المكالمة', 'موسيقى أهدأ']],
    lyrics: ['كلمات الأغاني', 'تابع الكلمات', 'سطرًا بسطر', 'السطر الذي يُغنّى الآن على الجزيرة، والأغنية كاملةً في تبويب الموسيقى.', ['تتحرك مع الأغنية', 'متوقفة حتى تشغّلها', 'من lrclib.net']],
    pets: ['رفيق الجزيرة', 'صديق صغير', 'على جزيرتك', 'ينام، ويرقص على موسيقاك، ويركض حين يعمل جهازك بجهد.', ['7 رفاق', 'امسح عليه بالفأرة', 'لا يظهر حتى تختاره']],
    themes: ['السمات والألوان', 'شكل الجزيرة', 'على ذوقك', 'سبع سمات، منها زجاجية تختار شفافيتها بنفسك.', ['7 سمات', '6 ألوان', 'تلقائي مع ويندوز']],
    sound: ['الصوت', 'لكل تطبيق', 'صوته', 'ومعه سطوع شاشتك، في مكان واحد.', ['مازج الصوت', 'السطوع', 'بعجلة الفأرة']],
    system: ['الألعاب والنظام', 'اعرف ما يفعله', 'جهازك', 'عدّاد الإطارات والمعالج وكرت الشاشة والذاكرة والشبكة بنظرة.', ['عدّاد الإطارات', 'وقت اللعب', 'حرارة كرت الشاشة']],
    downloads: ['التنزيلات', 'انسخ الرابط', 'ونزّله', 'تسألك الجزيرة، فتضغط مرة واحدة، ثم تعرض لك التقدّم.', ['إيقاف ومتابعة', 'السرعة', 'الوقت المتبقي']],
    prayer: ['الصلاة', 'مواقيت الصلاة', 'لمدينتك', 'الصلاة القادمة على الجزيرة، وتنبيه قبل موعدها.', ['دون إنترنت', 'التاريخ الهجري', 'عدّ تنازلي في رمضان']],
    azan: ['الأذان والأذكار', 'يبدأ الأذان', 'فتتوقف الموسيقى', 'بالصوت الذي تختاره. ومعه آيات وأذكار قصيرة خلال اليوم.', ['أربعة أصوات', 'آيات', 'أذكار']],
  },
};
const THEME_NAMES = {
  en: { glass: 'Glass', black: 'Black', graphite: 'Graphite', navy: 'Night blue', emerald: 'Emerald', plum: 'Plum', light: 'Light' },
  ar: { glass: 'زجاجي', black: 'أسود', graphite: 'رمادي داكن', navy: 'كحلي', emerald: 'زمردي', plum: 'أرجواني', light: 'فاتح' },
};

const PETS = [
  [['mishmish', 'Mishmish', 'مشمش'], ['kiwi', 'Kiwi', 'كيوي']],
  [['fanak', 'Fanak', 'فنك'], ['batriq', 'Batriq', 'بطريق']],
  [['dino', 'Dino', 'دينو'], ['qamar', 'Qamar', 'قمر']],
  [['robo', 'Robo', 'روبو']],
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

// The same stars in every picture, but none behind the words.
function stars(ar) {
  let seed = 7;
  const next = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  return Array.from({ length: 130 }, () => ({ x: next() * W, y: next() * H, r: 0.7 + next() * 1.6, o: 0.25 + next() * 0.65 }))
    .filter((s) => s.x > 800 || s.x < 70 || s.y > 900 || (s.y > 150 && s.y < 220) || (s.y < 150 && s.x > 420))
    .map((s) => `<circle cx="${(ar ? W - s.x : s.x).toFixed(0)}" cy="${s.y.toFixed(0)}" r="${s.r.toFixed(1)}" opacity="${s.o.toFixed(2)}"/>`).join('');
}

const wallpaper = () => `<svg class="wall" viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid slice">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a208c"/><stop offset=".45" stop-color="#8a3aa8"/><stop offset=".8" stop-color="#f0708c"/><stop offset="1" stop-color="#ffb070"/></linearGradient>
  <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffcf7a"/><stop offset="1" stop-color="#fff3c8"/></linearGradient>
  <linearGradient id="lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a0489a"/><stop offset="1" stop-color="#22145a"/></linearGradient>
  <radialGradient id="glow" cx=".5" cy="0" r="1" gradientTransform="translate(.5 0) scale(.42 1) translate(-.5 0)"><stop offset="0" stop-color="#ffc98a" stop-opacity=".75"/><stop offset="1" stop-color="#ffc98a" stop-opacity="0"/></radialGradient></defs>
  <rect width="1000" height="480" fill="url(#sky)"/><circle cx="500" cy="420" r="110" fill="url(#sun)"/>
  <path d="M0 300L110 190 260 330 400 480H0zM1000 290L880 180 740 330 600 480H1000z" fill="#a8458f"/>
  <path d="M0 400L130 300 250 400 330 350 470 480H0zM1000 390L880 300 760 400 680 350 530 480H1000z" fill="#5b2a7c"/>
  <rect y="478" width="1000" height="222" fill="url(#lake)"/><rect y="478" width="1000" height="150" fill="url(#glow)"/></svg>`;

function picture(name, lang, get) {
  const ar = lang === 'ar';
  const [kicker, line1, line2, text, facts] = WORDS[lang][name];
  const [c1, c2] = LOOK[name];

  // The island `shot`, `scale` times its real size, its middle at x and its top at y. x is for English; Arabic is mirrored.
  const put = (shot, scale, x, y, inside = W) => {
    const s = get(lang, shot);
    const left = (ar ? inside - x : x) - (s.cw * scale) / 2;
    return `<img src="${s.file}" style="left:${left - s.left * scale}px;top:${y - s.top * scale}px;width:${s.w * scale}px;height:${s.h * scale}px" alt="">`;
  };
  const tall = (shot, scale) => get(lang, shot).ch * scale;
  const X = 1322; // the middle of the side with the island
  // Things under each other, centered between the header and the bottom.
  const column = (list, gap = 40) => {
    const total = list.reduce((sum, [shot, scale]) => sum + tall(shot, scale), 0) + gap * (list.length - 1);
    let y = 178 + (H - 178 - 90 - total) / 2;
    return list.map(([shot, scale]) => { const html = put(shot, scale, X, y); y += tall(shot, scale) + gap; return html; }).join('');
  };
  const card = (w, h, y, inner, cls = '') => `<div class="card ${cls}" style="left:${(ar ? W - X : X) - w / 2}px;top:${y}px;width:${w}px;height:${h}px">${inner}</div>`;

  const scenes = {
    hero: () => card(1040, 560, 190, `${wallpaper()}${put('glass', 1.3, 520, 22, 1040)}<div class="taskbar">${['#5aa9ff', '#ffd166', '#8ee6a8', '#ff8fb8', '#b7a4ff'].map((c) => `<i style="background:${c}"></i>`).join('')}</div>`, 'screen')
      + '<div class="stand"></div>' + put('small-call', 1.75, X, 838) + put('small-download', 1.55, X - 232, 938) + put('mic', 1.18, X + 232, 938),
    calls: () => column([['small-call', 2.05], ['call', 1.4]]),
    lyrics: () => column([['small-lyrics', 2.05], ['lyrics', 1.42]]),
    pets: () => {
      const w = 1060;
      const scale = Math.min(2.1, 480 / Math.max(...PETS.flat().map(([n]) => get(lang, `pet-${n}`).cw)));
      const label = (t, x, y) => `<p class="label" style="left:${(ar ? w - x : x) - 150}px;top:${y}px">${esc(t)}</p>`;
      return card(w, 800, 178, wallpaper() + PETS.map((two, r) => two.map(([n, en, arabic], i) => {
        const x = two.length === 1 ? w / 2 : 277 + i * 506;
        const y = 62 + r * 182;
        return put(`pet-${n}`, scale, x, y, w) + label(ar ? arabic : en, x, y + 36 * scale + 14);
      }).join('')).join(''));
    },
    themes: () => {
      const w = 1060;
      const names = THEME_NAMES[lang];
      const small = ['black', 'graphite', 'navy', 'emerald', 'plum', 'light'];
      const scale = Math.min(1.75, 300 / Math.max(...small.map((n) => get(lang, `small-${n}`).cw)));
      const label = (t, x, y) => `<p class="label" style="left:${(ar ? w - x : x) - 150}px;top:${y}px">${esc(t)}</p>`;
      return card(w, 800, 178, wallpaper() + put('glass', 1.4, w / 2, 36, w) + label(names.glass, w / 2, 36 + tall('glass', 1.4) + 14)
        + small.map((n, i) => { const x = 185 + (i % 3) * 345; const y = 452 + Math.floor(i / 3) * 138; return put(`small-${n}`, scale, x, y, w) + label(names[n], x, y + 36 * scale + 12); }).join('')
        + `<div class="colors">${['#f3c36b', '#3ddc97', '#7cbeff', '#c8aaff', '#ff8fbe', '#ff9f5a'].map((c) => `<i style="background:${c}"></i>`).join('')}</div>`);
    },
    sound: () => column([['volume', 1.7], ['sound', 1.4]]),
    system: () => column([['system', 1.5]]),
    downloads: () => column([['link', 1.75], ['downloads', 1.42]]),
    prayer: () => column([['small-prayer', 1.9], ['soon', 1.6], ['prayer', 1.5]], 44),
    azan: () => column([['azan', 1.4], ['verse', 1.3]], 44),
  };

  return `<!doctype html><html lang="${lang}" dir="${ar ? 'rtl' : 'ltr'}"><meta charset="utf-8"><style>
  ${['Regular', 'Medium', 'SemiBold', 'Bold'].map((w, i) => `@font-face{font-family:Plex;font-weight:${[400, 500, 600, 700][i]};src:url("${get.asset(`fonts/IBMPlexSansArabic-${w}.ttf`)}")}`).join('')}
  *{margin:0;box-sizing:border-box} body{width:${W}px;height:${H}px;overflow:hidden;position:relative;font-family:Plex;color:#f4f5ff;
    background:radial-gradient(900px 620px at ${ar ? 12 : 88}% -6%,#3b2470aa,transparent),radial-gradient(900px 700px at ${ar ? 0 : 100}% 108%,#0b4a46aa,transparent),radial-gradient(800px 620px at ${ar ? 100 : 0}% 108%,#4a1f45aa,transparent),linear-gradient(160deg,#070b22,#0b1334 60%,#081226)}
  .sky,.moon{position:absolute;inset:0} .sky{width:${W}px;height:${H}px;fill:#e8ecff}
  .moon{inset:auto;top:44px;${ar ? 'left' : 'right'}:78px;width:104px;height:104px;filter:drop-shadow(0 0 26px #fbe3a066)}
  img,.card,.label{position:absolute}
  .text{position:absolute;top:0;bottom:0;${ar ? 'right' : 'left'}:96px;width:660px;display:flex;flex-direction:column;justify-content:center}
  .brand{position:absolute;top:64px;display:flex;align-items:center;gap:18px;font-size:34px;font-weight:700} .brand img{position:static;width:62px;height:62px}
  .kicker{font-size:30px;font-weight:600;color:${c1};margin-bottom:14px}
  h1{font-size:${ar ? 88 : 76}px;line-height:${ar ? 1.34 : 1.14};font-weight:700;letter-spacing:${ar ? 0 : '-1.5px'};white-space:nowrap} h1 span{display:block;width:max-content}
  h1 .two{background:linear-gradient(${ar ? 270 : 90}deg,${c1},${c2});-webkit-background-clip:text;color:transparent;padding-bottom:.08em}
  .say{font-size:31px;line-height:1.5;color:#a9b2dc;margin-top:22px;max-width:590px;text-wrap:balance}
  .facts{display:flex;flex-wrap:wrap;gap:12px 10px;margin-top:36px} .facts b{display:flex;align-items:center;gap:11px;font-size:23px;font-weight:600;padding:11px 18px;border-radius:40px;background:#ffffff12;border:1px solid #ffffff24}
  .facts b::before{content:"";width:11px;height:11px;border-radius:50%;background:${c1};box-shadow:0 0 12px ${c1}}
  .card{overflow:hidden;border-radius:38px;box-shadow:0 0 0 1px #ffffff26,0 40px 90px #0009} .wall{position:absolute;inset:0;width:100%;height:100%}
  .screen{border-radius:26px;box-shadow:0 0 0 12px #0c0e18,0 0 0 13px #ffffff30,0 46px 100px #000a}
  .taskbar{position:absolute;left:0;right:0;bottom:0;height:46px;display:flex;justify-content:center;align-items:center;gap:16px;background:#150f2ecc} .taskbar i{width:23px;height:23px;border-radius:7px}
  .stand{position:absolute;top:762px;${ar ? 'right' : 'left'}:${X - 130}px;width:260px;height:44px;background:linear-gradient(#0a0c15,#1d2136);clip-path:polygon(14% 0,86% 0,100% 100%,0 100%)}
  .colors{position:absolute;left:0;right:0;bottom:34px;display:flex;justify-content:center;gap:22px} .colors i{width:34px;height:34px;border-radius:50%;border:3px solid #ffffffd9;box-shadow:0 4px 14px #0006}
  .label{width:300px;text-align:center;font-size:24px;font-weight:700;text-shadow:0 0 5px #1b0f45,0 0 12px #1b0f45,0 0 20px #1b0f45}
  </style><body><svg class="sky">${stars(ar)}</svg>
  <svg class="moon" viewBox="0 0 100 100"><path d="M62 4A46 46 0 1 0 96 76 40 40 0 0 1 62 4z" fill="#fbe3a0"/></svg>
  ${scenes[name]()}
  <div class="text"><div class="brand"><img src="${get.asset('icons/icon.png')}" alt="">${ar ? 'هلال' : 'Hilal'}</div>
  <p class="kicker">${esc(name === 'hero' ? (ar ? 'لويندوز 10 و11' : 'Windows 10 and 11') : kicker)}</p><h1><span>${esc(line1)}</span><span class="two">${esc(line2)}</span></h1><p class="say">${esc(text)}</p><div class="facts">${facts.map((f) => `<b>${esc(f)}</b>`).join('')}</div></div></body></html>`;
}

async function layOut({ shots, work, out, root, langs }) {
  const { BrowserWindow } = require('electron');
  const get = (lang, name) => {
    const s = shots.find((x) => x.lang === lang && x.name === name);
    if (!s) throw new Error(`No photograph "${name}" in ${lang}`);
    return s;
  };
  get.asset = (p) => pathToFileURL(path.join(root, 'assets', p)).href;
  // offscreen: a hidden window draws nothing otherwise
  const win = new BrowserWindow({ show: false, width: W, height: H, useContentSize: true, webPreferences: { offscreen: true, sandbox: true } });
  const page = win.webContents;
  page.debugger.attach('1.3');
  for (const lang of langs) {
    fs.mkdirSync(path.join(out, lang), { recursive: true });
    for (const [i, name] of Object.keys(LOOK).entries()) {
      const file = path.join(work, `page-${lang}-${name}.html`);
      fs.writeFileSync(file, picture(name, lang, get));
      await win.loadFile(file);
      await page.debugger.sendCommand('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
      // nothing may run out of its place
      const bad = await page.executeJavaScript(`(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode()));
        const t = document.querySelector('.text').getBoundingClientRect(); const out = [];
        for (const e of document.querySelectorAll('.kicker, h1 span, .say, .facts, .facts b')) { const r = e.getBoundingClientRect(); if (r.left < t.left - 1 || r.right > t.right + 1) out.push(e.textContent); }
        if (document.querySelector('.kicker').getBoundingClientRect().top < 150) out.push('too tall');
        return out; })()`);
      if (bad.length) console.log(`  ${lang}/${name}: does not fit: ${bad.join(' | ')}`);
      const png = await page.debugger.sendCommand('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: W, height: H, scale: 1 } });
      const target = `${String(i + 1).padStart(2, '0')}-${name}.png`;
      fs.writeFileSync(path.join(out, lang, target), Buffer.from(png.data, 'base64'));
      console.log(`  ${lang}/${target}`);
    }
  }
  win.destroy();
}

module.exports = { layOut };
