/**
 * Shared HTML primitives for every CV template.
 * User text is escaped here. URLs are restricted to http(s) and mailto.
 */
import { FONT_OPTIONS, DEFAULT_SECTION_ORDER } from '../schema.js';
import { markWeakHtml } from '../weakPhrases.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ESC[ch]);
}

export function safeUrl(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  if (/^mailto:/i.test(raw)) {
    return /^mailto:[^\s<>"]+$/i.test(raw) ? raw : '';
  }
  const withProto = /^https?:\/\//i.test(raw) ? raw : (/^[\w.-]+\.[a-z]{2,}/i.test(raw) ? `https://${raw}` : '');
  if (!withProto) return '';
  try {
    const url = new URL(withProto);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    return url.href;
  } catch {
    return '';
  }
}

export function anchor(url, label) {
  const href = safeUrl(url);
  const text = esc(label || url);
  if (!href) return text;
  return `<a href="${esc(href)}">${text}</a>`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatMonth(value, format = 'MMM YYYY') {
  if (!value) return '';
  const match = String(value).match(/^(\d{4})-(\d{2})/);
  if (!match) return esc(value);
  const year = match[1];
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) return esc(value);
  if (format === 'YYYY') return year;
  if (format === 'MM/YYYY') return `${match[2]}/${year}`;
  return `${MONTHS[monthIndex]} ${year}`;
}

export function formatRange(start, end, current, format) {
  const left = formatMonth(start, format);
  const right = current ? 'Present' : formatMonth(end, format);
  if (left && right) return `${left} – ${right}`;
  return left || right || '';
}

function clamp(n, min, max, fallback) {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function themeVars(theme = {}) {
  const chosen = FONT_OPTIONS.find((font) => font.id === theme.font) || FONT_OPTIONS[0];
  const accent = /^#[0-9a-fA-F]{6}$/.test(theme.accent || '') ? theme.accent : '#1f6b4a';
  const size = clamp(theme.fontSize, 9, 13, 10.5);
  const leading = clamp(theme.lineSpacing, 1.05, 1.7, 1.28);
  const margin = clamp(theme.margin, 8, 20, 12);
  const page = theme.pageSize === 'Letter' ? 'letter' : 'a4';
  return {
    accent,
    font: chosen.css,
    size,
    leading,
    margin,
    page,
    dateFormat: ['MMM YYYY', 'MM/YYYY', 'YYYY'].includes(theme.dateFormat) ? theme.dateFormat : 'MMM YYYY',
    style: `--accent:${accent};--cv-font:${chosen.css};--cv-size:${size}pt;--cv-leading:${leading};--cv-pad:${margin}mm;`,
  };
}

export function bulletList(items, { highlight = false } = {}) {
  const lines = (items || []).map((item) => String(item || '').trim()).filter(Boolean);
  if (!lines.length) return '';
  const body = lines.map((line) => {
    const safe = esc(line);
    return `<li>${highlight ? markWeakHtml(safe) : safe}</li>`;
  }).join('');
  return `<ul class="hollow">${body}</ul>`;
}

export function skillList(skills, { highlight = false } = {}) {
  const rows = (skills || []).filter((group) => (group.items || []).length || group.category);
  if (!rows.length) return '';
  const body = rows.map((group) => {
    const label = esc(group.category || 'Skills');
    const items = (group.items || []).map((item) => esc(item)).join(', ');
    const line = `<span class="strong">${label}:</span> ${items}`;
    return `<li>${highlight ? markWeakHtml(line) : line}</li>`;
  }).join('');
  return `<ul class="skill-list">${body}</ul>`;
}

export function profileLinks(personal) {
  const pairs = [
    ['linkedin', 'LinkedIn'],
    ['github', 'GitHub'],
    ['portfolio', 'Portfolio'],
    ['website', 'Website'],
  ];
  return pairs
    .filter(([key]) => personal?.[key])
    .map(([key, label]) => anchor(personal[key], label))
    .join('<span class="sep"> | </span>');
}

export function sectionTitle(text) {
  return `<h2>${esc(text)}</h2>`;
}

export function orderedIds(content, sectionOrder, hiddenSections) {
  const hidden = new Set(hiddenSections || []);
  const customIds = (content?.customSections || []).map((section) => section.id).filter(Boolean);
  const known = [...DEFAULT_SECTION_ORDER, ...customIds];
  const chosen = (sectionOrder || []).filter((id) => known.includes(id) && !hidden.has(id));
  for (const id of known) {
    if (!hidden.has(id) && !chosen.includes(id)) chosen.push(id);
  }
  return chosen;
}

export function line(left, right) {
  return `<div class="line"><div class="line-left">${left}</div><div class="line-right">${right || ''}</div></div>`;
}

export function joinBits(bits) {
  return bits.filter(Boolean).join('<span class="sep"> | </span>');
}
