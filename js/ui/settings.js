/** Settings: goal and interests, the Finnish voice, exercises, look, help, data and the testing clock. */
import { h } from '../lib/dom.js';
import { finnishVoices, speak, onVoices, supported as canSpeakAloud, hasRecordings } from '../lib/speech.js';
import { canRecognise } from '../lib/mic.js';
import { GOALS, INTERESTS, DAILY_GOALS } from '../engine/state.js';
import { store, save, exportJson, importJson, reset } from '../store.js';
import { applyLook, emitChange } from '../app.js';
import { ask, toast, voiceSteps } from './common.js';
import { accountSection } from './account-ui.js';
import { account, deleteCloudData } from '../account.js';

export function settingsPage(el) {
  const state = store.state;
  const s = state.settings;
  const rerender = () => settingsPage(el);
  const set = (k, v) => { s[k] = v; save(); applyLook(); };

  const radio = (name, value, options, onPick) => h('div.choices', options.map(([v, label]) => h(`button.choice${v === value ? '.is-on' : ''}`, { type: 'button', 'aria-pressed': String(v === value), onclick: () => { onPick(v); rerender(); } }, label)));
  const toggle = (key, label, note = '') => h('label.switch', h('input', { type: 'checkbox', checked: s[key] ? true : null, onchange: (e) => set(key, e.target.checked) }), h('span', label, note ? h('span.tiny.muted.block', note) : null));

  const voices = finnishVoices();
  const voiceSel = h('select', { 'aria-label': 'Finnish voice', onchange: (e) => { set('voice', e.target.value); speak('Hei! Minä puhun suomea.'); } },
    h('option', { value: '' }, 'Best available'),
    voices.map((v) => h('option', { value: v.voiceURI, selected: v.voiceURI === s.voice ? true : null }, `${v.name}${v.localService ? '' : ' (online)'}`)));
  if (!voices.length) { const off = onVoices(() => { off(); if (el.isConnected) rerender(); }); }

  el.replaceChildren(h('div.page.stack-l',
    h('h1', 'Settings', h('span.fi-sub', 'Asetukset')),

    accountSection(),

    h('section.card.stack', h('h2', 'Your goal'),
      radio('goal', state.goal, Object.entries(GOALS).map(([k, g]) => [k, g.label]), (v) => { state.goal = v; save(); }),
      h('p.small.muted', GOALS[state.goal].blurb),
      h('h3', 'What do you need Finnish for?'),
      h('div.choices', Object.entries(INTERESTS).map(([k, label]) => {
        const on = state.interests.includes(k);
        return h(`button.choice${on ? '.is-on' : ''}`, { type: 'button', 'aria-pressed': String(on), onclick: () => { state.interests = on ? state.interests.filter((x) => x !== k) : [...state.interests, k]; save(); rerender(); } }, label);
      })),
      h('h3', 'Daily goal'),
      radio('dailyGoal', s.dailyGoal, DAILY_GOALS.map((g) => [g.xp, `${g.label} · ${g.xp} XP`]), (v) => set('dailyGoal', v))),

    h('section.card.stack', h('h2', 'Finnish voice'),
      canSpeakAloud() ? h('div.stack',
        hasRecordings() ? h('p.small', 'Lessons, situations and YKI tasks use recorded natural Finnish voices (Microsoft Noora, Harri and Selma), the same on every device. The device voice below is only for other text: Norppa’s answers and your own text in the pronunciation coach.') : null,
        voices.length ? h('p.small.muted', `${voices.length} Finnish voice${voices.length === 1 ? '' : 's'} found on this device.`)
          : h('div.note.stack', h('b', hasRecordings() ? 'No Finnish voice on this device for other text (Norppa’s answers, the pronunciation coach). To hear those too:' : 'No Finnish voice on this device, so Lumi does not read Finnish aloud (another voice would give it an English accent).'), h('ol.small', voiceSteps().map((x) => h('li', x)))),
        h('label.switch', h('input', { type: 'checkbox', checked: s.allowOtherVoice ? true : null, onchange: (e) => { set('allowOtherVoice', e.target.checked); } }), h('span', 'When there is no Finnish voice, read Finnish with another voice anyway (wrong accent)')),
        h('div.row', voiceSel, h('button.btn', { type: 'button', onclick: () => speak('Hyvää päivää! Tervetuloa oppimaan suomea.') }, 'Test')),
        h('label.stack', h('span.small', `Speed: ${Math.round(s.rate * 100)}%`), h('input', { type: 'range', min: 0.6, max: 1.2, step: 0.05, value: s.rate, onchange: (e) => { set('rate', Number(e.target.value)); rerender(); speak('Puhun nyt tällä nopeudella.'); } })),
        toggle('autoplay', 'Read Finnish aloud automatically')) : h('p.note', 'This browser cannot read text aloud. Try Chrome or Edge.')),

    h('section.card.stack', h('h2', 'Exercises'),
      toggle('canListen', 'Listening exercises', 'Turn off when you cannot use sound.'),
      toggle('canSpeak', 'Speaking exercises', canRecognise() ? 'Your browser recognises Finnish speech. In Chrome, audio is processed by Google’s speech service.' : 'This browser cannot recognise speech, so speaking exercises are skipped (use Chrome or Edge).'),
      toggle('showSpoken', 'Show spoken Finnish (puhekieli)', 'How people actually say it: mä oon, sä oot, kiitti.'),
      toggle('confidence', 'Rate confidence before memory checks')),

    h('section.card.stack', h('h2', 'Help'),
      radio('helpMode', s.helpMode, [['adaptive', 'Adaptive (learns what helps you)'], ['fixed', 'Fixed order (hint first)']], (v) => set('helpMode', v)),
      h('p.small.muted', 'Adaptive help picks a hint, a grammar note to explain, or a similar example, and learns from your solo checks which one helps you answer alone.')),

    h('section.card.stack', h('h2', 'Look and sound'),
      radio('theme', s.theme, [['night', 'Dark'], ['day', 'Light'], ['auto', 'Device']], (v) => set('theme', v)),
      radio('textSize', s.textSize, [['s', 'Small text'], ['m', 'Medium text'], ['l', 'Large text']], (v) => set('textSize', v)),
      toggle('sound', 'Sound effects'), toggle('reduceMotion', 'Reduce motion')),

    h('section.card.stack', h('h2', 'Your data'),
      h('p.small.muted', account() ? 'Your progress is on this device and in your account. You can also download a copy.' : 'Everything stays on this device. Download a copy to keep it or move it to another device, or sign in above.'),
      h('div.row.row--wrap',
        h('button.btn', { type: 'button', onclick: () => {
          const a = h('a', { href: URL.createObjectURL(new Blob([exportJson()], { type: 'application/json' })), download: `lumi-${state.profile.code}.json` });
          document.body.append(a); a.click(); a.remove();
        } }, 'Download my data'),
        h('label.btn', 'Load a copy', h('input.visually-hidden', { type: 'file', accept: 'application/json', onchange: async (e) => {
          try { importJson(await e.target.files[0].text()); applyLook(); toast('Your data was loaded.', 'check'); emitChange(); } catch (err) { toast(err.message, 'x'); }
        } })),
        h('button.btn.btn--danger', { type: 'button', onclick: async () => {
          const v = await ask({ title: 'Start over?', text: account() ? 'This deletes all progress on this device and in your account. It cannot be undone.' : 'This deletes all progress on this device. It cannot be undone.', buttons: [{ label: 'Cancel', value: false, primary: true }, { label: 'Delete everything', value: true, danger: true }] });
          if (v) { if (account()) { try { await deleteCloudData(); } catch (err) { toast(err.message, 'x'); return; } } reset(); location.hash = '#/learn'; location.reload(); }
        } }, 'Start over'))),

    h('section.card.stack', h('h2', 'Testing tool: move the clock'),
      h('p.small.muted', `Try memory checks without waiting. The app clock is ${s.clockOffset ? `${s.clockOffset} day(s) ahead` : 'normal'}.`),
      h('div.row.row--wrap',
        h('button.btn', { type: 'button', onclick: () => { set('clockOffset', s.clockOffset + 1); emitChange(); rerender(); } }, '+1 day'),
        h('button.btn', { type: 'button', onclick: () => { set('clockOffset', s.clockOffset + 7); emitChange(); rerender(); } }, '+1 week'),
        s.clockOffset ? h('button.btn.btn--ghost', { type: 'button', onclick: () => { set('clockOffset', 0); emitChange(); rerender(); } }, 'Back to now') : null)),
  ));
}
