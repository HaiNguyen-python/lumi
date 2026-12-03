/**
 * Exercises, built from a lesson's words, sentences and drills.
 *
 * The same sentence becomes a harder exercise as the learner gets better at it (a ladder from recognising to
 * producing, as in "trace before write"):
 *
 *   rung 0  choose  read and hear the Finnish, pick the English meaning
 *   rung 1  listen  hear the Finnish only, pick what was said           (skipped when listening is off)
 *   rung 2  build   English shown, put Finnish word tiles in order
 *   rung 3  type    English shown, type the Finnish
 *   rung 4  speak   say the Finnish sentence aloud                       (only with a microphone and recogniser)
 *
 * Words become choose (Finnish to English, then English to Finnish) and match exercises. Drills are used as they are.
 * Every exercise has a stable `key` (lesson, source, index) so results can be stored per item.
 */
import { shuffle, shuffleChanged, pick } from './rng.js';
import { tilesOf, norm } from './grade.js';

export const RUNGS = ['choose', 'listen', 'build', 'type', 'speak'];

/** All sources in a lesson: { key, type: 'word' | 'sentence' | 'drill', i, data } */
export function sourcesOf(lesson) {
  const out = [];
  (lesson.words || []).forEach((data, i) => out.push({ key: `${lesson.id}:w${i}`, type: 'word', i, data }));
  (lesson.sentences || []).forEach((data, i) => out.push({ key: `${lesson.id}:s${i}`, type: 'sentence', i, data }));
  (lesson.drills || []).forEach((data, i) => out.push({ key: `${lesson.id}:d${i}`, type: 'drill', i, data }));
  return out;
}

export function sourceByKey(lesson, key) {
  return sourcesOf(lesson).find((s) => s.key === key) || null;
}

/** Which rung an item is on: its clean answers, nudged by the lesson's mastery and the session's adjustment. */
export function rungFor(itemRec, lessonPL = 0.15, shift = 0) {
  const ok = itemRec ? itemRec.ok : 0;
  let r = Math.min(4, ok);
  if (lessonPL > 0.75) r += 1;
  return Math.max(0, Math.min(4, r + shift));
}

/** Pick an available rung at or below the wanted one (listen and speak can be switched off). */
export function availableRung(rung, { canListen = true, canSpeak = true } = {}) {
  let r = rung;
  if (r === 4 && !canSpeak) r = 3;
  if (r === 1 && !canListen) r = 2;
  return r;
}

const allSentences = (lesson, other) => [...(lesson.sentences || []), ...(other || [])];

/** Distractor English meanings for a sentence: other sentences of the lesson (and neighbours). */
function enDistractors(rng, lesson, s, n, pool) {
  const cands = allSentences(lesson, pool).filter((x) => norm(x.en) !== norm(s.en)).map((x) => x.en);
  return shuffle(rng, [...new Set(cands)]).slice(0, n);
}

function fiDistractors(rng, lesson, s, n, pool) {
  const cands = allSentences(lesson, pool).filter((x) => norm(x.fi) !== norm(s.fi)).map((x) => x.fi);
  return shuffle(rng, [...new Set(cands)]).slice(0, n);
}

/** Extra tiles that do not belong: words from other sentences that are not in this one. */
function extraTiles(rng, lesson, s, n, pool) {
  const mine = new Set(tilesOf(s.fi).map((w) => w.toLowerCase()));
  const cands = allSentences(lesson, pool).flatMap((x) => tilesOf(x.fi)).filter((w) => !mine.has(w.toLowerCase()));
  return shuffle(rng, [...new Set(cands)]).slice(0, n);
}

/**
 * Build one exercise from a source.
 * opts: { rung, rng, pool: sentences from other lessons for distractors, settings }
 */
export function buildExercise(lesson, src, { rung = 0, rng, pool = [], settings = {} } = {}) {
  const base = { key: src.key, lessonId: lesson.id, skills: (src.data.skills || lesson.skills || []).slice(0, 2) };
  if (src.type === 'drill') {
    const d = src.data;
    if (d.kind === 'fill') {
      return { ...base, kind: 'fill', text: d.text, en: d.en, options: shuffle(rng, d.options), answer: d.answer, explain: d.explain, audio: d.text.replace('___', d.answer) };
    }
    const order = shuffle(rng, d.options.map((_, i) => i));
    return { ...base, kind: 'dialogue', context: d.context, line: d.line, options: order.map((i) => d.options[i]), answer: d.options[d.answer], explain: d.explain, audio: d.line };
  }
  if (src.type === 'word') {
    const w = src.data;
    const others = (lesson.words || []).filter((x) => x !== w);
    if (rung >= 2) {
      // English to Finnish
      const opts = shuffle(rng, [w.fi, ...shuffle(rng, others).slice(0, 3).map((x) => x.fi)]);
      return { ...base, kind: 'choose', dir: 'en-fi', prompt: w.en, options: opts, answer: w.fi, audio: w.fi, spoken: w.spoken, skills: lesson.skills.slice(0, 1) };
    }
    const opts = shuffle(rng, [w.en, ...shuffle(rng, others).slice(0, 3).map((x) => x.en)]);
    return { ...base, kind: 'choose', dir: 'fi-en', prompt: w.fi, options: opts, answer: w.en, audio: w.fi, spoken: w.spoken, skills: lesson.skills.slice(0, 1) };
  }
  const s = src.data;
  const kind = RUNGS[availableRung(rung, settings)];
  const accepted = [s.fi, ...(s.alt || [])];
  const common = { ...base, fi: s.fi, en: s.en, spoken: s.spoken, hint: s.hint, audio: s.fi, accepted };
  if (kind === 'choose') {
    return { ...common, kind, dir: 'fi-en', prompt: s.fi, options: shuffle(rng, [s.en, ...enDistractors(rng, lesson, s, 3, pool)]), answer: s.en };
  }
  if (kind === 'listen') {
    return { ...common, kind, options: shuffle(rng, [s.fi, ...fiDistractors(rng, lesson, s, 2, pool)]), answer: s.fi };
  }
  if (kind === 'build') {
    const tiles = tilesOf(s.fi);
    const extra = extraTiles(rng, lesson, s, Math.min(3, Math.max(2, Math.ceil(tiles.length / 2))), pool);
    return { ...common, kind, prompt: s.en, bank: shuffleChanged(rng, [...tiles, ...extra]), answerTiles: tiles };
  }
  return { ...common, kind, prompt: s.en };
}

/** A match exercise: up to 5 word pairs from the lesson. */
export function buildMatch(lesson, rng, keys = null) {
  const words = (lesson.words || []).map((w, i) => ({ ...w, key: `${lesson.id}:w${i}` }));
  const chosen = keys ? words.filter((w) => keys.includes(w.key)) : shuffle(rng, words).slice(0, 5);
  return {
    key: `${lesson.id}:match`,
    lessonId: lesson.id,
    kind: 'match',
    skills: lesson.skills.slice(0, 1),
    pairs: chosen.map((w) => ({ fi: w.fi, en: w.en, key: w.key })),
    left: shuffle(rng, chosen.map((w) => w.fi)),
    right: shuffle(rng, chosen.map((w) => w.en)),
  };
}

/** The correct answer of an exercise as text (shown after a miss). */
export function answerText(ex) {
  if (ex.kind === 'build' || ex.kind === 'type' || ex.kind === 'speak') return ex.fi;
  if (ex.kind === 'fill') return ex.text.replace('___', ex.answer);
  if (ex.kind === 'match') return ex.pairs.map((p) => `${p.fi} = ${p.en}`).join(', ');
  return ex.answer;
}

/** A worked example for help: a different sentence from the lesson that shares a skill (never the item itself). */
export function similarSentence(lesson, ex, rng) {
  const sents = (lesson.sentences || []).filter((s) => norm(s.fi) !== norm(ex.fi || ex.audio || ''));
  const share = sents.filter((s) => (s.skills || []).some((t) => (ex.skills || []).includes(t)));
  return (share.length ? pick(rng, share) : sents.length ? pick(rng, sents) : null);
}

/** The teach card that best explains an exercise (for the "grammar note" help). */
export function noteFor(lesson, ex) {
  const cards = lesson.teach || [];
  if (!cards.length) return null;
  const text = norm(ex.fi || ex.audio || '');
  const scored = cards.map((c) => {
    const ws = (c.examples || []).flatMap((e) => norm(e.fi).split(' '));
    const hits = ws.filter((w) => w.length > 2 && text.includes(w)).length;
    return { c, hits };
  });
  scored.sort((a, b) => b.hits - a.hits);
  return scored[0].c;
}

/** The hint shown for an exercise (never the answer). */
export function hintFor(lesson, ex) {
  if (ex.hint) return ex.hint;
  if (ex.kind === 'fill' || ex.kind === 'dialogue') {
    const card = noteFor(lesson, ex);
    return card ? `Think of "${card.title}".` : 'Read the whole sentence first, then the options.';
  }
  if (ex.kind === 'choose' && ex.dir === 'fi-en') return `Listen again and find the word you know best in "${ex.prompt}".`;
  if (ex.kind === 'choose') return `It starts with "${String(ex.answer).slice(0, 2)}".`;
  return 'Break it into words you know.';
}
