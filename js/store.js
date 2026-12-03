/** Saving and loading the learner's state (localStorage, on this device only). */
import { newState, repairState } from './engine/state.js';

export const KEY = 'afl.state';
export const store = { state: null };

// Runs after every save (cloud sync listens here, see js/account.js).
const saved = new Set();
export const onSaved = (fn) => { saved.add(fn); return () => saved.delete(fn); };

const ls = () => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };

export function load() {
  const s = ls();
  let raw = null;
  try { raw = s ? JSON.parse(s.getItem(KEY) || 'null') : null; } catch { raw = null; }
  store.state = raw ? repairState(raw) : null;
  return store.state;
}

export function save() {
  const s = ls();
  if (!s || !store.state) return;
  if (store.state.decisions.length > 300) store.state.decisions = store.state.decisions.slice(-300);
  try { s.setItem(KEY, JSON.stringify(store.state)); } catch { /* storage full or blocked */ }
  for (const fn of [...saved]) { try { fn(); } catch { /* a listener must never break saving */ } }
}

/** Replace the whole state (progress brought from the cloud) without telling the save listeners. */
export function replaceState(next) {
  store.state = repairState(next);
  const s = ls();
  try { if (s) s.setItem(KEY, JSON.stringify(store.state)); } catch { /* blocked */ }
  return store.state;
}

export function start(profile) {
  store.state = newState(profile);
  save();
  return store.state;
}

export function reset() {
  const s = ls();
  if (s) s.removeItem(KEY);
  store.state = null;
}

/** Everything the app stores, as a JSON file the learner can keep or move to another device. */
export function exportJson() {
  return JSON.stringify({ app: 'lumi', exported: new Date().toISOString(), state: store.state }, null, 2);
}

export function importJson(text) {
  const data = JSON.parse(text);
  if (!data || !['lumi', 'adaptive-finnish-lab'].includes(data.app) || !data.state) throw new Error('This is not a Lumi file.');
  store.state = repairState(data.state);
  save();
  return store.state;
}
