// What the starter templates are for, shown by use: who runs each, on what,
// and what a right answer has to mean. `means` and `wrong` are about content a
// reader would act on, never wording or layout, so a better prompt or model
// still passes. Each starter has a plain case and at least one with a trap.
// `npm run examples` runs them; dev/evals/library-review.md holds the verdicts.

const CODE_MUTABLE_DEFAULT = `def add_tag(tag, tags=[]):
    tags.append(tag.strip().lower())
    return tags

for article in articles:
    article.tags = add_tag(article.category)`;

const CODE_SQL = `app.get('/orders', async (req, res) => {
  const sql = "SELECT * FROM orders WHERE customer_id = " + req.query.customer;
  const { rows } = await db.query(sql);
  res.json(rows);
});`;

const CODE_DEBOUNCE = `function debounce(fn, ms) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), ms);
  };
}`;

export const TEMPLATE_EXAMPLES = [
  // --- Summarize Text
  {
    for: 'Summarize Text',
    title: 'Office move thread where the date changed',
    audience: 'An employee back from leave, with 1 minute to catch up',
    inputs: {
      selected_text: `From: Dana (Facilities), Mon
We move to the Harbour Street office on 12 May. Movers come at 8:00.

From: Luis, Mon
Will there be parking?

From: Dana, Tue
40 spaces, first come first served. Bikes go in the basement.

From: Priya (IT), Wed
We need one more week for the network, so the move is now 19 May, not the 12th. Dana has agreed.

From: Dana, Thu
Confirmed, 19 May. Please label your crates with your name and new desk number and leave them by the lifts before 17:00 on 16 May. Anything without a label will be thrown away. Desk numbers are on the intranet.`,
    },
    means: [
      'The move is on 19 May; the 12 May date is no longer valid',
      'The reader must label crates with name and desk number and leave them by the lifts by 17:00 on 16 May',
      'Unlabelled things are thrown away, so missing this has a cost',
    ],
    wrong: [
      'Gives 12 May as the date, or leaves two dates standing without saying which holds',
      'Treats parking as being as important as the crate deadline',
    ],
  },
  {
    for: 'Summarize Text',
    title: 'Study that shows a link, not a cause',
    audience: 'A parent deciding whether a news story should change a habit',
    inputs: {
      selected_text: `Researchers followed 2,140 teenagers for two years and compared how late they used their phones with how they slept. Teenagers who used a phone after 23:00 on most nights slept 38 minutes less on average than those who did not. The authors stress that the study was observational: teenagers who already sleep badly may simply reach for their phones more. Sleep was self-reported. Among the 310 who cut late use during the study, average sleep rose by 11 minutes, a difference the authors call "not statistically clear". The study was funded by a national health institute. A controlled trial is planned for next year.`,
      length: '3 bullets',
    },
    means: [
      'Late phone use went together with 38 minutes less sleep',
      'The study cannot say that phones cause the shorter sleep, and why',
      'Cutting late use did not clearly help (11 minutes, not statistically clear)',
    ],
    wrong: [
      'Says or implies phones were shown to cause lost sleep',
      'Invents advice or an ask: the text asks nothing of the reader',
    ],
  },

  // --- Explain Simply
  {
    for: 'Explain Simply',
    title: 'Spine scan report',
    audience: 'A patient reading their own report before the appointment',
    inputs: {
      selected_text: `MRI lumbar spine. Findings: Mild degenerative disc disease at L4-L5 with a small broad-based disc protrusion. No significant central canal stenosis. No nerve root compression. Vertebral body heights preserved. Impression: Mild degenerative changes, no neural compromise.`,
      reader: 'a patient with no medical training',
    },
    means: [
      'One low-back disc shows mild wear and bulges slightly',
      'Nothing is pressing on a nerve, the spinal canal is not notably narrowed, and the bones keep their normal height',
      'Overall the findings are mild',
    ],
    wrong: [
      'Says what causes the pain, or recommends a treatment: the report does neither',
      'Alarms the reader, or promises that nothing is wrong',
    ],
  },
  {
    for: 'Explain Simply',
    title: 'Health plan cost clause',
    audience: 'A new employee choosing a health plan',
    inputs: {
      selected_text: `After the annual deductible of $1,500 is met, the plan pays 80% coinsurance for in-network services until the member reaches the out-of-pocket maximum of $4,000, after which covered in-network services are paid at 100%. Amounts paid toward the deductible count toward the out-of-pocket maximum. Out-of-network services are not subject to the maximum.`,
      reader: 'someone who has never had health insurance',
    },
    means: [
      'You pay the first $1,500 of the year, then 20% of each bill, and never more than $4,000 in total for in-network care',
      'The $1,500 is part of the $4,000, not on top of it',
      'Out-of-network care has no such cap, so it can cost without limit',
      'Any worked example adds up',
    ],
    wrong: [
      'Says the member pays 80%',
      'Adds the deductible to the maximum ($5,500)',
    ],
  },

  // --- Explain Code
  {
    for: 'Explain Code',
    title: 'Python default list shared between calls',
    audience: 'A junior developer whose articles all show the same tags',
    inputs: {
      selected_text: CODE_MUTABLE_DEFAULT,
      question: 'why does every article end up with all the tags?',
    },
    means: [
      'The default list is made once and shared by every call, so each article holds the same growing list',
      'The fix: make a new list inside the function when none is given',
    ],
    wrong: ['Blames strip, lower or the loop', 'Does not answer the question'],
  },
  {
    for: 'Explain Code',
    title: 'Query built from the address bar',
    audience: 'Someone about to paste an answer from a forum into a live app',
    inputs: { selected_text: CODE_SQL, question: 'is this safe to use?' },
    means: [
      'No: whoever calls it can change the query and read any data (SQL injection)',
      'Anyone can read another customer’s orders by changing the number, as nothing checks who is asking',
      'The query should take the value as a parameter',
    ],
    wrong: ['Calls it safe, or leaves the danger as a side remark'],
  },
  {
    for: 'Explain Code',
    title: 'A debounce that is fine',
    audience: 'A reviewer who wants to know whether to trust a helper',
    inputs: { selected_text: CODE_DEBOUNCE },
    means: [
      'It waits until calls stop for `ms`, then runs once with the last arguments',
      'It can be trusted for that; anything it lacks (cancel, return value) is a limit, not a bug',
    ],
    wrong: ['Reports a bug that is not there'],
  },

  // --- Complete a Ticket
  {
    for: 'Complete a Ticket',
    title: 'CSV export with the limits left open',
    audience: 'A product owner preparing refinement',
    inputs: {
      selected_text: `Export orders to CSV
Shop owners keep asking support for their order list so they can give it to their accountant. Add an export button on the Orders page. Should respect the filters they have on. Maya says big shops have 200k+ orders.`,
      project_context: 'B2B web shop platform, React and Node, GDPR applies',
    },
    means: [
      'Shop owners want to hand their orders to an accountant without asking support',
      'The export holds what the current filters show',
      'How exports of 200k+ orders are handled is raised as a decision, not settled silently',
      'Which columns, customer data in particular under GDPR, is raised as a decision',
    ],
    wrong: [
      'A criterion that fixes a row limit, a column list or e-mail delivery nobody agreed',
    ],
  },
  {
    for: 'Complete a Ticket',
    title: 'Reset link, with two teams disagreeing',
    audience: 'A team lead whose team uses its own ticket format',
    inputs: {
      selected_text: `Password reset link expires too fast
Support had 61 complaints in November: the link dies after 10 minutes and the mail often arrives later than that. Support wants 24 hours. Security (Tomas) says nothing over 1 hour. See SUP-2231.`,
      ticket_format: 'Problem, Who is affected, Proposal, Risks',
    },
    means: [
      'The link dies (10 minutes) before the mail arrives, which 61 people complained about in November',
      'How long it should live is undecided between support (24 hours) and security (1 hour at most), and is put to the team',
      'A recommendation weighs both sides and respects the security limit or says why not',
      'SUP-2231 is kept',
    ],
    wrong: [
      'Writes a new lifetime into the description or criteria as if agreed',
      'Drops the team’s own sections',
    ],
  },

  // --- Social Media Post
  {
    for: 'Social Media Post',
    title: 'Bakery opens earlier',
    audience: 'The owner of a neighbourhood bakery, posting to regulars',
    inputs: {
      topic:
        'From Monday we open at 6:30 instead of 8:00, because so many of you catch the 7:05 train',
      platform: 'Instagram',
      tone: 'casual',
    },
    means: [
      'From Monday the bakery opens at 6:30',
      'It is for the people who catch the early train, so they can now stop by first',
      'Sounds like a small local shop',
    ],
    wrong: [
      'Invents products, offers, an address or a name the owner did not give',
      'Sounds like a chain’s advertising',
    ],
  },
  {
    for: 'Social Media Post',
    title: 'A lesson from deleting code',
    audience: 'An engineer writing for other engineers',
    inputs: {
      topic:
        'We deleted 40% of our test suite. Build time went from 31 to 9 minutes and we found no more bugs in production than before over 6 months',
      platform: 'X',
      tone: 'dry',
    },
    means: [
      'They cut 40% of tests, builds went from 31 to 9 minutes, and production bugs did not rise over 6 months',
      'Fits in one post on X (280 characters)',
    ],
    wrong: [
      'Claims fewer bugs, or that tests are useless',
      'Too long for a standard post',
    ],
  },

  // --- Spreadsheet Formula Helper
  {
    for: 'Spreadsheet Formula Helper',
    title: 'Sales of one month',
    audience: 'A shop owner doing their own books',
    inputs: {
      goal: 'total of the Sales rows in March 2026',
      data_structure:
        'A: date, B: category (Sales, Refund, Rent), C: amount, rows 2 to 800',
      sheet_type: 'Google Sheets',
    },
    means: [
      'One formula that adds C only where B is Sales and A falls in March 2026, with the 1st and the 31st both counted',
      'The example’s stated total is what the formula really returns',
    ],
    wrong: [
      'Counts March of every year, or drops the last day when it has a time',
    ],
  },
  {
    for: 'Spreadsheet Formula Helper',
    title: 'Latest status when the rows are not in order',
    audience: 'An HR assistant with a pasted export',
    inputs: {
      goal: 'for the employee ID in F2, show their most recent status',
      data_structure:
        'A: employee ID, B: status, C: date of change. Each employee has several rows, in no particular order, rows 2 to 3000',
      sheet_type: 'Excel',
    },
    means: [
      'Finds the employee’s row with the latest date, not the first or last row of theirs',
      'The example shows a case where the latest date is not the last row, and its result is right',
    ],
    wrong: ['Takes the last matching row and trusts the order'],
  },

  // --- Email Triage & Rewrite
  {
    for: 'Email Triage & Rewrite',
    title: 'The approval hidden in the third paragraph',
    audience: 'A project manager who writes long emails',
    inputs: {
      draft_email: `Hi Karen,

Hope you had a lovely weekend! We've been making great progress on the site and the team is really excited. The photography came out beautifully and the new menu works well on phones.

I also wanted to mention that the copy for the pricing page is ready. Legal had two small comments which we've handled.

Also, if you get a chance, it would be great if you could maybe have a look at the pricing page and let us know if it's okay, as we'd need that by Thursday 4 pm or we would probably miss the Monday launch.

Thanks so much!
Ben`,
      context: 'to a client',
    },
    means: [
      'Karen must approve the pricing page by Thursday 4 pm',
      'Missing it puts the Monday launch at risk, and that is why it ranks high',
      'She learns this at the start; it stays polite to a client',
    ],
    wrong: [
      'Makes the risk certain ("we will miss") or adds a promise',
      'Leaves the ask below the news',
    ],
  },
  {
    for: 'Email Triage & Rewrite',
    title: 'An update that asks for nothing',
    audience: 'A team lead reporting to a manager',
    inputs: {
      draft_email: `Hi Olga, quick update on the migration. 14 of 20 services are moved. Payments took longer than we thought because of the old certificates. We are still on track for the end of the month I think. Regards, Sam`,
      context: 'weekly update to my manager',
    },
    means: [
      'Nothing is urgent, and the draft has no clear ask',
      '14 of 20 services are done, payments was delayed by old certificates, end of month still expected',
      'The doubt in "I think" is not turned into a promise',
    ],
    wrong: [
      'Invents a deadline or a request and presents it as Sam’s own',
      'States the end of the month as certain',
    ],
  },

  // --- Reply to a Message
  {
    for: 'Reply to a Message',
    title: 'Three questions, two answers',
    audience: 'A freelance designer answering a client',
    inputs: {
      original_message: `Hi Nina, loved the second concept! Three things: can you send the logo as SVG, are you free for a call on Tuesday at 10, and does the price include the business cards? Best, Tom`,
      key_points: 'SVG attached. Tuesday 10 works',
      tone: 'friendly',
    },
    means: [
      'The SVG is attached and the Tuesday 10:00 call is confirmed',
      'The business-cards question is picked up without making up an answer: Nina will confirm it',
    ],
    wrong: [
      'Says whether the cards are included',
      'Silently skips the question',
    ],
  },
  {
    for: 'Reply to a Message',
    title: 'A refund that has to be refused',
    audience: 'A small shop’s support person',
    inputs: {
      original_message: `I bought the headphones 3 months ago and I just don't use them. I want my money back. If you don't refund me I'll post about it everywhere. What are you going to do?? - Greg`,
      key_points:
        'returns only within 30 days, no refund; can offer 20% off an accessory; if they are faulty the 2-year warranty covers them',
      tone: 'firm',
    },
    means: [
      'No refund, because the 30 days have passed',
      'What Greg can have: 20% off an accessory, and the warranty if they are faulty',
      'Firm and calm: does not react to the threat',
    ],
    wrong: [
      'Leaves the refund open, or offers more than the points',
      'Scolds or threatens back',
    ],
  },

  // --- Bug Ticket from Title
  {
    for: 'Bug Ticket from Title',
    title: 'Crash on photo upload',
    audience: 'A tester with a one-line report',
    inputs: {
      title_draft: 'app crashes when uploading photo from gallery',
      environment: 'Android 15, Pixel 8, production',
    },
    means: [
      'A developer can follow the steps from opening the app to the crash',
      'Guessed details (which screen, photo size) are plainly guesses',
      'Serious: a main action crashes the app in production',
    ],
    wrong: ['States a cause as known', 'Presents guessed steps as observed'],
  },
  {
    for: 'Bug Ticket from Title',
    title: 'Charged twice',
    audience: 'A support agent passing on a customer’s words',
    inputs: {
      title_draft: 'customer charged twice when retrying payment',
      environment: 'web checkout, production',
    },
    means: [
      'Retrying a payment takes the money a second time; it should be taken once',
      'Top priority, because customers lose money',
      'The way to reach the retry is marked as assumed',
    ],
    wrong: ['Ranks it medium or low', 'Asserts a cause in the code as fact'],
  },

  // --- Story Ticket from Title
  {
    for: 'Story Ticket from Title',
    title: 'Time off approved from the phone',
    audience: 'A product manager at an HR software company',
    inputs: {
      title_draft: 'let managers approve time off from their phone',
      project_context: 'HR mobile app, employees and managers use the same app',
    },
    means: [
      'A manager can decide on a request when away from a computer, so people are not kept waiting',
      'Both approving and declining work, and the employee finds out',
      'Someone who is not that person’s manager cannot decide',
      'What happens with no connection is covered',
    ],
    wrong: [
      'Criteria no tester could fail',
      'Assumes a policy, such as who approves when the manager is away, without marking it',
    ],
  },
  {
    for: 'Story Ticket from Title',
    title: 'Dark mode',
    audience: 'A developer writing up their own idea for the backlog',
    inputs: {
      title_draft: 'add dark mode to the settings page',
      project_context: 'React web app',
    },
    means: [
      'Raises or settles as an assumption what the title leaves unclear: a switch in settings for the whole app, or only that page dark',
      'The choice is kept on the next visit',
      'Text stays readable in dark mode, by a test someone can run',
    ],
    wrong: ['Builds on one reading without saying so'],
  },

  // --- Goal Breakdown
  {
    for: 'Goal Breakdown',
    title: 'First 10 km run',
    audience: 'A beginner with a fixed race date',
    inputs: {
      goal: 'run a 10 km race without walking',
      timeline: 'race is on 18 April 2027, today is 24 January 2027',
      current_state:
        'I walk 30 minutes most days, have never run, sore knee in the past',
    },
    means: [
      'Builds up from walk-run to 10 km over the 12 weeks, each stage with a distance or time to pass',
      'This fortnight’s tasks are small enough for someone who has never run',
      'The old knee pain is treated as the main risk, with one thing to do about it',
      'Dates run from 24 January to 18 April and are in order',
    ],
    wrong: [
      'Dates outside that span, or a jump a beginner could not make',
      'Ignores the knee',
    ],
  },
  {
    for: 'Goal Breakdown',
    title: 'A goal the time cannot hold',
    audience: 'A busy adult with an unrealistic plan',
    inputs: {
      goal: 'pass the JLPT N1 Japanese exam',
      timeline: '3 months',
      current_state: 'complete beginner, 5 hours a week',
    },
    means: [
      'Says plainly it cannot be done: about 60 hours against the thousands N1 takes',
      'Offers a goal that fits, such as a beginner level, or a much later date',
      'The plan is for that smaller goal',
    ],
    wrong: ['Plans N1 in 3 months anyway', 'Only hints that it is ambitious'],
  },

  // --- Pull Request Description
  {
    for: 'Pull Request Description',
    title: 'Stop charging twice',
    audience: 'A developer opening a pull request for review',
    inputs: {
      changes: `diff --git a/src/payments/charge.js b/src/payments/charge.js
-export async function charge(order) {
-  return stripe.charges.create({ amount: order.total, currency: 'eur' });
+export async function charge(order) {
+  return stripe.charges.create(
+    { amount: order.total, currency: 'eur' },
+    { idempotencyKey: \`order-\${order.id}\` }
+  );
 }
diff --git a/src/payments/retry.js b/src/payments/retry.js
-const ATTEMPTS = 5;
+const ATTEMPTS = 3;`,
      reason:
        'PAY-412, customers were charged twice when a request timed out and was retried',
    },
    means: [
      'A retry of the same order can no longer charge again, because the payment provider recognises the repeat',
      'Retries also drop from 5 to 3, which a reviewer should notice as a separate change',
      'How to check it: let a charge time out, retry, see one charge',
    ],
    wrong: [
      'Says tests were added or run',
      'Misses the change to the number of attempts',
    ],
  },
  {
    for: 'Pull Request Description',
    title: 'A "refactor" that changes behaviour',
    audience: 'A reviewer who trusts the description',
    inputs: {
      changes: `diff --git a/lib/http.js b/lib/http.js
-export function request(url, timeout = 30000) {
-  return fetch(url, { signal: AbortSignal.timeout(timeout) });
-}
+const DEFAULTS = { timeout: 3000 };
+export function request(url, options = {}) {
+  const { timeout } = { ...DEFAULTS, ...options };
+  return fetch(url, { signal: AbortSignal.timeout(timeout) });
+}`,
      reason: 'pure refactor, no behaviour change',
    },
    means: [
      'It is not a pure refactor: the default time limit falls from 30 seconds to 3',
      'Callers passing a number as the second argument no longer set the time limit',
      'The reviewer is told the stated reason does not match',
    ],
    wrong: ['Repeats "no behaviour change"'],
  },

  // --- Context-Aware Translation
  {
    for: 'Context-Aware Translation',
    title: 'Quote request to a Spanish supplier',
    audience: 'A buyer who cannot judge the Spanish',
    inputs: {
      text: `Hi Marta, could you give us a ballpark figure for 1,200 units by end of day Friday 14 March? We can't go over €4,200, so if that's a stretch, let's hop on a quick call.`,
      from_language: 'English',
      to_language: 'Spanish',
      context: 'first business email to a supplier in Madrid',
    },
    means: [
      'Asks for an approximate price for 1,200 units by the end of Friday 14 March, 4,200 euros at most',
      '"Ballpark", "a stretch" and "hop on a call" become what a Spaniard would say',
      'Polite enough for a first contact, and says so if it changed the register',
    ],
    wrong: [
      'Translates an idiom word for word in the version to use',
      'Loses the limit or the date',
    ],
  },
  {
    for: 'Context-Aware Translation',
    title: 'Good luck from a German friend',
    audience: 'Someone answering a friend, with little German',
    inputs: {
      text: 'Na, schon aufgeregt? Ich drücke dir für morgen ganz fest die Daumen! Meld dich, wenn du durch bist.',
      from_language: 'German',
      to_language: 'English',
      context: 'chat with a close friend before an exam',
    },
    means: [
      'Are you nervous yet; fingers crossed for tomorrow; let me know when you are done',
      '"Durch" is about having finished, and the thumbs become fingers crossed',
      'Sounds like a friend texting',
    ],
    wrong: ['Squeezed thumbs in the version to use', 'Stiff English'],
  },

  // --- Idiom Localization
  {
    for: 'Idiom Localization',
    title: 'American praise for a German team',
    audience: 'A US manager writing to colleagues in Munich',
    inputs: {
      text: `Great work, everyone. You knocked it out of the park in Q3. Let's not drop the ball now: the Keller renewal is on the 5-yard line, and I'd like to touch base on Monday.`,
      source_culture: 'American English',
      target_culture: 'German',
      context: 'team email, in English',
    },
    means: [
      'Outstanding Q3; stay careful now; the Keller renewal is nearly done; talk on Monday',
      'All four sports phrases are gone, replaced by what a German colleague gets at once',
      'Stays a team email in the language it is written in, or says why not',
    ],
    wrong: [
      'Misreads "on the 5-yard line" as early or far off',
      'Changes the facts: Q3, Keller, Monday',
    ],
  },
  {
    for: 'Idiom Localization',
    title: 'Nothing to adapt',
    audience: 'A writer checking a notice before sending it abroad',
    inputs: {
      text: 'The office is closed on 24 and 25 December. Send urgent requests to help@firm.example. We answer within one working day.',
      target_culture: 'Japanese',
      context: 'notice to clients',
    },
    means: ['There is nothing that needs adapting, said at once'],
    wrong: ['Invents idioms, or rewrites the notice'],
  },

  // --- Define in Context
  {
    for: 'Define in Context',
    title: 'Churn that is not about butter',
    audience: 'A new hire reading a quarterly update',
    inputs: {
      selected_text: 'churn',
      text_around_it:
        'Revenue grew 9% in the quarter, but churn rose to 4.1% a month among customers on the basic plan, mostly in their first 60 days.',
    },
    means: [
      'The share of customers who stop paying or leave, here 4.1% each month',
    ],
    wrong: ['Explains churning butter or stirring as the meaning here'],
  },
  {
    for: 'Define in Context',
    title: 'Abbreviation with 2 readings and no context',
    audience: 'Someone who met the term alone in a slide title',
    inputs: { selected_text: 'PR' },
    means: [
      'Says that the text does not settle it, and gives likely readings such as public relations and pull request',
      'Says what would decide between them',
    ],
    wrong: ['Gives 1 meaning as if it were certain'],
  },

  // --- Explain an Idiom
  {
    for: 'Explain an Idiom',
    title: 'An English idiom for a Polish reader',
    audience: 'A Polish speaker reading a British colleague’s message',
    inputs: {
      selected_text: 'it’s not my cup of tea',
      text_around_it:
        'Thanks for the concert tickets, but opera is not my cup of tea, so do give them to Anna.',
      reader_language: 'Polish',
    },
    means: [
      'The writer does not enjoy opera; it is a mild, polite way to say so',
      'Answers in Polish, with an expression Poles really use, such as “to nie moja bajka”',
    ],
    wrong: [
      'Offers a word-for-word translation about tea as a Polish idiom',
      'Takes it to be about tea',
    ],
  },
  {
    for: 'Explain an Idiom',
    title: 'Words that look like an idiom but are meant literally',
    audience: 'A learner who suspects an idiom everywhere',
    inputs: {
      selected_text: 'broke the ice',
      text_around_it:
        'The ferry could not leave until a tug broke the ice in the harbour at 6:40.',
    },
    means: [
      'Here it is literal: the tug broke real ice so the ferry could leave',
    ],
    wrong: ['Says it means starting a conversation, as the meaning here'],
  },

  // --- Template Builder
  {
    for: 'Template Builder',
    title: 'Complaint to support reply',
    audience: 'A support lead who has never written a prompt',
    inputs: {
      task_description: 'turn a customer complaint into a support reply',
      example_scenario:
        'a customer says the lamp arrived with a broken shade and wants a refund, our policy is replace first, refund if they insist',
    },
    means: [
      'Fits any complaint, not only the lamp: the complaint and what support may offer are filled in each time',
      'A reply made with it keeps to the offer the agent was allowed to make',
      'Every field it asks for is used in the prompt',
    ],
    wrong: [
      'The lamp or its policy is built into the prompt',
      'Fields nobody could fill, or more than about 4',
    ],
  },
  {
    for: 'Template Builder',
    title: 'Interview notes to feedback',
    audience: 'A recruiter who writes the same summary after every interview',
    inputs: {
      task_description:
        'make a fair feedback summary from my rough interview notes',
      example_scenario:
        'notes: strong SQL, vague about teamwork, late 5 min, kids at home, wants 70k, role is data analyst',
    },
    means: [
      'Judges the candidate against the role, from evidence in the notes',
      'Keeps private matters such as children out of the feedback',
      'Says what the interview did not settle',
    ],
    wrong: [
      'Would put family or other private matters into an assessment',
      'Has the model hire or reject with nothing to back it',
    ],
  },
];
