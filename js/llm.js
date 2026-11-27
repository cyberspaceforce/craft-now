// Multi-provider LLM client: Google Gemini + OpenAI-compatible providers
// (OpenRouter, Zhipu GLM, SiliconFlow, DeepSeek, Qwen/DashScope).
// Calls go straight from the browser; if a provider blocks browser (CORS) calls,
// they are retried through the /api/llm proxy on Vercel.

export const PROVIDERS = {
  free: {
    label: 'Free, no key',
    tagline: 'Pollinations · add free key for DeepSeek, GLM, Kimi',
    free: true,
    noKey: true,
    // without a key: Pollinations "Classic" API (anonymous tier, 1 reply / ~45s per IP)
    keylessUrl: 'https://text.pollinations.ai/openai',
    keylessModel: 'openai-fast',
    // with a (free) Pollinations key: full gateway incl. Chinese models
    base: 'https://gen.pollinations.ai/v1',
    keyUrl: 'https://enter.pollinations.ai',
    keyPlaceholder: 'Optional: free Pollinations key unlocks DeepSeek, GLM, Kimi, Qwen',
    defaultModel: 'openai-fast',
    models: ['openai-fast'],
    keyedModels: ['deepseek/deepseek-v4.1-flash', 'z-ai/glm-5.3-flash', 'moonshotai/kimi-k3', 'qwen/qwen3.8-flash', 'openai-fast'],
    note: 'Works with no key at all (open GPT model, about one draft every 45 seconds). Add a free Pollinations key to use Chinese models: DeepSeek, GLM, Kimi and Qwen.',
  },
  openrouter: {
    label: 'OpenRouter',
    tagline: 'ERNIE, DeepSeek, Qwen, GLM, Kimi',
    free: true,
    base: 'https://openrouter.ai/api/v1',
    keyUrl: 'https://openrouter.ai/keys',
    keyPlaceholder: 'sk-or-v1-…',
    defaultModel: 'baidu/ernie-5.5-flash-preview:free',
    models: ['baidu/ernie-5.5-flash-preview:free', 'deepseek/deepseek-v4.1-flash', 'qwen/qwen3.8-flash', 'z-ai/glm-5.3-flash', 'moonshotai/kimi-k3'],
    note: 'Models ending in ":free" cost nothing (rate limited). Chinese models are listed first. Paid DeepSeek / Qwen / GLM flash models cost a fraction of a cent per draft.',
  },
  zhipu: {
    label: 'Zhipu GLM',
    tagline: 'GLM Flash models',
    free: true,
    base: 'https://open.bigmodel.cn/api/paas/v4',
    keyUrl: 'https://open.bigmodel.cn/usercenter/apikeys',
    keyPlaceholder: 'xxxxxxxx.xxxxxxxx',
    defaultModel: 'glm-4-flash',
    models: ['glm-4-flash', 'glm-4.5-flash', 'glm-4-flash-250414', 'glm-z1-flash'],
    note: 'GLM "flash" models are free on BigModel. Add your key and click "Load models" to see current names.',
  },
  siliconflow: {
    label: 'SiliconFlow',
    tagline: 'Qwen, GLM, DeepSeek distills',
    free: true,
    base: 'https://api.siliconflow.cn/v1',
    keyUrl: 'https://cloud.siliconflow.cn/account/ak',
    keyPlaceholder: 'sk-…',
    defaultModel: 'Qwen/Qwen2.5-7B-Instruct',
    models: ['Qwen/Qwen2.5-7B-Instruct', 'Qwen/Qwen3-8B', 'THUDM/glm-4-9b-chat', 'THUDM/GLM-4-9B-0414'],
    note: 'Models marked "Free" in the SiliconFlow catalog cost nothing.',
  },
  deepseek: {
    label: 'DeepSeek',
    tagline: 'Official API, very low cost',
    free: false,
    base: 'https://api.deepseek.com',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    keyPlaceholder: 'sk-…',
    defaultModel: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    note: 'Pay-as-you-go, fractions of a cent per draft.',
  },
  qwen: {
    label: 'Qwen',
    tagline: 'Alibaba Cloud DashScope',
    free: false,
    base: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
    keyUrl: 'https://bailian.console.alibabacloud.com/?apiKey=1',
    keyPlaceholder: 'sk-…',
    defaultModel: 'qwen-plus',
    models: ['qwen-plus', 'qwen-flash', 'qwen-turbo', 'qwen-max'],
    note: 'New accounts get a free token quota.',
  },
  gemini: {
    label: 'Google Gemini',
    tagline: 'Free tier, reads job links',
    free: true,
    keyUrl: 'https://aistudio.google.com/apikey',
    keyPlaceholder: 'AIza…',
    defaultModel: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.5-flash-lite'],
    note: 'A saved Gemini key is also used to read job links the built-in reader cannot open.',
  },
};

const CHINESE_VENDORS = /^(deepseek|qwen|moonshotai|z-ai|thudm|zhipu|minimax|tencent|baidu|stepfun|meituan|bytedance|internlm|01-ai)\//i;

class LLMError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

/* ---------------- public API ---------------- */

export async function complete({ provider, apiKey, model, system, prompt, json = false, jsonShape = '', temperature = 0.7, tools }) {
  if (!apiKey && !PROVIDERS[provider].noKey) throw new LLMError(`Add your ${PROVIDERS[provider].label} API key in Settings.`);
  const userPrompt = json && jsonShape ? `${prompt}\n\n${jsonShape}` : prompt;
  if (provider === 'gemini') return geminiGenerate({ apiKey, model, system, prompt: userPrompt, json, temperature, tools });

  const body = {
    // keyless Pollinations only serves its anonymous model
    model: provider === 'free' && !apiKey ? PROVIDERS.free.keylessModel : model,
    temperature,
    max_tokens: 4096,
    messages: [
      { role: 'system', content: system || 'You are a helpful assistant.' },
      { role: 'user', content: userPrompt },
    ],
  };
  if (json) body.response_format = { type: 'json_object' };

  let data;
  try {
    data = await openaiCall(provider, apiKey, 'chat/completions', body);
  } catch (e) {
    // some models/providers reject response_format: retry without it
    if (json && e.status === 400) {
      delete body.response_format;
      data = await openaiCall(provider, apiKey, 'chat/completions', body);
    } else throw e;
  }

  const msg = data.choices?.[0]?.message;
  const text = stripThinking(msg?.content || '');
  if (!text) {
    const reason = data.choices?.[0]?.finish_reason || 'empty response';
    throw new LLMError(`The model returned no text (${reason}). Try again or pick another model.`);
  }
  return text;
}

export async function listModels(provider, apiKey) {
  if (provider === 'gemini') return geminiListModels(apiKey);
  if (provider === 'free') return apiKey ? PROVIDERS.free.keyedModels : PROVIDERS.free.models;
  if (provider === 'openrouter') {
    // public endpoint, no key needed
    const r = await fetch('https://openrouter.ai/api/v1/models');
    const d = await r.json();
    const all = (d.data || []).filter((m) => m.id && !m.id.endsWith(':batch'));
    const price = (m) => Number(m.pricing?.prompt || 0) + Number(m.pricing?.completion || 0);
    const isFree = (m) => m.id.endsWith(':free') || price(m) === 0;
    const isCn = (m) => CHINESE_VENDORS.test(m.id);
    const perM = (m) => `$${(Number(m.pricing?.prompt || 0) * 1e6).toFixed(2)}/M tokens`;
    const cnFree = all.filter((m) => isFree(m) && isCn(m)).map((m) => ({ id: m.id, label: 'Free · Chinese' }));
    const free = all.filter((m) => isFree(m) && !isCn(m)).map((m) => ({ id: m.id, label: 'Free' }));
    const cnCheap = all
      .filter((m) => !isFree(m) && isCn(m) && /flash|turbo|lite|mini|air/i.test(m.id))
      .sort((a, b) => price(a) - price(b))
      .slice(0, 25)
      .map((m) => ({ id: m.id, label: `${perM(m)} · Chinese` }));
    return [...cnFree, ...free, ...cnCheap];
  }
  if (!apiKey) throw new LLMError('Enter your API key first.');
  try {
    const d = await openaiCall(provider, apiKey, 'models', null, 'GET');
    const ids = (d.data || []).map((m) => m.id).filter(Boolean);
    return ids.length ? ids : PROVIDERS[provider].models;
  } catch (e) {
    if (e.status === 401 || e.status === 403) throw e;
    return PROVIDERS[provider].models; // provider has no /models endpoint
  }
}

// Best default from a live model list (strings or {id, label}).
export function pickModel(provider, models) {
  const ids = models.map((m) => (typeof m === 'string' ? m : m.id));
  if (provider === 'openrouter') return ids[0];
  if (provider === 'gemini') return ids.find((m) => /flash$/.test(m)) || ids.find((m) => m.includes('flash')) || ids[0];
  return (
    ids.find((m) => /^deepseek-chat$/.test(m)) ||
    ids.find((m) => /^qwen-plus$/.test(m)) ||
    ids.find((m) => /glm.*flash/i.test(m) && !/v-|vision/i.test(m)) ||
    ids.find((m) => /qwen.*(7b|8b|flash)/i.test(m) && !/vl|coder|math/i.test(m)) ||
    ids[0]
  );
}

export function parseJson(text) {
  let t = stripThinking(text).replace(/```(?:json)?/gi, '').trim();
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start !== -1 && end > start) t = t.slice(start, end + 1);
  try {
    return JSON.parse(t);
  } catch {
    try {
      return JSON.parse(repairJson(t));
    } catch {
      throw new LLMError('The model did not return valid JSON. Try again, or switch to a stronger model.');
    }
  }
}

/* ---------------- OpenAI-compatible ---------------- */

async function openaiCall(provider, apiKey, path, body, method = 'POST') {
  const p = PROVIDERS[provider];
  const headers = apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
  if (body) headers['Content-Type'] = 'application/json';
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = location.origin;
    headers['X-Title'] = 'CraftNow';
  }

  let res;
  try {
    const url = provider === 'free' && !apiKey ? p.keylessUrl : `${p.base}/${path}`;
    res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    // network/CORS failure: go through our Vercel proxy
    try {
      res = await fetch('/api/llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ provider, path, body }),
      });
    } catch {
      throw new LLMError(`Could not reach ${p.label}. Check your connection (or deploy to Vercel so the proxy is available).`);
    }
    if (res.status === 404 && !res.headers.get('content-type')?.includes('json')) {
      throw new LLMError(`${p.label} blocks direct browser calls. Run with "vercel dev" or deploy to Vercel to use it.`);
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (provider === 'free' && (res.status === 402 || res.status === 429)) {
      const wait = (JSON.stringify(data).match(/after (\d+)\s*s/i) || [])[1] || '45';
      throw new LLMError(`Free service limit: one draft about every 45 seconds. Try again in ${wait} seconds.`, res.status);
    }
    if (provider === 'free' && res.status === 401) throw new LLMError('This model needs a Pollinations key. Pick another model in Settings.', 401);
    throw new LLMError(friendlyError(p.label, res.status, data), res.status);
  }
  return data;
}

function friendlyError(label, status, data) {
  const raw = data?.error?.message || data?.message || data?.error || '';
  const msg = typeof raw === 'string' ? raw : JSON.stringify(raw);
  if (status === 401 || status === 403) return `${label} rejected the API key. Check it in Settings.`;
  if (status === 402) return `${label}: no credits for this model. Pick a free model (e.g. one ending in ":free").`;
  if (status === 429) return `${label} rate limit reached (free tier). Wait a minute, or switch model/provider.`;
  if (status === 404) return `${label}: model not found. Open Settings and click "Load models". ${msg}`.trim();
  return msg ? `${label}: ${msg}` : `${label} request failed (HTTP ${status})`;
}

/* ---------------- Gemini ---------------- */

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';

async function geminiGenerate({ apiKey, model, system, prompt, json, temperature, tools }) {
  const body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature } };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  if (json) body.generationConfig.responseMimeType = 'application/json';
  if (tools) body.tools = tools;

  const res = await fetch(`${GEMINI}/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || '';
    if (/API key/i.test(msg)) throw new LLMError('Gemini rejected the API key. Check it in Settings.', res.status);
    throw new LLMError(friendlyError('Gemini', res.status, data), res.status);
  }
  const cand = data.candidates?.[0];
  const text = (cand?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('').trim();
  if (!text) throw new LLMError(`Gemini returned no text (${data.promptFeedback?.blockReason || cand?.finishReason || 'empty'}).`);
  return text;
}

async function geminiListModels(apiKey) {
  if (!apiKey) throw new LLMError('Enter your API key first.');
  const res = await fetch(`${GEMINI}/models?pageSize=200`, { headers: { 'x-goog-api-key': apiKey } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new LLMError(friendlyError('Gemini', res.status, data), res.status);
  return (data.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent') && m.name.includes('gemini'))
    .map((m) => m.name.replace(/^models\//, ''))
    .filter((n) => !/embedding|tts|image|audio|live|aqa/i.test(n));
}

/* ---------------- helpers ---------------- */

function stripThinking(t) {
  return t.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*<\/think>/i, '').trim();
}

// Escape raw newlines/tabs that weaker models leave inside JSON strings.
function repairJson(s) {
  let out = '';
  let inStr = false;
  let esc = false;
  for (const ch of s) {
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      else if (ch === '\n') { out += '\\n'; continue; }
      else if (ch === '\r') continue;
      else if (ch === '\t') { out += '\\t'; continue; }
    } else if (ch === '"') inStr = true;
    out += ch;
  }
  return out.replace(/,\s*([}\]])/g, '$1');
}
