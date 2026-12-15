# Extension — decisions

## extension.adr-1 — A right-click run uses the selection, or opens the form

- **status:** accepted
- **date:** 2026-12-14
- **context:** every template was offered on selected text, but only `{selected_text}` was filled in, which no starter template uses. The model got prompts with the placeholders still in them. The content script that shows the result ran on every
  page the user visited, and was missing from pages opened before the extension was installed.
- **decision:** the selection fills a template's first input and defaults fill the others; a template with nothing to fill gets the selection after its prompt. One that needs more opens its form in the side panel, handed over through
  `chrome.storage.session`. The content script is injected on the first run in a page. Rejected: a form inside the page, which would be a second run form to maintain inside markup the extension does not control.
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
- **decision:** an adapter returns the raw turn as `replay`, and callers hand it back untouched; only the adapter that wrote it reads it. Adapters, HTTP and the service are separate modules (`provider-adapters.js`, `provider-http.js`,
  `ai-service.js`).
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
- **decision:** every chat request lists the user's templates (name, description, variables) and offers one `use_template` tool. The model picks a template and passes the variables it read from the conversation; the tool returns the filled-in prompt,
  which the model carries out in the same conversation, or names the values still missing, which the model asks for. Kept in `shared/chat-templates.js`. Rejected: running the template as a separate request, which would answer without the
  conversation's context, and filling variables in the extension by matching words, which cannot read meaning.
- **consequences:** each chat request is longer by the list of templates. A model that cannot use tools, and the demo provider, chat without templates. The conversation keeps the tool turns, so a later message still knows a template was used; the
  note shown to the user is not sent to the provider.
- **constraints:** `MAX_TEMPLATE_USES_PER_REPLY` (`chrome-extension/constraints/agent.constraints.js`)
- **rules:** none
- **spec_changes:** functional
- **specs_affected:** unit (`chat-templates.spec.js`) · integration (`editor-tab.integration.spec.js`)
- **links:** extension.adr-2

## extension.adr-4 — Chrome's built-in model answers first, the chosen provider second

- **status:** accepted
- **date:** 2026-12-15
- **context:** Chrome ships Gemini Nano and lets extensions use it through the Prompt API (`LanguageModel`, Chrome 138): no key, no server, nothing leaving the computer. It is not an HTTP endpoint, it keeps a conversation in a session, it has to be
  downloaded from a user's click, and it has no tool calling. Whether it runs depends on the computer, not the user: settings sync to every computer, where it may be missing (Edge, Brave, old Chrome, weak hardware). Workers, the background service
  worker included, have no `LanguageModel`.
- **decision:** two routes. When this computer has the model ready and "use it first" on (kept in `chrome.storage.local`, never synced), a request that names no provider and sends no tools goes to it (`aiService.defaultProviderId`); everything else
  goes to the provider chosen in Settings, an API provider or the demo one, whose replies say they are placeholders. It is a provider of its own kind, `chrome-prompt`, answered by `shared/chrome-ai.js`, left out of the Settings provider list (it has
  a section of its own) and still pickable per workflow step. Each request opens a session with the conversation so far and asks its last message, so the rest of the extension keeps sending whole conversations. The chat lets it pick a template and
  its values with a reply constrained to a JSON schema (`responseConstraint`) in place of the tool of extension.adr-3, then answer with the template filled in. In Google Chrome, the side panel and Settings offer the download or say how to turn it on;
  other browsers are told nothing. Rejected: a synced "chrome" provider choice, which breaks on every computer without the model; one session per chat, a second copy of the conversation that can drift from the one shown.
- **consequences:** a chat message that uses a template costs two requests on it. Agent steps and right-click actions go to the chosen provider. A conversation too long for it fails with a message, not a silent switch to a remote provider.
- **constraints:** none
- **rules:** none
- **spec_changes:** functional · implementation
- **specs_affected:** unit (`chrome-ai.spec.js`, `ai-service.spec.js`) · integration (`editor-tab.integration.spec.js`, `settings.integration.spec.js`, `sidepanel.integration.spec.js`)
- **links:** extension.adr-3

## extension.adr-5 — An animated toolbox, movable and over every page, gives notifications and hints, and can be turned off

- **status:** accepted
- **date:** 2026-12-15
- **context:** Notifications were toasts and hints were banners, each placed its own way. The extension wants a character of its own that tells the user what happened, shows when it is working, and gives tips, without making that the only way
  anything is said: some people don't want an animated character, and screen readers must hear the same messages either way.
- **decision:** the toolbox is a figure of its own, standing over every page in the top layer (a manual popover, so above dialogs and dropdown panels), in the bottom-right corner at first, and moved by dragging or by the arrow keys; Home, or "Back to
  its corner" in Settings, sends it back. Where it stands is kept in `chrome.storage.sync` (`assistant.place`) as distances from the bottom-right corner, so it keeps its corner on any window size. `toolbox-figure.js` draws it (inline SVG) and holds
  its states as classes animated in `components.css`: lasting ones (walking, carried, thinking, asleep) and one-off reactions (talking, success, error, warning, news, landing, idle fidgets). `toolbox-assistant.js` places it and gives it its voice:
  page elements marked `data-assistant-says`, the `#toastContainer` live region and the Chrome AI hint, are moved into its speech bubbles while it is on and put back when it is off, so the same messages are heard either way. It is told what happens
  through DOM events from `assistant-signals.js` (`signalMood`, `signalBusy`), which `Toast.show`, chat and runs send whether or not anyone listens, so nothing depends on it. Whether it is shown is kept in `assistant.shown`, on at first, applied at
  once on every open page through storage events. Besides notifications it gives tips of its own, from `assistant-remarks.js`, about the screen it is on, which each page supplies (`sidepanel/assistant-hints.js`, `settings/assistant-hints.js`): left
  alone it says one, then none until the user touches it (clicks, drags or moves it), so it never nags; never over a notification, while something works or while it is away in a scene; unseen tips first (`assistant.hintsSeen`); all off with "Tips"
  (`assistant.chatty`). Bubbles have no close button: a click or Escape on the toolbox closes them. When bored (30 s with nothing happening) it may play a scene from `assistant-scenes.js` (fetching a coffee it holds until touched, then throws away;
  reading a book sitting on the bottom bar; inspecting a tool from inside itself); anything that happens ends a scene and puts it back where it stood at once. Drag and keys live in `assistant-handling.js`, keeping the toolbox module under the line
  limit. Rejected: docking it into a button or header, which ties it to one page's layout and leaves it under dialogs; a second notification channel for it, which would have to be kept in step with toasts and announced twice.
- **consequences:** the figure lies over page content wherever it is put, by design, and only it and its bubbles take clicks. Toast's slide-in becomes a pop from the toolbox while it is on. Arrow-key moves are saved once they stop, as sync storage
  allows few writes a minute. Animations stop under prefers-reduced-motion through `base.css`, and every state also shows without them. History entries of failed runs now carry `error`, the reason shown in History.
- **constraints:** none
- **rules:** none
- **spec_changes:** functional · implementation
- **specs_affected:** unit (`markdown.spec.js`) · integration (`sidepanel.integration.spec.js`, `settings.integration.spec.js`, `editor-tab.integration.spec.js`)
- **links:** extension.adr-4

## extension.adr-6 — A template step says what fills each of its template's fields

- **status:** accepted
- **date:** 2026-12-15
- **context:** a workflow step running a saved template showed only a dropdown. Its fields were all asked for at the start of the run, except one named exactly `{previous}`, so passing an earlier result into a template meant editing the template for
  that convention, which nothing on screen told.
- **decision:** a template step stores `fill`, `{ field: 'steps.<outputKey>' }`: the fields filled with an earlier step's result. Any other field is asked for at the start, as before, so a saved workflow without `fill` runs unchanged and `{previous}`
  keeps working. The editor lists the template's fields with a "Filled with" dropdown each and a preview of what the template sends; a template picked after another step starts with its first field filled with that step's result. Rejected: copying
  the template's prompt into the step, which would stop following later edits to the template.
- **consequences:** `describeWorkflowInputs` leaves filled fields out of what a run asks for; the runtime puts the result into those fields only for that step. A step moved before the result it uses keeps the choice and is flagged, not silently
  turned back into a question. Renaming a result renames it in `fill` too.
- **constraints:** none
- **rules:** none
- **spec_changes:** functional
- **specs_affected:** unit (`workflow-schema.spec.js`, `agent-runtime.spec.js`) · integration (`editor-tab.integration.spec.js`)
- **links:** extension.adr-3

## extension.adr-7 — A run's History entry keeps the conversation about it

- **status:** accepted
- **date:** 2026-12-15
- **context:** the follow-up conversation under a template or workflow run lived only in its tab, so it was gone once the tab closed, and History could rerun a run but not carry on from it. Opening Settings in the panel's place also dropped every open tab, as the panel's page was replaced.
- **decision:** a run's History entry carries `messages`, the conversation about its result, saved by `historyManager.saveConversation` as the run is recorded and after each reply. An `EditorTab` opened with `entryId` reopens that run with its result and conversation; History offers Continue on any run with a result, and an entry recorded before `messages` existed is carried on from its inputs and result. Before Settings replaces the panel, `EditorTabs.remember()` keeps each tab's `restorable()` description in `sessionStorage`, and the panel reopens them when it boots again. Rejected: turning a continued run into a chat entry, which would lose its inputs, status and Rerun; showing Settings as a layer inside the panel, which makes the Settings page something the panel embeds; keeping unsaved editor fields across the trip, which no other path through the panel does.
- **consequences:** run entries grow by their conversation in storage, within the same History limits. What is unsaved in an editor is still lost on going to Settings from a list, after a confirmation; a chat that History does not have yet is not reopened. `sessionStorage` lives as long as the panel stays open, so the remembered tabs are cleared on boot and never come back in a later session.
- **constraints:** none
- **rules:** none
- **spec_changes:** functional
- **specs_affected:** unit (`history-manager.spec.js`) · integration (`editor-tab.integration.spec.js`, `sidepanel.integration.spec.js`)
- **links:** none
