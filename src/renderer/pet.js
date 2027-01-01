'use strict';
// The pet on the closed island (Settings > Appearance). It has a place of its own next to the texts,
// so it keeps moving when those are drawn again. The drawings are in shared/pets.js, the moods in
// shared/pet.js. Loaded after app.js, whose S, ui, E, api and helpers it uses.

const pet = { el: $('#pet'), name: '', mood: '', n: 0, parts: [], timer: null, pace: 0, cpu: null, busy: false, seen: 0 };
const PET_STAYS_UP = 5000; // after the mouse left, before it falls asleep again
const stillWindows = matchMedia('(prefers-reduced-motion: reduce)');

// Called whenever the closed island is looked at again (at least once a second), and on hover.
function syncPet() {
  if (!S.settings) return;
  const name = S.settings.general.pet;
  const lives = name !== 'off' && !S.fullscreen; // never next to a game or a video
  if (!lives) {
    if (pet.mood) pet.el.innerHTML = '';
    pet.mood = '';
  } else {
    if (ui.hover) pet.seen = Date.now();
    const mood = PET.mood({ busy: pet.busy, playing: isPlaying(), near: Date.now() - pet.seen < PET_STAYS_UP });
    if (mood !== pet.mood || name !== pet.name) {
      pet.name = name;
      pet.mood = mood;
      pet.n = 0;
      pet.el.innerHTML = PET.svg(name, mood);
      pet.parts = [...pet.el.querySelectorAll('[data-p]')];
      drawPet();
    }
  }
  E.compact.classList.toggle('has-pet', lives);

  // It only moves while you can see it, and stays still if Windows is set to show no animations.
  const { classList } = document.body;
  const moves = lives && ui.mode === 'compact' && !classList.contains('away') && !classList.contains('game') && !stillWindows.matches;
  const pace = moves ? PET.pace(pet.mood, pet.cpu) : 0;
  if (pace === pet.pace) return;
  pet.pace = pace;
  clearInterval(pet.timer);
  if (pace) pet.timer = setInterval(() => { pet.n++; drawPet(); }, pace);
}

function drawPet() {
  const now = PET.frame(pet.name, pet.mood, pet.n);
  for (const el of pet.parts) {
    for (const [name, value] of Object.entries(now[el.dataset.p])) el.setAttribute(name, value);
  }
}

// How hard the PC works, every few seconds while a pet is on the island.
api.on('cpu', (percent) => {
  pet.cpu = percent;
  pet.busy = PET.busy(pet.busy, percent);
  syncPet();
});
