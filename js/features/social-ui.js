/* ---------- social-ui: the shared card view and the friends dialogs ---------- */
// Used by the Friends, friend and Who sees what pages. Everything about another person came
// from outside, so it is checked by readCard()/readPerson() and escaped with esc() here.
import { S } from '../store.js';
import { nice } from '../dates.js';
import { duration } from '../focus.js';
import { dialog, esc, field, fieldError, progressBar, toast } from '../ui.js';
import { CHEERS, CHEER_HINT, KINDS, SUGGESTED_SHARE, ago, checkHandle, checkName, cleanHandle, readShare } from '../social.js';
import { busy } from './account-ui.js';
import { askFriend, block, cheer, findPerson, forgetMe, report, saveProfile, socialState, unfriend } from './social.js';

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const stat = (label, value, testId) => `
  <div class="stat"${testId ? ` data-testid="${testId}"` : ''}><span class="stat-label">${esc(label)}</span><span class="stat-value">${esc(value)}</span></div>`;

/**
 * What a card shows: stat tiles, syllabus bars, upcoming exams and marks, each only if it's
 * in the card. Returns '' for an empty card, so the caller can say so in its own words.
 * With { board: true } each part is its own section card, as on v1's friend page.
 */
export const cardView = (card, { board = false } = {}) => {
  const block = (title, testId, body, extra = '') =>
    board
      ? `<section class="card sec share-block${extra}"${testId ? ` data-testid="${testId}"` : ''}><div class="sec-bar"><h2 class="section-label">${esc(title)}</h2></div><div class="sec-body">${body}</div></section>`
      : `<section class="share-block${extra}"${testId ? ` data-testid="${testId}"` : ''}><h3 class="share-heading">${esc(title)}</h3>${body}</section>`;
  const parts = [];
  const stats = [];
  if (card.streak) {
    stats.push(stat('Study streak', card.streak.days ? plural(card.streak.days, 'day') : 'Not started', 'card-streak'));
    stats.push(stat('Focus this week', duration(card.streak.focusWeek)));
  }
  if (card.progress) stats.push(stat('Topics this week', String(card.progress.topicsWeek), 'card-topics'));
  if (card.tasks) {
    stats.push(stat('Tasks done today', String(card.tasks.doneToday), 'card-tasks'));
    stats.push(stat('Tasks done this week', String(card.tasks.doneWeek)));
  }
  if (stats.length) parts.push(board ? block('This week', '', `<div class="report-stats">${stats.join('')}</div>`, ' board-wide') : `<div class="report-stats">${stats.join('')}</div>`);

  if (card.progress) {
    const rows = card.progress.subjects
      .map(
        item => `<li class="share-subject">
          <span class="share-subject-name"><span class="dot" style="--dot: var(--h${item.hue})" aria-hidden="true"></span>${esc(item.name)}</span>
          ${progressBar(item.pct, 100, `${item.name} syllabus`, `var(--h${item.hue})`)}
          <span class="share-pct">${item.pct}%</span>
        </li>`,
      )
      .join('');
    parts.push(block(`Syllabus${card.progress.term ? ` · ${card.progress.term}` : ''}`, 'card-progress', rows ? `<ul class="share-list">${rows}</ul>` : '<p class="section-note">No subjects yet.</p>'));
  }
  if (card.exams) {
    const rows = card.exams
      .map(item => `<li class="share-exam"><span class="share-exam-date">${esc(nice(item.date))}</span><span>${esc(item.title)}${item.subject ? ` <span class="share-muted">· ${esc(item.subject)}</span>` : ''}</span></li>`)
      .join('');
    parts.push(block('Exams in the next 30 days', 'card-exams', rows ? `<ul class="share-list">${rows}</ul>` : '<p class="section-note">No exams in the next 30 days.</p>'));
  }
  if (card.marks) {
    const rows = card.marks.subjects
      .map(item => `<li class="share-mark"><span>${esc(item.name)}</span><span class="score">${esc(`${item.pct}%${item.grade ? ` · ${item.grade}` : ''}`)}</span></li>`)
      .join('');
    const overall = card.marks.overall
      ? `<p class="share-overall">${card.marks.overall.kind === 'gpa' ? 'SGPA so far' : 'Average so far'}: <span class="score">${esc(card.marks.overall.kind === 'gpa' ? card.marks.overall.value.toFixed(2) : `${card.marks.overall.value.toFixed(1)}%`)}</span></p>`
      : '';
    parts.push(block('Marks so far', 'card-marks', rows ? `<ul class="share-list">${rows}</ul>${overall}` : '<p class="section-note">No marks entered yet.</p>', ' score-zone'));
  }
  return parts.join('');
};

const handleInput = value => `
  <div class="field">
    <label for="profile-handle">Handle</label>
    <input id="profile-handle" name="handle" type="text" value="${esc(value)}" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="21">
    <p class="field-hint">3 to 20 letters, numbers or _. Friends add you by it.</p>
    <p class="field-error" id="profile-handle-error" hidden></p>
  </div>`;

/** Set up the profile (first time, with sharing choices) or change the name and handle. `onDone` runs once it's saved. */
export const openProfileDialog = ({ onDone } = {}) => {
  const profile = socialState().profile;
  const first = !profile;
  const suggested = readShare(SUGGESTED_SHARE);
  dialog({
    title: first ? 'Set up your profile' : 'Change name or handle',
    submitLabel: first ? 'Create profile' : 'Save profile',
    body: `
      ${first ? '<p class="section-note dialog-note">Friends add you by your handle. They only ever see what you choose below.</p>' : ''}
      ${field({ id: 'profile-name', name: 'name', label: 'Name friends see', value: profile?.name ?? String(S.prefs.name ?? '').slice(0, 40), attrs: 'maxlength="40"' })}
      ${handleInput(profile?.handle ?? '')}
      ${
        first
          ? `<fieldset class="field">
              <legend>Share with friends</legend>
              ${KINDS.map(kind => `<label class="choice" for="first-share-${kind.key}"><input type="checkbox" id="first-share-${kind.key}" name="share" value="${kind.key}"${suggested[kind.key] === 'friends' ? ' checked' : ''}> ${esc(kind.label)}</label>`).join('')}
              <p class="field-hint">Your marks stay private unless you tick them. Change any of this later in Who sees what.</p>
            </fieldset>`
          : ''
      }`,
    onSubmit: (form, api) => {
      const values = { handle: cleanHandle(form.elements.handle.value), name: form.elements.name.value.trim() };
      const okName = fieldError(form, 'name', checkName(values.name));
      const okHandle = fieldError(form, 'handle', checkHandle(values.handle));
      if (!okName || !okHandle) return false;
      const ticked = first ? new Set([...form.querySelectorAll('[name=share]:checked')].map(input => input.value)) : null;
      const share = first ? Object.fromEntries(KINDS.map(kind => [kind.key, ticked.has(kind.key) ? 'friends' : 'me'])) : null;
      busy(api, 'Saving…');
      saveProfile({ ...values, share })
        .then(() => {
          api.close();
          toast(!first ? 'Saved profile' : onDone ? `You’re @${values.handle}` : `You’re @${values.handle}. Now add a friend.`);
          window.dispatchEvent(new Event('padhai:redraw'));
          onDone?.();
        })
        .catch(error => {
          busy(api, '');
          if (/handle/i.test(error.message)) fieldError(form, 'handle', error.message);
          else api.showError(error.message);
        });
      return false;
    },
  });
};

/** Find someone by handle and send them a request (or accept theirs). */
export const openAddFriend = ({ handle = '' } = {}) =>
  dialog({
    title: 'Add a friend',
    submitLabel: 'Send request',
    body: `
      <p class="section-note dialog-note">Ask your friend for their Padhai handle. Your handle is <strong>@${esc(socialState().profile?.handle ?? '')}</strong>.</p>
      <div class="field">
        <label for="friend-handle">Their handle</label>
        <input id="friend-handle" name="handle" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="21" placeholder="riya_k" value="${esc(handle)}">
        <p class="field-error" id="friend-handle-error" hidden></p>
      </div>`,
    onSubmit: (form, api) => {
      const handle = cleanHandle(form.elements.handle.value);
      if (!fieldError(form, 'handle', checkHandle(handle))) return false;
      busy(api, 'Looking…');
      (async () => {
        const person = await findPerson(handle);
        if (!person) return fieldError(form, 'handle', 'Nobody has that handle. Check the spelling with your friend.');
        if (person.status === 'me') return fieldError(form, 'handle', 'That’s you. Ask a friend for their handle.');
        if (person.status === 'friends') return fieldError(form, 'handle', `You and ${person.name} are already friends.`);
        if (person.status === 'sent') return fieldError(form, 'handle', `You’ve already asked ${person.name}. It’s up to them now.`);
        const status = await askFriend(person.id);
        api.close();
        toast(status === 'friends' ? `You and ${person.name} are friends now` : `Sent a friend request to ${person.name}`);
        window.dispatchEvent(new Event('padhai:redraw'));
        return true;
      })()
        .catch(error => api.showError(error.message))
        .finally(() => {
          if (api.element.isConnected) busy(api, '');
        });
      return false;
    },
  });

/** A yes-or-no question whose answer calls the server. `note` is HTML: escape what goes in it. */
export const confirmAction = ({ title, note, submitLabel, working, run, done }) =>
  dialog({
    title,
    submitLabel,
    body: `<p class="section-note dialog-note">${note}</p>`,
    onSubmit: (form, api) => {
      busy(api, working);
      run()
        .then(() => {
          api.close();
          toast(done);
          window.dispatchEvent(new Event('padhai:redraw'));
        })
        .catch(error => {
          busy(api, '');
          api.showError(error.message);
        });
      return false;
    },
  });

export const openUnfriend = person =>
  confirmAction({
    title: `Unfriend ${person.name}?`,
    note: `You stop seeing what ${esc(person.name)} shares with friends, and they stop seeing yours. They aren’t told. You can add each other again later.`,
    submitLabel: 'Unfriend',
    working: 'Unfriending…',
    run: () => unfriend(person.id),
    done: `Unfriended ${person.name}`,
  });

export const openBlock = person =>
  confirmAction({
    title: `Block ${person.name}?`,
    note: `You won’t see each other at all: ${esc(person.name)} can’t find you, see anything you share, or send you requests. They aren’t told. You can unblock them on the Friends page.`,
    submitLabel: 'Block',
    working: 'Blocking…',
    run: () =>
      block(person.id).then(() => {
        // Their page can't be shown any more
        if (location.hash.startsWith('#friend/')) location.hash = '#friends';
      }),
    done: `Blocked ${person.name}`,
  });

export const openReport = person =>
  dialog({
    title: `Report ${person.name}`,
    submitLabel: 'Send report',
    body: `
      <p class="section-note dialog-note">Padhai’s owner reads every report. Tell us what happened, in a sentence or two.</p>
      <div class="field">
        <label for="report-why">What happened?</label>
        <textarea id="report-why" name="why" rows="3" maxlength="500"></textarea>
      </div>
      <label class="choice" for="report-block"><input type="checkbox" id="report-block" name="block" checked> Also block @${esc(person.handle)}</label>`,
    onSubmit: (form, api) => {
      busy(api, 'Sending…');
      const alsoBlock = form.elements.block.checked;
      report(person.id, form.elements.why.value)
        .then(() => (alsoBlock ? block(person.id) : null))
        .then(() => {
          api.close();
          toast(alsoBlock ? 'Report sent, and blocked. Thank you for telling us.' : 'Report sent. Thank you for telling us.');
          if (alsoBlock && location.hash.startsWith('#friend/')) location.hash = '#friends';
          else window.dispatchEvent(new Event('padhai:redraw'));
        })
        .catch(error => {
          busy(api, '');
          api.showError(error.message);
        });
      return false;
    },
  });

/** v1's Cheer window: pick one of the five kind messages for a friend or groupmate. */
/** `onDone(id)` runs after a cheer is sent, so a page can mark it before its next fetch. */
export const openCheerDialog = (person, onDone) =>
  dialog({
    title: `Cheer for ${person.name}`,
    submitLabel: 'Send cheer',
    body: `
      <fieldset class="cheer-list">
        <legend class="sr-only">Choose a cheer</legend>
        ${CHEERS.map((words, index) => `<label class="choice cheer-choice" for="cheer-${index}"><input type="radio" id="cheer-${index}" name="cheer" value="${index}"${index === 0 ? ' checked' : ''}> ${esc(words)}</label>`).join('')}
      </fieldset>
      <p class="section-note dialog-note">${esc(CHEER_HINT)}</p>`,
    onSubmit: (form, api) => {
      busy(api, 'Sending…');
      cheer(person.id, Number(form.elements.cheer.value))
        .then(() => {
          api.close();
          onDone?.(person.id);
          toast('Cheer sent');
          window.dispatchEvent(new Event('padhai:redraw'));
        })
        .catch(error => {
          busy(api, '');
          api.showError(error.message);
        });
      return false;
    },
  });

/** The Cheer button for a person, or "Cheered today" once one was sent. */
export const cheerButton = (person, { size = 'small', id = '' } = {}) => {
  const classes = `btn${size ? ` ${size}` : ''}`;
  const idAttr = id ? ` id="${id}"` : '';
  return person.cheered
    ? `<button class="${classes}" type="button"${idAttr} disabled data-testid="cheered">Cheered today</button>`
    : `<button class="${classes}" type="button"${idAttr} data-cheer="${esc(person.id)}" data-name="${esc(person.name)}">Cheer</button>`;
};

/** Friends page: the cheers that arrived in the last 7 days. */
export const cheersSection = cheers =>
  cheers.length
    ? `<ul class="cheer-feed" data-testid="cheers">${cheers
        .map(item => `<li class="cheer-item"><span class="cheer-from">${esc(item.name)}</span><span class="cheer-words">${esc(CHEERS[item.msg])}</span><span class="cheer-when">${esc(ago(item.at))}</span></li>`)
        .join('')}</ul>`
    : `<p class="section-note" data-testid="no-cheers">When a friend or groupmate cheers for you, it shows here for a week.</p>`;

/** Open the Cheer window from any [data-cheer] button inside root. */
export const bindCheers = (root, onDone) =>
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-cheer]');
    if (button) openCheerDialog({ id: button.dataset.cheer, name: button.dataset.name }, onDone);
  });

/** "Delete everything about me", after ticking that it can't be undone. */
export const openForget = () =>
  dialog({
    title: 'Delete everything about you?',
    submitLabel: 'Delete everything',
    body: `
      <p class="section-note dialog-note">This deletes your profile, your friends and requests, the people you blocked, the templates you published, and the copy saved in your account. It can’t be undone. Everything on this device stays, and you can still sign in.</p>
      <label class="choice" for="forget-sure"><input type="checkbox" id="forget-sure" name="sure"> I understand this can’t be undone</label>
      <p class="field-error" id="forget-sure-error" hidden></p>`,
    onSubmit: (form, api) => {
      if (!fieldError(form, 'sure', form.elements.sure.checked ? '' : 'Tick the box to say you understand.')) return false;
      busy(api, 'Deleting…');
      forgetMe()
        .then(() => {
          api.close();
          toast('Deleted your profile, friends and saved copy. This device keeps its data.');
          window.dispatchEvent(new Event('padhai:redraw'));
        })
        .catch(error => {
          busy(api, '');
          api.showError(error.message);
        });
      return false;
    },
  });
