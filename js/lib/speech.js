/**
 * Finnish voice. First choice: recorded clips made with Azure neural Finnish voices (Noora, Harri, Selma; see
 * tools/make-audio.mjs), so every learner hears real Finnish on any device. Lines without a clip (Norppa's answers,
 * text the learner types into the pronunciation coach) use the browser's own speech synthesis in Finnish (fi-FI).
 *
 * Nothing is sent anywhere by the app. Voice quality depends on the device: Edge has natural Finnish voices
 * (Microsoft Noora, Harri, Selma); Windows has Microsoft Heidi once Finnish speech is added in Windows settings;
 * Android has Google's Finnish voice; Apple devices have Satu. Desktop Chrome has no Finnish voice of its own: it
 * uses the Windows / macOS voices. pickVoice() prefers natural/online voices, then local ones.
 *
 * Without a Finnish voice a browser reads Finnish with another voice (an English accent), which teaches the wrong
 * sounds. So the app stays silent instead and explains how to get a Finnish voice (onNoFinnishVoice), unless the
 * learner chose in Settings to hear another voice anyway (allowOther).
 */

import { clipKey } from './audio-key.js';

let cfg = { voice: '', rate: 0.95, slowRate: 0.65, allowOther: false };

// ------------------------------------------------------------ recorded clips
let clips = null;      // Set of clip hashes (assets/audio/index.json), null until loaded
let clipBase = 'assets/audio/';
let playing = null;    // the HTMLAudioElement playing now

/** Load the list of recorded clips. Without it (offline first visit, tests) the device voice is used. */
export async function loadClips(base = clipBase) {
  try {
    const r = await fetch(`${base}index.json`);
    if (r.ok) { const j = await r.json(); setClips(j.clips, base); }
  } catch { /* no clips: device voice */ }
  return !!clips;
}
export function setClips(list, base = clipBase) { clips = list ? new Set(list) : null; clipBase = base; }
export const hasRecordings = () => !!(clips && clips.size);

/** The clip URL for a line in a voice ('' main, 'A' = main, 'B' second speaker, 'N' narrator), or null. */
export function clipFor(text, voice = '') {
  if (!clips) return null;
  for (const v of [voice, '']) {
    const k = clipKey(text, v);
    if (clips.has(k.hash)) return `${clipBase}${k.hash}.mp3`;
  }
  return null;
}
const canPlayClips = () => typeof window !== 'undefined' && typeof window.Audio === 'function';
const missing = new Set();
/** Called when Finnish should be read but the device has no Finnish voice. */
export function onNoFinnishVoice(fn) { missing.add(fn); return () => missing.delete(fn); }
let token = 0;
let speaking = false;
const watchers = new Set();

const synth = () => (typeof window !== 'undefined' && window.speechSynthesis) || null;

export function supported() {
  return (hasRecordings() && canPlayClips()) || deviceSpeech();
}
const deviceSpeech = () => !!(synth() && typeof window.SpeechSynthesisUtterance === 'function');

export function configureSpeech(next = {}) {
  cfg = { ...cfg, ...Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)) };
}

const isFinnish = (v) => /^fi([-_]|$)/i.test(String(v.lang || ''));
const quality = (v) => (/natural|neural|online|premium|enhanced/i.test(v.name) ? 3 : 0) + (/google/i.test(v.name) ? 2 : 0) + (v.localService ? 1 : 0);

/** Finnish voices, best first. */
export function finnishVoices() {
  const s = synth();
  if (!s || typeof s.getVoices !== 'function') return [];
  return (s.getVoices() || []).filter(isFinnish).sort((a, b) => quality(b) - quality(a) || String(a.name).localeCompare(String(b.name)));
}

export const hasFinnishVoice = () => finnishVoices().length > 0;

/** 'ready' (a Finnish voice exists), 'missing' (voices are loaded and none is Finnish) or 'unknown' (not loaded yet). */
export function voiceStatus() {
  const s = synth();
  if (!deviceSpeech()) return 'missing';
  const all = (s.getVoices && s.getVoices()) || [];
  if (!all.length) return 'unknown';
  return all.some(isFinnish) ? 'ready' : 'missing';
}

/** Wait (up to ms) for the browser to load its voices; some browsers load them late. */
function voicesLoaded(ms = 1500) {
  if (voiceStatus() !== 'unknown') return Promise.resolve();
  return new Promise((resolve) => {
    const off = onVoices(() => { off(); resolve(); });
    setTimeout(() => { off(); resolve(); }, ms);
  });
}

export function pickVoice(wanted = cfg.voice) {
  const list = finnishVoices();
  return list.find((v) => wanted && v.voiceURI === wanted) || list[0] || null;
}

/** Run fn when the voices arrive (some browsers load them late). Returns an unsubscribe function. */
export function onVoices(fn) {
  const s = synth();
  if (!s || typeof s.addEventListener !== 'function') return () => {};
  s.addEventListener('voiceschanged', fn);
  return () => s.removeEventListener('voiceschanged', fn);
}

export function onSpeechChange(fn) { watchers.add(fn); return () => watchers.delete(fn); }
const tell = () => { for (const fn of [...watchers]) { try { fn(speaking); } catch { /* ignore */ } } };
export const isSpeaking = () => speaking;

export function stop() {
  token++;
  if (playing) { try { playing.pause(); } catch { /* gone */ } playing = null; }
  const s = synth();
  if (s && typeof s.cancel === 'function') { try { s.cancel(); } catch { /* nothing */ } }
  if (speaking) { speaking = false; tell(); }
}

/**
 * Say Finnish text. opts: { slow, pitch, rate, onend }. Returns a promise that resolves when speech ends
 * (or at once when speech is not available).
 */
export function speak(text, { slow = false, pitch = 1, rate = null, onend = null, voice = '' } = {}) {
  const url = canPlayClips() ? clipFor(text, voice) : null;
  if (url) return playClip(url, { slow, rate, onend }).then((ok) => (ok ? undefined : speakDevice(text, { slow, pitch, rate, onend, fallback: true })));
  return speakDevice(text, { slow, pitch, rate, onend });
}

/** Play a recorded clip. Resolves true when it played, false when it could not (then the device voice is tried). */
function playClip(url, { slow, rate, onend }) {
  stop();
  const mine = ++token;
  return new Promise((resolve) => {
    const a = new window.Audio(url);
    // Clips are recorded at a natural, slightly slow pace; the learner's speed setting scales them (0.95 = as made).
    const r = rate || (slow ? cfg.slowRate : cfg.rate);
    a.playbackRate = Math.min(1.4, Math.max(0.5, r / 0.95));
    a.preservesPitch = true;
    playing = a;
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      if (token === mine) { playing = null; speaking = false; tell(); }
      if (ok && onend) onend();
      resolve(ok || token !== mine);
    };
    a.onended = () => finish(true);
    a.onerror = () => finish(false);
    speaking = true;
    tell();
    const p = a.play();
    if (p && typeof p.catch === 'function') p.catch((e) => finish(e && e.name === 'NotAllowedError'));
  });
}

function speakDevice(text, { slow = false, pitch = 1, rate = null, onend = null, fallback = false } = {}) {
  const mine0 = fallback ? token : ++token;
  return voicesLoaded().then(() => new Promise((resolve) => {
    const done = () => { if (onend) onend(); resolve(); };
    const t = String(text || '').replace(/___/g, '...').trim();
    if (!deviceSpeech() || !t || token !== mine0) { done(); return; }
    if (!pickVoice() && !cfg.allowOther) {
      for (const fn of [...missing]) { try { fn(); } catch { /* ignore */ } }
      done();
      return;
    }
    stop();
    const mine = ++token;
    const u = new window.SpeechSynthesisUtterance(t);
    const v = pickVoice();
    u.lang = v ? v.lang : 'fi-FI';
    if (v) u.voice = v;
    u.rate = rate || (slow ? cfg.slowRate : cfg.rate);
    u.pitch = pitch;
    u.onend = () => { if (token === mine) { speaking = false; tell(); } done(); };
    u.onerror = () => { if (token === mine) { speaking = false; tell(); } done(); };
    speaking = true;
    tell();
    synth().speak(u);
  }));
}

/** Read a list of lines one after another (listening tasks). Two speakers get different pitches. */
export async function speakScript(lines, { slow = false, isCancelled = () => false } = {}) {
  const pitch = { A: 1.08, B: 0.86, N: 1 };
  for (const l of lines) {
    if (isCancelled()) return;
    await speak(l.fi, { slow, pitch: pitch[l.who] || 1, voice: l.who });
    await new Promise((r) => setTimeout(r, 350));
  }
}
