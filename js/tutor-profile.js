/**
 * What Norppa, the AI tutor, is told about the learner (pure, tested). Only learning facts: no name, email or code.
 * The server keeps only these fields and cuts every string (supabase/functions/finnlab-tutor/rules.ts cleanProfile).
 */
import { GOALS, INTERESTS } from './engine/state.js';
import { SKILLS } from '../content/skills.js';
import { weakSkills } from './engine/mastery.js';
import { nextLesson, streak } from './engine/adapt.js';
import { readiness } from './engine/yki.js';
import { calibration, allChecks } from './engine/calibration.js';

let screen = {};
/** What the learner is looking at (a lesson sentence, a YKI task), so "explain this" makes sense. */
export function setScreenContext(ctx) { screen = { ...(ctx || {}) }; }
export const screenContext = () => ({ ...screen });

export function tutorProfile(state, { units = [], ykiTasks = [], now = Date.now(), screen: scr = screen } = {}) {
  const lessons = units.flatMap((u) => u.lessons.map((l) => ({ ...l, unitLevel: u.level })));
  const byId = new Map(lessons.map((l) => [l.id, l]));
  const done = Object.entries(state.lessons || {}).filter(([, r]) => r && r.done);
  const recent = done.sort((a, b) => (b[1].last || 0) - (a[1].last || 0)).slice(0, 6).map(([id]) => byId.get(id)).filter(Boolean);
  const target = (GOALS[state.goal] && GOALS[state.goal].target) || (recent[0] && recent[0].unitLevel) || 'A1';
  const named = (list) => list.map((s) => SKILLS[s.tag] || s.tag);
  const skills = Object.entries(state.skills || {}).filter(([, s]) => s.n >= 3);
  const strong = skills.sort((a, b) => b[1].pL - a[1].pL).slice(0, 3).filter(([, s]) => s.pL >= 0.8).map(([tag]) => ({ tag }));
  const ready = ykiTasks.length && state.goal !== 'daily' ? readiness(state, ykiTasks.filter((t) => t.level === target)) : null;
  const next = units.length ? nextLesson(units, state) : null;
  return {
    goal: GOALS[state.goal] ? GOALS[state.goal].label : 'Daily life in Finland',
    target: ['A1', 'A2', 'B1'].includes(target) ? target : 'A2',
    interests: (state.interests || []).map((k) => INTERESTS[k]).filter(Boolean),
    lessonsDone: done.length,
    streakDays: streak(state, now),
    recentLessons: recent.map((l) => l.title),
    nextLesson: next ? next.title : undefined,
    weakSkills: named(weakSkills(state, { limit: 3 })),
    strongSkills: named(strong),
    yki: ready ? Object.fromEntries(Object.entries(ready).map(([k, r]) => [k, r.band])) : undefined,
    confidenceVerdict: calibration(allChecks(state)).verdict,
    showSpoken: !!(state.settings && state.settings.showSpoken),
    screen: { screen: scr.screen, fi: scr.fi, en: scr.en },
  };
}
