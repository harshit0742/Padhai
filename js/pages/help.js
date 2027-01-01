/* ---------- help: the user guide (#help), with the tour and Guided setup ---------- */
// v1's guide, rewritten for what this version does. Every section is a <details>; the
// search box hides the sections that don't have every word typed (nothing is saved).
import { pageLayout } from '../ui.js';
import { openSetup } from '../features/setup-ui.js';
import { startTour } from '../features/tour.js';
import { markWhatsNewSeen, unseenWhatsNew, whatsNewSection } from '../features/whatsnew-ui.js';

const GUIDE = [
  ['Welcome', `<p>Padhai keeps your subjects, syllabus, marks, tasks, timetable and study tools in one calm place. You don’t need to set everything up at once: start small and add more when you like.</p>
    <p>Everything saves by itself on this device. Sign in to open it on your phone and laptop.</p>`],
  ['Quick start, 5 minutes', `<ol>
    <li>Press <b>Guided setup</b> above. You can also open it from <b>Settings</b>, under You.</li>
    <li>Name your term: a semester, a school year or the exam you’re preparing for.</li>
    <li>Pick how marks work: your college, your school board, or an exam like JEE, NEET, CAT, GATE, CA or UPSC.</li>
    <li>Add your subjects, then paste their chapters.</li>
    <li>Pick your colours.</li></ol>
    <p>Home fills in as you add things. You only need an account for friends, groups and using Padhai on more than one device.</p>`],
  ['Home', `<p>Home shows your subjects, this week’s timetable, upcoming exams, tasks, your target and the focus timer. Press <b>Show habits and notes</b> for the rest.</p>
    <p>Tip: press <b>+</b> at the top (or the round + on a phone) to add anything. <b>N</b> adds a task straight away.</p>`],
  ['Subjects and syllabus', `<ul>
    <li><b>Add a subject:</b> Subjects, then <b>Add subject</b>. Give it a name, a target, a colour and its marking scheme. Credits are optional: if none of your subjects has them, they all count equally. Tap a subject’s card to open it.</li>
    <li><b>Add chapters:</b> open a subject, then <b>Add chapters</b>. Paste them all at once, one on each line. Start a line with - to make it a topic inside the chapter above.</li>
    <li><b>Status:</b> each topic is Not started, In progress, Completed or Revision needed. The ring shows how much is completed.</li>
    <li><b>Rename or reorder:</b> click a subject’s name to rename it. Drag the dotted handle to move a subject, chapter or task, or focus it and use the up and down arrow keys.</li>
    <li><b>Library:</b> the sidebar lists this term’s subjects. Open one out to jump to a chapter or topic.</li></ul>`],
  ['Templates', `<p>A template is a ready-made syllabus: subjects, chapters, topics and how marks count. Open <b>Templates</b>, under More.</p>
    <ul>
    <li><b>Add one:</b> pick JEE Main, NEET UG, CBSE Class 12 Science, CBSE Class 10, GATE Computer Science or CA Foundation, press <b>Look inside</b>, untick what you don’t want, then <b>Add to Padhai</b>. You get your own copy. Compare it with the official syllabus for your year.</li>
    <li><b>Share yours:</b> press <b>Share term</b> on Subjects, or <b>Share as a template</b> on a subject’s page, then send the link. If the link is long, <b>Save as a file</b> is safer.</li>
    <li><b>Explore:</b> look through templates other students published. Search, pick who it’s for, or sort by Most added or Most liked. Press the heart to like one: everyone sees how many likes it has, never who. You need to sign in.</li>
    <li><b>Updates:</b> when a template you added gets new chapters or topics, Subjects says so. Press <b>See what’s new</b>, untick what you don’t want, then <b>Add to my subjects</b>. It only adds: your marks, progress, dates and notes stay as they are, and things you deleted don’t come back. <b>Skip this update</b> hides it until the next one. Templates from a long link or a file, and ones added before January 2027’s update, don’t get these.</li>
    <li><b>Publish yours:</b> in the same window, press <b>Publish for everyone</b>. Your name and handle show on it, and it gets a short link. Change or remove it in <b>Your templates</b>.</li>
    <li><b>What’s shared:</b> subject names, chapters, topics, credits and marking schemes. Never your marks, targets, progress, dates, notes or tasks.</li>
    <li>Padhai hasn’t checked templates from Explore, links or files, so look through one before you add it. Found spam or something wrong in Explore? Press <b>Report this template</b>. Three people’s reports hide it.</li></ul>`],
  ['Marking schemes and grades', `<p>Every college, board and exam counts marks differently, so each subject has a marking scheme.</p>
    <ol>
    <li>Go to <b>Settings</b>, then <b>Grading system</b>, and press <b>Add a scheme</b>.</li>
    <li>Under <b>Start from</b>, pick the closest one: coursework with a midterm and final, engineering, IIT Madras, school boards (80 + 20 or 70 + 30), JEE Main, JEE Advanced, NEET UG, CAT, GATE, UPSC, or a CA paper group.</li>
    <li>Change the exams, their marks and their weightage (how much each one counts). <b>Use a formula</b> covers rules like “the better of two quizzes”.</li>
    <li>Choose the grades: a college or CBSE table, CA’s pass at 50%, or no grades.</li></ol>
    <p>To use a scheme, open the subject and press <b>Edit subject</b>. The <b>Marking scheme</b> list includes the whole library, so you can pick one there too.</p>
    <p>Entrance exams show marks and % only, because your rank or percentile depends on everyone who sat the paper. Enter your marks after negative marking.</p>`],
  ['Marks and exams', `<ul>
    <li><b>Type marks</b> on a subject’s page or in <b>Exams &amp; Grades</b>, under Scores. Leave a box empty for an exam that hasn’t happened.</li>
    <li><b>Upcoming</b> lists your exams with a countdown. <b>New exam</b> adds one.</li>
    <li><b>Trends</b> shows how your marks are moving, overall or for one subject.</li>
    <li><b>Hide scores</b> in Settings blurs your marks when someone is looking over your shoulder.</li></ul>`],
  ['Goals and targets', `<ol>
    <li>Open <b>Goals</b>. Under <b>Target marks</b>, Padhai shares out your term target and shows what to aim for in each subject.</li>
    <li>Under <b>What if</b>, choose a subject and move the sliders to try a score. Nothing is saved.</li>
    <li>A subject’s page shows the marks you need for each grade.</li>
    <li><b>My goals</b> keeps this month’s goals.</li></ol>
    <p>If a target can’t be reached any more, Padhai says so and shows the best you can still get.</p>`],
  ['Tasks and calendar', `<ul>
    <li><b>Add a task:</b> press <b>New task</b>, or type in the box on Tasks and press Enter.</li>
    <li><b>Views:</b> Today, This week and This month. Overdue tasks show everywhere until they’re done.</li>
    <li><b>Stars</b> mark what matters most. <b>Repeat</b> makes a daily or weekly task: the next one appears when you tick this one.</li>
    <li><b>Drafts:</b> close a new task, exam or note window without saving and what you typed waits there next time, on this device. <b>Start fresh</b> clears it.</li>
    <li><b>Reminder times:</b> give a one-day task or an exam a time with <b>Remind me at</b>, and Padhai reminds you then. Turn on <b>Notify me on this device</b> in Settings → Reminders to get a notification while Padhai is in the background (it needs to be open or installed).</li>
    <li><b>The bell</b> shows what’s coming up soon, plus new cheers and nudges from friends.</li>
    <li><b>Missed one?</b> Move it to tomorrow in one tap. There’s no penalty.</li>
    <li><b>Rename</b> a task by clicking its name, and change a day task’s date by clicking the date.</li>
    <li><b>Calendar</b> shows tasks, exams and topic due dates by day. <b>Download calendar file</b> puts them in your phone’s calendar.</li></ul>`],
  ['Timetable', `<p>Add each class once with <b>Add class</b>, or <b>Import a calendar file</b> (.ics) from your college. Classes that clash are marked, and <b>Download timetable file</b> adds them to your calendar app.</p>`],
  ['Focus, habits and journal', `<ul>
    <li><b>Focus timer:</b> on Home, press Start for 25 minutes of focus and a 5 minute break. Press the lengths under the clock (<b>25 min focus · 5 min break</b>) to change them, in focus mode too. Focus can be anything from a few seconds to 120 minutes.</li>
    <li><b>Focus mode</b> hides everything except your task and the timer. Add rain, soft lo-fi, café sounds or white noise.</li>
    <li><b>Take a breath</b> runs four slow rounds of box breathing, for exam nerves.</li>
    <li><b>Habits</b> and the <b>Journal</b> are under More in the sidebar.</li></ul>`],
  ['Notes, flashcards, links and books', `<ul>
    <li><b>Notes:</b> write a note on its own or for a subject. Each topic has notes too.</li>
    <li><b>Blocks:</b> in a note, type / at the start of a line for a heading, bullet, to-do, quote or divider. Shortcuts: start a line with -, #, &gt; or [] and a space.</li>
    <li><b>Flashcards:</b> review the cards due today. <b>Knew it</b> brings a card back later; <b>Again</b> keeps it for today.</li>
    <li><b>Resources</b> keeps your links, and <b>Books</b> tracks what you’re reading.</li></ul>`],
  ['Reports', `<p>Open <b>Reports</b> for this week or the whole term: topics finished, tasks done, focus minutes and marks by subject. <b>Print or save as PDF</b>, then choose “Save as PDF” in the print window.</p>`],
  ['Friends and groups', `<ul>
    <li>Sign in, then set up your profile with a handle, like @harshit.</li>
    <li><b>Friends:</b> press <b>Add a friend</b> and type their handle. Once they accept, you see what they chose to share.</li>
    <li><b>Invite a friend</b> (on Friends) sends a link: on a phone it opens your share sheet, on a laptop it copies the link. Whoever opens it gets Add a friend filled in with your handle, after signing in. A group’s <b>Share invite link</b> works the same way for joining.</li>
    <li><b>Groups:</b> <b>Create a group</b> and share its invite code, or <b>Join with a code</b>. Check in each week, tick off shared goals, and nudge someone who’s gone quiet.</li>
    <li><b>Cheers:</b> press <b>Cheer</b> on a friend’s page, or next to someone on a group’s Members tab, and pick one of five kind messages. You can send each person one a day. Cheers you get show on the Friends page for a week.</li></ul>`],
  ['Privacy and sharing', `<p>Nothing is shared until you choose. In <a href="#sharing">Who sees what</a>, pick Only me, Friends or Everyone for your progress, streak, tasks, exams and marks. The preview shows exactly what others see.</p>
    <p><b>Delete everything about me</b> is there too. Example data is never shared.</p>`],
  ['Your account and devices', `<p>Sign in with your email to open Padhai on any phone or laptop. Changes sync by themselves. If two devices have different copies, Padhai asks which one to keep, and Undo brings the other back.</p>`],
  ['Settings and your data', `<ul>
    <li>Your name, colour theme, text size, reminders and grading system.</li>
    <li><b>Recently deleted</b> keeps what you delete for 30 days. Undo also appears for a few seconds after each change.</li>
    <li><b>Back up</b> saves a file you can <b>Restore</b> later or on another device. <b>Clear everything</b> asks you to type clear first.</li></ul>`],
  ['Install on your phone or laptop', `<ul>
    <li><b>Android and Chrome:</b> open <b>Settings → Install Padhai</b> and press <b>Install Padhai</b>, or choose Install app from the browser’s menu.</li>
    <li><b>iPhone and iPad:</b> in Safari, tap the Share button, then <b>Add to Home Screen</b>.</li>
    <li>Once Padhai has loaded once, it opens and saves with no internet. Friends, groups and syncing wait until you’re back online.</li></ul>`],
  ['Shortcuts', `<ul>
    <li><b>Ctrl K</b> searches everything.</li>
    <li><b>N</b> adds a task (when you aren’t typing).</li>
    <li><b>Esc</b> closes a window or the tour.</li>
    <li>In flashcards, <b>Space</b> turns a card over, <b>1</b> is Again and <b>2</b> is Knew it.</li></ul>`],
  ['Troubleshooting', `<ul>
    <li><b>My percentage looks wrong:</b> check the subject’s marking scheme in Settings, under Grading system: the marks, how much each exam counts, and the grades.</li>
    <li><b>A friend can’t see my progress:</b> check Who sees what, and that the friend request was accepted.</li>
    <li><b>I deleted something by mistake:</b> Settings, then Recently deleted.</li>
    <li><b>I’m not getting reminders:</b> pop-up reminders need Padhai open. Add to my calendar, in Settings, reminds you even when it’s closed.</li>
    <li><b>My data isn’t on my other device:</b> sign in on both, or use Back up and Restore.</li></ul>`],
  ['Send feedback', `<p>Found a problem, have an idea, or spotted a mistake in a template? Press <b>Send feedback</b> at the bottom of the menu. Sign in first: it keeps spam out. Padhai’s owner reads every message. Your account and the page’s name go with it, and your marks and notes don’t.</p>`],
  ['Tips for a calm routine', `<ul>
    <li>Plan only three main tasks a day.</li>
    <li>Type your marks in right after each exam.</li>
    <li>Look at Home once a day, not every hour.</li>
    <li>Take your breaks. Rest is part of studying.</li></ul>`],
];

// Lower case without accents, so "cafe" finds "café"
const fold = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default {
  title: 'Help',
  iconName: 'help',
  render: () =>
    pageLayout(
      {
        title: 'Help',
        iconName: 'help',
        help: 'How to use every part of Padhai. Search the guide, take the short tour, or run Guided setup again.',
        action: { label: 'Take the tour', id: 'take-tour' },
        tools: '<button type="button" class="btn" id="guide-setup" data-action="guide-setup">Guided setup</button>',
      },
      `<div class="field guide-search">
        <label for="guide-search">Search this guide</label>
        <input id="guide-search" type="search" autocomplete="off" placeholder="Try “weightage”, “JEE” or “friends”">
      </div>
      <div class="guide" id="guide">
        ${whatsNewSection({ open: unseenWhatsNew() > 0 || location.hash === '#help/new' })}
        ${GUIDE.map(([title, body], index) => `
          <details class="card guide-section" id="guide-${index}" data-testid="guide-section"${index < 2 ? ' open' : ''}>
            <summary><h2 class="guide-title">${title}</h2></summary>
            <div class="guide-body">${body}</div>
          </details>`).join('')}
      </div>
      <p class="section-note" id="guide-empty" role="status" hidden>Nothing found. Try another word.</p>`,
    ),
  mount: root => {
    markWhatsNewSeen();
    const sections = [...root.querySelectorAll('.guide-section')];
    const opened = sections.map(section => section.open);
    root.querySelector('#guide-search')?.addEventListener('input', event => {
      const words = fold(event.target.value).split(/\s+/).filter(Boolean);
      let shown = 0;
      sections.forEach((section, index) => {
        const match = words.every(word => fold(section.textContent).includes(word));
        section.hidden = !match;
        // A search opens what it finds; clearing it puts the sections back as they were
        section.open = words.length ? match : opened[index];
        if (match) shown += 1;
      });
      root.querySelector('#guide-empty').hidden = shown > 0;
    });
    root.addEventListener('click', event => {
      if (event.target.closest('#take-tour')) startTour();
      if (event.target.closest('#guide-setup')) openSetup();
    });
  },
};
