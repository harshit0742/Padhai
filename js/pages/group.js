/* ---------- #group/<id>: one study group: check in, goals and tasks, the progress board ---------- */
import { esc, pageLayout, progressBar, section, toast } from '../ui.js';
import { countdown, nice, today } from '../dates.js';
import { duration } from '../focus.js';
import { avatarHue, summaryLine, syllabusAverage } from '../social.js';
import { avatar, avatarStack, groupCover, weekDots } from '../features/people-ui.js';
import { CHECKIN_MINUTES, ROLE_LABELS, canRemove, checkinText, groupExams, groupProgress, itemDone, kindLabel, kindNames, latestCheckin, peopleCount, sharedSubjects, weekMinutes, weekStrip, youAre } from '../groups.js';
import { currentUser } from '../features/cloud.js';
import { bindCheers, cardView, cheerButton } from '../features/social-ui.js';
import { checkIn, groupPage, loadGroup, markCheered, poke, setRole, tickItem } from '../features/groups.js';
import { openAddItem, openCloseGroup, openEditGroup, openGroupShare, openLeaveGroup, openRemoveItem, openRemoveMember } from '../features/groups-ui.js';
import { shareInvite } from '../features/invite.js';

// Which tab each group shows; kept while the app is open, back to This week after a reload
const tabs = new Map();
const TABS = [
  ['week', 'This week'],
  ['progress', 'Progress'],
  ['goals', 'Goals and tasks'],
  ['members', 'Members'],
];
const tabOf = id => tabs.get(id) ?? 'week';

const checkinSection = (group, me, day) => {
  const mine = latestCheckin(me?.checkins ?? [], day);
  const todays = mine?.day === day ? mine : null;
  const chosen = todays?.minutes ?? 60;
  return section(
    { title: 'Check in today', id: 'checkin-heading' },
    `<p class="section-note" data-testid="my-checkin">${todays ? `You checked in: ${esc(checkinText(todays, day))}${todays.note ? ` · ${esc(todays.note)}` : ''}` : 'Tell the group how today went. It shows in every group you’re in.'}</p>
      <form class="checkin-form" id="checkin-form">
        <div class="field">
          <label for="checkin-minutes">How long did you study?</label>
          <select id="checkin-minutes" name="minutes">
            ${CHECKIN_MINUTES.map(minutes => `<option value="${minutes}"${minutes === chosen ? ' selected' : ''}>${minutes ? esc(duration(minutes)) : 'Didn’t study today'}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="checkin-note">A note (optional)</label>
          <input id="checkin-note" name="note" type="text" maxlength="140" autocomplete="off" value="${esc(todays?.note ?? '')}" placeholder="Finished Unit 3 of Maths">
        </div>
        <button type="submit" class="btn primary" id="check-in">${todays ? 'Update check-in' : 'Check in'}</button>
      </form>`,
  );
};

const togetherSection = (group, myId, day) => {
  const total = group.members.reduce((sum, person) => sum + weekMinutes(person.checkins, day), 0);
  const rows = group.members
    .map(
      person => `<li class="week-row" data-testid="week-row">
        ${avatar(person, 'sm')}
        <span class="week-row-name">${esc(person.name)}${person.id === myId ? ' (you)' : ''}</span>
        ${weekDots(weekStrip(person.checkins, day))}
        <span class="week-row-total">${esc(duration(weekMinutes(person.checkins, day)))}</span>
      </li>`,
    )
    .join('');
  return section(
    { title: 'This week together', id: 'together-heading', testId: 'together' },
    `<p class="together-total">${total ? `Together you’ve studied <strong>${esc(duration(total))}</strong> in the last 7 days.` : 'A fresh week. Check in after you study and your dot fills in.'}</p>
     <ul class="week-rows">${rows}</ul>`,
  );
};

const bar = (label, pct, hue) => `
  <li class="side-row">
    <span class="side-name">${esc(label)}</span>
    ${progressBar(pct, 100, `${label}: ${pct}%`, `var(--h${hue})`)}
    <span class="share-pct">${pct}%</span>
  </li>`;

const progressSections = (group, day) => {
  const subjects = sharedSubjects(group.members);
  const overall = group.members.map(person => ({ person, pct: syllabusAverage(person.card) })).filter(item => item.pct !== null);
  const exams = groupExams(group.members, day);
  const side = subjects.length || overall.length
    ? `${subjects.map(row => `<h3 class="side-heading">${esc(row.name)}</h3><ul class="side-rows">${row.people.map(item => bar(item.name, item.pct, item.hue)).join('')}</ul>`).join('')}
       ${overall.length ? `<h3 class="side-heading">Whole syllabus</h3><ul class="side-rows">${overall.map(item => bar(item.person.name, item.pct, avatarHue(item.person.id))).join('')}</ul>` : ''}`
    : '<p class="section-note">Members who share their syllabus progress with this group show here, side by side.</p>';
  return `
    ${section({ title: 'Progress side by side', id: 'side-heading', testId: 'side-by-side' }, side)}
    ${section(
      { title: 'Group calendar', id: 'group-cal-heading', testId: 'group-calendar' },
      exams.length
        ? `<ul class="group-cal">${exams.map(exam => `<li class="group-cal-row"><span class="dot" style="--dot: var(--h${avatarHue(exam.id)})" aria-hidden="true"></span><span class="group-cal-title">${esc(exam.title)} <span class="share-muted">· ${esc(exam.who)}</span></span><span class="chip-count">${esc(countdown(exam.date, day))}</span></li>`).join('')}</ul>`
        : '<p class="section-note">Exams that members share with this group show here.</p>',
    )}`;
};

const itemsSection = (group, myId) => {
  const leader = group.role !== 'member';
  const rows = group.items
    .map(item => {
      const done = item.done.includes(myId);
      const meta = [item.kind === 'goal' ? 'Goal' : 'Task', item.due ? `by ${nice(item.due)}` : '', itemDone(item, group.members.length)].filter(Boolean).join(' · ');
      return `<li class="group-item${done ? ' is-done' : ''}" data-testid="group-item">
        <label class="choice group-item-tick" for="tick-${esc(item.id)}">
          <input type="checkbox" id="tick-${esc(item.id)}" data-tick="${esc(item.id)}"${done ? ' checked' : ''}>
          <span class="group-item-title">${esc(item.title)}</span>
        </label>
        <span class="group-item-meta">${esc(meta)}</span>
        ${item.mine || leader ? `<button type="button" class="link-btn danger group-item-remove" data-group="remove-item" data-id="${esc(item.id)}" aria-label="Remove ${esc(item.title)}">Remove</button>` : ''}
      </li>`;
    })
    .join('');
  const percent = groupProgress(group.items, group.members.length);
  return section(
    { title: 'Goals and tasks', id: 'items-heading', right: '<button type="button" class="btn small" id="add-item" data-group="add-item">Add a goal or task</button>' },
    rows
      ? `<div class="group-progress" data-testid="group-progress"><p class="section-note">${percent}% done together</p>${progressBar(percent, 100, 'Goals and tasks done together', 'var(--acc)')}</div>
         <ul class="group-items">${rows}</ul>`
      : '<p class="section-note">Nothing yet. Add a goal everyone works towards, like “Finish Unit 3 by Friday”.</p>',
  );
};

const memberRow = (group, person, myId, day) => {
  const isMe = person.id === myId;
  const checkin = latestCheckin(person.checkins, day);
  const ticks = group.items.filter(item => item.done.includes(person.id)).length;
  const lines = [
    checkinText(checkin, day) + (checkin?.note ? ` · ${checkin.note}` : ''),
    `This week: ${duration(weekMinutes(person.checkins, day))}${group.items.length ? ` · Ticked ${ticks} of ${group.items.length}` : ''}`,
    summaryLine(person.card),
  ].filter(Boolean);
  const actions = [];
  if (!isMe) {
    actions.push(
      person.nudged
        ? '<button type="button" class="btn small" disabled>Nudged today</button>'
        : `<button type="button" class="btn small" data-group="nudge" data-id="${esc(person.id)}" data-name="${esc(person.name)}">Nudge</button>`,
      cheerButton(person),
    );
  }
  if (group.role === 'owner' && !isMe) {
    actions.push(
      person.role === 'admin'
        ? `<button type="button" class="btn small" data-group="make-member" data-id="${esc(person.id)}" data-name="${esc(person.name)}">Make member</button>`
        : `<button type="button" class="btn small" data-group="make-admin" data-id="${esc(person.id)}" data-name="${esc(person.name)}">Make admin</button>`,
    );
  }
  if (!isMe && canRemove(group.role, person.role)) actions.push(`<button type="button" class="link-btn danger" data-group="remove-member" data-id="${esc(person.id)}">Remove</button>`);
  const shared = cardView(person.card);
  return `<li class="member" data-testid="member">
    <div class="member-head">
      ${avatar(person)}
      <span class="person-text"><span class="person-name">${esc(person.name)}${isMe ? ' (you)' : ''}</span><span class="person-handle">@${esc(person.handle)}</span></span>
      ${person.role !== 'member' ? `<span class="badge">${esc(ROLE_LABELS[person.role])}</span>` : ''}
    </div>
    ${lines.map(line => `<p class="member-line">${esc(line)}</p>`).join('')}
    ${actions.length ? `<div class="person-actions">${actions.join('')}</div>` : ''}
    ${shared ? `<details class="member-shared" id="shared-${esc(person.id)}"><summary>What ${isMe ? 'you share' : 'they share'} with the group</summary><div class="share-card">${shared}</div></details>` : ''}
  </li>`;
};

const membersSections = (group, myId, day) => `
  ${section({ title: 'Members', id: 'board-heading', right: `<span class="chip-count">${group.members.length}</span>` }, `<ul class="members">${group.members.map(person => memberRow(group, person, myId, day)).join('')}</ul>`)}
  ${section(
    { title: 'What you share here', id: 'my-share-heading' },
    `<p class="section-note" data-testid="my-group-share">You share ${esc(kindNames(group.share))} with this group.</p>
      <div class="tt-actions group-own-actions">
        <button type="button" class="btn" id="change-group-share" data-group="share">Change what I share</button>
        ${group.role !== 'member' ? '<button type="button" class="btn" id="edit-group" data-group="edit">Edit group</button>' : ''}
      </div>
      <p class="account-remove">
        <button type="button" class="link-btn danger" id="leave-group" data-group="leave">Leave group</button>
        ${group.role === 'owner' ? '<span class="share-muted" aria-hidden="true"> · </span><button type="button" class="link-btn danger" id="close-group" data-group="close">Close group</button>' : ''}
      </p>`,
  )}`;

const content = (group, myId) => {
  const day = today();
  const me = group.members.find(person => person.id === myId);
  const tab = tabOf(group.id);
  const views = {
    week: () => checkinSection(group, me, day) + togetherSection(group, myId, day),
    progress: () => progressSections(group, day),
    goals: () => itemsSection(group, myId),
    members: () => membersSections(group, myId, day),
  };
  return `
    <section class="card group-head">
      ${groupCover(group, 'wide')}
      <div class="group-head-body">
        <p class="section-note" data-testid="group-meta">${esc(kindLabel(group.kind))} · ${peopleCount(group.members.length)} · ${youAre(group.role)}</p>
        ${group.about ? `<p class="group-about">${esc(group.about)}</p>` : ''}
        <div class="invite">
          ${avatarStack(group.members)}
          <span class="invite-label">Invite code</span>
          <code class="invite-code" data-testid="invite-code">${esc(group.code)}</code>
          <button type="button" class="btn small" data-group="copy-code">Copy code</button>
          <button type="button" class="btn small" id="share-group-link" data-group="share-link">Share invite link</button>
          <span class="field-hint invite-hint">The link opens the group for them. Or they join from Groups → Join with a code.</span>
        </div>
      </div>
    </section>
    <div class="chips tabs" role="group" aria-label="Show">
      ${TABS.map(([id, label]) => `<button type="button" class="chip" id="group-tab-${id}" data-tab="${id}" aria-pressed="${tab === id}">${esc(label)}</button>`).join('')}
    </div>
    ${views[tab]()}
    <p><a class="link-btn" href="#groups">Back to Groups</a></p>`;
};

const body = id => {
  if (!currentUser()) return '<p class="section-note">Sign in to see your groups. <a class="link-btn" href="#groups">Go to Groups</a></p>';
  const entry = groupPage(id);
  if (!entry || entry.status === 'loading') return '<p class="section-note" role="status">Loading…</p>';
  if (entry.status === 'error' || !entry.group) return `<p class="section-note" data-testid="group-error">${esc(entry.error ?? 'This group couldn’t be shown.')}</p><p><a class="link-btn" href="#groups">Back to Groups</a></p>`;
  return content(entry.group, currentUser().id);
};

const copy = async code => {
  try {
    await navigator.clipboard.writeText(code);
    toast(`Copied ${code}`);
  } catch {
    toast(`The invite code is ${code}`);
  }
};

export default {
  title: (state, [id] = []) => groupPage(id)?.group?.name ?? 'Group',
  iconName: 'groups',
  render: (state, [id = ''] = []) => pageLayout({ title: groupPage(id)?.group?.name ?? 'Group', iconName: 'groups' }, body(id)),
  mount: (root, [id = ''] = []) => {
    if (currentUser()) loadGroup(id);
    const group = () => groupPage(id)?.group;
    bindCheers(root, uid => markCheered(id, uid));
    const run = (work, done) =>
      work()
        .then(() => done && toast(done))
        .catch(error => toast(error.message))
        .finally(() => window.dispatchEvent(new Event('padhai:redraw')));

    root.addEventListener('submit', event => {
      if (event.target.id !== 'checkin-form') return;
      event.preventDefault();
      const form = event.target;
      const minutes = Number(form.elements.minutes.value);
      const button = form.querySelector('#check-in');
      button.disabled = true;
      run(() => checkIn(minutes, form.elements.note.value.trim()), minutes ? `Checked in: ${duration(minutes)} today` : 'Checked in');
    });
    root.addEventListener('change', event => {
      const item = event.target.closest('[data-tick]')?.dataset.tick;
      if (!item) return;
      event.target.disabled = true;
      run(() => tickItem(item, event.target.checked), event.target.checked ? 'Ticked off' : 'Unticked');
    });
    root.addEventListener('click', event => {
      const tab = event.target.closest('[data-tab]')?.dataset.tab;
      if (tab) {
        tabs.set(id, tab);
        window.dispatchEvent(new Event('padhai:redraw'));
        document.getElementById(`group-tab-${tab}`)?.focus();
        return;
      }
      const target = event.target.closest('[data-group]');
      const current = group();
      if (!target || !current) return;
      const action = target.dataset.group;
      const personId = target.dataset.id;
      const person = current.members.find(item => item.id === personId);
      if (action === 'copy-code') return copy(current.code);
      if (action === 'share-link') return shareInvite({ kind: 'group', value: current.code, group: current.name });
      if (action === 'add-item') return openAddItem(current);
      if (action === 'remove-item') return openRemoveItem(current.items.find(item => item.id === personId));
      if (action === 'share') return openGroupShare(current);
      if (action === 'edit') return openEditGroup(current);
      if (action === 'leave') return openLeaveGroup(current);
      if (action === 'close') return openCloseGroup(current);
      if (action === 'remove-member' && person) return openRemoveMember(current, person);
      target.disabled = true;
      if (action === 'nudge') return run(() => poke(current.id, personId), `Nudged ${target.dataset.name}`);
      if (action === 'make-admin') return run(() => setRole(current.id, personId, 'admin'), `${target.dataset.name} is an admin now`);
      if (action === 'make-member') return run(() => setRole(current.id, personId, 'member'), `${target.dataset.name} is a member now`);
    });
  },
};
