/** YKI practice: readiness per skill and exam-style reading, listening, writing and speaking tasks. */
import { h, md, clear } from '../lib/dom.js';
import { iconSvg } from '../lib/icons.js';
import { speak, speakScript, stop as stopSpeech, supported as canSpeakAloud } from '../lib/speech.js';
import { canRecognise, canRecord, recognise, record, micError } from '../lib/mic.js';
import { sound } from '../lib/effects.js';
import { checkWriting, checkSpeaking, mixedScore, readiness, SKILL_NAMES, SKILL_FI, BAND_TEXT, RUBRIC, countWords } from '../engine/yki.js';
import { addXp } from '../engine/adapt.js';
import { GOALS } from '../engine/state.js';
import { store, save } from '../store.js';
import { now, emitChange } from '../app.js';
import { ykiSets, ykiTask } from '../catalog.js';
import { overlay, finnishKeys, bar, ask } from './common.js';
import { feedbackCard } from './tutor.js';
import { setScreenContext } from '../tutor-profile.js';

const SKILL_IC = { reading: 'book', listening: 'speaker', writing: 'chat', speaking: 'mic' };
let chosenLevel = null;

export function ykiPage(el, taskId = null) {
  const state = store.state;
  const sets = ykiSets();
  const level = chosenLevel || (GOALS[state.goal].target === 'B1' ? 'b1' : 'a2');
  const set = sets[level] || Object.values(sets)[0];
  if (!set) { el.replaceChildren(h('div.page', h('h1', 'YKI'), h('p.muted', 'The YKI practice sets could not be loaded.'))); return; }
  const rerender = () => ykiPage(el);
  const ready = readiness(state, set.tasks);

  const tabs = h('div.tabs', Object.values(sets).map((s) => h(`button.tab${s.id === set.id ? '.is-on' : ''}`, { type: 'button', onclick: () => { chosenLevel = s.id; rerender(); } }, s.level === 'A2' ? 'A2 · perustaso' : 'B1 · keskitaso')));

  const readyGrid = h('div.ready-grid', Object.keys(SKILL_NAMES).map((sk) => {
    const r = ready[sk];
    return h(`div.ready.ready--${r.band}`,
      h('span.ready-ic', { html: iconSvg(SKILL_IC[sk], 22) }),
      h('b', SKILL_NAMES[sk]), h('span.tiny.muted.fi', SKILL_FI[sk]),
      bar(r.score || 0, r.band === 'ready' ? 'bar--high' : r.band === 'close' ? 'bar--mid' : 'bar--low'),
      h('span.small', r.score === null ? BAND_TEXT.none : `${BAND_TEXT[r.band]} · ${Math.round(r.score * 100)}%`));
  }));

  const list = Object.keys(SKILL_NAMES).map((sk) => h('section.stack',
    h('h3', { html: `${iconSvg(SKILL_IC[sk], 18)} ${SKILL_NAMES[sk]}` }),
    h('div.task-list', set.tasks.filter((t) => t.skill === sk).map((t) => {
      const res = state.yki[t.id] || [];
      const last = res[res.length - 1];
      return h('button.task-card', { type: 'button', onclick: () => openTask(t.id, rerender) },
        h('b.fi', t.title), h('span.small.muted', t.instructionEn),
        h('span.tiny', last ? `Last: ${Math.round(last.score * 100)}% · tried ${res.length}×` : 'Not tried'));
    }))));

  el.replaceChildren(h('div.page.stack-l',
    h('h1', 'YKI practice', h('span.fi-sub', 'Yleiset kielitutkinnot')),
    tabs,
    h('p.muted', set.intro),
    h('section.card.stack', h('h2', 'How ready are you?'), readyGrid,
      h('p.tiny.muted', 'An estimate from your last practice tasks in each skill, not an official YKI result. The YKI test reports each skill separately; check the current format and dates at oph.fi.')),
    ...list));
  if (taskId) openTask(taskId, () => { location.hash = '#/yki'; });
}

// ------------------------------------------------------------ one task

function saveResult(task, score, detail) {
  const state = store.state;
  state.yki[task.id] = [...(state.yki[task.id] || []), { t: now(), score, detail }].slice(-10);
  addXp(state, 5 + Math.round(score * 10), now());
  save();
  emitChange();
}

export function openTask(id, onClose) {
  const task = ykiTask(id);
  if (!task) return;
  setScreenContext({ screen: `yki-${task.skill}`, fi: task.instruction, en: task.instructionEn });
  const o = overlay('player.yki-task');
  let cancelled = false;
  const close = () => { cancelled = true; stopSpeech(); o.close(); if (onClose) onClose(); };
  const top = h('header.ptop', h('button.icon-btn', { type: 'button', 'aria-label': 'Close', html: iconSvg('x'), onclick: close }), h('span.ptitle', `YKI ${task.level} · ${SKILL_NAMES[task.skill]}`));
  const body = h('main.pbody');
  const foot = h('footer.pfoot');
  o.el.append(top, body, foot);
  const head = h('div.stack', h('h2.fi', task.title), h('p.fi', task.instruction), h('p.small.muted', task.instructionEn));
  body.append(h('div.ex.stack-l', head));
  const area = body.firstChild;
  const ctx = { task, area, foot, close, isCancelled: () => cancelled };
  ({ reading: runQuestions, listening: runQuestions, writing: runWriting, speaking: runSpeaking })[task.skill](ctx);
}

function runQuestions({ task, area, foot, close, isCancelled }) {
  if (task.skill === 'reading') area.append(h('article.yki-text.fi', md(task.text)));
  let plays = 0;
  if (task.skill === 'listening') {
    const count = h('span.small.muted', 'You can listen twice.');
    const play = h('button.btn.btn--primary', { type: 'button' }, h('span', { html: iconSvg('play', 18) }), 'Play');
    play.addEventListener('click', async () => {
      if (plays >= 2) return;
      plays += 1;
      play.disabled = true;
      count.textContent = `Playing (${plays} of 2)…`;
      await speakScript(task.script, { isCancelled });
      play.disabled = plays >= 2;
      count.textContent = plays >= 2 ? 'No more plays, as in the exam.' : 'You can listen once more.';
    });
    area.append(canSpeakAloud() ? h('div.row', play, count) : h('p.note', 'This browser cannot speak Finnish aloud, so the transcript is shown instead.'),
      canSpeakAloud() ? null : h('article.yki-text.fi', task.script.map((l) => h('p', l.fi))));
  }
  const picks = task.questions.map(() => null);
  const qEls = task.questions.map((q, qi) => {
    const btns = q.options.map((opt, oi) => h('button.opt.fi', { type: 'button', onclick: () => { picks[qi] = oi; btns.forEach((b, j) => b.classList.toggle('is-picked', j === oi)); } }, opt));
    return { q, btns, el: h('div.question.stack', h('b.fi', `${qi + 1}. ${q.q}`), h('span.small.muted', q.qEn), h('div.opts', btns)) };
  });
  area.append(...qEls.map((x) => x.el));
  const submit = h('button.btn.btn--primary.btn--wide', { type: 'button' }, 'Check answers');
  submit.addEventListener('click', () => {
    if (picks.some((p) => p === null)) { submit.textContent = 'Answer every question first'; setTimeout(() => { submit.textContent = 'Check answers'; }, 1600); return; }
    const right = picks.filter((p, i) => p === task.questions[i].answer).length;
    qEls.forEach(({ q, btns, el }, i) => {
      btns.forEach((b, j) => { b.disabled = true; if (j === q.answer) b.classList.add('is-right'); else if (j === picks[i]) b.classList.add('is-wrong'); });
      el.append(h('p.small.explain', q.explain));
    });
    if (task.skill === 'listening') area.append(h('details.transcript', h('summary', 'Show the transcript'), task.script.map((l) => h('p.fi', h('b', l.who === 'N' ? '' : `${l.who}: `), l.fi))));
    const score = right / task.questions.length;
    sound(score >= 0.6 ? 'right' : 'wrong');
    saveResult(task, score, { right, total: task.questions.length, plays });
    foot.className = `pfoot ${score >= 0.6 ? 'pfoot--good' : 'pfoot--bad'}`;
    foot.replaceChildren(h('div.feedback', h('div.fb-title', h('b', `${right} / ${task.questions.length} right`)), h('div.row.row--end', h('button.btn.btn--primary', { type: 'button', onclick: close }, 'Done'))));
  });
  foot.replaceChildren(submit);
}

function runWriting({ task, area, foot, close }) {
  const input = h('textarea.answer-input.answer-input--long.fi', { rows: 9, lang: 'fi', spellcheck: 'false', placeholder: 'Kirjoita tähän…', 'aria-label': 'Your text in Finnish' });
  const counter = h('span.small.muted', `0 words (aim for ${task.minWords} to ${task.maxWords})`);
  input.addEventListener('input', () => { const n = countWords(input.value); counter.textContent = `${n} words (aim for ${task.minWords} to ${task.maxWords})`; counter.classList.toggle('ok-text', n >= task.minWords && n <= task.maxWords); });
  area.append(input, h('div.row.row--split', finnishKeys(input), counter));
  const submit = h('button.btn.btn--primary.btn--wide', { type: 'button' }, 'Check my text');
  submit.addEventListener('click', async () => {
    if (countWords(input.value) < 5) { input.focus(); return; }
    if (countWords(input.value) < task.minWords) {
      const go = await ask({ title: 'Your text is short', text: `It has ${countWords(input.value)} words; the task asks for at least ${task.minWords}. Check it anyway?`, buttons: [{ label: 'Keep writing', value: false, primary: true }, { label: 'Check anyway', value: true }] });
      if (!go) return;
    }
    input.readOnly = true;
    const res = checkWriting(task, input.value, task.level);
    area.append(h('section.card.stack',
      h('h3', 'Content points'),
      h('ul.checks', res.points.map((p) => h(`li.${p.ok ? 'ok' : 'miss'}`, { html: iconSvg(p.ok ? 'check' : 'x', 16) }, h('span', p.label)))),
      h('h3', 'Form'),
      h('ul.checks', res.checks.map((c) => h(`li.${c.ok ? 'ok' : 'miss'}`, { html: iconSvg(c.ok ? 'check' : 'x', 16) }, h('span', `${c.label}: ${c.note}`)))),
      h('h3', 'Model answer'), h('div.yki-text.fi', md(task.model)), canSpeakAloud() ? h('button.btn.btn--ghost', { type: 'button', onclick: () => speak(task.model) }, h('span', { html: iconSvg('speaker', 18) }), 'Listen to the model') : null),
      feedbackCard(task, () => input.value));
    selfRate('writing', res.score, (self, score) => saveResult(task, score, { machine: res.score, self, words: res.words }), foot, close);
  });
  foot.replaceChildren(submit);
}

function runSpeaking({ task, area, foot, close, isCancelled }) {
  const status = h('p.big.center', { 'aria-live': 'polite' });
  const live = h('p.heard.fi', { 'aria-live': 'polite' });
  area.append(h('div.center-col.stack', status, live));
  let transcript = '';
  let recUrl = null;
  let started = 0;

  const showResult = () => {
    const secs = Math.max(1, Math.round((Date.now() - started) / 1000));
    const res = transcript ? checkSpeaking(task, transcript, secs) : { score: 0, words: 0, heard: task.keywords.map((k) => ({ word: k, ok: false })), wpm: null };
    area.append(h('section.card.stack',
      recUrl ? h('div.stack', h('h3', 'Your recording'), h('audio', { controls: true, src: recUrl })) : null,
      transcript ? h('p.small', `Recognised: “${transcript}”`) : h('p.small.muted', 'No speech was recognised; compare with the model yourself.'),
      h('h3', 'Key words'),
      h('div.wordscore', res.heard.map((k) => h(`span.ws.ws--${k.ok ? 'ok' : 'missed'}`, k.word))),
      res.wpm ? h('p.small.muted', `${res.words} words, about ${res.wpm} words per minute.`) : null,
      h('h3', 'Model answer'), h('div.yki-text.fi', md(task.model)),
      canSpeakAloud() ? h('button.btn.btn--ghost', { type: 'button', onclick: () => speak(task.model) }, h('span', { html: iconSvg('speaker', 18) }), 'Listen to the model') : null),
      transcript ? feedbackCard(task, () => transcript) : null);
    selfRate('speaking', res.score, (self, score) => saveResult(task, score, { machine: res.score, self, words: res.words, recognised: !!transcript }), foot, close);
  };

  const speakPhase = async () => {
    if (isCancelled()) return;
    started = Date.now();
    let left = task.speakSec;
    status.textContent = `Puhu nyt! ${left} s`;
    const stopBtn = h('button.btn.btn--primary.btn--wide', { type: 'button' }, 'I have finished');
    foot.replaceChildren(stopBtn);
    let rec = null;
    let recogniser = null;
    if (canRecord()) { try { rec = await record(); } catch { rec = null; } }
    if (canRecognise()) recogniser = recognise({ maxMs: task.speakSec * 1000 + 1500, continuous: true, onInterim: (t) => { live.textContent = t; } });
    const timer = setInterval(() => { left -= 1; status.textContent = left > 0 ? `Puhu nyt! ${left} s` : 'Time is up.'; if (left <= 0) finish(); }, 1000);
    let finished = false;
    async function finish() {
      if (finished) return;
      finished = true;
      clearInterval(timer);
      status.textContent = 'Valmis!';
      if (recogniser) { recogniser.stop(); const r = await recogniser.promise; transcript = r.alternatives[0] ? r.alternatives[0].transcript : ''; if (!transcript && r.error && r.error !== 'no-speech') live.textContent = micError(r.error); }
      if (rec) recUrl = await rec.stop();
      showResult();
    }
    stopBtn.addEventListener('click', finish);
  };

  let prep = task.prepSec;
  status.textContent = `Prepare: ${prep} s`;
  const startNow = h('button.btn.btn--primary.btn--wide', { type: 'button' }, 'Start speaking now');
  const t = setInterval(() => { prep -= 1; status.textContent = `Prepare: ${prep} s`; if (prep <= 0) { clearInterval(t); speakPhase(); } }, 1000);
  startNow.addEventListener('click', () => { clearInterval(t); speakPhase(); });
  foot.replaceChildren(h('div.stack', startNow, !canRecognise() ? h('p.tiny.muted', 'This browser cannot recognise speech; you can still record yourself and compare with the model.') : null));
}

function selfRate(skill, machine, onSave, foot, close) {
  foot.className = 'pfoot';
  foot.replaceChildren(h('div.stack',
    h('b', 'How did it go? Compare with the model answer.'),
    h('div.rubric', RUBRIC[skill].map((text, i) => h('button.opt', { type: 'button', onclick: () => {
      const score = mixedScore(machine, i + 1);
      onSave(i + 1, score);
      foot.className = 'pfoot pfoot--good';
      foot.replaceChildren(h('div.feedback', h('div.fb-title', h('b', `Saved: ${Math.round(score * 100)}%`)), h('p.small', 'Half from the automatic checks, half from your own rating.'), h('div.row.row--end', h('button.btn.btn--primary', { type: 'button', onclick: close }, 'Done'))));
    } }, h('b', String(i + 1)), ' ', text)))));
}
