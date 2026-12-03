/**
 * A learning session: the order of steps, and how it adapts while the learner works.
 *
 *  - Lesson, first time: teach cards and new words first, then recognition, then production (read before write).
 *  - Lesson again: no teaching, items with the weakest record first, at higher rungs.
 *  - Memory check: lessons that are due (next day, one week, then personal intervals), with confidence rated first.
 *  - Weak spots: items tagged with the learner's weakest skills, across all learned lessons.
 *  - Mistakes: the mistake notebook.
 *
 * While the session runs:
 *  - a miss brings the item back at the end ("let's try that again"), one rung easier;
 *  - after help, a solo check on the same idea follows two steps later: one try, no help;
 *  - three clean answers in a row move the next sentences one rung up (fast track), two misses one rung down.
 */
import { shuffle } from './rng.js';
import { updateBandit } from './help-policy.js';
import { sourcesOf, buildExercise, buildMatch, rungFor } from './exercises.js';
import { getItem, getConcept, guessProb, updateMastery, updateSkills, recordItem, markLearned, applyMemoryCheck, isDue, interleave } from './mastery.js';

export const XP = { clean: 2, helped: 1, lessonBonus: 5, perfectBonus: 5, checkBonus: 5 };

function wordsCard(lesson) {
  return { title: 'New words', words: lesson.words.map((w) => ({ fi: w.fi, en: w.en, spoken: w.spoken })) };
}

/** The plan for a lesson. */
export function lessonPlan(lesson, state, rng) {
  const rec = state.lessons[lesson.id];
  const src = sourcesOf(lesson);
  const words = src.filter((s) => s.type === 'word');
  const sents = src.filter((s) => s.type === 'sentence');
  const fills = src.filter((s) => s.type === 'drill' && s.data.kind === 'fill');
  const dialogues = src.filter((s) => s.type === 'drill' && s.data.kind === 'dialogue');
  const ex = (s, extra = {}) => ({ type: 'ex', lessonId: lesson.id, key: s.key, mode: 'learn', ...extra });
  const teach = (card) => ({ type: 'teach', lessonId: lesson.id, card });

  if (!rec || !rec.done) {
    const t = lesson.teach || [];
    const steps = [teach(t[0]), { type: 'words', lessonId: lesson.id, card: wordsCard(lesson) }];
    shuffle(rng, words).slice(0, 3).forEach((w) => steps.push(ex(w)));
    steps.push({ type: 'match', lessonId: lesson.id, key: `${lesson.id}:match`, mode: 'learn' });
    steps.push(ex(sents[0]), ex(sents[1]));
    if (t[1]) steps.push(teach(t[1]));
    if (fills[0]) steps.push(ex(fills[0]));
    steps.push(ex(sents[2]), ex(sents[3]));
    if (t[2]) steps.push(teach(t[2]));
    if (dialogues[0]) steps.push(ex(dialogues[0]));
    if (fills[1]) steps.push(ex(fills[1]));
    if (sents[4]) steps.push(ex(sents[4], { shift: 1 }));
    if (dialogues[1]) steps.push(ex(dialogues[1]));
    if (sents[5]) steps.push(ex(sents[5], { shift: 2 }));
    return steps.filter((s) => s.type !== 'teach' || s.card);
  }
  // Practice again: weakest items first, mixed kinds.
  const weakFirst = (list) => [...list].sort((a, b) => getItem(state, a.key).ok - getItem(state, b.key).ok || (getItem(state, a.key).last || 0) - (getItem(state, b.key).last || 0));
  const chosen = [
    ...weakFirst(sents).slice(0, 6),
    ...weakFirst([...fills, ...dialogues]).slice(0, 3),
    ...weakFirst(words).slice(0, 2),
  ];
  const steps = shuffle(rng, chosen).map((s) => ex(s));
  steps.splice(2, 0, { type: 'match', lessonId: lesson.id, key: `${lesson.id}:match`, mode: 'learn' });
  return steps;
}

/** Memory checks: up to 6 due lessons, 2 items each; the first item of each lesson is the rated check. */
export function reviewPlan(lessons, state, now, rng, { mistakes = true } = {}) {
  const due = lessons.filter((l) => isDue(state.concepts[l.id], now)).sort((a, b) => state.concepts[a.id].due - state.concepts[b.id].due).slice(0, 6);
  const steps = [];
  for (const l of due) {
    const src = sourcesOf(l).filter((s) => s.type !== 'word');
    const picked = shuffle(rng, src).sort((a, b) => getItem(state, a.key).ok - getItem(state, b.key).ok).slice(0, 2);
    picked.forEach((s, i) => steps.push({ type: 'ex', lessonId: l.id, key: s.key, mode: i === 0 ? 'memory' : 'learn', shift: 1 }));
  }
  let ordered = interleave(steps, (s) => s.lessonId);
  if (mistakes) {
    const byId = new Map(lessons.map((l) => [l.id, l]));
    const extra = (state.mistakes || []).filter((m) => byId.has(m.lessonId) && !ordered.some((s) => s.key === m.key)).slice(0, 4)
      .map((m) => ({ type: 'ex', lessonId: m.lessonId, key: m.key, mode: 'learn' }));
    ordered = [...ordered, ...extra];
  }
  return ordered;
}

/** Practice the weakest skills: items tagged with them from learned lessons. */
export function skillPlan(lessons, state, tags, rng, size = 10) {
  const learned = lessons.filter((l) => state.lessons[l.id] && state.lessons[l.id].done);
  const cands = learned.flatMap((l) => sourcesOf(l).filter((s) => s.type !== 'word' && (s.data.skills || []).some((t) => tags.includes(t))).map((s) => ({ l, s })));
  const ranked = shuffle(rng, cands).sort((a, b) => getItem(state, a.s.key).ok - getItem(state, b.s.key).ok).slice(0, size);
  return interleave(ranked.map(({ l, s }) => ({ type: 'ex', lessonId: l.id, key: s.key, mode: 'learn' })), (x) => x.lessonId);
}

/** The mistake notebook as a session. */
export function mistakesPlan(lessons, state, size = 10) {
  const ids = new Set(lessons.map((l) => l.id));
  return (state.mistakes || []).filter((m) => ids.has(m.lessonId)).slice(0, size).map((m) => ({ type: 'ex', lessonId: m.lessonId, key: m.key, mode: 'learn' }));
}

/**
 * The running session. `lessons` is a Map lessonId -> lesson (with neighbours for distractors).
 */
export class Session {
  constructor({ kind, steps, lessons, state, rng, now, settings }) {
    this.kind = kind;
    this.steps = steps;
    this.lessons = lessons;
    this.state = state;
    this.rng = rng;
    this.now = now;
    this.settings = settings;
    this.i = 0;
    this.shift = 0;
    this.cleanRun = 0;
    this.missRun = 0;
    this.results = [];
    this.xp = 0;
    this.memory = [];   // { lessonId, ok, conf, before, after }
    this.requeued = new Set();
    this.startedAt = now();
  }

  get total() { return this.steps.length; }
  get done() { return this.i >= this.steps.length; }
  /** Share of the session done, for the progress bar. */
  get progress() { return this.steps.length ? this.i / this.steps.length : 1; }

  current() { return this.steps[this.i] || null; }

  /** Build (once) the exercise for the current step. */
  exercise(step = this.current()) {
    if (!step || step.type === 'teach' || step.type === 'words') return null;
    if (step.ex) return step.ex;
    const lesson = this.lessons.get(step.lessonId);
    const pool = [...this.lessons.values()].filter((l) => l !== lesson).flatMap((l) => l.sentences || []).slice(0, 40);
    if (step.type === 'match') { step.ex = buildMatch(lesson, this.rng); return step.ex; }
    const src = sourcesOf(lesson).find((s) => s.key === step.key);
    if (!src) return null;
    const concept = this.state.concepts[lesson.id];
    let rung = rungFor(getItem(this.state, src.key), concept ? concept.pL : 0.15, (step.shift || 0) + this.shift);
    if (step.mode === 'retry') rung = Math.max(0, rung - 1);
    if (step.mode === 'memory' || step.mode === 'check') rung = Math.max(2, rung);
    step.ex = buildExercise(lesson, src, { rung, rng: this.rng, pool, settings: this.settings });
    step.ex.mode = step.mode;
    return step.ex;
  }

  next() { this.i += 1; }

  /**
   * Record an answered exercise.
   * r: { correct (first try, no help), solved (finally right), helps: [arms], conf (1..5 or null) }
   * Returns { xp, memory } for the feedback.
   */
  answer(r) {
    const step = this.current();
    const ex = this.exercise(step);
    const now = this.now();
    const assisted = (r.helps || []).length > 0;
    const lesson = this.lessons.get(step.lessonId);
    const guess = guessProb(ex);
    const out = { xp: 0, memory: null };

    // Item, skill and lesson evidence (match exercises count their words)
    const keys = ex.kind === 'match' ? ex.pairs.map((p) => p.key) : [ex.key];
    for (const k of keys) recordItem(this.state, k, { correct: r.correct, assisted, now });
    updateSkills(this.state, ex.skills, { correct: r.correct, guess, assisted, now });
    const concept = getConcept(this.state, lesson.id);
    concept.pL = updateMastery(concept.pL, { correct: r.correct, guess, assisted });
    this.state.counters.exercises += 1;
    if (r.correct) this.state.counters.firstTry += 1;
    if (ex.kind === 'speak') this.state.counters.spoken += 1;
    if (ex.kind === 'listen') this.state.counters.heard += 1;

    // Memory check: the first rated item of a due lesson moves its schedule.
    if (step.mode === 'memory') {
      const res = applyMemoryCheck(concept, r.correct, now, { conf: r.conf });
      concept.checks = [...(concept.checks || []), { t: now, conf: r.conf || null, ok: r.correct, gap: res.gapDays }].slice(-40);
      out.memory = res;
      this.memory.push({ lessonId: lesson.id, ok: r.correct, conf: r.conf, ...res });
    } else if (step.mode === 'check' && r.conf) {
      concept.checks = [...(concept.checks || []), { t: now, conf: r.conf, ok: r.correct, solo: true }].slice(-40);
    }

    // Help policy outcome: a solo check after help is the reward for the help that was chosen.
    if (step.mode === 'check' && step.decision && step.decision.proximal === null) {
      step.decision.proximal = r.correct ? 1 : 0;
      updateBandit(this.state.bandit, step.decision.ctx, step.decision.arm, step.decision.proximal);
    }

    // Mistake notebook
    const m = this.state.mistakes;
    const idx = m.findIndex((x) => x.key === ex.key);
    if (!r.correct && ex.kind !== 'match') {
      if (idx >= 0) { m[idx].n += 1; m[idx].t = now; } else m.unshift({ key: ex.key, lessonId: lesson.id, t: now, n: 1 });
      if (m.length > 60) m.length = 60;
    } else if (r.correct && idx >= 0 && this.kind !== 'lesson' && step.mode !== 'retry') m.splice(idx, 1);

    // Adapt the rest of the session.
    if (r.correct) { this.cleanRun += 1; this.missRun = 0; } else { this.missRun += 1; this.cleanRun = 0; }
    if (this.cleanRun >= 3 && this.shift < 1) { this.shift += 1; this.cleanRun = 0; }
    if (this.missRun >= 2 && this.shift > -1) { this.shift -= 1; this.missRun = 0; }

    // Only original steps add more steps (a retry, a solo check), so a session always ends: every original step
    // adds at most two.
    if (!r.correct && step.mode === 'learn' && !this.requeued.has(step.key) && ex.kind !== 'match') {
      this.requeued.add(step.key);
      this.steps.push({ type: 'ex', lessonId: step.lessonId, key: step.key, mode: 'retry' });
    }
    if (assisted && step.mode === 'learn') {
      const other = this.soloCheckFor(lesson, ex);
      if (other) this.steps.splice(Math.min(this.steps.length, this.i + 3), 0, { type: 'ex', lessonId: lesson.id, key: other.key, mode: 'check', decision: r.decision || null });
    }

    out.xp = r.correct ? XP.clean : r.solved ? XP.helped : 0;
    this.xp += out.xp;
    this.results.push({ key: ex.key, kind: ex.kind, mode: step.mode, correct: r.correct, solved: !!r.solved, helps: r.helps || [], conf: r.conf || null });
    return out;
  }

  /** Another item of the same lesson that shares a skill, for the solo check after help. */
  soloCheckFor(lesson, ex) {
    const used = new Set(this.steps.map((s) => s.key));
    const src = sourcesOf(lesson).filter((s) => s.type !== 'word' && s.key !== ex.key);
    const share = src.filter((s) => (s.data.skills || []).some((t) => (ex.skills || []).includes(t)));
    const fresh = (list) => list.filter((s) => !used.has(s.key));
    return fresh(share)[0] || share[0] || fresh(src)[0] || null;
  }

  /** Close the session: lesson completion, bonus XP. Returns the summary. */
  finish() {
    const now = this.now();
    const answered = this.results.filter((r) => r.mode !== 'retry');
    const clean = answered.filter((r) => r.correct).length;
    const acc = answered.length ? clean / answered.length : 1;
    let bonus = 0;
    if (this.kind === 'lesson') {
      const id = this.steps[0].lessonId;
      const rec = this.state.lessons[id] || { done: false, runs: 0, best: 0 };
      const first = !rec.done;
      rec.done = true;
      rec.runs += 1;
      rec.best = Math.max(rec.best || 0, Math.round(acc * 100));
      rec.last = now;
      this.state.lessons[id] = rec;
      markLearned(getConcept(this.state, id), now);
      bonus += XP.lessonBonus;
      if (acc === 1) bonus += XP.perfectBonus;
      if (first) this.firstTime = true;
    } else {
      bonus += this.memory.length ? XP.checkBonus : XP.lessonBonus;
    }
    this.xp += bonus;
    return { xp: this.xp, bonus, accuracy: acc, clean, answered: answered.length, minutes: Math.max(1, Math.round((now - this.startedAt) / 60000)), memory: this.memory, firstTime: !!this.firstTime };
  }
}
