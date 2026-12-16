# Chrome Web Store listing

What to paste into the developer dashboard. Images are in this folder; rebuild them with `npm run store-images`.

## Store listing

- **Name:** AI Toolbox
- **Summary (132 characters max):** Reusable prompt templates and agentic workflows in the side panel, run with your own AI provider or a local model.
- **Category:** Productivity
- **Language:** English
- **Screenshots:** `screenshot-1.png` to `screenshot-5.png` (1280×800)
- **Small promo tile:** `promo-small.png` (440×280)
- **Icon:** `chrome-extension/icons/icon-128.png`

**Description** (paste as is; the store keeps line breaks):

```text
AI Toolbox keeps the prompts you repeat as templates, with fields you fill in each time, and chains them into workflows that run step by step in Chrome's side panel.

• Templates with your own fields, and a starter library for summaries, explanations, tickets, replies and translations
• Workflows that chain AI calls, saved templates and agents that can read the current page, fetch a URL or browse in a tab of their own
• Run a template on selected text from the right-click menu or a keyboard shortcut
• Bring your own provider: OpenAI, Anthropic Claude, Google Gemini, xAI, Mistral, DeepSeek, Groq, OpenRouter or any compatible endpoint, or a local model through Ollama, llama.cpp, LM Studio or Chrome's built-in AI
• API keys stay on this device; templates and workflows sync to your other Chrome devices
• History of runs and chats, deleted automatically after the limits you choose
• Import and export your library

No account, no analytics. Your text goes only to the AI provider you choose.
```

## Privacy tab

- **Single purpose:** Run the user's saved AI prompt templates and workflows on text they type, select, or let an agent read, using an AI provider the user configures.
- **Privacy policy URL:** https://github.com/IvanZdanovich/ai-toolbox/blob/main/PRIVACY.md

**Permission justifications:**

| Permission                      | Justification                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                       | Saves the user's templates, workflows, settings and run history.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `unlimitedStorage`              | Run history and large libraries exceed the default local storage limit; history is trimmed by user-set limits.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `sidePanel`                     | The extension's whole interface lives in the side panel.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `contextMenus`                  | Adds a right-click menu that runs a chosen template on the selected text.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `activeTab`                     | Reads the selection or page text of the current tab only after the user clicks the menu, presses the shortcut or runs an agent step that reads it.                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `scripting`                     | Injects the script that reads the selection or page text, and draws the result over the page, in the tab the user acted on.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `notifications`                 | Shows the result of a right-click or shortcut run when it cannot be shown on the page, and a one-time ready message after install.                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Host permissions (AI providers) | Sends the user's requests to the AI provider they configured.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `localhost`, `127.0.0.1`        | Reaches local model servers (Ollama, llama.cpp, LM Studio) on the user's computer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Optional `<all_urls>`           | Requested site by site, only when an agent step the user runs fetches a page on that site.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Optional `debugger`             | Asked for only when the user runs a workflow with the "Use a browser tab" tool. Opens, reads and fills in pages in a tab the extension creates, never one of the user's: by default in its own incognito window, closed when the step ends, or, if the user ticks "Browse signed in", in a background tab of their profile, limited to sites the workflow names. Sends only the Page, Fetch, Accessibility, DOM and Input commands needed to load, screen, read the page and click and type in it; never runs script in the page or reads cookies. A click that may send a form waits for the user to allow it. |

- **Remote code:** No. All code is in the package.

**Data usage** (tick these):

- Authentication information: the user's API keys, stored on the device and sent only to the matching provider
- Website content: selected text and page text, sent only to the user's chosen AI provider when they run something
- User activity: none · Personal communications, location, health, financial, personally identifiable information: not collected unless the user puts it in a prompt

Certify all three: not sold to third parties; not used for purposes unrelated to the single purpose; not used for creditworthiness or lending.
