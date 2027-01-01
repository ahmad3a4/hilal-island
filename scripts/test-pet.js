// Tests the pets on the island: what they do when, and that every part that moves is really in
// their drawings, also with the headset and the blanket. Runs offline.
//
// Usage: node scripts/test-pet.js
'use strict';
const fs = require('fs');
const path = require('path');
const PET = require('../src/shared/pet');

let failed = 0;
function test(label, problems) {
  const bad = Array.isArray(problems) ? problems : problems === true ? [] : ['no'];
  console.log(`${bad.length ? 'FAIL' : 'PASS'}  ${label}${bad.length ? `\n      ${bad.slice(0, 10).join('\n      ')}` : ''}`);
  if (bad.length) failed++;
}
const mood = (busy, playing, near) => PET.mood({ busy, playing, near });

test('it sleeps when nothing happens', mood(false, false, false) === 'sleep');
test('it wakes up when the mouse is near', mood(false, false, true) === 'awake');
test('it dances to music, also with the mouse near', mood(false, true, false) === 'dance' && mood(false, true, true) === 'dance');
test('it runs when the PC works hard, also with music', mood(true, false, false) === 'run' && mood(true, true, true) === 'run');
test('petting comes before all of that', PET.mood({ petted: true, busy: true, playing: true, near: true }) === 'petted');

// petting: the mouse on the pet, as [x, ms since the last one]
const rubbed = (...moves) => {
  let now = 1000;
  let was = null;
  return moves.some(([x, ms]) => {
    now += ms;
    was = PET.rub(was, x, 10, now);
    return PET.likes(was);
  });
};
const strokes = (ms) => Array.from({ length: 12 }, (_, i) => [i % 2 ? 30 : 5, ms]);
test('it likes being rubbed', rubbed(...strokes(80)));
test('passing over it is not petting', !rubbed([0, 0], [10, 16], [20, 16], [35, 16]));
test('passing over it again and again is not either', !rubbed([0, 0], [35, 30], [0, 600], [35, 30], [0, 600], [35, 30]));
test('nor is a mouse that lies still on it', !rubbed(...Array.from({ length: 50 }, () => [12, 50])));
test('nor one that moves very slowly', !rubbed(...strokes(900)));

test('night is from 11 PM until 5 AM', Array.from({ length: 24 }, (_, h) => h).filter(PET.night).join() === '0,1,2,3,4,23');

// the small surprises
const chances = [0, 0.2, 0.4, 0.6, 0.8, 0.999];
const waits = (m) => chances.map((c) => PET.wait(m, c));
test('a surprise every 5 to 13 seconds while it is awake', waits('awake').every((t) => t >= 5000 && t <= 13000));
test('and every 4 to 9 minutes while it sleeps', waits('sleep').every((t) => t >= 4 * 60e3 && t <= 9 * 60e3));
const seen = (night) => new Set([undefined, '', ...PET.surprises].flatMap((last) => chances.map((c) => PET.surprise(night, last, c))));
test('it yawns only at night', seen(true).has('yawn') && !seen(false).has('yawn'));
test('by day it stretches, sneezes and looks at a butterfly', [...seen(false)].sort().join() === 'butterfly,sneeze,stretch');
test('never the same surprise twice in a row', PET.surprises.every((last) => [true, false].every((night) => chances.every((c) => PET.surprise(night, last, c) !== last))));
test('each is a mood with drawings, over in a few seconds', PET.surprises.every((s) => PET.moods.includes(s) && PET.lasts(s) >= 1500 && PET.lasts(s) <= 4000));
test('each ends the way it began: on its feet', ['yawn', 'stretch', 'sneeze'].every((s) => PET.names.every((n) => {
  const at = (i) => JSON.stringify(PET.frame(n, s, i).body);
  return at(0) === at(Math.round(PET.lasts(s) / PET.pace(s)) - 1);
})));

// the same CPU readings after each other, as the app gives them
const run = (...readings) => readings.reduce((all, cpu) => [...all, PET.busy(all.length ? all[all.length - 1] : false, cpu)], []).map(Number).join('');
test('it starts running at 70% CPU', run(20, 69, 70) === '001');
test('and keeps going until that drops under 50%', run(90, 60, 50, 49, 60, 69) === '111000');
test('it stops when the CPU use is unknown', run(95, null, 60) === '100');

const ms = (cpu) => PET.pace('run', cpu);
test('it runs faster when the PC works harder', ms(50) > ms(75) && ms(75) > ms(100));
test('never faster than 15 pictures a second, never in slow motion', [null, undefined, -5, 0, 50, 100, 400].map(ms).every((t) => t >= 66 && t <= 125));
test('the other moods have a steady pace', PET.moods.filter((m) => m !== 'run').every((m) => PET.pace(m, 10) === PET.pace(m, 99) && PET.pace(m) >= 80));

const CLOTHES = [{}, { headset: true }, { blanket: true }, { headset: true, blanket: true }];
for (const [name, m] of PET.names.flatMap((n) => PET.moods.map((x) => [n, x]))) {
  const svg = PET.svg(name, m);
  const inDrawing = new Set([...svg.matchAll(/data-p="(\w+)"/g)].map((x) => x[1]));
  const problems = [];
  for (const wear of CLOTHES) {
    const dressed = PET.svg(name, m, wear);
    const open = (dressed.match(/<(svg|g)\b/g) || []).length;
    const closed = (dressed.match(/<\/(svg|g)>/g) || []).length;
    if (open !== closed) problems.push(`${open} groups are opened, ${closed} closed`);
    if (/undefined|NaN|null/.test(dressed)) problems.push('a number is missing in the drawing');
    if ([...dressed.matchAll(/data-p="(\w+)"/g)].some((x) => !inDrawing.has(x[1]))) problems.push('what it wears has parts that never move');
    if ((dressed !== svg) !== !!(wear.headset || (wear.blanket && m === 'sleep'))) problems.push(`${JSON.stringify(wear)} ${dressed === svg ? 'is missing' : 'changes it'}`);
  }
  const first = JSON.stringify(Object.keys(PET.frame(name, m, 0)));
  const pictures = new Set();
  for (let n = 0; n < 200; n++) {
    const frame = PET.frame(name, m, n);
    pictures.add(JSON.stringify(frame));
    // a part that is left out of one picture would stay where it was in the one before
    if (JSON.stringify(Object.keys(frame)) !== first) problems.push(`picture ${n} moves other parts`);
    if (/undefined|NaN|null/.test(JSON.stringify(frame))) problems.push(`a number is missing in picture ${n}`);
  }
  for (const part of inDrawing) if (!(part in PET.frame(name, m, 0))) problems.push(`${part} is in the drawing but never moves`);
  for (const part of Object.keys(PET.frame(name, m, 0))) if (!inDrawing.has(part)) problems.push(`${part} moves but isn't in the drawing`);
  if (pictures.size < 2) problems.push('it stands still');
  test(`${name}, ${m}: the drawing and its ${pictures.size} pictures fit together`, problems);
}

const picker = /const PET_NAMES = \{([\s\S]*?)\n\};/.exec(fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8').replace(/\r\n/g, '\n'));
test('the settings show every pet, and None first', !!picker && [...picker[1].matchAll(/(\w+): \(\) =>/g)].map((m) => m[1]).join() === ['off', ...PET.names].join());
test('every pet has a face of its own to pick it by', new Set(PET.names.map(PET.face)).size === PET.names.length && PET.names.every((n) => !/undefined|data-p/.test(PET.face(n))));

console.log(`\n${failed ? `${failed} failed` : 'All passed'}`);
process.exit(failed ? 1 : 0);
