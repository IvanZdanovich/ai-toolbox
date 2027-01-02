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
  (`assistant.chatty`). Bubbles have no close button: a click or Escape on the toolbox closes them. When bored (30 s with nothing happening) it may play a scene from `assistant-scenes.js` (fetching a coffee it holds, sipping, until touched, then
  throws away; reading a book sitting on the bottom bar; inspecting a tool from inside itself; strolling along its line and humming back; juggling and taking a bow; polishing itself until it shines); anything that happens ends a scene and puts it
  back where it stood at once. Drag and keys live in `assistant-handling.js`, keeping the toolbox module under the line limit. Rejected: docking it into a button or header, which ties it to one page's layout and leaves it under dialogs; a second
  notification channel for it, which would have to be kept in step with toasts and announced twice.
- **consequences:** the figure lies over page content wherever it is put, by design, and only it and its bubbles take clicks. Toast's slide-in becomes a pop from the toolbox while it is on. Arrow-key moves are saved once they stop, as sync storage
  allows few writes a minute. Only what the user or the page does keeps it awake: its own fidgets and scenes do not, so it does nod off after 90 s, and yawns when woken. Put down after being shaken (a long carry that ends near where it began) it is
  dizzy rather than landing; turned off, it sinks out of sight before it is removed. Animations stop under prefers-reduced-motion through `base.css`, and every state also shows without them. History entries of failed runs now carry `error`, the
  reason shown in History.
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
- **context:** the follow-up conversation under a template or workflow run lived only in its tab, so it was gone once the tab closed, and History could rerun a run but not carry on from it. Opening Settings in the panel's place also dropped every
  open tab, as the panel's page was replaced.
- **decision:** a run's History entry carries `messages`, the conversation about its result, saved by `historyManager.saveConversation` as the run is recorded and after each reply. An `EditorTab` opened with `entryId` reopens that run with its result
  and conversation; History offers Continue on any run with a result, and an entry recorded before `messages` existed is carried on from its inputs and result. Before Settings replaces the panel, `EditorTabs.remember()` keeps each tab's
  `restorable()` description in `sessionStorage`, and the panel reopens them when it boots again. Rejected: turning a continued run into a chat entry, which would lose its inputs, status and Rerun; showing Settings as a layer inside the panel, which
  makes the Settings page something the panel embeds; keeping unsaved editor fields across the trip, which no other path through the panel does.
- **consequences:** run entries grow by their conversation in storage, within the same History limits. What is unsaved in an editor is still lost on going to Settings from a list, after a confirmation; a chat that History does not have yet is not
  reopened. `sessionStorage` lives as long as the panel stays open, so the remembered tabs are cleared on boot and never come back in a later session.
- **constraints:** none
- **rules:** none
- **spec_changes:** functional
- **specs_affected:** unit (`history-manager.spec.js`) · integration (`editor-tab.integration.spec.js`, `sidepanel.integration.spec.js`)
- **links:** none

## extension.adr-8 — shared/ is grouped into folders by concept, behind one entry

- **status:** accepted
- **date:** 2026-12-15
- **context:** `shared/` had grown to 27 files spanning storage, AI providers, the template and workflow library, agent runs, History and helpers, with the assistant's six files mixed into `components/`. Finding where a change belongs meant reading
  file names one by one.
- **decision:** group the files into `storage/`, `ai/`, `library/` and `agent/`, and the assistant into `components/assistant/`, keeping `shared/index.js` and `shared/components/index.js` the only entries from outside, as `SHARED_PUBLIC_ENTRIES`
  already enforces. The folders get no `index.js` of their own and files import each other directly. Rejected: an entry per folder, because `library/workflow-schema.js` uses `agent/agent-tools.js` and `agent/agent-runtime.js` uses
  `library/template-manager.js`, so imports through folder entries would be a cycle; and a flat `shared/`, which no longer fits on one screen.
- **consequences:** every path into `shared/` moved once; specs keep their flat names. A folder boundary is a convention, not a lint rule, until the library and the agent stop depending on each other.
- **constraints:** `SHARED_PUBLIC_ENTRIES`, `SHARED_CONSUMERS` (`chrome-extension/constraints/shared.constraints.js`), unchanged
- **rules:** none
- **spec_changes:** architecture
- **specs_affected:** unit · integration (import paths only)
- **links:** none

## extension.adr-9 — Websites beyond the AI providers are asked for when first needed

- **status:** accepted
- **date:** 2026-12-16
- **context:** the extension was installed with `<all_urls>`, which Chrome presents as "read and change all your data on all websites", though only the agent's page tools and a typed provider address use it. The agent's fetch tool also followed
  redirects, and an extension cannot see where a redirect points before following it, so a public page could send the request to an address on the user's own network.
- **decision:** `host_permissions` lists the providers' addresses and localhost; `<all_urls>` moves to `optional_host_permissions`, asked for by `shared/site-access.js` when a workflow whose steps read or fetch pages is run, and for a typed provider
  address when it is saved or tested. The right-click overlay uses `activeTab`, which a context-menu click grants for that tab. The fetch tool follows no redirect (`redirect: 'manual'`) and fetches `http://` addresses over https, since that is the
  redirect most pages make. Rejected: blocking private addresses with `declarativeNetRequest`, which would also block Ollama and llama.cpp on localhost and cannot tell a provider call from a tool's.
- **consequences:** a workflow that reads pages asks once, on its first run; refused, its tools tell the model how to allow it. A page that only redirects cannot be fetched; the model is told to fetch the address it leads to. A host that resolves to
  a private address is still not caught, as an extension cannot resolve names. Installs that had `<all_urls>` keep what Chrome kept for them.
- **constraints:** none
- **rules:** none
- **spec_changes:** functional · architecture
- **specs_affected:** unit (`site-access.spec.js`, `agent-tools.spec.js`) · integration (`editor-tab.integration.spec.js`, `agent-runtime.integration.spec.js`) · cross (`host-permissions.cross.spec.js`)
- **links:** none

## extension.adr-10 — Settings chooses what the panel opens on, what the right-click menu lists, and what the shortcut runs

- **status:** accepted
- **date:** 2026-12-16
- **context:** the side panel always opened on its lists, and the right-click menu listed the first five templates in storage order: the user could not choose them, and workflows could not be run on a selection at all. Nothing ran from the keyboard.
- **decision:** one synced value, `quick_access`, holds three choices as `template:<id>` / `workflow:<id>` keys: `start` (nothing, `last`, or an entry), `menu` (the entries listed, or null for the first templates as before) and `shortcut` (one entry,
  or nothing). Each choice is read with `shared/library/quick-access.js`, which leaves out an entry that no longer exists, so deleting a template needs no clean-up. The last run form opened is kept on this computer only (`last_used`). The manifest
  declares one command, `SHORTCUT_COMMAND`, with Alt+Shift+A suggested; the worker reads the selection with `chrome.scripting`, which the shortcut's `activeTab` allows. A workflow, or a template that needs more than the selection, opens in the panel
  through the run request of extension.adr-1, now `{type, id}`. The worker works out what the shortcut runs whenever it rebuilds the menu, so that it can open the panel before awaiting anything. Rejected: several shortcuts, more to set up and
  remember than one that runs the user's main template; commands named after templates, which the manifest cannot declare at run time; storing copies of the chosen templates, which go stale when one is edited.
- **consequences:** the menu module (`background/selection-menu.js`) and the shortcut module (`background/shortcut.js`) are split from `background.js`. Opening the panel from a shortcut in a worker that the key woke up may fail; the run waits in
  session storage until the panel is next opened. Chrome leaves a suggested key unset when another extension holds it, so Settings shows the bound key and links to Chrome's shortcut page. "Last used" means the last run form opened, the start entry
  included.
- **constraints:** `MAX_MENU_ENTRIES`, `SHORTCUT_COMMAND` (`chrome-extension/constraints/quick-access.constraints.js`), `MAX_MENU_TEMPLATES` (`chrome-extension/constraints/template.constraints.js`)
- **rules:** none
- **spec_changes:** functional · architecture
- **specs_affected:** unit (`quick-access.spec.js`) · integration (`background.integration.spec.js`, `sidepanel.integration.spec.js`, `settings.integration.spec.js`) · cross (`shortcut-commands.cross.spec.js`)
- **links:** extension.adr-1

## extension.adr-11 — The page overlay is drawn in a closed shadow root and given its CSS by the worker

- **status:** accepted
- **date:** 2026-12-16
- **context:** the right-click overlay and its toasts were added to the page's own DOM, so the page's scripts could read the selection and the AI result from them, and the page's CSS could restyle or hide them. A stylesheet inserted with
  `chrome.scripting.insertCSS` does not reach into a shadow root.
- **decision:** `content/page-layer.js`, injected just before `content/content.js`, draws everything in a closed shadow root on an `ai-toolbox-layer` element. The worker reads `content/content.css` from its own package and sends it once, as a
  `useStyles` message, after it injects the two files. Rejected: listing `content.css` in `web_accessible_resources` and linking it from the shadow root, which would let any site detect the extension by fetching the file; moving the CSS into a
  JavaScript string, which takes it out of stylelint.
- **consequences:** the page cannot read the overlay, and its styles cannot change it. A page that removes the host element gets it back on the next overlay. The worker makes one extra fetch, of its own file, per worker start; if it fails, the
  overlay still shows, unstyled. `content.js` stays under `MAX_FILE_LINES` with the layer split out.
- **constraints:** `MAX_FILE_LINES` (`chrome-extension/constraints/complexity.constraints.js`)
- **rules:** none
- **spec_changes:** architecture · implementation
- **specs_affected:** unit (`content.spec.js`) · integration (`background.integration.spec.js`)
- **links:** none

## extension.adr-12 — An agent step can drive a browser tab of its own through chrome.debugger, signed out by default

- **status:** accepted
- **date:** 2026-12-16
- **context:** the agent's page tools read the active tab's text or fetch a page without cookies, so pages built by script or behind the user's sign-in are out of reach, and nothing can act on a page. Acting on pages (phase 2) needs clicks and typing
  that sites accept as real input. A tab of the user's profile carries their sign-ins, so a page it reads could steer it into their mail or bank.
- **decision:** a `browser` tool drives a tab of its own per agent step through `chrome.debugger`, never a tab the user has open. By default the step browses signed out: the tab is the one tab of a minimised incognito window, which may follow links
  to any public site and is closed when the step ends. A step with `browserSignedIn: true` ("Browse signed in") uses a background tab of the user's profile instead, for pages behind their sign-in; it opens only sites the workflow or its inputs name,
  and links within the site it shows, and is left open when the step ends. Either way, once a page has been read only addresses the run was shown may be opened. Incognito needs "Allow in Incognito", which an extension cannot ask for: a signed-out
  workflow is stopped before it runs, saying where to turn it on, rather than falling back to the user's profile. `debugger` is an optional permission, asked for in the same prompt as site access. One module, `shared/browser/cdp-session.js`, touches
  `chrome.debugger` and sends only `BROWSER_COMMANDS`. The page is read as an outline from the accessibility tree, with numbered controls for later actions, quoted between tags the page cannot close. Every page load in the tab, redirects, scripts and
  frames included, is paused through the Fetch domain: a load to a private address fails, and so does an answer that would be saved as a download. A page that drives the tab holds a port to the service worker; if the page goes away without letting
  go, as when the side panel is closed mid-step, the worker closes the tab, since Chrome keeps it attached and only the context that attached may detach. It acts on the outline's numbered controls with Chrome's own input events
  (`shared/browser/page-input.js`): `click` presses the mouse in a control's middle, `type` selects a field's text and inserts the new text, and `select` types an option's label into a focused native drop-down, as a person picks by keyboard, then
  checks it took. No script runs in the page, so sites take the input as real and the page cannot tell it from a person. What is typed reaches a page's scripts at once, sent or not, so `type` and `select` work only on sites the user named, the page
  they ran the workflow on (`read_page` names its site) included; password fields are refused. A click asks first, through the run's `confirm`, when the control is a button inside a form, is any button (or a link with no address) once something was
  entered on the page, or is named for an action in `BROWSER_ASK_BEFORE`; the question names the control and site and lists what was typed on the page. The side panel shows it in the step's row with Allow and Don't allow; a run with no one to ask, or
  one stopped, answers no, and the model is told not to try again. A link is clicked only where `open` would go. Rejected: injecting scripts with `chrome.scripting`, or `Runtime.callFunctionOn` to set values, whose synthetic events many sites ignore
  and which would put script in the page; filling fields in the user's own tab; asking before every action, which buries the one question that matters; acting in the user's active tab, where a page could steer the agent into the user's open work; a
  signed-in tab following links to any site, which lets one page lead the agent into the user's mail or bank; falling back to a signed-in tab when incognito is not allowed, which would hand sign-ins to a step that was set up without them;
  `Page.setDownloadBehavior`, a browser-level command extensions may not send.
- **consequences:** pages built by script can be read signed out, and pages behind a sign-in when the user chooses. Browsing signed out needs a setting the user has to find; the run says where. Incognito windows share cookies while any is open, so
  the agent's shares them with any the user has open, until its own closes with the step. A signed-in workflow that should browse across sites must name each one. A page cannot reach the user's network or save a file through the tab. Forms are filled
  and sent with the user's say on the send; a form on a site the user did not name cannot be filled. Two starters use the tool, signed in: Check This Page for Problems and Fill a Form From Notes. Chrome shows its "is debugging this browser" bar while
  a step runs, and Cancel on it stops the tool. The `debugger` permission brings a stricter Web Store review.
- **constraints:** `BROWSER_COMMANDS`, `BROWSER_ASK_BEFORE`, `MAX_TYPED_CHARS`, `BROWSER_LOAD_TIMEOUT_MS`, `BROWSER_SETTLE_MS`, `MAX_OUTLINE_ITEMS` (`chrome-extension/constraints/agent.constraints.js`); `DEBUGGER_OWNER`, `DEBUGGER_SCOPE`
  (`dev/constraints/debugger.constraints.js`)
- **rules:** adds `dev/reqs/rules/debugger.boundary.js`
- **spec_changes:** functional · architecture
- **specs_affected:** unit (`cdp-session.spec.js`, `page-outline.spec.js`, `browser-tab.spec.js`, `browser-tool.spec.js`, `url-policy.spec.js`, `site-access.spec.js`, `workflow-schema.spec.js`, `agent-runtime.spec.js`, `agent-tools.spec.js`,
  `default-library.spec.js`) · integration (`editor-tab.integration.spec.js`)
- **links:** extension.adr-9

## extension.adr-13 — A signed-in browser step can mark places on a site, and "Show me" plays them back, paced and pausable

- **status:** accepted
- **date:** 2026-12-16
- **context:** users ask where something is on a site ("where do I export my data?"). A browser step could find it, but could only answer in words, and its tab was out of sight. People wanted to be shown the way: each control highlighted and
  explained, in order, across pages, slowly enough to follow, with the chance to stop and look.
- **decision:** the browser tool gets a `show` action: `ref` and a `note` mark a control as the next place of the step's showcase (`shared/browser/showcase-path.js`). A place keeps its page's address and its control as role, name and which of that
  kind it is, since outline numbers hold for one outline only. `show` reads nothing again, so the numbers still hold, and a `click` on the control just shown marks the place to be clicked through. The runtime gives a `ShowcasePath` only to a step
  that browses signed in, and keeps its places with the step's result as `showcase`. A finished step with places offers "Show me" in its row (`run-showcase.js`). That starts a `Showcase` (`shared/browser/showcase.js`) in a `BrowserTab` made
  `visible`: a new tab of the user's profile, brought to the front of their window, still screened as in extension.adr-12. For each place, the showcase opens its page unless the tab is on it, finds the control on a fresh outline and outlines it with
  Chrome's own highlight (`Overlay.highlightNode`, `shared/browser/page-highlight.js`), stays `stopDuration(note)` (`SHOWCASE_MS_PER_WORD`, within `SHOWCASE_MIN_STOP_MS` and `SHOWCASE_MAX_STOP_MS`), then says it is clicking and clicks after
  `SHOWCASE_CLICK_NOTICE_MS` where the agent clicked. The side panel shows "Place n of m", the note and the status, with Pause and Continue, Back, Next and Stop. Paused, time on a place does not count, and Next goes one place on and stays paused.
  Back opens the place before and clicks nothing. At the end, the last place stays outlined until the user replays, goes back or stops. Stopping takes the highlight away and lets the tab go, but leaves it open. It never clicks a control that
  `clickNeedsAllowing` (the browser tool's own rule) names, one the user had to allow during the run, or a link to a host none of the places is on: those it outlines, saying the user does that part. A new "Show Me How on This Site" starter uses it.
  Rejected: drawing the highlight and note in the page with an injected script, which ADR-12 keeps out of the page and which would be a second player to keep in step; slowing the agent's own exploration down for the user to watch, which shows its
  dead ends and waits on the model; replaying a signed-out step in the user's profile, where a page could have led the agent anywhere; replaying every click, which would repeat a send or a delete.
- **consequences:** the showcase needs no AI request and can be played again for as long as the run is open. A place whose control is no longer on its page shows its note with nothing outlined, and the showcase goes on. Showing uses tool calls from
  the step's budget, so a long way may not fit in `MAX_AGENT_ITERATIONS`, which is capped at `MAX_SHOWCASE_STOPS` places. Chrome's "is debugging" bar shows on the tab while it plays. Closing the side panel mid-showcase closes its tab, as for any tab
  the panel drives.
- **constraints:** `MAX_SHOWCASE_STOPS`, `MAX_SHOWCASE_NOTE_CHARS`, `SHOWCASE_MS_PER_WORD`, `SHOWCASE_MIN_STOP_MS`, `SHOWCASE_MAX_STOP_MS`, `SHOWCASE_CLICK_NOTICE_MS`, and `DOM.enable` and `Overlay.*` added to `BROWSER_COMMANDS`
  (`chrome-extension/constraints/agent.constraints.js`)
- **rules:** none
- **spec_changes:** functional · architecture
- **specs_affected:** unit (`showcase-path.spec.js`, `showcase.spec.js`, `page-highlight.spec.js`, `browser-tool.spec.js`, `browser-tab.spec.js`, `agent-runtime.spec.js`, `default-library.spec.js`) · integration (`editor-tab.integration.spec.js`)
- **links:** extension.adr-12

## extension.adr-14 — A button beside selected text runs actions on the page, on sites the user turns on

- **status:** accepted
- **date:** 2027-01-02
- **context:** the product is about repeatable actions on what someone is reading, but reaching one took a right-click, and every workflow, fact-checking included, left the page for the side panel. A control that reacts to a selection has to be in
  the page beforehand, which needs standing access to the site.
- **decision:** a button in the layer of extension.adr-11 appears beside a selection; pointing at it or clicking it lists up to `MAX_PAGE_ACTIONS` templates and workflows, and a card shows progress and the answer. It is opt-in by site: Settings, or
  an item in the right-click menu, asks Chrome for that one origin and adds it to `page_button` (`chrome.storage.local`, since access is given per device). `background/page-button.js` registers `content/page-button.js` for exactly those sites that
  Chrome still allows. Runs go over a port, so closing the card or leaving the page aborts them, and workflows run in the worker through `AgentRuntime`. Fields named `text_around_it`, `reader_language`, `to_language` and `target_culture` fill
  themselves (`shared/library/page-actions.js`). What still needs the user, or drives a browser tab, opens the panel as in extension.adr-1. Rejected: a static content script on every site, which asks for everything at install; the modal of the
  right-click run, which covers the text being read; `auto` popovers, which would close the page's own.
- **threats:** page → worker is a new trust boundary. A page's script reaching the button: closed shadow root (extension.adr-11). A compromised page process asking for runs: the worker checks the sender's site, top frame, the listed actions and the
  length of the text for every message. Page text steering an agent to send the selection out in an address: a run from a page fetches only addresses it was shown, and composes its own only for sites the workflow's prompts name (`FetchScope`
  `fromPage`). A model reply carrying HTML: `markdownHTML` escapes everything before adding tags. An agent opening a link that acts, such as "unsubscribe": links with a query are not passed on. Accepted: the address of a shown link without a query
  can be fetched, without cookies.
- **consequences:** a run from the page reaches fewer addresses than the same workflow in the panel. The button has no keyboard way to it beyond Tab to the end of the page; the right-click menu and the shortcut are the keyboard way to the same
  templates. Not in form fields or frames. The default list finds starters by name, so a library from before them lists only those it has.
- **constraints:** `MAX_PAGE_ACTIONS`, `MAX_PAGE_SELECTION_CHARS`, `MAX_TEXT_AROUND_CHARS` (`chrome-extension/constraints/page-button.constraints.js`)
- **rules:** none
- **spec_changes:** functional · architecture
- **specs_affected:** unit (`page-button.spec.js`, `page-actions.spec.js`, `url-policy.spec.js`, `markdown.spec.js`, `default-library.spec.js`) · integration (`page-button.integration.spec.js`, `settings.integration.spec.js`,
  `background.integration.spec.js`) · e2e (`page-button.e2e.spec.js`)
- **links:** extension.adr-1, extension.adr-9, extension.adr-11, extension.adr-12
