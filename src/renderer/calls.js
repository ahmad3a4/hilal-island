'use strict';
// Call mode: while you're in a voice call (see native/src/calls.rs) the circle next to the small
// island shows how long it is. The island itself stays as it is: your song, its lyrics, a download...
// The Sound tab starts with a card for the call: mute, how loud it is, and quieter music.
// Loaded before app.js, whose S, ui, E, api and helpers it uses.

// S.call: { name, path, icon, since }, or null.
const callSeconds = () => Math.max(0, Math.floor((Date.now() - S.call.since) / 1000));
const callTime = () => fmtDuration(callSeconds());
const callIconHtml = () => (S.call.icon ? `<img src="${S.call.icon}" alt="" />` : ic('phone'));

// The circle: the minutes, in a ring that fills up once a minute. A phone until there is a minute to show.
const CALL_RING = 2 * Math.PI * 13;
const callRingHtml = () => `<svg class="b-ring" viewBox="0 0 30 30"><circle class="track" cx="15" cy="15" r="13"/><circle class="fill" cx="15" cy="15" r="13" stroke-dasharray="${CALL_RING.toFixed(2)}" stroke-dashoffset="${CALL_RING.toFixed(2)}"/></svg><span class="b-min" dir="ltr"></span>`;

function fillCallRing() {
  const min = E.bubble.querySelector('.b-min');
  if (!min) return;
  const sec = callSeconds();
  const m = Math.floor(sec / 60);
  const text = m < 60 ? String(m) : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; // "1:05" after an hour
  if (min.dataset.text !== text) {
    min.dataset.text = text;
    min.innerHTML = m ? text : ic('phone');
    min.classList.toggle('long', m >= 60);
    min.classList.toggle('longer', m >= 600);
  }
  const fill = E.bubble.querySelector('.fill');
  fill.style.transition = sec % 60 ? '' : 'none'; // a new minute starts empty, it doesn't run backwards
  fill.style.strokeDashoffset = (CALL_RING * (1 - (sec % 60) / 60)).toFixed(2);
}

// The time changes every second, everything around it stays. It follows the seconds of the call: with
// tick() in app.js it would now and then wait and then jump two.
let callTimer = null;
function fillCallTime() {
  clearTimeout(callTimer);
  if (!S.call) return;
  callTimer = setTimeout(fillCallTime, 1015 - ((Date.now() - S.call.since) % 1000));
  const now = callTime();
  for (const el of document.querySelectorAll('[data-call-time]')) if (el.textContent !== now) el.textContent = now;
  fillCallRing();
}

// The call's own sound in the mixer. An app can play through more than one process.
const callSounds = () => (S.call && S.sound.mixer ? S.sound.mixer.apps.filter((a) => a.path === S.call.path) : []);
const callVolume = () => Math.max(0, ...callSounds().map((a) => (a.muted ? 0 : pct(a.volume))));

const callKey = () => (S.call ? [S.call.path, S.call.since, callSounds().length > 0, S.settings.calls.quietMusic, S.mic && S.mic.ok, S.mic && S.mic.muted].join(':') : '');

function callCardHtml() {
  if (!S.call) return '';
  const mic = S.mic || {};
  const vol = callVolume();
  return `<div class="snd-card">
    <div class="snd-row">
      <div class="mx-icon">${callIconHtml()}</div>
      <div class="snd-main">
        <div class="snd-label"><b${auto()}>${esc(S.call.name)}</b><span>${tr('In a call')} · <span dir="ltr" data-call-time>${callTime()}</span></span></div>
        ${callSounds().length ? `<div class="snd-ctl">${sliderHtml('call', vol)}<span class="snd-val" data-val="call">${vol}</span></div>` : ''}
      </div>
      ${mic.ok ? `<button class="btn small${mic.muted ? ' danger' : ''}" data-act="mic-toggle">${ic(mic.muted ? 'micOff' : 'mic')}${mic.muted ? tr('Unmute') : tr('Mute')}</button>` : ''}
    </div>
    <div class="snd-row">
      <div class="mx-icon">${ic('music')}</div>
      <div class="snd-main"><div class="snd-label"><b>${tr('Quieter music in calls')}</b><span>${tr('It goes back to normal after')}</span></div></div>
      ${switchHtml('calls.quietMusic')}
    </div>
  </div>`;
}

function onCall(call) {
  S.call = call;
  renderCompact();
  fillCallTime();
  if (ui.mode !== 'expanded') return;
  renderBar();
  updateSound();
}
