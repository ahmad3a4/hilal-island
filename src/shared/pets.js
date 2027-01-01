'use strict';
// What the pets on the closed island look like. Each has four poses, made of simple shapes: lie, sit,
// up (on two legs, arms in the air) and run. A pose gets a face, and what the pet wears: a headset
// in a call, a blanket at night. How they move, and when they do what, is in pet.js.
//
// Every picture is 120 x 96 and stands on y = 92. A part with a name (data-p) moves:
//   body              all of it, or what breathes while it lies
//   tail              whatever it wags when it sits, around the point `wag`
//   open, blink       the two looks of the eyes
//   yawn, tear        on the face, for those moods
//   legA, legB        when it runs
//   and the things around it: z1 z2, n1 n2 (notes), dust, h1 h2 h3 (hearts), s1 s2 (sparks), puff, fly, wings
(function shared(root) {
  const line = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const fill = (d, color) => `<path d="${d}" fill="${color}"/>`;
  const thick = (d, color, width) => `<path d="${d}" fill="${color}" stroke="${color}" stroke-width="${width}" stroke-linejoin="round"/>`; // with round corners
  const oval = (x, y, rx, ry, color) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}"/>`;
  const box = (x, y, width, height, r, color) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${r}" fill="${color}"/>`;
  const part = (name, ...inner) => `<g data-p="${name}">${inner.join('')}</g>`;
  const at = (transform, ...inner) => `<g transform="${transform}">${inner.join('')}</g>`;
  const turned = (angle, x, y, inner) => at(`rotate(${angle} ${x} ${y})`, inner);
  const soft = (opacity, ...inner) => `<g opacity="${opacity}">${inner.join('')}</g>`;

  const MOUTH = '#B8324C';

  // faces: sleep, calm (eyes shut), awake, happy, laugh, yawn, sad, and still: awake for a picture that doesn't move
  function eyes(p, face, dx, y, rx, ry) {
    const both = (draw) => draw(-dx) + draw(dx);
    const closed = (bend) => both((x) => line(`M${x - 5},${y + (bend > 0 ? 1 : 2.5)} Q${x},${y + bend} ${x + 5},${y + (bend > 0 ? 1 : 2.5)}`, p.ink, 3.2));
    if (face === 'sleep' || face === 'calm') return closed(6);
    if (face === 'laugh' || face === 'happy') return closed(-5);
    const open = both((x) => (p.eyes ? oval(x, y, 6, 6.6, p.ink) + oval(x, y, 4.9, 5.5, p.eyes) + oval(x, y, 2.5, 4.4, p.ink) : oval(x, y, rx, ry, p.ink)) + oval(x + 1.4, y - 2, 1.7, 1.7, '#fff'));
    if (face === 'still') return open;
    if (face === 'sad') return open + both((x) => line(`M${x - 4.5 * Math.sign(x)},${y - 11.5} L${x + 4.5 * Math.sign(x)},${y - 8}`, p.ink, 2.6)) + tear(dx + 2, y + 8);
    return part('open', open) + part('blink', closed(3));
  }
  const tear = (x, y) => part('tear', fill(`M${x},${y - 4.5} Q${x + 5},${y + 5} ${x},${y + 5} Q${x - 5},${y + 5} ${x},${y - 4.5}Z`, '#5DB8FF'));
  // `calm` and `laugh` are its usual mouths, (x, y) is the middle of them
  const mouth = (p, face, x, y, calm, laugh) => (face === 'laugh' ? laugh
    : face === 'sad' ? line(`M${x - 5},${y + 2.5} Q${x},${y - 3.5} ${x + 5},${y + 2.5}`, p.ink, 2.2)
    : face === 'yawn' ? calm + part('yawn', oval(x, y + 2, 6.4, 7.4, '#7D1F36'), oval(x, y + 6, 4, 2.9, '#FF8DA1'))
    : calm);

  // the headset goes over the head: `width` to each side, `top` is its highest point, y the ears
  function headset([width, top, y]) {
    const peak = y + (top - y) / 0.75;
    const band = `M${-width},${y} C${-width},${peak} ${width},${peak} ${width},${y}`;
    const arm = `M${-width},${y + 7} Q${-width + 1},${y + 17} ${-width + 13},${y + 17}`;
    const cup = (x) => box(x - 6.5, y - 9.5, 13, 20, 6.5, '#EEF1FA') + box(x - 4.5, y - 7.5, 9, 16, 4.5, '#2B3350') + oval(x, y + 0.5, 2.3, 4, '#3DDC97');
    return line(band, '#EEF1FA', 7.5) + line(band, '#2B3350', 4) + line(arm, '#EEF1FA', 5.5) + line(arm, '#2B3350', 2.6) + cup(-width) + cup(width);
  }
  // the blanket for the night: its shape, its upper edge, and where its dots are
  const blanket = (shape, edge, ...dots) => part('body', fill(shape, '#7C5CE0'), line(edge, '#A88DF5', 5), dots.map(([x, y]) => oval(x, y, 2.6, 2.6, '#D9CCFF')).join(''));
  const LONG = () => blanket('M62,59 C76,51 94,54 104,62 C114,72 116,87 110,93 L56,93 C62,84 64,70 62,59Z', 'M62,59 C64,70 62,84 56,92', [76, 66], [89, 68], [82, 78], [97, 79], [72, 86], [88, 88]);

  const cheeks = (p, x, y, rx, ry) => soft('.75', oval(-x, y, rx, ry, p.pink), oval(x, y, rx, ry, p.pink));

  const note = (x, y, color) => at(`translate(${x} ${y})`, oval(0, 12, 4.8, 3.8, color), line('M4,11 L4,-3 Q10,-1 10,5', color, 2.8));
  const heart = (name, x, y, size) => part(name, at(`translate(${x} ${y}) scale(${size})`, thick('M0,6 C-9,-1 -6,-8 0,-4 C6,-8 9,-1 0,6Z', '#FF5F86', 2)));
  const hearts = () => heart('h1', 12, 46, 1.5) + heart('h2', 108, 40, 1.7) + heart('h3', 20, 22, 1.3);
  const spark = (name, x, y) => part(name, at(`translate(${x} ${y})`, thick('M0,-8 L2,-2 L8,0 L2,2 L0,8 L-2,2 L-8,0 L-2,-2Z', '#FFC94A', 1.5)));
  const sparks = () => spark('s1', 8, 30) + spark('s2', 112, 26);
  const puff = () => part('puff', oval(103, 44, 7, 6, 'var(--pet-z)'), oval(116, 37, 5, 4.4, 'var(--pet-z)'), oval(117, 50, 4.4, 3.8, 'var(--pet-z)'));
  const butterfly = () => part('fly', part('wings', oval(-7, -4, 7.4, 6.6, '#FF7EB6'), oval(7, -4, 7.4, 6.6, '#FF7EB6'), oval(-5.6, 5.4, 5.2, 4.6, '#FFB13D'), oval(5.6, 5.4, 5.2, 4.6, '#FFB13D')), line('M0,-6 L0,7', '#7A4A8C', 3));
  const notes = (x1, y1, x2, y2) => part('n1', note(x1, y1, 'var(--blue)')) + part('n2', note(x2, y2, 'var(--purple)'));
  const zed = (x, y, size) => at(`translate(${x} ${y})`, line(`M0,0 L${size},0 L0,${size + 1} L${size},${size + 1}`, 'var(--pet-z)', 3.2));
  const zzz = (x, y) => part('z1', zed(x, y, 8)) + part('z2', zed(x + 13, y - 19, 11));
  const dust = () => part('dust', oval(7, 88, 4.5, 3.6, 'var(--text-3)'), oval(0, 82, 2.6, 2.2, 'var(--text-3)'));

  // the bodies of those with four legs
  const LYING = 'M34,92 C24,90 22,72 30,64 C42,53 66,49 86,56 C106,63 113,80 104,89 C102,91.5 98,92 94,92 Z';
  const SITTING = 'M33,86 C31,68 42,52 59,52 C76,52 87,68 85,86 C84,91 80,92 76,92 L42,92 C38,92 34,91 33,86Z';
  const UPRIGHT = 'M43,58 C39,76 44,89 60,89 C76,89 81,76 77,58 Z';
  const RUNNING = 'M21,62 C23,48 48,45 70,49 C84,52 86,66 78,73 C68,79 48,77 38,77 C28,77 20,73 21,62Z';

  // ---------------------------------------------------------------- the cats
  // coat, its stripes, far: the legs on the other side and the edge of a sleeping tail, cream: the
  // belly and paws. Kiwi also has green eyes, and a collar with a slice of kiwi on it.
  function cat(colors) {
    const p = { pink: '#FF93A4', ink: '#2A1710', ...colors };
    // the collar: a line, and at its lowest point the slice of kiwi
    const collar = (d, x, y) => (p.collar ? line(d, p.collar, 4.5) + oval(x, y, 6, 6, '#8A5A35') + oval(x, y, 4.7, 4.7, '#9BDB55') + oval(x, y, 1.9, 1.9, '#FBFFE8') : '');
    const head = (face, wear = {}) => {
      const ear = (s) => fill(`M${27.5 * s},-4 L${26 * s},-28 Q${25 * s},-34.5 ${19.5 * s},-31.5 L${3 * s},-19 Z`, p.coat)
        + fill(`M${23 * s},-13 L${22 * s},-25.5 L${11.5 * s},-18 Z`, p.pink);
      return [
        ear(-1), ear(1),
        fill('M-31,4 C-31,-12 -17,-22 0,-22 C17,-22 31,-12 31,4 C31,16 16,21.5 0,21.5 C-16,21.5 -31,16 -31,4Z', p.coat),
        line('M0,-21 L0,-13', p.stripe, 4.5), line('M-8,-20 L-7,-15', p.stripe, 4), line('M8,-20 L7,-15', p.stripe, 4),
        oval(0, 11, 13, 9, p.cream),
        cheeks(p, 22.5, 9.5, 4.6, 3.2),
        eyes(p, face, 12.5, 0, 4.2, 5.6),
        fill('M-3.4,5.6 Q0,4.4 3.4,5.6 Q2.4,9.4 0,9.6 Q-2.4,9.4 -3.4,5.6Z', '#E8607A'),
        mouth(p, face, 0, 13, line('M-5,12 Q-2.4,15 0,12 Q2.4,15 5,12', p.ink, 2), fill('M-5,11.5 Q0,13 5,11.5 Q4.5,18 0,18 Q-4.5,18 -5,11.5Z', MOUTH)),
        wear.headset ? headset([31, -25, 3]) : '',
      ].join('');
    };
    return {
      head,
      wag: [80, 86, 1],
      lie: (face, wear) => [
        part('body', fill(LYING, p.coat), line('M70,54 L68,63', p.stripe, 4.5), line('M83,56 L80,65', p.stripe, 4.5), line('M95,62 L90,70', p.stripe, 4.5)),
        line('M104,78 C103,88 86,86.5 70,86', p.far, 13.5), line('M104,78 C103,88 86,86.5 70,86', p.coat, 10), line('M78,86.2 L70,86', p.stripe, 10),
        wear.blanket ? LONG() : '',
        at('translate(40 70) rotate(-7)', head(face, wear)),
      ],
      sit: (face, wear) => [
        part('tail', line('M78,85 C100,90 109,74 100,58', p.coat, 10), line('M102.6,64 L100,58', p.stripe, 10)),
        fill(SITTING, p.coat),
        line('M81,68 L74,70', p.stripe, 4.5), line('M84,78 L76,79', p.stripe, 4.5), line('M37,68 L44,70', p.stripe, 4.5), line('M34,78 L42,79', p.stripe, 4.5),
        oval(59, 77, 12, 13, p.cream), oval(49, 88.5, 8.5, 4.8, p.cream), oval(69, 88.5, 8.5, 4.8, p.cream),
        collar('M42,59 Q59,69 76,59', 59, 66.5),
        at('translate(59 37)', head(face, wear)),
      ],
      up: (face, wear) => [
        part('body',
          line('M70,80 C90,88 102,78 100,64', p.coat, 10), line('M100.5,68 L100,62', p.stripe, 10),
          line('M52,82 L45,89', p.coat, 11), line('M68,82 L78,87', p.coat, 11),
          line('M47,64 L27,53', p.coat, 10), line('M73,64 L93,51', p.coat, 10), oval(26, 52.5, 5, 5, p.cream), oval(94, 50.5, 5, 5, p.cream),
          fill(UPRIGHT, p.coat), oval(60, 76, 11, 11, p.cream),
          collar('M43,61 Q58,71 76,62', 57.5, 68),
          at('translate(60 38) rotate(7)', head(face, wear))),
      ],
      run: (face, wear) => [
        part('body',
          line('M28,60 C15,58 9,49 9,38', p.coat, 10), line('M9,42 L9,37', p.stripe, 10),
          part('legB', line('M36,70 L20,84', p.far, 9)), part('legA', line('M68,70 L86,85', p.far, 9)),
          fill(RUNNING, p.coat),
          line('M38,49 L37,58', p.stripe, 4.5), line('M49,47.5 L48.5,57', p.stripe, 4.5),
          fill('M40,77 C50,70 64,70 76,74 C68,79 48,77 40,77Z', p.cream),
          part('legA', line('M33,70 L34,87', p.coat, 9.5)), part('legB', line('M72,70 L74,87', p.coat, 9.5)),
          collar('M62,50 Q64,66 82,68', 76, 70),
          at('translate(88 42) rotate(-4) scale(.94)', head(face, wear))),
      ],
    };
  }

  // ---------------------------------------------------------------- Fanak, the desert fox
  function fox() {
    const p = { coat: '#F3BE78', paw: '#7A4A2C', far: '#CF9650', cream: '#FFEACB', pink: '#F7A99A', ink: '#241510' };
    const head = (face, wear = {}) => {
      const ear = (s) => fill(`M${24 * s},-3 C${37 * s},-16 ${39 * s},-35 ${32 * s},-39 C${22 * s},-40 ${6 * s},-28 ${3 * s},-16 Z`, p.coat)
        + fill(`M${23 * s},-10 C${31 * s},-19 ${33 * s},-30 ${29.5 * s},-33 C${22 * s},-32 ${12 * s},-24 ${10 * s},-16 Z`, p.pink);
      return [
        ear(-1), ear(1),
        thick('M-25,-4 C-24,-15 -14,-20 0,-20 C14,-20 24,-15 25,-4 L31.5,9 C25,11.5 17,13.5 11,18 C7,21.5 3.5,23.5 0,23.5 C-3.5,23.5 -7,21.5 -11,18 C-17,13.5 -25,11.5 -31.5,9 Z', p.coat, 2),
        thick('M-31.5,9 C-22,2 -7,2.5 0,9 C7,2.5 22,2 31.5,9 C25,11.5 17,13.5 11,18 C7,21.5 3.5,23.5 0,23.5 C-3.5,23.5 -7,21.5 -11,18 C-17,13.5 -25,11.5 -31.5,9 Z', p.cream, 2),
        eyes(p, face, 11.5, -2, 4.2, 5.6),
        oval(0, 13.5, 4.4, 3.3, p.ink),
        mouth(p, face, 0, 18, line('M-3,18.6 Q0,20.6 3,18.6', p.ink, 1.7), fill('M-3.6,17.5 Q0,18.6 3.6,17.5 Q3,21.6 0,21.6 Q-3,21.6 -3.6,17.5Z', MOUTH)),
        wear.headset ? headset([28, -23, 0]) : '',
      ].join('');
    };
    return {
      head,
      face: '-37 -42 74 68',
      wag: [80, 86, 1],
      lie: (face, wear) => [
        part('body', fill(LYING, p.coat)),
        fill('M110,76 C113,90 102,95 88,94 C76,94 66,90 58,83 C70,79 78,78 88,79 C96,80 102,78 103,72 Z', p.far),
        fill('M108,77 C110,88 100,92.5 88,92 C77,91.5 69,89 62,84 C72,81 79,80.5 88,81.5 C97,82.5 103,80 104.5,74 Z', p.coat),
        fill('M77,90.6 C70,89.2 66,87 62,84 C67,82.4 71,81.5 76,81.2 C73.6,84 74,88 77,90.6Z', p.cream),
        wear.blanket ? LONG() : '',
        at('translate(40 70) rotate(-7)', head(face, wear)),
      ],
      sit: (face, wear) => [
        part('tail', fill('M74,78 C86,80 90,72 90,61 C90,51 97,44 106,43 C115,57 114,77 101,87 C92,93 80,92 74,91Z', p.coat),
          fill('M90.2,57 C91.6,49 98,44 106,43 C109.6,48.6 111.4,54.6 111.4,61 C106,56 103,63 99,57 C96,62 93,55 90.2,57Z', p.cream)),
        fill(SITTING, p.coat), oval(59, 77, 12, 13, p.cream), oval(49, 88.5, 8.5, 4.8, p.cream), oval(69, 88.5, 8.5, 4.8, p.cream),
        at('translate(59 42)', head(face, wear)),
      ],
      up: (face, wear) => [
        part('body',
          fill('M68,66 C80,71 87,69 89,62 C90,52 97,46 106,45 C113,58 112,76 100,86 C90,92 76,91 68,88Z', p.coat),
          fill('M89.6,58 C91.5,50 98,46 106,45 C109,50 110.4,56 110.2,62 C105,57 102,64 98,58 C95,63 92,56 89.6,58Z', p.cream),
          line('M52,82 L45,89', p.coat, 11), line('M68,82 L78,87', p.coat, 11),
          line('M47,68 L25,58', p.coat, 10), line('M73,68 L93,64', p.coat, 10), oval(23, 57, 5.4, 5.4, p.paw), oval(95, 63.5, 5.4, 5.4, p.paw),
          fill(UPRIGHT, p.coat), oval(60, 76, 11, 11, p.cream),
          at('translate(60 43) rotate(7)', head(face, wear))),
      ],
      run: (face, wear) => [
        part('body',
          fill('M34,52 C26,52 22,46 19,38 C15,30 7,27 0,29 C-4,42 0,56 12,64 C20,69 28,68 34,66Z', p.coat),
          fill('M17.5,34.5 C13.5,29 6,27.4 0,29 C-1.6,34 -1.8,39 -0.8,44 C4,40 5,47 9,41 C12,45 14,36 17.5,34.5Z', p.cream),
          part('legB', line('M36,70 L20,84', p.far, 9)), part('legA', line('M68,70 L86,85', p.far, 9)),
          fill(RUNNING, p.coat), fill('M40,77 C50,70 64,70 76,74 C68,79 48,77 40,77Z', p.cream),
          part('legA', line('M33,70 L34,87', p.coat, 9.5)), part('legB', line('M72,70 L74,87', p.coat, 9.5)),
          at('translate(88 47) rotate(-4) scale(.94)', head(face, wear))),
      ],
    };
  }

  // ---------------------------------------------------------------- Qamar, the moon
  // A fat crescent with a face. A star hangs from its tip, and swings while it is awake.
  function moon() {
    const p = { coat: '#FFD76A', dark: '#F0AE3C', far: '#D9922C', pink: '#FF9E7A', ink: '#3A2408', star: '#F9BE45', cap: '#5B7BFF', fur: '#DDE5FF' };
    const head = (face, wear = {}) => [
      thick('M12.5,-31.6 A34,34 0 1 0 33.4,6.4 A22,22 0 1 1 12.5,-31.6Z', p.coat, 5),
      soft('.55', fill('M-33,8 A34,34 0 0 0 33,8 A42,42 0 0 1 -33,8Z', p.dark)),
      soft('.45', oval(-20, -17, 4, 3, p.dark), oval(-8, -24, 2.6, 2.1, p.dark)),
      at(face === 'sleep' ? 'translate(-13 7) scale(.94)' : 'translate(-13 8)',
        eyes(p, face, 8.5, 0, 3.9, 5.2), cheeks(p, 13.8, 8.5, 3.4, 2.5),
        mouth(p, face, 0, 10, line('M-4,9 Q0,12.6 4,9', p.ink, 2.4), fill('M-5,8 Q0,9.5 5,8 Q4.4,15 0,15 Q-4.4,15 -5,8Z', '#B5482A'))),
      wear.headset ? headset([36, -37, 6]) : '',
    ].join('');
    const star = line('M13,-30 L21,-14', p.star, 1.6)
      + at('translate(22 -7) scale(.95)', thick('M0,-8 L2.4,-2.8 L8,-2.3 L3.8,1.5 L5,7 L0,4.2 L-5,7 L-3.8,1.5 L-8,-2.3 L-2.4,-2.8Z', p.star, 2));
    return {
      head,
      face: '-38 -38 76 76',
      wag: [69, 18, 2],
      zzz: [86, 34],
      notes: [101, 12, 4, 18],
      lie: (face, wear) => [
        part('body',
          at('translate(54 56) rotate(16)', head(face, wear)),
          wear.headset ? '' : at('translate(29 29) rotate(-16)', fill('M0,0 C2,-16 18,-22 34,-14 C40,-10 45,-3 45,3 C38,2 34,-2 30,-6 C31,0 30,4 29,7 Z', p.cap), line('M0,1 L28,9', p.fur, 6.5), oval(45, 5, 5, 5, p.fur))),
        wear.blanket ? blanket('M17,80 Q52,69 93,76 Q96,93 82,93 L28,93 Q16,92 17,80Z', 'M17,80 Q52,69 93,76', [32, 85], [48, 82], [62, 87], [78, 83]) : '',
      ],
      sit: (face, wear) => [
        oval(44, 88, 10, 5, p.far), oval(66, 88, 10, 5, p.far),
        at('translate(56 48)', head(face, wear)),
        part('tail', at('translate(56 48)', star)),
      ],
      up: (face, wear) => [
        part('body',
          line('M44,78 L41,86', p.far, 7), line('M64,80 L70,85', p.far, 7), oval(38, 89, 8.5, 4.8, p.far), turned(-16, 75, 87, oval(75, 87, 8.5, 4.8, p.far)),
          line('M26,52 L13,42', p.dark, 7), oval(12, 41, 4.8, 4.8, p.dark), line('M80,60 L96,49', p.dark, 7), oval(97, 48, 4.8, 4.8, p.dark),
          at('translate(54 45) rotate(-9)', head(face, wear), star)),
      ],
      run: (face, wear) => [
        part('body',
          part('legB', line('M46,74 L32,82', p.far, 7), turned(-38, 28, 80, oval(28, 80, 4.8, 8, p.far))),
          part('legA', line('M64,76 L78,85', p.far, 7), oval(84, 87.5, 8.5, 4.8, p.far)),
          line('M34,54 L21,62', p.dark, 7), oval(20, 62.5, 4.8, 4.8, p.dark), line('M84,58 L97,50', p.dark, 7), oval(98, 49.5, 4.8, 4.8, p.dark),
          at('translate(58 45) rotate(12)', head(face, wear), star)),
      ],
    };
  }

  // ---------------------------------------------------------------- Dino, the dinosaur
  function dinosaur() {
    const p = { coat: '#74D480', far: '#4FB064', cream: '#EAF8C8', pink: '#FF9EB0', ink: '#14301C', spike: '#FFC15A' };
    const spike = (x, y, angle, size) => at(`translate(${x} ${y}) rotate(${angle}) scale(${size})`, thick('M-6,2 L0,-9 L6,2Z', p.spike, 2.4));
    const head = (face, wear = {}) => [
      spike(-13, -20, -24, 0.95), spike(0, -23, 0, 1.15), spike(13, -20, 24, 0.95),
      fill('M-29,1 C-29,-15 -16,-22 0,-22 C16,-22 29,-15 29,1 C33,6 31,21 0,21.5 C-31,21 -33,6 -29,1Z', p.coat),
      fill('M-28,10 C-20,4 20,4 28,10 C27,18 16,21 0,21.5 C-16,21 -27,18 -28,10Z', p.cream),
      eyes(p, face, 13, -3, 4.2, 5.6), cheeks(p, 23, 6.5, 4.4, 3),
      oval(-3.6, 8.6, 1.5, 1.3, p.ink), oval(3.6, 8.6, 1.5, 1.3, p.ink),
      mouth(p, face, 0, 14, line('M-9,12.5 Q0,18 9,12.5', p.ink, 2), fill('M-8,12 Q0,14 8,12 Q6.5,18.6 0,18.6 Q-6.5,18.6 -8,12Z', MOUTH)),
      wear.headset ? headset([30, -25, 0]) : '',
    ].join('');
    return {
      head,
      wag: [78, 86, 0.5],
      zzz: [82, 32],
      notes: [103, 12, 5, 20],
      lie: (face, wear) => [
        part('body', spike(66, 52, -12, 1), spike(80, 54, 12, 1), spike(93, 61, 32, 0.9), fill(LYING, p.coat)),
        line('M104,78 C103,88 88,87 72,86.5', p.far, 14.5), line('M104,78 C103,88 88,87 72,86.5', p.coat, 11),
        wear.blanket ? LONG() : '',
        at('translate(40 70) rotate(-7)', head(face, wear)),
      ],
      sit: (face, wear) => [
        part('tail', spike(86, 78, 8, 0.8), spike(97, 80, 14, 0.7), fill('M74,72 C86,76 98,82 113,70 C114,86 100,93 76,92Z', p.coat)),
        fill(SITTING, p.coat), oval(59, 77, 13, 14, p.cream), oval(48, 88.5, 9, 4.8, p.coat), oval(70, 88.5, 9, 4.8, p.coat),
        line('M44,70 L49,74', p.far, 6), line('M74,70 L69,74', p.far, 6),
        at('translate(59 38)', head(face, wear)),
      ],
      up: (face, wear) => [
        part('body',
          spike(88, 75, 14, 0.8), spike(99, 68, 34, 0.7), fill('M70,74 C86,80 98,74 108,58 C112,78 96,92 70,88Z', p.coat),
          line('M52,82 L45,88', p.coat, 12), line('M68,82 L78,86', p.coat, 12), line('M46,64 L29,55', p.coat, 9), line('M74,64 L91,53', p.coat, 9),
          fill(UPRIGHT, p.coat), oval(60, 75, 12, 12, p.cream),
          at('translate(60 39) rotate(7)', head(face, wear))),
      ],
      run: (face, wear) => [
        part('body',
          spike(13, 45, -40, 0.7), spike(25, 50, -22, 0.8), fill('M40,50 C24,54 12,48 1,35 C-2,56 14,72 34,72Z', p.coat),
          part('legB', line('M40,72 L26,84', p.far, 10)), part('legA', line('M62,72 L80,85', p.far, 10)),
          spike(39, 47, -10, 1), spike(52, 44.5, 0, 1),
          fill('M24,62 C26,48 48,45 70,49 C84,52 86,68 76,75 C66,80 46,79 38,78 C28,77 23,72 24,62Z', p.coat), fill('M42,78 C52,70 64,71 76,75 C66,80 50,79 42,78Z', p.cream),
          part('legA', line('M37,72 L38,87', p.coat, 11)), part('legB', line('M68,72 L70,87', p.coat, 11)), line('M78,68 L86,72', p.coat, 7),
          at('translate(88 43) rotate(-4) scale(.94)', head(face, wear))),
      ],
    };
  }

  // ---------------------------------------------------------------- Batriq, the penguin
  // It doesn't run but slides on its belly, and awake it is the head that moves.
  function penguin() {
    const p = { coat: '#6C9BF5', dark: '#4A78D6', cream: '#FFFFFF', pink: '#FF9EB0', ink: '#16233D', beak: '#FFA63D' };
    const foot = (x, y, angle) => turned(angle, x, y, oval(x, y, 9, 4.6, p.beak));
    const head = (face, wear = {}) => [
      fill('M-28,2 C-28,-16 -15,-24 0,-24 C15,-24 28,-16 28,2 C28,16 15,22 0,22 C-15,22 -28,16 -28,2Z', p.coat),
      line('M0,-23 Q2,-30 7,-31', p.coat, 4), line('M-1,-23 Q-1,-29 1,-33', p.coat, 4),
      oval(-10.5, 2, 13, 13.5, p.cream), oval(10.5, 2, 13, 13.5, p.cream), oval(0, 11, 14, 9.5, p.cream),
      eyes(p, face, 11, 0, 4, 5.4), cheeks(p, 18, 9, 4.4, 3),
      face === 'laugh' ? fill('M-7,6 Q0,2 7,6 Q5,15 0,16 Q-5,15 -7,6Z', p.beak) + fill('M-3.6,9.4 Q0,8 3.6,9.4 Q2,13.4 0,13.6 Q-2,13.4 -3.6,9.4Z', MOUTH)
        : face === 'sad' ? fill('M-6.5,11.5 Q0,0.5 6.5,11.5 Q0,8.5 -6.5,11.5Z', p.beak)
        : fill('M-7,7 Q0,2.5 7,7 Q3.5,13 0,13.4 Q-3.5,13 -7,7Z', p.beak) + (face === 'yawn' ? part('yawn', oval(0, 10, 8.4, 8.6, p.beak), oval(0, 10.5, 5.4, 5.8, '#7D1F36')) : ''),
      wear.headset ? headset([29, -26, 2]) : '',
    ].join('');
    return {
      head,
      wag: [60, 58, 0.5],
      dust: () => part('dust', line('M0,66 L12,66', 'var(--text-3)', 3), line('M-4,76 L7,76', 'var(--text-3)', 3), line('M2,90 L24,90', 'var(--text-3)', 3)),
      lie: (face, wear) => [
        turned(24, 106, 84, oval(106, 84, 5, 7, p.beak)),
        part('body', fill('M34,92 C24,90 22,72 30,64 C42,54 66,52 86,59 C104,65 110,80 103,89 C101,91.5 98,92 94,92 Z', p.coat)),
        fill('M66,92 C72,86 90,86 101,90 C98,92 96,92 94,92Z', p.cream), fill('M60,66 C74,62 90,68 95,79 C84,84 66,82 60,66Z', p.dark),
        wear.blanket ? LONG() : '',
        at('translate(40 69) rotate(-7)', head(face, wear)),
      ],
      sit: (face, wear) => [
        foot(49, 89.5, 0), foot(71, 89.5, 0),
        fill('M34,84 C30,64 42,48 60,48 C78,48 90,64 86,84 C84,91 76,91 60,91 C44,91 36,91 34,84Z', p.coat), oval(60, 74, 17, 15.5, p.cream),
        fill('M37,60 C27,66 23,78 27,85 C36,82 42,72 42,62Z', p.dark), fill('M83,60 C93,66 97,78 93,85 C84,82 78,72 78,62Z', p.dark),
        part('tail', at('translate(60 37)', head(face, wear))),
      ],
      up: (face, wear) => [
        part('body',
          foot(46, 90, -8), foot(77, 86, -24), line('M44,64 L26,52', p.dark, 10), line('M76,64 L94,50', p.dark, 10),
          fill('M40,58 C34,76 40,90 60,90 C80,90 86,76 80,58 Z', p.coat), oval(60, 74, 15, 14, p.cream),
          at('translate(60 38) rotate(7)', head(face, wear))),
      ],
      run: (face, wear) => [
        part('body',
          part('legA', turned(-62, 14, 70, oval(14, 70, 5, 8.5, p.beak))), part('legB', turned(-84, 14, 81, oval(14, 81, 5, 8.5, p.beak))),
          fill('M18,76 C20,58 46,50 72,54 L96,78 C88,92 44,92 28,88 C21,86 17,82 18,76Z', p.coat), fill('M34,88.6 C50,80 74,80 92,82 C82,92 50,92 34,88.6Z', p.cream),
          line('M56,62 L36,44', p.dark, 10),
          at('translate(88 56) rotate(-4) scale(.98)', head(face, wear))),
      ],
    };
  }

  // ---------------------------------------------------------------- Robo, the robot
  // Its face is a screen. Awake it waves, and asleep its lights are off.
  function robot() {
    const p = { coat: '#C8D5EA', dark: '#9DB1D0', far: '#7E93B6', screen: '#16233D', glow: '#62E6FF', light: '#FF8A5C' };
    const head = (face, wear = {}) => {
      const both = (eye) => eye(-10.5) + eye(10.5);
      const closed = both((x) => line(`M${x - 4.5},1 L${x + 4.5},1`, p.glow, 3.2));
      const open = both((x) => box(x - 3.4, -7, 6.8, 12, 3.4, p.glow));
      const happy = both((x) => line(`M${x - 5},3 Q${x},-6 ${x + 5},3`, p.glow, 3.8));
      const sad = both((x) => line(`M${x - 4.5 * Math.sign(x)},-5 L${x + 4.5 * Math.sign(x)},0`, p.glow, 3.8)) + tear(13, 7);
      const look = { sleep: closed, calm: closed, still: open, laugh: happy, happy, sad };
      const smile = line('M-3.6,8.4 Q0,11 3.6,8.4', p.glow, 2.4);
      const says = { sleep: '', laugh: fill('M-4,6.5 L4,6.5 Q3.4,11.5 0,11.5 Q-3.4,11.5 -4,6.5Z', p.glow), sad: line('M-4,10.5 Q0,6 4,10.5', p.glow, 2.4), yawn: smile + part('yawn', oval(0, 6.5, 5.6, 6, p.glow), oval(0, 6.5, 3, 3.4, p.screen)) };
      return [
        line('M0,-20 L0,-29', p.dark, 3.4), oval(0, -31, 4.6, 4.6, face === 'sleep' ? p.far : p.light),
        box(-34, -7, 8, 14, 4, p.dark), box(26, -7, 8, 14, 4, p.dark), box(-29, -21, 58, 42, 15, p.coat), box(-23, -14.5, 46, 29, 10, p.screen),
        look[face] || part('open', open) + part('blink', closed),
        says[face] ?? smile,
        wear.headset ? headset([31, -25, 0]) : '',
      ].join('');
    };
    const body = (x, y, angle, light) => at(`translate(${x} ${y}) rotate(${angle})`,
      box(-20, -17, 40, 33, 12, p.coat), soft('.45', box(-20, 4, 40, 12, 6, p.dark)), oval(0, -3, 5.4, 5.4, light), soft('.8', oval(0, -3, 2.2, 2.2, '#fff')));
    const shoe = (x, y, angle) => turned(angle, x, y, box(x - 8.5, y - 5, 17, 9, 4.5, p.far));
    const hand = (x, y) => oval(x, y, 5.4, 5.4, p.far);
    return {
      head,
      wag: [78, 66, 1.5],
      zzz: [90, 30],
      notes: [106, 10, 2, 20],
      lie: (face, wear) => [
        shoe(40, 88, 0), shoe(78, 88, 0), line('M41,70 L33,82', p.dark, 7.5), line('M77,70 L85,82', p.dark, 7.5), body(59, 76, 0, p.far),
        wear.blanket ? blanket('M31,76 Q58,64 87,76 L93,93 L25,93Z', 'M31,76 Q58,64 87,76', [38, 86], [52, 79], [64, 87], [79, 81]) : '',
        part('body', at('translate(56 48) rotate(-11)', head(face, wear))),
      ],
      sit: (face, wear) => [
        shoe(49, 88.5, 0), shoe(71, 88.5, 0), line('M42,66 L32,78', p.dark, 7.5), hand(31, 79.5),
        part('tail', line('M78,66 L90,58', p.dark, 7.5), hand(92, 56)),
        body(60, 71, 0, p.light),
        at('translate(60 37)', head(face, wear)),
      ],
      up: (face, wear) => [
        part('body',
          line('M51,82 L47,88', p.dark, 8), line('M69,82 L77,84', p.dark, 8), shoe(44, 89, -4), shoe(80, 86, -20),
          line('M43,66 L26,54', p.dark, 7.5), hand(24, 52.5), line('M77,66 L94,52', p.dark, 7.5), hand(96, 50.5),
          body(60, 70, 0, p.light),
          at('translate(60 37) rotate(7)', head(face, wear))),
      ],
      run: (face, wear) => [
        part('body',
          part('legB', line('M48,78 L34,84', p.dark, 8), shoe(29, 83, 46)), part('legA', line('M64,78 L78,85', p.dark, 8), shoe(84, 88, 0)),
          line('M40,62 L24,70', p.dark, 7.5), hand(22.5, 71), body(56, 68, 8, p.light), line('M72,66 L88,70', p.dark, 7.5), hand(90, 70),
          at('translate(66 36) rotate(6)', head(face, wear))),
      ],
    };
  }

  // In the order the settings show them. Their names are in renderer/app.js (PET_NAMES).
  const PETS = {
    mishmish: cat({ coat: '#F9A74F', stripe: '#DB7A2B', far: '#D98A3C', cream: '#FFEBD2' }),
    kiwi: cat({ coat: '#A9B1C0', stripe: '#7B8496', far: '#8A93A5', cream: '#E6EBF3', eyes: '#8FD14A', collar: '#7CC242' }),
    fanak: fox(),
    qamar: moon(),
    dino: dinosaur(),
    batriq: penguin(),
    robo: robot(),
  };

  // ---------------------------------------------------------------- the moods
  const MOODS = {
    sleep: (p, wear) => {
      const [x, y] = p.zzz || [80, 36];
      return [p.lie('sleep', wear), wear.headset ? zzz(x + 6, y - 4) : zzz(x, y)];
    },
    awake: (p, wear) => [p.sit('awake', wear)],
    dance: (p, wear) => [notes(...(p.notes || [103, 14, 6, 22])), p.up('laugh', wear)],
    run: (p, wear) => [(p.dust || dust)(), p.run('awake', wear)],
    petted: (p, wear) => [whole(p.sit('happy', wear)), hearts()],
    jump: (p, wear) => [sparks(), p.up('laugh', wear)],
    sad: (p, wear) => [whole(p.sit('sad', wear))],
    yawn: (p, wear) => [whole(p.sit('yawn', wear))],
    stretch: (p, wear) => [whole(p.sit('calm', wear))],
    sneeze: (p, wear) => [whole(p.sit('awake', wear)), puff()],
    butterfly: (p, wear) => [whole(p.sit('awake', wear)), butterfly()],
  };
  const whole = (pose) => part('body', ...pose);

  const DRAWINGS = {
    names: Object.keys(PETS),
    moods: Object.keys(MOODS),
    /** One pet in one mood, as the inside of an svg. `wear`: { headset, blanket } */
    draw: (pet, mood, wear = {}) => MOODS[mood](PETS[pet], wear).flat().join(''),
    /** Only its face, and the part of the picture that is in. */
    face: (pet) => ({ view: PETS[pet].face || '-34 -36 68 60', drawing: PETS[pet].head('still') }),
    /** What it wags when it sits: around which point, and how much. */
    wag: (pet) => PETS[pet].wag,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = DRAWINGS;
  else root.PETS = DRAWINGS;
}(typeof window === 'undefined' ? globalThis : window));
