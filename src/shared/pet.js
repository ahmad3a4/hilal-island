'use strict';
// Mishmish, the cat that can live on the closed island: what it looks like, how it moves and what
// mood it is in. renderer/pet.js puts it on the island. `npm run test:pet` checks the rules here.
(function shared(root) {
  // It runs from 70% CPU until that drops under 50%, so it doesn't start and stop all the time.
  const RUN_FROM = 70;
  const RUN_UNTIL = 50;

  const COAT = '#F9A74F';
  const STRIPE = '#DB7A2B';
  const FAR = '#D98A3C'; // the legs on the other side, and the edge of a sleeping tail
  const CREAM = '#FFEBD2';
  const PINK = '#FF93A4';
  const NOSE = '#E8607A';
  const MOUTH = '#B8324C';
  const INK = '#2A1710';

  // Every picture is 120 x 96 and stands on y = 92. A part with a name (data-p) moves, see frame().
  const line = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const fill = (d, color) => `<path d="${d}" fill="${color}"/>`;
  const oval = (x, y, rx, ry, color, cls) => `<ellipse${cls ? ` class="${cls}"` : ''} cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}"/>`;
  const part = (name, ...inner) => `<g data-p="${name}">${inner.join('')}</g>`;
  const at = (transform, inner) => `<g transform="${transform}">${inner}</g>`;
  const paw = (x, y, rx, ry) => oval(x, y, rx, ry, CREAM, 'paw');

  function eyes(mood) {
    const closed = (bend) => [-12.5, 12.5].map((x) => line(`M${x - 5},${bend > 0 ? 1 : 2.5} Q${x},${bend} ${x + 5},${bend > 0 ? 1 : 2.5}`, INK, 3.2)).join('');
    if (mood === 'sleep') return closed(6);
    if (mood === 'dance') return closed(-5);
    const open = [-12.5, 12.5].map((x) => oval(x, 0, 4.2, 5.6, INK) + oval(x + 1.4, -2, 1.7, 1.7, '#fff')).join('');
    return part('open', open) + part('blink', closed(3));
  }

  function head(mood) {
    const ear = (s) => fill(`M${27.5 * s},-4 L${26 * s},-28 Q${25 * s},-34.5 ${19.5 * s},-31.5 L${3 * s},-19 Z`, COAT)
      + fill(`M${23 * s},-13 L${22 * s},-25.5 L${11.5 * s},-18 Z`, PINK);
    return [
      ear(-1), ear(1),
      fill('M-31,4 C-31,-12 -17,-22 0,-22 C17,-22 31,-12 31,4 C31,16 16,21.5 0,21.5 C-16,21.5 -31,16 -31,4Z', COAT),
      line('M0,-21 L0,-13', STRIPE, 4.5), line('M-8,-20 L-7,-15', STRIPE, 4), line('M8,-20 L7,-15', STRIPE, 4),
      oval(0, 11, 13, 9, CREAM),
      `<g opacity=".75">${oval(-22.5, 9.5, 4.6, 3.2, PINK)}${oval(22.5, 9.5, 4.6, 3.2, PINK)}</g>`,
      eyes(mood),
      fill('M-3.4,5.6 Q0,4.4 3.4,5.6 Q2.4,9.4 0,9.6 Q-2.4,9.4 -3.4,5.6Z', NOSE),
      mood === 'dance' ? fill('M-5,11.5 Q0,13 5,11.5 Q4.5,18 0,18 Q-4.5,18 -5,11.5Z', MOUTH)
        : line('M-5,12 Q-2.4,15 0,12 Q2.4,15 5,12', INK, 2),
    ].join('');
  }

  const note = (x, y, color) => at(`translate(${x} ${y})`, oval(0, 12, 4.8, 3.8, color) + line('M4,11 L4,-3 Q10,-1 10,5', color, 2.8));
  const zed = (x, y, size) => at(`translate(${x} ${y})`, line(`M0,0 L${size},0 L0,${size + 1} L${size},${size + 1}`, 'var(--pet-z)', 3.2));

  const DRAW = {
    sleep: () => [
      part('body', fill('M34,92 C24,90 22,72 30,64 C42,53 66,49 86,56 C106,63 113,80 104,89 C102,91.5 98,92 94,92 Z', COAT),
        line('M70,54 L68,63', STRIPE, 4.5), line('M83,56 L80,65', STRIPE, 4.5), line('M95,62 L90,70', STRIPE, 4.5)),
      line('M104,78 C103,88 86,86.5 70,86', FAR, 13.5), line('M104,78 C103,88 86,86.5 70,86', COAT, 10), line('M78,86.2 L70,86', STRIPE, 10),
      at('translate(40 70) rotate(-7)', head('sleep')),
      part('z1', zed(80, 36, 8)), part('z2', zed(93, 17, 11)),
    ],
    awake: () => [
      part('tail', line('M78,85 C100,90 109,74 100,58', COAT, 10), line('M102.6,64 L100,58', STRIPE, 10)),
      fill('M33,86 C31,68 42,52 59,52 C76,52 87,68 85,86 C84,91 80,92 76,92 L42,92 C38,92 34,91 33,86Z', COAT),
      line('M81,68 L74,70', STRIPE, 4.5), line('M84,78 L76,79', STRIPE, 4.5), line('M37,68 L44,70', STRIPE, 4.5), line('M34,78 L42,79', STRIPE, 4.5),
      oval(59, 77, 12, 13, CREAM), paw(49, 88.5, 8.5, 4.8), paw(69, 88.5, 8.5, 4.8),
      at('translate(59 37)', head('awake')),
    ],
    dance: () => [
      part('n1', note(103, 14, 'var(--blue)')), part('n2', note(6, 22, 'var(--purple)')),
      part('body',
        line('M70,80 C90,88 102,78 100,64', COAT, 10), line('M100.5,68 L100,62', STRIPE, 10),
        line('M52,82 L45,89', COAT, 11), line('M68,82 L78,87', COAT, 11),
        line('M47,64 L27,53', COAT, 10), line('M73,64 L93,51', COAT, 10), paw(26, 52.5, 5, 5), paw(94, 50.5, 5, 5),
        fill('M43,58 C39,76 44,89 60,89 C76,89 81,76 77,58 Z', COAT), oval(60, 76, 11, 11, CREAM),
        at('translate(60 38) rotate(7)', head('dance'))),
    ],
    run: () => [
      part('dust', oval(7, 88, 4.5, 3.6, 'var(--text-3)'), oval(0, 82, 2.6, 2.2, 'var(--text-3)')),
      part('body',
        line('M28,60 C15,58 9,49 9,38', COAT, 10), line('M9,42 L9,37', STRIPE, 10),
        part('legB', line('M36,70 L20,84', FAR, 9)), part('legA', line('M68,70 L86,85', FAR, 9)),
        fill('M21,62 C23,48 48,45 70,49 C84,52 86,66 78,73 C68,79 48,77 38,77 C28,77 20,73 21,62Z', COAT),
        line('M38,49 L37,58', STRIPE, 4.5), line('M49,47.5 L48.5,57', STRIPE, 4.5),
        fill('M40,77 C50,70 64,70 76,74 C68,79 48,77 40,77Z', CREAM),
        part('legA', line('M33,70 L34,87', COAT, 9.5)), part('legB', line('M72,70 L74,87', COAT, 9.5)),
        at('translate(88 42) rotate(-4) scale(.94)', head('run'))),
    ],
  };

  const svg = (mood) => `<svg class="${mood}" viewBox="0 0 120 96" width="35" height="28" overflow="visible">${DRAW[mood]().join('')}</svg>`;

  // ---- movement: a few still pictures after each other, like a flip book. Nothing is drawn in
  // between, so the cat costs next to nothing. frame() says where the moving parts are in picture n.
  const move = (transform) => ({ transform });
  const fade = (opacity) => ({ opacity: String(opacity) });
  const WAG = [-7, -4, 1, 6, 9, 6, 1, -4];
  const SWAY = [[-6, 0], [0, -4], [6, 0], [0, -4]];
  const STRIDE = [-5, 0, 5, 0];

  const FRAMES = {
    sleep: (n) => ({
      body: move(n % 2 ? 'translate(0 92) scale(1 1.045) translate(0 -92)' : ''), // breathing
      z1: fade(n % 4 === 0 ? 0.25 : 1),
      z2: fade(n % 4 < 2 ? 0.25 : 1),
    }),
    awake: (n) => ({
      tail: move(`rotate(${WAG[n % 8]} 80 86)`),
      open: fade(n % 20 === 19 ? 0 : 1),
      blink: fade(n % 20 === 19 ? 1 : 0),
    }),
    dance: (n) => ({
      body: move(`rotate(${SWAY[n % 4][0]} 60 92) translate(0 ${SWAY[n % 4][1]})`),
      n1: fade(n % 4 < 2 ? 1 : 0.4),
      n2: fade(n % 4 < 2 ? 0.4 : 1),
    }),
    run: (n) => ({
      body: move(`translate(0 ${n % 2 ? -3 : 0})`),
      legA: move(`translate(${STRIDE[n % 4]} 0) rotate(${-STRIDE[n % 4]} 52 68)`),
      legB: move(`translate(${-STRIDE[n % 4]} 0) rotate(${STRIDE[n % 4]} 52 68)`),
      dust: fade(n % 4 < 2 ? 0.9 : 0.3),
      open: fade(1),
      blink: fade(0),
    }),
  };

  const PET = {
    moods: Object.keys(DRAW),
    svg,
    frame: (mood, n) => FRAMES[mood](n),
    /** How long a picture stays, in ms. The harder the PC works, the faster it runs. */
    pace: (mood, cpu) => (mood === 'run' ? Math.round(150 - 0.75 * Math.min(100, Math.max(RUN_UNTIL, cpu || 0))) : { sleep: 1000, awake: 170, dance: 150 }[mood]),
    /** Is the PC working hard? `was` is the last answer, `cpu` the use in percent (null if unknown). */
    busy: (was, cpu) => cpu != null && cpu >= (was ? RUN_UNTIL : RUN_FROM),
    mood: ({ busy, playing, near }) => (busy ? 'run' : playing ? 'dance' : near ? 'awake' : 'sleep'),
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PET;
  else root.PET = PET;
}(typeof window === 'undefined' ? globalThis : window));
