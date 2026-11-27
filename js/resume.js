// Extract plain text from an uploaded resume, entirely in the browser.
// PDF (pdf.js) and DOCX (mammoth) libraries are loaded from cdnjs only when needed.

const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.min.mjs';
const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs';
const MAMMOTH = 'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js';
const MAX_BYTES = 10 * 1024 * 1024;

export const ACCEPTED = '.pdf,.docx,.txt,.md,.markdown,.rtf';

export async function extractText(file) {
  if (file.size > MAX_BYTES) throw new Error('That file is over 10 MB. Please upload a smaller resume.');
  const name = file.name.toLowerCase();
  let text;
  if (name.endsWith('.pdf') || file.type === 'application/pdf') text = await fromPdf(file);
  else if (name.endsWith('.docx')) text = await fromDocx(file);
  else if (name.endsWith('.doc')) throw new Error('Old .doc files are not supported. Save it as .docx or PDF and try again.');
  else if (name.endsWith('.rtf')) text = stripRtf(await file.text());
  else text = await file.text();

  text = text
    .replace(/\r/g, '')
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (text.length < 80) {
    throw new Error("Couldn't find readable text in that file. If it's a scanned image, paste your resume text instead.");
  }
  return text;
}

async function fromPdf(file) {
  const pdfjs = await import(PDFJS);
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  for (let i = 1; i <= Math.min(doc.numPages, 15); i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    let out = '';
    let lastY = null;
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const y = item.transform?.[5];
      if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 2 && !out.endsWith('\n')) out += '\n';
      out += item.str + (item.hasEOL ? '\n' : '');
      if (y !== undefined) lastY = y;
    }
    pages.push(out);
  }
  return pages.join('\n\n');
}

async function fromDocx(file) {
  if (!window.mammoth) await loadScript(MAMMOTH);
  const { value } = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return value;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Could not load the document reader. Check your connection.'));
    document.head.append(s);
  });
}

function stripRtf(rtf) {
  return rtf
    .replace(/\\par[d]?/g, '\n')
    .replace(/\{\\\*[^}]*\}|\\[a-z]+-?\d* ?|[{}]/gi, '')
    .trim();
}
