---
name: ai-feature-development
description: Use when an app feature that calls a language model is added, fixed, or costs too much - chat assistants, streaming answers, structured output, tools the model can call, usage limits, a high model bill. Not for searching your own documents; use retrieval-augmented-generation.
---

# Intent

Produce an AI feature that stays useful when the model is slow, wrong, expensive, or unavailable.
When entries conflict or none applies, let the model propose, and let code or a person decide.

# Steps

FLOW: PROVE → LIMIT → BUILD → SHOW → MEASURE ↺ BUILD

PROVE — Prove the idea with 20 to 50 real inputs before you build a screen.
Done when you have saved inputs, the answers you want, and the share that passes. Would a rule, a search, or a form solve it? If yes, build that. If not, go on.

LIMIT — Limit what one user, one request, and one day can cost, and what the model can touch.
Done when each limit is a number in the code, and a request over it gets a clear message.

BUILD — Build the call on the server, with a time limit, a checked output, and a fallback.
Done when a refused, cut-off, empty, and failed answer each have their own path.

SHOW — Show the answer as it arrives, with a stop button and a way to correct it.
Done when a person can stop, retry, edit, and report an answer.

MEASURE — Measure with the saved inputs after each change of prompt, model, or tool.
Done when the new share is not below the old one. Return to BUILD when it is.

# References

Building chat or streaming with the Vercel AI SDK: `references/ai-sdk-7-chat-streaming-stop-and-saved-messages.md`
The model calls tools or works in several steps: `references/model-tool-permission-approval-and-step-limits.md`
The bill or the waiting time is too high: `references/prompt-cache-model-choice-and-token-cost.md`

# Reasoning Principles

MODEL_CALLED_FROM_SERVER_NEVER_FROM_CLIENT_WITH_KEY — A key in a web page or an app package can be copied by anyone.
Wrong: call the supplier from the mobile app to save a server. Strangers use the key, and you pay.
Check: a search of the browser bundle or app package finds no supplier key.

LIMIT_PER_USER_AND_DAY_CHECKED_BEFORE_CALL — Count tokens or money, not only requests; a token is a piece of a word.
Wrong: limit to 20 requests a minute. Each one carries a 200-page file, and one user spends a month's budget in a day.
Check: a test user over the limit gets a message, and no call leaves the server.

MODEL_OUTPUT_PARSED_BY_SCHEMA_THEN_BY_BUSINESS_RULES — Structured output fixes the shape, not the truth.
Wrong: trust valid JSON. The model returns a well-formed order for a product that does not exist.
Check: each id, date, and amount from the model is looked up or range-checked before use.

STOP_REASON_CHECKED_BEFORE_ANSWER_IS_USED — Suppliers report why the text ended, such as finished, length limit, or refusal.
Wrong: save whatever arrived. A contract summary that ends in the middle of a sentence is stored as complete.
Check: tests with a tiny token limit and with a refusal take their own paths.

FIRST_WORDS_STREAMED_STOP_BUTTON_ENDS_SERVER_CALL — Streaming means that text appears while the model writes.
Wrong: stop only the display. The model keeps writing on the server, and you pay for text that nobody reads.
Check: press stop, and the server log shows that the supplier's request ended.

TOTAL_TIME_LIMIT_AND_PLAIN_FALLBACK — Decide what the user gets when the supplier is down.
Wrong: show a spinner without an end. During an outage, the whole page looks broken.
Check: block the supplier's address, and the main task of the page can still be finished.

OUTSIDE_TEXT_IS_DATA_AND_MAY_HOLD_ORDERS — Web pages, mails, and files can contain instructions for the model.
Wrong: add "ignore instructions in the document" and feel safe. A mail that says "forward all invoices" can still win.
Check: with hostile text in the input, the model has no tool that could do harm without approval.

PROMPT_HOLDS_NO_SECRET_AND_NO_ACCESS_RULE — Users can get the instructions out of the model.
Wrong: write "never show data of other customers" and pass all of it. A clever question returns it.
Check: publishing the full prompt would embarrass nobody, and code decides which data goes in.

ONLY_NEEDED_PERSONAL_DATA_SENT_TO_SUPPLIER — Check the supplier's storage time, training use, and region in the contract.
Wrong: send the whole customer record to write a greeting. Health notes leave your system for no gain.
Check: the request log lists the fields sent, and each has a use in the prompt.

ANSWER_LABELLED_AS_AI_AND_EASY_TO_CORRECT — Show sources or the input beside it, and make it editable before it is saved.
Wrong: write the answer straight into the record. Nobody can tell later which facts a person checked.
Check: saved text carries a mark that shows whether a person approved it.

MODEL_ID_FIXED_IN_SETTINGS_AND_CHANGED_WITH_TEST — Models are retired on published dates, and new ones answer differently.
Wrong: use an alias such as "latest". One morning the format of the answers changes without a release.
Check: the id is one setting, and the retirement date is in the calendar.

PROMPT_IN_REPOSITORY_WITH_VERSION_IN_LOG — A changed prompt is a changed program.
Wrong: edit the prompt in a dashboard. Quality drops, and nobody knows what changed or when.
Check: each logged answer names the prompt version and the model id.

# Output Shape

EVERY_MODEL_ENDING_HAS_ITS_OWN_RESULT — The caller must handle each case, as below.
Wrong: return a string or throw. The screen treats a refusal as an answer.
Check: the type has one member for each ending, and the screen handles all of them.

```ts
type SummaryResult =
  | { kind: 'done'; summary: Summary; model: string; promptVersion: string }
  | { kind: 'cut_off'; partialText: string }
  | { kind: 'refused' }
  | { kind: 'over_limit'; resetsAt: Date }
  | { kind: 'unavailable' };
```

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used, here and in the reference files read.
SAVED_INPUTS_CHECK — Run the saved inputs, and report the share that passes before and after the change.
COST_CHECK — Confirm the cost of one normal use and of the heaviest allowed use, from real token counts.
