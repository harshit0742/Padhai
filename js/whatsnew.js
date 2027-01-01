/* ---------- whatsnew: the What's new list in Help, and whether there's something unseen (pure) ----------
   Add an entry at the top for each release friends should hear about. `date` is the
   entry's id: the ? button shows a dot until Help has shown the newest one on this device. */

export const WHATSNEW_KEY = 'padhai-v2-whatsnew';

export const WHATS_NEW = [
  {
    date: '2027-01-05',
    title: 'CA Foundation template',
    items: [
      '<b>CA Foundation</b> is on the Templates page: all four papers, with the chapters in ICAI’s study material for May 2027 exams onwards.',
      '<b>A correction:</b> the CA Foundation marking scheme used to say a paper with 60 or more is exempt next time. That’s only for Intermediate and Final. In Foundation you pass all four papers in one sitting.',
      '<b>Fixed:</b> on a slow connection, Publish for everyone could do nothing if you pressed it just after signing in.',
    ],
  },
  {
    date: '2027-01-04',
    title: 'Template updates and likes',
    items: [
      '<b>An updated version is ready:</b> when a template you added gets new chapters or topics, Subjects tells you. Pick what you want. It only adds, so your marks, progress and notes stay as they are.',
      '<b>Like</b> a template in Explore with the heart, and sort by <b>Most liked</b>. Nobody sees who liked what.',
      'Updates are for templates you add from now on.',
    ],
  },
  {
    date: '2027-01-03',
    title: 'Ready-made templates for CBSE and GATE',
    items: [
      '<b>CBSE Class 12 Science and Class 10</b>, from CBSE’s own 2026–27 syllabus. Add the subjects you take, with their chapters, topics and marking schemes.',
      '<b>GATE Computer Science 2027</b>, from the official syllabus, with General Aptitude.',
      'They’re on the <b>Templates</b> page, under More.',
    ],
  },
  {
    date: '2027-01-02',
    title: 'Explore: templates from other students',
    items: [
      '<b>Explore</b> on the Templates page: search what other students published, look inside, and add a copy.',
      '<b>Publish your own</b> with Share a template, then Publish for everyone. You get a short link to send.',
      'Your marks and notes are never included, and you can update or remove your template at any time.',
    ],
  },
  {
    date: '2027-01-01',
    title: 'Templates, and a way to send feedback',
    items: [
      '<b>Templates:</b> add the whole JEE Main or NEET UG syllabus in one tap. They’re under More.',
      '<b>Share your subjects</b> as a link or file, so a friend doesn’t have to type the syllabus. Your marks and notes are never included.',
      '<b>Send feedback</b> from the bottom of the menu: problems, ideas, or a mistake in a template.',
    ],
  },
  {
    date: '2026-12-30',
    title: 'Set the focus timer anywhere, and optional credits',
    items: [
      '<b>Timer length:</b> press the lengths under the focus clock, on Home or in focus mode, to change them. Any length up to 120 minutes, with seconds.',
      '<b>Credits are optional.</b> Leave them blank and all your subjects count equally.',
      'Tap anywhere on a subject’s card to open it.',
      'After typing a mark, your next tap always works the first time.',
    ],
  },
  {
    date: '2026-12-23',
    title: 'Reminders, invite links and working offline',
    items: [
      '<b>Remind me at</b> on a one-day task or an exam, and turn on <b>Notify me on this device</b> in Settings → Reminders.',
      'The bell shows new cheers and nudges from friends.',
      '<b>Invite links:</b> send a friend a link that adds you, or a link that opens your study group.',
      'Close a new task, exam or note window by mistake and what you typed is kept as a draft on this device.',
      '<b>Install Padhai</b> from Settings, and it works offline.',
      '<b>Cheers:</b> send a friend or groupmate a little encouragement, once a day.',
    ],
  },
  {
    date: '2026-12-22',
    title: 'Guided setup and marking schemes for every exam',
    items: [
      'Guided setup, a short tour and this user guide.',
      'Marking schemes for school boards, JEE, NEET, CAT, GATE, CA and UPSC.',
      'Type “/” in a note for headings, bullets and to-dos.',
      'Rename things in place and drag tasks, subjects and chapters into order.',
      'Recently deleted keeps what you delete for 30 days.',
      'Choose your colours, a banner, and the text size.',
    ],
  },
  {
    date: '2026-12-21',
    title: 'Friends and study groups',
    items: ['Add friends, choose what they see, and start a study group with check-ins, shared goals and nudges.'],
  },
];

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The newest entry's id. */
export const newestEntry = (entries = WHATS_NEW) => entries.reduce((newest, entry) => (entry.date > newest ? entry.date : newest), '');

/** How many entries are newer than the one last seen. Nothing seen yet means all of them. */
export const unseenCount = (seen, entries = WHATS_NEW) => {
  const last = DATE.test(String(seen ?? '')) ? seen : '';
  return entries.filter(entry => entry.date > last).length;
};

/** The id saved on this device, or '' when there isn't a real one. */
export const readSeen = raw => (DATE.test(String(raw ?? '')) ? raw : '');
