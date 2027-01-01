'use strict';
// The pets that can live on the closed island, one at a time: what they do, when, and how they move.
// Their drawings are in pets.js, and renderer/pet.js puts them on the island.
// `npm run test:pet` checks the rules here.
(function shared(root) {
  const PETS = typeof module !== 'undefined' && module.exports ? require('./pets') : root.PETS;

  // It runs from 70% CPU until that drops under 50%, so it doesn't start and stop all the time.
  const RUN_FROM = 70;
  const RUN_UNTIL = 50;
  // Rubbing it: so many pixels of mouse on the pet without a longer stop. It is 30 wide, so just
  // passing over it isn't enough.
  const RUB = 70;
  const RUB_STOP = 400; // ms
  const NIGHT = [23, 5]; // hours

  // The middle of the pet is the middle of the picture, so it is in the middle of the island too: most
  // lie flat on the ground, and would be at its lower edge.
  const MIDDLE = { sleep: { fanak: 62, qamar: 49, robo: 52, other: 65 }, awake: { qamar: 53 }, run: { batriq: 57 } };
  const middle = (pet, mood) => { const of = MIDDLE[mood] || {}; return of[pet] || of.other || 48; };
  const svg = (pet, mood, wear) => `<svg class="${mood}" viewBox="0 ${middle(pet, mood) - 48} 120 96" width="30" height="24" overflow="visible">${PETS.draw(pet, mood, wear)}</svg>`;
  const face = (pet) => { // to pick one in the settings
    const { view, drawing } = PETS.face(pet);
    return `<svg viewBox="${view}" width="25" height="22">${drawing}</svg>`;
  };

  // ---- movement: a few still pictures after each other, like a flip book. Nothing is drawn in
  // between, so a pet costs next to nothing. frame() says where the moving parts are in picture n.
  const move = (transform) => ({ transform });
  const fade = (opacity) => ({ opacity: String(opacity) });
  const show = (yes) => fade(yes ? 1 : 0);
  const from = (list, n) => list[Math.min(n, list.length - 1)]; // for what happens once: it ends on its last picture
  const squeeze = ([x, y]) => move(`translate(60 92) scale(${x} ${y}) translate(-60 -92)`); // on its feet
  const WAG = [-7, -4, 1, 6, 9, 6, 1, -4];
  const SWAY = [[-6, 0], [0, -4], [6, 0], [0, -4]];
  const STRIDE = [-5, 0, 5, 0];
  // jump: down, up and up, down, twice, and a rest. How wide, how high, how far off the ground
  const JUMP = [[1.07, 0.9, 0], [0.96, 1.05, -9], [1, 1, -16], [0.97, 1.03, -10], [1.07, 0.9, 0], [0.96, 1.05, -9], [1, 1, -16], [0.97, 1.03, -10], [1.05, 0.94, 0], [1, 1, 0], [1, 1, 0], [1, 1, 0]];
  const STRETCH = [[1, 1], [1.05, 0.94], [1.1, 0.87], [1.13, 0.83], [1.13, 0.83], [1.13, 0.83], [1.1, 0.87], [1.02, 0.97], [0.96, 1.05], [0.93, 1.1], [0.92, 1.11], [0.92, 1.11], [0.93, 1.1], [0.97, 1.04], [1, 1]];
  const SNEEZE = [0, -2, -4, -6, -8, -8, 10, 10, 7, 3, 0, 0, -3, -6, 9, 5, 0, 0, 0]; // leans back, and out it comes: twice
  const YAWN = [0, 0, 0, 0, 0.5, 0.8, 1, 1, 1, 1, 1, 0.8, 0.4, 0, 0, 0, 0]; // how far its mouth is open
  // the butterfly: in from the right, around, a rest on its head, and off to the left
  const FLY = [[124, 2], [114, 14], [104, 22], [97, 14], [100, 2], [108, -4], [99, -2], [88, 2], [76, -2], [66, 4], [60, 6], [60, 6], [60, 6], [60, 6], [60, 6], [60, 6], [52, -2], [40, -4], [28, 4], [17, 12], [6, 8], [-6, 0], [-16, -6]];

  const FRAMES = {
    sleep: (n) => ({
      body: move(n % 2 ? 'translate(0 92) scale(1 1.045) translate(0 -92)' : ''), // breathing
      z1: fade(n % 4 === 0 ? 0.25 : 1),
      z2: fade(n % 4 < 2 ? 0.25 : 1),
    }),
    awake: (n, wag) => ({ tail: wag(n), ...blinks(n % 20 === 19) }),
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
      ...blinks(false),
    }),
    // leans into the hand, and hearts go up one after the other
    petted: (n, wag) => ({ body: move(`rotate(${[-3, -1, 2, 3, 2, -1][n % 6]} 60 92)`), tail: wag(n), h1: rise(n), h2: rise(n + 4), h3: rise(n + 8) }),
    jump: (n) => {
      const [x, y, up] = JUMP[n % JUMP.length];
      return { body: move(`translate(60 ${92 + up}) scale(${x} ${y}) translate(-60 -92)`), s1: fade(n % 4 < 2 ? 1 : 0.2), s2: fade(n % 4 < 2 ? 0.2 : 1) };
    },
    sad: (n, wag) => ({ body: squeeze([1.01, n % 8 < 4 ? 0.96 : 0.94]), tail: wag(0), tear: { transform: `translate(0 ${(n % 8) * 2.5})`, opacity: n % 8 < 6 ? '1' : '0' } }),
    yawn: (n, wag) => {
      const wide = from(YAWN, n);
      return { body: squeeze([1, 1 + 0.05 * wide]), tail: wag(0), yawn: show(wide > 0.6), ...blinks(wide > 0) };
    },
    stretch: (n, wag) => ({ body: squeeze(from(STRETCH, n)), tail: wag(n) }),
    sneeze: (n, wag) => {
      const lean = from(SNEEZE, n);
      return { body: move(`rotate(${lean} 60 92)`), tail: wag(0), puff: show(lean > 4), ...blinks(lean < -3 || lean > 4) };
    },
    butterfly: (n, wag) => {
      const [x, y] = from(FLY, n);
      return { body: move(`rotate(${Math.round((x - 60) / 12)} 60 92)`), tail: wag(n * 2), ...blinks(n === 11), fly: move(`translate(${x} ${y}) rotate(${n % 2 ? 14 : -6})`), wings: move(`scale(${n % 2 ? 0.55 : 1} 1)`) };
    },
  };
  const blinks = (yes) => ({ open: show(!yes), blink: show(yes) });
  const rise = (n) => ({ transform: `translate(${n % 4 < 2 ? 0 : 2} ${-(n % 12) * 2})`, opacity: String(Math.max(0, 1 - (n % 12) / 10).toFixed(1)) });

  const PACE = { sleep: 1000, awake: 170, dance: 150, petted: 130, jump: 85, sad: 220, yawn: 170, stretch: 140, sneeze: 110, butterfly: 150 };
  // the small surprises, and how many pictures each takes
  const SURPRISES = { yawn: YAWN.length, stretch: STRETCH.length, sneeze: SNEEZE.length, butterfly: FLY.length };

  const PET = {
    names: PETS.names,
    moods: PETS.moods,
    svg,
    face,
    frame: (pet, mood, n) => {
      const [x, y, much] = PETS.wag(pet);
      return FRAMES[mood](n, (i) => move(`rotate(${WAG[i % 8] * much} ${x} ${y})`));
    },
    /** How long a picture stays, in ms. The harder the PC works, the faster it runs. */
    pace: (mood, cpu) => (mood === 'run' ? Math.round(150 - 0.75 * Math.min(100, Math.max(RUN_UNTIL, cpu || 0))) : PACE[mood]),
    /** Is the PC working hard? `was` is the last answer, `cpu` the use in percent (null if unknown). */
    busy: (was, cpu) => cpu != null && cpu >= (was ? RUN_UNTIL : RUN_FROM),
    mood: ({ petted, busy, playing, near }) => (petted ? 'petted' : busy ? 'run' : playing ? 'dance' : near ? 'awake' : 'sleep'),

    /** The mouse is at (x, y) on the pet, at the time `now`. `was` is the last answer. */
    rub: (was, x, y, now) => ({ x, y, at: now, way: was && now - was.at < RUB_STOP ? was.way + Math.hypot(x - was.x, y - was.y) : 0 }),
    likes: ({ way }) => way >= RUB,

    night: (hour) => hour >= NIGHT[0] || hour < NIGHT[1],

    // Small surprises: only while nothing else is going on, more often when you are near. Asleep, it
    // wakes up for one now and then. `chance` is a random number from 0 to 1.
    surprises: Object.keys(SURPRISES),
    /** How long until the next one, in ms. */
    wait: (mood, chance) => Math.round(mood === 'awake' ? 5000 + 8000 * chance : (4 + 5 * chance) * 60e3),
    /** Which one: at night it mostly yawns, and it never does the same twice, if it can help it. */
    surprise: (night, last, chance) => {
      const list = (night ? ['yawn', 'stretch'] : ['stretch', 'sneeze', 'butterfly']).filter((x) => x !== last);
      return list[Math.min(list.length - 1, Math.floor(chance * list.length))];
    },
    /** How long it takes, in ms. */
    lasts: (surprise) => SURPRISES[surprise] * PACE[surprise],
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PET;
  else root.PET = PET;
}(typeof window === 'undefined' ? globalThis : window));
