/**
 * Template dispatcher. Every template receives the same CV JSON.
 */
import { renderSingle } from './single.js';
import { renderModern } from './modern.js';
import { renderCreative } from './creative.js';

const SINGLE = {
  classic: 'classic',
  minimal: 'minimal',
  executive: 'executive',
  compact: 'compact',
};

/**
 * @param {object} cv { templateId, theme, content, sectionOrder, hiddenSections }
 * @param {object} options { photoSrc, forPdf, highlightWeak }
 * @returns {string} article HTML
 */
export function renderCv(cv, options = {}) {
  const content = cv?.content || {};
  const shared = {
    theme: cv?.theme || {},
    sectionOrder: cv?.sectionOrder,
    hiddenSections: cv?.hiddenSections,
    photoSrc: options.photoSrc || '',
    forPdf: Boolean(options.forPdf),
    highlightWeak: Boolean(options.highlightWeak),
  };
  const id = cv?.templateId || 'classic';
  if (id === 'modern') return renderModern(content, shared);
  if (id === 'creative') return renderCreative(content, shared);
  return renderSingle(content, { ...shared, variant: SINGLE[id] || 'classic' });
}

export function wrapDocument(articleHtml, css, pageSize = 'A4') {
  const size = pageSize === 'Letter' ? 'Letter' : 'A4';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>CV</title>
  <style>${css}</style>
  <style>
    @page { size: ${size}; margin: 0; }
    html, body { margin: 0; padding: 0; background: #fff; }
  </style>
</head>
<body>${articleHtml}</body>
</html>`;
}

export const TEMPLATE_META = [
  { id: 'classic', name: 'Classic ATS', description: 'Single column, label-aligned contact, hollow bullets. Built to be parsed.', supportsPhoto: false },
  { id: 'modern', name: 'Modern Two-Column', description: 'Sidebar for contact and skills, story on the right.', supportsPhoto: true },
  { id: 'minimal', name: 'Minimal', description: 'Quiet type, no rules, lots of air. Same data, fewer lines.', supportsPhoto: false },
  { id: 'executive', name: 'Executive', description: 'Serif, centered name, a brass rule under each section.', supportsPhoto: false },
  { id: 'creative', name: 'Creative', description: 'Accent color, skill pills, and an optional photo.', supportsPhoto: true },
  { id: 'compact', name: 'Compact', description: 'Dense one-page layout for people with a long track record.', supportsPhoto: false },
];
