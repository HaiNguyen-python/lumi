/** The account panel: sign in, create a HaiEduTech account, forgot password, sync status, sign out, delete cloud data. */
import { h } from '../lib/dom.js';
import { account, signIn, signUp, requestPasswordReset, signOut, updatePassword, deleteCloudData, checkCloud, pushProgress, syncStatus, onAccountChange } from '../account.js';
import { ask, toast } from './common.js';
import { resetChat } from './tutor.js';

const STATUS = {
  ok: 'Your progress is saved to your account.',
  offline: 'Offline: your progress is saved on this device and goes to your account when you are back online.',
  'not-ready': 'Cloud saving is not switched on yet on the server. Your progress is safe on this device.',
};

/** The sign-in form. onSignedIn() runs after a successful sign-in and the first cloud check. */
export function signInForm({ onSignedIn = () => {}, compact = false } = {}) {
  let mode = 'in'; // in | up | reset
  const box = h('div.stack');
  const msg = h('p.small', { 'aria-live': 'polite' });
  const email = h('input.answer-input', { type: 'email', autocomplete: 'email', placeholder: 'Email', 'aria-label': 'Email' });
  const pass = h('input.answer-input', { type: 'password', autocomplete: 'current-password', placeholder: 'Password (at least 8 characters)', 'aria-label': 'Password', minlength: 8 });

  const draw = () => {
    pass.autocomplete = mode === 'up' ? 'new-password' : 'current-password';
    const submit = h('button.btn.btn--primary', { type: 'submit' }, mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send the link');
    const form = h('form.stack', { onsubmit: (e) => { e.preventDefault(); go(submit); } },
      email, mode === 'reset' ? null : pass, h('div.row.row--wrap', submit,
        mode !== 'in' ? h('button.btn.btn--ghost', { type: 'button', onclick: () => { mode = 'in'; draw(); } }, 'Back to sign in') : null,
        mode === 'in' ? h('button.btn.btn--ghost', { type: 'button', onclick: () => { mode = 'up'; draw(); } }, 'Create an account') : null,
        mode === 'in' ? h('button.btn.btn--ghost', { type: 'button', onclick: () => { mode = 'reset'; draw(); } }, 'Forgot password?') : null), msg);
    box.replaceChildren(
      compact ? null : h('p.small.muted', mode === 'up'
        ? 'This makes a HaiEduTech account: the same account works on haiedutech.com and in the Programming Lab.'
        : mode === 'reset' ? 'We email you a link to choose a new password.'
          : 'Use your HaiEduTech account (the same as haiedutech.com and the Programming Lab).'),
      form);
  };

  const go = async (btn) => {
    const e = email.value.trim();
    if (!/^\S+@\S+\.\S+$/.test(e)) { msg.textContent = 'Write your email address.'; email.focus(); return; }
    if (mode !== 'reset' && pass.value.length < (mode === 'up' ? 8 : 1)) { msg.textContent = mode === 'up' ? 'Choose a password of at least 8 characters.' : 'Write your password.'; pass.focus(); return; }
    btn.disabled = true;
    msg.textContent = 'One moment…';
    try {
      if (mode === 'reset') {
        await requestPasswordReset(e);
        msg.textContent = 'If this email has an account, a link is on its way. Open it on this device.';
      } else if (mode === 'up') {
        const r = await signUp(e, pass.value);
        if (r.exists) { mode = 'in'; draw(); msg.textContent = 'There is already an account with this email. Sign in instead.'; return; }
        if (r.needsConfirm) { msg.textContent = 'Almost done: open the email we sent and click the link. Then sign in here with your email and password.'; mode = 'in'; draw(); return; }
        await afterSignIn(onSignedIn);
      } else {
        await signIn(e, pass.value);
        await afterSignIn(onSignedIn);
      }
    } catch (err) {
      msg.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  };
  draw();
  return box;
}

async function afterSignIn(onSignedIn) {
  let r = 'none';
  try { r = await checkCloud(); } catch { /* sync status shows what happened */ }
  toast(r === 'cloud' ? 'Signed in. Your progress from your account is here.' : 'Signed in.', 'check');
  onSignedIn(r);
}

/** The whole account section for Settings. */
export function accountSection() {
  const sec = h('section.card.stack');
  const draw = () => {
    const a = account();
    if (!a) {
      sec.replaceChildren(h('h2', 'Account and sync'),
        h('p.small.muted', 'Optional. With an account your progress is saved and follows you to other devices, and you can talk to Norppa, the AI tutor.'),
        signInForm());
      return;
    }
    const status = syncStatus();
    const pass = h('input.answer-input', { type: 'password', autocomplete: 'new-password', placeholder: 'New password (at least 8 characters)', 'aria-label': 'New password' });
    sec.replaceChildren(h('h2', 'Account and sync'),
      h('p', 'Signed in as ', h('b', a.email)),
      h('p.small.muted', STATUS[status] || (a.lastPush ? `Last saved to your account: ${new Date(a.lastPush).toLocaleString()}.` : 'Your progress will be saved to your account.')),
      h('div.row.row--wrap',
        h('button.btn', { type: 'button', onclick: async (e) => { e.target.disabled = true; try { const r = await pushProgress(); toast(r === 'cloud' ? 'Newer progress from another device was brought here.' : 'Saved to your account.', 'check'); } catch (err) { toast(err.message, 'x'); } draw(); } }, 'Save now'),
        h('button.btn.btn--ghost', { type: 'button', onclick: async () => { resetChat(); await signOut(); toast('Signed out. Your progress stays on this device.', 'check'); } }, 'Sign out')),
      h('details', h('summary.small', 'Change password'),
        h('div.row.row--wrap', pass, h('button.btn', { type: 'button', onclick: async () => {
          if (pass.value.length < 8) { toast('At least 8 characters.', 'x'); return; }
          try { await updatePassword(pass.value); pass.value = ''; toast('Your password was changed.', 'check'); } catch (err) { toast(err.message, 'x'); }
        } }, 'Change'))),
      h('details', h('summary.small', 'Delete my Lumi data from the cloud'),
        h('p.small.muted', 'Deletes the saved progress and the tutor usage of this app from your account. Your HaiEduTech account and the progress on this device stay. To delete the whole account, use haiedutech.com.'),
        h('button.btn.btn--danger', { type: 'button', onclick: async () => {
          const ok = await ask({ title: 'Delete your cloud data?', text: 'Your Lumi progress in your account is deleted. This device keeps its copy.', buttons: [{ label: 'Cancel', value: false, primary: true }, { label: 'Delete', value: true, danger: true }] });
          if (!ok) return;
          try { await deleteCloudData(); await signOut({ skipPush: true }); toast('Deleted, and signed out.', 'check'); } catch (err) { toast(err.message, 'x'); }
        } }, 'Delete cloud data')));
  };
  draw();
  const off = onAccountChange(() => { if (!sec.isConnected) { off(); return; } if (!sec.contains(document.activeElement)) draw(); });
  return sec;
}
