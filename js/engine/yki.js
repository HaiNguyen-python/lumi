/**
 * YKI practice: scoring and a readiness estimate.
 *
 * Reading and listening are scored by the share of right answers. Writing is checked for what a machine can check
 * honestly: length within the range, the required content points, sentence basics and, at B1, linking words.
 * Speaking uses the browser's Finnish speech recogniser: which key words were heard and how much was said.
 * Writing and speaking also get the learner's self-assessment against the model answer, and the final score
 * mixes both. This is practice feedback, not an official YKI rating.
 */
import { norm } from './grade.js';

export const SKILL_NAMES = { reading: 'Reading', listening: 'Listening', writing: 'Writing', speaking: 'Speaking' };
export const SKILL_FI = { reading: 'Luetun ymmärtäminen', listening: 'Kuullun ymmärtäminen', writing: 'Kirjoittaminen', speaking: 'Puhuminen' };

const CONNECTORS = ['ja', 'mutta', 'koska', 'että', 'kun', 'jos', 'siksi', 'sitten', 'lisäksi', 'esimerkiksi', 'vaikka', 'joten', 'kuitenkin', 'myös', 'sekä', 'eli'];

export const countWords = (text) => norm(text).split(' ').filter((w) => /[a-zåäö0-9]/i.test(w)).length;

/** Does the text contain one of the phrases? A single word matches the start of any word; a phrase must appear. */
export function hasAny(text, any) {
  const t = ` ${norm(text)} `;
  const ws = norm(text).split(' ');
  return any.some((a) => {
    const p = norm(a);
    if (!p) return false;
    if (p.includes(' ')) return t.includes(` ${p}`);
    return ws.some((w) => w.startsWith(p));
  });
}

/** Check a written answer. Returns { score (0..1), words, points: [{ label, ok }], checks: [{ label, ok, note }] } */
export function checkWriting(task, text, level = 'A2') {
  const words = countWords(text);
  const points = task.mustInclude.map((m) => ({ label: m.label, ok: hasAny(text, m.any) }));
  const sentences = String(text).split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
  const capitals = sentences.filter((s) => /^[A-ZÅÄÖ0-9"]/.test(s)).length;
  const used = CONNECTORS.filter((c) => norm(text).split(' ').includes(c));
  const lenOk = words >= task.minWords && words <= task.maxWords * 1.15;
  const checks = [
    { label: `Length ${task.minWords} to ${task.maxWords} words`, ok: lenOk, note: `${words} words` },
    { label: 'Sentences start with a capital letter', ok: sentences.length > 0 && capitals >= sentences.length * 0.8, note: `${capitals} of ${sentences.length}` },
    { label: level === 'B1' ? 'Linking words (koska, että, mutta, lisäksi ...)' : 'Joins ideas (ja, mutta, koska ...)', ok: used.length >= (level === 'B1' ? 3 : 1), note: used.length ? used.join(', ') : 'none yet' },
  ];
  const pointShare = points.filter((p) => p.ok).length / Math.max(1, points.length);
  const checkShare = checks.filter((c) => c.ok).length / checks.length;
  const score = words < 5 ? 0 : Math.round((0.65 * pointShare + 0.35 * checkShare) * 100) / 100;
  return { score, words, points, checks };
}

/** Check a spoken answer from the recogniser transcript. */
export function checkSpeaking(task, transcript, seconds = 0) {
  const ws = norm(transcript).split(' ').filter(Boolean);
  // A keyword may list alternatives, 'patteri|lämmitys': any of them counts; the first is shown.
  const heard = task.keywords.map((k) => {
    const alts = k.split('|').map((a) => norm(a)).filter(Boolean);
    const ok = alts.some((a) => { const stem = a.slice(0, Math.max(3, Math.min(5, a.length - 1))); return ws.some((w) => w.startsWith(stem)); });
    return { word: k.split('|')[0], ok };
  });
  const share = heard.filter((h) => h.ok).length / Math.max(1, heard.length);
  const target = Math.max(8, Math.round(task.speakSec * 1.2));
  const amount = Math.min(1, ws.length / target);
  const score = Math.round((0.6 * share + 0.4 * amount) * 100) / 100;
  return { score, words: ws.length, heard, wpm: seconds > 0 ? Math.round((ws.length / seconds) * 60) : null };
}

/** Mix machine score and self-assessment (1..4) for writing and speaking. */
export const mixedScore = (machine, self) => Math.round((0.5 * machine + 0.5 * ((self - 1) / 3)) * 100) / 100;

/**
 * Readiness per skill for a set: the mean of the last scores of up to 3 tasks, with how many tasks support it.
 * band: 'none' (no data), 'building' (< 0.5), 'close' (0.5 to 0.75), 'ready' (>= 0.75, at least 2 tasks).
 */
export function readiness(state, tasks) {
  const out = {};
  for (const skill of Object.keys(SKILL_NAMES)) {
    const own = tasks.filter((t) => t.skill === skill);
    const last = own.map((t) => (state.yki[t.id] || []).slice(-1)[0]).filter(Boolean).sort((a, b) => b.t - a.t).slice(0, 3);
    if (!last.length) { out[skill] = { score: null, n: 0, band: 'none', of: own.length }; continue; }
    const score = last.reduce((s, r) => s + r.score, 0) / last.length;
    const band = score >= 0.75 && last.length >= 2 ? 'ready' : score >= 0.5 ? 'close' : 'building';
    out[skill] = { score, n: last.length, band, of: own.length };
  }
  return out;
}

export const BAND_TEXT = {
  none: 'Not tried yet',
  building: 'Building up',
  close: 'Getting close',
  ready: 'Looks ready',
};

/** Self-assessment rubric, written for learners, after the YKI criteria (task, range, accuracy, fluency). */
export const RUBRIC = {
  writing: [
    'I could not do the task yet.',
    'I did part of the task with simple words; some parts are hard to understand.',
    'I did the whole task; the reader understands me, with some mistakes.',
    'I did the whole task clearly, in a suitable style, and linked my ideas.',
  ],
  speaking: [
    'I could not say much yet.',
    'I said a few things with pauses and simple words.',
    'I did the task; the listener would understand me despite mistakes.',
    'I did the task fluently and clearly, and gave reasons or details.',
  ],
};
