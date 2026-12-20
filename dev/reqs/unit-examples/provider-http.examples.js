// What a provider answers to a request, as provider-http.js sees it.

export const remoteProvider = { name: 'OpenAI', local: false };

export const busyReply = {
  status: 429,
  body: { error: { message: 'Rate limit reached for requests' } },
};

export const busyReplyAskingToWait = (seconds) => ({
  ...busyReply,
  headers: { 'retry-after': String(seconds) },
});

export const overloadedReply = {
  status: 529,
  body: { error: { message: 'Overloaded' } },
};

export const spentQuotaReply = {
  status: 429,
  body: { error: { message: 'You exceeded your current quota' } },
};

export const badRequestReply = {
  status: 400,
  body: { error: { message: 'Invalid model' } },
};

// As Anthropic words it.
export const badKeyReply = {
  status: 401,
  body: {
    error: { type: 'authentication_error', message: 'invalid x-api-key' },
  },
};

export const badKeyReplyWithoutBody = { status: 401, body: null };

export const answer = { status: 200, body: { choices: [] } };
