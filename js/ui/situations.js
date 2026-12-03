/**
 * Situations (Tilanteet): real conversations from life in Finland, chosen for the learner and replayed in harder
 * modes as they master them. The engine is js/engine/situations.js; the content is content/situations/.
 */
import { h, md, clear, relDay } from '../lib/dom.js';
import { iconSvg, personSvg } from '../lib/icons.js';
import { speak, stop as stopSpeech, supported as canSpeakAloud } from '../lib/speech.js';
import { canRecognise, recognise, micError } from '../lib/mic.js';
import { sound, confetti } from '../lib/effects.js';
import { makeRng, randomSeed, shuffle } from '../engine/rng.js';
import { MODES, MAX_MODE, COMM, ISSUES, LIFE, recommend, suggestedMode, gradeFree, applyRun, withName, isSitDue, learnerLevel } from '../engine/situations.js';
import { addXp } from '../engine/adapt.js';
import { INTERESTS } from '../engine/state.js';
import { store, save } from '../store.js';
import { now, emitChange } from '../app.js';
import { situations, situationById, units } from '../catalog.js';
import { overlay, levelTag, bar, ring, finnishKeys, sayIt } from './common.js';
import { setScreenContext } from '../tutor-profile.js';
import { prefillTutor } from './tutor.js';

const RANK = { A1: 1, A2: 2, B1: 3 };
const PITCH = { A: 1.08, B: 0.86 };
const pct = (x) => `${Math.round((x || 0) * 100)}%`;
/** Each kind of situation has its colour (as the units on the path). */
const CTX_COLOR = { everyday: 'aurora', shopping: 'cloudberry', home: 'aurora', city: 'blue', health: 'lingon', work: 'blue', officials: 'grape', freetime: 'cloudberry', opinions: 'grape' };
/** A phone call starts with a phone turn. */
export const isCall = (sit) => ((sit.turns[sit.start] || {}).skills || []).includes('phone');
const face = (sit, size) => personSvg({ seed: sit.id, voice: sit.partner.voice, role: sit.partner.role, phone: isCall(sit), size });
/** 1 to 3 stars for a score. */
export const starsFor = (score) => (score >= 0.9 ? 3 : score >= 0.75 ? 2 : score >= 0.5 ? 1 : 0);
const starRow = (n, size = 14) => h('span.stars', { 'aria-label': `${n} of 3 stars` }, [1, 2, 3].map((i) => h(`span${i <= n ? '.on' : ''}`, { html: iconSvg('star', size) })));

// ------------------------------------------------------------ page

export function situationsPage(el, openId = null) {
  const state = store.state;
  const t = now();
  const all = situations();
  const rerender = () => situationsPage(el);
  if (!all.length) { el.replaceChildren(h('div.page', h('h1', 'Situations'), h('p.muted', 'The situations could not be loaded.'))); return; }
  const recs = recommend(state, all, { units: units(), now: t });
  const byId = new Map(recs.map((r) => [r.sit.id, r]));
  const top = recs.filter((r) => r.score >= 0).slice(0, 3);

  const lifeCard = h('details.card.stack.life-card', { open: (state.life || []).length ? null : true },
    h('summary', h('b', 'Your life in Finland'), h('span.small.muted', (state.life || []).length ? ` · ${state.life.map((k) => LIFE[k] && LIFE[k].label).filter(Boolean).join(', ')}` : ' · optional')),
    h('p.small.muted', 'Tell Lumi what your days here look like, and it suggests the conversations you will really have. It stays with your progress.'),
    h('div.choices', Object.entries(LIFE).map(([k, v]) => {
      const on = (state.life || []).includes(k);
      return h(`button.choice${on ? '.is-on' : ''}`, { type: 'button', 'aria-pressed': String(on), onclick: () => {
        state.life = on ? state.life.filter((x) => x !== k) : [...(state.life || []), k];
        save();
        rerender();
        const d = el.querySelector('.life-card'); if (d) d.open = true;
      } }, v.label);
    })));

  const skills = Object.entries(state.comm || {}).filter(([, c]) => c.n > 0).sort((a, b) => a[1].pL - b[1].pL);
  const skillsCard = h('section.card.stack',
    h('h2', 'Your communication skills'),
    skills.length
      ? h('ul.skill-list', skills.map(([tag, c]) => h('li', h('span.skill-name', COMM[tag] || tag), bar(c.pL, c.pL >= 0.8 ? 'bar--high' : c.pL >= 0.5 ? 'bar--mid' : 'bar--low'), h('span.tiny.muted', { title: 'right first replies without help' }, `${c.right}/${c.n}`))))
      : h('p.small.muted', 'Have a conversation and your skills appear here: asking politely, asking to repeat, phone calls, small talk, explaining a problem …'),
    h('p.tiny.muted', 'Counted from your first replies without help. Your weakest skill pulls matching situations to the top.'));

  const groups = Object.entries(INTERESTS).map(([ctx, label]) => {
    const list = all.filter((s) => s.context === ctx).sort((a, b) => RANK[a.level] - RANK[b.level]);
    if (!list.length) return null;
    return h('section.stack', h('h3', label), h('div.sit-list', list.map((s) => sitCard(s, byId.get(s.id), null, rerender))));
  });

  el.replaceChildren(h('div.page.stack-l',
    h('h1', 'Situations', h('span.fi-sub', 'Tilanteet')),
    h('p.muted', 'Real conversations from life in Finland. Talk with a barista, a nurse, your boss or a Kela clerk, and learn to be understood, to sound right (te or sinä, polite enough) and to say what is needed. Each situation comes back later in a harder mode: Finnish only, then listening first, then your own words.'),
    lifeCard,
    top.length ? h('section.stack', h('h2', 'Chosen for you'), h('div.sit-list', top.map((r) => sitCard(r.sit, r, r.reasons[0], rerender, true)))) : null,
    skillsCard,
    h('h2', 'All situations'),
    ...groups.filter(Boolean)));
  if (openId) openSituation(openId, () => { location.hash = '#/situations'; });
}

function sitCard(sit, r, why, onClose, featured = false) {
  const rec = store.state.situations[sit.id];
  const due = isSitDue(rec, now());
  return h(`button.sit-card.ctx--${CTX_COLOR[sit.context] || 'blue'}${featured ? '.is-rec' : ''}`, { type: 'button', onclick: () => openSituation(sit.id, onClose) },
    h('span.sit-face', { html: face(sit, 48) }, h('span.sit-badge', { html: iconSvg(isCall(sit) ? 'phone' : sit.icon, 14) })),
    h('span.sit-text', h('b', sit.title), h('span.small.muted.fi', sit.fi), why ? h('span.small.sit-why', why) : null),
    h('span.sit-meta', levelTag(sit.level),
      due ? h('span.tag.tag--due', 'replay due') : null,
      rec && rec.runs ? starRow(starsFor(rec.best)) : h('span.tiny.muted', 'new'),
      rec && Number.isInteger(rec.mode) ? h('span.tiny.muted', MODES[rec.mode].label) : null));
}

// ------------------------------------------------------------ one conversation

export function openSituation(id, onClose) {
  const sit = situationById(id);
  if (!sit) return;
  const state = store.state;
  const o = overlay('player.sit-player');
  let cancelled = false;
  const close = () => { cancelled = true; stopSpeech(); o.close(); if (onClose) onClose(); };
  const title = h('span.ptitle', sit.title);
  const top = h('header.ptop', h('button.icon-btn', { type: 'button', 'aria-label': 'Close', html: iconSvg('x'), onclick: close }), title);
  const body = h('main.pbody');
  const foot = h('footer.pfoot');
  o.el.append(top, body, foot);
  const te = sit.partner.register === 'te';
  const name = state.profile.name;
  const sayPartner = (text, slow = false) => (canSpeakAloud() && !cancelled ? speak(text, { slow, pitch: PITCH[sit.partner.voice] || 1, voice: sit.partner.voice }) : Promise.resolve());

  // ---------------------------------------------------------- intro: the scene and the mode
  function intro(chosen = null) {
    const suggested = suggestedMode(state, sit, units());
    let mode = chosen ?? suggested;
    const rec = state.situations[sit.id];
    const why = rec && rec.runs
      ? `Suggested from your last run (${pct(rec.scores && rec.scores.length ? rec.scores[rec.scores.length - 1].score : rec.best)}).`
      : RANK[sit.level] > RANK[learnerLevel(state, units())] ? 'This one is above your level on the path, so start with support.' : 'Suggested from your progress on the path.';
    const modeBtns = h('div.mode-list', { role: 'radiogroup', 'aria-label': 'Mode' });
    const drawModes = () => {
      clear(modeBtns);
      MODES.forEach((m, i) => modeBtns.append(h(`button.mode${i === mode ? '.is-on' : ''}`, { type: 'button', role: 'radio', 'aria-checked': String(i === mode), onclick: () => { mode = i; drawModes(); } },
        h('b', m.label, i === suggested ? h('span.tag.tag--star', 'suggested') : null), h('span.small.muted', m.blurb))));
    };
    drawModes();
    clear(body);
    body.append(h('div.ex.stack-l',
      h(`div.sit-scene.ctx--${CTX_COLOR[sit.context] || 'blue'}`,
        h('span.sit-face.sit-face--big', { html: face(sit, 96) }, h('span.sit-badge', { html: iconSvg(isCall(sit) ? 'phone' : sit.icon, 18) })),
        h('div.stack', h('h2', sit.title), h('p.fi.muted', sit.fi),
          h('div.row.row--wrap', levelTag(sit.level), h('span.tag', isCall(sit) ? `A phone call with ${sit.partner.role}` : `You talk with ${sit.partner.role}`), h('span.tag', te ? 'te: formal' : 'sinä: casual')))),
      h('p', sit.setting),
      h('p.sit-goal', h('span', { html: iconSvg('target', 18) }), h('span', h('b', 'Your goal: '), sit.goal)),
      h('section.stack', h('h3', 'How do you want to practise?'), modeBtns, h('p.tiny.muted', why)),
      h('p.tiny.muted', 'In every mode you can ask the other person to repeat, as in real life. That is a skill, not a mistake.')));
    clear(foot);
    foot.className = 'pfoot';
    foot.append(h('div.row.row--end', h('button.btn.btn--primary.btn--wide', { type: 'button', onclick: () => talk(mode) }, 'Aloitetaan (Start)')));
  }

  // ---------------------------------------------------------- the conversation
  function talk(mode) {
    const rng = makeRng(randomSeed());
    const outcomes = [];
    title.textContent = `${sit.title} · ${MODES[mode].label}`;
    const log = h('div.sit-log', { 'aria-live': 'polite' });
    const act = h('div.sit-act.stack');
    // A phone call shows a call bar with the time running, as on a phone.
    let callBar = null;
    if (isCall(sit)) {
      const clock = h('span.calltime', '00:00');
      const t0 = Date.now();
      const timer = setInterval(() => {
        if (!clock.isConnected) { clearInterval(timer); return; }
        const sec = Math.floor((Date.now() - t0) / 1000);
        clock.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
      }, 1000);
      callBar = h('div.callbar', h('span.callbar-face', { html: face(sit, 36) }), h('div.stack', h('b', sit.partner.fi), h('span.tiny', 'Puhelu · phone call')), clock, h('span.callbar-ic', { html: iconSvg('phone', 18) }));
    }
    clear(body);
    body.append(h('div.ex.sit-talk', callBar, log, act));
    clear(foot);
    foot.className = 'pfoot';

    const scroll = () => { const last = log.lastElementChild; if (last && last.scrollIntoView) last.scrollIntoView({ block: 'nearest' }); };
    const me = (text) => { log.append(h('div.msg.msg--user', h('div.msg-body', h('p.fi', text)))); scroll(); };
    const them = (fi, en, { hidden = false, onReveal = null } = {}) => {
      const text = h('p.fi', fi);
      const enEl = h('p.small.muted', en);
      const showEn = mode === 0;
      if (!showEn) enEl.hidden = true;
      const tools = h('div.msg-tools');
      if (canSpeakAloud()) {
        tools.append(h('button.btn.btn--ghost.btn--small', { type: 'button', 'aria-label': 'Play again', html: iconSvg('speaker', 16), onclick: () => sayPartner(fi) }));
      }
      const placeholder = hidden ? h('p.small.muted.sit-hidden', { html: `${iconSvg('speaker', 16)} Listen first …` }) : null;
      if (hidden) {
        text.hidden = true;
        tools.append(h('button.btn.btn--ghost.btn--small', { type: 'button', onclick: (e) => { text.hidden = false; placeholder.remove(); e.currentTarget.remove(); if (onReveal) onReveal(); } }, 'Show text'));
      }
      if (!showEn) tools.append(h('button.btn.btn--ghost.btn--small', { type: 'button', onclick: (e) => { enEl.hidden = false; e.currentTarget.remove(); if (onReveal) onReveal(); } }, 'English'));
      const bubble = h('div.msg.msg--assistant', h('div.msg-pic.sit-who', h('span', { html: face(sit, 40) }), h('span.tiny', sit.partner.fi)),
        h('div.msg-body', placeholder, text, enEl, tools));
      log.append(bubble);
      scroll();
      return bubble;
    };
    const coach = (kind, titleText, ...kids) => {
      clear(foot);
      foot.className = `pfoot${kind === 'good' ? ' pfoot--good' : kind === 'bad' ? ' pfoot--bad' : ' pfoot--ok'}`;
      const box = h('div.feedback', h('div.fb-title', { html: iconSvg(kind === 'good' ? 'check' : kind === 'bad' ? 'x' : 'help', 22) }, h('b', titleText)), ...kids.filter(Boolean));
      foot.append(box);
      return box;
    };

    async function turnAt(tid) {
      if (cancelled) return;
      const turn = sit.turns[tid];
      const say = withName(turn.say, name);
      setScreenContext({ screen: 'situation', fi: say, en: turn.en });
      clear(act);
      clear(foot);
      foot.className = 'pfoot';
      const out = { turnId: tid, q: null, issue: null, tries: 0, assisted: false, repairs: 0, skills: turn.skills || [], options: (turn.replies || []).length };
      const hide = mode === 2 && !turn.end && canSpeakAloud();
      them(say, turn.en, { hidden: hide, onReveal: () => { out.assisted = true; } });
      const spoken = (mode >= 2 || state.settings.autoplay) ? sayPartner(say) : Promise.resolve();
      if (turn.end) { await spoken; finish(); return; }
      if (turn.check) await askCheck(turn.check);
      if (cancelled) return;
      replies(turn, out);
    }

    function askCheck(c) {
      return new Promise((resolve) => {
        const o2 = { turnId: 'check', kind: 'check', q: null, assisted: false, repairs: 0, skills: ['understand'], options: 3 };
        const opts = shuffle(rng, c.options.map((x, i) => ({ x, i })));
        const btns = opts.map(({ x, i }) => h('button.opt', { type: 'button', onclick: () => {
          const ok = i === c.answer;
          o2.q = ok ? 'best' : 'bad';
          outcomes.push(o2);
          sound(ok ? 'right' : 'wrong');
          btns.forEach((b, j) => { b.disabled = true; if (opts[j].i === c.answer) b.classList.add('is-right'); else if (opts[j].i === i) b.classList.add('is-wrong'); });
          coach(ok ? 'good' : 'bad', ok ? 'Oikein! You understood.' : 'Not quite.', md(c.explain));
          foot.append(h('div.row.row--end', h('button.btn.btn--primary', { type: 'button', onclick: () => { clear(foot); foot.className = 'pfoot'; resolve(); } }, 'Continue')));
        } }, x));
        clear(act);
        act.append(h('p.kicker', { html: `${iconSvg('help', 16)} Did you get it?` }), h('b', c.q), h('div.opts', btns));
      });
    }

    function repairBar(turn, out) {
      const phrase = te ? 'Anteeksi, voisitteko toistaa?' : 'Anteeksi, voisitko toistaa?';
      const slower = te ? 'Voisitteko puhua hitaammin?' : 'Voisitko puhua vähän hitaammin?';
      const ask = (p) => {
        out.repairs += 1;
        me(p);
        const again = withName(turn.say, name);
        them(`${te ? 'Toki.' : 'Joo.'} ${again}`, `${te ? 'Of course.' : 'Sure.'} ${turn.en}`, { hidden: mode === 2 && canSpeakAloud(), onReveal: () => { out.assisted = true; } });
        sayPartner(again, true);
      };
      if (!canSpeakAloud() && mode < 2) return null;
      return h('div.repair', h('span.tiny.muted', 'Didn’t catch it?'),
        h('button.chip', { type: 'button', onclick: () => ask(phrase) }, phrase),
        h('button.chip', { type: 'button', onclick: () => ask(slower) }, slower));
    }

    function replies(turn, out) {
      clear(act);
      const rb = repairBar(turn, out);
      if (mode === MAX_MODE && !out.fallback) { ownWords(turn, out, rb); return; }
      const opts = shuffle(rng, turn.replies);
      const btns = opts.map((r) => h('button.opt.sit-reply', { type: 'button', onclick: (e) => { const b = e.currentTarget; b.disabled = true; if (r.q === 'bad') b.classList.add('is-wrong'); judge(turn, out, r, withName(r.fi, name), btns); } },
        sayIt(withName(r.fi, name)),
        h('span.stack', h('span.fi', withName(r.fi, name)), mode === 0 ? h('span.small.muted', withName(r.en, name)) : null)));
      act.append(h('p.kicker', 'Your reply'), h('div.opts', btns), rb);
    }

    function ownWords(turn, out, rb) {
      const input = h('textarea.answer-input.fi', { rows: 2, lang: 'fi', placeholder: 'Kirjoita vastauksesi… (your reply in Finnish)', 'aria-label': 'Your reply in Finnish' });
      const heard = h('p.small.muted', { 'aria-live': 'polite' });
      const send = h('button.btn.btn--primary', { type: 'button' }, 'Send');
      const mic = canRecognise() && state.settings.canSpeak ? h('button.btn', { type: 'button', html: iconSvg('mic', 18) }, h('span', 'Speak')) : null;
      if (mic) {
        mic.addEventListener('click', async () => {
          mic.disabled = true;
          heard.textContent = 'Kuuntelen… (listening)';
          const r = await recognise({ maxMs: 9000, onInterim: (x) => { heard.textContent = x; } }).promise;
          mic.disabled = false;
          if (r.error) { heard.textContent = micError(r.error); return; }
          input.value = r.alternatives[0].transcript;
          heard.textContent = 'Heard this. Fix it if needed, then send.';
        });
      }
      const go = () => {
        const text = input.value.trim();
        if (!text) { input.focus(); return; }
        const g = gradeFree({ ...turn, replies: turn.replies.map((r) => ({ ...r, fi: withName(r.fi, name) })) }, text);
        judge(turn, out, { ...g.match, q: g.q, issue: g.issue, why: g.why, free: true, keys: g.keys }, text, null, () => { input.value = ''; });
      };
      send.addEventListener('click', go);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } });
      const fallback = h('button.btn.btn--ghost.btn--small', { type: 'button', onclick: () => { out.assisted = true; out.fallback = true; replies(turn, out); } }, 'Show options');
      act.append(h('p.kicker', 'Your reply, in your own words'), input,
        h('div.row.row--split', finnishKeys(input), h('div.row', mic, send)), heard,
        h('div.row.row--wrap', fallback, h('span.tiny.muted', 'Say what is needed; it does not have to match a model answer.')), rb);
      setTimeout(() => input.focus(), 50);
    }

    function judge(turn, out, r, saidText, btns, resetInput = null) {
      out.tries += 1;
      if (out.q === null) { out.q = r.q; out.issue = r.issue || null; }
      me(saidText);
      const best = turn.replies.find((x) => x.q === 'best');
      if (r.q === 'bad') {
        sound('wrong');
        // A written wrong reply has its own reaction; an own-words reply that missed gets the other person's repair.
        const react = r.react
          ? { fi: r.react, en: r.reactEn }
          : { fi: te ? 'Anteeksi, en ihan ymmärtänyt. Voisitteko sanoa uudelleen?' : 'Sori, en ihan tajunnut. Voisitko sanoa uudestaan?', en: 'Sorry, I didn’t quite get that. Could you say it again?' };
        them(withName(react.fi, name), react.en);
        sayPartner(react.fi);
        coach('bad', 'That didn’t work this time.', h('p', r.why),
          r.keys && r.keys.length ? h('p.small', 'Heard: ', r.keys.map((k) => h(`span.ws.ws--${k.ok ? 'ok' : 'missed'}`, k.word))) : null);
        foot.append(h('div.row.row--end', h('button.btn.btn--primary', { type: 'button', onclick: () => { clear(foot); foot.className = 'pfoot'; if (resetInput) resetInput(); if (btns) btns.forEach((b) => { if (!b.disabled) b.focus(); }); } }, 'Try again')));
        return;
      }
      if (!out.done) outcomes.push(out);
      out.done = true;
      clear(act);
      const next = () => turnAt(r.next || best.next);
      if (r.q === 'best') {
        sound('right');
        const alt = r.free && r.fi && r.fi !== saidText ? h('p.small', 'Also natural: ', h('span.fi', withName(r.fi, name)), sayIt(withName(r.fi, name))) : null;
        coach('good', out.tries === 1 ? pickPraise(rng) : 'Now it works.', r.why ? h('p', r.why) : null, alt);
      } else {
        sound('right');
        coach('ok', `Understood, but… ${ISSUES[r.issue] ? `(${ISSUES[r.issue].toLowerCase()})` : ''}`, h('p', r.why),
          h('p.small', 'A better way: ', h('b.fi', withName(best.fi, name)), sayIt(withName(best.fi, name))));
      }
      foot.append(h('div.row.row--end', h('button.btn.btn--primary', { type: 'button', onclick: next }, 'Continue')));
      const cont = foot.querySelector('.btn--primary');
      if (cont) cont.focus();
    }

    function finish() {
      const t = now();
      const res = applyRun(state, sit, outcomes, mode, t);
      addXp(state, res.xp, t);
      save();
      emitChange();
      if (res.score >= 0.85) { confetti(o.el); sound('done'); }
      setScreenContext({ screen: 'situation', fi: sit.fi, en: sit.goal });
      const issueText = Object.entries(res.issues).map(([k, n]) => `${ISSUES[k] || k}: ${n}`).join(' · ');
      const modeNote = res.modeAfter > res.modeBefore
        ? `Next time: “${MODES[res.modeAfter].label}”. You are ready for less help.`
        : res.modeAfter < res.modeBefore ? `Next time: “${MODES[res.modeAfter].label}”, with a little more support.` : `Next time: “${MODES[res.modeAfter].label}” again.`;
      clear(body);
      body.append(h('div.ex.stack-l',
        h('div.row.result-head', h('div.stack.center-col', ring(res.score, pct(res.score), { size: 84 }), starRow(starsFor(res.score), 22)), h('div.stack',
          h('h2', res.score >= 0.85 ? 'Hienoa! The conversation worked.' : res.score >= 0.6 ? 'Hyvä! You got it done.' : 'You got through it. Let’s try again soon.'),
          h('p.small.muted', `+${res.xp} XP · ${res.firstBest} of ${res.turns} replies natural on the first try${res.repairs ? ` · asked to repeat ${res.repairs}×` : ''}`))),
        h('ul.skill-list',
          h('li', h('span.skill-name', 'Understood'), bar(res.understood, cls(res.understood)), h('span.tiny.muted', pct(res.understood))),
          h('li', h('span.skill-name', 'Right for the situation'), bar(res.appropriate, cls(res.appropriate)), h('span.tiny.muted', pct(res.appropriate))),
          h('li', h('span.skill-name', 'Clear and complete'), bar(res.clear, cls(res.clear)), h('span.tiny.muted', pct(res.clear)))),
        issueText ? h('p.small', h('b', 'To work on: '), issueText) : null,
        h('p.note', `${modeNote} Replay ${relDay(res.nextInDays)}.`),
        h('section.stack', h('h3', 'How Finns communicate here'), h('ul.tips', sit.tips.map((x) => h('li', md(x))))),
        h('section.stack', h('h3', 'Phrases to keep'), h('ul.phrases', sit.phrases.map((p) => h('li', sayIt(p.fi), h('div', h('b.fi', p.fi), h('span.small.muted', p.en))))))));
      clear(foot);
      foot.className = 'pfoot';
      foot.append(h('div.row.row--wrap.row--end',
        h('button.btn.btn--ghost', { type: 'button', onclick: () => {
          prefillTutor(`Let’s role-play a situation from life in Finland. ${sit.setting} You are ${sit.partner.role} (${sit.partner.fi}) and you use “${te ? 'te' : 'sinä'}”. My goal: ${sit.goal} Speak Finnish at my level, one short line at a time, and wait for my answer. When we finish, tell me what worked and one thing to say more naturally. Start now, in Finnish.`);
          close();
          location.hash = '#/norppa';
        } }, h('span', { html: iconSvg('chat', 18) }), 'Role-play freely with Norppa'),
        h('button.btn', { type: 'button', onclick: () => intro(res.modeAfter) }, 'Play again'),
        h('button.btn.btn--primary', { type: 'button', onclick: close }, 'Done')));
    }

    turnAt(sit.start);
  }

  intro();
}

const cls = (x) => (x >= 0.8 ? 'bar--high' : x >= 0.5 ? 'bar--mid' : 'bar--low');
const PRAISE = ['Luontevaa! (Natural)', 'Hyvin sanottu! (Well said)', 'Juuri noin! (Just like that)', 'Hienoa! (Great)'];
const pickPraise = (rng) => PRAISE[Math.floor(rng() * PRAISE.length)];
