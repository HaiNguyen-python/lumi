/** Shared app services: the clock (with the testing offset), look and feel, and change notifications. */
import { store } from './store.js';
import { syncScenery } from './ui/scenery.js';
import { configureSpeech } from './lib/speech.js';
import { setEffects } from './lib/effects.js';

const DAY = 86400000;

/** The app's clock. Settings has a testing tool that moves it forward, to try memory checks without waiting. */
export const now = () => Date.now() + ((store.state && store.state.settings.clockOffset) || 0) * DAY;

const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const emitChange = () => { for (const fn of [...listeners]) fn(); };

export function applyLook() {
  const s = store.state ? store.state.settings : null;
  const root = document.documentElement;
  let theme = s ? s.theme : 'night';
  if (theme === 'auto') theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'day' : 'night';
  root.dataset.theme = theme;
  syncScenery(theme);
  root.dataset.size = s ? s.textSize : 'm';
  root.dataset.motion = s && s.reduceMotion ? 'reduce' : 'full';
  if (s) {
    configureSpeech({ voice: s.voice, rate: s.rate, slowRate: s.slowRate, allowOther: !!s.allowOtherVoice });
    setEffects({ sound: s.sound, motion: !s.reduceMotion });
  }
}
