# AI Toolbox — Privacy Policy

Effective: 16 December 2026

AI Toolbox is a Chrome extension. It has no server of its own, no accounts, no analytics and no advertising. The developer receives none of your data.

## What the extension stores

All of it stays in your browser's extension storage.

| Data                                              | Where it is kept                                                                         |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Templates and workflows                           | On this device, and copied to Chrome sync while they fit, so your other devices get them |
| Settings (provider, model, endpoint, preferences) | Chrome sync                                                                              |
| API keys                                          | On this device only; never synced, never included in a backup file                       |
| Run, workflow and chat history                    | On this device only; deleted automatically after the limits you choose in Settings       |

Chrome sync is run by Google under your Google account and [Google's Privacy Policy](https://policies.google.com/privacy). Turning off sync for extensions in Chrome keeps everything on this device.

## What leaves your device, and where it goes

Data leaves only when you run something, and only to the place you chose:

- **Your AI provider.** When you run a template, a workflow or a chat, the extension sends the prompt, with the text you typed, selected, or let an agent read, to the provider you set up in Settings, with your API key. Providers: OpenAI, Anthropic,
  Google Gemini, xAI, Mistral, DeepSeek, Groq, OpenRouter, or an endpoint you enter yourself. What happens to it there is governed by that provider's own privacy policy and terms.
- **Local models.** Ollama, llama.cpp, LM Studio and Chrome's built-in model run on your computer; nothing is sent over the internet.
- **Web pages an agent fetches.** An agent step given the "Fetch a URL" tool requests the addresses it decides to read. Chrome asks you before the extension may reach a new site.

With no provider set up, a demo provider answers with placeholder text, and nothing leaves your device.

## Page content

"Read current page" reads the visible text of your active tab only when an agent step you run uses it. The right-click menu and keyboard shortcut read the text you selected. This text is sent only to your AI provider, as above.

## Permissions

- `storage`, `unlimitedStorage`: keep your library and history on this device without Chrome's small default limit
- `sidePanel`: show the extension in Chrome's side panel
- `contextMenus`: the right-click menu that runs a template on selected text
- `activeTab`, `scripting`: read the selected text or page text of the tab you are on, and show a run's result over that page, when you ask
- `notifications`: say the extension is ready after install, and show a right-click or shortcut run's result when it cannot be shown on the page
- Host access to the AI providers listed above and `localhost`: send your requests to them
- Optional access to other sites: asked for, site by site, only when an agent step fetches a page there

## Your control

Delete history in the History tab, remove templates and workflows in their tabs, and clear your API keys in Settings. Removing the extension deletes everything it stored on this device.

## Children

The extension is not directed at children under 13 and does not knowingly collect their data.

## Changes

Changes to this policy are published in this file, with a new effective date.

## Contact

Questions: open an issue at [github.com/IvanZdanovich/ai-toolbox/issues](https://github.com/IvanZdanovich/ai-toolbox/issues).
