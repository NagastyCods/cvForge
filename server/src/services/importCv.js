/**
 * Turn an uploaded PDF/DOCX, or pasted profile text, into CV JSON.
 * The model (or the offline parser) proposes a document; sanitizeCvContent
 * is the gate that actually gets stored.
 */
import { createRequire } from 'module';
import { AppError } from '../utils/AppError.js';
import { sanitizeCvContent } from '../../../shared/sanitizeCv.js';

const require = createRequire(import.meta.url);

export async function extractUploadText(file) {
  const name = (file.originalname || '').toLowerCase();
  const type = file.mimetype || '';
  if (type === 'application/pdf' || name.endsWith('.pdf')) {
    const pdfParse = require('pdf-parse');
    const parsed = await pdfParse(file.buffer);
    return String(parsed.text || '').slice(0, 20000);
  }
  if (name.endsWith('.docx') || type.includes('wordprocessingml')) {
    const mammoth = await import('mammoth');
    const parsed = await mammoth.extractRawText({ buffer: file.buffer });
    return String(parsed.value || '').slice(0, 20000);
  }
  throw new AppError('Upload a PDF or DOCX file', 422, 'VALIDATION');
}

export function contentFromModelJson(raw) {
  let parsed = raw;
  if (typeof raw === 'string') {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start === -1 || end === -1) throw new AppError('Could not read a CV from that file', 422, 'PARSE');
    try {
      parsed = JSON.parse(raw.slice(start, end + 1));
    } catch {
      throw new AppError('Could not read a CV from that file', 422, 'PARSE');
    }
  }
  return sanitizeCvContent(parsed);
}
