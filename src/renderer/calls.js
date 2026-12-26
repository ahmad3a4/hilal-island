'use strict';
// Call mode: while you're in a voice call (see native/src/calls.rs) the small island shows the app
// and how long the call is, and the Sound tab starts with a card for it: mute, how loud the call is,
// and quieter music. Loaded before app.js, whose S, ui, E, api and helpers it uses.

// S.call: { name, path, icon, since }, or null.
const callTime = () => fmtDuration(Math.max(0, Math.floor((Date.now() - S.call.since) / 1000)));
const callIconHtml = () => (S.call.icon ? `<img src="${S.call.icon}" alt="" />` : ic('phone'));

function compactCallHtml() {
  return `<div class="compact call"><span class="c-app">${callIconHtml()}</span><span class="c-title"${auto()}>${esc(S.call.name)}</span><span class="c-gap"></span>`
    + `${ic('phone')}<span class="c-time" dir="ltr" data-call-time></span></div>`;
}

// The time changes every second, everything around it stays.
function fillCallTime() {
  if (!S.call) return;
  const now = callTime();
  for (const el of document.querySelectorAll('[data-call-time]')) if (el.textContent !== now) el.textContent = now;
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
  if (ui.mode !== 'expanded') return;
  renderBar();
  updateSound();
}
