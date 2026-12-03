/** Memory: due memory checks, weak skills, the mistake notebook and how strong each lesson is. */
import { h } from '../lib/dom.js';
import { iconSvg } from '../lib/icons.js';
import { makeRng, randomSeed } from '../engine/rng.js';
import { strength, daysBetween, weakSkills } from '../engine/mastery.js';
import { mistakesPlan } from '../engine/session.js';
import { sourceByKey } from '../engine/exercises.js';
import { SKILLS } from '../../content/skills.js';
import { store } from '../store.js';
import { now } from '../app.js';
import { lessonsList, lessonById, lessonMap, situations } from '../catalog.js';
import { isSitDue, MODES } from '../engine/situations.js';
import { personSvg } from '../lib/icons.js';
import { openPlayer } from './player.js';
import { startReview, startSkills, dueCount } from './learn.js';
import { bar, norppa, sayIt, toast } from './common.js';

export function reviewPage(el) {
  const state = store.state;
  const t = now();
  const rerender = () => reviewPage(el);
  const due = dueCount();
  const learned = lessonsList().filter((l) => state.lessons[l.id] && state.lessons[l.id].done);
  const skills = Object.entries(state.skills).filter(([, s]) => s.n >= 2).sort((a, b) => a[1].pL - b[1].pL);
  const weak = weakSkills(state, { min: 3, limit: 3 }).map((s) => s.tag);
  const next = learned.map((l) => state.concepts[l.id]).filter((c) => c && c.due && c.due > t).sort((a, b) => a.due - b.due)[0];

  const dueCard = h('section.card.card--memory.stack',
    h('div.row', h('span.big-ic', { html: iconSvg('memory', 30) }), h('div',
      h('h2', due ? `${due} lesson${due === 1 ? '' : 's'} to check` : 'Nothing due right now'),
      h('p.muted.small', due ? 'One try, no help, confidence first. Each pass moves the next check further away: next day, one week, then about 3 weeks, 2 months, 4 months.' : next ? `Your next memory check is ${daysBetween(t, next.due) <= 1 ? 'tomorrow' : `in ${daysBetween(t, next.due)} days`}.` : 'Finish a lesson and its first memory check comes the next day.'))),
    due ? h('button.btn.btn--primary', { type: 'button', onclick: () => startReview(rerender) }, 'Start memory check') : null);

  const skillCard = h('section.card.stack',
    h('h2', 'Skills'),
    skills.length ? h('ul.skill-list', skills.map(([tag, s]) => h('li',
      h('span.skill-name', SKILLS[tag] || tag),
      bar(s.pL, s.pL < 0.5 ? 'bar--low' : s.pL < 0.8 ? 'bar--mid' : 'bar--high'),
      h('span.tiny.muted', `${Math.round(s.pL * 100)}%`)))) : h('p.muted', 'Your skills appear here as you answer.'),
    weak.length ? h('button.btn', { type: 'button', onclick: () => startSkills(weak, rerender) }, h('span', { html: iconSvg('target', 18) }), `Practise weak spots: ${weak.map((w) => SKILLS[w] || w).join(', ')}`) : null);

  const mistakes = state.mistakes.slice(0, 12).map((m) => {
    const lesson = lessonById(m.lessonId);
    const src = lesson && sourceByKey(lesson, m.key);
    if (!src) return null;
    const d = src.data;
    const fi = d.fi || (d.text ? d.text.replace('___', d.answer) : d.line);
    const en = d.en || d.context;
    return h('li', sayIt(fi), h('div', h('b.fi', fi), h('span.small.muted', en)), m.n > 1 ? h('span.tag', `${m.n}×`) : null);
  }).filter(Boolean);
  const mistakeCard = h('section.card.stack',
    h('h2', 'Mistake notebook'),
    mistakes.length ? h('ul.mistakes', mistakes) : h('p.muted', 'Items you miss are collected here, so you can practise them again.'),
    mistakes.length ? h('button.btn', { type: 'button', onclick: () => {
      const steps = mistakesPlan(lessonsList(), state);
      if (!steps.length) { toast('Nothing to practise.'); return; }
      openPlayer({ kind: 'mistakes', steps, lessons: lessonMap(), title: 'Mistake notebook', onDone: rerender });
    } }, 'Practise my mistakes') : null);

  const strengthCard = h('section.card.stack',
    h('h2', 'Lesson strength'),
    learned.length ? h('ul.strength-list', learned.map((l) => {
      const c = state.concepts[l.id];
      const s = strength(c, t);
      return h('li', h('span.small', l.title), bar(s, s < 0.4 ? 'bar--low' : s < 0.7 ? 'bar--mid' : 'bar--high'), h('span.tiny.muted', `${Math.round(s * 100)}%`));
    })) : h('p.muted', 'No lessons learned yet.'));

  el.replaceChildren(h('div.page.stack-l',
    h('h1', 'Memory', h('span.fi-sub', 'Kertaus')),
    !learned.length ? norppa('Finish your first lesson. Tomorrow I will check if you still remember it!', 'happy') : null,
    dueCard, sitCard(state, t), h('div.grid2', skillCard, mistakeCard), strengthCard));
}

/** Conversations to replay: a situation comes back after 2 days, a week, 3 weeks and 2 months, in a harder mode. */
function sitCard(state, t) {
  const due = situations().filter((s) => isSitDue(state.situations[s.id], t));
  if (!due.length) return null;
  return h('section.card.stack',
    h('h2', `${due.length} conversation${due.length === 1 ? '' : 's'} to replay`),
    h('p.muted.small', 'Remembering what to say a few days later is what makes it work in real life. Each replay is a step harder.'),
    h('div.replay-list', due.map((s) => {
      const rec = state.situations[s.id];
      return h('a.replay', { href: `#/situations/${s.id}` },
        h('span', { html: personSvg({ seed: s.id, voice: s.partner.voice, role: s.partner.role, size: 40 }) }),
        h('span.stack', h('b', s.title), h('span.tiny.muted', `Next mode: ${MODES[rec.mode || 0].label}`)),
        h('span', { html: iconSvg('arrow', 18) }));
    })));
}
