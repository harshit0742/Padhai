/* ---------- groups-ui: the dialogs for starting, joining and running a study group ---------- */
import { dialog, esc, field, fieldError, toast } from '../ui.js';
import { KINDS } from '../social.js';
import { GROUP_KINDS, SUGGESTED_GROUP_SHARE, checkCode, checkGroup, cleanCode, kindLabel } from '../groups.js';
import { busy } from './account-ui.js';
import { confirmAction } from './social-ui.js';
import { addItem, closeGroup, createGroup, joinGroup, leaveGroup, peekGroup, removeItem, removeMember, setGroupShare, updateGroup } from './groups.js';

const redraw = () => window.dispatchEvent(new Event('padhai:redraw'));

/** Ticks for what to share with a group, with the consent spelled out. */
const shareBoxes = (chosen, legend = 'Share with this group') => `
  <fieldset class="field" data-testid="group-share-boxes">
    <legend>${esc(legend)}</legend>
    ${KINDS.map(kind => `<label class="choice" for="group-share-${kind.key}"><input type="checkbox" id="group-share-${kind.key}" name="share" value="${kind.key}"${chosen.includes(kind.key) ? ' checked' : ''}> ${esc(kind.label)}</label>`).join('')}
    <p class="field-hint">Everyone in the group sees what you tick here, even if it’s Only me for friends. Change it any time.</p>
  </fieldset>`;
const ticked = form => [...form.querySelectorAll('[name=share]:checked')].map(input => input.value);

const kindRadios = (chosen, name = 'kind', options = GROUP_KINDS) => `
  <div class="segmented">${options
    .map(item => `<label class="segment" for="${name}-${item.value}"><input class="sr-only" type="radio" id="${name}-${item.value}" name="${name}" value="${item.value}"${item.value === chosen ? ' checked' : ''}><span>${esc(item.label)}</span></label>`)
    .join('')}</div>`;

const aboutBox = value => `
  <div class="field">
    <label for="group-about">What it’s for (optional)</label>
    <textarea id="group-about" name="about" rows="2" maxlength="300">${esc(value)}</textarea>
  </div>`;

/** Run a request from a dialog: busy label, close and toast on success, the message on failure. */
const submitWith = (api, working, run, after) => {
  busy(api, working);
  run()
    .then(result => {
      api.close();
      after(result);
    })
    .catch(error => {
      busy(api, '');
      api.showError(error.message);
    });
  return false;
};

export const openCreateGroup = () =>
  dialog({
    title: 'Start a group',
    submitLabel: 'Start group',
    body: `
      ${field({ id: 'group-name', name: 'name', label: 'Group name', attrs: 'maxlength="60"' })}
      ${aboutBox('')}
      <fieldset class="field"><legend>Kind of group</legend>${kindRadios('study')}</fieldset>
      ${shareBoxes(SUGGESTED_GROUP_SHARE)}`,
    onSubmit: (form, api) => {
      const values = { name: form.elements.name.value.trim(), about: form.elements.about.value.trim(), kind: form.elements.kind.value, share: ticked(form) };
      if (!fieldError(form, 'name', checkGroup(values))) return false;
      return submitWith(api, 'Starting…', () => createGroup(values), id => {
        toast(`Started ${values.name}. Share the invite code so friends can join.`);
        location.hash = `#group/${id}`;
      });
    },
  });

/** Join with a code: first find the group, then show it and ask what to share before joining. */
export const openJoinGroup = ({ code: invited = '' } = {}) => {
  let found = null;
  const api = dialog({
    title: 'Join a group',
    submitLabel: 'Find group',
    body: `
      <p class="section-note dialog-note">Ask whoever started the group for its 8-letter invite code.</p>
      <div class="field">
        <label for="join-code">Invite code</label>
        <input id="join-code" name="code" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="K7MQ2XRP" value="${esc(invited)}">
        <p class="field-error" id="join-code-error" hidden></p>
      </div>`,
    onSubmit: (form, api) => {
      if (found) {
        return submitWith(api, 'Joining…', () => joinGroup(found.code, ticked(form)), id => {
          toast(`Joined ${found.name}`);
          location.hash = `#group/${id}`;
        });
      }
      const code = cleanCode(form.elements.code.value);
      if (!fieldError(form, 'code', checkCode(code))) return false;
      busy(api, 'Looking…');
      peekGroup(code)
        .then(group => {
          busy(api, '');
          if (!group) return fieldError(form, 'code', 'No group has that code. Check it with whoever invited you.');
          if (group.joined) {
            api.close();
            location.hash = `#group/${group.id}`;
            return true;
          }
          found = { code, name: String(group.name ?? '').slice(0, 60) };
          const members = Math.max(0, Math.round(Number(group.members) || 0));
          form.querySelector('.dialog-body').innerHTML = `
            <div class="join-found" data-testid="join-found" tabindex="-1">
              <p class="join-name">${esc(found.name)}</p>
              <p class="field-hint">${esc(kindLabel(group.kind))} · ${members} ${members === 1 ? 'person' : 'people'}</p>
              ${group.about ? `<p class="section-note dialog-note">${esc(String(group.about).slice(0, 300))}</p>` : ''}
            </div>
            ${shareBoxes(SUGGESTED_GROUP_SHARE, 'What you’ll share with this group')}`;
          const submit = form.querySelector('[data-dialog=submit]');
          submit.textContent = 'Join group';
          submit.dataset.idle = 'Join group';
          form.querySelector('[data-testid=join-found]').focus();
          return true;
        })
        .catch(error => {
          busy(api, '');
          api.showError(error.message);
        });
      return false;
    },
  });
  // From an invite link: look the group up straight away
  if (invited) api.form.requestSubmit();
};

export const openGroupShare = group =>
  dialog({
    title: 'What you share with this group',
    submitLabel: 'Save',
    body: shareBoxes(group.share, `Share with ${group.name}`),
    onSubmit: (form, api) => submitWith(api, 'Saving…', () => setGroupShare(group.id, ticked(form)), () => {
      toast('Saved what you share with this group');
      redraw();
    }),
  });

export const openEditGroup = group =>
  dialog({
    title: 'Edit group',
    submitLabel: 'Save group',
    body: `
      ${field({ id: 'group-name', name: 'name', label: 'Group name', value: group.name, attrs: 'maxlength="60"' })}
      ${aboutBox(group.about)}
      <fieldset class="field"><legend>Kind of group</legend>${kindRadios(group.kind)}</fieldset>`,
    onSubmit: (form, api) => {
      const values = { name: form.elements.name.value.trim(), about: form.elements.about.value.trim(), kind: form.elements.kind.value };
      if (!fieldError(form, 'name', checkGroup(values))) return false;
      return submitWith(api, 'Saving…', () => updateGroup(group.id, values), () => {
        toast('Saved group');
        redraw();
      });
    },
  });

export const openAddItem = group =>
  dialog({
    title: 'Add a goal or task',
    submitLabel: 'Add',
    body: `
      <fieldset class="field"><legend>Kind</legend>${kindRadios('task', 'item-kind', [{ value: 'task', label: 'Task' }, { value: 'goal', label: 'Goal' }])}</fieldset>
      ${field({ id: 'item-title', name: 'title', label: 'What everyone does', attrs: 'maxlength="120" placeholder="Solve the 2023 paper"' })}
      ${field({ id: 'item-due', name: 'due', label: 'By when (optional)', type: 'date' })}
      <p class="field-hint">Each person ticks it off for themselves.</p>`,
    onSubmit: (form, api) => {
      const values = { kind: form.elements['item-kind'].value, title: form.elements.title.value.trim(), due: form.elements.due.value };
      if (!fieldError(form, 'title', values.title ? '' : 'Write what the goal or task is.')) return false;
      return submitWith(api, 'Adding…', () => addItem(group.id, values), () => {
        toast(values.kind === 'goal' ? 'Added goal' : 'Added task');
        redraw();
      });
    },
  });

export const openRemoveItem = item =>
  confirmAction({
    title: `Remove “${item.title}”?`,
    note: 'It goes for everyone in the group, with everyone’s ticks.',
    submitLabel: 'Remove',
    working: 'Removing…',
    run: () => removeItem(item.id),
    done: 'Removed',
  });

export const openRemoveMember = (group, person) =>
  confirmAction({
    title: `Remove ${person.name} from the group?`,
    note: `${esc(person.name)} stops seeing the group, and the group stops seeing what they shared. They can join again with the invite code.`,
    submitLabel: 'Remove',
    working: 'Removing…',
    run: () => removeMember(group.id, person.id),
    done: `Removed ${person.name}`,
  });

export const openLeaveGroup = group =>
  confirmAction({
    title: `Leave ${group.name}?`,
    note:
      group.role === 'owner'
        ? 'You’re the owner, so the group passes to an admin (or the longest-standing member). If you’re the only one in it, it closes.'
        : 'The group stops seeing what you shared. You can join again with the invite code.',
    submitLabel: 'Leave group',
    working: 'Leaving…',
    run: () =>
      leaveGroup(group.id).then(() => {
        location.hash = '#groups';
      }),
    done: `Left ${group.name}`,
  });

export const openCloseGroup = group =>
  confirmAction({
    title: `Close ${group.name}?`,
    note: 'This removes the group for everyone, with its goals, tasks and nudges. It can’t be undone. Everyone keeps their own Padhai data.',
    submitLabel: 'Close group',
    working: 'Closing…',
    run: () =>
      closeGroup(group.id).then(() => {
        location.hash = '#groups';
      }),
    done: `Closed ${group.name}`,
  });
