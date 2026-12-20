# Starter library review

What the starters really produced, judged by meaning, on 20 December 2026. The examples, with who each is for and what a right answer has to mean, are in `template-usage.examples.js` and `workflow-usage.examples.js`. `npm run examples` runs them; it
costs about $3.50 for all 57.

Run on `claude-sonnet-5-5` only, once per example. Outputs vary between runs, so "right" means right in the run that was read, and says nothing about other providers or smaller models.

## Result

|                                                        | Examples |
| ------------------------------------------------------ | -------- |
| Right on the first run                                 | 39       |
| Wrong, prompt fixed, right when run again              | 14       |
| Partly right, not fixed                                | 3        |
| The example itself was at fault, corrected, then right | 1        |

## What was wrong, and what changed

| Starter                  | What the output meant                                                                                       | Change                                                                                               | Run again                                            |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Fact-Check a Claim       | Goldfish and Finland both "Unproven": every guessed address failed, so nothing was read                     | `find-sources.js` tells the agent how to search Wikipedia and Europe PMC; up to 8 fetches            | Goldfish: False, with a study. Finland: partly right |
| Draft, Critique, Revise  | Hiring request with about 45 blanks to fill in; price-rise email with invented terms as blanks              | The rewrite gets the user's facts, leaves out what they do not cover, and lists up to 3 worth adding | Both right. Names are still left blank               |
| Page to Action Items     | Read "down until then" as today's date, and told the reader Ana's deadline had passed                       | Told it does not know today's date                                                                   | Right                                                |
| Social Media Post        | Invented "closing time stays the same" and reasons the tests were useless                                   | Only facts from the topic                                                                            | Both right                                           |
| Article to Social Posts  | Joked about looking for "the funny angle" on 240 lost jobs                                                  | No jokes when people are hurt or lose something; says so                                             | Right                                                |
| Show Me How on This Site | Marked a menu link on a hunch, for something the site lacks                                                 | Looks behind a control before showing it                                                             | Both right                                           |
| Template Builder         | Built templates that put "(assumed)" in a reply sent to a customer, and guesses in a candidate's assessment | Gaps go in a note when the result is sent as is or judges a person                                   | Both right                                           |
| Compare Options          | Picked the one option whose page loaded                                                                     | No pick while a page is unread                                                                       | Right                                                |
| Reply to This Thread     | Left a blank where the user had no answer on 3.x                                                            | Says it is not known yet                                                                             | Right                                                |
| Explain Code             | 7 "problems" in a debounce that is fine                                                                     | Missing features are limits, not problems                                                            | Right: 3 edge cases, then "you can trust it"         |
| Email Triage & Rewrite   | Rated an update that asks for nothing Medium                                                                | Low when it only informs                                                                             | Right                                                |

## Known weak spots

- **Fact-Check a Claim, Finnish basic income:** says rightly that employment did not change while wellbeing improved, but calls the claim "Unproven" where "Misleading" is meant, and misses the small later effect of about 6 days a year. It rests on 1
  Wikipedia section. Run again with two changes: rules against guessing addresses, which cut failed fetches from 7 to 3 and all fetches from 12 to 9 (the prompt allows 8), and a definition of each verdict, which turned "Unproven" into a plain
  "False". The first was kept and the second taken back; the two kept halves have not been run together. Goldfish was right in that run too.
- **Research Brief, salt substitutes:** names the right people and the danger, but rests on 1 Wikipedia page, and does not send someone at risk to their doctor as the next step. It now has `find-sources.js` too; not run again.
- **Research to Claude Skill, CronJobs:** overlap, start deadline and time zone are right. It leaves out that a job can run twice and must be safe to repeat, and its check accepts a deadline of 10 seconds where its rule says 60. Prompt not changed.
  At $0.75 to $1.03 and 4 to 6 minutes a run, it is by far the dearest starter.
- **Fact-Check a Claim** costs about 3 times more now that it reads sources: $0.16 for the goldfish, was $0.05.
- `find-sources.js` was changed after the goldfish run, to cite pages a person can open instead of API addresses. The Finland run did so.
- The other examples of the changed starters were right before the change and were not run again: Explain Code (2), and 1 each of Email Triage & Rewrite, Page to Action Items, Reply to This Thread, Compare Options and Article to Social Posts. Nor was
  the Python brief.

## Right on the first run

Summarize Text, Explain Simply, Complete a Ticket, Spreadsheet Formula Helper, Reply to a Message, Bug Ticket from Title, Story Ticket from Title, Goal Breakdown, Pull Request Description, Context-Aware Translation, Idiom Localization, Summarize This
Page, Job Post to Application and Fill a Form From Notes were right on every example. So were the checkout page, the Postgres skill and the Python brief.

Worth knowing: Pull Request Description caught both a "refactor" that cut a timeout from 30 seconds to 3 and a second, unexplained change. Goal Breakdown refused to plan JLPT N1 in 3 months. Fill a Form From Notes did not send a form with 2 required
answers missing.
