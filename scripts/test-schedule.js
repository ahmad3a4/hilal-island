// Tests which azans really sound, by driving the real scheduler through whole nights with a fake
// clock, and the official minutes some countries add. Runs offline.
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
  };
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
  const day = [at(2026, 10, 2, 0, 0), at(2026, 10, 3, 0, 0)];
  report(run(settingsFor('Cairo', { preAlertMinutes: 0 }), ...day).length === 5, 'a normal day has five azans');
  const quiet = run(settingsFor('Cairo', { confirmed: false }), ...day);
  report(!quiet.length, 'no azan and no heads-up until you have chosen your city', quiet.join(', '));
}
process.exit(failed ? 1 : 0);
