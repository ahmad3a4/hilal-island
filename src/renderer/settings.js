'use strict';
// Settings: a list of pages on the side, and a short page next to it that fits without scrolling.
// A page shows what people change most. The rest is one click away, behind "More options".
// Loaded before app.js, whose S, ui, E, ic and controls (switchHtml, segHtml...) it uses.

// One setting. `help` explains it, in the line under the page, while the mouse is on it. `note` is
// always there: what is set now, or what you should know before you turn it on.
function row(label, control, { help = '', note = '' } = {}) {
  return `<div class="s-row" role="group" aria-label="${label}"${help ? ` aria-description="${esc(help)}"` : ''}><div class="s-label"><b>${label}</b>${note ? `<span>${note}</span>` : ''}</div><div class="s-ctrl">${control}</div></div>`;
}

// Each page gives its rows, and if it has them: `more` rows, an `action` next to its title, and a
// `foot` under the rows. An empty row is left out.
const SETTINGS_PAGES = {
  look: {
    icon: 'palette',
    title: () => tr('Look'),
    page(s) {
      const range = rangeHtml('general.islandOffset', 0, Math.max(40, (window.screen.availHeight || 1040) - 540), 1);
      const locked = s.general.lockPosition;
      return {
        rows: [
          row('Language · اللغة', segHtml('general.language', [['auto', tr('Automatic')], ['en', 'English'], ['ar', 'العربية']]), { help: tr('Automatic uses the language of Windows') }),
          row(tr('Theme'), swatchesHtml('general.theme', THEME_NAMES, tr('Theme'), themeSwatch),
            { note: THEME_NAMES[s.general.theme](), help: s.general.theme === 'auto' ? tr('Light when Windows is light, black when it is dark') : '' }),
          s.general.theme === 'glass' ? row(tr('Transparency'), rangeHtml('general.transparency', 10, 70, 5), { help: tr('More shows more of what is behind the island, but is harder to read') }) : '',
          row(tr('Color'), swatchesHtml('general.color', COLOR_NAMES, tr('Color'), colorSwatch), { note: COLOR_NAMES[s.general.color]() }),
          row(tr('Island pet'), swatchesHtml('general.pet', PET_NAMES, tr('Island pet'), petSwatch),
            { note: PET_NAMES[s.general.pet](), help: tr('Sleeps on the island, dances to your music and runs when your PC works hard') }),
        ],
        more: [
          row(tr('Time format'), segHtml('general.timeFormat', [['12h', tr('12-hour')], ['24h', tr('24-hour')]])),
          row(tr('Position'), `${locked ? range.replace('<input', '<input disabled') : range}<button class="btn small" data-act="reset-position"${s.general.islandOffset && !locked ? '' : ' disabled'}>${tr('Reset')}</button>`,
            { note: locked ? tr('Locked. Turn off Lock position to move it') : '', help: tr('Drag the island up or down, or set it here') }),
          row(tr('Lock position'), switchHtml('general.lockPosition'), { help: tr("Keeps the island where it is, so it can't be dragged by accident") }),
        ],
      };
    },
  },

  prayer: {
    icon: 'pin',
    title: () => tr('Prayer times'),
    page(s) {
      const found = S.meta.methods.find((m) => m.id === s.prayer.method);
      const method = found ? (isAr() ? found.ar : found.name) : s.prayer.method;
      const start = S.prayer && S.prayer.ramadanStart;
      const date = start ? fmtDate(start, { weekday: 'long', month: 'long', day: 'numeric' }) : '';
      const pick = (sheet, name) => `<button class="select-btn" data-act="sheet" data-sheet="${sheet}"><span>${esc(name)}</span>${ic('chevronDown')}</button>`;
      const coord = (k) => `<input class="text-in" type="text" data-coord="${k}" value="${s.location[k]}" />`;
      return {
        rows: [
          row(tr('City'), `${pick('city', cityName())}<button class="btn small" data-act="detect-location" id="detect-btn">${ic('locate')}${tr('Detect')}</button>`,
            { help: `${s.location.lat.toFixed(4)}, ${s.location.lon.toFixed(4)}` }),
          s.location.cityId === 'custom' ? row(tr('Coordinates'), coord('lat') + coord('lon'), { help: tr('Latitude and longitude in degrees') }) : '',
          row(tr('Asr time'), segHtml('prayer.asr', [['Standard', tr('Standard')], ['Hanafi', tr('Hanafi')]]), { help: tr('Hanafi starts Asr later') }),
          row(tr('Ramadan mode'), switchHtml('ramadan.enabled'), { help: tr('Counts down to iftar and to the end of suhoor. It turns on by itself in Ramadan') }),
          s.ramadan.enabled ? row(tr('Suhoor reminder'), segHtml('ramadan.suhoorMinutes', [[0, tr('Off')], [30, mins(30)], [45, mins(45)], [60, tr('1h')], [90, tr('1.5h')]]), { help: tr('A pop-up before Fajr, when suhoor ends') }) : '',
        ],
        more: [
          row(tr('Calculation method'), pick('method', method), { help: tr('Picked automatically from your city; change it if your mosque differs') }),
          row(tr('Hijri date'), stepperHtml('prayer.hijriOffset', -3, 3, 'days'), {
            help: tr('Shift it if your country sighted the moon a day earlier or later'),
            note: !start ? '' : start <= Date.now() ? tr('Ramadan started on {date}', { date }) : tr('Ramadan starts on {date}', { date }),
          }),
          s.ramadan.enabled ? row(tr('Ramadan countdown all day'), switchHtml('ramadan.allDay'), { help: tr('On the closed island. When off, it shows once Maghrib or Fajr is the next prayer') }) : '',
          row(tr('Fine-tune times'), `<button class="btn small" data-act="toggle-adjust">${ui.showAdjust ? tr('Hide') : tr('Adjust')}</button>`, { help: tr('Add or remove minutes to match your local mosque') })
            + (ui.showAdjust ? `<div class="adjust-grid">${['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map((k) => `<div class="cell"><span class="ar">${S.meta.names.ar[k]}</span>${stepperHtml(`prayer.adjust.${k}`, -30, 30, 'min')}</div>`).join('')}</div>` : ''),
        ],
      };
    },
  },

  azan: {
    icon: 'bell',
    title: () => tr('Azan'),
    page(s) {
      const voices = S.meta.voices.map(({ id }) => [id, id === 'azan-4.mp3' ? tr('Al-Zaili') : /\d+/.exec(id)[0]]);
      const own = ['custom', tr('My file...')];
      const fileName = (f) => (f ? bdi(f.split(/[\\/]/).pop()) : '');
      const listen = (kind) => `<button class="icon-btn" data-act="preview" data-kind="${kind}" title="${tr('Listen')}">${ic(ui.preview && ui.preview.kind === kind ? 'stop' : 'play')}</button>`;
      return {
        action: `<button class="btn small gold" data-act="test-azan" title="${tr('Plays the azan now with these settings')}">${ic('play')}${tr('Test azan')}</button>`,
        rows: [
          row(tr('Azan alerts'), switchHtml('azan.enabled'), { help: tr('Play the azan and show it on the island at prayer time') }),
          row(tr('Voice'), segHtml('azan.voice', [...voices, own]) + listen('main'), { note: s.azan.voice === 'custom' ? fileName(s.azan.customFile) : '', help: tr('Choose a recording, or your own file') }),
          row(tr('Azan volume'), `${ic('volume')}${rangeHtml('azan.volume', 0, 1, 0.05, 'percent')}`, { help: tr('Only how loud the azan is. Press Listen and move it to hear the difference') }),
          row(tr('Length'), segHtml('azan.mode', [['full', tr('Full')], ['short', tr('Short')], ['tone', tr('Chime')], ['silent', tr('Silent')]]), { help: tr('Short plays the first 30 seconds') }),
          row(tr('Heads-up before azan'), segHtml('azan.preAlertMinutes', [[0, tr('Off')], [5, mins(5)], [10, mins(10)], [15, mins(15)], [20, mins(20)], [30, mins(30)]]), { help: tr('A reminder and countdown before each prayer') }),
        ],
        more: [
          row(tr('Fajr voice'), segHtml('azan.fajrVoice', [['same', tr('Same')], ...voices, own]) + listen('fajr'), { note: s.azan.fajrVoice === 'custom' ? fileName(s.azan.fajrCustomFile) : '', help: tr('Many people prefer a different azan for Fajr') }),
          row(tr('Prayers'), `<div class="chips">${['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].map((k) => chipHtml(`azan.prayers.${k}`, S.meta.names.ar[k], true)).join('')}</div>`, { help: tr('Turn the azan on or off per prayer') }),
          row(tr('Pause music at azan'), switchHtml('azan.pauseMedia'), { help: tr('Pauses Spotify, YouTube and other media apps') }),
          row(tr('Mute other apps too'), switchHtml('azan.muteOthers'), { help: tr('For apps that cannot be paused (games, some players); unmuted when the azan ends') }),
          row(tr('Resume music afterwards'), switchHtml('azan.resumeAfter'), { help: tr('Off by default, so you can go and pray') }),
          row(tr('Dua after azan'), switchHtml('azan.duaAfter'), { help: tr('Shows the dua after the azan finishes') }),
        ],
      };
    },
  },

  azkar: {
    icon: 'book',
    title: () => tr('Azkar'),
    page: () => ({
      action: `<button class="btn small gold" data-act="z-popup">${ic('sparkle')}${tr('Show one now')}</button>`,
      rows: [
        row(tr('Pop-up reminders'), switchHtml('azkar.enabled'), { help: tr('A verse, dhikr or dua appears on the island now and then') }),
        row(tr('Every'), segHtml('azkar.intervalMinutes', [[1, mins(1)], [2, mins(2)], [5, mins(5)], [10, mins(10)], [15, mins(15)], [30, mins(30)], [60, tr('1h')]])),
        row(tr('Show'), `<div class="chips">${chipHtml('azkar.ayah', 'آيات', true)}${chipHtml('azkar.dhikr', 'أذكار', true)}${chipHtml('azkar.dua', 'أدعية', true)}</div>`),
      ],
      more: [
        row(tr('Stays on screen for'), segHtml('azkar.durationSeconds', [[10, secs(10)], [15, secs(15)], [20, secs(20)], [30, secs(30)], [45, secs(45)], [60, secs(60)]]), { help: tr('Hover over it to keep it open while you read') }),
        row(tr('Quiet in fullscreen'), switchHtml('azkar.quietInFullscreen'), { help: tr('No pop-ups while you watch or play in fullscreen') }),
      ],
      foot: tr('Quran text: Tanzil Uthmani (verbatim). Azkar from the authentic Sunnah collections.'),
    }),
  },

  music: {
    icon: 'music',
    title: () => tr('Music & calls'),
    page: (s) => ({
      rows: [
        row(tr('Show lyrics'), switchHtml('lyrics.enabled'), { note: tr('Hilal finds them by sending the name of the song and the artist to lrclib.net, a free lyrics site') }),
        row(tr('Show calls on the island'), switchHtml('calls.enabled'), { help: tr('Discord, Teams, Zoom and others: the time, mute and volume. Hilal only sees which app uses the microphone') }),
        s.calls.enabled ? row(tr('Quieter music in calls'), switchHtml('calls.quietMusic'), { help: tr('Lowers the app that plays, and gives its volume back after') }) : '',
        row(tr('Volume pop-up'), switchHtml('general.volumeHud'), { help: tr('The island shows the volume when you press the volume keys, instead of the Windows pop-up') }),
        row(tr('Scroll to change the volume'), switchHtml('general.scrollVolume'), { help: tr('Scroll on the island; hold Shift to change the screen brightness') }),
      ],
      more: s.lyrics.enabled ? [
        row(tr('Lyrics on the small island'), switchHtml('lyrics.island'), { help: tr('The line being sung, in place of the title') }),
        row(tr('Lyrics for browsers and other apps'), switchHtml('lyrics.otherApps'), { note: tr('For songs on YouTube. It also sends the titles of videos and other things you play there') }),
      ] : [],
    }),
  },

  devices: {
    icon: 'mic',
    title: () => tr('Mic & devices'),
    page() {
      const mic = S.mic || {};
      const problem = ui.recShortcut || mic.shortcutOk === false; // or what to do while you choose the keys
      return {
        rows: [
          row(tr('Mute shortcut'), shortcutControlHtml(), { [problem ? 'note' : 'help']: shortcutHelp(mic) }),
          row(tr('Microphone'), mic.ok ? `<button class="btn small${mic.muted ? ' danger' : ''}" data-act="mic-toggle">${ic(mic.muted ? 'micOff' : 'mic')}${mic.muted ? tr('Unmute') : tr('Mute')}</button>` : '',
            { note: mic.ok ? bdi(mic.device || tr('Default microphone')) : tr('No microphone found') }),
          row(tr('Show over games while muted'), switchHtml('mic.overlay'), { help: tr('A small red mic in the corner of fullscreen games') }),
          row(tr('Show when a device connects'), switchHtml('devices.connectPopup'), { help: tr('Your headphones or controller and their battery, for a few seconds') }),
          row(tr('Warn when a battery is low'), switchHtml('devices.lowBattery'), { help: tr('Once at 20% and again at 10%') }),
        ],
        more: [
          row(tr('Sound when you mute'), switchHtml('mic.sound'), { help: tr('A short tone for muted and unmuted') }),
          row(tr('Typing language pop-up'), switchHtml('keyboard.language'), { help: tr('When you switch language, like Arabic and English') }),
          row(tr('Caps Lock pop-up'), switchHtml('keyboard.capsLock'), { help: tr('When Caps Lock turns on or off') }),
        ],
      };
    },
  },

  downloads: {
    icon: 'download',
    title: () => tr('Downloads'),
    page: (s) => ({
      rows: [
        row(tr('Save to'), `<button class="btn small" data-act="pick-folder">${ic('folder')}${tr('Change')}</button>`, { note: `<span class="path" title="${esc(s.downloads.folder)}">${esc(s.downloads.folder)}</span>` }),
        row(tr('Show browser downloads'), switchHtml('downloads.watchBrowser'), { help: tr('Chrome, Edge and Firefox downloads appear on the island') }),
        row(tr('Offer to download copied links'), switchHtml('downloads.clipboard'), { help: tr('Copy a link to a file and the island asks to download it') }),
      ],
      more: [
        row(tr('Connections per file'), stepperHtml('downloads.connections', 1, 16), { help: tr('More connections are usually faster') }),
        row(tr('Downloads at once'), stepperHtml('downloads.maxActive', 1, 6)),
      ],
    }),
  },

  app: {
    icon: 'settings',
    title: () => tr('App'),
    page() {
      const { store } = S.meta;
      const fps = S.fps || {};
      return {
        action: `<button class="btn small danger" data-act="quit">${ic('power')}${tr('Quit')}</button>`,
        rows: [
          store ? row(tr('Start with Windows'), '', { note: tr('Turn it on or off in Task Manager → Startup apps') }) : row(tr('Start with Windows'), switchHtml('general.launchAtStartup')),
          row(tr('Hide in fullscreen apps'), switchHtml('general.hideInFullscreen'), { help: tr('Gets out of the way of games and videos (the azan still shows)') }),
          row(tr('CPU and GPU on the island'), switchHtml('system.islandReadout'), { help: tr('CPU use and GPU temperature (or memory) next to what the island shows') }),
          fps.available === true
            ? row(tr('FPS in games'), segHtml('system.fpsInGames', [['off', tr('Off')], ['island', tr('In the island')], ['top-left', tr('Top left')], ['top-right', tr('Top right')]]), { help: tr('Where the FPS shows while a fullscreen game is in front: a corner, or inside the island') })
            : row(tr('FPS in games'), fps.requested && fps.reason === 'permission' ? '' : `<button class="btn small" data-act="fps-allow">${tr('Allow')}</button>`, { note: fpsHelp(fps) }),
          row(tr('Updates'), updateButton(), { note: updateText() }),
        ],
        more: [
          row(tr('Check for updates automatically'), switchHtml('general.checkUpdates'),
            { note: store ? tr('Once a day, Hilal asks the Microsoft Store if there is a new version') : tr('Once a day, Hilal asks GitHub if there is a new version (nothing else is sent)') }),
          row(tr('Hide the island'), `<button class="btn small" data-act="hide-island">${ic('eyeOff')}${tr('Hide')}</button>`, { help: tr('Bring it back from the tray icon') }),
        ],
      };
    },
  },
};

// What changes the rows themselves. When only a value changed, syncSettings() (app.js) is enough.
function settingsStructureKey() {
  const s = S.settings;
  return [ui.settingsPage, ui.settingsMore, s.lyrics.enabled, s.calls.enabled, s.ramadan.enabled, s.general.theme, s.general.color, s.general.pet, S.prayer && S.prayer.ramadanStart, s.location.cityId === 'custom', s.azan.voice === 'custom', s.azan.fajrVoice === 'custom', ui.showAdjust, s.azan.customFile, s.azan.fajrCustomFile, s.downloads.folder, ui.sheet && ui.sheet.id, !!s.general.islandOffset, s.general.lockPosition, S.fps && S.fps.available, S.fps && S.fps.requested, ui.update && JSON.stringify(ui.update), S.mic && S.mic.muted, S.mic && S.mic.ok, S.mic && S.mic.shortcutOk, s.mic.shortcut, ui.recShortcut, ui.recPreview, ui.recError].join('|');
}

function renderSettings(force = false) {
  const v = E.views.settings;
  const key = settingsStructureKey();
  if (!force && key === ui.settingsKey) {
    syncSettings();
    return;
  }
  ui.settingsKey = key;
  const { title, page } = SETTINGS_PAGES[ui.settingsPage];
  const { rows, more = [], action = '', foot = '' } = page(S.settings);
  const extra = more.filter(Boolean);
  if (extra.length === 1) rows.push(extra.pop()); // not worth a click
  const open = ui.settingsMore && extra.length > 0;
  const name = `${ui.settingsPage}${open ? '+' : ''}`;
  const old = v.querySelector('.s-page');
  const scroll = old && old.dataset.page === name ? old.scrollTop : 0;

  const nav = Object.entries(SETTINGS_PAGES).map(([id, p]) => `<button class="${id === ui.settingsPage ? 'on' : ''}"${id === ui.settingsPage ? ' aria-current="page"' : ''} data-act="settings-page" data-page="${id}">${ic(p.icon)}<span>${p.title()}</span></button>`).join('');
  const head = open
    ? `<button class="icon-btn" data-act="settings-more" title="${tr('Back')}">${ic(isAr() ? 'chevronRight' : 'chevronLeft')}</button><b>${title()}</b><span>${tr('More options')}</span>`
    : `<b>${title()}</b>${action}`;
  const moreButton = open || !extra.length ? '' : `<button class="s-more" data-act="settings-more">${tr('More options')} (${extra.length})${ic(isAr() ? 'chevronLeft' : 'chevronRight')}</button>`;
  v.innerHTML = `<div class="settings"><nav class="s-nav" aria-label="${tr('Settings')}">${nav}</nav>
    <div class="s-main"><div class="s-page" data-page="${name}"><div class="s-head">${head}</div><div class="s-group">${(open ? extra : rows).filter(Boolean).join('')}</div>${moreButton}${foot && !open ? `<div class="s-note">${foot}</div>` : ''}</div><div class="s-hint" aria-hidden="true"></div></div></div>${ui.sheet ? sheetHtml() : ''}`;
  v.querySelector('.s-page').scrollTop = scroll;
  if (ui.sheet) {
    const inp = v.querySelector('.sheet input');
    if (inp) inp.value = ui.sheet.query || '';
  }
}

// The line under the page: the `help` of the setting that the mouse or the keyboard is on.
for (const type of ['mouseover', 'focusin']) {
  document.addEventListener(type, (e) => {
    const hint = document.querySelector('.s-hint');
    if (!hint || !e.target.closest) return;
    const on = e.target.closest('.s-row');
    const text = (on && on.getAttribute('aria-description')) || '';
    if (hint.textContent !== text) hint.textContent = text;
  });
}

// Another page (none: to or from "More options" of this one).
function openSettingsPage(id) {
  stopShortcutRecording(); // its row goes away
  ui.settingsMore = id ? false : !ui.settingsMore;
  if (id) ui.settingsPage = id;
  renderSettings(true);
  const at = E.views.settings.querySelector(id ? '.s-nav .on' : '.s-more, .s-head .icon-btn'); // where the keyboard goes on from
  if (at) at.focus({ preventScroll: true });
}
