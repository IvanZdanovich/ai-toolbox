# Extension — decisions

## extension.adr-1 — A right-click run uses the selection, or opens the form

- **status:** accepted
- **date:** 2026-12-14
- **context:** every template was offered on selected text, but only `{selected_text}` was filled in, which no starter template uses. The model got prompts with the placeholders still in them. The content script that shows the result ran on every page the user visited, and was missing from pages opened before the extension was installed.
- **decision:** the selection fills a template's first input and defaults fill the others; a template with nothing to fill gets the selection after its prompt. One that needs more opens its form in the side panel, handed over through `chrome.storage.session`. The content script is injected on the first run in a page. Rejected: a form inside the page, which would be a second run form to maintain inside markup the extension does not control.
- **consequences:** the menu item id has to say which of the two a click does, because Chrome opens the side panel only synchronously with the click. Pages that take no scripts get a notification, with the result in History.
- **constraints:** none
- **rules:** none
- **spec_changes:** functional · implementation
- **specs_affected:** unit (`content.spec.js`) · integration (`background.integration.spec.js`, `sidepanel.integration.spec.js`)
- **links:** none

## extension.adr-2 — A provider's turn is replayed as it was sent

- **status:** accepted
- **date:** 2026-12-14
- **context:** agent steps rebuilt the assistant's turn from its text and tool calls. Claude and Gemini attach signed reasoning to those turns and can reject a conversation that comes back without it.
- **decision:** an adapter returns the raw turn as `replay`, and callers hand it back untouched; only the adapter that wrote it reads it. Adapters, HTTP and the service are separate modules (`provider-adapters.js`, `provider-http.js`, `ai-service.js`).
- **consequences:** `chat()` messages are no longer fully provider-neutral: a conversation moved to another provider loses `replay` and falls back to text and tool calls.
- **constraints:** `MAX_OUTPUT_TOKENS`, `REQUEST_TIMEOUT_MS` (`chrome-extension/constraints/provider.constraints.js`)
- **rules:** none
- **spec_changes:** functional · implementation
- **specs_affected:** unit (`ai-service.spec.js`) · integration (`agent-runtime.integration.spec.js`)
- **links:** none
