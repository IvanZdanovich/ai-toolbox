# AI Toolbox

A Chrome extension for the AI tasks you repeat on the pages you read. Select text, point at the button beside it, and define a term, adapt an idiom, check a claim or find its source, with the answer right there. Write your own actions as prompt
templates, chain them into agentic workflows, and run them on cloud or local models.

| Templates                                        | Workflows                                        | Running a workflow                                          |
| ------------------------------------------------ | ------------------------------------------------ | ----------------------------------------------------------- |
| ![Templates tab](docs/screenshots/templates.png) | ![Workflows tab](docs/screenshots/workflows.png) | ![A workflow's run form](docs/screenshots/workflow-run.png) |

## Features

- **A button beside the text you select**, on the sites you turn it on for: point at it, pick a template or workflow, and read the answer on the page
- Reusable prompt templates with custom variables
- **Agentic workflows** — chain prompts, saved templates and tool-using agents into one repeatable run
- Cloud and **local** AI providers, with per-provider model and endpoint settings
- A side panel for writing templates and workflows, filling in longer forms, chats and history
- Prompt, workflow and chat history (kept on this device, not synced), cleaned up automatically: choose in Settings how many entries to keep (25 to 500, 100 by default) and after how long to delete them (30 days by default; from a day to a year, or
  never)
- Templates and workflows kept on your computer with no size limit, and synced to your other devices while they fit in Chrome's 100 KB
- Import/Export templates and workflows
- Right-click menu and a keyboard shortcut that run a template on the text you selected
- An animated toolbox assistant that gives notifications and tips, and can be turned off

## The button on pages

The button is off everywhere until you turn on a site: type its address in Settings, under **Button on pages**, or select text there, right-click and choose **AI Toolbox › Show or hide the button on this site**. Chrome then asks you to allow that
site. Select text on it and a small button appears; point at it, or click it, for the list. The answer opens in a card beside the text, with Stop while it works and Copy when it is done, and is kept in History. Escape closes the card.

Until you choose others, it lists Define in Context, Explain an Idiom, Idiom Localization, Fact-Check a Claim and Find the Source. You can list up to 8 of your templates and workflows. One that needs more than the selection, or drives a browser tab,
opens in the side panel instead (its name ends in "…").

- **Your language or culture** in Settings fills any field named `reader_language`, `to_language` or `target_culture`. Left empty, it is your browser's language.
- A field named `text_around_it` gets the paragraph the selection is in, up to 1,500 characters, with the addresses of up to 5 links in it.
- Fact-Check a Claim and Find the Source read other websites, which Chrome has to allow once: **Allow reading other websites** in the same section. Started from a page, they fetch only addresses they were shown, and search only the sites their steps
  name.
- It works on the page's own text, not inside form fields or frames. By keyboard, use the right-click menu or the shortcut.

## Agentic workflows

A workflow is an ordered list of steps that share one context. Three step types:

| Type                        | What it does                                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Ask the AI**              | One model call.                                                                                                                            |
| **Let an agent work on it** | A tool-calling loop: the model calls tools, reads the results, and repeats until it can answer or has used its rounds.                     |
| **Run a saved template**    | Runs one of your templates as it is. For each of its fields you choose: ask for it at the start, or fill it with an earlier step's result. |

Each step's result has a **result name**. Later steps use it as `{steps.result_name}`, or `{previous}` for the step just before. Any other `{placeholder}` becomes an input you fill in when you run the workflow. The **Insert** buttons under a prompt
write all of these for you.

A template step lists the template's fields with a **Filled with** choice each, and shows what the template sends. Picked after another step, its first field starts filled with that step's result.

Tools an agent step can be given:

- **Read current page** — the visible text of your active browser tab
- **Fetch a URL** — retrieves a public page or API endpoint as text
- **Use a browser tab** — opens public pages in a browser tab of its own, reads them as an outline of headings, text and numbered controls, and can click, type and choose options there to fill in forms. By default it browses signed out, in a
  minimised incognito window that closes when the step ends; this needs "Allow in Incognito" turned on for AI Toolbox at `chrome://extensions`. Tick **Browse signed in** on a step to reach pages behind your sign-in instead: it then uses a background
  tab of your profile and goes only to sites whose addresses the workflow or its inputs give. It types only on those sites, or the page you ran the workflow on, and the run asks you before it clicks a button in a form, any button once it has entered
  something on the page, or a control named in English for an action such as send, buy or delete, listing what was entered. Chrome asks once to let AI Toolbox control a tab, and shows a bar while a step does. Browsing signed in, the agent can also
  **show** places on the site, each with a note, in the order you would use them: **Show me** on the finished step then plays them in a tab in front of you, outlining each place and clicking through the links and menus the agent used, slowly enough
  to read, with Pause, Continue, Back, Next and Stop in the side panel. The **Show Me How on This Site** starter finds something on the site you have open and shows you the way to it
- **Run a saved template** — reuses one of your existing prompts

Tools are opt-in per step, agent loops are bounded by a per-step number of rounds, and a run can be stopped mid-flight.

![Editing a workflow's steps](docs/screenshots/workflow-edit.png)

## Starter library

A fresh install starts with templates and workflows for work that comes up again and again. Each says when to use it, so the chat can pick the right one, and each prompt states its goal, how to lean when instructions conflict, and a check to run
before answering. Edit, duplicate or delete any of them. They are added once, on first launch; an existing library is left as it is.

**Templates.** The first four need only the text you select, so a right-click runs them at once. Until you choose what the right-click menu lists, it lists the first templates, so these are there from the start.

| Template                   | Use it to                                                                                                 |
| -------------------------- | --------------------------------------------------------------------------------------------------------- |
| Summarize Text             | Get the gist, key points, and any asks and deadlines of a long passage or thread                          |
| Explain Simply             | Put jargon into plain words, with the terms explained and an everyday example                             |
| Explain Code               | Learn what a snippet does, step by step, and where it may break                                           |
| Complete a Ticket          | Fill out a thin ticket in your team's format, with Given/When/Then criteria and open decisions listed     |
| Social Media Post          | Write a post for one platform, within its rules                                                           |
| Spreadsheet Formula Helper | Get an Excel or Google Sheets formula, explained and checked on sample rows                               |
| Email Triage & Rewrite     | Rate the urgency of your draft email and make its ask clear                                               |
| Reply to a Message         | Answer every question in a message and make your points                                                   |
| Bug Ticket from Title      | Turn a short bug title into a reproducible ticket                                                         |
| Story Ticket from Title    | Turn a feature title into a user story with acceptance criteria                                           |
| Goal Breakdown             | Plan a large goal: dated milestones, the next 2 weeks' tasks, and the risks to the deadline               |
| Pull Request Description   | Write a PR description from the diff, commits or notes, with how to test it                               |
| Context-Aware Translation  | Translate so it reads naturally where it will be used                                                     |
| Idiom Localization         | Adapt idioms and cultural references for another audience                                                 |
| Define in Context          | Learn what a word, name or abbreviation means where you found it                                          |
| Explain an Idiom           | Learn what an idiom, slang or cultural reference means, how it sounds, and the same idea in your language |
| Template Builder           | Turn a task you repeat into a new template of your own                                                    |

**Workflows.** Each one reads first, from your active tab or from pages it fetches, then writes only from what it read.

| Workflow                 | Steps                                                                                                                                              |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Research Brief           | Gather findings from the web → write a brief with every source linked                                                                              |
| Research to Claude Skill | Gather what experts and real failures teach → keep only entries an agent would get wrong → write a `SKILL.md` → list its weak writing → rewrite it |
| Page to Action Items     | Read the page → list owners, actions and dates as a table                                                                                          |
| Draft, Critique, Revise  | Write a draft → list its weak points → rewrite to fix them                                                                                         |
| Summarize This Page      | Read the page → summary, what it says about why you are reading, and whether it is worth reading in full                                           |
| Reply to This Thread     | Read the email, chat or issue in your tab → write a reply that answers every open question                                                         |
| Job Post to Application  | Read the posting → table of how you match, with the gaps → cover letter                                                                            |
| Compare Options          | Gather the facts from each option's page → comparison table and a pick                                                                             |
| Fact-Check a Claim       | Gather evidence from sources → verdict, with links                                                                                                 |
| Find the Source          | Gather pages that carry a statement or quote → the original, what it says, and what was changed                                                    |
| Article to Social Posts  | Read the article → one post per platform, with its link                                                                                            |

**Research to Claude Skill** writes a Claude skill in the format this repo's own skills follow: a `Use when … Not for …` description of at most 50 words, an Intent with a tie-break, Steps only where order matters, Reasoning Principles that each name
the failure they prevent and their cost, and Validation checks. Two of its five steps are about the writing alone: a strict editor pass that quotes every vague amount, long sentence or entry an agent would not need, and a rewrite that fixes each one.

## Supported providers

**Cloud:** OpenAI (GPT-6.x / GPT-5.6), Anthropic Claude (Opus 5.5, Sonnet 5.5, Fable 5.2, Haiku 5.5), Google Gemini (4 and 3.x), xAI Grok 4.x, Mistral, DeepSeek, Groq, OpenRouter.

**Local:** Ollama (`http://localhost:11434/v1`), llama.cpp `llama-server` (`http://localhost:8080/v1`), LM Studio (`http://localhost:1234/v1`), plus a **Custom** option for any OpenAI-compatible endpoint. Local providers need no API key, take a
configurable endpoint URL, and the settings page can list the models your server is actually serving.

Every provider works with agent steps: tool definitions are translated to each API's native format (OpenAI functions, Anthropic `input_schema`, Gemini function declarations). The exception among OpenAI's models is GPT-6.1 Terra, which has no tool
calling on the API used here. Under **More options** a step can be given a provider and model of its own — run a cheap local model for extraction and a frontier model for the final write-up.

## Installation

### Load the Extension (Chrome/Edge)

1. **Download or clone this repository**

   ```bash
   git clone https://github.com/IvanZdanovich/ai-toolbox.git
   ```

2. **Open your browser's extension page**

   - **Chrome**: Navigate to `chrome://extensions/`
   - **Edge**: Navigate to `edge://extensions/`

3. **Enable Developer Mode**

   - Toggle the "Developer mode" switch in the top-right corner

4. **Load the extension**

   - Click "Load unpacked" button
   - Navigate to and select the `chrome-extension/` folder from this project
   - The extension icon should appear in your browser toolbar

5. **Start using AI Toolbox**

   - Click the extension icon to open the side panel
   - Go to Settings to configure your AI provider and API key
   - Create templates and start automating!

## Usage

1. Click the AI Toolbox icon in your browser toolbar
2. In Settings, pick a provider, then set its API key (or endpoint URL for a local server) and model. Use **Test connection** to confirm it works. **Chrome built-in AI** goes first when your Chrome has it: Gemini Nano, running on your computer, free,
   with nothing sent anywhere. The side panel offers the one-time download (or says how to turn it on), and once it's ready it answers chats and templates and picks the template that fits in the chat. The provider you pick answers whenever it's off,
   not ready, or asked for something it can't do, such as agent steps that use tools, and right-click actions. In browsers without it (Edge, Brave, older Chrome) it is never mentioned. With no provider set up, a demo provider gives placeholder
   replies. Turn it off per computer with **Use it first on this computer**
3. **Templates** tab: pick a template, fill in the variables, click Run
4. **Workflows** tab: pick a workflow, fill in its inputs, and watch each step run — including which tools an agent step calls. If a run stops or fails, **Continue** goes on from that step with the earlier results, and **Restart** runs everything
   again
5. **Chat** (bottom left): ask anything. When a request fits one of your templates, it is used, with its variables filled in from what you have said; anything the conversation hasn't said is asked for. A note under the reply shows which template was
   used and with what
6. View results in the History tab: what each run was given and what came back, with the reason when one failed. Copy a result or run it again. Chats are kept there too, as they go: copy one, or continue it where you left off
7. The **toolbox** in the bottom-right corner (see [The toolbox assistant](#the-toolbox-assistant)) tells you what happened, thinks while something works, and shares tips

The full screen button at the bottom opens the panel in a tab of its own, with the editor or run you had open.

![Settings](docs/screenshots/settings.png)

## The toolbox assistant

![The toolbox's moods and idle scenes](docs/screenshots/assistant-poses.png)

<img src="docs/screenshots/assistant-tip.png" alt="The toolbox giving a tip in a speech bubble" width="280" align="right">

The toolbox stands over the page and speaks in bubbles: every notification, and the Chrome AI hint, come from it while it is shown.

- **It reacts.** It talks as it speaks, hops with the lid flipping open on success, frowns and sweats on an error, raises an alert on a warning, and thinks, with a thought cloud, while a run or chat is working.
- **It gives tips.** Left alone, it shares one tip about the screen you're on, then waits until you next click or move it before another. Turn them off with **Tips** in Settings.
- **It moves.** Drag it anywhere, or focus it and use the arrow keys (Shift for long steps); Home sends it back, Escape closes what it is saying, and clicking it opens a chat. Shake it about while carrying it, and it lands dizzy.
- **It idles.** Now and then it waves, glances around, stretches, taps a foot, yawns or hums. Bored, after 30 seconds with nothing happening, it plays a scene: fetches a coffee and sips it until you click it, which makes it throw the cup away; reads
  a book sitting on the bottom bar; takes a tool out of itself and wonders at it; strolls along the bottom and hums its way back; juggles three nuts and takes a bow; or polishes itself until it shines. Anything that happens brings it straight back.
- **It sleeps.** After 90 seconds with nothing from you or the page, it nods off, and yawns when woken.

With *reduce motion* set in your system, it stays still and plays no scenes, and every state still shows. Don't want it at all? Turn off **Show the animated toolbox** in Settings, and the same messages show as ordinary notifications.

## Development

### Prerequisites

- Node.js 26+
- Chrome or Edge browser

### Setup

```bash
npm install
npm test           # Run the jsdom suite (unit, integration, cross)
npm run lint       # Check code quality
npm run test:e2e   # Drive the shipped UI in a real Chrome (Playwright)
npm run test:smoke # Check the install in a real Chrome (chrome-devtools CLI)
npm run package    # Zip chrome-extension/ into dist/ for the Chrome Web Store
npm run icons      # Scale dev/tools/icons/icon.png into the extension's icons
npm run screenshots # Retake the README screenshots in docs/screenshots/ from the extension
npm run store-images # Build the store screenshots and promo tile into docs/store/
```

`npm run test:e2e` runs the user flows under `dev/reqs/e2e/` with Playwright, in a real Chrome with the unpacked extension loaded. It needs `npx playwright install chromium` once, no API key — the flows drive the demo provider — and it is the only
level that touches the shipped UI: a case clicks and types the way a person does, through the commands, selectors and copy under `dev/reqs/support/`.

`npm run test:smoke` drives a real Chrome through the [`chrome-devtools` CLI](https://github.com/ChromeDevTools/chrome-devtools-mcp), which `npm install` provides; it is not part of `npm test` or CI. Where the e2e flows are about what a person does,
the smoke checks are about the install — Chrome accepting `manifest.json`, page modules resolving without a bundler, the service worker registering.

Every spec is `<subject>.spec.js`, with the level in the infix before it (`.integration.`, `.e2e.`, `.cross.`; bare for unit) — Vitest runs all of them but `.e2e.`, which is Playwright's — and every case title reads `Subject: Given/When/Then …` — so
the run output names what broke and what owns it, and `npm test -- --reporter=verbose | grep TemplateManager` lists what a module is held to. `dev/reqs/rules/spec-titles.rules.js` enforces it.

Only `chrome-extension/` ships: load it unpacked, or upload the zip `npm run package` builds. Everything else sits in `dev/`:

- `dev/reqs/` — the specs, one flat directory per level (`unit/`, `integration/`, `e2e/`, `cross/`, `browser/`, each `-examples/` beside it), the shared doubles and drivers in `support/`, the lint rules in `rules/`, and the decisions in `adr/`
- `dev/evals/` — 2 or 3 usage examples for every starter template and workflow, with what a right answer has to mean, and `library-review.md`, the verdicts on real outputs. `ANTHROPIC_API_KEY=... npm run examples` runs them on Claude; all of them
  cost about $3.50, `-- --only "fact-check"` runs some
- `dev/constraints/` — boundaries only the lint rules read; the ones the app reads at run time are in `chrome-extension/constraints/`
- `dev/tools/` — icon and store-image builders, packager and the local SonarQube runner, with its config in `dev/sonar/`
- `dev/vitest.config.js`, `dev/playwright.config.js` — the test runners, passed with `--config` by the npm scripts

Configs that tools and editors look for at the root (`eslint.config.js`, Prettier, Stylelint, HTMLHint, EditorConfig) stay there.

Dependencies are dev-only; the extension ships none. `.npmrc` turns off install scripts and takes a release only once it is three days old. `package.json` overrides htmlhint's `glob` to `^14.0.9`: htmlhint 1.9.2 asks for glob 13, which with its
minimatch carries three moderate advisories (GHSA-qxr8-q827-836c, GHSA-c6wh-w8c3-cv3g, GHSA-g3hv-75wg-m249). Drop the override once htmlhint depends on glob 14.

## Privacy

No account, no analytics, no server of its own: your text goes only to the AI provider you choose. See [PRIVACY.md](PRIVACY.md).

## License

MIT

## Author

Ivan Zdanovich
