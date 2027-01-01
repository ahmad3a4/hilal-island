'use strict';
// The pet on the closed island (Settings > Appearance). It has a place of its own next to the texts,
// so it keeps moving when those are drawn again. When a download ends it moves into the notice about
// it for a while. The drawings are in shared/pets.js, what it does when in shared/pet.js.
// Loaded after app.js, whose S, ui, E, api and helpers it uses.

const petHome = $('#pet');
const pet = {
  el: petHome, name: '', mood: '', wears: '', n: 0, parts: [], timer: null, pace: 0,
  cpu: null, busy: false, seen: 0, // when the mouse was last on the island
  rub: null, lovedUntil: 0,
  calm: '', surprise: null, surpriseEnd: 0, nextSurprise: 0, lastSurprise: '',
};
const PET_STAYS_UP = 5000; // after the mouse left, before it falls asleep again
const PET_LOVES_IT = 1600; // after you stopped rubbing it
const stillWindows = matchMedia('(prefers-reduced-motion: reduce)');

// Called whenever the closed island is looked at again (at least once a second), and on hover.
function syncPet() {
  if (!S.settings) return;
  const name = S.settings.general.pet;
  const lives = name !== 'off' && !S.fullscreen; // never next to a game or a video
  const notice = ui.mode === 'toast' && ui.current && ui.current.toast && ui.current.toast.pet;
  const moves = lives && (ui.mode === 'compact' || !!notice) && !['away', 'game'].some((c) => document.body.classList.contains(c)) && !stillWindows.matches;
  if (!lives) {
    if (pet.mood) petHome.innerHTML = '';
    pet.mood = '';
  } else if (ui.mode === 'compact' || notice) {
    const mood = notice || petMood(moves);
    const night = PET.night(new Date().getHours());
    const wear = { headset: !!S.call, blanket: night && mood === 'sleep' };
    const wears = JSON.stringify(wear);
    const el = notice ? E.toast.querySelector('.t-icon') : petHome;
    if (mood !== pet.mood || name !== pet.name || wears !== pet.wears || el !== pet.el) {
      if (mood !== pet.mood) pet.n = 0;
      Object.assign(pet, { name, mood, wears, el });
      el.innerHTML = PET.svg(name, mood, wear);
      el.classList.add('has-pet');
      pet.parts = [...el.querySelectorAll('[data-p]')];
      drawPet();
    }
  }
  E.compact.classList.toggle('has-pet', lives);

  // It only moves while you can see it, and stays still if Windows is set to show no animations.
  const pace = moves ? PET.pace(pet.mood, pet.cpu) : 0;
  if (pace === pet.pace) return;
  pet.pace = pace;
  clearInterval(pet.timer);
  if (pace) pet.timer = setInterval(nextPicture, pace);
}

// What it does on the closed island.
function petMood(moves) {
  const now = Date.now();
  if (ui.hover) pet.seen = now;
  const is = { petted: now < pet.lovedUntil, busy: pet.busy, playing: isPlaying(), near: now - pet.seen < PET_STAYS_UP };
  const mood = PET.mood(is);
  const calm = mood === 'awake' || mood === 'sleep' ? mood : '';
  if (pet.surprise && (now >= pet.surpriseEnd || !calm || !moves)) pet.surprise = null;
  if (pet.surprise) return pet.surprise;
  if (!calm || !moves) {
    pet.calm = '';
    return mood;
  }
  if (calm !== pet.calm) {
    pet.calm = calm;
    pet.nextSurprise = now + PET.wait(calm, Math.random());
  } else if (now >= pet.nextSurprise) {
    pet.surprise = PET.surprise(PET.night(new Date().getHours()), pet.lastSurprise, Math.random());
    pet.lastSurprise = pet.surprise;
    pet.surpriseEnd = now + PET.lasts(pet.surprise);
    pet.nextSurprise = pet.surpriseEnd + PET.wait(calm, Math.random());
    return pet.surprise;
  }
  return mood;
}

function nextPicture() {
  pet.n++;
  if (pet.surprise && Date.now() >= pet.surpriseEnd) syncPet();
  else drawPet();
}

function drawPet() {
  const now = PET.frame(pet.name, pet.mood, pet.n);
  for (const el of pet.parts) {
    for (const [name, value] of Object.entries(now[el.dataset.p])) el.setAttribute(name, value);
  }
}

// Rub it with the mouse and it enjoys that. A press still opens the island, or moves it.
petHome.addEventListener('pointermove', (e) => {
  if (ui.press || ui.mode !== 'compact' || !pet.mood) return;
  const now = Date.now();
  pet.rub = PET.rub(pet.rub, e.clientX, e.clientY, now);
  if (!PET.likes(pet.rub)) return;
  const already = now < pet.lovedUntil;
  pet.lovedUntil = now + PET_LOVES_IT;
  if (!already) syncPet();
});

// How hard the PC works, every few seconds while a pet is on the island.
api.on('cpu', (percent) => {
  pet.cpu = percent;
  pet.busy = PET.busy(pet.busy, percent);
  syncPet();
});
