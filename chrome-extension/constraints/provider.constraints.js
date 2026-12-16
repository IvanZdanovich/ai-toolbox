// Boundaries owned by the calls to AI providers, the demo ("mock") one included.
// The demo provider is what the extension falls back to with no API key
// configured, and the only one the e2e suite is allowed to reach.

// Share of demo-provider calls that fail on purpose, so the shipped error
// handling is visible without a real provider. Anything driving the demo
// provider has to tolerate it rather than assert on a single attempt.
export const MOCK_FAILURE_RATE = 0.1;

// Longest reply a provider may write. Models that think before answering spend
// this on the thinking too, so a low value ends in an empty reply.
export const MAX_OUTPUT_TOKENS = 16000;

// How long one request may take before it is given up on.
export const REQUEST_TIMEOUT_MS = 5 * 60 * 1000;

// Requests to paid providers: at most this many per window, then they queue.
export const MAX_REQUESTS_PER_WINDOW = 20;
export const REQUEST_WINDOW_MS = 60 * 1000;

// A provider that answers "busy" (429, 503, 529) is asked again, at most this
// many times in all, after a wait that doubles from the base with random
// jitter. A wait it asks for that is longer than the cap is not sat out: the
// error is shown instead, for the user to decide.
export const RETRY_ATTEMPTS = 3;
export const RETRY_BASE_DELAY_MS = 1000;
export const RETRY_MAX_DELAY_MS = 20 * 1000;
