/** Learn: today's personal plan and the path of units and lessons. */
import { h } from '../lib/dom.js';
import { iconSvg } from '../lib/icons.js';
import { makeRng, randomSeed } from '../engine/rng.js';
import { pathState, todayPlan, unitRole, streak, todayXp, nextLesson } from '../engine/adapt.js';
import { flames, isDue, strength } from '../engine/mastery.js';
import { lessonPlan, reviewPlan, skillPlan } from '../engine/session.js';
import { GOALS } from '../engine/state.js';
import { SKILLS } from '../../content/skills.js';
import { store } from '../store.js';
import { now } from '../app.js';
import { units, lessonById, lessonMap, lessonsList, ykiTasks, unitOf, situations } from '../catalog.js';
import { isSitDue } from '../engine/situations.js';
import { starsFor } from './situations.js';
import { openPlayer } from './player.js';
import { ring, norppa, levelTag, toast } from './common.js';

// ------------------------------------------------------------ launchers (also used by other pages)

export function startLesson(lessonId, onDone) {
  const lesson = lessonById(lessonId);
  if (!lesson) return;
  const rng = makeRng(randomSeed());
  const unit = unitOf(lessonId);
  const map = lessonMap(unit.lessons.map((l) => l.id));
  openPlayer({ kind: 'lesson', steps: lessonPlan(lesson, store.state, rng), lessons: map, title: lesson.title, onDone });
}

export function dueCount() {
  const t = now();
  return store.state ? lessonsList().filter((l) => isDue(store.state.concepts[l.id], t)).length : 0;
}

export function startReview(onDone) {
  const steps = reviewPlan(lessonsList(), store.state, now(), makeRng(randomSeed()));
  if (!steps.length) { toast('No memory checks are due. Great!', 'check'); return; }
  openPlayer({ kind: 'review', steps, lessons: lessonMap(), title: 'Memory check', onDone });
}

export function startSkills(tags, onDone) {
  const steps = skillPlan(lessonsList(), store.state, tags, makeRng(randomSeed()));
  if (!steps.length) { toast('Finish a few lessons first, then your weak spots appear here.', 'target'); return; }
  openPlayer({ kind: 'weak', steps, lessons: lessonMap(), title: `Practice: ${tags.map((t) => SKILLS[t] || t).join(', ')}`, onDone });
}

/** "Use it in real life": the situations that use a unit's words, once a lesson of the unit is done. */
function realLife(u, doneN) {
  if (!doneN) return null;
  const list = situations().filter((s) => (s.units || []).includes(u.id));
  if (!list.length) return null;
  const state = store.state;
  return h('div.reallife', h('span.small', { html: `${iconSvg('talk', 16)} Use it in real life:` }),
    list.map((s) => {
      const rec = state.situations[s.id];
      const due = isSitDue(rec, now());
      return h(`a.chip${due ? '.chip--recent' : ''}`, { href: `#/situations/${s.id}` }, s.title,
        rec && rec.runs ? h('span.chip-stars', ' ', '★'.repeat(starsFor(rec.best)) || '·') : null, due ? h('span.tiny', ' · replay') : null);
    }));
}

// ------------------------------------------------------------ page

export function learnPage(el) {
  const state = store.state;
  const t = now();
  const us = units();
  const ps = pathState(us, state);
  const goal = GOALS[state.goal];
  const xpToday = todayXp(state, t);
  const st = streak(state, t);
  const plan = todayPlan({ units: us, state, now: t, ykiTasks: ykiTasks().filter((x) => x.level === goal.target), situations: situations() });
  const rerender = () => learnPage(el);

  const runPlan = (p) => {
    if (p.kind === 'review') startReview(rerender);
    else if (p.kind === 'weak') startSkills(p.tags, rerender);
    else if (p.kind === 'lesson') startLesson(p.lessonId, rerender);
    else if (p.kind === 'yki') location.hash = `#/yki/${p.taskId}`;
    else if (p.kind === 'situation') location.hash = `#/situations/${p.sitId}`;
  };

  const header = h('section.hero',
    h('div.hero-text',
      h('p.kicker', `Goal: ${goal.label}`),
      h('h1', state.profile.name ? `Hei, ${state.profile.name}!` : 'Hei!'),
      h('p.muted', plan.length ? 'Here is your plan for today, chosen from your answers.' : 'You have finished everything for now. Huippua!')),
    h('div.hero-stats',
      h('div.stat-pill', { title: 'Days in a row' }, h('span.flame', { html: iconSvg('flame', 20) }), h('b', String(st)), h('span', 'day streak')),
      ring(xpToday / state.settings.dailyGoal, `${xpToday}/${state.settings.dailyGoal}`, { size: 64 }),
    ));

  const planEl = h('section.plan',
    h('h2', 'Today'),
    plan.length ? h('div.plan-list', plan.map((p, i) => h(`button.plan-card${i === 0 ? '.is-first' : ''}`, { type: 'button', onclick: () => runPlan(p) },
      h('span.plan-ic', { html: iconSvg({ review: 'memory', weak: 'target', lesson: 'path', yki: 'yki', situation: 'talk' }[p.kind], 22) }),
      h('span.plan-text', h('b', p.title), h('span.small.muted', p.why)),
      h('span.plan-go', { html: iconSvg('arrow', 20) })))) : norppa('All done for today. Come back tomorrow for your memory checks!', 'cheer'));

  const path = h('section.path', h('h2', 'Your path'),
    us.map((u, ui) => {
      const role = unitRole(u, state.goal);
      const forYou = (state.interests || []).includes(u.context);
      const doneN = u.lessons.filter((l) => ps[l.id] === 'done').length;
      return h(`div.unit.unit--c${ui % 5}`,
        h('div.unit-head',
          h('span.unit-ic', { html: iconSvg(u.icon, 26) }),
          h('div.unit-title',
            h('p.tiny.unit-meta', `Unit ${ui + 1}`, ' ', levelTag(u.level), role === 'stretch' ? h('span.tag.tag--soft', 'Stretch') : null, forYou ? h('span.tag.tag--star', { html: `${iconSvg('star', 12)} For you` }) : null),
            h('h3', u.title), h('p.small.muted', h('span.fi', u.fi), ' · ', u.blurb)),
          h('span.unit-count', `${doneN}/${u.lessons.length}`)),
        h('div.nodes', u.lessons.map((l, li) => {
          const s = ps[l.id];
          const c = state.concepts[l.id];
          const fl = flames(c);
          const due = isDue(c, t);
          const node = h(`button.node.node--${s}${due ? '.node--due' : ''}`, {
            type: 'button',
            'aria-label': `${l.title}: ${s === 'locked' ? 'locked' : s === 'done' ? 'done' : 'start'}`,
            onclick: () => {
              if (s === 'locked') { toast('Finish the lessons before this one first.', 'lock'); return; }
              startLesson(l.id, rerender);
            },
          },
          h('span.node-ic', { html: iconSvg(s === 'locked' ? 'lock' : s === 'done' ? 'check' : u.icon, 26) }),
          s === 'current' ? h('span.node-start', 'Start') : null);
          return h('div.node-wrap', { style: { '--off': `${[0, 56, -56][li % 3]}px` } }, node,
            h('div.node-label', h('b.small', l.title),
              s === 'done' ? h('span.flames', { title: 'Memory: learned, next day, one week' }, [1, 2, 3].map((n) => h(`span${n <= fl ? '.on' : ''}`, { html: iconSvg('flame', 13) }))) : null,
              due ? h('span.tag.tag--due', 'check due') : null,
              s === 'done' && c ? h('span.tiny.muted', `${Math.round(strength(c, t) * 100)}% strong`) : null));
        })),
        realLife(u, doneN));
    }));

  const nl = nextLesson(us, state);
  el.replaceChildren(h('div.page.stack-l', header, planEl, path,
    nl ? null : h('p.muted.center', 'Kaikki valmis! You have finished the whole path. Keep your memory checks going and practise YKI tasks.')));
}
