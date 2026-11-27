import { EXAMPLE_PROFILE, PROFILE_TEMPLATE } from './profile.js';
import {
  DOC_TYPES, TONES, LENGTHS, SYSTEM_PROMPT, JSON_SHAPE, PROFILE_SYSTEM,
  buildPrompt, buildRefinePrompt, buildProfilePrompt, URL_EXTRACT_PROMPT,
} from './prompts.js';
import { PROVIDERS, complete, listModels, parseJson, pickModel } from './llm.js';
import { extractText, ACCEPTED } from './resume.js';

/* ---------- storage ---------- */
const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem('craftnow:' + key);
      return v === null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem('craftnow:' + key, JSON.stringify(value));
    } catch {
      /* storage unavailable */
    }
  },
};

// migrate v1 (Gemini-only) settings
(function migrate() {
  const oldKey = store.get('apiKey', '');
  if (oldKey && !store.get('keys', null)) {
    store.set('keys', { gemini: oldKey });
    store.set('models', { gemini: store.get('model', PROVIDERS.gemini.defaultModel) });
    store.set('provider', 'gemini');
  }
})();

// Health Mesh was built at SDSol (company product), not as a personal/open-source project:
// fix profiles saved before this correction.
(function migrateHealthMesh() {
  const saved = store.get('profile', null);
  if (!saved || !saved.includes('- Health Mesh (live SaaS)')) return;
  const oldBlock =
    /PROJECTS\n- Health Mesh \(live SaaS\): https:\/\/gethealthmesh\.site\n.*\n.*Performance\.\n/;
  const sdsolStack = 'Stack: React.js, React Native, TypeScript, Tailwind CSS, JavaScript.\n';
  if (!oldBlock.test(saved) || !saved.includes(sdsolStack)) return; // custom-edited: leave it to the user
  const hmBlock = EXAMPLE_PROFILE.match(/  Project at SDSol: Health Mesh[\s\S]*?Performance\.\n/)[0];
  store.set('profile', saved.replace(oldBlock, 'PERSONAL PROJECTS\n').replace(sdsolStack, sdsolStack + hmBlock));
})();

function settings() {
  const provider = PROVIDERS[store.get('provider', '')] ? store.get('provider') : 'free';
  const keys = store.get('keys', {}) || {};
  const models = store.get('models', {}) || {};
  return {
    provider,
    apiKey: keys[provider] || '',
    model: models[provider] || PROVIDERS[provider].defaultModel,
    profile: (store.get('profile', '') || '').trim(),
    geminiKey: keys.gemini || '',
    geminiModel: models.gemini || PROVIDERS.gemini.defaultModel,
  };
}

const state = {
  type: DOC_TYPES[store.get('type')] ? store.get('type') : 'email',
  tone: TONES[store.get('tone')] ? store.get('tone') : 'professional',
  length: LENGTHS[store.get('length')] ? store.get('length') : 'standard',
  jobKey: null,
  outputs: {}, // type -> { result, ctx }
  busy: false,
};
const jobCache = new Map();

/* ---------- DOM helpers ---------- */
const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

const QUICK_REFINES = ['Shorter', 'More confident', 'More formal', 'Warmer', 'Stronger opening', 'Add proof bullets', 'Lead with my best project', 'Less generic'];

/* ---------- init ---------- */
function init() {
  renderTypeOptions();
  renderSegmented($('#toneSeg'), TONES, () => state.tone, (v) => { state.tone = v; store.set('tone', v); });
  renderSegmented($('#lengthSeg'), LENGTHS, () => state.length, (v) => { state.length = v; store.set('length', v); });

  QUICK_REFINES.forEach((q) => {
    const b = el('button', 'chip-btn', q);
    b.type = 'button';
    b.onclick = () => refine(q);
    $('#quickRefines').append(b);
  });

  $('#generateBtn').onclick = onGenerate;
  $('#regenBtn').onclick = onGenerate;
  $('#clearBtn').onclick = () => {
    $('#jobInput').value = '';
    $('#notes').value = '';
    updateInputHint();
    $('#jobInput').focus();
  };
  $('#jobInput').addEventListener('input', updateInputHint);
  $('#refineForm').onsubmit = (e) => {
    e.preventDefault();
    const v = $('#refineInput').value.trim();
    if (v) refine(v);
  };
  $('#body').addEventListener('input', updateWordCount);
  $('#copyAllBtn').onclick = () => {
    const s = $('#subject').value.trim();
    const b = $('#body').value.trim();
    copy(DOC_TYPES[state.type].hasSubject && s ? `Subject: ${s}\n\n${b}` : b);
  };
  document.querySelectorAll('[data-copy]').forEach((b) => (b.onclick = () => copy($('#' + b.dataset.copy).value.trim())));

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !isModalOpen()) {
      e.preventDefault();
      onGenerate();
    }
    if (e.key === 'Escape') closeModals();
  });

  $('#settingsBtn').onclick = () => openSettings();
  $('#saveSettings').onclick = saveSettings;
  initProfilePanel();
  $('#toggleKey').onclick = () => {
    const i = $('#apiKey');
    i.type = i.type === 'password' ? 'text' : 'password';
    $('#toggleKey').textContent = i.type === 'password' ? 'Show' : 'Hide';
  };
  $('#loadModels').onclick = () => loadModels(false);
  $('#apiKey').addEventListener('input', () => (draft.keys[draft.provider] = $('#apiKey').value.trim()));
  $('#model').addEventListener('input', () => (draft.models[draft.provider] = $('#model').value.trim()));

  $('#historyBtn').onclick = openHistory;
  $('#clearHistory').onclick = () => {
    if (confirm('Delete all saved drafts from this browser?')) {
      store.set('history', []);
      renderHistory();
    }
  };
  document.querySelectorAll('[data-close]').forEach((n) => n.addEventListener('click', closeModals));

  updateProviderBadge();
  updateInputHint();
  renderProfileBar();
  if (!settings().profile) {
    openProfile('Welcome! Start by adding your profile: upload your resume, import it from your website, or paste it below.');
  } else if (!ready(settings())) {
    openSettings(`Add your ${PROVIDERS[settings().provider].label} API key, or switch to "Free, no key" to start right away.`);
  }
}

// A provider is usable when it has a key, or doesn't need one.
function ready(s) {
  return !!s.apiKey || !!PROVIDERS[s.provider].noKey;
}

/* ---------- configurator controls ---------- */
function renderTypeOptions() {
  const wrap = $('#typeOptions');
  wrap.innerHTML = '';
  Object.entries(DOC_TYPES).forEach(([key, t]) => {
    const b = el('button', 'option');
    b.type = 'button';
    b.setAttribute('aria-pressed', String(key === state.type));
    b.append(el('span', 'option-title', t.label));
    if (state.outputs[key]) b.append(el('span', 'done'));
    b.onclick = () => selectType(key);
    wrap.append(b);
  });
  $('#generateBtn').textContent = state.outputs[state.type] ? `Regenerate ${DOC_TYPES[state.type].label}` : `Generate ${DOC_TYPES[state.type].label}`;
}

function renderSegmented(wrap, options, get, set) {
  const draw = () => {
    wrap.innerHTML = '';
    Object.entries(options).forEach(([k, v]) => {
      const b = el('button', '', v.label);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(get() === k));
      b.onclick = () => {
        set(k);
        draw();
      };
      wrap.append(b);
    });
  };
  draw();
}

function selectType(key) {
  state.type = key;
  store.set('type', key);
  renderTypeOptions();
  const out = state.outputs[key];
  if (out) renderOutput(out.result);
  else if (Object.keys(state.outputs).length) showPlaceholderForType();
}

function showPlaceholderForType() {
  const t = DOC_TYPES[state.type];
  $('#draftTitle').textContent = t.label;
  $('#subjectWrap').classList.toggle('hidden', !t.hasSubject);
  $('#subject').value = '';
  $('#body').value = '';
  $('#body').placeholder = `Press "Generate ${t.label}" to write this for the same job.`;
  $('#tipsCard').classList.add('hidden');
  $('#mailtoBtn').classList.add('hidden');
  updateWordCount();
}

/* ---------- input detection ---------- */
function detectUrl(text) {
  const m = text.match(/https?:\/\/[^\s<>"')]+/i);
  if (!m) return null;
  return text.replace(m[0], '').trim().length < 60 ? m[0] : null;
}

function updateInputHint() {
  const v = $('#jobInput').value.trim();
  const hint = $('#inputHint');
  if (!v) hint.textContent = 'Links are read automatically.';
  else if (detectUrl(v)) hint.textContent = 'Link detected. The posting will be fetched for you.';
  else hint.textContent = `Job description · ${v.split(/\s+/).length} words`;
}

/* ---------- job resolution ---------- */
async function resolveJob(input, s) {
  const url = detectUrl(input);
  if (!url) return { text: input, url: null, via: 'pasted text' };
  if (jobCache.has(url)) return jobCache.get(url);

  setStatus('Reading the job posting');
  let job = null;
  try {
    const r = await fetch('/api/fetch-job?url=' + encodeURIComponent(url));
    if (r.ok) {
      const d = await r.json();
      if (d.text && d.text.length > 200) job = { text: d.text, url, via: d.source === 'linkedin' ? 'LinkedIn' : 'job page' };
    }
  } catch {
    /* API route unavailable (plain static server) */
  }

  if (!job && s.geminiKey) {
    setStatus('Reading the job page with Gemini');
    try {
      const text = await complete({
        provider: 'gemini',
        apiKey: s.geminiKey,
        model: s.geminiModel,
        prompt: URL_EXTRACT_PROMPT(url),
        tools: [{ url_context: {} }],
        temperature: 0.1,
      });
      if (text && !text.includes('NO_JOB_FOUND') && text.length > 150) job = { text, url, via: 'Gemini URL reader' };
    } catch {
      /* fall through */
    }
  }

  if (!job) throw new Error("Couldn't read that link (it may need a login). Open the posting, copy the job description, and paste the text instead.");
  jobCache.set(url, job);
  return job;
}

/* ---------- generate / refine ---------- */
async function ask(prompt, s, temperature) {
  const run = (model) =>
    complete({ provider: s.provider, apiKey: s.apiKey, model, system: SYSTEM_PROMPT, prompt, json: true, jsonShape: JSON_SHAPE, temperature });
  let raw;
  try {
    raw = await run(s.model);
  } catch (e) {
    // the saved model was retired or renamed: switch to a current one from the live list and retry once
    const keylessModelLocked = s.provider === 'free' && e.status === 401;
    if (e.status !== 404 && !keylessModelLocked && !(e.status === 400 && /model/i.test(e.message))) throw e;
    const models = await listModels(s.provider, s.apiKey).catch(() => []);
    const ids = models.map((m) => (typeof m === 'string' ? m : m.id));
    const next =
      s.provider === 'free'
        ? ids[(ids.indexOf(s.model) + 1) % ids.length] // try the next keyless model
        : models.length
          ? pickModel(s.provider, models)
          : null;
    if (!next || next === s.model) throw e;
    const saved = store.get('models', {}) || {};
    store.set('models', { ...saved, [s.provider]: next });
    updateProviderBadge();
    toast(`Model unavailable. Switched to ${next}`);
    raw = await run(next);
  }
  return normalize(parseJson(raw));
}

async function onGenerate() {
  if (state.busy) return;
  const s = settings();
  if (!s.profile) return openProfile('Add your profile first. Drafts are written only from facts in it.');
  if (!ready(s)) return openSettings(`Add your ${PROVIDERS[s.provider].label} API key, or switch to "Free, no key".`);

  const input = $('#jobInput').value.trim();
  const notes = $('#notes').value.trim();
  if (!input && !notes) {
    toast('Paste a job link or description, or type a target role', true);
    $('#jobInput').focus();
    return;
  }

  const key = input + '\u0000' + notes;
  if (key !== state.jobKey) {
    state.jobKey = key;
    state.outputs = {};
  }

  setBusy(true);
  hideError();
  try {
    const job = input ? await resolveJob(input, s) : null;
    showJobSource(job);
    const type = state.type;
    setStatus(`Writing your ${DOC_TYPES[type].label.toLowerCase()}`);
    const ctx = { type, tone: state.tone, length: state.length, profile: s.profile, notes, job };
    const result = await ask(buildPrompt(ctx), s, 0.8);
    state.outputs[type] = { result, ctx };
    if (state.type === type) renderOutput(result);
    renderTypeOptions();
    saveHistory(type, result, ctx);
  } catch (e) {
    showError(e.message || String(e));
  } finally {
    setBusy(false);
  }
}

async function refine(instruction) {
  if (state.busy) return;
  const out = state.outputs[state.type];
  if (!out) return toast('Generate a draft first', true);
  const s = settings();
  if (!s.profile) return openProfile('Add your profile first.');
  if (!ready(s)) return openSettings('Add your API key first.');

  setBusy(true, `Refining: ${instruction.toLowerCase()}`);
  hideError();
  try {
    const current = { subject: $('#subject').value, body: $('#body').value };
    const prompt = buildRefinePrompt({ base: buildPrompt({ ...out.ctx, profile: s.profile }), current, instruction });
    const result = await ask(prompt, s, 0.7);
    if (!result.analysis.job_title) result.analysis = out.result.analysis;
    state.outputs[state.type] = { result, ctx: out.ctx };
    renderOutput(result);
    saveHistory(state.type, result, out.ctx);
    $('#refineInput').value = '';
  } catch (e) {
    showError(e.message || String(e));
  } finally {
    setBusy(false);
  }
}

function normalize(r) {
  const a = r.analysis || {};
  const arr = (x) => (Array.isArray(x) ? x.filter((i) => typeof i === 'string' && i.trim() && i !== '...') : []);
  return {
    analysis: {
      job_title: a.job_title || '',
      company: a.company || '',
      contact_name: a.contact_name || '',
      apply_to: a.apply_to || '',
      key_requirements: arr(a.key_requirements),
      matched: arr(a.matched),
      gaps: arr(a.gaps),
      fit_score: Math.max(0, Math.min(100, Math.round(Number(a.fit_score) || 0))),
    },
    subject: String(r.subject || '').trim(),
    body: String(r.body || '').replace(/\*\*(.*?)\*\*/g, '$1').replace(/\\n/g, '\n').trim(),
    tips: arr(r.tips),
  };
}

/* ---------- render ---------- */
function renderOutput(r) {
  $('#emptyState').classList.add('hidden');
  $('#output').classList.remove('hidden');

  const a = r.analysis;
  $('#aTitle').textContent = a.job_title || 'Target role';
  $('#aMeta').textContent =
    [a.company, a.contact_name && `Contact: ${a.contact_name}`, a.apply_to && `Apply: ${a.apply_to}`].filter(Boolean).join('  ·  ') || 'Company not specified';
  $('#aScore').textContent = a.fit_score || '–';
  $('#aBar').style.width = `${a.fit_score}%`;
  list($('#aMatched'), a.matched, '✓', 'text-ink');
  list($('#aGaps'), a.gaps, '–', 'text-ink-4');
  $('#aMatchedWrap').classList.toggle('hidden', !a.matched.length);
  $('#aGapsWrap').classList.toggle('hidden', !a.gaps.length);

  const t = DOC_TYPES[state.type];
  $('#draftTitle').textContent = t.label;
  $('#subjectWrap').classList.toggle('hidden', !t.hasSubject);
  $('#subject').value = r.subject;
  $('#body').value = r.body;
  $('#body').placeholder = '';
  updateWordCount();

  const tips = $('#tips');
  tips.innerHTML = '';
  r.tips.forEach((tip) => {
    const li = el('li', 'flex gap-3');
    li.append(el('span', 'text-ink-4', '→'), el('span', '', tip));
    tips.append(li);
  });
  $('#tipsCard').classList.toggle('hidden', !r.tips.length);

  const email = (a.apply_to.match(/[\w.+-]+@[\w-]+\.[\w.-]+/) || [])[0];
  const mailto = $('#mailtoBtn');
  if (email && t.hasSubject) {
    mailto.href = `mailto:${email}?subject=${encodeURIComponent(r.subject)}&body=${encodeURIComponent(r.body)}`;
    mailto.classList.remove('hidden');
  } else mailto.classList.add('hidden');
}

function list(ul, items, mark, markCls) {
  ul.innerHTML = '';
  items.forEach((i) => {
    const li = el('li', 'flex gap-2.5');
    li.append(el('span', markCls, mark), el('span', '', i));
    ul.append(li);
  });
}

function updateWordCount() {
  const v = $('#body').value.trim();
  $('#wordCount').textContent = v ? ` · ${v.split(/\s+/).length} words` : '';
}

function showJobSource(job) {
  const box = $('#jobSourceBox');
  if (!job) return box.classList.add('hidden');
  box.classList.remove('hidden');
  $('#jobSourceMeta').textContent = `· from ${job.via}`;
  $('#jobSource').textContent = job.text;
}

function setBusy(busy, msg) {
  state.busy = busy;
  ['#generateBtn', '#regenBtn', '#refineForm button'].forEach((s) => ($(s).disabled = busy));
  document.querySelectorAll('.chip-btn').forEach((b) => (b.disabled = busy));
  if (busy) {
    setStatus(msg || 'Working');
    if ($('#output').classList.contains('hidden')) {
      $('#emptyState').innerHTML = `<div class="w-full max-w-md space-y-3 px-8">
        <div class="shimmer h-5 w-1/2"></div><div class="shimmer h-3.5 w-full"></div><div class="shimmer h-3.5 w-11/12"></div>
        <div class="shimmer h-3.5 w-4/5"></div><div class="shimmer mt-6 h-3.5 w-full"></div><div class="shimmer h-3.5 w-3/4"></div></div>`;
    }
  } else setStatus('');
}

function setStatus(msg) {
  const s = $('#status');
  s.innerHTML = '';
  s.classList.toggle('hidden', !msg);
  s.classList.toggle('flex', !!msg);
  if (msg) s.append(el('span', 'spinner'), el('span', '', msg));
}

function showError(msg) {
  const box = $('#errorBox');
  box.textContent = msg;
  box.classList.remove('hidden');
  if ($('#output').classList.contains('hidden')) {
    $('#emptyState').innerHTML = '<p class="text-sm text-ink-3">Nothing generated yet.</p>';
  }
}
function hideError() {
  $('#errorBox').classList.add('hidden');
}

/* ---------- clipboard & toast ---------- */
async function copy(text) {
  if (!text) return toast('Nothing to copy', true);
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = el('textarea');
    ta.value = text;
    document.body.append(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  toast('Copied');
}

let toastTimer;
function toast(msg, isError = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('error', isError);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ---------- settings ---------- */
let draft = { provider: 'openrouter', keys: {}, models: {} };
const modelCache = {}; // provider -> [ids]

function openSettings(notice) {
  draft = {
    provider: settings().provider,
    keys: { ...(store.get('keys', {}) || {}) },
    models: { ...(store.get('models', {}) || {}) },
  };
  const n = $('#settingsNotice');
  n.textContent = notice || '';
  n.classList.toggle('hidden', !notice);
  renderProviderOptions();
  fillProviderFields();
  $('#settingsModal').classList.remove('hidden');
}

function renderProviderOptions() {
  const wrap = $('#providerOptions');
  wrap.innerHTML = '';
  Object.entries(PROVIDERS).forEach(([id, p]) => {
    const b = el('button', 'option');
    b.type = 'button';
    b.setAttribute('aria-pressed', String(id === draft.provider));
    b.append(el('span', 'option-title', p.label), el('span', 'option-sub', p.tagline));
    if (p.free) b.append(el('span', 'badge', 'FREE'));
    b.onclick = () => {
      draft.provider = id;
      renderProviderOptions();
      fillProviderFields();
    };
    wrap.append(b);
  });
}

function fillProviderFields() {
  const id = draft.provider;
  const p = PROVIDERS[id];
  $('#keyLabel').textContent = p.noKey ? 'API key (optional)' : `${p.label} API key`;
  $('#keyLink').href = p.keyUrl;
  $('#keyLink').textContent = p.noKey ? 'Get a key for higher limits' : p.free ? 'Get a free key' : 'Get a key';
  $('#apiKey').placeholder = p.keyPlaceholder;
  $('#apiKey').value = draft.keys[id] || '';
  $('#model').value = draft.models[id] || p.defaultModel;
  $('#modelHint').textContent = p.note;
  setModelOptions(modelCache[id] || p.models);
  // OpenRouter's model list is public: fetch current free Chinese models automatically
  if (id === 'openrouter' && !modelCache.openrouter) loadModels(true);
}

function setModelOptions(ids) {
  const dl = $('#modelList');
  dl.innerHTML = '';
  ids.forEach((m) => {
    const o = el('option');
    o.value = typeof m === 'string' ? m : m.id;
    if (m.label) o.label = m.label;
    dl.append(o);
  });
}

async function loadModels(silent) {
  const id = draft.provider;
  const key = $('#apiKey').value.trim();
  const btn = $('#loadModels');
  btn.disabled = true;
  btn.textContent = 'Loading';
  try {
    const models = await listModels(id, key);
    modelCache[id] = models;
    if (draft.provider !== id) return;
    setModelOptions(models);
    const current = $('#model').value.trim();
    const ids = models.map((m) => (typeof m === 'string' ? m : m.id));
    if (ids.length && !ids.includes(current)) {
      const pick = pickModel(id, models);
      $('#model').value = pick;
      draft.models[id] = pick;
    }
    $('#modelHint').textContent = `${ids.length} models available. Click the field to choose. ${PROVIDERS[id].note}`;
  } catch (e) {
    if (!silent) $('#modelHint').textContent = e.message;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Load models';
  }
}

function saveSettings() {
  draft.keys[draft.provider] = $('#apiKey').value.trim();
  draft.models[draft.provider] = $('#model').value.trim() || PROVIDERS[draft.provider].defaultModel;
  store.set('provider', draft.provider);
  store.set('keys', draft.keys);
  store.set('models', draft.models);
  closeModals();
  updateProviderBadge();
  toast('Settings saved');
}

function updateProviderBadge() {
  const s = settings();
  $('#providerBadge').textContent = ready(s) ? `${PROVIDERS[s.provider].label} · ${s.model}` : 'No API key';
}

/* ---------- profile ---------- */
function profileName(profile) {
  const named = profile.match(/^\s*Name:\s*(.+)$/im);
  const first = profile.split('\n').find((l) => l.trim());
  return (named ? named[1] : first || '').trim().slice(0, 48);
}

function renderProfileBar() {
  const bar = $('#profileBar');
  const p = settings().profile;
  bar.innerHTML = '';
  const left = el('span', 'min-w-0 truncate');
  const btn = el('button', 'shrink-0 text-xs font-medium text-ink underline underline-offset-4');
  btn.type = 'button';
  btn.onclick = () => openProfile();
  if (p) {
    left.append(el('span', 'text-ink-3', 'Writing as '), el('span', 'font-medium', profileName(p) || 'your profile'));
    btn.textContent = 'Edit profile';
  } else {
    left.append(el('span', 'text-ink-2', 'No profile yet. Drafts need your experience.'));
    btn.textContent = 'Add profile';
  }
  bar.append(left, btn);
}

function initProfilePanel() {
  $('#profileBtn').onclick = () => openProfile();
  $('#profile').placeholder = PROFILE_TEMPLATE;
  $('#profile').addEventListener('input', updateProfileWords);
  $('#saveProfile').onclick = saveProfile;
  $('#clearProfile').onclick = () => {
    $('#profile').value = '';
    updateProfileWords();
    $('#profile').focus();
  };
  $('#loadExample').onclick = () => {
    const box = $('#profile');
    if (box.value.trim() && !confirm('Replace the current profile text with the example?')) return;
    box.value = EXAMPLE_PROFILE.trim();
    updateProfileWords();
  };
  $('#tidyProfile').onclick = () => {
    const raw = $('#profile').value.trim();
    if (!raw) return toast('Nothing to organize yet', true);
    runTidy(raw);
  };

  const file = $('#resumeFile');
  file.accept = ACCEPTED;
  file.onchange = () => {
    if (file.files[0]) importFile(file.files[0]);
    file.value = '';
  };
  const drop = $('#dropZone');
  drop.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      file.click();
    }
  });
  // drop a file anywhere on the profile panel
  const panel = $('#profileModal .modal-panel');
  ['dragenter', 'dragover'].forEach((t) =>
    panel.addEventListener(t, (e) => {
      e.preventDefault();
      drop.classList.add('dragover');
    })
  );
  ['dragleave', 'drop'].forEach((t) => panel.addEventListener(t, () => drop.classList.remove('dragover')));
  panel.addEventListener('drop', (e) => {
    e.preventDefault();
    const f = e.dataTransfer?.files?.[0];
    if (f) importFile(f);
  });

  $('#urlToggle').onclick = () => {
    const form = $('#urlForm');
    const open = form.classList.toggle('hidden') === false;
    form.classList.toggle('flex', open);
    $('#urlToggle').setAttribute('aria-pressed', String(open));
    if (open) $('#profileUrl').focus();
  };
  $('#urlForm').onsubmit = (e) => {
    e.preventDefault();
    importUrl($('#profileUrl').value.trim());
  };
}

function openProfile(notice) {
  $('#profile').value = settings().profile;
  updateProfileWords();
  const n = $('#profileNotice');
  n.textContent = notice || '';
  n.classList.toggle('hidden', !notice);
  setImportStatus('');
  closeModals();
  $('#profileModal').classList.remove('hidden');
}

function saveProfile() {
  const p = $('#profile').value.trim();
  if (!p) return toast('Add some profile text first', true);
  store.set('profile', p);
  closeModals();
  renderProfileBar();
  toast('Profile saved');
}

function updateProfileWords() {
  const v = $('#profile').value.trim();
  $('#profileWords').textContent = v ? ` · ${v.split(/\s+/).length} words` : '';
}

let importing = false;
function setImportStatus(msg, isError = false) {
  const s = $('#importStatus');
  s.innerHTML = '';
  s.classList.toggle('hidden', !msg);
  s.classList.toggle('flex', !!msg);
  if (!msg) return;
  if (!isError && importing) s.append(el('span', 'spinner'));
  s.append(el('span', isError ? 'text-[#E31937]' : '', msg));
}

async function importFile(f) {
  if (importing) return;
  importing = true;
  setImportStatus(`Reading ${f.name}`);
  try {
    const text = await extractText(f);
    await applyImport(text, f.name);
  } catch (e) {
    importing = false;
    setImportStatus(e.message || String(e), true);
  }
}

async function importUrl(url) {
  if (importing) return;
  if (!/^https?:\/\//i.test(url)) return setImportStatus('Enter a full link starting with https://', true);
  if (/linkedin\.com\/in\//i.test(url)) {
    return setImportStatus('LinkedIn blocks profile reading. On LinkedIn, click More, then Save to PDF, and upload that file instead.', true);
  }
  importing = true;
  setImportStatus('Reading the page');
  try {
    let text = '';
    try {
      const r = await fetch('/api/fetch-job?url=' + encodeURIComponent(url));
      if (r.ok) text = (await r.json()).text || '';
    } catch {
      /* API route unavailable locally */
    }
    const s = settings();
    if (text.length < 200 && s.geminiKey) {
      text = await complete({
        provider: 'gemini', apiKey: s.geminiKey, model: s.geminiModel, temperature: 0.1, tools: [{ url_context: {} }],
        prompt: `Open ${url} and copy all text about the person: name, title, contact links, experience, projects, skills, education. Plain text, no commentary. If the page can't be opened reply exactly: NO_PAGE`,
      }).catch(() => '');
      if (text.includes('NO_PAGE')) text = '';
    }
    if (text.length < 200) throw new Error("Couldn't read that page. Upload your resume or paste the text instead.");
    await applyImport(text, new URL(url).hostname);
  } catch (e) {
    importing = false;
    setImportStatus(e.message || String(e), true);
  }
}

async function applyImport(text, source) {
  $('#profile').value = text;
  updateProfileWords();
  if ($('#tidyAfterImport').checked) {
    importing = false;
    await runTidy(text, source);
  } else {
    importing = false;
    setImportStatus(`Imported from ${source}. Review it, then Save profile.`);
  }
}

async function runTidy(raw, source) {
  const s = settings();
  if (!ready(s)) return setImportStatus('Organizing needs an AI provider. Pick one in Settings, or save the raw text as is.', true);
  importing = true;
  setImportStatus('Organizing your profile with AI. This can take up to a minute.');
  try {
    let out = await complete({
      provider: s.provider, apiKey: s.apiKey, model: s.model, temperature: 0.2,
      system: PROFILE_SYSTEM, prompt: buildProfilePrompt(raw, PROFILE_TEMPLATE),
    });
    out = out.replace(/^```\w*\n?|```$/g, '').replace(/\*\*(.*?)\*\*/g, '$1').trim();
    if (out.length < 60) throw new Error('The AI returned too little text.');
    $('#profile').value = out;
    updateProfileWords();
    importing = false;
    setImportStatus(`${source ? `Imported from ${source} and organized` : 'Organized'}. Check it's accurate, then Save profile.`);
  } catch (e) {
    importing = false;
    setImportStatus(`Couldn't organize with AI (${e.message}). The raw text is kept; you can save it as is.`, true);
  }
}

/* ---------- history ---------- */
function saveHistory(type, r, ctx) {
  const items = store.get('history', []);
  const { profile, ...keep } = ctx || {};
  items.unshift({ id: Date.now(), ts: new Date().toISOString(), type, ...r, ctx: keep });
  store.set('history', items.slice(0, 40));
}

function openHistory() {
  renderHistory();
  $('#historyDrawer').classList.remove('hidden');
}

function renderHistory() {
  const ul = $('#historyList');
  ul.innerHTML = '';
  const items = store.get('history', []);
  if (!items.length) {
    ul.append(el('li', 'px-3 py-8 text-center text-sm text-ink-3', 'No drafts yet'));
    return;
  }
  items.forEach((h) => {
    const li = el('li');
    const b = el('button', 'history-item');
    b.append(
      el('p', 'truncate text-sm font-medium', h.analysis?.job_title || 'Untitled role'),
      el('p', 'mt-0.5 truncate text-xs text-ink-3', [DOC_TYPES[h.type]?.label || h.type, h.analysis?.company, new Date(h.ts).toLocaleDateString()].filter(Boolean).join(' · '))
    );
    b.onclick = () => {
      state.type = DOC_TYPES[h.type] ? h.type : 'email';
      state.jobKey = null;
      state.outputs = h.ctx?.type ? { [state.type]: { result: h, ctx: h.ctx } } : {};
      renderOutput(h);
      renderTypeOptions();
      hideError();
      closeModals();
    };
    li.append(b);
    ul.append(li);
  });
}

/* ---------- modals ---------- */
function isModalOpen() {
  return [...document.querySelectorAll('.modal')].some((m) => !m.classList.contains('hidden'));
}
function closeModals() {
  document.querySelectorAll('.modal').forEach((m) => m.classList.add('hidden'));
}

init();
