/** First visit: name, goal, interests, starting point (with an optional placement check) and daily goal. */
import { h, clear } from '../lib/dom.js';
import { iconSvg } from '../lib/icons.js';
import { speak, supported as canSpeakAloud, hasFinnishVoice, onVoices, hasRecordings } from '../lib/speech.js';
import { norppaSvg } from '../lib/icons.js';
import { lockupHtml, flakePaths } from '../lib/logo.js';
import { sound } from '../lib/effects.js';
import { makeRng, randomSeed, shuffle } from '../engine/rng.js';
import { GOALS, INTERESTS, DAILY_GOALS } from '../engine/state.js';
import { placementPlan, applyPlacement } from '../engine/adapt.js';
import { store, start, save } from '../store.js';
import { now, applyLook } from '../app.js';
import { units } from '../catalog.js';
import { overlay, audioButtons } from './common.js';
import { signInForm } from './account-ui.js';
import { LIFE } from '../engine/situations.js';

export function openWelcome({ onDone }) {
  const o = overlay('welcome');
  const box = h('div.welcome-box.stack-l');
  // The scene: the polar night with the aurora, snowdrifts below. The questions sit on a sheet of snow
  // (a light panel) with Norppa resting on its top edge.
  const seal = h('div.wl-norppa', { html: norppaSvg('happy', 112) });
  const mood = (m) => { seal.innerHTML = norppaSvg(m, 112); };
  o.el.append(
    h('div.wl-scene', { 'aria-hidden': 'true' }, h('div.wl-stars'), h('div.wl-aurora'), h('div.wl-aurora.wl-aurora--2'),
      h('div.wl-drifts', { html: '<svg viewBox="0 0 1440 220" preserveAspectRatio="none"><path d="M0 120C240 60 420 70 660 104S1080 150 1440 80V220H0z" fill="#b9d4f2"/><path d="M0 170C260 120 520 130 760 156S1180 180 1440 140V220H0z" fill="#f4f8ff"/></svg>' })),
    h('div.wl-stage',
      h('header.wl-brand', { html: lockupHtml({ mark: 44, word: 30 }) }),
      h('p.wl-tagline', 'Opi suomea. Finnish for your life in Finland.'),
      h('div.wl-panel', { 'data-theme': 'day' }, seal, box)));
  const answers = { name: '', goal: 'yki-a2', interests: [], life: [], start: 'new', dailyGoal: 20 };

  const screen = (...kids) => { o.el.classList.remove('is-hello'); mood('happy'); clear(box); box.append(...kids.filter(Boolean)); const f = box.querySelector('input, .btn--primary'); if (f) f.focus(); };
  const next = (label, fn, disabled = false) => h('button.btn.btn--primary.btn--wide', { type: 'button', onclick: fn, disabled: disabled ? true : null }, label);
  // Five steps, shown as five snowflakes that fill in.
  const flake = `<svg viewBox="0 0 40 40" aria-hidden="true"><g stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none">${flakePaths(20, 20, 16)}</g></svg>`;
  const steps = h('div.wl-steps', { role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': '5' }, [0, 1, 2, 3, 4].map(() => h('i', { html: flake })));
  const at = (i) => { steps.setAttribute('aria-valuenow', String(i + 1)); steps.setAttribute('aria-label', `Step ${i + 1} of 5`); [...steps.children].forEach((d, j) => { d.classList.toggle('on', j <= i); d.classList.toggle('now', j === i); }); return steps; };

  function hello() {
    const voiceNote = h('p.tiny.muted');
    const checkVoice = () => { voiceNote.textContent = hasRecordings() ? 'Everything Finnish is read by natural Finnish voices. Turn the sound on.' : !canSpeakAloud() ? 'This browser cannot speak; try Microsoft Edge for Finnish audio.' : hasFinnishVoice() ? 'A Finnish voice is ready.' : 'No Finnish voice on this device yet, so Lumi stays silent instead of reading Finnish with an English accent. After you start, the top of the page shows how to add a Finnish voice.'; };
    checkVoice();
    onVoices(checkVoice);
    screen(
      h('h1.wl-hello', 'Tervetuloa!'),
      h('div.wl-say', audioButtons('Tervetuloa! Opitaan suomea yhdessä.', { big: true }), h('div', h('p.fi.wl-say-fi', 'Opitaan suomea yhdessä.'), h('p.small.muted', 'Let’s learn Finnish together.'))),
      h('p.wl-intro', 'I’m Norppa, a Saimaa ringed seal. In five minutes a day I’ll help you talk with neighbours, colleagues, doctors and Kela, and get ready for the YKI test.'),
      voiceNote,
      next('Aloitetaan! (Let’s start)', name),
      h('details.welcome-signin', h('summary.small', 'Already learning on another device? Sign in'),
        signInForm({ compact: true, onSignedIn: () => { if (store.state && store.state.onboarded) { o.close(); onDone(); } else name(); } })));
    o.el.classList.add('is-hello');
    mood('cheer');
    if (canSpeakAloud()) setTimeout(() => speak('Tervetuloa!'), 300);
  }

  function name() {
    const input = h('input.answer-input', { type: 'text', placeholder: 'Your first name (optional)', value: answers.name, maxlength: 30, onkeydown: (e) => { if (e.key === 'Enter') go(); } });
    const go = () => { answers.name = input.value.trim(); goal(); };
    screen(at(0), h('h2', 'Mikä sinun nimesi on?'), h('p.muted', 'What is your name? It stays on this device.'), input, next('Continue', go));
  }

  function goal() {
    screen(at(1), h('h2', 'What is your goal?'),
      h('div.choice-cards', Object.entries(GOALS).map(([k, g]) => h(`button.choice-card${answers.goal === k ? '.is-on' : ''}`, { type: 'button', onclick: () => { answers.goal = k; interests(); } },
        h('span', { html: iconSvg(k === 'daily' ? 'chat' : 'yki', 26) }), h('b', g.label), h('span.small.muted', g.blurb)))));
  }

  function interests() {
    const draw = () => screen(at(2), h('h2', 'Where will you use Finnish?'), h('p.muted', 'Pick any. Your path puts these situations first.'),
      h('div.choices', Object.entries(INTERESTS).map(([k, label]) => {
        const on = answers.interests.includes(k);
        return h(`button.choice${on ? '.is-on' : ''}`, { type: 'button', 'aria-pressed': String(on), onclick: () => { answers.interests = on ? answers.interests.filter((x) => x !== k) : [...answers.interests, k]; draw(); } }, label);
      })),
      h('p.muted.small', 'And your life here (optional): Lumi picks real conversations to practise from it.'),
      h('div.choices.choices--life', Object.entries(LIFE).map(([k, v]) => {
        const on = answers.life.includes(k);
        return h(`button.choice${on ? '.is-on' : ''}`, { type: 'button', 'aria-pressed': String(on), onclick: () => { answers.life = on ? answers.life.filter((x) => x !== k) : [...answers.life, k]; draw(); } }, v.label);
      })),
      next('Continue', level));
    draw();
  }

  function level() {
    screen(at(3), h('h2', 'How much Finnish do you know?'),
      h('div.choice-cards',
        h('button.choice-card', { type: 'button', onclick: () => { answers.start = 'new'; daily(); } }, h('b', 'I am new to Finnish'), h('span.small.muted', 'Start from the first lesson.')),
        h('button.choice-card', { type: 'button', onclick: () => { answers.start = 'placement'; daily(); } }, h('b', 'I know some Finnish'), h('span.small.muted', 'Take a short placement check (2 to 5 minutes) and skip what you know.'))));
  }

  function daily() {
    screen(at(4), h('h2', 'Daily goal'), h('p.muted', 'A little every day beats a lot once a week.'),
      h('div.choice-cards.choice-cards--4', DAILY_GOALS.map((g) => h(`button.choice-card${answers.dailyGoal === g.xp ? '.is-on' : ''}`, { type: 'button', onclick: () => { answers.dailyGoal = g.xp; finish(); } },
        h('b', g.label), h('span.small.muted', `${g.xp} XP · about ${g.min} min a day`)))));
  }

  function finish() {
    const state = start({ name: answers.name });
    state.goal = answers.goal;
    state.interests = answers.interests;
    state.life = answers.life;
    state.settings.dailyGoal = answers.dailyGoal;
    state.start = answers.start === 'placement' ? 'some' : 'new';
    if (answers.start === 'placement') { save(); placement(); return; }
    state.onboarded = true;
    save();
    applyLook();
    o.close();
    onDone();
  }

  // ------------------------------------------------------------ placement check

  function placement() {
    const rng = makeRng(randomSeed());
    const plan = placementPlan(units(), rng);
    const passed = [];
    let ui = 0;
    let qi = 0;
    let rightInUnit = 0;
    const total = plan.reduce((n, p) => n + p.picks.length, 0);
    let asked = 0;

    const end = () => {
      const state = store.state;
      const placed = applyPlacement(state, units(), passed, now());
      state.onboarded = true;
      save();
      applyLook();
      screen(h('h2', placed.length ? `Hienoa! You can start from unit ${placed.length + 1}.` : 'Let’s start from the beginning. You will move fast through what you know.'),
        placed.length ? h('p.muted.center', `Units 1 to ${placed.length} are marked as known. Their memory checks start tomorrow, to confirm the placement.`) : null,
        next('Start learning', () => { o.close(); onDone(); }));
      mood('cheer');
    };

    const ask = () => {
      if (ui >= plan.length) { end(); return; }
      const p = plan[ui];
      const item = p.picks[qi];
      let options;
      let answer;
      let prompt;
      if (item.kind === 'fill') {
        options = shuffle(rng, item.options); answer = item.answer;
        prompt = h('div.stack', h('span.fi.big', item.text), h('span.muted', item.en));
      } else {
        const others = p.lesson.sentences.filter((s) => s !== item).map((s) => s.en);
        options = shuffle(rng, [item.en, ...shuffle(rng, others).slice(0, 3)]); answer = item.en;
        prompt = h('div.row', audioButtons(item.fi), h('span.fi.big', item.fi));
        if (canSpeakAloud()) speak(item.fi);
      }
      asked += 1;
      const pick = (v) => {
        const ok = v === answer;
        sound(ok ? 'right' : 'wrong');
        if (ok) rightInUnit += 1;
        qi += 1;
        if (qi >= p.picks.length) {
          if (rightInUnit === p.picks.length) passed.push(p.unit.id); else { end(); return; }
          ui += 1; qi = 0; rightInUnit = 0;
        } else if (!ok) { end(); return; }
        ask();
      };
      screen(h('div.pbar', h('i', { style: { width: `${Math.round((asked / total) * 100)}%` } })),
        h('p.kicker', `Placement check · ${p.unit.level}`), prompt,
        h('div.opts', options.map((opt) => h(`button.opt${item.kind === 'fill' ? '.fi' : ''}`, { type: 'button', onclick: () => pick(opt) }, opt))),
        h('button.btn.btn--ghost', { type: 'button', onclick: () => end() }, 'I don’t know, stop here'));
    };
    screen(h('h2', 'A short placement check'), h('p.muted', 'A few questions, getting harder. Stop whenever you are unsure: guessing only puts you too far ahead.'), next('Begin', ask));
    mood('think');
  }

  hello();
}
