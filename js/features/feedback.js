/* ---------- feedback: the Send feedback window ----------
   Saves a message in Supabase (padhai_feedback → the pd_feedback table, which only Padhai's owner
   can read). It needs an account, so there's a daily limit per person; signed out, it says so. */
import { dialog, esc, fieldError, toast } from '../ui.js';
import { withoutQuery } from '../invite.js';
import { currentUser, rpc } from './cloud.js';

export const MAX_FEEDBACK = 1000;
const KINDS = [
  { id: 'problem', label: 'Something isn’t working' },
  { id: 'idea', label: 'An idea' },
  { id: 'template', label: 'A mistake in a template' },
  { id: 'other', label: 'Something else' },
];

const askToSignIn = () =>
  dialog({
    title: 'Send feedback',
    submitLabel: 'Sign in',
    body: '<p class="section-note dialog-note">Sign in or create an account first, then open Send feedback again. It keeps spam out, and you can send up to 10 messages a day.</p>',
    // Once this window has closed, so the two never stack
    onSubmit: () => {
      setTimeout(() => document.getElementById('sign-in')?.click());
    },
  });

/** `about` is the template's name when feedback starts from one. It's plain text, escaped here. */
export const openFeedback = ({ kind = 'problem', about = '' } = {}) => {
  if (!currentUser()) return askToSignIn();
  // Only the page's name, never which subject, note or friend it shows
  const page = withoutQuery(location.hash).replace(/^#\/?/, '').split('/')[0] || 'home';
  return dialog({
    title: 'Send feedback',
    submitLabel: 'Send',
    body: `
      <p class="section-note dialog-note">Padhai’s owner reads every message. Your account and the name of the page you’re on go with it. Your marks and notes don’t.</p>
      ${about ? `<p class="dialog-note" id="feedback-about">About the template <strong>${esc(about)}</strong></p>` : ''}
      <div class="field">
        <label for="feedback-kind">What is it about?</label>
        <select id="feedback-kind" name="kind">${KINDS.map(item => `<option value="${item.id}"${item.id === kind ? ' selected' : ''}>${item.label}</option>`).join('')}</select>
      </div>
      <div class="field">
        <label for="feedback-body">Your feedback</label>
        <textarea id="feedback-body" name="body" rows="5" maxlength="${MAX_FEEDBACK}" placeholder="What happened, or what would help?"></textarea>
        <p class="field-error" id="feedback-body-error" hidden></p>
      </div>`,
    mount: form => setTimeout(() => form.querySelector('#feedback-body')?.focus()),
    onSubmit: (form, api) => {
      if (form.getAttribute('aria-busy') === 'true') return false;
      const body = form.elements.body.value.trim();
      if (!fieldError(form, 'body', body ? '' : 'Write your feedback first.')) return false;
      const button = form.querySelector('[data-dialog=submit]');
      const sending = on => {
        form.setAttribute('aria-busy', String(on));
        button.disabled = on;
        button.textContent = on ? 'Sending…' : 'Send';
      };
      sending(true);
      rpc('padhai_feedback', { p_kind: form.elements.kind.value, p_body: body, p_about: about, p_page: page })
        .then(() => {
          api.close();
          toast('Feedback sent. Thank you!');
        })
        .catch(error => {
          // What they typed stays in the window, to send again
          sending(false);
          api.showError(error.message);
        });
      return false;
    },
  });
};
