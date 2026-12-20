/* ---------- account: sign in, create an account, the top-bar button, Settings → Your account ---------- */
import { S } from '../store.js';
import { dialog, esc, fieldError, toast } from '../ui.js';
import { MIN_PASSWORD, checkCredentials } from '../auth.js';
import { changePassword, cloudReady, currentUser, signIn, signOut, signUp, takeAuthFromAddress } from './cloud.js';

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
const busy = (api, label) => {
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
      }</p>`,
    mount: (form, api) => {
      form.querySelector('#account-switch').addEventListener('click', event => {
        const typed = form.elements.email.value;
        api.close();
        openSignIn({ mode: event.target.dataset.switch, email: typed });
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

export const openChangePassword = () =>
  dialog({
    title: 'Change password',
    submitLabel: 'Change password',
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

export const doSignOut = async () => {
  await signOut();
  toast('Signed out. Everything stays on this device.');
};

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
  if (user) button.setAttribute('aria-label', `Your account: ${user.email}`);
  else button.removeAttribute('aria-label');
};

/** Settings → Your account. */
export const accountSection = () => {
  const user = currentUser();
  const body = !cloudReady()
    ? `<p class="section-note" data-testid="account-not-set-up">${esc(NOT_SET_UP)}</p>`
    : user
      ? `<p class="section-note account-who" data-testid="account-who">Signed in as <strong>${esc(user.email)}</strong>.</p>
         <div class="tt-actions">
           <button type="button" class="btn" id="change-password" data-account="password">Change password</button>
           <button type="button" class="btn" id="sign-out" data-account="sign-out">Sign out</button>
         </div>`
      : `<p class="section-note">Sign in to open the same subjects, marks and tasks on your phone and laptop. Padhai works fully without an account, and everything stays on this device either way.</p>
         <div class="tt-actions">
           <button type="button" class="btn" id="account-sign-in" data-account="sign-in">Sign in</button>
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
    else if (action === 'sign-out') doSignOut();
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
      .then(user => toast(found.type === 'signup' ? `Your email is confirmed. You’re signed in as ${user.email}.` : `Signed in as ${user.email}`))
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
