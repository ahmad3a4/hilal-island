// Tests the pets on the island: when they sleep, dance and run, and that every part that moves is
// really in their drawings. Runs offline.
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
test('it runs when the PC works hard, whatever else happens', mood(true, false, false) === 'run' && mood(true, true, true) === 'run');

// the same CPU readings after each other, as the app gives them
const run = (...readings) => readings.reduce((all, cpu) => [...all, PET.busy(all.length ? all[all.length - 1] : false, cpu)], []).map(Number).join('');
test('it starts running at 70% CPU', run(20, 69, 70) === '001');
test('and keeps going until that drops under 50%', run(90, 60, 50, 49, 60, 69) === '111000');
test('it stops when the CPU use is unknown', run(95, null, 60) === '100');

const ms = (cpu) => PET.pace('run', cpu);
test('it runs faster when the PC works harder', ms(50) > ms(75) && ms(75) > ms(100));
test('never faster than 15 pictures a second, never in slow motion', [null, undefined, -5, 0, 50, 100, 400].map(ms).every((t) => t >= 66 && t <= 125));
test('the other moods have a steady pace', PET.moods.filter((m) => m !== 'run').every((m) => PET.pace(m, 10) === PET.pace(m, 99) && PET.pace(m) >= 100));

for (const [name, m] of PET.names.flatMap((n) => PET.moods.map((x) => [n, x]))) {
  const svg = PET.svg(name, m);
  const inDrawing = new Set([...svg.matchAll(/data-p="(\w+)"/g)].map((x) => x[1]));
  const problems = [];
  const open = (svg.match(/<(svg|g)\b/g) || []).length;
  const closed = (svg.match(/<\/(svg|g)>/g) || []).length;
  if (open !== closed) problems.push(`${open} groups are opened, ${closed} closed`);
  if (/undefined|NaN|null/.test(svg)) problems.push('a number is missing in the drawing');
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
