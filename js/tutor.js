/**
 * Talking to Norppa, the AI tutor (the finnlab-tutor server function). Replies stream back as server-sent events:
 * data: {"t": "..."} for text, then data: {"done": true, "remaining": n} or data: {"error": "..."}.
 * Needs a HaiEduTech account; the Claude API key stays on the server.
 */
import { DB, TUTOR_URL } from './config.js';
import { accessToken } from './account.js';

export const LEVELS = [
  { id: 'hint', label: 'Hints', note: 'Norppa gives a hint or a question; you find the Finnish.' },
  { id: 'guided', label: 'Steps', note: 'Small steps and a similar example; you write the final Finnish.' },
  { id: 'full', label: 'Full answers', note: 'The correct Finnish with a short explanation.' },
];

const ERRORS = {
  signin: 'Sign in with your HaiEduTech account (Settings) to talk to Norppa.',
  limit: 'You have used today’s Norppa messages. They come back tomorrow.',
  busy: 'Norppa is very busy today. Please try again tomorrow.',
  not_configured: 'Norppa is not switched on yet on the server. Your lessons work as usual.',
  origin: 'Norppa only answers on the Lumi site (lumi.haiedutech.com).',
  too_large: 'That message is too long. Make it shorter.',
  messages: 'Write a question first.',
  task: 'Write your answer first.',
  network: 'Could not reach Norppa. Check your connection (or the tutor is not switched on yet).',
  model: 'Norppa could not answer just now. Try again in a moment.',
};
export const tutorError = (code) => ERRORS[code] || ERRORS.model;

/** Parse server-sent event text into events; returns { events, rest } with any unfinished line kept in rest. */
export function parseSse(buf) {
  const events = [];
  let rest = buf;
  let nl;
  while ((nl = rest.indexOf('\n')) >= 0) {
    const line = rest.slice(0, nl).trim();
    rest = rest.slice(nl + 1);
    if (!line.startsWith('data:')) continue;
    try { events.push(JSON.parse(line.slice(5))); } catch { /* not JSON: skip */ }
  }
  return { events, rest };
}

/**
 * Ask Norppa. body: { mode: 'chat', messages, level, profile } or { mode: 'feedback', task }.
 * onText(chunk) gets the reply as it arrives. Resolves { text, remaining }; rejects with an Error whose message is
 * learner-facing and whose `code` is the server's error code.
 */
export async function askTutor(body, { onText = () => {}, signal } = {}) {
  const fail = (code) => Object.assign(new Error(tutorError(code)), { code });
  const tk = await accessToken().catch(() => null);
  if (!tk) throw fail('signin');
  let res;
  try {
    res = await fetch(TUTOR_URL, {
      method: 'POST', signal,
      headers: { apikey: DB.key, Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (e) {
    if (e && e.name === 'AbortError') throw e;
    throw fail('network');
  }
  if (!res.ok || !res.body) {
    const j = await res.json().catch(() => ({}));
    throw fail(j.error || (res.status === 404 ? 'not_configured' : res.status === 401 ? 'signin' : 'model'));
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  let text = '';
  let remaining = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const parsed = parseSse(buf + value);
    buf = parsed.rest;
    for (const ev of parsed.events) {
      if (typeof ev.t === 'string') { text += ev.t; onText(ev.t, text); }
      if (ev.error) throw fail(ev.error);
      if (ev.done) remaining = ev.remaining ?? null;
    }
  }
  if (!text) throw fail('model');
  return { text, remaining };
}
