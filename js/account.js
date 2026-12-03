/**
 * HaiEduTech accounts (Supabase Auth, email and password) and a cloud copy of the learner's progress, built the same
 * way as Adaptive Programming Lab (haicodelab js/account.js), for one learner per device.
 *
 * Accounts are optional: the app works fully without one. With an account, progress is saved to `finnlab_progress`
 * (one row per account, only that account can read or change it), so the learner can continue on another device.
 * Norppa, the AI tutor, also needs an account (it runs on a server function, see js/tutor.js).
 *
 * Safe saving: every device remembers which cloud copy its progress is based on (that copy's `updated_at`, the
 * "base"). A save only goes through while the cloud copy is still that base, so a device left open can never write
 * older progress over what was learned on another device. When the cloud copy changed elsewhere, the copy with more
 * learning is kept (js/progress-merge.js).
 */
import { DB, APP } from './config.js';
import { store, onSaved, replaceState } from './store.js';
import { emitChange } from './app.js';
import { chooseProgress } from './progress-merge.js';

const SESSION_KEY = 'afl.account';
const BASE_KEY = 'afl.cloudBase';
export const PUSH_DELAY = 6000;

const ls = () => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };
const read = (k) => { try { return JSON.parse((ls() && ls().getItem(k)) || 'null'); } catch { return null; } };
const write = (k, v) => { const s = ls(); try { if (!s) return; if (v === null) s.removeItem(k); else s.setItem(k, JSON.stringify(v)); } catch { /* blocked */ } };

const listeners = new Set();
export function onAccountChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function changed() { for (const fn of [...listeners]) { try { fn(); } catch { /* ignore */ } } }

const loadSession = () => read(SESSION_KEY);
const keep = (s) => write(SESSION_KEY, s);
const fromAuth = (j, old = {}) => ({
  access: j.access_token, refresh: j.refresh_token, expires: Date.now() + (j.expires_in || 3600) * 1000,
  email: (j.user && j.user.email) || old.email, userId: (j.user && j.user.id) || old.userId, lastPush: old.lastPush || 0,
});

/** The signed-in account ({ email, userId, lastPush }) or null. */
export function account() {
  const s = loadSession();
  return s ? { email: s.email, userId: s.userId, lastPush: s.lastPush || 0 } : null;
}

/** Cloud status for the Settings page: 'off' (signed out), 'ok', 'offline' or 'not-ready' (backend not deployed yet). */
let cloudStatus = 'off';
export const syncStatus = () => (account() ? cloudStatus : 'off');
function setStatus(s) { if (s !== cloudStatus) { cloudStatus = s; changed(); } }

const networkError = () => Object.assign(new Error('Could not reach the server. Check your connection and try again.'), { network: true });

async function auth(path, body, { method = 'POST', token = null } = {}) {
  let res;
  try {
    res = await fetch(`${DB.url}/auth/v1/${path}`, {
      method, headers: { apikey: DB.key, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body),
    });
  } catch { throw networkError(); }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = j.error_code || (typeof j.code === 'string' ? j.code : '') || '';
    throw Object.assign(new Error(friendly(j.msg || j.error_description || j.message || `HTTP ${res.status}`, code, res.status)), { status: res.status, code });
  }
  return j;
}

/** Plain-language text for what Supabase Auth reports (the same wording as the Programming Lab). */
const BY_CODE = {
  invalid_credentials: 'The email or password is not right. If you made your HaiEduTech account with Google, set a password first on haiedutech.com (or use "Forgot password" here).',
  email_not_confirmed: 'Confirm your email first: open the email we sent and click the link. Then sign in here.',
  user_already_exists: 'There is already an account with this email. Sign in instead.',
  email_exists: 'There is already an account with this email. Sign in instead.',
  over_email_send_rate_limit: 'We cannot send more emails right now. Wait a little and try again.',
  over_request_rate_limit: 'Too many tries just now. Wait a few minutes and try again.',
  email_address_invalid: 'This email address does not look right. Check it for typos.',
  weak_password: 'Choose a stronger password: at least 8 characters, and not a common one.',
  signup_disabled: 'New accounts are switched off right now. Please come back later.',
  validation_failed: 'Please check your email address and password.',
  session_not_found: 'Your sign-in ended. Sign in again.',
  refresh_token_not_found: 'Your sign-in ended. Sign in again.',
};

export function friendly(msg, code = '', status = 0) {
  if (code && BY_CODE[code]) return BY_CODE[code];
  if (/invalid login/i.test(msg)) return BY_CODE.invalid_credentials;
  if (/not confirmed/i.test(msg)) return BY_CODE.email_not_confirmed;
  if (/already (registered|exists)/i.test(msg)) return BY_CODE.user_already_exists;
  if (/rate limit/i.test(msg)) return /email/i.test(msg) ? BY_CODE.over_email_send_rate_limit : BY_CODE.over_request_rate_limit;
  if (/password/i.test(msg) && /characters|weak|short/i.test(msg)) return BY_CODE.weak_password;
  if (/email/i.test(msg) && /invalid/i.test(msg)) return BY_CODE.email_address_invalid;
  if (status >= 500) return 'Something went wrong on our side. Try again in a few minutes.';
  return msg;
}

/** A fresh access token, refreshed when needed (one refresh at a time: refresh tokens are single-use). Null when signed out. */
let refreshing = null;
export async function accessToken() {
  let s = loadSession();
  if (!s) return null;
  if (Date.now() > s.expires - 60000) {
    if (!refreshing) {
      const old = s;
      refreshing = (async () => {
        try {
          const next = fromAuth(await auth('token?grant_type=refresh_token', { refresh_token: old.refresh }), old);
          keep(next);
          return next;
        } catch (e) {
          if (e.status === 400 || e.status === 401) { keep(null); write(BASE_KEY, null); changed(); return null; }
          throw networkError();
        } finally { refreshing = null; }
      })();
    }
    s = await refreshing;
    if (!s) return null;
  }
  return s.access;
}

const backUrl = () => (typeof location !== 'undefined' ? encodeURIComponent(location.origin + location.pathname) : '');

/** Create a HaiEduTech account. Returns { needsConfirm }, or { exists: true } when the address already has one. */
export async function signUp(email, password) {
  const j = await auth(`signup?redirect_to=${backUrl()}`, { email, password, data: { signup_app: 'lumi' } });
  if (!j.access_token) {
    const identities = j.identities || (j.user && j.user.identities);
    if (Array.isArray(identities) && identities.length === 0) return { exists: true };
    return { needsConfirm: true };
  }
  keep(fromAuth(j));
  changed();
  return { needsConfirm: false };
}

/** Email a link to choose a new password (always looks the same, whether or not the address has an account). */
export async function requestPasswordReset(email) {
  await auth(`recover?redirect_to=${backUrl()}`, { email });
}

export async function signIn(email, password) {
  keep(fromAuth(await auth('token?grant_type=password', { email, password })));
  changed();
}

/**
 * Back from an email link (sign-up confirmation or password reset): Supabase puts the session, or an error, in the
 * #hash. Call once at start-up. Returns null (nothing to finish), { ok, recovery } or { error }.
 */
export async function finishEmailLink() {
  if (typeof location === 'undefined') return null;
  const frag = location.hash.replace(/^#\/?/, '');
  if (!/(^|&)(access_token|error_description)=/.test(frag)) return null;
  const p = new URLSearchParams(frag);
  history.replaceState(null, '', `${location.pathname}${location.search}#/settings`);
  if (p.get('error_description') || p.get('error')) return { error: 'This email link has expired or was already used. Sign in with your email and password.' };
  try {
    const token = p.get('access_token');
    const res = await fetch(`${DB.url}/auth/v1/user`, { headers: { apikey: DB.key, Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error('user');
    keep(fromAuth({ access_token: token, refresh_token: p.get('refresh_token'), expires_in: Number(p.get('expires_in')) || 3600, user: await res.json() }));
    changed();
    return { ok: true, recovery: p.get('type') === 'recovery' };
  } catch {
    return { error: 'The email link did not work. Sign in with your email and password.' };
  }
}

/** Choose a new password for the signed-in account (after the reset link). */
export async function updatePassword(password) {
  const tk = await accessToken();
  if (!tk) throw new Error('Your sign-in ended. Open the link in your email again, or sign in.');
  await auth('user', { password }, { method: 'PUT', token: tk });
}

export async function signOut({ skipPush = false } = {}) {
  const s = loadSession();
  if (s) {
    if (!skipPush) { try { await pushProgress(); } catch { /* keep the local copy anyway */ } }
    try { await fetch(`${DB.url}/auth/v1/logout`, { method: 'POST', headers: { apikey: DB.key, Authorization: `Bearer ${s.access}` } }); } catch { /* offline */ }
  }
  keep(null);
  write(BASE_KEY, null);
  cloudStatus = 'off';
  changed();
}

/** A database call as the signed-in learner. Errors carry `notReady` when the Finnish tables are not deployed yet. */
export async function api(path, { method = 'GET', body, headers = {}, keepalive = false } = {}) {
  const tk = await accessToken();
  if (!tk) throw new Error('Sign in first.');
  let res;
  try {
    res = await fetch(`${DB.url}/rest/v1/${path}`, {
      method, keepalive,
      headers: { apikey: DB.key, Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch { throw networkError(); }
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    const notReady = res.status === 404 || ['PGRST202', 'PGRST205', '42P01', '42883'].includes(j.code);
    throw Object.assign(new Error(notReady ? 'Cloud saving is not switched on yet.' : j.message || `HTTP ${res.status}`), { status: res.status, notReady });
  }
  return res.status === 204 ? null : res.json().catch(() => null);
}

// ---------------------------------------------------------------- the cloud copy of the learner's progress

const baseAt = (s) => { const b = read(BASE_KEY); return b && s && b.userId === s.userId ? b.at : null; };
const setBase = (at) => { const s = loadSession(); if (s) write(BASE_KEY, { userId: s.userId, at }); };

/** The cloud copy of this account's progress ({ state, updated_at }) or null. */
export async function pullProgress() {
  const s = loadSession();
  if (!s) return null;
  const rows = await api(`finnlab_progress?user_id=eq.${s.userId}&select=state,updated_at`);
  return rows && rows[0] ? rows[0] : null;
}

/** Write this device's progress. With `ifAt`, only while the cloud copy is still that one; false when it changed. */
async function writeCloud(s, { keepalive = false, ifAt = null } = {}) {
  const fields = { state: store.state, app_version: APP.version, updated_at: new Date().toISOString() };
  const ka = (body) => keepalive && JSON.stringify(body).length < 60000;
  let rows;
  if (ifAt) {
    rows = await api(`finnlab_progress?user_id=eq.${s.userId}&updated_at=eq.${encodeURIComponent(ifAt)}&select=updated_at`,
      { method: 'PATCH', body: fields, keepalive: ka(fields), headers: { Prefer: 'return=representation' } });
    if (!Array.isArray(rows) || !rows.length) return false;
  } else {
    const body = { user_id: s.userId, ...fields };
    rows = await api('finnlab_progress?on_conflict=user_id&select=updated_at',
      { method: 'POST', body, keepalive: ka(body), headers: { Prefer: 'resolution=merge-duplicates,return=representation' } });
  }
  setBase((Array.isArray(rows) && rows[0] && rows[0].updated_at) || fields.updated_at);
  keep({ ...loadSession(), lastPush: Date.now() });
  return true;
}

/** Take the cloud copy (progress made on another device). */
function adoptCloud(cloud) {
  replaceState({ ...cloud.state, onboarded: true });
  setBase(cloud.updated_at);
  emitChange();
}

// One cloud operation at a time, so two saves never race each other.
let chain = Promise.resolve();
function serial(fn) {
  const run = chain.then(fn, fn);
  chain = run.catch(() => {});
  return run;
}

/** Track the backend status from each cloud operation. */
async function tracked(fn) {
  try {
    const r = await fn();
    setStatus('ok');
    return r;
  } catch (e) {
    setStatus(e.notReady ? 'not-ready' : e.network ? 'offline' : cloudStatus);
    throw e;
  }
}

let forceNext = false;

/** The cloud changed since this device last synced: keep the copy with more learning. 'cloud', 'saved', 'new' or 'busy'. */
async function settle(s, { keepalive = false } = {}) {
  const cloud = await pullProgress();
  if (!cloud || !cloud.state) {
    if (!store.state || !store.state.onboarded) return 'none';
    await writeCloud(s, { keepalive });
    return 'new';
  }
  if (chooseProgress(store.state, cloud.state, Date.parse(cloud.updated_at) || 0) === 'cloud') { adoptCloud(cloud); return 'cloud'; }
  return (await writeCloud(s, { keepalive, ifAt: cloud.updated_at })) ? 'saved' : 'busy';
}

/** Save this device's progress, never over newer progress from another device. 'saved', 'new', 'cloud', 'busy' or 'none'. */
export function pushProgress({ keepalive = false } = {}) {
  return serial(() => tracked(async () => {
    const s = loadSession();
    if (!s || !store.state || !store.state.onboarded) return 'none';
    if (forceNext) { await writeCloud(s, { keepalive }); forceNext = false; return 'saved'; }
    const at = baseAt(s);
    if (at && await writeCloud(s, { keepalive, ifAt: at })) return 'saved';
    return settle(s, { keepalive });
  }));
}

/**
 * At start-up, after signing in, and when the learner comes back to the tab: look for newer progress from another
 * device. Writes nothing when the cloud copy is unchanged. 'cloud' when this device took the cloud progress.
 */
export function checkCloud() {
  return serial(() => tracked(async () => {
    const s = loadSession();
    if (!s || forceNext) return 'none';
    const at = baseAt(s);
    if (at && store.state) {
      const rows = await api(`finnlab_progress?user_id=eq.${s.userId}&select=updated_at`);
      const now = rows && rows[0] ? rows[0].updated_at : null;
      if (now && Date.parse(now) === Date.parse(at)) return 'same';
    }
    return settle(s);
  }));
}

/** The learner chose to start over on purpose: the next save replaces the (larger) cloud copy. */
export function allowCloudOverwrite() { if (loadSession()) forceNext = true; }

/** Delete everything this app stores in the cloud for the account (the HaiEduTech account itself stays). */
export async function deleteCloudData() {
  await serial(() => tracked(() => api('rpc/finnlab_delete_my_data', { method: 'POST', body: {} })));
  write(BASE_KEY, null);
  keep({ ...loadSession(), lastPush: 0 });
  changed();
}

let started = false;
/** Keep the cloud copy up to date while signed in: a few seconds after each save, and right away when the tab is hidden. */
export function startCloudSync() {
  if (started) return;
  started = true;
  let t = null;
  let dirty = false;
  const push = (opts) => {
    clearTimeout(t);
    t = null;
    dirty = false;
    pushProgress(opts).then((r) => { if (r === 'busy') dirty = true; }, () => { dirty = true; });
  };
  onSaved(() => {
    if (!loadSession()) return;
    dirty = true;
    clearTimeout(t);
    t = setTimeout(() => push(), PUSH_DELAY);
  });
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!loadSession()) return;
      if (document.visibilityState === 'hidden') { if (dirty) push({ keepalive: true }); } else checkCloud().catch(() => {});
    });
  }
  if (loadSession()) checkCloud().catch(() => {});
}
