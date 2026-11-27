// Vercel Serverless Function: POST /api/llm
// CORS-free relay to an allowlisted set of OpenAI-compatible LLM providers.
// The user's own API key is passed through in the Authorization header and never stored.

const BASES = {
  openrouter: 'https://openrouter.ai/api/v1',
  zhipu: 'https://open.bigmodel.cn/api/paas/v4',
  siliconflow: 'https://api.siliconflow.cn/v1',
  deepseek: 'https://api.deepseek.com',
  qwen: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
};
const PATHS = new Set(['chat/completions', 'models']);

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: { message: 'Method not allowed' } });

  const { provider, path, body } = req.body || {};
  const auth = req.headers.authorization;
  if (!BASES[provider] || !PATHS.has(path)) return res.status(400).json({ error: { message: 'Unsupported provider or path' } });
  if (!auth || !/^Bearer \S+$/.test(auth)) return res.status(401).json({ error: { message: 'Missing API key' } });

  try {
    const isGet = path === 'models';
    const upstream = await fetch(`${BASES[provider]}/${path}`, {
      method: isGet ? 'GET' : 'POST',
      headers: {
        Authorization: auth,
        ...(isGet ? {} : { 'Content-Type': 'application/json' }),
        ...(provider === 'openrouter' ? { 'X-Title': 'CraftNow' } : {}),
      },
      body: isGet ? undefined : JSON.stringify(body || {}),
    });
    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', 'application/json');
    return res.send(text || '{}');
  } catch (e) {
    return res.status(502).json({ error: { message: `Upstream error: ${e.message}` } });
  }
};
