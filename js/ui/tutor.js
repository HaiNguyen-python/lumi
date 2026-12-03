/** Norppa, the AI tutor: a chat page (grammar questions, role-play, "check my Finnish") and YKI feedback cards. */
import { h, md } from '../lib/dom.js';
import { iconSvg, norppaSvg } from '../lib/icons.js';
import { speak, supported as canSpeakAloud } from '../lib/speech.js';
import { store, save } from '../store.js';
import { now } from '../app.js';
import { units, ykiTasks } from '../catalog.js';
import { account } from '../account.js';
import { askTutor, LEVELS } from '../tutor.js';
import { tutorProfile, screenContext } from '../tutor-profile.js';
import { finnishKeys } from './common.js';

/** Quick starts. Role-plays use made-up details (the tutor never asks for real personal data). */
export const STARTERS = [
  { label: 'Explain the partitive', text: 'When do I use the partitive (kahvia, omenoita)? Explain it simply.' },
  { label: 'Practise at the shop', text: 'Let’s role-play: you are the cashier at a K-Market and I am a customer. Start in Finnish.' },
  { label: 'Practise at the doctor', text: 'Let’s role-play a phone call to the health centre (terveysasema) to book an appointment. You are the nurse. Start in Finnish.' },
  { label: 'Check my Finnish', text: 'Check my Finnish: ' },
  { label: 'YKI speaking tips', text: 'How do I prepare for the YKI speaking part at my level? Give me one task to practise now.' },
  { label: 'Puhekieli', text: 'What is the difference between “minä olen” and “mä oon”? When do people use each?' },
];

// The conversation lives in memory only (it is not saved on the device or in the cloud).
const chat = { messages: [], busy: false, ctrl: null, remaining: null };
export const resetChat = () => { if (chat.ctrl) chat.ctrl.abort(); chat.messages = []; chat.busy = false; chat.remaining = null; };

// A message prepared elsewhere (a situation's "role-play freely"), put into the box for the learner to send.
let pending = '';
export function prefillTutor(text) { pending = String(text || ''); }

const profileNow = () => tutorProfile(store.state, { units: units(), ykiTasks: ykiTasks(), now: now() });

function signInCard() {
  return h('section.card.stack.center-col',
    h('div.guide-pic', { html: norppaSvg('happy', 96) }),
    h('h2', 'Talk to Norppa'),
    h('p.muted', 'Norppa is an AI tutor for Finnish: ask about grammar, practise conversations for real situations, or get your Finnish checked. Sign in with your HaiEduTech account to start (the same account as haiedutech.com and the Programming Lab).'),
    h('a.btn.btn--primary', { href: '#/settings' }, 'Sign in'));
}

export function tutorPage(el) {
  if (!account()) { el.replaceChildren(h('div.page.stack-l', h('h1', 'Ask Norppa', h('span.fi-sub', 'Kysy Norpalta')), signInCard())); return; }
  const s = store.state.settings;
  const level = LEVELS.some((l) => l.id === s.tutorLevel) ? s.tutorLevel : 'hint';
  const log = h('div.chat-log', { 'aria-live': 'polite' });
  const input = h('textarea.answer-input.chat-input.fi', { rows: 3, lang: 'fi', placeholder: 'Kirjoita kysymys… (Finnish or English)', 'aria-label': 'Your message to Norppa' });
  if (pending) { input.value = pending; pending = ''; }
  const sendBtn = h('button.btn.btn--primary', { type: 'button' }, 'Send');
  const note = h('p.tiny.muted', { 'aria-live': 'polite' });

  const bubble = (m) => h(`div.msg.msg--${m.role}`,
    m.role === 'assistant' ? h('div.msg-pic', { html: norppaSvg('happy', 36) }) : null,
    h('div.msg-body', m.role === 'assistant' ? md(m.content) : h('p', m.content),
      m.role === 'assistant' && canSpeakAloud() && m.content ? h('button.btn.btn--ghost.btn--small', { type: 'button', 'aria-label': 'Read aloud', onclick: () => speak(finnishOnly(m.content)) }, h('span', { html: iconSvg('speaker', 16) })) : null));
  const paint = () => {
    log.replaceChildren(...(chat.messages.length ? chat.messages.map(bubble) : [h('div.guide', h('div.guide-pic', { html: norppaSvg('happy', 64) }), h('div.bubble', 'Hei! Minä olen Norppa. Ask me anything about Finnish, or pick a start below.'))]));
    log.scrollTop = log.scrollHeight;
    sendBtn.disabled = chat.busy;
    note.textContent = chat.remaining !== null ? `${chat.remaining} Norppa messages left today.` : '';
  };

  const send = async (text) => {
    const t = String(text || '').trim();
    if (!t || chat.busy) return;
    chat.messages = chat.messages.filter((m) => m.role !== 'error');
    chat.messages.push({ role: 'user', content: t });
    const reply = { role: 'assistant', content: '' };
    chat.messages.push(reply);
    chat.busy = true;
    chat.ctrl = new AbortController();
    input.value = '';
    paint();
    const live = log.lastElementChild.querySelector('.msg-body');
    try {
      const history = chat.messages.slice(0, -1).slice(-20);
      const r = await askTutor({ mode: 'chat', level, messages: history, profile: profileNow() }, {
        signal: chat.ctrl.signal,
        onText: (_c, all) => { reply.content = all; if (live && live.isConnected) { live.replaceChildren(md(all)); log.scrollTop = log.scrollHeight; } },
      });
      reply.content = r.text;
      chat.remaining = r.remaining;
    } catch (e) {
      chat.messages.pop();
      chat.messages.pop();
      input.value = t;
      if (e.name !== 'AbortError') chat.messages.push({ role: 'error', content: e.message });
    } finally {
      chat.busy = false;
      chat.ctrl = null;
      if (el.isConnected) paint();
    }
  };
  sendBtn.addEventListener('click', () => send(input.value));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(input.value); } });

  el.replaceChildren(h('div.page.stack-l',
    h('div.row.row--split', h('h1', 'Ask Norppa', h('span.fi-sub', 'Kysy Norpalta')),
      chat.messages.length ? h('button.btn.btn--ghost', { type: 'button', onclick: () => { resetChat(); tutorPage(el); } }, 'New chat') : null),
    h('section.card.stack',
      h('div.choices', { role: 'group', 'aria-label': 'How much help' }, LEVELS.map((l) => h(`button.choice${l.id === level ? '.is-on' : ''}`, { type: 'button', 'aria-pressed': String(l.id === level), title: l.note, onclick: () => { s.tutorLevel = l.id; save(); tutorPage(el); } }, l.label))),
      h('p.tiny.muted', LEVELS.find((l) => l.id === level).note)),
    h('section.card.stack.chat', log,
      h('div.chips', recentChip(send), STARTERS.map((st) => h('button.chip', { type: 'button', onclick: () => { if (/: $/.test(st.text)) { input.value = st.text; input.focus(); } else send(st.text); } }, st.label))),
      input, h('div.row.row--split', finnishKeys(input), h('div.row', note, sendBtn))),
    h('p.tiny.muted', 'Norppa is an AI and can make mistakes; check important things (Kela, Migri, YKI rules) on the official sites. The chat is not saved. Norppa is told your goal, level and weak skills, never your name or email.')));
  paint();
}

/** A start about what the learner saw last (a lesson sentence or a YKI task). */
function recentChip(send) {
  const c = screenContext();
  if (!c.fi) return null;
  const short = c.fi.length > 38 ? `${c.fi.slice(0, 36)}…` : c.fi;
  const text = c.screen === 'lesson'
    ? `Explain this sentence word by word, and the grammar in it: "${c.fi}"${c.en ? ` (${c.en})` : ''}`
    : c.screen === 'situation'
    ? `In a conversation in Finland someone said: "${c.fi}"${c.en ? ` (${c.en})` : ''}. Explain it simply, and show me two natural ways to answer.`
    : `Help me with this YKI task (do not write my answer for me): "${c.fi}"${c.en ? ` (${c.en})` : ''}`;
  return h('button.chip.chip--recent', { type: 'button', title: c.fi, onclick: () => send(text) }, `Explain: ${short}`);
}

/** The Finnish lines of a reply, for reading aloud (skips English explanations where it can). */
export function finnishOnly(text) {
  const lines = String(text).replace(/\*\*|\*|`/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
  const fi = lines.filter((l) => /[äöå]/i.test(l) || /\b(minä|sinä|hän|olen|olet|on|ja|ei|kiitos|hei|moi|haluan|voinko|onko)\b/i.test(l));
  return (fi.length ? fi : lines).join('\n').replace(/\[[^\]]*\]/g, '');
}

/**
 * "Get Norppa's feedback" for a YKI writing or speaking answer. Returns an element to put under the automatic checks.
 * getAnswer() returns the text (writing) or the speech transcript (speaking).
 */
export function feedbackCard(task, getAnswer) {
  const out = h('div.stack');
  const btn = h('button.btn', { type: 'button', html: iconSvg('chat', 18) }, h('span', 'Get Norppa’s feedback'));
  const card = h('section.card.stack.norppa-feedback', h('h3', 'Norppa’s feedback', h('span.tag', 'AI')), out, btn);
  if (!account()) {
    btn.replaceWith(h('p.small.muted', 'Sign in with your HaiEduTech account (Settings) to get Norppa’s feedback on your answer.'));
    return card;
  }
  btn.addEventListener('click', async () => {
    const answer = String(getAnswer() || '').trim();
    if (!answer) { out.replaceChildren(h('p.note', 'There is no answer to check yet.')); return; }
    btn.disabled = true;
    out.replaceChildren(h('p.small.muted', 'Norppa is reading your answer…'));
    try {
      await askTutor({ mode: 'feedback', task: { level: task.level, skill: task.skill, instruction: task.instruction, instructionEn: task.instructionEn, answer, minWords: task.minWords, maxWords: task.maxWords } }, {
        onText: (_c, all) => out.replaceChildren(md(all)),
      });
      btn.remove();
      out.append(h('p.tiny.muted', 'AI practice feedback, not an official YKI rating.'));
    } catch (e) {
      out.replaceChildren(h('p.note', e.message));
      btn.disabled = false;
    }
  });
  return card;
}
