'use strict';
// What the app and its page both need to know about lyrics: which songs may be looked up, and which
// line is being sung. The looking up itself is in src/main/lyrics.js.
(function shared(root) {
  // Apps that play music. Anything else (browsers, chat apps with voice messages...) can show titles
  // that are nobody's business, so those are only looked up if you turn that on as well.
  const MUSIC_APPS = [
    'spotify', 'applemusic', 'itunes', 'zunemusic', 'deezer', 'tidal', 'soundcloud', 'anghami', 'amazonmusic', 'amazon music', 'qobuz',
    'music.youtube', 'youtube-music', 'youtubemusic', 'youtube music', 'ytmdesktop', 'foobar', 'aimp', 'musicbee', 'mediamonkey', 'winamp', 'plexamp', 'strawberry', 'clementine', 'dopamine',
    'cider', 'spotube', 'feishin', 'yandex.music', 'cloudmusic', 'qqmusic', 'napster', 'pandora',
  ];
  const BROWSER = /chrome|chromium|msedge|firefox|brave|opera|vivaldi/;
  const WEBSITE = /^[\w-]+(\.[\w-]+)+$/; // browsers give the site as the artist when a page doesn't say
  const DASH = /\s[-–—]\s/;

  function isMusicApp(aumid) {
    const a = String(aumid || '').toLowerCase();
    return !BROWSER.test(a) && MUSIC_APPS.some((name) => a.includes(name));
  }

  const LYRICS = {
    isMusicApp,
    DASH,

    /** Why there is nothing to look up for this song, or '' if it can be looked up. */
    why(session, settings) {
      if (!settings || !settings.enabled) return 'off';
      if (!session) return 'nothing';
      const music = isMusicApp(session.aumid);
      if (!music && !settings.otherApps) return 'other-app';
      const title = String(session.title || '').trim();
      const artist = String(session.artist || '').trim();
      if (!title || (!music && WEBSITE.test(artist))) return 'not-a-song';
      // without an artist it could be a home video; "Artist - Song.mp3" counts if you allowed everything
      if (!artist && !(settings.otherApps && DASH.test(title))) return 'not-a-song';
      if (session.dur > 0 && (session.dur < 30 || session.dur > 20 * 60)) return 'not-a-song'; // ads, films
      return '';
    },

    /** Lines with their time in seconds, from the LRC format: "[01:23.45]Words". */
    parse(lrc) {
      const text = String(lrc || '');
      const shift = Number((/^\s*\[offset:\s*([+-]?\d+)\s*\]/im.exec(text) || [])[1]) || 0; // ms, + is earlier
      const lines = [];
      for (const row of text.split(/\r\n|\r|\n/)) {
        const stamps = /^\s*((?:\[\d+:\d+(?:[.:]\d+)?\]\s*)+)/.exec(row);
        if (!stamps) continue;
        const words = row.slice(stamps[0].length).replace(/<\d+:\d+(?:[.:]\d+)?>/g, '').replace(/\s+/g, ' ').trim().slice(0, 300);
        for (const [, m, s, f] of stamps[1].matchAll(/\[(\d+):(\d+)(?:[.:](\d+))?\]/g)) {
          lines.push({ t: Math.max(0, m * 60 + Number(s) + (f ? Number(`0.${f}`) : 0) - shift / 1000), text: words });
        }
      }
      return lines.sort((a, b) => a.t - b.t).slice(0, 800);
    },

    /** The line being sung at this second: its number, or -1 before the first one. */
    lineAt(lines, seconds) {
      let lo = 0;
      let hi = lines.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (lines[mid].t <= seconds) lo = mid + 1;
        else hi = mid;
      }
      return lo - 1;
    },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = LYRICS;
  else root.LYRICS = LYRICS;
}(typeof window === 'undefined' ? globalThis : window));
