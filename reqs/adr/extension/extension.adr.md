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

## extension.adr-3 — The chat uses saved templates as skills

- **status:** accepted
- **date:** 2026-12-15
- **context:** the chat could not use what the user had already written down as templates, and a template could only be run through its form, with every variable typed in again even when the conversation had already said it.
- **decision:** every chat request lists the user's templates (name, description, variables) and offers one `use_template` tool. The model picks a template and passes the variables it read from the conversation; the tool returns the filled-in prompt, which the model carries out in the same conversation, or names the values still missing, which the model asks for. Kept in `shared/chat-templates.js`. Rejected: running the template as a separate request, which would answer without the conversation's context, and filling variables in the extension by matching words, which cannot read meaning.
- **consequences:** each chat request is longer by the list of templates. A model that cannot use tools, and the demo provider, chat without templates. The conversation keeps the tool turns, so a later message still knows a template was used; the note shown to the user is not sent to the provider.
- **constraints:** `MAX_TEMPLATE_USES_PER_REPLY` (`chrome-extension/constraints/agent.constraints.js`)
- **rules:** none
- **spec_changes:** functional
- **specs_affected:** unit (`chat-templates.spec.js`) · integration (`editor-tab.integration.spec.js`)
- **links:** extension.adr-2

## extension.adr-4 — Chrome's built-in model answers first, the chosen provider second

- **status:** accepted
- **date:** 2026-12-15
- **context:** Chrome ships Gemini Nano and lets extensions use it through the Prompt API (`LanguageModel`, Chrome 138): no key, no server, nothing leaving the computer. It is not an HTTP endpoint, it keeps a conversation in a session, it has to be downloaded from a user's click, and it has no tool calling. Whether it runs depends on the computer, not the user: settings sync to every computer, where it may be missing (Edge, Brave, old Chrome, weak hardware). Workers, the background service worker included, have no `LanguageModel`.
- **decision:** two routes. When this computer has the model ready and "use it first" on (kept in `chrome.storage.local`, never synced), a request that names no provider and sends no tools goes to it (`aiService.defaultProviderId`); everything else goes to the provider chosen in Settings, an API provider or the demo one, whose replies say they are placeholders. It is a provider of its own kind, `chrome-prompt`, answered by `shared/chrome-ai.js`, left out of the Settings provider list (it has a section of its own) and still pickable per workflow step. Each request opens a session with the conversation so far and asks its last message, so the rest of the extension keeps sending whole conversations. The chat lets it pick a template and its values with a reply constrained to a JSON schema (`responseConstraint`) in place of the tool of extension.adr-3, then answer with the template filled in. In Google Chrome, the side panel and Settings offer the download or say how to turn it on; other browsers are told nothing. Rejected: a synced "chrome" provider choice, which breaks on every computer without the model; one session per chat, a second copy of the conversation that can drift from the one shown.
- **consequences:** a chat message that uses a template costs two requests on it. Agent steps and right-click actions go to the chosen provider. A conversation too long for it fails with a message, not a silent switch to a remote provider.
- **constraints:** none
- **rules:** none
- **spec_changes:** functional · implementation
- **specs_affected:** unit (`chrome-ai.spec.js`, `ai-service.spec.js`) · integration (`editor-tab.integration.spec.js`, `settings.integration.spec.js`, `sidepanel.integration.spec.js`)
- **links:** extension.adr-3
