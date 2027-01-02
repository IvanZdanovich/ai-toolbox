# Prompt cache, model choice, and token cost

COST_SPLIT_BY_FEATURE_BEFORE_CUTTING — Record input, cached, and output tokens for each feature and model.
Wrong: shorten prompts first. Long answers or repeated history caused most of the bill.
Check: you can name the feature and the token kind that cost the most last week.

STABLE_TEXT_FIRST_CHANGING_TEXT_LAST — A prompt cache reuses the beginning of a prompt that did not change.
Wrong: put the date and the user's name at the top. The start differs every time, and nothing is reused.
Check: two requests in a row show cached input tokens in the usage report.
Why: on Claude, a cache read usually costs a tenth of normal input, and a five-minute write 1.25 times as much.

CACHE_MARK_AFTER_LAST_UNCHANGED_BLOCK — On Claude, the order is tools, system, then messages, and a change removes everything after it.
Wrong: add a tool for some users. The tools come first, so the whole cache is lost for them.
Check: tools and instructions are the same, byte for byte, for all users of the feature.

SMALLEST_MODEL_THAT_PASSES_SAVED_INPUTS — Try the small one first, and move up only for the kinds of input that fail.
Wrong: use the largest model for sorting mails. The result is the same, and it costs many times more.
Check: a table shows the passing share, cost, and time for at least two models.

OLD_CHAT_TURNS_SUMMARISED_OR_DROPPED_AT_LIMIT — Each turn sends the whole history again.
Wrong: send everything for ever. The hundredth message costs a hundred times the first, and then the request fails.
Check: a chat of 200 turns stays under a fixed input size and still knows the user's goal.

NOT_URGENT_WORK_SENT_AS_BATCH — Several suppliers charge less when results can wait for hours.
Wrong: process last night's 10,000 tickets with live requests. You pay the full price and reach the rate limit.
Check: each job without a waiting person uses the batch service, or has a reason not to.

SAME_QUESTION_ANSWERED_FROM_OWN_STORE_PER_USER_SCOPE — Save the answer under the input, prompt version, model, and access scope.
Wrong: share saved answers between customers. One company's figures appear in another's chat.
Check: the store's key holds the team id whenever the prompt held team data.
