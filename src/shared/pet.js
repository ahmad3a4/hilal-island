'use strict';
// The pets that can live on the closed island, one at a time: how they move and what mood they are
// in. Their drawings are in pets.js, and renderer/pet.js puts them on the island.
// `npm run test:pet` checks the rules here.
(function shared(root) {
  const PETS = typeof module !== 'undefined' && module.exports ? require('./pets') : root.PETS;
  const MOODS = ['sleep', 'awake', 'dance', 'run'];

  // It runs from 70% CPU until that drops under 50%, so it doesn't start and stop all the time.
  const RUN_FROM = 70;
  const RUN_UNTIL = 50;

  const svg = (pet, mood) => `<svg class="${mood}" viewBox="0 0 120 96" width="35" height="28" overflow="visible">${PETS[pet][mood]().join('')}</svg>`;
  const face = (pet) => `<svg viewBox="${PETS[pet].face || '-34 -36 68 60'}" width="25" height="22">${PETS[pet].head('face')}</svg>`; // to pick one in the settings

  // ---- movement: a few still pictures after each other, like a flip book. Nothing is drawn in
  // between, so a pet costs next to nothing. frame() says where the moving parts are in picture n.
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
    awake: (n, [x, y, much]) => ({
      tail: move(`rotate(${WAG[n % 8] * much} ${x} ${y})`),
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
    names: Object.keys(PETS),
    moods: MOODS,
    svg,
    face,
    frame: (pet, mood, n) => FRAMES[mood](n, PETS[pet].wag),
    /** How long a picture stays, in ms. The harder the PC works, the faster it runs. */
    pace: (mood, cpu) => (mood === 'run' ? Math.round(150 - 0.75 * Math.min(100, Math.max(RUN_UNTIL, cpu || 0))) : { sleep: 1000, awake: 170, dance: 150 }[mood]),
    /** Is the PC working hard? `was` is the last answer, `cpu` the use in percent (null if unknown). */
    busy: (was, cpu) => cpu != null && cpu >= (was ? RUN_UNTIL : RUN_FROM),
    mood: ({ busy, playing, near }) => (busy ? 'run' : playing ? 'dance' : near ? 'awake' : 'sleep'),
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PET;
  else root.PET = PET;
}(typeof window === 'undefined' ? globalThis : window));
