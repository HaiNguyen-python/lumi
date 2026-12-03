/**
 * What the learner knows, and when to check it again.
 *
 * Three levels of the learner model, all on the learner's device:
 *  - lessons (concepts): Bayesian knowledge tracing on unaided first attempts, plus memory checks the next day,
 *    one week later and then at personal, widening intervals (as in Adaptive Programming Lab);
 *  - skills (grammar and topic tags such as partitive or health): knowledge tracing across all lessons, which
 *    drives the "weak spots" practice and the personal plan;
 *  - items (one word or sentence): how often it was right, which sets how hard the next exercise on it is.
 *
 * Only unaided first attempts count as full evidence: an answer reached with help says little about what the
 * learner can do alone in a real conversation or in the YKI test.
 */

const DAY = 86400000;

export const BKT = { init: 0.15, learn: 0.18, learnAssisted: 0.08, slip: 0.1 };

/** Days until the next memory check, by stage. Stage 1 = lesson learned, 2 = next-day check passed, 3 = one-week check passed. */
export const INTERVALS = [0, 1, 7, 21, 60, 120];
export const MAX_STAGE = INTERVALS.length - 1;

export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** Personal spacing: a sure pass stretches the next gap, a shaky pass or a miss shrinks it (stages 3 and up). */
export const EASE = { min: 0.7, max: 1.5, up: 1.15, down: 0.85, start: 1 };
export const easeOf = (concept) => (concept && Number.isFinite(concept.ease) ? clamp(concept.ease, EASE.min, EASE.max) : EASE.start);

export function intervalFor(stage, ease = EASE.start) {
  const base = INTERVALS[Math.min(MAX_STAGE, Math.max(0, stage))];
  return stage >= 3 ? Math.max(INTERVALS[2] + 1, Math.round(base * clamp(ease, EASE.min, EASE.max))) : base;
}

/** Mix ideas from different groups instead of blocking them, keeping the priority order as far as possible. */
export function interleave(ids, groupOf) {
  const rest = [...ids];
  const out = [];
  while (rest.length) {
    const last = out.length ? groupOf(out[out.length - 1]) : null;
    let i = rest.findIndex((id) => groupOf(id) !== last);
    if (i < 0) i = 0;
    out.push(rest.splice(i, 1)[0]);
  }
  return out;
}

export function dayKey(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function startOfDay(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function daysLater(ts, n) {
  const d = new Date(startOfDay(ts));
  d.setDate(d.getDate() + n);
  return d.getTime();
}

export function daysBetween(a, b) {
  return Math.round((startOfDay(b) - startOfDay(a)) / DAY);
}

/** One knowledge-tracing step. correct: the first, unaided attempt was right. assisted: finished with help. */
export function updateMastery(pL, { correct, guess, assisted = false }) {
  const s = BKT.slip;
  const posterior = correct
    ? (pL * (1 - s)) / (pL * (1 - s) + (1 - pL) * guess)
    : (pL * s) / (pL * s + (1 - pL) * (1 - guess));
  const learn = assisted ? BKT.learnAssisted : BKT.learn;
  return clamp(posterior + (1 - posterior) * learn, 0.01, 0.995);
}

// ---------------------------------------------------------------- lessons (concepts)

export function newConcept(pL = BKT.init) {
  return { pL, stage: 0, best: 0, due: null, learned: null, last: null, lastCheck: null, checks: [], ease: EASE.start };
}

export function getConcept(state, lessonId) {
  if (!state.concepts[lessonId]) state.concepts[lessonId] = newConcept();
  return state.concepts[lessonId];
}

/** A lesson finished for the first time: the next-day check is scheduled. */
export function markLearned(concept, now) {
  if (!concept.learned) concept.learned = now;
  if (concept.stage < 1) {
    concept.stage = 1;
    concept.due = daysLater(now, INTERVALS[1]);
  }
  concept.best = Math.max(concept.best, 1);
  if (!concept.lastCheck) concept.lastCheck = now;
  concept.last = now;
}

export const checkGapDays = (concept, now) => {
  const from = concept.lastCheck || concept.last;
  return from ? daysBetween(from, now) : 0;
};

/** Apply a memory check. Pass: next, longer interval. Miss: one stage back, check again tomorrow. */
export function applyMemoryCheck(concept, ok, now, { conf = null } = {}) {
  const before = concept.stage;
  const gapDays = checkGapDays(concept, now);
  let ease = easeOf(concept);
  if (ok) {
    if (conf >= 4) ease *= EASE.up;
    else if (conf && conf <= 2) ease *= EASE.down;
  } else ease *= EASE.down;
  concept.ease = Math.round(clamp(ease, EASE.min, EASE.max) * 1000) / 1000;
  if (ok) {
    concept.stage = Math.min(MAX_STAGE, Math.max(1, before) + 1);
    concept.best = Math.max(concept.best, concept.stage);
    concept.due = daysLater(now, intervalFor(concept.stage, concept.ease));
  } else {
    concept.stage = Math.max(1, before - 1);
    concept.due = daysLater(now, 1);
  }
  concept.last = now;
  concept.lastCheck = now;
  return { before, after: concept.stage, gapDays, nextInDays: daysBetween(now, concept.due), ease: concept.ease };
}

/** Flames on a lesson: 1 learned, 2 remembered the next day, 3 remembered after a week. */
export const flames = (concept) => (concept ? Math.min(3, concept.best || 0) : 0);

export const isDue = (concept, now) => !!(concept && concept.stage >= 1 && concept.due !== null && concept.due <= now);

export function dueConcepts(state, now, lessonIds) {
  return lessonIds
    .filter((id) => isDue(state.concepts[id], now))
    .sort((a, b) => state.concepts[a].due - state.concepts[b].due);
}

/** Estimated chance the lesson is still remembered now (strength bars). */
export function strength(concept, now) {
  if (!concept || concept.stage < 1) return concept ? concept.pL * 0.5 : 0;
  const base = [1, 2, 9, 30, 90, 180][Math.min(concept.stage, 5)];
  const halfLife = concept.stage >= 3 ? base * easeOf(concept) : base;
  const days = Math.max(0, (now - (concept.last || now)) / DAY);
  return concept.pL * Math.pow(0.5, days / halfLife);
}

// ---------------------------------------------------------------- skills (grammar and topic tags)

export function getSkill(state, tag) {
  if (!state.skills[tag]) state.skills[tag] = { pL: BKT.init, n: 0, right: 0, last: null };
  return state.skills[tag];
}

/** Update every tag of an item. */
export function updateSkills(state, tags, { correct, guess, assisted = false, now }) {
  for (const tag of tags || []) {
    const s = getSkill(state, tag);
    s.pL = updateMastery(s.pL, { correct, guess, assisted });
    s.n += 1;
    if (correct) s.right += 1;
    s.last = now;
  }
}

/** Skills with enough evidence, weakest first. */
export function weakSkills(state, { min = 3, limit = 3 } = {}) {
  return Object.entries(state.skills || {})
    .filter(([, s]) => s.n >= min)
    .sort((a, b) => a[1].pL - b[1].pL)
    .slice(0, limit)
    .map(([tag, s]) => ({ tag, ...s }));
}

// ---------------------------------------------------------------- items (one word or sentence)

export function getItem(state, key) {
  if (!state.items[key]) state.items[key] = { n: 0, ok: 0, streak: 0, last: null };
  return state.items[key];
}

/** Record an item result. Only a clean, unaided first try moves the item up the ladder. */
export function recordItem(state, key, { correct, assisted, now }) {
  const it = getItem(state, key);
  it.n += 1;
  if (correct && !assisted) { it.ok += 1; it.streak += 1; } else it.streak = 0;
  it.last = now;
  return it;
}

/** Chance of getting an exercise right by guessing, for knowledge tracing. */
export function guessProb(ex) {
  switch (ex.kind) {
    case 'choose': case 'listen': case 'fill': case 'dialogue': return 1 / Math.max(2, (ex.options || []).length);
    case 'match': return 0.05;
    case 'build': return 0.04;
    case 'type': case 'speak': return 0.02;
    default: return 0.05;
  }
}
