// Tests which songs are looked up, that the right version of a song is chosen, and that lines come at
// the right time. Runs offline: the lyrics site is faked, and all words are made up.
//
// Usage: node scripts/test-lyrics.js
'use strict';
const LYRICS = require('../src/shared/lyrics');
const { createLyrics, guesses, alike } = require('../src/main/lyrics');

let failed = 0;
async function test(label, fn) {
  let ok = false;
  let why = '';
  try { ok = await fn(); } catch (err) { why = `  ${err.stack}`; }
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${why}`);
  if (!ok) failed++;
}
const same = (a, b) => {
  if (JSON.stringify(a) === JSON.stringify(b)) return true;
  console.log(`      got ${JSON.stringify(a)}\n      not ${JSON.stringify(b)}`);
  return false;
};

const SPOTIFY = 'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify';
const song = (more) => ({ id: '1', aumid: SPOTIFY, title: 'Golden Hour', artist: 'Morning Sessions', album: 'Live at the Lake', dur: 214, ...more });
const LRC = '[ti:Golden Hour]\n[00:10.00]The kettle sings at seven\n[00:14.50]\n[00:20.25]We leave the window open';
const PLAIN = 'The kettle sings at seven\n\nWe leave the window open\n';
const entry = (more) => ({ trackName: 'Golden Hour', artistName: 'Morning Sessions', duration: 214, instrumental: false, plainLyrics: PLAIN, syncedLyrics: LRC, ...more });

// A site that knows `get` for the exact song and `search` for everything else.
function fake({ get = null, search = [], status = 200 } = {}) {
  const asked = [];
  const request = async (href, options) => {
    const url = new URL(href);
    asked.push({ path: url.pathname, params: Object.fromEntries(url.searchParams), headers: options.headers });
    const body = url.pathname === '/api/get' ? get : search;
    if (status !== 200) return new Response('busy', { status });
    return body ? new Response(JSON.stringify(body)) : new Response('{}', { status: 404 });
  };
  return { asked, lyrics: createLyrics({ version: '9.9.9', site: 'https://lyrics.invalid', request }) };
}

(async () => {
  const on = { enabled: true, otherApps: false };
  const all = { enabled: true, otherApps: true };
  const video = (more) => song({ aumid: 'Chrome', title: 'My holiday', artist: 'Some channel', ...more });

  await test('nothing is looked up until you turn lyrics on', () => LYRICS.why(song(), { enabled: false, otherApps: true }) === 'off' && LYRICS.why(song(), undefined) === 'off');
  await test('music apps are looked up', () => [SPOTIFY, 'AppleInc.AppleMusicWin_nzyj5cx40ttqa!App', 'music.youtube.com-2A5E4A9F_8wekyb3d8bbwe!App', 'Deezer.62021768415AF_q7m17pa7q8kj0!Deezer.Music']
    .every((aumid) => LYRICS.why(song({ aumid }), on) === ''));
  await test('browsers and other apps are not, unless you allow them', () => ['Chrome', 'MSEdge', '308046B0AF4A39CB', 'Telegram.TelegramDesktop', 'www.youtube.com-54E21B02_pd8mbgmqs65xy!App', 'Chrome._crx_spotify']
    .every((aumid) => LYRICS.why(video({ aumid }), on) === 'other-app' && LYRICS.why(video({ aumid }), all) === ''));
  await test('a page without an artist is never looked up', () => LYRICS.why(video({ artist: '' }), all) === 'not-a-song' && LYRICS.why(video({ artist: 'mail.example.com' }), all) === 'not-a-song');
  await test('"will.i.am" is an artist, not a website', () => LYRICS.why(song({ artist: 'will.i.am' }), on) === '');
  await test('a file without an artist only if everything is allowed', () => {
    const file = song({ artist: '', title: 'Morning Sessions - Golden Hour' });
    return LYRICS.why(file, on) === 'not-a-song' && LYRICS.why(file, all) === '';
  });
  await test('ads and films are not looked up', () => LYRICS.why(song({ dur: 15 }), all) === 'not-a-song' && LYRICS.why(song({ dur: 5400 }), all) === 'not-a-song' && LYRICS.why(song({ dur: 0 }), all) === '');

  await test('the times are read', () => same(LYRICS.parse(LRC), [{ t: 10, text: 'The kettle sings at seven' }, { t: 14.5, text: '' }, { t: 20.25, text: 'We leave the window open' }]));
  await test('repeated lines, word times and shifted files are read', () => same(
    LYRICS.parse('[offset:+500]\r\n[00:30.5][00:10.5] <00:10.50>Round <00:11.00>again\r\n[01:02:50]Later'),
    [{ t: 10, text: 'Round again' }, { t: 30, text: 'Round again' }, { t: 62, text: 'Later' }],
  ));
  await test('files without times give nothing', () => LYRICS.parse(PLAIN).length === 0 && LYRICS.parse(null).length === 0);
  await test('the line being sung', () => same([0, 9.99, 10, 14.4, 14.5, 20.25, 999].map((t) => LYRICS.lineAt(LYRICS.parse(LRC), t)), [-1, -1, 0, 0, 1, 2, 2]) && LYRICS.lineAt([], 5) === -1);

  await test('names are tidied', () => [
    [song({ title: 'Golden Hour - Remastered 2011' }), { artist: 'Morning Sessions', track: 'Golden Hour' }],
    [song({ title: 'Golden Hour (feat. Lake Trio)' }), { artist: 'Morning Sessions', track: 'Golden Hour' }],
    [video({ title: 'Morning Sessions - Golden Hour (Official Video) [4K] | Lake Records', artist: 'LakeRecordsVEVO' }), { artist: 'Morning Sessions', track: 'Golden Hour' }],
    [video({ title: 'Golden Hour', artist: 'Morning Sessions - Topic' }), { artist: 'Morning Sessions', track: 'Golden Hour' }],
    [video({ title: 'فرقة الصباح - ساعة ذهبية (فيديو كليب حصري)', artist: 'قناة البحيرة' }), { artist: 'فرقة الصباح', track: 'ساعة ذهبية' }],
    [song({ title: '(Official Video)' }), { artist: 'Morning Sessions', track: '(Official Video)' }],
  ].every(([s, want]) => same(guesses(s)[0], want)));
  await test('names are compared without accents', () => alike('Beyoncé', 'BEYONCE') === 1 && alike('أغنية الصباح', 'اغنيه الصباح') === 1 && alike('Golden Hour', 'Rainy Night') === 0);

  await test('the exact song, with one question', async () => {
    const { asked, lyrics } = fake({ get: entry() });
    const got = await lyrics.get(song());
    return got.status === 'timed' && got.lines.length === 3 && asked.length === 1
      && same(asked[0].params, { track_name: 'Golden Hour', artist_name: 'Morning Sessions', album_name: 'Live at the Lake', duration: '214' })
      && same(asked[0].headers, { 'User-Agent': 'Hilal/9.9.9', Accept: 'application/json' });
  });
  await test('the same song again asks nothing', async () => {
    const { asked, lyrics } = fake({ get: entry() });
    await Promise.all([lyrics.get(song()), lyrics.get(song())]);
    await lyrics.get(song({ dur: 214.2 }));
    return asked.length === 1;
  });
  await test('of several versions, the one that is as long', async () => {
    const other = (duration, t) => entry({ duration, syncedLyrics: `[00:${t}.00]One\n[00:59.00]Two` });
    const { lyrics } = fake({ search: [other(300, 11), other(216, 12), other(214, 13), other(180, 14)] });
    const got = await lyrics.get(song());
    return got.status === 'timed' && got.lines[0].t === 13;
  });
  await test('a version of another length gives the words without times', async () => {
    const got = await fake({ search: [entry({ duration: 260 })] }).lyrics.get(song());
    return got.status === 'plain' && same(got.lines.map((l) => l.text), ['The kettle sings at seven', '', 'We leave the window open']) && got.lines.every((l) => l.t === undefined);
  });
  await test('an Arabic title whose artist is listed in Latin letters', async () => {
    const { asked, lyrics } = fake({ search: [entry({ trackName: 'ساعه ذهبيه', artistName: 'Morning Sessions' })] });
    const got = await lyrics.get(video({ title: 'فرقة الصباح - ساعة ذهبية', artist: 'Morning Sessions', dur: 214 }));
    return got.status === 'timed' && asked.length === 2;
  });
  await test('another song is never taken', async () => {
    const got = await fake({ get: entry({ trackName: 'Rainy Night' }), search: [entry({ artistName: 'Somebody Else' }), entry({ trackName: 'Cold Morning Rain' }), null, {}] }).lyrics.get(song());
    return got.status === 'none';
  });
  await test('a song without words', async () => (await fake({ get: entry({ instrumental: true, syncedLyrics: null, plainLyrics: null }) }).lyrics.get(song())).status === 'instrumental');
  await test('a song nobody knows', async () => { const f = fake(); return (await f.lyrics.get(song())).status === 'none' && f.asked.length === 2; });
  await test('when the site is down it fails, and the next time it asks again', async () => {
    const { asked, lyrics } = fake({ status: 503 });
    const fails = () => lyrics.get(song()).then(() => false, (err) => /503/.test(err.message));
    return await fails() && await fails() && asked.length === 2;
  });

  console.log(failed ? `\n${failed} lyrics test(s) failed` : '\nAll lyrics tests passed');
  process.exit(failed ? 1 : 0);
})();
