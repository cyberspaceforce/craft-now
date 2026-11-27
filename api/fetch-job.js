// Vercel Serverless Function: GET /api/fetch-job?url=<job posting url>
// Fetches a job page server-side (no CORS issues) and returns clean text.
// Prefers schema.org JobPosting JSON-LD (used by LinkedIn, Greenhouse, Lever, Indeed, Workable...).

const MAX_HTML = 3_000_000;
const MAX_TEXT = 25_000;
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  let url;
  try {
    url = new URL(String(req.query.url || ''));
  } catch {
    return res.status(400).json({ error: 'Invalid URL' });
  }
  if (!['http:', 'https:'].includes(url.protocol) || isPrivateHost(url.hostname)) {
    return res.status(400).json({ error: 'URL not allowed' });
  }

  try {
    const target = rewriteKnownBoards(url);
    const html = await fetchHtml(target);
    const job = findJobPosting(html);
    const pageTitle = decodeEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').trim();

    let text;
    let source;
    const li = target.pathname.includes('/jobs-guest/') ? extractLinkedIn(html) : null;
    if (li) {
      return res.status(200).json({ title: li.title, company: li.company, source: 'linkedin', text: li.text.slice(0, MAX_TEXT) });
    }
    if (job) {
      text = formatJobPosting(job);
      source = 'json-ld';
    } else {
      text = htmlToText(html);
      source = 'html';
    }
    text = text.slice(0, MAX_TEXT);

    if (text.length < 200) {
      return res.status(422).json({ error: 'Could not find job content on that page (login wall or JS-only page).' });
    }
    return res.status(200).json({
      title: job?.title || pageTitle,
      company: job?.hiringOrganization?.name || '',
      source,
      text,
    });
  } catch (err) {
    return res.status(502).json({ error: err.name === 'AbortError' ? 'Job site timed out' : err.message });
  }
};

// LinkedIn job pages need login, but the public "guest" endpoint serves the same posting.
function rewriteKnownBoards(url) {
  if (/(^|\.)linkedin\.com$/i.test(url.hostname)) {
    const id =
      url.searchParams.get('currentJobId') ||
      (url.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d{6,})/) || [])[1];
    if (id) return new URL(`https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${id}`);
  }
  return url;
}

async function fetchHtml(startUrl) {
  let current = startUrl;
  for (let hop = 0; hop < 4; hop++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12_000);
    let r;
    try {
      r = await fetch(current, {
        redirect: 'manual',
        signal: ctrl.signal,
        headers: {
          'User-Agent': UA,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
    } finally {
      clearTimeout(timer);
    }
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
      const next = new URL(r.headers.get('location'), current);
      if (!['http:', 'https:'].includes(next.protocol) || isPrivateHost(next.hostname)) {
        throw new Error('Redirect target not allowed');
      }
      current = next;
      continue;
    }
    if (!r.ok) throw new Error(`Job site responded with HTTP ${r.status}`);
    return (await r.text()).slice(0, MAX_HTML);
  }
  throw new Error('Too many redirects');
}

function isPrivateHost(host) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.)/.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h)) return true;
  if (h.includes(':') && (h === '::1' || h === '::' || /^(fc|fd|fe8|fe9|fea|feb)/.test(h) || h.startsWith('::ffff:'))) return true;
  if (/^\d+$/.test(h)) return true; // decimal-encoded IPs
  return false;
}

// LinkedIn guest pages: pull the top card, criteria and description, skipping the sign-in modal noise.
function extractLinkedIn(html) {
  const grab = (cls) => {
    const m = html.match(new RegExp(`<(\\w+)[^>]*class="[^"]*\\b${cls}\\b[^"]*"[^>]*>([\\s\\S]*?)</\\1>`, 'i'));
    return m ? htmlToText(m[2]) : '';
  };
  const grabAll = (cls) =>
    [...html.matchAll(new RegExp(`<(\\w+)[^>]*class="[^"]*\\b${cls}\\b[^"]*"[^>]*>([\\s\\S]*?)</\\1>`, 'gi'))].map((m) => htmlToText(m[2]));

  const description = grab('show-more-less-html__markup');
  if (description.length < 150) return null;
  const title = grab('topcard__title');
  const company = grab('topcard__org-name-link');
  const location = grabAll('topcard__flavor--bullet')[0] || '';
  const heads = grabAll('description__job-criteria-subheader');
  const vals = grabAll('description__job-criteria-text');
  const criteria = heads.map((h, i) => `${h}: ${vals[i] || ''}`);

  const text = [
    title && `Job title: ${title}`,
    company && `Company: ${company}`,
    location && `Location: ${location}`,
    ...criteria,
    '',
    'Description:',
    description,
  ]
    .filter((l) => typeof l === 'string')
    .join('\n')
    .trim();
  return { title, company, text };
}

function findJobPosting(html) {
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    let data;
    try {
      data = JSON.parse(m[1].trim());
    } catch {
      continue;
    }
    const found = walk(data);
    if (found) return found;
  }
  return null;

  function walk(node) {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) {
      for (const n of node) {
        const f = walk(n);
        if (f) return f;
      }
      return null;
    }
    const type = node['@type'];
    if (type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'))) return node;
    if (node['@graph']) return walk(node['@graph']);
    return null;
  }
}

function formatJobPosting(j) {
  const loc = []
    .concat(j.jobLocation || [])
    .map((l) => {
      const a = l?.address || {};
      return [a.addressLocality, a.addressRegion, a.addressCountry?.name || a.addressCountry].filter(Boolean).join(', ');
    })
    .filter(Boolean)
    .join(' | ');
  const salary = j.baseSalary?.value
    ? `${j.baseSalary.currency || ''} ${j.baseSalary.value.minValue ?? j.baseSalary.value.value ?? ''}${
        j.baseSalary.value.maxValue ? ' - ' + j.baseSalary.value.maxValue : ''
      } ${j.baseSalary.value.unitText || ''}`.trim()
    : '';
  const lines = [
    j.title && `Job title: ${j.title}`,
    j.hiringOrganization?.name && `Company: ${j.hiringOrganization.name}`,
    j.hiringOrganization?.sameAs && `Company website: ${j.hiringOrganization.sameAs}`,
    loc && `Location: ${loc}`,
    j.jobLocationType && `Location type: ${j.jobLocationType}`,
    j.employmentType && `Employment type: ${[].concat(j.employmentType).join(', ')}`,
    salary && `Salary: ${salary}`,
    j.experienceRequirements && `Experience: ${typeof j.experienceRequirements === 'string' ? j.experienceRequirements : JSON.stringify(j.experienceRequirements)}`,
    j.skills && `Skills: ${[].concat(j.skills).join(', ')}`,
    '',
    'Description:',
    htmlToText(decodeEntities(String(j.description || ''))),
  ];
  return lines
    .filter((l) => typeof l === 'string')
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function htmlToText(html) {
  return decodeEntities(
    html
      .replace(/<(script|style|noscript|svg|head|nav|footer|iframe|template)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<li[^>]*>/gi, '\n- ')
      .replace(/<\/(p|div|h[1-6]|li|ul|ol|section|article|tr|header)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t\f\v ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodeEntities(s) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '-', mdash: '-', hellip: '…', bull: '•' };
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try {
        return String.fromCodePoint(code);
      } catch {
        return m;
      }
    }
    return named[e.toLowerCase()] ?? m;
  });
}
