<div align="center">

# CRAFTNOW

**Paste a job. Get a draft that's ready to send.**

A tiny web app that turns any job link or job description into a tailored application email, cover letter, Upwork proposal or LinkedIn message, written only from facts in your own profile.

<sub>A Cyberspace Force project</sub>

</div>

---

## Why

Every job posting deserves a tailored message, but writing one from scratch each time is slow. CraftNow reads the posting, works out what the employer actually cares about, matches it against your real experience, and writes a draft you can copy, tweak and send yourself.

No framework, no build step and no database. It works out of the box with **no API key**.

## Features

- **Bring your own profile.** Upload a resume (PDF, DOCX, TXT), import from your portfolio site, or paste text. AI organizes it into a clean profile without adding anything. Files are read in your browser.
- **Paste a link or the text.** LinkedIn, Greenhouse, Lever, Indeed, Workable and most job pages are read automatically. You can also paste the description, or just type a target role such as "Frontend Developer".
- **Six draft types:** Job Email (subject + body), Cover Letter, Upwork Proposal, LinkedIn Message, Follow-up, Referral Ask.
- **Tone and length:** Professional, Friendly, Confident or Formal; Short, Standard or Detailed.
- **Job match analysis:** key requirements, what you match, gaps (never claimed in the draft) and a fit score.
- **Tips before you send.** It picks up posting instructions such as a required subject line or code word.
- **One-click refine:** Shorter, More confident, Stronger opening… or any instruction of your own. Manual edits are kept.
- **Truth-only writing.** The prompt forbids invented experience, numbers and skills, and bans clichés like "passionate" or "I am writing to express my interest".
- **History:** your last 40 drafts are saved in the browser and can be reopened and refined.
- **Copy buttons** for the subject, the body or both, plus **Open in mail** when the posting lists an email address.
- **Many AI providers**, including free Chinese models (DeepSeek, Qwen, GLM, Kimi, ERNIE) and a no-key option.

## Quick start

```bash
cd craft-now
npx vercel dev
```

Open the local URL and:

1. **Add your profile.** The Profile panel opens on first visit. Upload your resume or LinkedIn PDF (on LinkedIn: More, then Save to PDF), import from your website, or paste text. Review it and save.
2. **Paste a job** link or description.
3. Press **Generate** (or <kbd>Ctrl</kbd> + <kbd>Enter</kbd>). The default provider needs no key.

The richer your profile (achievements, numbers, links), the better the drafts. "Load example" shows a filled-in profile.

## AI providers

Choose one in **Settings**. Keys are stored only in your browser.

| Provider | Models | Cost | Key |
| --- | --- | --- | --- |
| **Free, no key** *(default)* | Open GPT model; DeepSeek, GLM, Kimi, Qwen with a free key | Free, about 1 draft per 45 s without a key | Optional, [enter.pollinations.ai](https://enter.pollinations.ai) |
| **OpenRouter** | Baidu ERNIE (free), DeepSeek, Qwen, GLM, Kimi and more | `:free` models are free; others a fraction of a cent per draft | [openrouter.ai/keys](https://openrouter.ai/keys) |
| **Zhipu GLM** | GLM Flash models | Free | [open.bigmodel.cn](https://open.bigmodel.cn/usercenter/apikeys) |
| **SiliconFlow** | Qwen, GLM, DeepSeek distills | Models tagged "Free" are free | [cloud.siliconflow.cn](https://cloud.siliconflow.cn/account/ak) |
| **DeepSeek** | deepseek-chat, deepseek-reasoner | Very low cost | [platform.deepseek.com](https://platform.deepseek.com/api_keys) |
| **Qwen** (Alibaba DashScope) | qwen-plus, qwen-flash, qwen-max | Free starter quota | [Alibaba Model Studio](https://bailian.console.alibabacloud.com/?apiKey=1) |
| **Google Gemini** | Gemini Flash / Pro | Free tier | [aistudio.google.com](https://aistudio.google.com/apikey) |

- **Load models** pulls the provider's live model list. Model names change often, so use this rather than typing names.
- **Automatic model switching:** if a saved model is retired, the app switches to a current one and tells you.
- **Gemini for links:** a saved Gemini key is also used to read job links the built-in reader can't open, whichever provider writes the draft.

## How it works

```mermaid
flowchart LR
    A["Job link or text"] --> B{"Is it a link?"}
    B -->|yes| C["Page reader (api/fetch-job)"]
    B -->|no| E["Job text"]
    C -->|read ok| E
    C -->|failed| D["Gemini URL reader (if Gemini key saved)"]
    D --> E
    E --> F["Prompt with rules, your profile, job and draft type"]
    F --> G["Selected AI provider"]
    G --> H["Analysis, subject, body and tips"]
    H --> I["Editable draft and match card"]
```

**Reading job links** (`api/fetch-job.js`):

1. **LinkedIn** links are rewritten to LinkedIn's public guest endpoint, so no login is needed. The result is cleaned down to title, company, location, criteria and description.
2. **Other job boards:** structured `JobPosting` data is used when the page has it, otherwise cleaned page text.
3. If both fail and a Gemini key is saved, Gemini's URL reader tries.
4. Otherwise you're asked to paste the description.

**Calling AI providers** (`js/llm.js`): requests go straight from the browser. Providers that block browser requests (e.g. Zhipu) are relayed through `api/llm.js`, which only forwards to an allowlist of providers and never stores keys.

## Deploy to Vercel

```bash
npx vercel --prod
```

Or push to GitHub and import the repo at [vercel.com/new](https://vercel.com/new):

| Setting | Value |
| --- | --- |
| Framework preset | Other |
| Root directory | `craft-now` (if it sits inside a larger repo) |
| Build command | *(none)* |
| Environment variables | *(none)* |

## Run locally

ES modules don't load from `file://`, so serve the folder:

| Command | What works |
| --- | --- |
| `npx vercel dev` | Everything: link reader and provider relay |
| `npx serve .` | Pasted job text and all providers except Zhipu; links fall back to Gemini if a key is saved |

## Customize

| What | Where |
| --- | --- |
| Example profile and profile template | `js/profile.js` (users edit their own in **Profile**) |
| Resume import (PDF / DOCX / TXT) | `js/resume.js` |
| Writing rules, banned phrases, draft types, word counts, tones | `js/prompts.js` |
| Providers and default models | `js/llm.js` |
| Quick-refine buttons | `QUICK_REFINES` in `js/app.js` |
| Colors and components | `css/styles.css` and the Tailwind config in `index.html` |

**Adding a draft type:** add an entry to `DOC_TYPES` in `js/prompts.js` with a `label`, `hasSubject`, word ranges per length and a `guide`. The UI picks it up automatically.

**Adding an OpenAI-compatible provider:** add it to `PROVIDERS` in `js/llm.js`. If it blocks browser calls, also add its base URL to `BASES` in `api/llm.js`.

## Project structure

```
craft-now/
├── index.html          Page markup (Tailwind via CDN)
├── css/styles.css      Design tokens and components
├── js/
│   ├── app.js          UI, state, settings, history
│   ├── llm.js          Multi-provider AI client
│   ├── prompts.js      Writing rules, draft types, profile-import prompt
│   ├── resume.js       Resume text extraction (pdf.js, mammoth)
│   └── profile.js      Example profile and template
├── api/
│   ├── fetch-job.js    Job page reader (Vercel function)
│   └── llm.js          Relay for providers that block browser calls
├── vercel.json         Function timeouts
└── package.json
```

## Privacy and security

- **No server-side storage.** API keys, your profile and history live in your browser's `localStorage`, prefixed `craftnow:`. Clearing site data removes them. Anyone with access to your browser profile can read them.
- **Your text goes to the AI provider.** The job text and your profile are sent to whichever provider you select. Uploaded resume files are read in the browser; only their extracted text is sent, and only if "Organize with AI" is on.
- **The relay** passes keys through to an allowlisted set of providers and does not log or store them.
- **The page reader** only fetches public `http(s)` URLs. It blocks localhost and private-network addresses, including on redirects.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| "Couldn't read that link" | The page needs a login or blocks bots. Copy the description text and paste it instead. |
| "Free service limit… try again in N seconds" | The keyless tier allows about one draft every 45 s. Wait, or add a free Pollinations key. |
| "Rate limit reached" on OpenRouter | Free models are rate limited. Wait a minute or pick another model. |
| "Model not found" | Open Settings and click **Load models**. The app usually switches automatically. |
| "Did not return valid JSON" | Small models sometimes break the format. Retry or choose a larger model. |
| Blank page locally | You opened `index.html` as a file. Use `npx vercel dev` or `npx serve .`. |
| Zhipu fails locally | It blocks browser calls. Run with `npx vercel dev` or deploy. |

## Tech

Plain HTML, CSS and JavaScript (ES modules) · Tailwind CSS via CDN · Inter font · Vercel serverless functions (Node 18+)

---

<div align="center"><sub>CRAFTNOW · by Cyberspace Force</sub></div>
