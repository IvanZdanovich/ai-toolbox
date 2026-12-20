import {
  REQUEST_TIMEOUT_MS,
  RETRY_ATTEMPTS,
  RETRY_BASE_DELAY_MS,
  RETRY_MAX_DELAY_MS,
} from '../../constraints/provider.constraints.js';
import { sleep } from '../helpers.js';

// "Too many requests", "unavailable" and Anthropic's "overloaded": the request
// was turned away before the model ran, so asking again costs nothing twice.
const BUSY_STATUSES = new Set([429, 503, 529]);

// Pulls the most useful message out of an error body, whatever shape it has.
function extractErrorMessage(body, fallback) {
  if (!body) {
    return fallback;
  }
  const candidate =
    body.error?.message ||
    body.message ||
    (typeof body.error === 'string' ? body.error : null) ||
    body.detail;
  return candidate || fallback;
}

// Sends one request and reads its JSON reply, within the time limit, asking
// again while the provider says it is busy. `onWait(ms)` hears about each wait.
export async function requestJson(
  { provider, baseUrl, signal, onWait },
  url,
  init
) {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const stop = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const failure = (error) =>
    describeFailure(error, { provider, baseUrl, stop, timeout });

  for (let attempt = 1; ; attempt += 1) {
    let response;
    try {
      response = await fetch(url, { ...init, signal: stop });
    } catch (error) {
      throw failure(error);
    }

    if (response.ok) {
      try {
        return await response.json();
      } catch (error) {
        // Cancelled or timed out halfway through the body, or not JSON at all.
        throw stop.aborted ? failure(error) : error;
      }
    }

    const body = await response.json().catch(() => null);
    const wait =
      attempt < RETRY_ATTEMPTS ? retryDelay(response, body, attempt) : null;
    if (wait === null) {
      throw new Error(buildHttpError(provider, response, body, baseUrl));
    }
    onWait?.(wait);
    try {
      await sleep(wait, stop);
    } catch (error) {
      throw failure(error);
    }
  }
}

// How long to wait before asking again, or null when asking again won't help:
// not a busy answer, a spent quota or balance, or a wait longer than the cap.
function retryDelay(response, body, attempt) {
  if (
    !BUSY_STATUSES.has(response.status) ||
    /quota|billing|credit|balance/i.test(extractErrorMessage(body, ''))
  ) {
    return null;
  }
  const backoff =
    Math.random() *
    Math.min(RETRY_MAX_DELAY_MS, RETRY_BASE_DELAY_MS * 2 ** attempt);
  const wait = Math.max(
    backoff,
    retryAfterMs(response.headers.get('retry-after')) ?? 0
  );
  return wait <= RETRY_MAX_DELAY_MS ? wait : null;
}

// Retry-After is either seconds or an HTTP date.
function retryAfterMs(value) {
  if (!value) {
    return null;
  }
  const seconds = Number(value);
  if (Number.isFinite(seconds)) {
    return Math.max(0, seconds * 1000);
  }
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : Math.max(0, at - Date.now());
}

// A request that never reached the server rejects with a bare "Failed to
// fetch", which names neither the provider nor the endpoint — and for a local
// provider the usual cause is simply that the server is not running.
function describeFailure(error, { provider, baseUrl, stop, timeout }) {
  const describe = () => {
    if (timeout.aborted) {
      return `${provider.name} did not answer within ${REQUEST_TIMEOUT_MS / 60000} minutes.`;
    }
    if (stop.aborted) {
      return 'Cancelled';
    }
    return provider.local
      ? `Could not reach ${provider.name} at ${baseUrl}. Is the server running?`
      : `Could not reach ${provider.name} at ${baseUrl}: ${error.message}`;
  };
  return new Error(describe(), { cause: error });
}

function buildHttpError(provider, response, body, baseUrl) {
  const fallback = `${provider.name} API error: ${response.status} ${response.statusText}`;
  const message = extractErrorMessage(body, fallback);

  if (provider.local && (response.status === 404 || response.status === 0)) {
    return `${message}\n\nIs ${provider.name} running and the model pulled? Expected endpoint: ${baseUrl}`;
  }

  if (/quota|rate limit/i.test(message)) {
    return `${message}\n\nWait a moment, check your plan's quota, or switch to a smaller model in settings.`;
  }

  // By status first: providers word it differently ("invalid x-api-key").
  if (
    response.status === 401 ||
    /api key|unauthorized|authentication/i.test(message)
  ) {
    return `${message}\n\nVerify your ${provider.name} API key in settings${provider.apiKeyUrl ? ` (${provider.apiKeyUrl})` : ''}.`;
  }

  return message;
}
