import { REQUEST_TIMEOUT_MS } from '../constraints/provider.constraints.js';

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

// Sends one request and reads its JSON reply, within the time limit.
export async function requestJson({ provider, baseUrl, signal }, url, init) {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const stop = signal ? AbortSignal.any([signal, timeout]) : timeout;

  let response;
  try {
    response = await fetch(url, { ...init, signal: stop });
  } catch (error) {
    throw describeFailure(error, { provider, baseUrl, stop, timeout });
  }

  if (!response.ok) {
    throw new Error(await buildHttpError(provider, response, baseUrl));
  }

  try {
    return await response.json();
  } catch (error) {
    // Cancelled or timed out halfway through the body, or not JSON at all.
    throw stop.aborted
      ? describeFailure(error, { provider, baseUrl, stop, timeout })
      : error;
  }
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

async function buildHttpError(provider, response, baseUrl) {
  const fallback = `${provider.name} API error: ${response.status} ${response.statusText}`;
  let message;

  try {
    message = extractErrorMessage(await response.json(), fallback);
  } catch {
    return fallback;
  }

  if (provider.local && (response.status === 404 || response.status === 0)) {
    return `${message}\n\nIs ${provider.name} running and the model pulled? Expected endpoint: ${baseUrl}`;
  }

  if (/quota|rate limit/i.test(message)) {
    return `${message}\n\nWait a moment, check your plan's quota, or switch to a smaller model in settings.`;
  }

  if (/api key|unauthorized|authentication/i.test(message)) {
    return `${message}\n\nVerify your ${provider.name} API key in settings${provider.apiKeyUrl ? ` (${provider.apiKeyUrl})` : ''}.`;
  }

  return message;
}
