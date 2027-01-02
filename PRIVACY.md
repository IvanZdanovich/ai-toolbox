# AI Toolbox — Privacy Policy

Effective: 2 January 2027

AI Toolbox is a Chrome extension. It has no server of its own, no accounts, no analytics and no advertising. The developer receives none of your data.

## What the extension stores

All of it stays in your browser's extension storage.

| Data                                              | Where it is kept                                                                         |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Templates and workflows                           | On this device, and copied to Chrome sync while they fit, so your other devices get them |
| Settings (provider, model, endpoint, preferences) | Chrome sync                                                                              |
| Sites the button is on for, and what it lists     | On this device only                                                                      |
| API keys                                          | On this device only; never synced, never included in a backup file                       |
| Run, workflow and chat history                    | On this device only; deleted automatically after the limits you choose in Settings       |

Chrome sync is run by Google under your Google account and [Google's Privacy Policy](https://policies.google.com/privacy). Turning off sync for extensions in Chrome keeps everything on this device.

## What leaves your device, and where it goes

Data leaves only when you run something, and only to the place you chose:

- **Your AI provider.** When you run a template, a workflow or a chat, the extension sends the prompt, with the text you typed, selected, or let an agent read, to the provider you set up in Settings, with your API key. Providers: OpenAI, Anthropic,
  Google Gemini, xAI, Mistral, DeepSeek, Groq, OpenRouter, or an endpoint you enter yourself. What happens to it there is governed by that provider's own privacy policy and terms.
- **Local models.** Ollama, llama.cpp, LM Studio and Chrome's built-in model run on your computer; nothing is sent over the internet.
- **Web pages an agent fetches.** An agent step given the "Fetch a URL" tool requests the addresses it decides to read. The starter workflows Research Brief, Fact-Check a Claim and Find the Source also search Wikipedia and Europe PMC this way, so a
  few words about your topic or claim go to them. Chrome asks you before the extension may reach a new site.
- **Web pages an agent opens in a browser tab.** An agent step given the "Use a browser tab" tool opens public pages in a tab of its own, and can fill in forms there. By default that tab is in an incognito window, without your sign-ins or cookies,
  and the window is closed when the step ends. If you tick "Browse signed in" on a step, it uses a background tab of your browser profile instead, so a site you are signed in to sees you as signed in; for that reason it then goes only to sites whose
  addresses your workflow or its inputs give. Either way it types only on sites you named or the page you ran the workflow on, asks you before it clicks a button in a form, any button once it has entered something on the page, or a control named in
  English for an action such as send, buy or delete, never saves downloads, and cannot reach your local network. What it types comes from your workflow, its inputs and earlier steps, and goes to that site. The extension reads the page's outline and
  sends it to your AI provider, as above; it does not read your cookies or passwords, and does not type into password fields. A step that browses signed in can also mark places on the site for a showcase: when you press "Show me", the extension opens
  those same pages in a new tab of your profile, outlines each place with Chrome's own highlight and clicks through only the links and menus the agent used, never anything it would have asked you about. Nothing is sent to your AI provider while it
  plays.

With no provider set up, a demo provider answers with placeholder text, and nothing leaves your device.

## Page content

"Read current page" reads the visible text of your active tab only when an agent step you run uses it. The right-click menu and keyboard shortcut read the text you selected. This text is sent only to your AI provider, as above.

The button beside selected text is off until you turn it on for a site. On those sites the extension runs in every page you open, and looks at your selection to know when to show the button. Nothing is sent anywhere until you pick an action. Then the
text you selected goes to your AI provider and, for actions that ask for it, the paragraph around it with the addresses of up to 5 links in it; links with a query are left out. It does not read what you type into form fields. Turning a site off gives
Chrome's access to it back, unless you allowed every site.

## Permissions

- `storage`, `unlimitedStorage`: keep your library and history on this device without Chrome's small default limit
- `sidePanel`: show the extension in Chrome's side panel
- `contextMenus`: the right-click menu that runs a template on selected text
- `activeTab`, `scripting`: read the selected text or page text of the tab you are on, and show a run's result over that page, when you ask
- `notifications`: say the extension is ready after install, and show a right-click or shortcut run's result when it cannot be shown on the page
- Host access to the AI providers listed above and `localhost`: send your requests to them
- Optional access to other sites: asked for one site when you turn the button on for it, and for all sites when you allow actions that read other websites
- Optional `debugger`: asked for when you first run a workflow that uses a browser tab, to open and read pages in a tab the agent opens itself. It is never used on your own tabs, and Chrome shows a bar while it is in use. Browsing signed out also
  needs "Allow in Incognito", which only you can turn on, at `chrome://extensions`

## Your control

Delete history in the History tab, remove templates and workflows in their tabs, and clear your API keys in Settings. Removing the extension deletes everything it stored on this device.

## Children

The extension is not directed at children under 13 and does not knowingly collect their data.

## Changes

Changes to this policy are published in this file, with a new effective date.

## Contact

Questions: open an issue at [github.com/IvanZdanovich/ai-toolbox/issues](https://github.com/IvanZdanovich/ai-toolbox/issues).
