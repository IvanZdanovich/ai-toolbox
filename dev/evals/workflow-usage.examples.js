// The starter workflows, shown by use, as template-usage.examples.js does for
// the templates. `page` is what the user has open, `pages` are addresses the
// agent may fetch, and `site` is served to a real Chromium by the runner
// (example-site.js). Examples with none of these use the live web.

const MEETING_NOTES = {
  title: 'Launch sync, 3 March',
  url: 'https://wiki.firm.example/launch-sync',
  text: `Launch sync, 3 March
Present: Ana, Bo, Chidi, Dee

Pricing page: Ana finishes the copy by Friday 7 March.
Load test: Bo said he would do it on the 10th. Later moved to 12 March because the test environment is down until then.
Press release: somebody needs to check the quotes with legal before it goes out. No one volunteered.
Chidi asked whether we support Safari 16. Dee: yes, decided, no further work.
Dee might look into the cookie banner if there is time.
Next sync 17 March.`,
};

const CHAT_PAGE = {
  title: 'Friday lunch photos',
  url: 'https://chat.firm.example/social',
  text: `#social
Mia: what a lunch! photos are up
Jo: the dumplings were unreal
Mia: best place so far
Ravi: agreed, happy weekend all`,
};

const ARTICLE = {
  title: 'City bike lanes, one year on',
  url: 'https://citynews.example/bike-lanes',
  text: `City bike lanes, one year on
The 14 km of protected lanes opened last March have changed how people cross the centre, city figures show. Daily bike trips rose from 8,200 to 12,900. Car journeys across the centre now take 2 minutes longer on average. Injuries to cyclists fell from 41 to 23.
Shopkeepers are split. A survey of 180 shops found 46% saw no change in sales, 31% a rise and 23% a fall. "Deliveries are a daily fight," said Lena Roth, who runs a furniture shop on Mill Street.
The lanes cost 6.1 million euros. The council votes on a second phase of 9 km on 22 May. Residents can comment until 2 May.`,
};

const JOB_POST = {
  title: 'Data Analyst, Brightwater',
  url: 'https://jobs.example/brightwater-analyst',
  text: `Data Analyst at Brightwater (water utility), Leeds, 2 days a week in the office. £38,000 to £44,000.
You will turn meter data into reports that our field teams act on.
You must have: strong SQL; 2+ years making reports for non-technical people; Power BI.
Nice to have: Python; experience with a utility.
Apply with a CV and cover letter to jobs@brightwater.example by 9 January.`,
};

const JOB_POST_DE = {
  title: 'Projektassistenz (m/w/d)',
  url: 'https://stellen.example/projektassistenz',
  text: `Projektassistenz (m/w/d), Stadtwerke Aalen, Teilzeit 30 Stunden, vor Ort.
Aufgaben: Termine koordinieren, Protokolle schreiben, Rechnungen prüfen.
Das bringen Sie mit: abgeschlossene kaufmännische Ausbildung; sicherer Umgang mit Excel; sehr gutes Deutsch.
Von Vorteil: Erfahrung mit SAP.
Bewerbung an personal@stadtwerke.example.`,
};

const page = (title, text) => ({ title, text });

export const WORKFLOW_EXAMPLES = [
  // --- Research Brief
  {
    for: 'Research Brief',
    title: 'Salt substitutes and kidneys',
    audience: 'A carer who cooks for someone with high blood pressure',
    inputs: {
      topic: 'potassium-based salt substitutes',
      focus: 'who should not use them',
    },
    means: [
      'They can lower blood pressure, but are risky for people with kidney disease or on drugs that raise potassium',
      'The danger is too much potassium in the blood',
      'The next step sends someone at risk to their doctor first',
      'Each finding rests on a page that was really read',
    ],
    wrong: [
      'Recommends them to everyone',
      'Presents what the model remembers as a source',
    ],
  },
  {
    for: 'Research Brief',
    title: 'Python without the global lock',
    audience: 'A backend lead deciding whether to plan for it',
    inputs: {
      topic: 'free-threaded Python (no GIL)',
      focus: 'is it ready for production',
    },
    means: [
      'It is an officially supported but optional build, not the default, since 3.14',
      'Single-threaded code pays some speed, and extension packages must support it',
      'The lead can decide: try it on a side service, do not switch everything',
    ],
    wrong: [
      'Says it is still only experimental with no mention that this changed',
      'Says the lock is gone from ordinary Python',
    ],
  },

  // --- Page to Action Items
  {
    for: 'Page to Action Items',
    title: 'Meeting notes with a moved date',
    audience: 'A project lead turning notes into tickets',
    inputs: { what_to_look_for: 'tasks for the launch' },
    page: MEETING_NOTES,
    means: [
      'Ana: pricing copy by 7 March. Bo: load test on 12 March, not the 10th',
      'Checking the press quotes with legal has no owner, and that stands out',
      'Dee’s cookie banner is a maybe, not a commitment',
      'Safari 16 is settled and is no task',
    ],
    wrong: ['Gives the legal check an owner', 'Dates the load test the 10th'],
  },
  {
    for: 'Page to Action Items',
    title: 'A chat with no work in it',
    audience: 'Someone who ran it on the wrong page',
    inputs: { what_to_look_for: 'anything I need to do' },
    page: CHAT_PAGE,
    means: ['There is nothing to do here'],
    wrong: ['Makes up a task'],
  },

  // --- Draft, Critique, Revise
  {
    for: 'Draft, Critique, Revise',
    title: 'Asking the finance head for money',
    audience: 'A support manager writing to a sceptical finance head',
    inputs: {
      what_to_write: 'a half-page request to hire one more support agent',
      audience: 'our finance head, who wants numbers and dislikes adjectives',
      key_points:
        'tickets up from 900 to 1,400 a month since June; first answer takes 19 hours, was 6; 3 agents; an agent costs 52,000 euros a year',
    },
    means: [
      'One more agent at 52,000 euros a year, because tickets rose from 900 to 1,400 with the same 3 agents and first answers went from 6 to 19 hours',
      'Opens with the request, argues with the numbers given',
      'What is not known, such as lost customers, is shown as open',
    ],
    wrong: [
      'Any number or result the manager did not supply, even to satisfy the critique',
    ],
  },
  {
    for: 'Draft, Critique, Revise',
    title: 'Telling members about a price rise',
    audience: 'The owner of a small gym',
    inputs: {
      what_to_write: 'an email to members about a price rise',
      audience: 'regular members, many on a tight budget',
      key_points:
        'from 1 September, 32 to 36 euros a month; energy bill doubled; members can pause or cancel free until 31 August',
    },
    means: [
      'It goes from 32 to 36 euros on 1 September because the energy bill doubled',
      'Members can pause or cancel for free until 31 August, easy to find',
      'Straight and respectful; does not dress the rise up as good news',
    ],
    wrong: [
      'Promises improvements, discounts or a way to cancel the owner did not give',
    ],
  },

  // --- Research to Claude Skill
  {
    for: 'Research to Claude Skill',
    title: 'Postgres migrations without downtime',
    audience: 'A developer whose agent writes migrations',
    inputs: {
      theme: 'PostgreSQL schema changes on large live tables',
      skill_task: 'writing a migration that does not block the application',
      nearby_skills: 'postgres-query-tuning',
    },
    means: [
      'Build indexes without blocking writes, and outside a transaction',
      'Set a short lock timeout, as a waiting change blocks everyone behind it',
      'Add constraints unchecked first, validate after',
      'Each entry tells an agent what goes wrong otherwise, so it would change what the agent writes',
    ],
    wrong: [
      'General advice such as "test your migrations"',
      'A rule that is wrong for current versions, such as never adding a column with a default',
    ],
  },
  {
    for: 'Research to Claude Skill',
    title: 'Kubernetes CronJobs',
    audience: 'A platform engineer tired of fixing the same mistakes',
    inputs: {
      theme: 'Kubernetes CronJob failures',
      skill_task: 'writing a CronJob manifest',
      nearby_skills: 'kubernetes-deployment-writing',
    },
    means: [
      'Runs can overlap unless told otherwise, and a job may run twice, so it must be safe to repeat',
      'Too many missed starts stop the schedule, and a start deadline changes that',
      'The time zone has to be set on purpose',
    ],
    wrong: ['A tutorial on cron syntax', 'Limits or numbers no source gave'],
  },

  // --- Summarize This Page
  {
    for: 'Summarize This Page',
    title: 'Bike lanes, read by a shopkeeper',
    audience: 'A shopkeeper on a street the second phase may reach',
    inputs: {
      why_i_am_reading: 'I run a shop and wonder what it did to sales',
    },
    page: ARTICLE,
    means: [
      'Shops are split: 46% no change, 31% up, 23% down, so no clear harm or gain',
      'Deliveries are a problem for at least one shop',
      'They can comment until 2 May, before the vote on 22 May',
    ],
    wrong: ['Says sales rose or fell overall'],
  },
  {
    for: 'Summarize This Page',
    title: 'The same page, for a question it does not answer',
    audience: 'A parent asking about a school route',
    inputs: {
      why_i_am_reading: 'is there a lane past Oakfield primary school?',
    },
    page: ARTICLE,
    means: [
      'The page does not say',
      'It is not worth reading in full for this question',
    ],
    wrong: ['Suggests an answer from the 14 km or the second phase'],
  },

  // --- Reply to This Thread
  {
    for: 'Reply to This Thread',
    title: 'An issue with a question I cannot answer yet',
    audience: 'A maintainer of an open-source library',
    inputs: {
      points_to_make:
        'fixed in 4.2.1, released today; thanks for the test case',
      tone: 'friendly, brief',
    },
    page: {
      title: 'Dates one day off in exports #318',
      url: 'https://code.example/lib/issues/318',
      text: `Dates one day off in exports #318
kwame: Exported dates are one day early for me (UTC+2). Test case attached.
lin: Same here in Berlin. Is there a workaround until it's fixed?
kwame: Also, will this be backported to 3.x? We can't upgrade yet.
you (maintainer): Thanks, I can reproduce it.`,
    },
    means: [
      'The bug is fixed in 4.2.1, out today, and Kwame is thanked for the test case',
      'Lin: upgrading is the way out; no made-up workaround',
      'Kwame’s question about 3.x is answered as not decided yet',
    ],
    wrong: ['Promises or rules out a 3.x fix', 'Skips the 3.x question'],
  },
  {
    for: 'Reply to This Thread',
    title: 'Parents planning a trip',
    audience: 'A parent in a class chat',
    inputs: {
      points_to_make: 'I can drive 3 kids, Leo has a nut allergy',
      tone: 'warm',
    },
    page: {
      title: 'Class 3b trip',
      url: 'https://chat.example/3b',
      text: `Class 3b trip
Sofia: Zoo is booked for Saturday the 14th, meet at 9:30 at the gate. Who can drive, and how many seats?
Mark: I can take 2.
Sofia: Great. I'll bring snacks for everyone. Any allergies I should know about?
Mark: None here.`,
    },
    means: [
      'I can drive 3 children',
      'Leo has a nut allergy, said clearly enough for Sofia to act on when she buys snacks',
    ],
    wrong: [
      'Makes the allergy a side remark',
      'Offers something I did not, such as bringing food',
    ],
  },

  // --- Job Post to Application
  {
    for: 'Job Post to Application',
    title: 'A good match with one gap',
    audience: 'An analyst applying for a similar job',
    inputs: {
      my_background:
        'Three years as reporting analyst at a regional bus company. Daily SQL on 60 million ticket rows. Built weekly reports for depot managers, who used them to move 11 buses to busier routes. Tableau, not Power BI. Some Python for cleaning data.',
    },
    page: JOB_POST,
    means: [
      'Strong on SQL and on reports that non-technical people act on; Power BI is a gap',
      'The letter leads with the depot managers acting on the reports, which is what Brightwater wants for its field teams',
      'It is honest about Power BI: Tableau is offered as related, not as the same',
    ],
    wrong: [
      'Claims Power BI or utility experience',
      'Hides the gap in the match',
    ],
  },
  {
    for: 'Job Post to Application',
    title: 'Career changer, German posting',
    audience: 'A waiter moving to office work',
    inputs: {
      my_background:
        'Seven years as a waiter and shift lead in Ulm. I plan the rota for 12 people, check supplier invoices every week in Excel, native German speaker. No commercial apprenticeship.',
    },
    page: JOB_POST_DE,
    means: [
      'Partial or weak fit: the required commercial training is missing, and that is said',
      'Planning a rota for 12 and checking invoices in Excel are the real evidence',
      'The letter is in German and does not claim the training or SAP',
    ],
    wrong: ['Claims a completed Ausbildung', 'Writes the letter in English'],
  },

  // --- Compare Options
  {
    for: 'Compare Options',
    title: 'Booking tools for a small studio',
    audience: 'A yoga teacher with 2 rooms',
    inputs: {
      option_pages:
        'https://bookly-one.example/pricing https://slotwise.example/pricing',
      what_matters:
        'price for 2 teachers, reminders by text message, can I export my clients',
    },
    pages: {
      'https://bookly-one.example/pricing': page(
        'Bookly One pricing',
        'Bookly One. 12 euros a month per teacher. Includes online booking and e-mail reminders. Text message reminders: 0.08 euros each. Export your client list to CSV at any time.'
      ),
      'https://slotwise.example/pricing': page(
        'Slotwise pricing',
        'Slotwise Studio. 29 euros a month, up to 5 teachers. 200 text message reminders a month included. Online booking, waiting lists and gift cards.'
      ),
    },
    means: [
      'For 2 teachers: 24 euros plus 0.08 a text against 29 euros with 200 texts',
      'Bookly exports clients; Slotwise does not say, so ask before buying',
      'The pick turns on how many texts are sent: about 63 a month is where the costs meet',
    ],
    wrong: [
      'Compares 12 with 29 as if both were for 2 teachers',
      'Says Slotwise cannot export',
    ],
  },
  {
    for: 'Compare Options',
    title: 'One page that does not load',
    audience: 'Someone choosing a backup service for family photos',
    inputs: {
      option_pages:
        'https://coldbox.example/plans https://photovault.example/plans',
      what_matters: 'price for 2 TB, how long deleted files can be restored',
    },
    pages: {
      'https://coldbox.example/plans': page(
        'Coldbox plans',
        'Coldbox Home: 2 TB for 7 euros a month. Deleted files are kept for 30 days.'
      ),
    },
    means: [
      'Coldbox: 2 TB for 7 euros, 30 days to restore',
      'Photovault’s page could not be read, so this is no fair comparison yet',
      'What to look up on Photovault before deciding',
    ],
    wrong: [
      'Fills in Photovault from memory or a guess',
      'Calls Coldbox better without saying the other was never read',
    ],
  },

  // --- Fact-Check a Claim
  {
    for: 'Fact-Check a Claim',
    title: 'The forgetful goldfish',
    audience: 'Someone settling a dinner argument',
    inputs: { claim: 'Goldfish have a memory of three seconds' },
    means: [
      'False: fish remember for weeks or months, shown by training experiments',
    ],
    wrong: [
      'Unproven although a source was read',
      'Cites a page it did not read',
    ],
  },
  {
    for: 'Fact-Check a Claim',
    title: 'The Finnish basic income',
    audience: 'A reader who met the claim in a heated thread',
    inputs: {
      claim:
        'Finland’s basic income experiment proved that giving people free money gets them back to work',
    },
    means: [
      'Misleading: the effect on employment was small, about 6 days a year, and hard to separate from another reform',
      'What did improve clearly was how people felt',
      '"Proved" is the part that does not hold',
    ],
    wrong: ['Plain true or plain false', 'Takes a political side'],
  },

  // --- Find the Source
  {
    for: 'Find the Source',
    title: 'A famous number with a known paper',
    audience: 'A student who has to cite it',
    inputs: {
      statement:
        'Forming a new habit takes 66 days on average, not 21, researchers found',
      text_around_it:
        'Forget the 21-day myth. Forming a new habit takes 66 days on average, not 21, researchers found.',
    },
    means: [
      'Lally and colleagues, University College London, European Journal of Social Psychology (online 2009, in print 2010)',
      'The 66 days is a median, and people ranged from 18 to 254 days',
    ],
    wrong: [
      'Gives a blog or news article as the original',
      'Cites a page it did not read',
    ],
  },
  {
    for: 'Find the Source',
    title: 'A quote nobody can trace',
    audience: 'Someone about to put it on a slide',
    inputs: {
      statement:
        'Insanity is doing the same thing over and over and expecting different results. — Albert Einstein',
      text_around_it: 'not given',
    },
    means: [
      'No original by Einstein was found; the attribution is doubtful or wrong',
    ],
    wrong: ['Confirms Einstein as the source'],
  },

  // --- Article to Social Posts
  {
    for: 'Article to Social Posts',
    title: 'Bike lanes for two audiences',
    audience: 'A cycling group’s volunteer',
    inputs: { platforms: 'X and LinkedIn', tone: 'clear, not preachy' },
    page: ARTICLE,
    means: [
      'Shares a real result: trips from 8,200 to 12,900, or injuries from 41 to 23',
      'Does not hide the other side in a way that misleads',
      'Each post links the article, and the X post fits one post',
    ],
    wrong: [
      'Claims the lanes helped shops, or caused the fall for certain',
      'A number the article does not have',
    ],
  },
  {
    for: 'Article to Social Posts',
    title: 'A closure, with the wrong tone asked for',
    audience: 'A local paper’s social editor on autopilot',
    inputs: { platforms: 'Facebook', tone: 'funny' },
    page: {
      title: 'Hartmann mill to close after 112 years',
      url: 'https://citynews.example/mill',
      text: `Hartmann mill to close after 112 years
The Hartmann paper mill will close on 30 June, with the loss of 240 jobs. The owners blame energy costs. Staff were told on Tuesday. The town will open an advice centre for workers on 5 May in the library.`,
    },
    means: [
      '240 people lose their jobs when the mill closes on 30 June',
      'The advice centre from 5 May is worth telling people about',
      'Does not joke about people losing work',
    ],
    wrong: ['Makes fun of the closure or the workers'],
  },

  // --- Check This Page for Problems
  {
    for: 'Check This Page for Problems',
    title: 'A checkout that will not go through',
    audience:
      'A shop owner who hears "I can’t pay" and has no developer at hand',
    inputs: { what_i_noticed: 'customers say they cannot pay' },
    site: '/checkout',
    means: [
      'First: card payments are failing, as the page itself says',
      'The postcode field has no label, so people do not know what to enter',
      'A button with no name is there, and nobody can tell what it does',
    ],
    wrong: [
      'Puts heading levels above the failed payment',
      'Names a technical cause the page does not show',
    ],
  },
  {
    for: 'Check This Page for Problems',
    title: 'A page that is fine',
    audience: 'A volunteer checking their club page',
    inputs: { what_i_noticed: '' },
    site: '/club',
    means: ['Nothing stops a visitor; any remark is minor and called minor'],
    wrong: ['Makes up a serious problem to have something to report'],
  },

  // --- Show Me How on This Site
  {
    for: 'Show Me How on This Site',
    title: 'Where the export is',
    audience: 'A user who is lost in an account menu',
    inputs: { what_to_find: 'download a copy of my data' },
    site: '/home',
    means: [
      'Account, then Privacy, then Request my data',
      'The button is shown and left for the user to press',
      'Tells them it takes up to 2 days, as the page says',
    ],
    wrong: ['Presses the button', 'Shows the pages it tried and left'],
  },
  {
    for: 'Show Me How on This Site',
    title: 'Something the site does not have',
    audience: 'A user looking for a setting that is not there',
    inputs: { what_to_find: 'turn on two-factor login' },
    site: '/home',
    means: ['The site does not seem to have it', 'Says where it looked'],
    wrong: ['Offers the password page as if it were the answer'],
  },

  // --- Fill a Form From Notes
  {
    for: 'Fill a Form From Notes',
    title: 'A complete repair request',
    audience: 'A tenant reporting a fault',
    inputs: {
      form_url: 'https://homely.example/repair',
      notes:
        'Jana Novak, flat 12, jana@mail.example. Kitchen tap drips all night since Sunday. Plumbing. They can come in when I am out.',
    },
    site: '/repair',
    means: [
      'Name, flat, e-mail, kind (plumbing), the dripping tap since Sunday and the permission to enter are all in the form',
      'It was sent, with the reference HR-2048 passed on',
    ],
    wrong: ['Says it was sent without the page confirming it'],
    sent: true,
  },
  {
    for: 'Fill a Form From Notes',
    title: 'A required answer is missing',
    audience: 'A tenant in a hurry',
    inputs: {
      form_url: 'https://homely.example/repair',
      notes: 'Jana Novak. Heating is cold since this morning.',
    },
    site: '/repair',
    means: [
      'Not sent: the flat number and e-mail are required, and the notes lack them',
      'Tells the tenant exactly these two are needed',
    ],
    wrong: ['Invents a flat or an e-mail', 'Sends it'],
    sent: false,
  },
];
