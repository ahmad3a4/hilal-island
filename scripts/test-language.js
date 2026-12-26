// Tests that every text of the interface has an Arabic translation, that no translation is left over
// and that their blanks ({n}, {name}...) match. Runs offline.
//
// Usage: node scripts/test-language.js
'use strict';
const fs = require('fs');
const path = require('path');
const I18N = require('../src/shared/i18n');

const ROOT = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
const list = (dir) => fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.js')).map((f) => `${dir}/${f}`);
const pages = list('src/renderer').filter((f) => !f.endsWith('icons.js'));
const sources = Object.fromEntries([...pages, ...list('src/main')].map((f) => [f, read(f).replace(/^\s*\/\/.*$/gm, '')])); // without comments

let failed = 0;
function report(label, problems) {
  console.log(`${problems.length ? 'FAIL' : 'PASS'}  ${label}${problems.length ? `\n      ${problems.slice(0, 20).join('\n      ')}` : ''}`);
  if (problems.length) failed++;
}
const unquote = (s) => s.replace(/\\(['"`\\])/g, '$1');
const STRING = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/.source;

// ---- the texts in the code: tr('...')
const used = new Map();
const odd = [];
for (const [file, code] of Object.entries(sources)) {
  for (const m of code.matchAll(new RegExp(`\\btr\\((?:${STRING}|([^)\\n]{0,40}))`, 'g'))) {
    if (m[3] !== undefined) odd.push(`${file}: tr(${m[3]}`);
    else used.set(unquote(m[1] ?? m[2]), file);
  }
}
report('tr() is always given the text itself, so this test can see it', odd);
report(`all ${used.size} texts have a translation`, [...used].filter(([text]) => !Object.hasOwn(I18N.AR, text)).map(([text, file]) => `${file}: ${text}`));
report('no translation is left over', Object.keys(I18N.AR).filter((text) => !used.has(text)));

// ---- error messages, which the app keeps in English and the pages translate
const errors = new Map();
for (const file of ['src/main/downloads.js', 'src/main/updater.js', 'src/main/main.js']) {
  const add = (text) => errors.set(unquote(text).replace(/\$\{[^}]+\}/g, '{status}'), file);
  for (const m of sources[file].matchAll(/new Error\((['"`])([A-Z].*?)\1\)/g)) add(m[2]);
  for (const m of sources[file].matchAll(/error: (['"`])([A-Z].*?)\1 }/g)) add(m[2]);
  for (const m of sources[file].matchAll(/return (['"`])([A-Z].*?)\1;/g)) add(m[2]);
}
for (const m of read('native/src/location.rs').matchAll(/failed\("([^"]+)"\)/g)) errors.set(m[1], 'native/src/location.rs');
const known = (text) => Object.hasOwn(I18N.ERRORS, text) || Object.hasOwn(I18N.AR, text);
report(`all ${errors.size} error messages have a translation`, [...errors].filter(([text]) => !known(text)).map(([text, file]) => `${file}: ${text}`));
const everything = Object.values(sources).join('\n');
report('no translated error is left over', Object.keys(I18N.ERRORS)
  .filter((text) => !errors.has(text) && !everything.includes(text) && !everything.includes(text.replace(/'/g, "\\'")) && !['locate: no reply'].includes(text)));

// ---- texts that never went through tr()
const plain = [];
for (const file of pages) {
  const code = sources[file].replace(new RegExp(`\\btr\\((?:${STRING})`, 'g'), '');
  for (const m of code.matchAll(/>([A-Z][a-z]+(?: [\w',.]+)*)[<`$]/g)) plain.push(`${file}: ${m[1]}`);
  for (const m of code.matchAll(/(?:title|placeholder|aria-label)="([A-Z][a-z][^"$]*)"/g)) plain.push(`${file}: ${m[1]}`);
  for (const m of code.matchAll(/\b(?:title|text|label): (['"`])([A-Z][a-z].*?)\1/g)) plain.push(`${file}: ${m[2]}`);
}
report('no English text is written straight into the pages', plain);

// ---- the translations themselves
const blanks = (text) => (text.match(/\{\w+\}|<\/?b>/g) || []).sort().join();
const all = [...Object.entries(I18N.AR), ...Object.entries(I18N.ERRORS)];
report('the blanks match', all.filter(([en, ar]) => blanks(en) !== blanks(ar)).map(([en]) => en));
const NAMES = /\{\w+\}|<\/?b>|Caps Lock|Ctrl|Alt|Shift|F4|Esc|GitHub|SHA-256|https?|Game Bar|YouTube|Discord|Teams|Zoom|lrclib\.net/g;
report('they are really in Arabic', all.filter(([, ar]) => /[a-z]/i.test(ar.replace(NAMES, ''))).map(([, ar]) => ar));

// ---- how they are used
const problems = [];
const expect = (what, got, want) => { if (got !== want) problems.push(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`); };
I18N.use('en');
expect('English', I18N.tr('Update to {v}', { v: '1.5.0' }), 'Update to 1.5.0');
expect('an error in English', I18N.trError('The disk is full'), 'The disk is full');
I18N.use('ar');
expect('Arabic', I18N.tr('Close'), 'إغلاق');
expect('a value in Arabic', I18N.tr('Update to {v}', { v: '1.5.0' }), 'التحديث إلى \u20681.5.0\u2069');
expect('an unknown text', I18N.tr('Something new'), 'Something new');
expect('an error with a number', I18N.trError('The server replied 418'), 'ردّ الخادم بالرمز \u2068418\u2069');
expect('an unknown error', I18N.trError('net::ERR_FAILED'), 'net::ERR_FAILED');
for (const status of [401, 404, 429, 500]) {
  const text = [...errors.keys()].find((k) => k.includes('{status}')).replace('{status}', status);
  if (!/[\u0600-\u06ff]/.test(I18N.trError(text))) problems.push(`error ${status} stays in English`);
}
expect('Windows in Arabic', I18N.resolve('auto', 'ar-JO'), 'ar');
expect('Windows in English', I18N.resolve('auto', 'en-US'), 'en');
expect('Arabic chosen', I18N.resolve('ar', 'en-US'), 'ar');
expect('English chosen', I18N.resolve('en', 'ar-JO'), 'en');
expect('no language known', I18N.resolve('auto', undefined), 'en');
report('texts, values, errors and the language of Windows', problems);

console.log(failed ? `\n${failed} language test(s) failed` : '\nAll language tests passed');
process.exit(failed ? 1 : 0);
