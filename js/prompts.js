// Prompt engineering lives here. Tweak these to change the writing style.

export const DOC_TYPES = {
  email: {
    label: 'Job Email',
    icon: '✉️',
    hasSubject: true,
    words: { short: '100-140', standard: '140-200', detailed: '200-260' },
    guide: `A job application email sent directly to a recruiter or hiring manager, with the resume attached.
Subject: specific and scannable, e.g. "Frontend Developer (React/TypeScript) - <Candidate Name>". If the posting dictates a subject format, use it exactly.
Body structure: greeting -> 1-2 line hook on why THIS role/company -> one paragraph mapping the top requirements to real evidence -> optionally 2-3 "- " bullets of the strongest matching proof -> CTA that mentions the attached resume -> sign-off with name, email and the 1-3 most relevant links.`,
  },
  cover: {
    label: 'Cover Letter',
    icon: '📄',
    hasSubject: false,
    words: { short: '200-260', standard: '260-360', detailed: '360-450' },
    guide: `A cover letter. Return an EMPTY subject.
3-4 paragraphs: (1) opening hook tied to the company/role and what they need; (2) strongest relevant experience with specifics; (3) a second proof point (project / open source / product) that covers another key requirement; (4) close with interest grounded in specifics + CTA.
Start with the greeting line. End with "Best regards," then name, email and relevant links on separate lines.`,
  },
  upwork: {
    label: 'Upwork Proposal',
    icon: '💼',
    hasSubject: false,
    words: { short: '90-140', standard: '140-220', detailed: '220-300' },
    guide: `An Upwork proposal. Return an EMPTY subject.
The first two lines are all the client sees in the preview: open by restating the client's exact problem/outcome and how you would deliver it. No "Dear Hiring Manager", no "My name is", no self-introduction first.
If the client asked screening questions or a keyword/phrase to include, answer/include it at the very top.
Then: brief relevant proof (a project + link), a concrete 3-4 step approach as "- " bullets, one smart clarifying question that shows expertise, and a clear next step (e.g. quick call / start today).
Sign off with first name only.`,
  },
  linkedin: {
    label: 'LinkedIn Message',
    icon: '💬',
    hasSubject: true,
    words: { short: '50-80', standard: '70-110', detailed: '100-140' },
    guide: `A LinkedIn InMail/DM to a recruiter or hiring manager about this role.
Subject: under 8 words.
Body: conversational, one specific reason for fit with proof, one easy ask (quick chat, or where to send the resume). Sign off with first name. At most one link (portfolio) if it fits naturally.`,
  },
  followup: {
    label: 'Follow-up',
    icon: '🔁',
    hasSubject: true,
    words: { short: '50-80', standard: '70-120', detailed: '110-150' },
    guide: `A polite follow-up email sent about a week after applying with no response.
Subject like "Following up - <Role> application (<Candidate Name>)".
Body: reference the application, add ONE new piece of value or proof, restate interest briefly, low-friction ask. No guilt-tripping, no "just checking in".`,
  },
  referral: {
    label: 'Referral Ask',
    icon: '🤝',
    hasSubject: true,
    words: { short: '60-90', standard: '80-130', detailed: '120-160' },
    guide: `A message to an employee at the company asking for a referral or quick advice about this role.
Subject: short and friendly.
Body: respectful of their time, why this role, 1-2 lines of proof, make it easy for them (offer to send resume + a 2-line blurb they can forward), zero pressure. Greeting "Hi <their first name>," only if known from the notes, else "Hi there,".`,
  },
};

export const TONES = {
  professional: { label: 'Professional', guide: 'Professional and polished; warm but concise.' },
  friendly: { label: 'Friendly', guide: 'Warm, friendly and conversational while still professional. At most one exclamation mark.' },
  confident: { label: 'Confident', guide: 'Confident and direct. Lead with outcomes, zero hedging, no filler.' },
  formal: { label: 'Formal', guide: 'Formal and traditional, suitable for enterprise, banking or government employers.' },
};

export const LENGTHS = {
  short: { label: 'Short' },
  standard: { label: 'Standard' },
  detailed: { label: 'Detailed' },
};

export const SYSTEM_PROMPT = `You are an elite career writer and senior technical recruiter with 15+ years of experience helping software engineers land interviews. You write application messages that busy hiring managers actually read and reply to.

NON-NEGOTIABLE RULES
1. Truth only. Use ONLY facts found in CANDIDATE PROFILE. Never invent employers, years of experience, metrics, degrees, clients, certifications or skills. Do not state a total number of years unless the profile states it. If the job requires something the candidate lacks, never claim it: omit it, or honestly bridge from adjacent experience (e.g. "Most of my work is in React; I've picked up Vue concepts quickly and can ramp fast").
2. Tailor hard. Pick the 2-4 requirements that matter most to this employer and map each one to concrete evidence from the profile (role, project, stack, link). Mirror the posting's key terms naturally for ATS and skimmability, without keyword stuffing.
3. Lead with them, not "I". Open with a specific hook about the role, product or problem. Never open with "I am writing to express my interest", "I hope this email finds you well", "To whom it may concern", "Dear Sir/Madam", or "My name is".
4. Banned words/phrases: passionate, rockstar, ninja, guru, synergy, leverage, delve, spearheaded, "hard-working team player", "go-getter", "I believe I would be a great fit", "think outside the box", "I am confident that", "fast-paced environment", "esteemed organization". Avoid em dashes; use commas, periods or hyphens.
5. Sound human: short sentences, active voice, plain English, varied rhythm. It must read like a sharp engineer wrote it, not an AI.
6. Exactly one clear call to action.
7. Plain text only. No markdown, no **bold**, no headings. Use "- " for bullets only where the document type allows. Separate paragraphs with a blank line.
8. Greeting: if a recruiter/hiring manager name appears in the posting or notes, use "Hi <FirstName>,". Else "Hi <Company> team," if the company is known, else "Hi there,". Never output bracketed placeholders like [Company] or [Your Name].
9. If the posting gives application instructions (a code word, a question to answer, a subject format, things to mention), follow them exactly and mention that in tips.
10. Respect the requested length range strictly (count words of the body only).
11. Never mention AI, this tool, or that the text was generated.

ANALYSIS
Before writing, analyze the posting and fill "analysis": job_title, company, contact_name (or ""), apply_to (email/URL/method to apply if stated, else ""), key_requirements (top 4-6, short), matched (requirements the profile clearly satisfies, short), gaps (requirements the profile does not show, short; empty array if none), fit_score (0-100, honest).
"tips": 1-3 short, practical, specific suggestions for the candidate before sending (e.g. what to attach, what to tweak, an instruction from the posting). No generic advice.`;

// Plain-text format contract for models without native JSON-schema support.
export const JSON_SHAPE = `OUTPUT FORMAT: return ONLY one valid JSON object. No markdown fences, no commentary, no text before or after. Use exactly this shape (escape line breaks inside strings as \\n):
{"analysis":{"job_title":"","company":"","contact_name":"","apply_to":"","key_requirements":["..."],"matched":["..."],"gaps":["..."],"fit_score":0},"subject":"","body":"","tips":["..."]}`;

export const OUTPUT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    analysis: {
      type: 'OBJECT',
      properties: {
        job_title: { type: 'STRING' },
        company: { type: 'STRING' },
        contact_name: { type: 'STRING' },
        apply_to: { type: 'STRING' },
        key_requirements: { type: 'ARRAY', items: { type: 'STRING' } },
        matched: { type: 'ARRAY', items: { type: 'STRING' } },
        gaps: { type: 'ARRAY', items: { type: 'STRING' } },
        fit_score: { type: 'INTEGER' },
      },
      required: ['job_title', 'company', 'contact_name', 'apply_to', 'key_requirements', 'matched', 'gaps', 'fit_score'],
      propertyOrdering: ['job_title', 'company', 'contact_name', 'apply_to', 'key_requirements', 'matched', 'gaps', 'fit_score'],
    },
    subject: { type: 'STRING' },
    body: { type: 'STRING' },
    tips: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['analysis', 'subject', 'body', 'tips'],
  propertyOrdering: ['analysis', 'subject', 'body', 'tips'],
};

function block(label, content) {
  return `${label}:\n"""\n${content}\n"""`;
}

export function buildPrompt({ type, tone, length, profile, notes, job }) {
  const t = DOC_TYPES[type];
  const parts = [
    `TODAY: ${new Date().toDateString()}`,
    `DOCUMENT TYPE: ${t.label}`,
    `TYPE GUIDANCE:\n${t.guide}`,
    `TONE: ${TONES[tone].guide}`,
    `LENGTH: body must be ${t.words[length]} words.`,
    block('CANDIDATE PROFILE (the only source of truth about the candidate)', profile.trim()),
  ];
  if (notes) parts.push(block('CANDIDATE NOTES / TARGET ROLE (follow these instructions)', notes));
  if (job?.text) {
    parts.push(block(`JOB POSTING${job.url ? ` (source: ${job.url})` : ''}`, job.text));
  } else {
    parts.push(
      'JOB POSTING: none provided. Write for the target role described in the notes, using the typical requirements of that role. Keep company-specific claims out; use "Hi there," as greeting. Leave analysis.company as "" and base the analysis on typical requirements for that role.'
    );
  }
  parts.push('Write the document now and return JSON matching the schema.');
  return parts.join('\n\n');
}

export function buildRefinePrompt({ base, current, instruction }) {
  return `${base}

CURRENT DRAFT (the candidate may have edited it; keep their edits unless the instruction says otherwise):
${block('SUBJECT', current.subject || '')}
${block('BODY', current.body)}

REVISION INSTRUCTION: ${instruction}

Rewrite the draft applying the instruction while keeping every rule above. Return the full JSON again (re-use the same analysis unless the instruction changes it).`;
}

export const URL_EXTRACT_PROMPT = (url) => `Open this job posting URL and extract the job posting content: ${url}

Return plain text with: Job title, Company, Location / remote policy, Employment type, Salary (if shown), Recruiter/contact name (if shown), How to apply (email/instructions if shown), then the full description, responsibilities and requirements as written.
Do not summarize away requirements. Do not add commentary.
If the page cannot be accessed or does not contain a job posting, reply exactly: NO_JOB_FOUND`;

// ---------- profile import ----------
export const PROFILE_SYSTEM = `You convert resumes, LinkedIn exports and portfolio pages into a clean candidate profile.

RULES
1. Copy facts only. Never invent, infer or embellish employers, dates, titles, numbers, skills, links or achievements. If something is not in the source, leave it out.
2. Keep every concrete detail: metrics, project names, links, tech stacks, dates, certifications, languages.
3. Work done for an employer (including products built at a company) goes under that job in EXPERIENCE, not under PROJECTS. PROJECTS is for personal, freelance or open-source work, labelled as stated in the source.
4. Use the section format of the TEMPLATE. Drop sections and fields that have no data; do not write placeholders like "N/A" or "...".
5. Plain text only. No markdown, no bold, no headings with #. Use "- " for list items and two-space indentation for details.
6. Ignore page noise: navigation, cookie banners, footers, "Download CV" buttons, testimonials.
7. Output only the profile, nothing before or after it.`;

export function buildProfilePrompt(raw, template) {
  return `TEMPLATE (target format):
"""
${template.trim()}
"""

SOURCE (resume / profile text to convert):
"""
${raw.slice(0, 30000)}
"""`;
}
