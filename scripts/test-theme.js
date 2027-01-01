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
const OWN_COLORS = ['light', 'glass']; // themes that need their own shades of the highlight colors
const own = (t, c) => `[data-theme="${t}"][data-hl="${c}"], [data-theme="${t}"] [data-hl="${c}"]:not([data-theme])`;
const colorBlock = (t, c) => (OWN_COLORS.includes(t) ? block(own(t, c)) : c === THEMES.DEFAULT_COLOR ? block(':root, [data-hl]') : block(`[data-hl="${c}"]`));

const missing = [];
for (const t of themes) if (!themeBlock(t)) missing.push(`theme ${t}`);
for (const c of THEMES.colors) for (const t of ['black', ...OWN_COLORS]) if (!colorBlock(t, c)) missing.push(`color ${c} on ${t}`);
for (const [, t] of css.matchAll(/^\[data-theme="(\w+)"\] \{/gm)) if (!themes.includes(t)) missing.push(`${t} is not in themes.js`);
for (const t of themes) for (const key of Object.keys(themeBlock(t) || {})) if (!(key in base)) missing.push(`${t}: ${key} is unknown`);
report('every theme and color is in the stylesheet', missing);
if (missing.length) process.exit(1);

// ---- contrast. Colors are [red, green, blue, alpha].
const color = (v) => {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
  if (!hex) { const n = v.match(/[\d.]+/g).map(Number); return [n[0], n[1], n[2], n[3] ?? 1]; }
  const h = hex[1].length === 3 ? hex[1].replace(/./g, '$&$&') : hex[1];
  return [...[0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)), 1];
};
const over = (top, alpha, under) => under.map((c, i) => (i === 3 ? 1 : top[i] * alpha + c * (1 - alpha)));
const lay = (top, under) => over(top, top[3], under);
// color-mix(in srgb, a share%, b)
const mix = (a, share, b) => {
  const alpha = a[3] * share + b[3] * (1 - share);
  return [...[0, 1, 2].map((i) => (a[i] * a[3] * share + b[i] * b[3] * (1 - share)) / alpha), alpha];
};
const light = (c) => {
  const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
const TINTS = ['hl-rgb', 'green-rgb', 'blue-rgb', 'red-rgb', 'purple-rgb', 'amber-rgb'];

const weak = [];
let checked = 0;
let lowest = Infinity;
for (const t of themes) {
  for (const c of THEMES.colors) {
    const raw = { ...base, ...themeBlock(t), ...colorBlock(t, c) };
    const get = (name) => {
      let x = raw[name];
      while (x.includes('var(')) x = x.replace(/var\((--[\w-]+)\)/g, (_, n) => raw[n]);
      // calc(1 - 0.3 * 0.6)
      return color(x.replace(/calc\(1 - ([\d.]+)(?: \* ([\d.]+))?\)/, (_, a, b) => String(1 - a * (b ?? 1))));
    };
    const v = Object.fromEntries(Object.keys(raw).filter((k) => /^(#|rgb\(|var\(|\d+ \d+ \d+$)/.test(raw[k])).map((k) => [k.slice(2), get(k)]));
    const check = (what, text, under, least) => {
      const r = contrast(text, under);
      checked++;
      if (least >= 4.5) lowest = Math.min(lowest, r);
      if (r < least) weak.push(`${t} + ${c}: ${what} ${r.toFixed(2)}, needs ${least}`);
    };
    // what is behind a see-through island can be anything, so both ends have to work
    for (const [behind, desktop] of v.bg[3] < 1 ? [[' over white', [255, 255, 255, 1]], [' over black', [0, 0, 0, 1]]] : [['', [0, 0, 0, 1]]]) {
      const closed = lay(v.bg, desktop);
      check(`text on the closed island${behind}`, v.text, closed, 7);
      check(`second text on the closed island${behind}`, v['text-2'], closed, 4.5);
      check(`faint text on the closed island${behind}`, v['text-3'], closed, 3);
      for (const name of TINTS) check(`${name} on the closed island${behind}`, v[name], closed, 4.5);

      const open = lay(v['bg-open'], desktop);
      const card = lay(v.card, open);
      for (const [name, under] of [['the island', open], ['a card', card], ['a button', over(v.ink, 0.16, open)], ['a list', v.sheet]]) {
        check(`text on ${name}${behind}`, v.text, under, 7);
        check(`second text on ${name}${behind}`, v['text-2'], under, 4.5);
        if (name !== 'a button') check(`faint text on ${name}${behind}`, v['text-3'], under, 3);
      }
      check('a main button', v['on-strong'], v.strong, 7);
      for (const name of TINTS) {
        check(`${name} on the open island${behind}`, v[name], open, 4.5);
        check(`${name} on its own tint${behind}`, v[name], over(v[name], 0.16, card), 4.5);
      }
      for (const under of [lay(v['hero-1'], open), lay(v['hero-2'], open)]) {
        check(`the next prayer${behind}`, v.text, under, 7);
        check(`its details${behind}`, v['text-2'], under, 4.5);
        check(`its label${behind}`, v['hl-rgb'], under, 4.5);
        check(`its bell${behind}`, v['hl-rgb'], over(v['hl-rgb'], 0.16, under), 4.5);
      }
      const verse = t === 'black' && c === 'gold' ? [color('#1d1707'), color('#0d0a04')] : [mix(v['hl-rgb'], 0.12, v.bg), mix(v['hl-rgb'], 0.05, v.bg)];
      for (const under of verse.map((x) => lay(x, open))) {
        check(`a verse${behind}`, v.strong, under, 7);
        check(`its source${behind}`, v['text-2'], under, 4.5);
        check(`its label${behind}`, v['hl-rgb'], over(v['hl-rgb'], 0.14, under), 4.5);
      }
    }
  }
}
report(`texts can be read in all ${themes.length * THEMES.colors.length} looks (${checked} pairs, lowest ${lowest.toFixed(1)}:1)`, weak);

// ---- colors that a theme can't change
const FIXED = ['.c-progress > i', '.ftile', '.dl-bar > i', '.dl-bar.done > i', '.switch::after', '.range::-webkit-slider-thumb', '.slider::-webkit-slider-thumb', '.fps-pill'];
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
