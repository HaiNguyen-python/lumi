/** Start-up, navigation and the frame around every page. */
import { h } from './lib/dom.js';
import { iconSvg } from './lib/icons.js';
import { lockupHtml } from './lib/logo.js';
import { load, store } from './store.js';
import { applyLook, onChange, now } from './app.js';
import { loadCatalog, situations } from './catalog.js';
import { isSitDue } from './engine/situations.js';
import { streak } from './engine/adapt.js';
import { learnPage, dueCount } from './ui/learn.js';
import { reviewPage } from './ui/review.js';
import { ykiPage } from './ui/yki.js';
import { speakPage } from './ui/speak.js';
import { mePage } from './ui/me.js';
import { settingsPage } from './ui/settings.js';
import { openWelcome } from './ui/welcome.js';
import { tutorPage } from './ui/tutor.js';
import { situationsPage } from './ui/situations.js';
import { finishEmailLink, startCloudSync, onAccountChange, checkCloud, account } from './account.js';
import { toast, voiceBanner } from './ui/common.js';
import { mountScenery } from './ui/scenery.js';
import { onVoices, onNoFinnishVoice, voiceStatus, loadClips, hasRecordings } from './lib/speech.js';

const ROUTES = [
  { id: 'learn', label: 'Learn', fi: 'Opi', icon: 'path', page: learnPage },
  { id: 'situations', label: 'Talk', fi: 'Tilanteet', icon: 'talk', page: situationsPage },
  { id: 'review', label: 'Memory', fi: 'Kertaa', icon: 'memory', page: reviewPage },
  { id: 'speak', label: 'Speak', fi: 'Puhu', icon: 'mic', page: speakPage },
  { id: 'yki', label: 'YKI', fi: 'Testi', icon: 'yki', page: ykiPage },
  { id: 'norppa', label: 'Norppa', fi: 'Kysy', icon: 'chat', page: tutorPage },
  { id: 'me', label: 'Me', fi: 'Minä', icon: 'user', page: mePage },
  { id: 'settings', label: 'Settings', fi: 'Asetukset', icon: 'settings', page: settingsPage },
];

const app = document.getElementById('app');

function route() {
  const [id, arg] = location.hash.replace(/^#\/?/, '').split('/');
  return { route: ROUTES.find((r) => r.id === id) || ROUTES[0], arg: arg || null };
}

function render() {
  applyLook();
  const state = store.state;
  if (!state || !state.onboarded) {
    app.replaceChildren();
    app.className = '';
    openWelcome({ onDone: () => { history.replaceState(null, '', '#/learn'); render(); } });
    return;
  }
  const { route: r, arg } = route();
  const due = dueCount();
  const sitDue = situations().filter((s) => isSitDue(state.situations[s.id], now())).length;
  const t = now();
  const main = h('main.main', { id: 'main' });
  const nav = h('nav.rail', { 'aria-label': 'Main' },
    h('a.brand', { href: '#/learn', 'aria-label': 'Lumi home', html: lockupHtml({ mark: 36, word: 26 }) }),
    ROUTES.map((x) => h(`a.rail-link.rail-link--${x.id}${x.id === r.id ? '.is-on' : ''}`, { href: `#/${x.id}`, 'aria-current': x.id === r.id ? 'page' : null, html: iconSvg(x.icon) },
      h('span', x.label), h('span.rail-fi', x.fi),
      x.id === 'review' && due ? h('span.dot', { 'aria-label': `${due} memory checks due` }, String(due)) : null,
      x.id === 'situations' && sitDue ? h('span.dot', { 'aria-label': `${sitDue} conversations to replay` }, String(sitDue)) : null)),
    h('div.rail-foot', h('span', { html: iconSvg('flame', 18) }), h('b', String(streak(state, t))), h('span.small.muted', 'day streak'),
      state.settings.clockOffset ? h('span.tag.tag--due', `clock +${state.settings.clockOffset}d`) : null));
  app.className = 'frame';
  app.replaceChildren(nav, main);
  r.page(main, arg);
  const vb = voiceBanner(render);
  if (vb) main.prepend(vb);
  main.focus({ preventScroll: true });
}

async function boot() {
  load();
  applyLook();
  mountScenery();
  await Promise.all([loadCatalog(), loadClips()]);
  // Back from an email link (account confirmation or password reset)?
  const link = await finishEmailLink().catch(() => null);
  if (link && link.error) setTimeout(() => toast(link.error, 'x'), 300);
  if (link && link.ok) {
    await checkCloud().catch(() => {});
    setTimeout(() => toast(link.recovery ? 'Signed in. Choose a new password in Settings.' : 'Your email is confirmed and you are signed in.', 'check'), 300);
  }
  startCloudSync();
  // Re-draw when the learner signs in or out (not on every sync status change).
  let signedIn = !!account();
  onAccountChange(() => { const now = !!account(); if (now !== signedIn) { signedIn = now; if (!document.querySelector('.overlay')) render(); } });
  window.addEventListener('hashchange', render);
  // Voices load late in some browsers: show or hide the "no Finnish voice" banner when they arrive.
  let vs = voiceStatus();
  onVoices(() => { const n = voiceStatus(); if (n !== vs) { vs = n; if (!document.querySelector('.overlay')) render(); } });
  let told = false;
  onNoFinnishVoice(() => { if (!told) { told = true; toast(hasRecordings() ? 'This text has no recording, and this device has no Finnish voice to read it. Settings shows how to add one.' : 'No Finnish voice on this device, so audio is off. See the steps at the top of the page or in Settings.', 'speaker'); } });
  onChange(() => { if (!document.querySelector('.overlay')) render(); });
  render();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}

boot().catch((e) => {
  console.error(e);
  app.replaceChildren(h('div.page', h('h1', 'Something went wrong'), h('p.muted', 'Please reload the page.')));
});
