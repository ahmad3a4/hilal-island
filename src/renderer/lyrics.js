'use strict';
/* Lyrics: the line being sung on the closed island, and all of them in the Music tab.
   Which songs may be looked up is decided in ../shared/lyrics.js, and again by the main process. */

const LY = {
  key: '', // the song these belong to
  dur: 0,
  status: '', // '' (not asked yet) | 'loading' | 'timed' | 'plain' | 'instrumental' | 'none' | 'error'
  lines: [],
  at: -1, // the line being sung
  asking: false, // the question whether to turn lyrics on is open in the Music tab
  hold: 0, // you scrolled: leave the list alone until then
  askTimer: null,
  lineTimer: null,
};
const LEAD = 0.25; // seconds; a line is easier to follow when it comes a moment early

const songKey = (s) => [s.id, s.title, s.artist].join('~');
const musicTabOpen = () => ui.mode === 'expanded' && ui.tab === 'music';
const islandAway = () => document.body.classList.contains('away') || document.body.classList.contains('game');

// ---------------------------------------------------------------- finding them

// Called whenever something about the music may have changed, and once a second.
function syncLyrics() {
  if (!S.settings) return;
  const s = activeSession();
  const set = S.settings.lyrics;
  const key = LYRICS.why(s, set) ? '' : songKey(s);
  const dur = s ? s.dur || 0 : 0;
  // some apps give the length of a new song a moment after its name
  if (key !== LY.key || (key && Math.abs(dur - LY.dur) > 3)) {
    clearTimeout(LY.askTimer);
    LY.askTimer = null;
    Object.assign(LY, { key, dur, status: '', lines: [], at: -1, hold: 0 });
  }
  const wanted = key && !islandAway() && ((set.island && s.status === 'playing') || (set.panel && musicTabOpen()));
  // Wait a moment, so skipping through songs doesn't ask for each of them.
  if (wanted && !LY.status && !LY.askTimer) LY.askTimer = setTimeout(askLyrics, 900);
  followLyrics();
}

async function askLyrics() {
  const { key } = LY;
  const s = activeSession();
  LY.askTimer = null;
  if (!s || !key || songKey(s) !== key) return;
  LY.status = 'loading';
  refreshMedia();
  const got = await api.lyrics(s.id).catch(() => ({ status: 'error', lines: [] }));
  if (LY.key !== key || LY.status !== 'loading') return; // another song by now
  if (!got || got.title !== s.title || got.artist !== s.artist) { // the song changed on the way: ask again
    LY.status = '';
    return;
  }
  LY.status = got.status;
  LY.lines = got.lines;
  refreshMedia();
  if (ui.mode === 'expanded') setGeometry();
}

// ---------------------------------------------------------------- following the song

function followLyrics() {
  clearTimeout(LY.lineTimer);
  const s = activeSession();
  if (!s || LY.status !== 'timed') return;
  const now = sessionPos(s) + LEAD;
  const at = LYRICS.lineAt(LY.lines, now);
  if (at !== LY.at) {
    LY.at = at;
    fillIslandLyric(true);
    markLyric(true);
  }
  const next = LY.lines[at + 1];
  if (next && s.status === 'playing' && !islandAway()) LY.lineTimer = setTimeout(followLyrics, clamp((next.t - now) * 1000, 30, 60000));
}

// ---------------------------------------------------------------- the closed island

// The place for the line, instead of the title. '' when there are no timed lyrics.
function islandLyricHtml(s) {
  if (!S.settings.lyrics.island || LY.status !== 'timed' || LY.key !== songKey(s)) return '';
  return '<span class="c-lyric" dir="auto"><b data-lyric></b></span>';
}

function fillIslandLyric(changed) {
  const b = E.compact.querySelector('[data-lyric]');
  const s = activeSession();
  if (!b || !s) return;
  const line = LY.lines[LY.at];
  b.getAnimations().forEach((a) => a.cancel());
  b.textContent = (line && line.text) || s.title || tr('Unknown title');
  b.classList.toggle('title', !(line && line.text)); // between two verses
  if (ui.mode !== 'compact') return;
  if (changed) b.animate([{ opacity: 0, translate: '0 7px' }, { opacity: 1, translate: '0 0' }], { duration: 260, easing: 'ease-out' });
  // A line that is too long moves along while it's sung.
  const over = b.offsetWidth - (b.parentElement.clientWidth - 20); // 10 px on each side fade out
  if (over < 4 || !line || !line.text) return;
  const next = LY.lines[LY.at + 1];
  const left = clamp((next ? next.t : line.t + 5) - sessionPos(s), 1.2, 12) * 1000;
  const x = getComputedStyle(b.parentElement).direction === 'rtl' ? over : -over;
  b.animate([{ transform: 'none' }, { transform: 'none', offset: 0.2 }, { transform: `translateX(${x}px)`, offset: 0.85 }, { transform: `translateX(${x}px)` }], { duration: left, fill: 'forwards' });
}

// ---------------------------------------------------------------- the Music tab

const lyricsButtonHtml = () => {
  const { enabled, panel } = S.settings.lyrics;
  const on = enabled ? panel : LY.asking;
  return `<button class="m-btn m-words${on ? ' on' : ''}" data-act="lyrics" aria-pressed="${on}" title="${tr('Lyrics')}">${ic('lyrics')}</button>`;
};

// What decides how the lyrics are drawn; the line being sung is marked separately.
const lyricsViewKey = () => [Object.values(S.settings.lyrics).join(), LY.asking, LY.key, LY.status].join('~');

const lyricsNote = (text, buttons = '') => `<div class="ly-note"><span>${text}</span>${buttons ? `<div class="ly-buttons">${buttons}</div>` : ''}</div>`;

function lyricsHtml(s) {
  const set = S.settings.lyrics;
  const why = LYRICS.why(s, set);
  if (why === 'off') {
    return LY.asking ? lyricsNote(tr('Show the lyrics here and on the small island? Hilal finds them by sending the name of the song and the artist to lrclib.net, a free lyrics site.'),
      `<button class="btn small" data-act="lyrics">${tr('Not now')}</button><button class="btn small primary" data-act="lyrics-on">${tr('Show lyrics')}</button>`) : '';
  }
  if (!set.panel) return '';
  if (why === 'other-app') {
    return lyricsNote(tr('Lyrics are off for {app}. Turning them on also sends the titles of videos and other things you play in browsers and other apps.', { app: bdi(appName(s.aumid)) }),
      `<button class="btn small" data-act="lyrics-other">${tr('Turn on')}</button>`);
  }
  if (why) return lyricsNote(tr("This doesn't look like a song, so Hilal didn't look for lyrics."));
  switch (LY.status) {
    case 'none': return lyricsNote(tr('No lyrics found for this song'));
    case 'instrumental': return lyricsNote(tr('This one has no words'));
    case 'error': return lyricsNote(tr("The lyrics site can't be reached right now"), `<button class="btn small" data-act="lyrics-again">${ic('refresh')}${tr('Try again')}</button>`);
    case 'timed':
    case 'plain': break;
    default: return lyricsNote(tr('Looking for the lyrics...'));
  }
  const timed = LY.status === 'timed';
  const line = (l, i) => {
    const words = l.text ? esc(l.text) : timed ? '♪' : '&nbsp;';
    return timed && s.canSeek ? `<button class="ly" dir="auto" data-act="lyric" data-i="${i}">${words}</button>` : `<div class="ly" dir="auto">${words}</div>`;
  };
  return `<div class="lyrics${timed ? '' : ' plain'}" id="lyrics">${LY.lines.map(line).join('')}</div>
    <div class="ly-foot">${timed ? '' : `${tr('No times for this version, so scroll along yourself')} · `}${tr('Lyrics from {site}', { site: '<bdi>lrclib.net</bdi>' })}</div>`;
}

// Marks the line being sung and keeps it in the middle, unless you're scrolling yourself.
function markLyric(smooth) {
  const box = $('#lyrics');
  if (!box || LY.status !== 'timed') return;
  const old = box.querySelector('.ly.on');
  const now = box.children[LY.at];
  if (old && old !== now) old.classList.remove('on');
  if (now) now.classList.add('on');
  if (LY.hold > Date.now()) return;
  const middle = now || box.children[0];
  if (middle) box.scrollTo({ top: middle.offsetTop - (box.clientHeight - middle.offsetHeight) / 2, behavior: smooth ? 'smooth' : 'instant' });
}

for (const type of ['wheel', 'pointerdown']) {
  document.addEventListener(type, (e) => { if (e.target.closest('#lyrics')) LY.hold = Date.now() + 4000; }, { passive: true });
}

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-act]');
  if (!t) return;
  const s = activeSession();
  const { enabled, panel } = S.settings.lyrics;
  switch (t.dataset.act) {
    case 'lyrics':
      if (enabled) {
        api.settings.update({ lyrics: { panel: !panel } });
        return;
      }
      LY.asking = !LY.asking;
      break;
    case 'lyrics-on':
      LY.asking = false;
      api.settings.update({ lyrics: { enabled: true, panel: true } });
      return;
    case 'lyrics-other':
      api.settings.update({ lyrics: { otherApps: true } });
      return;
    case 'lyrics-again':
      LY.status = '';
      break;
    case 'lyric': {
      const line = LY.lines[Number(t.dataset.i)];
      if (!s || !s.canSeek || !line || line.t === undefined) return;
      LY.hold = 0;
      seekTo(s, line.t);
      return;
    }
    default: return;
  }
  refreshMedia();
  setGeometry();
});
