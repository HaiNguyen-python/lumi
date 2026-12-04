/**
 * Speak (Puhu): the pronunciation coach, a minimal-pairs ear trainer and the phrasebook.
 * Everything here is about sounding Finnish: first-syllable stress, long and short sounds, ä / ö / y.
 */
import { h, clear } from '../lib/dom.js';
import { iconSvg } from '../lib/icons.js';
import { speak, supported as canSpeakAloud, hasFinnishVoice, hasRecordings } from '../lib/speech.js';
import { canRecognise, canRecord, recognise, record, micError } from '../lib/mic.js';
import { sound } from '../lib/effects.js';
import { phraseSyllables, tipsFor, compareSpeech } from '../engine/pronounce.js';
import { makeRng, randomSeed, pick, shuffle } from '../engine/rng.js';
import { store } from '../store.js';
import { units, situations } from '../catalog.js';
import { audioButtons, sayIt } from './common.js';

/** Pairs that differ only in length or in a front vowel: the contrasts that change meaning in Finnish. */
export const MINIMAL_PAIRS = [
  { a: 'tuli', ae: 'fire', b: 'tuuli', be: 'wind', why: 'long vowel uu' },
  { a: 'kuka', ae: 'who', b: 'kukka', be: 'flower', why: 'long consonant kk' },
  { a: 'mato', ae: 'worm', b: 'matto', be: 'carpet', why: 'long consonant tt' },
  { a: 'kansa', ae: 'people, nation', b: 'kanssa', be: 'with', why: 'long consonant ss' },
  { a: 'tapan', ae: 'I kill', b: 'tapaan', be: 'I meet', why: 'long vowel aa' },
  { a: 'saari', ae: 'island', b: 'sääri', be: 'shin', why: 'a or ä' },
  { a: 'kylä', ae: 'village', b: 'kyllä', be: 'yes', why: 'long consonant ll' },
  { a: 'tuuli', ae: 'wind', b: 'tyyli', be: 'style', why: 'u or y' },
  { a: 'puu', ae: 'tree', b: 'pyy', be: 'hazel grouse (a bird)', why: 'u or y' },
  { a: 'muta', ae: 'mud', b: 'mutta', be: 'but', why: 'long consonant tt' },
  { a: 'sade', ae: 'rain', b: 'säde', be: 'ray (of light)', why: 'a or ä' },
  { a: 'tuo', ae: 'that', b: 'työ', be: 'work', why: 'uo or yö' },
  { a: 'tule', ae: 'come! (command)', b: 'tulee', be: '(he/she/it) comes', why: 'long vowel ee' },
  { a: 'sika', ae: 'pig', b: 'siika', be: 'whitefish (a fish)', why: 'long vowel ii' },
];

let coachText = 'Hyvää huomenta!';

export function speakPage(el) {
  const rng = makeRng(randomSeed());
  const page = h('div.page.stack-l', h('h1', 'Speak', h('span.fi-sub', 'Puhu suomea')));
  if (!canSpeakAloud() || (!hasFinnishVoice() && !hasRecordings())) {
    page.append(h('p.note', canSpeakAloud()
      ? 'No Finnish voice was found on this device yet, so Finnish may be read with another voice. Edge has natural Finnish voices; on Windows you can add Finnish under Settings > Time & language > Speech. See Settings in this app.'
      : 'This browser cannot read text aloud. Try Chrome or Edge.'));
  }
  page.append(coachSection(), pairsSection(rng), phrasebookSection());
  el.replaceChildren(page);
}

function coachSection() {
  const input = h('input.answer-input.fi', { type: 'text', value: coachText, lang: 'fi', 'aria-label': 'Finnish word or sentence' });
  const out = h('div.stack');
  const draw = () => {
    coachText = input.value;
    clear(out);
    const syl = phraseSyllables(coachText);
    out.append(
      h('div.row', audioButtons(coachText, { big: true }), h('div.syllables.syllables--big', syl.map((w) => h('span.sylword', w.syllables.map((s, i) => h(i === 0 ? 'b' : 'span', s)).flatMap((x, i, arr) => (i < arr.length - 1 ? [x, h('i', '·')] : [x])))))),
      h('ul.tips', tipsFor(coachText, 5).map((t) => h('li', t.text))),
      tryRow(coachText));
  };
  input.addEventListener('change', draw);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') draw(); });
  draw();
  return h('section.card.stack',
    h('h2', { html: `${iconSvg('mic', 22)} Pronunciation coach` }),
    h('p.muted.small', 'Type any Finnish word or sentence. See the syllables (stress in bold), hear it, then say it and see what was heard.'),
    h('div.row', input, h('button.btn', { type: 'button', onclick: draw }, 'Show')), out);
}

/** Say it (recognition) and record yourself (shadowing). */
export function tryRow(text) {
  const res = h('div.speak-result');
  const heard = h('p.heard', { 'aria-live': 'polite' });
  const sayBtn = h('button.btn.btn--primary', { type: 'button', disabled: !canRecognise() }, h('span', { html: iconSvg('mic', 18) }), 'Say it');
  sayBtn.addEventListener('click', async () => {
    sayBtn.disabled = true;
    heard.textContent = 'Kuuntelen… (listening)';
    const r = await recognise({ maxMs: 8000, onInterim: (t) => { heard.textContent = t; } }).promise;
    sayBtn.disabled = false;
    if (r.error) { heard.textContent = micError(r.error); return; }
    const cmp = compareSpeech(text, r.alternatives);
    heard.textContent = `Heard: “${cmp.heard}” · match ${Math.round(cmp.score * 100)}%`;
    sound(cmp.score >= 0.75 ? 'right' : 'wrong');
    clear(res);
    res.append(h('div.wordscore', cmp.words.map((w) => h(`span.ws.ws--${w.v}`, w.w))), h('ul.tips', cmp.tips.map((t) => h('li.small', t))));
  });
  const recBtn = h('button.btn', { type: 'button', disabled: !canRecord() }, h('span', { html: iconSvg('record', 18) }), 'Record myself');
  let rec = null;
  recBtn.addEventListener('click', async () => {
    if (!rec) {
      try { rec = await record(); } catch { heard.textContent = micError('not-allowed'); return; }
      recBtn.lastChild.textContent = 'Stop';
      recBtn.classList.add('is-on');
      return;
    }
    const url = await rec.stop();
    rec = null;
    recBtn.lastChild.textContent = 'Record myself';
    recBtn.classList.remove('is-on');
    clear(res);
    res.append(h('div.row.row--wrap', h('span.small', 'You:'), h('audio', { controls: true, src: url }), h('button.btn.btn--ghost', { type: 'button', onclick: () => speak(text) }, 'Model'), h('span.small.muted', 'Listen to both: length, stress, ä and ö.')));
  });
  return h('div.stack', h('div.row.row--wrap', sayBtn, recBtn,
    !canRecognise() ? h('span.tiny.muted', 'Speech recognition needs Chrome or Edge.') : null), heard, res);
}

function pairsSection(rng) {
  const box = h('div.stack');
  let score = 0;
  let total = 0;
  const round = () => {
    clear(box);
    const p = pick(rng, MINIMAL_PAIRS);
    const target = rng() < 0.5 ? 'a' : 'b';
    const opts = shuffle(rng, ['a', 'b']);
    const play = h('button.audio.audio--big', { type: 'button', 'aria-label': 'Play the word', html: iconSvg('speaker', 30), onclick: () => speak(p[target]) });
    const slow = h('button.audio.audio--slow.audio--big', { type: 'button', 'aria-label': 'Play slowly', html: iconSvg('turtle', 24), onclick: () => speak(p[target], { slow: true }) });
    const fb = h('p.small', { 'aria-live': 'polite' });
    const btns = opts.map((k) => h('button.opt.fi', { type: 'button', onclick: () => {
      total += 1;
      const ok = k === target;
      if (ok) score += 1;
      sound(ok ? 'right' : 'wrong');
      btns.forEach((b, i) => { b.disabled = true; if (opts[i] === target) b.classList.add('is-right'); else if (!ok) b.classList.add('is-wrong'); });
      fb.textContent = `${ok ? 'Oikein!' : 'Not this time.'} ${p.a} = ${p.ae}, ${p.b} = ${p.be}. The difference: ${p.why}. Score ${score}/${total}.`;
      box.append(h('button.btn', { type: 'button', onclick: round }, 'Next pair'));
    } }, h('b', p[k]), h('span.small.muted', ` (${p[`${k}e`]})`)));
    box.append(h('div.row', play, slow, h('span.muted.small', 'Which word do you hear?')), h('div.opts.opts--2', btns), fb);
    if (canSpeakAloud()) speak(p[target]);
  };
  const startBtn = h('button.btn.btn--primary', { type: 'button', onclick: round }, 'Start the ear trainer');
  box.append(startBtn);
  return h('section.card.stack',
    h('h2', { html: `${iconSvg('speaker', 22)} Ear trainer: long or short?` }),
    h('p.muted.small', 'In Finnish, length and the dots change the word: tuli (fire) and tuuli (wind), saari (island) and sääri (shin). Train your ear to hear it.'),
    box);
}

function phrasebookSection() {
  const state = store.state;
  let onlyLearned = false;
  const list = h('div.stack');
  const draw = () => {
    clear(list);
    for (const u of units()) {
      const lessons = u.lessons.filter((l) => !onlyLearned || (state.lessons[l.id] && state.lessons[l.id].done));
      if (!lessons.length) continue;
      list.append(h('details.phrase-unit', h('summary', h('span', { html: iconSvg(u.icon, 18) }), h('b', u.title), h('span.muted.small.fi', ` ${u.fi}`)),
        h('ul.phrases', lessons.flatMap((l) => l.sentences).map((s) => h('li',
          sayIt(s.fi),
          h('div', h('b.fi', s.fi), h('span.small.muted', s.en), s.spoken && state.settings.showSpoken ? h('span.small.spoken-inline', `Puhekieli: ${s.spoken}`) : null),
          h('button.btn.btn--ghost.btn--small', { type: 'button', onclick: () => { coachText = s.fi; window.scrollTo(0, 0); speakPage(document.getElementById('main')); } }, 'Practise'))))));
    }
    const sits = situations().filter((s) => !onlyLearned || (state.situations[s.id] && state.situations[s.id].runs));
    if (sits.length) {
      list.append(h('details.phrase-unit', h('summary', h('span', { html: iconSvg('talk', 18) }), h('b', 'Real conversations'), h('span.muted.small.fi', ' Tilanteet')),
        h('ul.phrases', sits.flatMap((s) => s.phrases.map((p) => ({ ...p, from: s.title }))).map((p) => h('li',
          sayIt(p.fi),
          h('div', h('b.fi', p.fi), h('span.small.muted', `${p.en} · ${p.from}`)),
          h('button.btn.btn--ghost.btn--small', { type: 'button', onclick: () => { coachText = p.fi.replace(/…/g, '').trim(); window.scrollTo(0, 0); speakPage(document.getElementById('main')); } }, 'Practise'))))));
    }
    if (!list.children.length) list.append(h('p.muted', 'Finish a lesson and its phrases appear here.'));
  };
  const toggle = h('label.switch', h('input', { type: 'checkbox', onchange: (e) => { onlyLearned = e.target.checked; draw(); } }), h('span', 'Only lessons I have done'));
  draw();
  return h('section.card.stack',
    h('h2', { html: `${iconSvg('book', 22)} Phrasebook for daily life` }),
    h('p.muted.small', 'Every sentence from the course, by situation, in standard Finnish (kirjakieli) and, where it differs, how people say it (puhekieli).'),
    toggle, list);
}
