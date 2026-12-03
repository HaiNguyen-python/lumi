/**
 * Personalisation: the learner's own path, today's plan, the placement check and the streak.
 *
 *  - Goal (YKI A2, YKI B1, daily life) sets which units are core and which are a stretch.
 *  - Interests mark units "for you" and pull them forward in the plan.
 *  - Today's plan mixes, in this order of value for durable learning: due memory checks, weak skills,
 *    the next new lesson, a real-life situation (js/engine/situations.js; a due replay comes right after the
 *    memory checks), and for YKI goals one exam task in the learner's weakest YKI skill.
 */
import { GOALS } from './state.js';
import { SKILLS } from '../../content/skills.js';
import { dayKey, isDue, weakSkills, daysLater } from './mastery.js';
import { situationForToday } from './situations.js';

const RANK = { A1: 1, A2: 2, B1: 3 };

/** Is a unit core for the goal, or a stretch beyond it? */
export function unitRole(unit, goal) {
  const target = (GOALS[goal] || GOALS.daily).target;
  return RANK[unit.level] <= RANK[target] ? 'core' : 'stretch';
}

/** Lessons in path order, with their unit. */
export const allLessons = (units) => units.flatMap((u) => u.lessons.map((l) => ({ ...l, unit: u })));

/**
 * State of every lesson on the path: 'done' | 'current' | 'open' | 'locked'.
 * Lessons open one after another. A unit opens when the previous unit is finished or was placed out of.
 */
export function pathState(units, state) {
  const out = {};
  let currentFound = false;
  let prevUnitDone = true;
  for (const u of units) {
    const placed = state.placement && (state.placement.placed || []).includes(u.id);
    let prevLessonDone = prevUnitDone || placed;
    let unitDone = true;
    for (const l of u.lessons) {
      const rec = state.lessons[l.id];
      if (rec && rec.done) { out[l.id] = 'done'; prevLessonDone = true; continue; }
      unitDone = false;
      if (prevLessonDone && !currentFound) { out[l.id] = 'current'; currentFound = true; } else if (prevLessonDone) out[l.id] = 'open';
      else out[l.id] = 'locked';
      prevLessonDone = false;
    }
    prevUnitDone = unitDone || placed;
  }
  return out;
}

/** The next new lesson: the current one on the path, preferring units that match the learner's interests within reach. */
export function nextLesson(units, state) {
  const ps = pathState(units, state);
  const open = allLessons(units).filter((l) => ps[l.id] === 'current' || ps[l.id] === 'open');
  if (!open.length) return null;
  const liked = open.find((l) => (state.interests || []).includes(l.unit.context) && unitRole(l.unit, state.goal) === 'core');
  return liked || open[0];
}

/** Today's personal plan: a short list of tasks with a reason for each. */
export function todayPlan({ units, state, now, ykiTasks = [], situations = [] }) {
  const lessons = allLessons(units);
  const plan = [];
  const due = lessons.filter((l) => isDue(state.concepts[l.id], now));
  if (due.length) plan.push({ kind: 'review', title: `Memory check: ${due.length} lesson${due.length === 1 ? '' : 's'}`, why: 'Remembering after a pause is what makes Finnish stick. Do these first.', count: due.length });
  const weak = weakSkills(state, { min: 4, limit: 2 }).filter((s) => s.pL < 0.6);
  if (weak.length) plan.push({ kind: 'weak', title: 'Practise your weak spots', why: `Your answers show ${weak.map((w) => SKILLS[w.tag] || w.tag).join(' and ')} need more practice.`, tags: weak.map((w) => w.tag) });
  const next = nextLesson(units, state);
  if (next) plan.push({ kind: 'lesson', title: `New: ${next.title}`, why: (state.interests || []).includes(next.unit.context) ? 'Chosen for you: it matches what you want Finnish for.' : 'The next step on your path.', lessonId: next.id });
  // A real conversation, once the first lesson is done (or placed out of): the situation that fits this learner
  // best. A replay that is due is a memory check of its own, so it goes right after the memory checks.
  const started = Object.values(state.lessons || {}).some((r) => r && r.done);
  if (situations.length && started) {
    const s = situationForToday(state, situations, { units, now });
    if (s) {
      const item = { kind: 'situation', title: `${s.due ? 'Replay' : 'Situation'}: ${s.sit.title}`, why: s.reasons[0], sitId: s.sit.id };
      if (s.due) plan.splice(plan[0] && plan[0].kind === 'review' ? 1 : 0, 0, item); else plan.push(item);
    }
  }
  if (String(state.goal).startsWith('yki') && ykiTasks.length) {
    const t = ykiSuggestion(state, ykiTasks);
    if (t) plan.push({ kind: 'yki', title: `YKI ${t.skill}: ${t.title}`, why: t.why, taskId: t.id });
  }
  return plan;
}

/** The YKI task to suggest: an untried task in the weakest skill (by last scores). */
export function ykiSuggestion(state, tasks) {
  const skills = ['reading', 'listening', 'writing', 'speaking'];
  const avg = (skill) => {
    const scores = tasks.filter((t) => t.skill === skill).flatMap((t) => (state.yki[t.id] || []).map((r) => r.score));
    return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : -1;
  };
  const order = [...skills].sort((a, b) => avg(a) - avg(b));
  for (const skill of order) {
    const untried = tasks.find((t) => t.skill === skill && !(state.yki[t.id] || []).length);
    const any = tasks.filter((t) => t.skill === skill).sort((a, b) => lastScore(state, a.id) - lastScore(state, b.id))[0];
    const t = untried || any;
    if (t) return { ...t, why: avg(skill) < 0 ? `You have not practised YKI ${skill} yet.` : `${cap(skill)} is your weakest YKI skill so far.` };
  }
  return null;
}

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const lastScore = (state, id) => { const r = state.yki[id] || []; return r.length ? r[r.length - 1].score : -1; };

// ---------------------------------------------------------------- streak and XP

export function addXp(state, xp, now) {
  state.xp += xp;
  const k = dayKey(now);
  state.days[k] = (state.days[k] || 0) + xp;
  state.best.streak = Math.max(state.best.streak || 0, streak(state, now));
}

/** Days in a row with any XP, ending today (or yesterday, if today has no XP yet). */
export function streak(state, now) {
  let n = 0;
  let t = now;
  if (!state.days[dayKey(t)]) t = daysLater(t, -1);
  while (state.days[dayKey(t)]) { n += 1; t = daysLater(t, -1); }
  return n;
}

export const todayXp = (state, now) => state.days[dayKey(now)] || 0;

// ---------------------------------------------------------------- placement

/**
 * Placement check: a staircase over the units. It starts at unit 2, asks two items per unit and moves on while the
 * learner gets both right; one miss ends it. Units before the last unit passed are "placed": their first memory
 * check is due tomorrow, so the app confirms the placement instead of trusting one short test.
 */
export function placementPlan(units, rng) {
  return units.slice(0, 8).map((u) => {
    const l = u.lessons[1] || u.lessons[0];
    const sents = l.sentences || [];
    const picks = [sents[Math.floor(rng() * sents.length)], (l.drills || []).find((d) => d.kind === 'fill')].filter(Boolean);
    return { unit: u, lesson: l, picks };
  });
}

export function applyPlacement(state, units, passedUnitIds, now) {
  const placed = [];
  for (const u of units) {
    if (!passedUnitIds.includes(u.id)) break;
    placed.push(u.id);
    for (const l of u.lessons) {
      if (state.lessons[l.id] && state.lessons[l.id].done) continue;
      state.lessons[l.id] = { done: true, runs: 0, best: 0, last: now, testedOut: true };
      state.concepts[l.id] = { pL: 0.6, stage: 1, best: 1, due: daysLater(now, 1), learned: now, last: now, lastCheck: now, checks: [], ease: 1 };
    }
  }
  state.placement = { t: now, placed };
  state.start = placed.length ? 'placed' : state.start;
  return placed;
}
