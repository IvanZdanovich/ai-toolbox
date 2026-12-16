// Boundaries owned by the agent loop: how long it may run and how much
// tool output it may feed back into the model.

export const MAX_AGENT_ITERATIONS = 10;
export const DEFAULT_AGENT_ITERATIONS = 5;
export const MAX_TOOL_OUTPUT_CHARS = 8000;

// How long the agent waits for a page it fetches.
export const TOOL_FETCH_TIMEOUT_MS = 30 * 1000;

// How many times one chat reply may use a saved template before it has to
// answer.
export const MAX_TEMPLATE_USES_PER_REPLY = 3;

// How much of a fetched page the agent reads before it stops: far more than
// MAX_TOOL_OUTPUT_CHARS, since markup is dropped first, but never a whole
// download of unknown size.
export const MAX_FETCH_BYTES = 2 * 1024 * 1024;
