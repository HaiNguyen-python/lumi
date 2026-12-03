/**
 * The lesson player: one step at a time, Duolingo style, with the research-based help flow of
 * Adaptive Programming Lab:
 *  - try first; after a miss the learner may try again, ask for help (the help policy picks the kind),
 *    or see the answer (logged as a walkthrough);
 *  - memory checks and solo checks are one try, no help, with confidence rated first;
 *  - the Finnish is read aloud with a Finnish voice; listen and speak exercises train the ear and the mouth.
 */
import { h, md, clear } from '../lib/dom.js';
import { iconSvg } from '../lib/icons.js';
import { speak, stop as stopSpeech, supported as canSpeakAloud } from '../lib/speech.js';
import { canRecognise, recognise, micError } from '../lib/mic.js';
import { sound, confetti } from '../lib/effects.js';
import { makeRng, randomSeed } from '../engine/rng.js';
import { gradeTyped, gradeTiles } from '../engine/grade.js';
import { compareSpeech, phraseSyllables, tipsFor } from '../engine/pronounce.js';
import { answerText, hintFor, noteFor, similarSentence } from '../engine/exercises.js';
import { setScreenContext } from '../tutor-profile.js';
import { Session } from '../engine/session.js';
import { chooseHelp, availableArms, priorKnowledge, contextKey, explainChoice, HELP_NAME } from '../engine/help-policy.js';
import { CONF_LEVELS, checkFeedback } from '../engine/calibration.js';
import { getConcept } from '../engine/mastery.js';
import { addXp } from '../engine/adapt.js';
import { store, save } from '../store.js';
import { now, emitChange } from '../app.js';
import { overlay, audioButtons, spokenNote, finnishKeys, norppa, ask, sayIt } from './common.js';

const isChoice = (k) => ['choose', 'listen', 'fill', 'dialogue'].includes(k);

/**
 * Open a session. opts: { kind, steps, lessons (Map), title, onDone(summary) }
 */
export function openPlayer({ kind, steps, lessons, title = '', onDone = null }) {
  const state = store.state;
  const seed = randomSeed();
  const rng = makeRng(seed);
  const settings = {
    canListen: state.settings.canListen && canSpeakAloud(),
    canSpeak: state.settings.canSpeak && canRecognise(),
  };
  const session = new Session({ kind, steps, lessons, state, rng, now, settings });
  const o = overlay('player');
  const bar = h('div.pbar', h('i'));
  const closeBtn = h('button.icon-btn', { type: 'button', 'aria-label': 'Close', html: iconSvg('x') });
  const top = h('header.ptop', closeBtn, bar, h('span.ptitle', title));
  const body = h('main.pbody');
  const foot = h('footer.pfoot');
  o.el.append(top, body, foot);

  let keyHandler = null;
  const setKeys = (fn) => { keyHandler = fn; };
  const onKey = (e) => { if (keyHandler) keyHandler(e); };
  document.addEventListener('keydown', onKey);

  const finishUp = () => { stopSpeech(); document.removeEventListener('keydown', onKey); o.close(); emitChange(); };

  closeBtn.addEventListener('click', async () => {
    if (session.i === 0 || session.done) { finishUp(); return; }
    const v = await ask({ title: 'Leave this session?', text: 'Your answers so far are saved, but the lesson will not be marked as done.', buttons: [{ label: 'Keep learning', value: false, primary: true }, { label: 'Leave', value: true, danger: true }] });
    if (v) { save(); finishUp(); }
  });

  function progress() { bar.firstChild.style.width = `${Math.round(session.progress * 100)}%`; }

  function footer(...kids) { foot.className = 'pfoot'; clear(foot); foot.append(...kids.filter(Boolean)); }

  function continueBtn(label = 'Continue', onClick = () => { session.next(); render(); }) {
    const b = h('button.btn.btn--primary.btn--wide', { type: 'button', onclick: onClick }, label);
    setKeys((e) => { if (e.key === 'Enter' && !e.target.matches('textarea, input')) { e.preventDefault(); b.click(); } });
    return b;
  }

  // ------------------------------------------------------------ steps

  function render() {
    progress();
    stopSpeech();
    clear(body);
    body.scrollTop = 0;
    if (session.done) { finish(); return; }
    const step = session.current();
    if (step.type === 'teach') return renderTeach(step);
    if (step.type === 'words') return renderWords(step);
    const ex = session.exercise(step);
    if (!ex) { session.next(); render(); return; }
    // What Norppa (the AI tutor) is told the learner was looking at, for "explain this".
    if (ex.fi || ex.en) setScreenContext({ screen: 'lesson', fi: ex.fi || answerText(ex), en: ex.en || '' });
    const needConf = (step.mode === 'memory' || step.mode === 'check') && state.settings.confidence;
    if (needConf && !step.conf) return renderConfidence(step);
    renderExercise(step, ex);
  }

  function renderTeach(step) {
    const c = step.card;
    body.append(h('div.teach.stack-l',
      h('p.kicker', 'Learn'),
      h('h2', c.title),
      md(c.text),
      h('div.examples', (c.examples || []).map((e) => h('div.example', sayIt(e.fi), h('div', h('b.fi', e.fi), h('span.muted', e.en))))),
      c.spoken && state.settings.showSpoken ? h('div.note', h('span.tag', 'Puhekieli'), md(c.spoken)) : null,
    ));
    if (state.settings.autoplay && c.examples && c.examples[0]) speak(c.examples[0].fi);
    footer(continueBtn());
  }

  function renderWords(step) {
    body.append(h('div.teach.stack-l',
      h('p.kicker', 'New words'),
      h('h2', 'Tap a word to hear it'),
      h('div.wordgrid', step.card.words.map((w) => h('button.wordcard', { type: 'button', onclick: () => speak(w.fi) },
        h('b.fi', w.fi), h('span.muted', w.en), w.spoken && state.settings.showSpoken ? h('span.tiny.spoken-inline', `puhekieli: ${w.spoken}`) : null))),
    ));
    footer(continueBtn());
  }

  function renderConfidence(step) {
    body.append(h('div.stack-l.center-col',
      norppa(step.mode === 'memory' ? 'Memory check: one try, no help. How sure are you that you remember this lesson?' : 'Solo check: one try, no help. How sure are you?', 'think'),
      h('div.conf', CONF_LEVELS.map((l) => h('button.conf-btn', { type: 'button', onclick: () => { step.conf = l.level; render(); } }, h('b', String(l.level)), h('span', l.label)))),
    ));
    footer(h('p.muted.small', 'Rating first helps you see how well you judge your own Finnish.'));
    setKeys((e) => { if (/^[1-5]$/.test(e.key)) { step.conf = Number(e.key); render(); } });
  }

  // ------------------------------------------------------------ exercises

  function renderExercise(step, ex) {
    const att = { tries: 0, helps: [], decision: null, wrongOpts: new Set(), oneTry: step.mode === 'memory' || step.mode === 'check' };
    const head = h('div.ex-head',
      step.mode === 'memory' ? h('span.badge.badge--memory', 'Memory check') : step.mode === 'check' ? h('span.badge.badge--check', 'Solo check') : step.mode === 'retry' ? h('span.badge', 'Try again') : null,
      h('p.kicker', {
        choose: ex.dir === 'en-fi' ? 'Choose the Finnish' : 'What does this mean?', listen: 'What do you hear?', build: 'Build the sentence in Finnish',
        type: 'Write this in Finnish', speak: 'Say this in Finnish', fill: 'Fill in the gap', dialogue: 'Choose the best reply', match: 'Match the pairs',
      }[ex.kind]));
    const area = h('div.ex.stack-l', head);
    body.append(area);
    const ui = { getAnswer: () => null, lock: () => {}, markWrong: () => {}, focus: () => {} };

    if (ex.kind === 'match') return renderMatch(step, ex, area);

    if (ex.kind === 'choose') {
      area.append(ex.dir === 'fi-en'
        ? h('div.prompt.prompt--fi', audioButtons(ex.prompt), h('span.fi.big', ex.prompt))
        : h('div.prompt', h('span.big', ex.prompt)));
      Object.assign(ui, optionList(area, ex.options, ex.dir === 'en-fi'));
      if (ex.dir === 'fi-en' && state.settings.autoplay) speak(ex.prompt);
    } else if (ex.kind === 'listen') {
      area.append(h('div.prompt.prompt--listen', audioButtons(ex.audio, { big: true })));
      Object.assign(ui, optionList(area, ex.options, true));
      speak(ex.audio);
    } else if (ex.kind === 'fill') {
      const [a, b] = ex.text.split('___');
      area.append(h('div.prompt.prompt--fi', h('span.fi.big', a, h('span.gap', '___'), b)), h('p.muted', ex.en));
      Object.assign(ui, optionList(area, ex.options, true));
    } else if (ex.kind === 'dialogue') {
      area.append(h('p.muted', ex.context), h('div.speech-bubble', audioButtons(ex.line), h('span.fi.big', ex.line)));
      Object.assign(ui, optionList(area, ex.options, true));
      if (state.settings.autoplay) speak(ex.line);
    } else if (ex.kind === 'build') {
      area.append(h('div.prompt', h('span.big', ex.prompt)));
      Object.assign(ui, tileBuilder(area, ex));
    } else if (ex.kind === 'type') {
      area.append(h('div.prompt', h('span.big', ex.prompt)));
      const input = h('textarea.answer-input', { rows: 2, lang: 'fi', spellcheck: 'false', autocapitalize: 'sentences', placeholder: 'Kirjoita suomeksi…', 'aria-label': 'Your answer in Finnish' });
      area.append(input, finnishKeys(input));
      ui.getAnswer = () => input.value;
      ui.lock = () => { input.readOnly = true; };
      ui.unlock = () => { input.readOnly = false; input.focus(); };
      ui.focus = () => input.focus();
      setTimeout(() => input.focus(), 50);
    } else if (ex.kind === 'speak') {
      return renderSpeak(step, ex, area, att);
    }

    const check = h('button.btn.btn--primary.btn--wide', { type: 'button', onclick: () => doCheck() }, 'Check');
    footer(h('div.row.row--split', !att.oneTry ? h('button.btn.btn--ghost', { type: 'button', onclick: () => skipToAnswer() }, "I don't know") : h('span'), check));
    setKeys((e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); check.click(); }
      else if (/^[1-9]$/.test(e.key) && ui.pickN && !e.target.matches('textarea, input')) ui.pickN(Number(e.key));
    });

    function grade() {
      const a = ui.getAnswer();
      if (a === null || a === '' || (Array.isArray(a) && !a.length)) return null;
      if (ex.kind === 'type') return gradeTyped(a, ex.accepted);
      if (ex.kind === 'build') return { ...gradeTiles(a, ex.accepted), verdict: 'tiles' };
      return { ok: a === ex.answer, picked: a };
    }

    function doCheck() {
      const g = grade();
      if (!g) { ui.focus(); return; }
      att.tries += 1;
      ui.lock();
      if (g.ok) {
        sound('right');
        const correct = att.tries === 1 && !att.helps.length;
        resolve({ correct, solved: true, note: g.note });
        return;
      }
      sound('wrong');
      if (isChoice(ex.kind)) { att.wrongOpts.add(g.picked); ui.markWrong(g.picked); }
      if (att.oneTry || att.tries >= 2) { resolve({ correct: false, solved: false, note: g.note, showAnswer: true }); return; }
      missPanel(g);
    }

    function missPanel(g) {
      const arms = helpArms(ex, step);
      foot.className = 'pfoot pfoot--bad';
      clear(foot);
      foot.append(h('div.feedback',
        h('div.fb-title', h('span', { html: iconSvg('x', 22) }), h('b', 'Not quite')),
        g.note ? h('p', g.note) : h('p', ex.kind === 'build' ? 'Check the word order and the endings.' : 'Have another look. You get one more try.'),
        h('div.row.row--wrap',
          arms.length ? h('button.btn.btn--help', { type: 'button', onclick: () => giveHelp(arms) }, h('span', { html: iconSvg('help', 18) }), 'Get help') : null,
          h('button.btn.btn--ghost', { type: 'button', onclick: () => skipToAnswer() }, 'Show answer'),
          h('button.btn.btn--primary', { type: 'button', onclick: () => tryAgain() }, 'Try again'))));
      setKeys((e) => { if (e.key === 'Enter') { e.preventDefault(); tryAgain(); } });
    }

    function tryAgain() {
      if (ui.unlock) ui.unlock();
      footer(h('div.row.row--split', h('button.btn.btn--ghost', { type: 'button', onclick: () => skipToAnswer() }, 'Show answer'), check));
      setKeys((e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); check.click(); }
        else if (/^[1-9]$/.test(e.key) && ui.pickN && !e.target.matches('textarea, input')) ui.pickN(Number(e.key));
      });
    }

    function skipToAnswer() {
      att.helps.push('walkthrough');
      state.counters.helps.walkthrough += 1;
      ui.lock();
      resolve({ correct: false, solved: false, showAnswer: true });
    }

    function giveHelp(arms) {
      const lesson = lessons.get(ex.lessonId);
      const concept = getConcept(state, lesson.id);
      const pk = priorKnowledge(concept.pL);
      const ctx = contextKey(pk, att.tries);
      const d = chooseHelp({ mode: state.settings.helpMode, arms, bandit: state.bandit, key: ctx, floor: state.settings.floor, costWeight: state.settings.costWeight, rng });
      const decision = { t: now(), key: ex.key, ctx, pk, arms, arm: d.arm, probs: d.probs, policy: d.policy, proximal: null };
      state.decisions.push(decision);
      att.decision = decision;
      att.helps.push(d.arm);
      state.counters.helps[d.arm] = (state.counters.helps[d.arm] || 0) + 1;
      area.append(helpCard(d.arm, lesson, ex, decision));
      tryAgain();
      area.lastChild.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function resolve(res) {
      const out = session.answer({ correct: res.correct, solved: res.solved, helps: att.helps, conf: step.conf || null, decision: att.decision });
      if (out.xp) addXp(state, out.xp, now());
      save();
      showResult(ex, step, res, out);
    }
  }

  function helpArms(ex, step) {
    if (step.mode === 'memory' || step.mode === 'check') return [];
    const lesson = lessons.get(ex.lessonId);
    const allow = { hint: true, explain: !!noteFor(lesson, ex), worked: !!similarSentence(lesson, ex, rng) };
    const item = { hints: [hintFor(lesson, ex)] };
    return availableArms(item, { worked: allow.worked }, { hints: 0, worked: false }, allow);
  }

  function helpCard(arm, lesson, ex, decision) {
    const why = h('details.why', h('summary', 'Why this help?'), h('p.small', explainChoice({ ...decision, arms: decision.arms })),
      h('p.tiny.muted', Object.entries(decision.probs).map(([k, v]) => `${HELP_NAME[k]} ${Math.round(v * 100)}%`).join(' · ')));
    if (arm === 'hint') return h('div.help.stack', h('p.kicker', 'Hint'), h('p', hintFor(lesson, ex)), why);
    if (arm === 'explain') {
      const card = noteFor(lesson, ex);
      const input = h('input.answer-input.answer-input--small', { type: 'text', placeholder: 'The pattern in my own words…', 'aria-label': 'Explain the pattern in your own words' });
      return h('div.help.stack', h('p.kicker', `Grammar note: ${card.title}`), md(card.text),
        h('label.small', 'Before you try again, put the pattern in your own words (any language):'), input, why);
    }
    const s = similarSentence(lesson, ex, rng);
    return h('div.help.stack', h('p.kicker', 'A similar example'),
      h('div.example', sayIt(s.fi), h('div', h('b.fi', s.fi), h('span.muted', s.en))),
      s.hint ? h('p.small.muted', `Notice: ${s.hint}`) : null, why);
  }

  function showResult(ex, step, res, out) {
    const good = res.solved;
    foot.className = `pfoot ${good ? 'pfoot--good' : 'pfoot--bad'}`;
    clear(foot);
    const ans = answerText(ex);
    const fiAnswer = ['build', 'type', 'speak', 'listen', 'fill', 'dialogue'].includes(ex.kind) || ex.dir === 'en-fi' ? ans : null;
    const praise = ['Hienoa!', 'Hyvä!', 'Mahtavaa!', 'Oikein!', 'Erinomaista!'][Math.floor(Math.random() * 5)];
    foot.append(h('div.feedback',
      h('div.fb-title', h('span', { html: iconSvg(good ? 'check' : 'x', 22) }), h('b', good ? (res.correct ? praise : 'Got it') : 'Correct answer:')),
      !good || ex.kind === 'type' || ex.kind === 'build' ? h('p.fb-answer', fiAnswer ? sayIt(fiAnswer) : null, h('span', ans)) : null,
      res.note ? h('p.small', res.note) : null,
      ex.en && fiAnswer && ex.kind !== 'fill' ? h('p.small.muted', ex.en) : null,
      ex.kind === 'fill' || ex.kind === 'dialogue' ? h('p.small', ex.explain) : null,
      spokenNote(ex.spoken),
      step.conf ? h('p.small.muted', checkFeedback(step.conf, res.correct)) : null,
      out.memory ? h('p.small', out.memory.after > out.memory.before ? `Remembered after ${out.memory.gapDays} day(s). Next check in ${out.memory.nextInDays} days.` : `This lesson comes back tomorrow.`) : null,
      h('div.row.row--end', continueBtn())));
    if (fiAnswer && state.settings.autoplay && (good || ex.kind !== 'listen')) speak(fiAnswer);
  }

  // ------------------------------------------------------------ widgets

  function optionList(area, options, fi) {
    let picked = null;
    const btns = options.map((opt, i) => h(`button.opt${fi ? '.fi' : ''}`, { type: 'button', 'data-n': i + 1, onclick: () => pick(i) }, opt));
    function pick(i) {
      const b = btns[i];
      if (!b || b.disabled) return;
      btns.forEach((x) => x.classList.remove('is-picked'));
      b.classList.add('is-picked');
      picked = options[i];
      sound('tap');
      if (fi && canSpeakAloud()) speak(options[i]);
    }
    area.append(h('div.opts', btns));
    return {
      getAnswer: () => picked,
      lock: () => btns.forEach((b) => { b.disabled = true; }),
      unlock: () => btns.forEach((b) => { if (!b.classList.contains('is-wrong')) b.disabled = false; }),
      markWrong: (v) => { const b = btns[options.indexOf(v)]; if (b) { b.classList.add('is-wrong'); b.classList.remove('is-picked'); } picked = null; },
      pickN: (n) => pick(n - 1),
      focus: () => {},
    };
  }

  function tileBuilder(area, ex) {
    const line = h('div.tileline', { 'aria-label': 'Your sentence' });
    const bank = h('div.tilebank');
    const chosen = [];
    let locked = false;
    const bankBtns = ex.bank.map((w, i) => h('button.tile.fi', { type: 'button', onclick: () => add(i) }, w));
    function add(i) {
      if (locked || bankBtns[i].classList.contains('is-used')) return;
      bankBtns[i].classList.add('is-used');
      chosen.push(i);
      sound('tap');
      draw();
    }
    function draw() {
      clear(line);
      chosen.forEach((i, pos) => line.append(h('button.tile.fi', { type: 'button', onclick: () => { if (locked) return; chosen.splice(pos, 1); bankBtns[i].classList.remove('is-used'); draw(); } }, ex.bank[i])));
    }
    bank.append(...bankBtns);
    area.append(line, bank);
    return {
      getAnswer: () => chosen.map((i) => ex.bank[i]),
      lock: () => { locked = true; },
      unlock: () => { locked = false; },
      focus: () => {},
    };
  }

  function renderMatch(step, ex, area) {
    let selL = null;
    let selR = null;
    let mistakes = 0;
    let matched = 0;
    const L = ex.left.map((w) => h('button.mtile.fi', { type: 'button', onclick: () => { selL = { w, b: L.find((b) => b.textContent === w) }; speak(w); mark(); } }, w));
    const R = ex.right.map((w) => h('button.mtile', { type: 'button', onclick: () => { selR = { w, b: R.find((b) => b.textContent === w) }; mark(); } }, w));
    area.append(h('div.match', h('div.mcol', L), h('div.mcol', R)));
    footer(h('p.muted.small', 'Tap a Finnish word, then its meaning.'));
    function mark() {
      [...L, ...R].forEach((b) => b.classList.remove('is-picked'));
      if (selL) selL.b.classList.add('is-picked');
      if (selR) selR.b.classList.add('is-picked');
      if (!selL || !selR) return;
      const pair = ex.pairs.find((p) => p.fi === selL.w);
      if (pair && pair.en === selR.w) {
        selL.b.classList.add('is-done'); selR.b.classList.add('is-done');
        selL.b.disabled = true; selR.b.disabled = true;
        sound('tap');
        matched += 1;
      } else {
        mistakes += 1;
        sound('wrong');
        const a = selL.b;
        const b = selR.b;
        a.classList.add('is-wrong'); b.classList.add('is-wrong');
        setTimeout(() => { a.classList.remove('is-wrong'); b.classList.remove('is-wrong'); }, 500);
      }
      selL = null; selR = null;
      setTimeout(() => [...L, ...R].forEach((x) => x.classList.remove('is-picked')), 50);
      if (matched === ex.pairs.length) {
        const out = session.answer({ correct: mistakes === 0, solved: true, helps: [] });
        if (out.xp) addXp(state, out.xp, now());
        save();
        sound('right');
        foot.className = 'pfoot pfoot--good';
        clear(foot);
        foot.append(h('div.feedback', h('div.fb-title', h('span', { html: iconSvg('check', 22) }), h('b', mistakes ? `Done, with ${mistakes} slip${mistakes > 1 ? 's' : ''}` : 'Hienoa! All pairs right.')), h('div.row.row--end', continueBtn())));
      }
    }
  }

  function renderSpeak(step, ex, area, att) {
    const syl = phraseSyllables(ex.fi);
    area.append(
      h('div.prompt.prompt--fi', audioButtons(ex.fi), h('span.fi.big', ex.fi)),
      h('p.muted', ex.en),
      h('div.syllables', { 'aria-label': 'Syllables, stressed syllable in bold' }, syl.map((w) => h('span.sylword', w.syllables.map((s, i) => h(i === 0 ? 'b' : 'span', s)).flatMap((x, i, arr) => (i < arr.length - 1 ? [x, h('i', '·')] : [x]))))),
      h('ul.tips', tipsFor(ex.fi, 2).map((t) => h('li.small', t.text))),
    );
    const heard = h('p.heard', { 'aria-live': 'polite' });
    const result = h('div.speak-result');
    const mic = h('button.mic', { type: 'button', 'aria-label': 'Start speaking', html: iconSvg('mic', 34) });
    area.append(h('div.center-col', mic, h('p.small.muted', 'Tap the microphone and say the sentence.'), heard), result);
    if (state.settings.autoplay) speak(ex.fi);
    let busy = false;
    mic.addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      stopSpeech();
      mic.classList.add('is-on');
      heard.textContent = 'Kuuntelen… (listening)';
      const { promise } = recognise({ maxMs: 8000, onInterim: (t) => { heard.textContent = t; } });
      const r = await promise;
      mic.classList.remove('is-on');
      busy = false;
      if (r.error) { heard.textContent = micError(r.error); return; }
      att.tries += 1;
      const cmp = compareSpeech(ex.fi, r.alternatives);
      heard.textContent = `Heard: “${cmp.heard}”`;
      clear(result);
      result.append(h('div.wordscore', cmp.words.map((w) => h(`span.ws.ws--${w.v}`, w.w))), h('ul.tips', cmp.tips.map((t) => h('li.small', t))));
      const ok = cmp.score >= 0.75;
      if (ok || att.tries >= 2 || att.oneTry) {
        sound(ok ? 'right' : 'wrong');
        const out = session.answer({ correct: ok && att.tries === 1, solved: ok, helps: att.helps, conf: step.conf || null });
        if (out.xp) addXp(state, out.xp, now());
        save();
        showResult(ex, step, { correct: ok && att.tries === 1, solved: ok, note: `Pronunciation match: ${Math.round(cmp.score * 100)}%` }, out);
      } else {
        sound('wrong');
        footer(h('div.feedback', h('p', `Match ${Math.round(cmp.score * 100)}%. Listen once more (try the slow button), then try again.`)));
      }
    });
    footer(h('div.row.row--split',
      h('button.btn.btn--ghost', { type: 'button', onclick: () => { settings.canSpeak = false; session.next(); render(); } }, "Can't speak now"),
      h('span.muted.small', 'Speech is recognised by your browser in Finnish (fi-FI).')));
    setKeys(null);
  }

  // ------------------------------------------------------------ end

  function finish() {
    const sum = session.finish();
    addXp(state, sum.bonus, now());
    save();
    sound('done');
    confetti(o.el);
    const pct = Math.round(sum.accuracy * 100);
    clear(body);
    body.append(h('div.summary.stack-l.center-col',
      norppa(pct >= 80 ? 'Mahtavaa! That was great.' : pct >= 50 ? 'Hyvää työtä! Good work.' : 'Hyvä yritys! The missed ones will come back.', 'cheer', 110),
      h('h2', kind === 'lesson' ? (sum.firstTime ? 'Lesson complete!' : 'Practice complete!') : kind === 'review' ? 'Memory check done!' : 'Session complete!'),
      h('div.stats3',
        h('div.stat', h('b', `+${sum.xp}`), h('span', 'XP')),
        h('div.stat', h('b', `${pct}%`), h('span', 'right first time')),
        h('div.stat', h('b', `${sum.minutes}`), h('span', 'minutes'))),
      sum.memory.length ? h('ul.memlist', sum.memory.map((m) => h('li', h('span', { html: iconSvg(m.ok ? 'check' : 'memory', 16) }), `${lessons.get(m.lessonId).title}: ${m.ok ? `next check in ${m.nextInDays} days` : 'back tomorrow'}`))) : null,
      sum.firstTime ? h('p.muted.small', 'Your first memory check for this lesson is tomorrow. Remembering after a pause is what makes it stick.') : null,
    ));
    footer(continueBtn('Continue', () => { finishUp(); if (onDone) onDone(sum); }));
  }

  render();
  return { session, close: finishUp };
}
