/**
 * provider-http.js: one request to an AI provider, asked again while the
 * provider says it is busy. `fetch` and the wait between attempts are doubled.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  RETRY_ATTEMPTS,
  RETRY_MAX_DELAY_MS,
} from '../../../chrome-extension/constraints/provider.constraints.js';
import {
  answer,
  badKeyReply,
  badKeyReplyWithoutBody,
  badRequestReply,
  busyReply,
  busyReplyAskingToWait,
  overloadedReply,
  remoteProvider,
  spentQuotaReply,
} from '../unit-examples/provider-http.examples.js';

const { sleep } = vi.hoisted(() => ({ sleep: vi.fn() }));
vi.mock('../../../chrome-extension/shared/helpers.js', () => ({ sleep }));

const { requestJson } =
  await import('../../../chrome-extension/shared/ai/provider-http.js');

function respondWith(...replies) {
  const fetch = vi.fn();
  replies.forEach(({ status, body, headers = {} }) =>
    fetch.mockResolvedValueOnce(
      new globalThis.Response(JSON.stringify(body), { status, headers })
    )
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

const send = (options = {}) =>
  requestJson(
    { provider: remoteProvider, baseUrl: 'https://api.example', ...options },
    'https://api.example/chat',
    { method: 'POST' }
  );

describe('ProviderHttp: Given a remote provider', () => {
  beforeEach(() => {
    sleep.mockReset().mockResolvedValue();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('ProviderHttp: When it answers busy, then answers', () => {
    it('ProviderHttp: Then the request is asked again and its answer returned', async () => {
      const fetch = respondWith(busyReply, answer);

      await expect(send()).resolves.toEqual(answer.body);
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('ProviderHttp: Then an overloaded answer is asked again as well', async () => {
      const fetch = respondWith(overloadedReply, answer);

      await send();

      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('ProviderHttp: Then the wait is reported, no longer than RETRY_MAX_DELAY_MS', async () => {
      respondWith(busyReply, answer);
      const onWait = vi.fn();

      await send({ onWait });

      expect(onWait).toHaveBeenCalledTimes(1);
      expect(onWait.mock.calls[0][0]).toBeLessThanOrEqual(RETRY_MAX_DELAY_MS);
    });

    it('ProviderHttp: Then a Retry-After within the cap is waited out in full', async () => {
      respondWith(busyReplyAskingToWait(5), answer);

      await send();

      expect(sleep.mock.calls[0][0]).toBeGreaterThanOrEqual(5000);
    });
  });

  describe('ProviderHttp: When it stays busy', () => {
    it('ProviderHttp: Then it gives up after RETRY_ATTEMPTS and shows the provider’s message', async () => {
      const fetch = respondWith(
        ...Array.from({ length: RETRY_ATTEMPTS }, () => busyReply)
      );

      await expect(send()).rejects.toThrow(/Rate limit reached/);
      expect(fetch).toHaveBeenCalledTimes(RETRY_ATTEMPTS);
    });

    it('ProviderHttp: Then a wait asked for beyond RETRY_MAX_DELAY_MS is not sat out', async () => {
      const fetch = respondWith(
        busyReplyAskingToWait(RETRY_MAX_DELAY_MS / 1000 + 1)
      );

      await expect(send()).rejects.toThrow(/Rate limit reached/);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(sleep).not.toHaveBeenCalled();
    });
  });

  describe('ProviderHttp: When waiting will not help', () => {
    it('ProviderHttp: Then a spent quota is reported at once', async () => {
      const fetch = respondWith(spentQuotaReply);

      await expect(send()).rejects.toThrow(/exceeded your current quota/);
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('ProviderHttp: Then a refused request is reported at once', async () => {
      const fetch = respondWith(badRequestReply);

      await expect(send()).rejects.toThrow(/Invalid model/);
      expect(fetch).toHaveBeenCalledTimes(1);
    });
  });

  describe('ProviderHttp: When it refuses the API key', () => {
    it.each([
      ['in its own words', badKeyReply],
      ['without saying why', badKeyReplyWithoutBody],
    ])(
      'ProviderHttp: Then the user is told to check the key in settings, when it does so %s',
      async (_, reply) => {
        respondWith(reply);

        await expect(send()).rejects.toThrow(
          'Verify your OpenAI API key in settings'
        );
      }
    );
  });

  describe('ProviderHttp: When the run is stopped during a wait', () => {
    it('ProviderHttp: Then it ends as cancelled, without asking again', async () => {
      const fetch = respondWith(busyReply, answer);
      const controller = new AbortController();
      sleep.mockImplementation(async () => {
        controller.abort();
        throw new Error('aborted');
      });

      await expect(send({ signal: controller.signal })).rejects.toThrow(
        'Cancelled'
      );
      expect(fetch).toHaveBeenCalledTimes(1);
    });
  });
});
