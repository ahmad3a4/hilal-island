// Tests that your settings survive a damaged file, and that a new install asks for your city
// instead of quietly using the default one. Runs offline.
//
// Usage: node scripts/test-settings.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Settings } = require('../src/main/settings');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hilal-settings-test-'));
const app = { getPath: () => dir };
const file = path.join(dir, 'settings.json');
const london = { cityId: 'gb-london', name: 'London', ar: 'لندن', lat: 51.5074, lon: -0.1278 };
let failed = 0;

function test(label, fn) {
  for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f));
  let ok = false;
  let detail = '';
  try {
    ok = fn() === true;
  } catch (err) {
    detail = err.message;
  }
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
}
const saved = (patch) => { const s = new Settings(app); s.update(patch); s.saveNow(); };

test('a new install has no confirmed city', () => new Settings(app).get().location.confirmed === false);
test('still not after closing Hilal without choosing', () => {
  new Settings(app).saveNow();
  return new Settings(app).get().location.confirmed === false;
});
test('no pet lives on the island until you choose one, and unknown ones are ignored', () => {
  const odd = ['dog', true, null, 7].map((pet) => {
    fs.writeFileSync(file, JSON.stringify({ location: london, general: { pet } }));
    return new Settings(app).get().general.pet;
  });
  saved({ general: { pet: 'kiwi' } });
  return odd.every((p) => p === 'off') && new Settings(app).get().general.pet === 'kiwi';
});
test('settings from before Ramadan mode get its defaults', () => {
  fs.writeFileSync(file, JSON.stringify({ location: london }));
  const r = new Settings(app).get().ramadan;
  return r.enabled === true && r.allDay === false && r.suhoorMinutes === 45;
});
test('odd Ramadan settings are put right', () => {
  fs.writeFileSync(file, JSON.stringify({ location: london, ramadan: { enabled: false, allDay: 'x', suhoorMinutes: -5 } }));
  const r = new Settings(app).get().ramadan;
  return r.enabled === false && r.allDay === false && r.suhoorMinutes === 0;
});
test('the language follows Windows until you choose one', () => {
  fs.writeFileSync(file, JSON.stringify({ location: london }));
  const before = new Settings(app).get().general.language;
  saved({ general: { language: 'ar' } });
  const after = new Settings(app).get().general.language;
  fs.writeFileSync(file, JSON.stringify({ location: london, general: { language: 'xx' } }));
  return before === 'auto' && after === 'ar' && new Settings(app).get().general.language === 'auto';
});
test('the island stays black and gold until you choose a theme, and unknown ones are ignored', () => {
  const look = () => { const g = new Settings(app).get().general; return `${g.theme} ${g.color} ${g.transparency}`; };
  fs.writeFileSync(file, JSON.stringify({ location: london }));
  const before = look();
  saved({ general: { theme: 'glass', color: 'pink', transparency: 60 } });
  const after = look();
  fs.writeFileSync(file, JSON.stringify({ general: { theme: 'tartan', color: 7, transparency: 100 } }));
  return before === 'black gold 30' && after === 'glass pink 60' && look() === 'black gold 70';
});
test('lyrics stay off until you turn them on, also in a damaged file', () => {
  saved({ general: {} });
  const look = () => { const l = new Settings(app).get().lyrics; return `${l.enabled} ${l.otherApps} ${l.island} ${l.panel}`; };
  const before = look();
  fs.writeFileSync(file, JSON.stringify({ lyrics: { enabled: 'yes', otherApps: 1, island: 'x' } }));
  const odd = look();
  fs.writeFileSync(file, JSON.stringify({ lyrics: { enabled: true, island: false } }));
  return before === 'false false true true' && odd === before && look() === 'true false false true';
});
test('calls are shown and leave your music alone until you say so, also in a damaged file', () => {
  saved({ general: {} });
  const look = () => { const c = new Settings(app).get().calls; return `${c.enabled} ${c.quietMusic}`; };
  const before = look();
  fs.writeFileSync(file, JSON.stringify({ calls: { enabled: 'x', quietMusic: 'yes' } }));
  const odd = look();
  fs.writeFileSync(file, JSON.stringify({ calls: { enabled: false, quietMusic: true } }));
  return before === 'true false' && odd === before && look() === 'false true';
});
test('choosing a city confirms it, for good', () => {
  saved({ location: london });
  const l = new Settings(app).get().location;
  return l.confirmed === true && l.name === 'London';
});
test('changing something else does not', () => {
  saved({ azan: { volume: 0.5 } });
  return new Settings(app).get().location.confirmed === false;
});
test('settings from an older version keep their city, unasked', () => {
  fs.writeFileSync(file, JSON.stringify({ location: london, prayer: { method: 'MWL' } }));
  const s = new Settings(app).get();
  return s.location.confirmed === true && s.location.name === 'London' && s.prayer.method === 'MWL';
});
for (const [what, damage] of [
  ['cut off', (t) => t.slice(0, t.length / 2)],
  ['filled with zeros by a power cut', (t) => '\0'.repeat(t.length)],
  ['empty', () => ''],
]) {
  test(`a file that is ${what} is read from the backup`, () => {
    saved({ location: london, azan: { volume: 0.35 } });
    fs.writeFileSync(file, damage(fs.readFileSync(file, 'utf8')));
    const s = new Settings(app);
    return s.get().location.name === 'London' && s.get().azan.volume === 0.35 && /backup/.test(s.problem);
  });
}
test('with no backup either, it asks for the city again', () => {
  fs.writeFileSync(file, '{"location":{"cityId":"gb-lon');
  const s = new Settings(app);
  return s.get().location.confirmed === false && /no backup/.test(s.problem);
});
test('a damaged section falls back to its defaults', () => {
  fs.writeFileSync(file, JSON.stringify({ location: london, azan: null, general: 'x' }));
  const s = new Settings(app).get();
  return s.azan.volume === 0.8 && s.general.timeFormat === '12h' && s.location.name === 'London';
});

fs.rmSync(dir, { recursive: true, force: true });
console.log(failed ? `\n${failed} settings test(s) failed` : '\nAll settings tests passed');
process.exit(failed ? 1 : 0);
