'use strict';
// Finds the lyrics of the song that's playing on LRCLIB (https://lrclib.net), a free and open
// collection. Only used after you turn lyrics on. It sends the names of the song, the artist and the
// album, and how long the song is: nothing about you, and nothing is written to your disk.
const LYRICS = require('../shared/lyrics');

const SITE = 'https://lrclib.net';
const KEEP = 60; // songs remembered until Hilal closes
const SAME_LENGTH = 3; // seconds; in a longer or shorter version the times would be wrong

// ------------------------------------------------------------ the names

const EXTRAS = 'official|video|videoclip|audio|lyrics?|visuali[sz]er|hd|hq|4k|remaster(?:ed)?|mv|m/v|explicit|clean|clip';
const EXTRAS_AR = 'فيديو|كليب|كلمات|حصري|أوديو|اوديو|النسخة الأصلية';
const BRACKETS = new RegExp(`[([{【][^)\\]}】]*(?:\\b(?:${EXTRAS})\\b|${EXTRAS_AR})[^)\\]}】]*[)\\]}】]`, 'gi');
const VERSION = /\s[-–—]\s(?:\d{4}\s)?(?:remaster(?:ed)?|mono|stereo|single version|album version|radio edit)\b.*$/i;
const GUESTS = /\s*[([]?\b(?:feat|ft|featuring)\b\.?\s.*$/i;

const squeeze = (s) => s.replace(/\s+/g, ' ').trim();
// "Song (Official Video) | Channel" -> "Song"
function tidyTitle(title) {
  const t = squeeze(String(title || '').replace(/\.(mp3|m4a|flac|wav|ogg|opus)$/i, '').replace(BRACKETS, ' ').replace(VERSION, ''));
  return squeeze(t.split(/\s[|｜]\s/)[0]) || squeeze(String(title || ''));
}
const withoutGuests = (s) => squeeze(s.replace(GUESTS, '')) || s;
const tidyArtist = (artist) => withoutGuests(squeeze(String(artist || '').replace(/\s*-\s*topic$/i, '').replace(/\s*vevo$/i, '').replace(/\s+official$/i, '')));

/** What the song and the artist could be called, the likeliest first. */
function guesses(song) {
  const title = tidyTitle(song.title);
  const artist = tidyArtist(song.artist);
  const cut = LYRICS.DASH.exec(title);
  const before = cut ? withoutGuests(title.slice(0, cut.index).trim()) : '';
  const after = cut ? withoutGuests(title.slice(cut.index + cut[0].length).trim()) : '';
  const plain = { artist, track: withoutGuests(title) };
  if (!cut) return [plain];
  if (LYRICS.isMusicApp(song.aumid) && artist) return [plain, { artist, track: before }]; // "Song - Live in Paris"
  if (!artist) return [{ artist: before, track: after }];
  if (/-\s*topic$/i.test(song.artist)) return [plain];
  return [{ artist: before, track: after }, plain]; // a video: "Artist - Song", from some channel
}

// The words of a name, so "Beyoncé" is "beyonce" and "أغنية" is "اغنيه".
function words(name) {
  const plain = String(name || '').normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, '').toLowerCase()
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/['’`]/g, '');
  return new Set(plain.split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => (/^ال.{3,}/.test(w) ? w.slice(2) : w)));
}
// 1 for the same words, 0 for none in common.
function alike(a, b) {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return 0;
  return (2 * [...x].filter((w) => y.has(w)).length) / (x.size + y.size);
}

// ------------------------------------------------------------ the answers

const sameLength = (song, found) => !(song.dur > 0) || !(found.duration > 0) || Math.abs(song.dur - found.duration) <= SAME_LENGTH;

/** What one answer is good for: { status, lines, worth }, or null for another song. */
function read(found, song, guess) {
  if (!found || alike(found.trackName, guess.track) < 0.5) return null;
  // The channel of a video counts too: the title can say "فيروز" where the site says "Fairuz".
  const artists = [guess.artist, tidyArtist(song.artist)].filter(Boolean);
  if (artists.length && !artists.some((a) => alike(found.artistName, a) >= 0.4)) return null;
  const fits = sameLength(song, found);
  const off = song.dur > 0 && found.duration > 0 ? Math.abs(song.dur - found.duration) / 100 : 0;
  const timed = LYRICS.parse(found.syncedLyrics);
  if (fits && timed.filter((l) => l.text).length > 1) return { status: 'timed', lines: timed, worth: 3 - off };
  if (fits && found.instrumental) return { status: 'instrumental', lines: [], worth: 2 - off };
  const plain = (found.plainLyrics ? String(found.plainLyrics).split(/\r\n|\r|\n/) : timed.map((l) => l.text))
    .slice(0, 800).map((text) => ({ text: text.trim().slice(0, 300) }));
  while (plain.length && !plain[plain.length - 1].text) plain.pop();
  return plain.some((l) => l.text) ? { status: 'plain', lines: plain, worth: fits ? 1 : 0.5 } : null;
}

// ------------------------------------------------------------ the site

function createLyrics({ version = '', site = SITE, agent = `Hilal/${version}`, request = fetch } = {}) {
  const known = new Map();

  async function ask(path, params) {
    const url = new URL(path, site);
    for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
    const res = await request(url.href, { headers: { 'User-Agent': agent, Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`the lyrics site answered ${res.status}`);
    const body = await res.text();
    if (body.length > 4e6) throw new Error('the answer of the lyrics site is too long');
    return JSON.parse(body);
  }

  async function find(song) {
    const tries = guesses(song);
    let best = null;
    const weigh = (found, guess) => {
      const r = read(found, song, guess);
      if (r && (!best || r.worth > best.worth)) best = r;
    };
    const first = tries[0];
    weigh(await ask('/api/get', {
      track_name: first.track, artist_name: first.artist, album_name: LYRICS.isMusicApp(song.aumid) ? song.album : '', duration: song.dur > 0 ? Math.round(song.dur) : '',
    }), first);
    const questions = tries.map((guess) => [guess, `${guess.artist.split(/[,;&]/)[0].trim()} ${guess.track}`]);
    if (/[^\u0000-\u024f\s\p{P}]/u.test(first.track)) questions.push([first, first.track]); // the artist may be listed in Latin letters
    for (const [guess, q] of questions) {
      if (best && best.worth > 1) break; // timed for this version, or really without words
      const list = await ask('/api/search', { q });
      for (const found of Array.isArray(list) ? list.slice(0, 40) : []) weigh(found, guess);
    }
    return best ? { status: best.status, lines: best.lines } : { status: 'none', lines: [] };
  }

  return {
    /** { status: 'timed' | 'plain' | 'instrumental' | 'none', lines }. Fails when the site can't be reached. */
    get(song) {
      const key = JSON.stringify([song.title, song.artist, Math.round(song.dur || 0)]);
      if (!known.has(key)) {
        const answer = find(song);
        known.set(key, answer);
        answer.catch(() => known.delete(key)); // try again next time
        while (known.size > KEEP) known.delete(known.keys().next().value);
      }
      return known.get(key);
    },
  };
}

module.exports = { createLyrics, guesses, alike };
