// Tests that every theme and highlight color is complete, that texts can be read on all of them
// (WCAG contrast), and that no color is written straight into a rule, where a theme can't change it.
// Runs offline.
//
// Usage: node scripts/test-theme.js
'use strict';
const fs = require('fs');
const path = require('path');
const THEMES = require('../src/shared/themes');

const css = fs.readFileSync(path.join(__dirname, '../src/renderer/styles.css'), 'utf8').replace(/\r\n/g, '\n');
let failed = 0;
function report(label, problems) {
  console.log(`${problems.length ? 'FAIL' : 'PASS'}  ${label}${problems.length ? `\n      ${problems.slice(0, 20).join('\n      ')}` : ''}`);
  if (problems.length) failed++;
}

// ---- the values of one look, read from the stylesheet
function block(selector) {
  const at = css.indexOf(`\n${selector} {`);
  if (at < 0) return null;
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at)).replace(/\/\*.*?\*\//g, '');
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}
const base = block(':root, [data-theme]');
const themes = THEMES.names.filter((t) => t !== 'auto');
const themeBlock = (t) => (t === 'black' ? base : block(`[data-theme="${t}"]`));
const LIGHT = (c) => `[data-theme="light"][data-hl="${c}"], [data-theme="light"] [data-hl="${c}"]:not([data-theme])`;
const colorBlock = (t, c) => (t === 'light' ? block(LIGHT(c)) : c === THEMES.DEFAULT_COLOR ? block(':root, [data-hl]') : block(`[data-hl="${c}"]`));

const missing = [];
for (const t of themes) if (!themeBlock(t)) missing.push(`theme ${t}`);
for (const c of THEMES.colors) for (const t of ['black', 'light']) if (!colorBlock(t, c)) missing.push(`color ${c} on ${t}`);
for (const [, t] of css.matchAll(/^\[data-theme="(\w+)"\] \{/gm)) if (!themes.includes(t)) missing.push(`${t} is not in themes.js`);
for (const t of themes) for (const key of Object.keys(themeBlock(t) || {})) if (!(key in base)) missing.push(`${t}: ${key} is unknown`);
report('every theme and color is in the stylesheet', missing);
if (missing.length) process.exit(1);

// ---- contrast
const rgb = (v) => {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
  if (!hex) return v.split(' ').map(Number);
  const h = hex[1].length === 3 ? hex[1].replace(/./g, '$&$&') : hex[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const over = (top, alpha, under) => top.map((c, i) => c * alpha + under[i] * (1 - alpha));
const light = (c) => {
  const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

const weak = [];
let checked = 0;
let lowest = Infinity;
for (const t of themes) {
  for (const c of THEMES.colors) {
    const v = Object.fromEntries(Object.entries({ ...base, ...themeBlock(t), ...colorBlock(t, c) })
      .filter(([, x]) => /^#|^\d+ \d+ \d+$/.test(x)).map(([k, x]) => [k.slice(2), rgb(x)]));
    const on = (alpha, color = v.ink, under = v.bg) => over(color, alpha, under);
    const card = on(0.055);
    const verse = t === 'black' && c === 'gold' ? [rgb('#1d1707'), rgb('#0d0a04')] : [on(0.12, v['hl-rgb']), on(0.05, v['hl-rgb'])];
    const check = (what, color, under, least) => {
      const r = contrast(color, under);
      checked++;
      if (least >= 4.5) lowest = Math.min(lowest, r);
      if (r < least) weak.push(`${t} + ${c}: ${what} ${r.toFixed(2)}, needs ${least}`);
    };
    for (const [name, under] of [['the island', v.bg], ['a card', card], ['a button', on(0.16)], ['a list', v.sheet]]) {
      check(`text on ${name}`, v.text, under, 7);
      check(`second text on ${name}`, v['text-2'], under, 4.5);
      if (name !== 'a button') check(`faint text on ${name}`, v['text-3'], under, 3);
    }
    check('a main button', v['on-strong'], v.strong, 7);
    for (const name of ['hl-rgb', 'green-rgb', 'blue-rgb', 'red-rgb', 'purple-rgb', 'amber-rgb']) {
      check(`${name} on the island`, v[name], v.bg, 4.5);
      check(`${name} on its own tint`, v[name], on(0.16, v[name], card), 4.5);
    }
    for (const under of [v['hero-1'], v['hero-2']]) {
      check('the next prayer', v.text, under, 7);
      check('its details', v['text-2'], under, 4.5);
      check('its label', v['hl-rgb'], under, 4.5);
      check('its bell', v['hl-rgb'], over(v['hl-rgb'], 0.16, under), 4.5);
    }
    for (const under of verse) {
      check('a verse', v.strong, under, 7);
      check('its source', v['text-2'], under, 4.5);
      check('its label', v['hl-rgb'], over(v['hl-rgb'], 0.14, under), 4.5);
    }
  }
}
report(`texts can be read in all ${themes.length * THEMES.colors.length} looks (${checked} pairs, lowest ${lowest.toFixed(1)}:1)`, weak);

// ---- colors that a theme can't change
const FIXED = ['.c-progress > i', '.ftile', '.dl-bar > i', '.dl-bar.done > i', '.switch::after', '.range::-webkit-slider-thumb', '.fps-pill'];
const rules = css.slice(css.indexOf('* { box-sizing'));
const stuck = [];
for (const line of rules.split('\n')) {
  if (/^\s*\/\*/.test(line) || FIXED.some((f) => line.startsWith(`${f} `) || line.startsWith(`${f},`))) continue;
  if (/#[0-9a-f]{3,8}\b(?![^{]*\{)|rgba?\((?!var|0 0 0 \/)/i.test(line)) stuck.push(line.trim().slice(0, 110));
}
report('no color is written straight into a rule', stuck);
const names = new Set([...css.matchAll(/(--[\w-]+):/g)].map((m) => m[1]));
const inCode = fs.readdirSync(path.join(__dirname, '../src/renderer')).filter((f) => f.endsWith('.js'))
  .map((f) => fs.readFileSync(path.join(__dirname, '../src/renderer', f), 'utf8')).join('\n');
for (const m of inCode.matchAll(/(--[\w-]+)['":]/g)) names.add(m[1]);
report('every color that is used exists', [...new Set([...css.matchAll(/var\((--[\w-]+)/g), ...inCode.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]))].filter((n) => !names.has(n)));

// ---- "Automatic"
const auto = [];
if (THEMES.resolve('auto', true) !== 'light') auto.push('light Windows');
if (THEMES.resolve('auto', false) !== 'black') auto.push('dark Windows');
if (themes.some((t) => THEMES.resolve(t, true) !== t)) auto.push('a chosen theme stays');
report('Automatic follows Windows', auto);

console.log(failed ? `\n${failed} theme test(s) failed` : '\nAll theme tests passed');
process.exit(failed ? 1 : 0);
