# CraftNow

Paste a job link or a job description and get a tailored draft you can copy and send:

- **Job Email** (subject + body, ready to send with your resume)
- **Cover Letter**
- **Upwork Proposal**
- **LinkedIn Message**
- **Follow-up** email
- **Referral Ask**

Each draft comes with a **job match analysis** (what you match, gaps, fit score) and short tips for before you send. Refine any draft in one click ("Shorter", "More confident"...) or with your own instruction.

Plain HTML, CSS and JavaScript, with Tailwind from the CDN. No build step. Minimal monochrome design (white canvas, #171A20 ink, one #3E6AE1 accent).

## AI providers

Pick one in **Settings**. Keys are stored only in your browser.

| Provider | Models | Cost | Get a key |
| --- | --- | --- | --- |
| **Free, no key** (default) | Pollinations: open GPT model without a key; DeepSeek, GLM, Kimi, Qwen with a free Pollinations key | Free. Keyless use allows about 1 draft per 45 s | Not needed (optional: enter.pollinations.ai) |
| **OpenRouter** (recommended) | Baidu ERNIE, DeepSeek, Qwen, GLM, Kimi + other free models | `:free` models are free (rate limited); Chinese flash models cost a fraction of a cent per draft | openrouter.ai/keys |
| **Zhipu GLM** | GLM Flash models | Free | open.bigmodel.cn |
| **SiliconFlow** | Qwen, GLM, DeepSeek distills | Models tagged "Free" are free | cloud.siliconflow.cn |
| **DeepSeek** | deepseek-chat, deepseek-reasoner | Very low cost | platform.deepseek.com |
| **Qwen** (Alibaba DashScope) | qwen-plus, qwen-flash, qwen-max | Free starter quota | Alibaba Cloud Model Studio |
| **Google Gemini** | Gemini Flash / Pro | Free tier | aistudio.google.com/apikey |

- **Load models** pulls the live model list from the provider. On OpenRouter, free Chinese models come first, then other free models, then the cheapest Chinese models. Model names change often, so use this instead of typing names.
- If a saved model is retired, the app switches to a current one automatically and tells you.
- Some providers (e.g. Zhipu) block direct browser calls. Those calls are relayed through `/api/llm`, a small Vercel function that only forwards to the providers above and never stores your key.
- If you also save a **Gemini key**, it is used to read job links the built-in reader can't open, whatever provider you write with.

## How job links are read

1. `/api/fetch-job` (Vercel function) fetches the page server-side:
   - LinkedIn job links → LinkedIn's public guest endpoint (no login needed), cleaned to title, company, location, criteria and description.
   - Greenhouse, Lever, Indeed, Workable and similar → schema.org `JobPosting` data when present, otherwise cleaned page text.
2. If that fails and a Gemini key is saved → Gemini's URL reader.
3. Otherwise you're asked to paste the description text.

No posting at all? Type the role in **Target role** (e.g. "Frontend Developer role") and it writes for that role.

## Run locally

ES modules don't load from `file://`, so use a local server:

```bash
npx vercel dev   # full experience: link reader + provider proxy
npx serve .      # static only: paste job text; OpenRouter/SiliconFlow/DeepSeek/Qwen/Gemini still work
```

## Deploy to Vercel

```bash
npx vercel --prod
```

Or push to GitHub and import at vercel.com/new. Set **Root Directory** to `craft-now` if it's inside a larger repo. Framework preset: **Other**. No build command or environment variables needed.

## Customize

| What | Where |
| --- | --- |
| Default profile (the only facts the AI may use) | `js/profile.js` (or edit in Settings) |
| Writing rules, draft types, tones, word counts | `js/prompts.js` |
| Providers, default models | `js/llm.js` |
| Quick refine buttons | `QUICK_REFINES` in `js/app.js` |
| Colors, components | `css/styles.css` + Tailwind config in `index.html` |

## Project structure

```
craft-now/
├── index.html          UI (Tailwind CDN)
├── css/styles.css      design tokens + components
├── js/
│   ├── app.js          UI logic, settings, history
│   ├── llm.js          multi-provider client (Gemini + OpenAI-compatible)
│   ├── prompts.js      system prompt, draft types, output format
│   └── profile.js      default candidate profile
├── api/
│   ├── fetch-job.js    job page reader
│   └── llm.js          CORS relay for LLM providers
└── vercel.json         function timeouts
```
