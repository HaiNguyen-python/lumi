/** Me: progress over time, calibration, which help works for this learner, and YKI readiness. */
import { h } from '../lib/dom.js';
import { iconSvg } from '../lib/icons.js';
import { dayKey, daysLater } from '../engine/mastery.js';
import { streak } from '../engine/adapt.js';
import { calibration, allChecks } from '../engine/calibration.js';
import { helpOutcomes, HELP_NAME } from '../engine/help-policy.js';
import { readiness, SKILL_NAMES, BAND_TEXT } from '../engine/yki.js';
import { GOALS, INTERESTS } from '../engine/state.js';
import { store } from '../store.js';
import { now } from '../app.js';
import { lessonsList, ykiSets, situations } from '../catalog.js';
import { COMM, LIFE, weakComm } from '../engine/situations.js';
import { bar } from './common.js';

export function mePage(el) {
  const state = store.state;
  const t = now();
  const done = lessonsList().filter((l) => state.lessons[l.id] && state.lessons[l.id].done).length;
  const words = Object.keys(state.items).filter((k) => /:w\d+$/.test(k) && state.items[k].ok > 0).length;

  const days = [];
  for (let i = 13; i >= 0; i--) { const d = daysLater(t, -i); days.push({ d, xp: state.days[dayKey(d)] || 0 }); }
  const max = Math.max(Math.round(state.settings.dailyGoal * 1.3), ...days.map((x) => x.xp));
  const chart = h('div.xpchart', { role: 'img', 'aria-label': `XP per day for the last 14 days: ${days.map((x) => x.xp).join(', ')}` },
    days.map((x) => h('div.xpcol', h('i', { style: { height: `${Math.round((x.xp / max) * 100)}%` }, class: x.xp >= state.settings.dailyGoal ? 'met' : '' }),
      h('span.tiny.muted', new Date(x.d).toLocaleDateString('fi-FI', { weekday: 'short' }).slice(0, 2)))),
    h('div.xpgoal', { style: { bottom: `calc(24px + (100% - 24px) * ${(state.settings.dailyGoal / max).toFixed(3)})` } }, h('span.tiny', `goal ${state.settings.dailyGoal} XP`)));

  const cal = calibration(allChecks(state));
  const calText = {
    early: 'After five rated checks you will see how well your confidence matches your results.',
    over: 'You tend to feel surer than your results. Before an exam, that can mean stopping practice too early.',
    under: 'You know more than you think. Trust yourself a bit more.',
    good: 'Your confidence matches your results well. That is a real exam skill.',
  }[cal.verdict];

  const outcomes = helpOutcomes(state.decisions);
  const set = ykiSets()[GOALS[state.goal].target === 'B1' ? 'b1' : 'a2'];
  const ready = set ? readiness(state, set.tasks) : null;
  const sitRecs = Object.values(state.situations || {}).filter((r) => r && r.runs);
  const sitAvg = sitRecs.length ? sitRecs.reduce((a, r) => a + r.best, 0) / sitRecs.length : 0;
  const weakest = weakComm(state, { limit: 1 })[0];

  el.replaceChildren(h('div.page.stack-l',
    h('div.row.row--split', h('h1', 'Me', h('span.fi-sub', 'Minä')), h('a.btn.btn--ghost.me-settings', { href: '#/settings' }, 'Settings')),
    h('p.muted', `${state.profile.name || 'Learner'} · ${GOALS[state.goal].label}${state.interests.length ? ` · ${state.interests.map((i) => INTERESTS[i]).join(', ')}` : ''}${(state.life || []).length ? ` · ${state.life.map((k) => LIFE[k] && LIFE[k].label).filter(Boolean).join(', ')}` : ''}`),
    h('div.stats4',
      h('div.stat', h('span', { html: iconSvg('flame', 22) }), h('b', String(streak(state, t))), h('span', `day streak (best ${state.best.streak || 0})`)),
      h('div.stat', h('span', { html: iconSvg('bolt', 22) }), h('b', String(state.xp)), h('span', 'total XP')),
      h('div.stat', h('span', { html: iconSvg('check', 22) }), h('b', `${done}/${lessonsList().length}`), h('span', 'lessons')),
      h('div.stat', h('span', { html: iconSvg('book', 22) }), h('b', String(words)), h('span', 'words known'))),
    h('section.card.stack', h('h2', 'Last 14 days'), chart),
    h('div.grid2',
      h('section.card.stack', h('h2', 'Confidence and results'),
        cal.n ? h('div.stack', h('p', `Average confidence ${Math.round(cal.meanConf * 100)}%, right ${Math.round(cal.accuracy * 100)}% (${cal.n} rated checks).`)) : null,
        h('p.muted.small', calText)),
      h('section.card.stack', h('h2', 'Which help works for you'),
        h('ul.help-list', Object.entries(outcomes).map(([arm, o]) => h('li', h('b.small', HELP_NAME[arm]), h('span.small.muted', o.checked ? `${o.passed}/${o.checked} solo checks passed after it` : `used ${o.used}×`)))),
        h('p.tiny.muted', 'Norppa learns from your solo checks which kind of help leads to answering alone, and offers that more often.'))),
    h('section.card.stack', h('h2', 'Real conversations'),
      sitRecs.length
        ? h('p', `${sitRecs.length} of ${situations().length} situations practised, best ${Math.round(sitAvg * 100)}% on average.${weakest ? ` Weakest communication skill: ${(COMM[weakest.tag] || weakest.tag).toLowerCase()}.` : ''}`)
        : h('p.muted.small', 'Practise a real conversation: ordering at a café, phoning the health centre, calling in sick.'),
      h('a.btn', { href: '#/situations' }, 'Open situations')),
    ready ? h('section.card.stack', h('h2', `YKI ${set.level} readiness`),
      h('ul.skill-list', Object.entries(ready).map(([sk, r]) => h('li', h('span.skill-name', SKILL_NAMES[sk]), bar(r.score || 0, r.band === 'ready' ? 'bar--high' : r.band === 'close' ? 'bar--mid' : 'bar--low'), h('span.tiny.muted', r.score === null ? BAND_TEXT.none : BAND_TEXT[r.band])))),
      h('a.btn', { href: '#/yki' }, 'Practise YKI tasks')) : null,
    h('p.tiny.muted', `Learner code ${state.profile.code}. Everything is stored on this device only.`)));
}
