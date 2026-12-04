/** Shared UI pieces: audio buttons, overlays, toasts, the Finnish keyboard helper, puhekieli notes. */
import { h } from '../lib/dom.js';
import { horizonSvg } from './scenery.js';
import { iconSvg, norppaSvg } from '../lib/icons.js';
import { speak, supported as canSpeakAloud, voiceStatus, hasRecordings } from '../lib/speech.js';
import { store, save } from '../store.js';

/** A round "play" button that reads Finnish aloud; a second, smaller one plays it slowly. */
export function audioButtons(text, { big = false, slow = true } = {}) {
  if (!canSpeakAloud()) return null;
  const play = (isSlow, btn) => {
    btn.classList.add('is-playing');
    speak(text, { slow: isSlow }).then(() => btn.classList.remove('is-playing'));
  };
  const b1 = h(`button.audio${big ? '.audio--big' : ''}`, { type: 'button', 'aria-label': 'Play in Finnish', title: 'Play', html: iconSvg('speaker', big ? 30 : 20) });
  b1.addEventListener('click', (e) => { e.stopPropagation(); play(false, b1); });
  if (!slow) return b1;
  const b2 = h(`button.audio.audio--slow${big ? '.audio--big' : ''}`, { type: 'button', 'aria-label': 'Play slowly', title: 'Slowly', html: iconSvg('turtle', big ? 24 : 18) });
  b2.addEventListener('click', (e) => { e.stopPropagation(); play(true, b2); });
  return h('span.audio-pair', b1, b2);
}

/** Small inline speaker for a word or phrase. */
export function sayIt(text) {
  if (!canSpeakAloud()) return null;
  const b = h('button.say', { type: 'button', 'aria-label': `Play "${text}"`, html: iconSvg('speaker', 16) });
  b.addEventListener('click', (e) => { e.stopPropagation(); speak(text); });
  return b;
}

/** "How people say it" (puhekieli), if the learner has it switched on. */
export function spokenNote(spoken) {
  if (!spoken || !store.state || !store.state.settings.showSpoken) return null;
  return h('p.spoken', h('span.tag', 'Puhekieli'), ' ', h('span', spoken), sayIt(spoken));
}

/** Buttons that type ä, ö and å into an input (many keyboards have none). */
export function finnishKeys(input) {
  return h('div.fikeys', ['ä', 'ö', 'Ä', 'Ö'].map((ch) => h('button.fikey', {
    type: 'button',
    onmousedown: (e) => e.preventDefault(),
    onclick: () => {
      const s = input.selectionStart ?? input.value.length;
      const e = input.selectionEnd ?? s;
      input.value = input.value.slice(0, s) + ch + input.value.slice(e);
      input.selectionStart = input.selectionEnd = s + 1;
      input.focus();
      input.dispatchEvent(new Event('input'));
    },
  }, ch)));
}

export function layer() { return document.getElementById('layer'); }

/** A full-screen overlay (lesson player, YKI task). Returns { el, close }. */
export function overlay(cls = '') {
  const el = h(`div.overlay${cls ? `.${cls}` : ''}`, { role: 'dialog', 'aria-modal': 'true' });
  if (el.classList.contains('player')) el.append(h('div.p-scene', { 'aria-hidden': 'true', html: horizonSvg() }));
  layer().append(el);
  document.body.classList.add('has-overlay');
  return {
    el,
    close() { el.remove(); if (!layer().querySelector('.overlay')) document.body.classList.remove('has-overlay'); },
  };
}

/** A small dialog with buttons. Resolves the chosen button's value. */
export function ask({ title, text = '', buttons = [{ label: 'OK', value: true, primary: true }] }) {
  return new Promise((resolve) => {
    const o = overlay('overlay--dialog');
    const done = (v) => { o.close(); resolve(v); };
    o.el.append(h('div.dialog.stack',
      h('h2', title), text ? h('p.muted', text) : null,
      h('div.row.row--end', buttons.map((b) => h(`button.btn${b.primary ? '.btn--primary' : b.danger ? '.btn--danger' : '.btn--ghost'}`, { type: 'button', onclick: () => done(b.value) }, b.label)))));
    o.el.addEventListener('click', (e) => { if (e.target === o.el) done(null); });
    const first = o.el.querySelector('.btn--primary, .btn');
    if (first) first.focus();
  });
}

export function toast(text, icon = 'star') {
  const t = h('div.toast', { role: 'status', html: iconSvg(icon, 18) }, h('span', text));
  document.body.append(t);
  setTimeout(() => t.classList.add('is-out'), 2600);
  setTimeout(() => t.remove(), 3100);
}

/** Norppa with a speech bubble. */
export function norppa(text, mood = 'happy', size = 72) {
  return h('div.guide', h('div.guide-pic', { html: norppaSvg(mood, size) }), text ? h('div.bubble', text) : null);
}

/** A progress ring (0..1) with content in the middle. */
export function ring(value, label, { size = 56, color = 'var(--reward)' } = {}) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return h('div.ring', { style: { width: `${size}px`, height: `${size}px` },
    html: `<svg width="${size}" height="${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="var(--line)" stroke-width="6" fill="none"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${color}" stroke-width="6" fill="none" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - v)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>` },
  h('span.ring-label', label));
}

export function bar(value, cls = '') {
  return h(`div.bar${cls ? `.${cls}` : ''}`, h('i', { style: { width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%` } }));
}

export const LEVEL_CLASS = { A1: 'lv-a1', A2: 'lv-a2', B1: 'lv-b1' };
export const levelTag = (lv) => h(`span.level.${LEVEL_CLASS[lv] || 'lv-a1'}`, lv);

// ------------------------------------------------------------ no Finnish voice on this device

const platform = () => {
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Mac OS X/i.test(ua)) return 'mac';
  if (/Windows/i.test(ua)) return 'windows';
  return 'other';
};

/** How to get a real Finnish voice on this device (steps for the learner). */
export function voiceSteps() {
  return {
    windows: ['Open Windows Settings › Time & language › Speech.', 'Under “Manage voices”, choose Add voices, tick Finnish (suomi) and install it.', 'Close and reopen the browser. Lumi then reads Finnish with Microsoft Heidi. Or open Lumi in Microsoft Edge, which has natural Finnish voices (Noora, Harri).'],
    mac: ['Open System Settings › Accessibility › Spoken Content › System voice › Manage voices.', 'Add the Finnish voice Satu, then reload Lumi (Safari or Chrome).'],
    ios: ['Open Settings › Accessibility › Spoken Content › Voices › Finnish, and download Satu.', 'Then reload Lumi.'],
    android: ['Open Settings › Text-to-speech output › Speech Services by Google › Install voice data › Finnish (suomi).', 'Then reload Lumi in Chrome.'],
    other: ['Install a Finnish (fi-FI) text-to-speech voice for your system, or open Lumi in Microsoft Edge, which has natural Finnish voices.'],
  }[platform()];
}

/** A banner shown while this device has no Finnish voice (null when it has one, or the learner hid it). */
let voiceBannerHidden = false;
export function voiceBanner(onChange) {
  const s = store.state && store.state.settings;
  if (voiceBannerHidden || !s || s.allowOtherVoice || hasRecordings() || voiceStatus() !== 'missing') return null;
  return h('section.voice-banner', { role: 'alert' },
    h('div.voice-banner-head', h('span', { html: iconSvg('speaker', 22) }), h('b', 'No Finnish voice on this device, so Lumi is not reading Finnish aloud.')),
    h('p.small', 'This browser would read Finnish with an English accent, which teaches the wrong sounds. Add a real Finnish voice (5 minutes, free):'),
    h('ol.small', voiceSteps().map((x) => h('li', x))),
    h('div.row.row--wrap',
      h('button.btn.btn--ghost.btn--small', { type: 'button', onclick: () => { voiceBannerHidden = true; if (onChange) onChange(); } }, 'Hide for now'),
      h('button.btn.btn--ghost.btn--small', { type: 'button', onclick: () => { s.allowOtherVoice = true; save(); if (onChange) onChange(); } }, 'Read with another voice anyway (wrong accent)')));
}
