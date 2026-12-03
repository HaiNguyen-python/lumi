/**
 * Finnish voice: the browser's own speech synthesis, always in Finnish (fi-FI).
 *
 * Nothing is sent anywhere by the app. Voice quality depends on the device: Edge has natural Finnish voices
 * (Microsoft Noora, Harri, Selma), Windows has Microsoft Heidi, Chrome has Google suomi, Apple devices have Satu.
 * pickVoice() prefers natural/online voices, then local ones. When no Finnish voice exists, the app says so in
 * Settings and still asks the browser to speak with lang fi-FI (many browsers then fetch one).
 */

let cfg = { voice: '', rate: 0.95, slowRate: 0.65 };
let token = 0;
let speaking = false;
const watchers = new Set();

const synth = () => (typeof window !== 'undefined' && window.speechSynthesis) || null;

export function supported() {
  return !!(synth() && typeof window.SpeechSynthesisUtterance === 'function');
}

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
  const s = synth();
  if (s && typeof s.cancel === 'function') { try { s.cancel(); } catch { /* nothing */ } }
  if (speaking) { speaking = false; tell(); }
}

/**
 * Say Finnish text. opts: { slow, pitch, rate, onend }. Returns a promise that resolves when speech ends
 * (or at once when speech is not available).
 */
export function speak(text, { slow = false, pitch = 1, rate = null, onend = null } = {}) {
  return new Promise((resolve) => {
    const done = () => { if (onend) onend(); resolve(); };
    const t = String(text || '').replace(/___/g, '...').trim();
    if (!supported() || !t) { done(); return; }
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
  });
}

/** Read a list of lines one after another (listening tasks). Two speakers get different pitches. */
export async function speakScript(lines, { slow = false, isCancelled = () => false } = {}) {
  const pitch = { A: 1.08, B: 0.86, N: 1 };
  for (const l of lines) {
    if (isCancelled()) return;
    await speak(l.fi, { slow, pitch: pitch[l.who] || 1 });
    await new Promise((r) => setTimeout(r, 350));
  }
}
