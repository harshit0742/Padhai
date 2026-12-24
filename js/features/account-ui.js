/* ---------- account: sign in, create an account, the top-bar button, Settings → Your account ---------- */
import { S } from '../store.js';
import { dialog, esc, fieldError, toast } from '../ui.js';
import { MIN_PASSWORD, checkCredentials } from '../auth.js';
import { changePassword, cloudReady, currentUser, recoverPassword, signIn, signOut, signUp, takeAuthFromAddress } from './cloud.js';
import { forgetDevice, hasUnsynced, openChooser, removeAccountCopy, resumeSync, statusText, syncNow, syncState } from './sync.js';
import { forgetDrafts } from './drafts.js';
import { forgetGoogle } from './gcal.js';
import { renderWho } from '../shell.js';

const NOT_SET_UP = 'Accounts aren’t set up on this copy of Padhai yet. Everything is saved on this device.';

// Email and password boxes written out here (not with field()), so password managers can fill them
const input = ({ id, name, label, type, autocomplete, value = '', hint = '' }) => `
  <div class="field">
    <label for="${id}">${esc(label)}</label>
    <input id="${id}" name="${name}" type="${type}" autocomplete="${autocomplete}" value="${esc(value)}"${type === 'email' ? ' inputmode="email" spellcheck="false" autocapitalize="off"' : ''}>
    ${hint ? `<p class="field-hint">${esc(hint)}</p>` : ''}
    <p class="field-error" id="${id}-error" hidden></p>
  </div>`;

/** Disable the dialog's buttons while a request is out, and say what's happening. */
export const busy = (api, label) => {
  const submit = api.form.querySelector('[data-dialog=submit]');
  const idle = submit.dataset.idle ?? submit.textContent;
  submit.dataset.idle = idle;
  submit.disabled = Boolean(label);
  submit.textContent = label || idle;
  api.form.setAttribute('aria-busy', label ? 'true' : 'false');
};

const showErrors = (form, errors) => {
  for (const name of ['email', 'password']) {
    if (form.elements[name]) fieldError(form, name, errors.find(error => error.field === name)?.message ?? '');
  }
  return errors.length === 0;
};

/** The sign-in dialog. mode: 'sign-in' or 'sign-up'; switching modes reopens it with the email kept. */
export const openSignIn = ({ mode = 'sign-in', email = '' } = {}) => {
  if (!cloudReady()) {
    toast(NOT_SET_UP);
    return;
  }
  const signingUp = mode === 'sign-up';
  let done = false;
  dialog({
    title: signingUp ? 'Create your account' : 'Sign in',
    submitLabel: signingUp ? 'Create account' : 'Sign in',
    body: `
      <p class="section-note dialog-note">${signingUp ? 'An account keeps your subjects, marks and tasks the same on your phone and laptop. Everything on this device stays as it is.' : 'Sign in to open the same Padhai on your phone and laptop.'}</p>
      ${input({ id: 'account-email', name: 'email', label: 'Email', type: 'email', autocomplete: 'email', value: email })}
      ${input({ id: 'account-password', name: 'password', label: 'Password', type: 'password', autocomplete: signingUp ? 'new-password' : 'current-password', hint: signingUp ? `At least ${MIN_PASSWORD} characters.` : '' })}
      <p class="dialog-switch">${
        signingUp
          ? 'Already have an account? <button type="button" class="link-btn" id="account-switch" data-switch="sign-in">Sign in</button>'
          : 'New to Padhai accounts? <button type="button" class="link-btn" id="account-switch" data-switch="sign-up">Create an account</button>'
      }</p>
      ${signingUp ? '' : '<p class="dialog-switch"><button type="button" class="link-btn" id="forgot-password">Forgot password?</button></p>'}`,
    mount: (form, api) => {
      form.querySelector('#account-switch').addEventListener('click', event => {
        const typed = form.elements.email.value;
        api.close();
        openSignIn({ mode: event.target.dataset.switch, email: typed });
      });
      form.querySelector('#forgot-password')?.addEventListener('click', () => {
        const typed = form.elements.email.value;
        api.close();
        openForgotPassword(typed);
      });
    },
    onSubmit: (form, api) => {
      // After "Check your email", the button just closes the dialog
      if (done) return true;
      const values = { email: form.elements.email.value.trim(), password: form.elements.password.value };
      if (!showErrors(form, checkCredentials(values, mode))) return false;
      busy(api, signingUp ? 'Creating account…' : 'Signing in…');
      (signingUp ? signUp(values.email, values.password) : signIn(values.email, values.password))
        .then(result => {
          if (signingUp && result.confirm) {
            done = true;
            busy(api, '');
            api.form.querySelector('.dialog-body').innerHTML = `
              <p class="dialog-done" data-testid="check-email" tabindex="-1">Check <strong>${esc(values.email)}</strong> for a link to confirm your account. Open it on this device and you’ll come back here signed in.</p>
              <p class="field-hint">No email after a few minutes? Look in spam, or create the account again.</p>`;
            api.form.querySelector('[data-dialog=submit]').textContent = 'Got it';
            api.form.querySelector('[data-dialog=cancel]').hidden = true;
            api.form.querySelector('[data-testid=check-email]').focus();
            return;
          }
          api.close();
          toast(`Signed in as ${values.email}`);
        })
        .catch(error => {
          busy(api, '');
          api.showError(error.message);
        });
      return false;
    },
  });
};

/** Email a link to choose a new password. */
const openForgotPassword = (email = '') => {
  let done = false;
  dialog({
    title: 'Forgot password',
    submitLabel: 'Email me a link',
    body: `
      <p class="section-note dialog-note">We’ll email you a link. Open it on this device to choose a new password.</p>
      ${input({ id: 'forgot-email', name: 'email', label: 'Email', type: 'email', autocomplete: 'email', value: email })}`,
    onSubmit: (form, api) => {
      if (done) return true;
      const typed = form.elements.email.value.trim();
      const error = checkCredentials({ email: typed, password: 'x' }).find(item => item.field === 'email');
      if (!fieldError(form, 'email', error?.message ?? '')) return false;
      busy(api, 'Sending…');
      recoverPassword(typed)
        .then(() => {
          done = true;
          busy(api, '');
          api.form.querySelector('.dialog-body').innerHTML = `
            <p class="dialog-done" data-testid="check-reset-email" tabindex="-1">If there’s a Padhai account for <strong>${esc(typed)}</strong>, a link to choose a new password is on its way. Open it on this device.</p>`;
          api.form.querySelector('[data-dialog=submit]').textContent = 'Got it';
          api.form.querySelector('[data-dialog=cancel]').hidden = true;
          api.form.querySelector('[data-testid=check-reset-email]').focus();
        })
        .catch(failure => {
          busy(api, '');
          api.showError(failure.message);
        });
      return false;
    },
  });
};

export const openChangePassword = ({ title = 'Change password' } = {}) =>
  dialog({
    title,
    submitLabel: title === 'Change password' ? 'Change password' : 'Save new password',
    body: `
      ${input({ id: 'new-password', name: 'password', label: 'New password', type: 'password', autocomplete: 'new-password', hint: `At least ${MIN_PASSWORD} characters.` })}
      ${input({ id: 'new-password-again', name: 'again', label: 'Type it again', type: 'password', autocomplete: 'new-password' })}`,
    onSubmit: (form, api) => {
      const password = form.elements.password.value;
      const ok = showErrors(form, checkCredentials({ password }, 'password'));
      const same = fieldError(form, 'again', ok && password !== form.elements.again.value ? 'The two passwords are different. Type the same one twice.' : '');
      if (!ok || !same) return false;
      busy(api, 'Changing…');
      changePassword(password)
        .then(() => {
          api.close();
          toast('Password changed');
        })
        .catch(error => {
          busy(api, '');
          api.showError(error.message);
        });
      return false;
    },
  });

/** Sign out, choosing what happens to the data on this device. Unsynced changes can't be removed. */
export const openSignOut = () => {
  const unsynced = hasUnsynced();
  dialog({
    title: 'Sign out',
    submitLabel: 'Sign out',
    body: `
      <fieldset class="field">
        <legend>What should happen to the data on this device?</legend>
        <label class="choice" for="signout-keep"><input type="radio" id="signout-keep" name="after" value="keep" checked> Keep it on this device</label>
        <label class="choice${unsynced ? ' is-disabled' : ''}" for="signout-remove"><input type="radio" id="signout-remove" name="after" value="remove"${unsynced ? ' disabled' : ''}> Remove it from this device</label>
      </fieldset>
      <p class="field-hint" data-testid="signout-note">${
        unsynced
          ? 'Some changes on this device haven’t reached your account yet, so they can only stay here. To remove them, wait until the top bar says Synced (connect to the internet if you’re offline), then sign out.'
          : 'Your account keeps its copy either way, so you can sign in again on any device.'
      }</p>`,
    onSubmit: (form, api) => {
      const remove = form.elements.after.value === 'remove';
      if (remove && hasUnsynced()) {
        api.showError('Some changes haven’t reached your account yet, so Padhai won’t remove them. Keep them on this device, or sync first.');
        return false;
      }
      busy(api, 'Signing out…');
      signOut().then(() => {
        if (remove) {
          // Kept outside the save, but still this student's
          forgetDrafts();
          forgetGoogle();
        }
        forgetDevice({ removeData: remove });
        api.close();
        toast(remove ? 'Signed out and removed your data from this device. Your account still has it.' : 'Signed out. Everything stays on this device.');
      });
      return false;
    },
  });
};

/** "Remove my saved copy from the account", after a clear confirmation. */
const openRemoveCopy = () =>
  dialog({
    title: 'Remove your saved copy?',
    submitLabel: 'Remove saved copy',
    body: `<p class="section-note dialog-note">This removes the copy saved in your account. This device keeps everything, and so do your other devices, but they all stop syncing. You can save this device’s copy to your account again at any time.</p>`,
    onSubmit: (form, api) => {
      busy(api, 'Removing…');
      removeAccountCopy()
        .then(() => {
          api.close();
          // Settings skipped redrawing while the dialog was open; show the new buttons now
          window.dispatchEvent(new Event('padhai:redraw'));
          toast('Removed your saved copy from your account');
        })
        .catch(error => {
          busy(api, '');
          api.showError(error.message);
        });
      return false;
    },
  });

/** A short name for the top-bar button: the student's name, else the start of their email. */
const shortName = user => {
  const name = String(S.prefs?.name ?? '').trim() || user.email.split('@')[0] || 'Account';
  return name.length > 14 ? `${name.slice(0, 13)}…` : name;
};

/** The top bar's Sign in button, which becomes the account's name once signed in. */
export const updateAccountButton = () => {
  const button = document.getElementById('sign-in');
  if (!button) return;
  const user = currentUser();
  button.textContent = user ? shortName(user) : 'Sign in';
  button.classList.toggle('is-signed-in', Boolean(user));
  // The round initial is drawn by CSS from data-initial, so the button's text stays the name
  button.dataset.initial = user ? shortName(user).slice(0, 1).toUpperCase() : '';
  renderWho(user ? shortName(user) : String(S.prefs?.name ?? ''), Boolean(user));
  if (user) button.setAttribute('aria-label', `Your account: ${user.email}`);
  else button.removeAttribute('aria-label');
};

const syncButton = status => {
  if (status === 'ask') return '<button type="button" class="btn" id="choose-copy" data-account="choose">Choose a copy</button>';
  if (status === 'removed') return '<button type="button" class="btn" id="resume-sync" data-account="resume">Save this device’s copy to my account</button>';
  return `<button type="button" class="btn" id="sync-now" data-account="sync"${status === 'syncing' ? ' disabled' : ''}>Sync now</button>`;
};

const signedInBody = user => {
  const { status } = syncState();
  return `
    <p class="section-note account-who" data-testid="account-who">Signed in as <strong>${esc(user.email)}</strong>.</p>
    <p class="section-note sync-line${status === 'ask' || status === 'error' ? ' is-attention' : ''}" id="sync-status" role="status" data-testid="sync-status">${esc(statusText())}</p>
    <div class="tt-actions">
      ${syncButton(status)}
      <button type="button" class="btn" id="change-password" data-account="password">Change password</button>
      <button type="button" class="btn" id="sign-out" data-account="sign-out">Sign out</button>
    </div>
    <p class="section-note account-sharing">Friends see only what you choose. <a class="link-btn" href="#sharing" id="settings-sharing">Who sees what</a></p>
    ${status === 'removed' ? '' : '<p class="account-remove"><button type="button" class="link-btn danger" id="remove-copy" data-account="remove-copy">Remove my saved copy from the account</button></p>'}`;
};

/** Settings → Your account. */
export const accountSection = () => {
  const user = currentUser();
  const body = !cloudReady()
    ? `<p class="section-note" data-testid="account-not-set-up">${esc(NOT_SET_UP)}</p>`
    : user
      ? signedInBody(user)
      : `<p class="section-note">Sign in to open your subjects, marks and tasks on any phone or laptop.</p>
         <div class="tt-actions">
           <button type="button" class="btn primary" id="account-sign-in" data-account="sign-in">Sign in</button>
           <button type="button" class="btn" id="account-sign-up" data-account="sign-up">Create account</button>
         </div>`;
  return `
    <section class="settings-section" id="account" aria-labelledby="account-heading">
      <h2 class="section-label" id="account-heading" tabindex="-1">Your account</h2>
      ${body}
    </section>`;
};

/** Buttons inside Settings → Your account. */
export const bindAccount = root =>
  root.addEventListener('click', event => {
    const action = event.target.closest('[data-account]')?.dataset.account;
    if (action === 'sign-in') openSignIn();
    else if (action === 'sign-up') openSignIn({ mode: 'sign-up' });
    else if (action === 'password') openChangePassword();
    else if (action === 'sign-out') openSignOut();
    else if (action === 'sync') syncNow();
    else if (action === 'choose') openChooser();
    else if (action === 'resume') resumeSync();
    else if (action === 'remove-copy') openRemoveCopy();
  });

/**
 * Call once at start-up, before the first render: takes a session from a confirmation link,
 * wires the top-bar button and keeps it current.
 */
export const initAccount = () => {
  // At start-up, and if the link opens in a tab that already shows Padhai (only the #part changes).
  // This listener is added before the router's, so the router only ever sees #home.
  const fromAddress = () => {
    const found = takeAuthFromAddress();
    if (!found) return;
    if (found.error) {
      setTimeout(() => toast(found.error), 0);
      return;
    }
    found.done
      .then(user => {
        if (found.type === 'recovery') {
          toast('Signed in. Now choose a new password.');
          openChangePassword({ title: 'Choose a new password' });
        } else toast(found.type === 'signup' ? `Your email is confirmed. You’re signed in as ${user.email}.` : `Signed in as ${user.email}`);
      })
      .catch(error => toast(error.message));
  };
  fromAddress();
  window.addEventListener('hashchange', fromAddress);
  document.getElementById('sign-in')?.addEventListener('click', () => {
    if (!currentUser()) return openSignIn();
    // Signed in: the button opens Settings at Your account
    if (location.hash !== '#settings') location.hash = '#settings';
    requestAnimationFrame(() => document.getElementById('account-heading')?.focus());
  });
  window.addEventListener('padhai:auth', () => {
    updateAccountButton();
    window.dispatchEvent(new Event('padhai:redraw'));
  });
  updateAccountButton();
};
