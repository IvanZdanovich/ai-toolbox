// Hands a run over from the service worker to the side panel: the worker opens
// the panel, which may still have to load before it can be told anything.
const KEY = 'run_request';

/**
 * `type` is 'template' or 'workflow', and `id` names one of those.
 * @param {{type: string, id: string, selectedText: string, windowId: number}} request
 */
export async function requestRun(request) {
  await chrome.storage.session.set({ [KEY]: request });
}

// Takes the request meant for this window, so it is answered only once.
async function takeRunRequest(windowId) {
  const { [KEY]: request } = await chrome.storage.session.get(KEY);
  if (!request || request.windowId !== windowId) {
    return null;
  }
  await chrome.storage.session.remove(KEY);
  return request;
}

/** Calls back with the request already waiting, if any, and each later one. */
export async function onRunRequested(callback) {
  const { id: windowId } = await chrome.windows.getCurrent();
  const answer = async () => {
    const request = await takeRunRequest(windowId);
    if (request) {
      callback(request);
    }
  };

  chrome.storage.session.onChanged.addListener((changes) => {
    if (changes[KEY]?.newValue) {
      answer().catch((error) =>
        console.error('Failed to take the run request:', error)
      );
    }
  });
  await answer();
}
