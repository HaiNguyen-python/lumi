/**
 * Situations (Tilanteet): real conversations from life in Finland, and the learner model behind them.
 *
 * A situation is a short, branching conversation with one person (a barista, a nurse on the phone, the boss, a Kela
 * clerk). Each turn the other person says something and the learner answers. Replies are judged the way a Finn
 * would judge them, on three things that make communication work:
 *  - understood: the learner understood what was said (no wrong-function reply, no need to reveal the text);
 *  - appropriate: the reply fits the situation (te or sinä, polite enough, not oddly formal or blunt);
 *  - clear: the reply says what is needed (the time, the symptom, the address), so the goal gets done.
 *
 * Adaptive:
 *  - the same situation is replayed in harder modes as the learner masters it: guided (English shown) → choose
 *    (Finnish only) → listen (hear it first, text hidden) → own words (say or type the reply yourself);
 *  - communication skills (asking politely, asking to repeat, phone calls, small talk, explaining a problem ...) are
 *    tracked with knowledge tracing on unaided first replies, and weak ones pull matching situations forward;
 *  - situations come back for a replay after 2 days, a week, 3 weeks and 2 months, each time in a harder mode.
 * Personal: recommendations use the goal, the situations the learner said they need (interests), their life in
 * Finland (work, children, renting ...), their level and what they have already learned on the path.
 */
import { norm, undot } from './grade.js';
import { updateMastery, BKT, daysLater, daysBetween, clamp, dayKey } from './mastery.js';
import { GOALS } from './state.js';

export const MODES = [
  { id: 'guided', label: 'Guided', fi: 'Tuettu', blurb: 'Choose your reply; English is shown.' },
  { id: 'choose', label: 'Finnish only', fi: 'Valitse', blurb: 'Choose your reply; everything is in Finnish.' },
  { id: 'listen', label: 'Listen first', fi: 'Kuuntele', blurb: 'Hear the other person; the text is hidden until you need it.' },
  { id: 'produce', label: 'Your own words', fi: 'Omin sanoin', blurb: 'Say or type your reply yourself.' },
];
export const MAX_MODE = MODES.length - 1;

/** Communication skills, tracked across all situations. */
export const COMM = {
  greet: 'Greeting and saying goodbye',
  request: 'Asking for things politely',
  repair: 'Asking to repeat or explain',
  register: 'Formal or casual (te / sinä)',
  smalltalk: 'Small talk',
  phone: 'Phone calls',
  explain: 'Explaining a problem',
  details: 'Giving details (name, time, place)',
  understand: 'Understanding details',
  opinion: 'Agreeing and disagreeing',
};

/** What can be wrong with a reply that is understood but does not work well. */
export const ISSUES = {
  register: 'Formal or casual',
  blunt: 'Too short or blunt',
  unclear: 'Missing information',
  grammar: 'Grammar',
};

/** The learner's life in Finland (optional), used to pick situations. */
export const LIFE = {
  newcomer: { label: 'I recently moved to Finland', why: 'useful when you are new in Finland' },
  work: { label: 'I work in Finland', why: 'useful at your work' },
  jobseek: { label: 'I am looking for work', why: 'useful while you look for work' },
  study: { label: 'I study in Finland', why: 'useful for your studies' },
  kids: { label: 'I have children here', why: 'useful as a parent in Finland' },
  renting: { label: 'I rent my home', why: 'useful when you rent your home' },
};

/** Days until a situation comes back for a replay, by stage. */
export const SIT_INTERVALS = [0, 2, 7, 21, 60];
const RANK = { A1: 1, A2: 2, B1: 3 };
const QUALITY_SCORE = { best: 1, ok: 0.65, bad: 0.25 };

// ---------------------------------------------------------------- records

export function getSit(state, id) {
  if (!state.situations) state.situations = {};
  if (!state.situations[id]) state.situations[id] = { runs: 0, best: 0, last: null, mode: null, stage: 0, due: null, scores: [] };
  return state.situations[id];
}

export function getComm(state, tag) {
  if (!state.comm) state.comm = {};
  if (!state.comm[tag]) state.comm[tag] = { pL: BKT.init, n: 0, right: 0, last: null };
  return state.comm[tag];
}

export const isSitDue = (rec, now) => !!(rec && rec.stage >= 1 && rec.due !== null && rec.due <= now);

/** The learner's level from the path: A1 until the A1 units are done, B1 once half of the A2 lessons are done. */
export function learnerLevel(state, units) {
  const share = (lv) => {
    const ls = units.filter((u) => u.level === lv).flatMap((u) => u.lessons);
    if (!ls.length) return 1;
    return ls.filter((l) => state.lessons[l.id] && state.lessons[l.id].done).length / ls.length;
  };
  if (share('A1') < 0.99) return 'A1';
  return share('A2') >= 0.5 ? 'B1' : 'A2';
}

/** Share of the lessons in the situation's related units that are done (0..1; 1 when it has none). */
export function readyShare(state, sit, units) {
  const ls = units.filter((u) => (sit.units || []).includes(u.id)).flatMap((u) => u.lessons);
  if (!ls.length) return 1;
  return ls.filter((l) => state.lessons[l.id] && state.lessons[l.id].done).length / ls.length;
}

/**
 * The mode to start in. A replayed situation remembers its own mode; a new one starts from how far the learner is
 * with the related lessons and how strong their communication skills are.
 */
export function suggestedMode(state, sit, units) {
  const rec = state.situations && state.situations[sit.id];
  if (rec && Number.isInteger(rec.mode)) return clamp(rec.mode, 0, MAX_MODE);
  const gap = RANK[sit.level] - RANK[learnerLevel(state, units)];
  if (gap > 0) return 0;
  const ready = readyShare(state, sit, units) >= 0.67;
  const strong = commSkillsOf(sit).every((t) => state.comm && state.comm[t] && state.comm[t].pL >= 0.7);
  if (gap < 0) return strong ? 2 : 1;
  return ready ? (strong ? 2 : 1) : 0;
}

/** Every communication skill a situation trains. */
export const commSkillsOf = (sit) => [...new Set(Object.values(sit.turns || {}).flatMap((t) => t.skills || []))];

// ---------------------------------------------------------------- free replies (own words mode)

const WHOLE = new Set(['en', 'ei', 'et', 'emme', 'ette', 'eivat', 'oon', 'on', 'jo', 'ja', 'se', 'ne']);
const stemOk = (alt, ws) => {
  const a = undot(norm(alt));
  if (!a) return false;
  // A key ending in * is an exact prefix: henkilöllis* matches henkilöllisyystodistus but not henkilötunnus.
  if (a.endsWith('*')) return ws.some((w) => w.startsWith(a.slice(0, -1)));
  if (a.includes(' ')) return ` ${ws.join(' ')} `.includes(` ${a}`);
  // Short function words (en, ei, oon) must be the whole word, or the word with a clitic (enkä, eikö, eihän);
  // otherwise en would also match ensin and ei would match eilen. Digits keep matching as a prefix (11.30).
  if (WHOLE.has(a)) return ws.some((w) => w.startsWith(a) && /^(ka|ko|han|pa|kin|kaan)?$/.test(w.slice(a.length)));
  const stem = a.length <= 4 ? a : a.slice(0, Math.max(4, Math.min(6, a.length - 2)));
  return ws.some((w) => w.startsWith(stem));
};

const POLITE = ['kiitos', 'kiitti', 'anteeksi', 'ole hyvä', 'olkaa hyvä', 'saisinko', 'saisin', 'voisitko', 'voisitteko', 'voisinko', 'voinko', 'saanko', 'haluaisin', 'ottaisin', 'olisiko', 'onnistuisiko', 'pyytäisin', 'kiva', 'mukava', 'hei', 'moi', 'päivää', 'huomenta'];
export const isPolite = (text) => {
  const ws = undot(norm(text)).split(' ').filter(Boolean);
  return POLITE.some((p) => stemOk(p, ws)) || ws.some((w) => /isi(n|t|mme|tte|vat)?(ko|kö)?$/.test(w) && w.length > 5);
};

const wordSet = (s) => new Set(undot(norm(s)).split(' ').filter((w) => w.length > 1).map((w) => w.slice(0, 5)));
function overlap(a, b) {
  const A = wordSet(a);
  const B = wordSet(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / Math.max(A.size, B.size);
}

/**
 * Grade a reply in the learner's own words (typed or spoken). A turn lists `keys`: what the other person must hear
 * for the conversation to work ('kahvi|kahvia' means either). Returns
 * { q: 'best'|'ok'|'bad', issue, why, keys: [{ word, ok }], match } where match is the closest written reply.
 */
export function gradeFree(turn, text) {
  const ws = undot(norm(text)).split(' ').filter(Boolean);
  const keys = (turn.keys || []).map((k) => ({ word: k.split('|')[0].replace(/\*$/, ''), ok: k.split('|').some((a) => stemOk(a, ws)) }));
  const missing = keys.filter((k) => !k.ok).map((k) => k.word);
  const replies = turn.replies || [];
  const ranked = replies.map((r) => ({ r, o: overlap(text, r.fi) })).sort((a, b) => b.o - a.o);
  const best = replies.find((r) => r.q === 'best') || replies[0];
  if (!ws.length) return { q: 'bad', issue: null, why: 'Say or type a reply in Finnish.', keys, match: best, missing };
  const closest = ranked[0];
  if (closest && closest.r.q === 'bad' && closest.o >= 0.75) return { q: 'bad', issue: closest.r.issue || null, why: closest.r.why, keys, match: closest.r, missing };
  if (missing.length) {
    return { q: 'bad', issue: 'unclear', keys, match: best, missing,
      why: `The other person needs to hear: ${missing.map((m) => `“${m}”`).join(', ')}. Try again, or see the options.` };
  }
  if (closest && closest.r.q === 'ok' && closest.o >= 0.6) return { q: 'ok', issue: closest.r.issue || null, why: closest.r.why, keys, match: closest.r, missing };
  if (turn.polite && !isPolite(text)) {
    return { q: 'ok', issue: 'blunt', keys, match: best, missing,
      why: 'Understood, but it sounds blunt here. Add kiitos, or ask with a polite form such as saisinko or voisitteko.' };
  }
  return { q: 'best', issue: null, why: '', keys, match: closest && closest.r.q === 'best' ? closest.r : best, missing };
}

// ---------------------------------------------------------------- a run

/**
 * One turn's outcome: { turnId, q (first reply quality), issue, tries, assisted, repairs, skills }.
 *   assisted: the learner revealed the text in listen mode, showed the English, or fell back to options in own-words mode.
 *   repairs: times the learner asked the other person to repeat (a real skill: never a penalty on its own).
 * A comprehension check is an outcome with kind 'check' and q 'best' or 'bad'.
 */
export function turnScore(o) {
  let s = QUALITY_SCORE[o.q] ?? 0.25;
  if (o.assisted) s -= 0.25;
  if (o.repairs > 2) s -= 0.1;
  return clamp(s, 0.1, 1);
}

/** Totals for a finished run. Scores are 0..1. */
export function runSummary(outcomes) {
  const n = Math.max(1, outcomes.length);
  const share = (fn) => Math.round((outcomes.filter(fn).length / n) * 100) / 100;
  const issues = {};
  for (const o of outcomes) if (o.q === 'ok' && o.issue) issues[o.issue] = (issues[o.issue] || 0) + 1;
  return {
    score: Math.round((outcomes.reduce((a, o) => a + turnScore(o), 0) / n) * 100) / 100,
    understood: share((o) => o.q !== 'bad' && !o.assisted),
    appropriate: share((o) => !(o.q === 'ok' && (o.issue === 'register' || o.issue === 'blunt'))),
    clear: share((o) => o.q !== 'bad' && !(o.q === 'ok' && (o.issue === 'unclear' || o.issue === 'grammar'))),
    firstBest: outcomes.filter((o) => o.q === 'best' && !o.assisted).length,
    turns: outcomes.length,
    repairs: outcomes.reduce((a, o) => a + (o.repairs || 0), 0),
    issues,
  };
}

/** Chance of a right first reply by guessing, for knowledge tracing. */
export const guessFor = (mode, nOptions) => (mode >= 3 ? 0.03 : 1 / Math.max(2, nOptions || 3));

/**
 * Save a finished run: communication skills (knowledge tracing on unaided first replies), the situation's record,
 * the next mode (up after a strong run, down after a weak one) and the next replay.
 */
export function applyRun(state, sit, outcomes, mode, now) {
  const sum = runSummary(outcomes);
  for (const o of outcomes) {
    const correct = o.q === 'best' && !o.assisted;
    for (const tag of o.skills || []) {
      const c = getComm(state, tag);
      c.pL = updateMastery(c.pL, { correct, guess: o.kind === 'check' ? 1 / 3 : guessFor(mode, o.options), assisted: !!o.assisted });
      c.n += 1;
      if (correct) c.right += 1;
      c.last = now;
    }
  }
  const rec = getSit(state, sit.id);
  const firstToday = !rec.last || dayKey(rec.last) !== dayKey(now);
  const modeBefore = mode;
  let modeAfter = mode;
  if (sum.score >= 0.85 && sum.understood >= 0.8) modeAfter = Math.min(MAX_MODE, mode + 1);
  else if (sum.score < 0.5) modeAfter = Math.max(0, mode - 1);
  const newBest = sum.score > rec.best;
  rec.runs += 1;
  rec.best = Math.max(rec.best, sum.score);
  rec.last = now;
  rec.mode = modeAfter;
  rec.scores = [...(rec.scores || []), { t: now, score: sum.score, mode }].slice(-12);
  // Only the first run of a day moves the replay schedule: practising again at once is not remembering.
  if (firstToday || rec.stage === 0) {
    if (sum.score >= 0.6) rec.stage = Math.min(SIT_INTERVALS.length - 1, rec.stage + 1);
    else rec.stage = Math.max(1, rec.stage - 1);
    rec.due = daysLater(now, sum.score >= 0.6 ? SIT_INTERVALS[rec.stage] : 1);
  }
  return { ...sum, modeBefore, modeAfter, newBest, nextInDays: daysBetween(now, rec.due), xp: 5 + Math.round(sum.score * 10) };
}

// ---------------------------------------------------------------- personal recommendations

/** Communication skills with evidence, weakest first. */
export function weakComm(state, { min = 3, limit = 3 } = {}) {
  return Object.entries(state.comm || {})
    .filter(([, c]) => c.n >= min)
    .sort((a, b) => a[1].pL - b[1].pL)
    .slice(0, limit)
    .map(([tag, c]) => ({ tag, ...c }));
}

/**
 * Situations ranked for this learner, each with the reasons. A replay that is due comes first; then situations that
 * match what the learner needs Finnish for, fit their level and train their weakest communication skill.
 */
export function recommend(state, situations, { units = [], now = Date.now() } = {}) {
  const level = learnerLevel(state, units);
  const target = (GOALS[state.goal] || GOALS.daily).target;
  const weak = weakComm(state, { limit: 2 }).filter((c) => c.pL < 0.6).map((c) => c.tag);
  const life = state.life || [];
  return situations.map((sit) => {
    const rec = state.situations && state.situations[sit.id];
    const reasons = [];
    let score = 0;
    if (isSitDue(rec, now)) {
      score += 6;
      reasons.push(`Time for a replay${Number.isInteger(rec.mode) ? `, now in “${MODES[rec.mode].label}” mode` : ''}: remembering it later is what makes it stick.`);
    }
    const lifeHit = (sit.life || []).filter((x) => life.includes(x));
    if (lifeHit.length) { score += 2.5; reasons.push(`For your life here: ${LIFE[lifeHit[0]].why}.`); }
    if ((state.interests || []).includes(sit.context)) { score += 2; reasons.push('You said you need Finnish for this.'); }
    const gap = RANK[sit.level] - RANK[level];
    if (gap === 0) score += 1.5;
    else if (gap === 1) { score -= 0.5; if (RANK[sit.level] <= RANK[target]) reasons.push('A stretch towards your goal level.'); }
    else if (gap > 1) score -= 4;
    else score += 0.5;
    if (readyShare(state, sit, units) >= 0.67 && (sit.units || []).length) { score += 1; reasons.push('You have learned the words for it on your path.'); }
    const trains = commSkillsOf(sit).filter((t) => weak.includes(t));
    if (trains.length) { score += 1.5; reasons.push(`Trains ${COMM[trains[0]].toLowerCase()}, your weakest communication skill.`); }
    if (String(state.goal).startsWith('yki') && sit.yki) { score += 1; reasons.push('Close to a YKI speaking task.'); }
    if (!rec || !rec.runs) score += 0.5;
    else if (rec.last && dayKey(rec.last) === dayKey(now)) score -= 6;
    else if (!isSitDue(rec, now)) score -= 1.5;
    if (!reasons.length) reasons.push(rec && rec.runs ? 'Practise it again in a harder mode.' : `Your task: ${sit.goal.charAt(0).toLowerCase()}${sit.goal.slice(1)}`);
    return { sit, score: Math.round(score * 10) / 10, reasons, due: isSitDue(rec, now) };
  }).sort((a, b) => b.score - a.score);
}

/** The single situation for today's plan, or null. */
export function situationForToday(state, situations, opts) {
  const top = recommend(state, situations, opts)[0];
  if (!top || top.score < 0) return null;
  return top;
}

/** Fill in the learner's name in a line ({name}); a neutral name when it is not known. */
export const withName = (text, name) => String(text || '').replace(/\{name\}/g, (name || '').trim() || 'Alex');
