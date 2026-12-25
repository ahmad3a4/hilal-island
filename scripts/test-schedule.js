// Tests which azans really sound, by driving the real scheduler through whole nights with a fake
// clock, the fasts and suhoor reminders of whole Ramadans, and the official minutes some countries
// add. Runs offline.
//
// Usage: node scripts/test-schedule.js
'use strict';
const { spawnSync } = require('child_process');

// The time zone can only be chosen before the first Date, so each zone runs in its own process.
const ZONES = ['Europe/Paris', 'Africa/Casablanca', 'Africa/Cairo'];
if (!process.argv[2]) {
  let bad = 0;
  for (const zone of ZONES) {
    const r = spawnSync(process.execPath, [__filename, zone], { encoding: 'utf8', env: { ...process.env, TZ: zone } });
    process.stdout.write(r.stdout + r.stderr);
    if (r.status !== 0) bad++;
  }
  console.log(bad ? '\nSome schedule tests failed' : '\nAll schedule tests passed');
  process.exit(bad ? 1 : 0);
}
const zone = process.argv[2];
process.env.TZ = zone; // Git Bash on Windows drops TZ from the environment

const RealDate = Date;
let clock = 0;
global.Date = class extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(clock); }
  static now() { return clock; }
};
const { PrayerScheduler } = require('../src/main/scheduler');
const { computeTimes, getDaySchedule, METHODS } = require('../src/main/prayer');
const { CITIES } = require('../src/main/cities');

let failed = 0;
const report = (ok, label, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${zone}: ${label}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};
const at = (...a) => new RealDate(...a).getTime();
const hhmm = (t) => new RealDate(t).toTimeString().slice(0, 5);

function settingsFor(name, { confirmed = true, preAlertMinutes = 10 } = {}) {
  const c = CITIES.find((x) => x.name === name);
  return {
    location: { cityId: c.id, name: c.name, ar: c.ar, lat: c.lat, lon: c.lon, confirmed },
    prayer: { method: c.method, asr: 'Standard', highLat: 'TwilightAngle', hijriOffset: 0, adjust: {} },
    azan: { enabled: true, preAlertMinutes, prayers: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true } },
    ramadan: { enabled: true, allDay: false, suhoorMinutes: 45 },
  };
}

// A whole Ramadan, from two days before it to two days after: what the island waits for at every
// moment, and the suhoor reminders that sound.
function ramadan(name, [y, m, d], days) {
  const settings = settingsFor(name);
  const first = new RealDate(y, m - 1, d, 12);
  const dayAt = (n) => new RealDate(y, m - 1, d + n, 12);
  clock = new RealDate(y, m - 1, d - 2).getTime();
  const end = new RealDate(y, m - 1, d + days + 2).getTime();
  const s = new PrayerScheduler(() => settings);
  const reminders = [];
  const waits = []; // e.g. "suhoor 1", "iftar 1", "suhoor 2"...
  let wrong = '';
  s.on('suhoor', (e) => reminders.push({ at: clock, ...e }));
  s.refresh();
  for (; clock < end; clock += 20e3) {
    s.tick();
    const now = s.schedule.fasts.filter((f) => clock >= f.night && clock < f.iftar);
    if (now.length > 1) wrong = `two fasts at ${new RealDate(clock)}`;
    const w = now.length ? `${clock < now[0].suhoor ? 'suhoor' : 'iftar'} ${now[0].day}` : 'none';
    if (waits[waits.length - 1] !== w) waits.push(w);
  }
  const all = Array.from({ length: days }, (_, i) => [`suhoor ${i + 1}`, `iftar ${i + 1}`]).flat();
  report(!wrong && waits.join() === ['none', ...all, 'none'].join(), `Ramadan ${y}: suhoor and iftar follow each other for ${days} days, and stop at Eid`, wrong || waits.slice(0, 4).concat('...', waits.slice(-4)).join(', '));
  const fajrs = Array.from({ length: days }, (_, i) => computeTimes(dayAt(i), { ...settings.location, ...settings.prayer }).fajr.getTime());
  report(reminders.map((r) => r.time).join() === fajrs.join() && reminders.every((r) => r.minutes === 45), `Ramadan ${y}: one suhoor reminder a night, 45 minutes before Fajr`, `${reminders.length} reminders`);
  const noon = getDaySchedule(first, { ...settings.location, ...settings.prayer });
  const time = (key) => noon.list.find((p) => p.key === key).time;
  report(noon.fasts[0].suhoor === time('fajr') && noon.fasts[0].iftar === time('maghrib'), `Ramadan ${y}: suhoor ends at Fajr and iftar is Maghrib`);
}

// Starts Hilal at `from` and lets the clock run, second by second, until `to`.
function run(settings, from, to) {
  clock = from;
  const s = new PrayerScheduler(() => settings);
  const heard = [];
  s.on('azan', (e) => heard.push(`${e.key} ${hhmm(clock)}`));
  s.on('pre-alert', (e) => heard.push(`(${e.key} ${hhmm(clock)})`));
  s.refresh();
  for (; clock < to; clock += 1000) s.tick();
  return heard;
}

if (zone === 'Europe/Paris') {
  ramadan('Paris', [2023, 3, 23], 29); // the clocks change in it
  const paris = settingsFor('Paris');
  const isha = computeTimes(new RealDate(2026, 5, 21, 12), { ...paris.location, ...paris.prayer }).isha.getTime();
  report(new RealDate(isha).getDate() === 22, 'Isha of 21 June is after midnight', new RealDate(isha).toString());

  const night = run(paris, at(2026, 5, 21, 21, 0), at(2026, 5, 22, 5, 0));
  report(night.filter((h) => h === `isha ${hhmm(isha)}`).length === 1, 'the azan for an Isha after midnight sounds, once', night.join(', '));
  report(night.filter((h) => h.startsWith('(isha')).length === 1, 'and so does its heads-up, once', night.join(', '));
  report(night.filter((h) => h.startsWith('fajr')).length === 1, 'Fajr still follows', night.join(', '));

  const late = run(paris, at(2026, 5, 22, 0, 5), at(2026, 5, 22, 1, 0));
  report(late.includes(`isha ${hhmm(isha)}`), 'also when Hilal starts after midnight', late.join(', '));
  const missed = run(paris, isha + 5 * 60e3, isha + 60 * 60e3);
  report(!missed.length, 'an Isha that is already over is not played late', missed.join(', '));

  const opts = { ...paris.location, ...paris.prayer };
  const now = new RealDate(2026, 5, 22, 0, 5);
  clock = now.getTime();
  const day = getDaySchedule(now, opts);
  report(day.next.key === 'isha' && day.next.time === isha && !day.next.tomorrow, 'at 00:05 the next prayer is that Isha', `${day.next.key} ${hhmm(day.next.time)}`);
  report(day.upcoming[0].time === isha && day.upcoming[1].key === 'fajr', 'then Fajr', day.upcoming.map((p) => p.key).join(', '));
  const evening = getDaySchedule(new RealDate(2026, 11, 21, 22, 0), opts);
  report(evening.next.key === 'fajr' && evening.next.tomorrow === true, 'on a winter evening the next prayer is Fajr tomorrow', evening.next.key);

  // a whole year: every prayer of every day sounds exactly once
  const seen = new Map();
  clock = at(2026, 0, 1);
  const s = new PrayerScheduler(() => paris);
  s.on('azan', (e) => { const k = `${e.dayKey} ${e.key}`; seen.set(k, (seen.get(k) || 0) + 1); });
  s.refresh();
  for (; clock < at(2027, 0, 1); clock += 20e3) s.tick();
  const twice = [...seen].filter(([, n]) => n !== 1);
  const missing = [];
  for (let d = new RealDate(2026, 0, 1, 12); d.getFullYear() === 2026; d.setDate(d.getDate() + 1)) {
    for (const key of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
      const k = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${key}`;
      if (!seen.has(k)) missing.push(k);
    }
  }
  report(!missing.length && !twice.length, 'all 1825 azans of 2026 sound exactly once', `missing ${missing.length}: ${missing.slice(0, 3)}; repeated ${twice.length}`);
}

if (zone === 'Africa/Casablanca') {
  ramadan('Casablanca', [2027, 2, 8], 29); // Morocco sets its clocks back for Ramadan
  // Morocco adds 5 minutes to Dhuhr and Maghrib, Jordan 5 to Maghrib (as in the Aladhan API).
  const day = new RealDate(2026, 10, 2, 12);
  const minutes = (method, key) => {
    const o = { lat: 33.5731, lon: -7.5898, method, asr: 'Standard', highLat: 'TwilightAngle' };
    return Math.round((computeTimes(day, o)[key] - computeTimes(day, { ...o, method: 'Kuwait' })[key]) / 60e3); // Kuwait adds nothing
  };
  report(minutes('Morocco', 'maghrib') === 5 && minutes('Morocco', 'dhuhr') === 5, 'Morocco: Dhuhr and Maghrib +5', `${minutes('Morocco', 'dhuhr')}, ${minutes('Morocco', 'maghrib')}`);
  report(minutes('Jordan', 'maghrib') === 5 && minutes('Jordan', 'dhuhr') === 0, 'Jordan: Maghrib +5', `${minutes('Jordan', 'dhuhr')}, ${minutes('Jordan', 'maghrib')}`);
  report(CITIES.every((c) => METHODS[c.method]), 'every city has a known method');
}

if (zone === 'Africa/Cairo') {
  ramadan('Cairo', [2027, 2, 8], 29);

  const night = [at(2027, 1, 10, 0, 0), at(2027, 1, 10, 12, 0)];
  const cairoOpts = { ...settingsFor('Cairo').location, ...settingsFor('Cairo').prayer };
  const fajr = computeTimes(new RealDate(2027, 1, 10, 12), cairoOpts).fajr.getTime();
  const suhoors = (change, from = night[0]) => {
    const settings = settingsFor('Cairo');
    change(settings);
    clock = from;
    const s = new PrayerScheduler(() => settings);
    const heard = [];
    s.on('suhoor', (e) => heard.push(`suhoor ${e.minutes}`));
    s.on('pre-alert', (e) => { if (e.key === 'fajr') heard.push(`fajr ${e.minutes}`); });
    s.refresh();
    for (; clock < night[1]; clock += 1000) s.tick();
    return heard.join(', ');
  };
  const cases = [
    ['a suhoor reminder, then the heads-up for Fajr', () => {}, 'suhoor 45, fajr 10'],
    ['not two at the same time', (s) => { s.ramadan.suhoorMinutes = 30; s.azan.preAlertMinutes = 30; }, 'fajr 30'],
    ['the suhoor reminder stays when the azan is off', (s) => { s.azan.enabled = false; s.ramadan.suhoorMinutes = 30; s.azan.preAlertMinutes = 30; }, 'suhoor 30'],
    ['Hilal starts 20 minutes before Fajr: it says 20', () => {}, 'suhoor 20, fajr 10', fajr - 20 * 60e3],
    ['8 minutes before Fajr: only the heads-up', () => {}, 'fajr 8', fajr - 8 * 60e3],
    ['no suhoor reminder when it is off', (s) => { s.ramadan.suhoorMinutes = 0; }, 'fajr 10'],
    ['nor with Ramadan mode off', (s) => { s.ramadan.enabled = false; }, 'fajr 10'],
    ['nor before you have chosen your city', (s) => { s.location.confirmed = false; }, ''],
  ];
  for (const [label, change, want, from] of cases) { const got = suhoors(change, from); report(got === want, label, got); }

  const cairo = settingsFor('Cairo');
  const opts = (hijriOffset) => ({ ...cairo.location, ...cairo.prayer, hijriOffset });
  const starts = (when, offset) => new RealDate(getDaySchedule(when, opts(offset)).ramadanStart).toDateString();
  report(starts(new RealDate(2026, 11, 25), 0) === 'Mon Feb 08 2027' && starts(new RealDate(2026, 11, 25), 1) === 'Sun Feb 07 2027' && starts(new RealDate(2026, 11, 25), -1) === 'Tue Feb 09 2027', 'the Hijri date setting moves the start of Ramadan');
  report(getDaySchedule(new RealDate(2027, 1, 7, 12), opts(1)).fasts[0].day === 1 && getDaySchedule(new RealDate(2027, 1, 8, 12), opts(-1)).fasts.every((f) => f.day === 1), 'and the fasts with it');
  let lost = '';
  for (let d = new RealDate(2026, 0, 1, 12); d.getFullYear() < 2036; d.setDate(d.getDate() + 1)) {
    const { ramadanStart: t, hijri } = getDaySchedule(d, opts(0));
    const days = t && Math.round((t - d.getTime()) / 86400e3);
    if (!t || days > 355 || (hijri.month === 9 ? days !== 1 - hijri.day : days <= 0)) lost = d.toDateString();
  }
  report(!lost, 'every day of ten years knows its next Ramadan', lost);
  const day = [at(2026, 10, 2, 0, 0), at(2026, 10, 3, 0, 0)];
  report(run(settingsFor('Cairo', { preAlertMinutes: 0 }), ...day).length === 5, 'a normal day has five azans');
  const quiet = run(settingsFor('Cairo', { confirmed: false }), ...day);
  report(!quiet.length, 'no azan and no heads-up until you have chosen your city', quiet.join(', '));
}
process.exit(failed ? 1 : 0);
