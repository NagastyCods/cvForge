/**
 * Single-column templates: Classic ATS, Minimal, Executive, Compact.
 * The markup stays linear so an ATS reads it top to bottom.
 * Visual differences live in the root class and the header variant.
 */
import {
  anchor, bulletList, esc, formatMonth, formatRange, joinBits, line,
  orderedIds, profileLinks, sectionTitle, skillList, themeVars,
} from './helpers.js';

const TITLES = {
  summary: 'Summary',
  education: 'Education',
  skills: 'Skills Summary',
  experience: 'Work Experience',
  projects: 'Projects',
  certificates: 'Certificates',
};

function summaryHtml(text, highlight) {
  if (!text || !String(text).trim()) return '';
  const body = esc(text).replace(/\n/g, '<br>');
  return `<section class="cv-sec">${sectionTitle(TITLES.summary)}<p class="summary">${highlight ? body : body}</p></section>`;
}

function educationHtml(rows, ctx) {
  if (!rows?.length) return '';
  const blocks = rows.map((row) => {
    const degree = [row.degree, row.gpa ? `GPA ${row.gpa}` : ''].filter(Boolean).join(', ');
    const range = formatRange(row.start, row.end, row.current, ctx.dateFormat);
    return `<div class="entry">
      ${line(`<span class="strong">${esc(row.institution)}</span>`, esc(row.location))}
      ${line(esc(degree), `<span class="strong">${esc(range)}</span>`)}
      ${row.details ? `<p class="muted">${esc(row.details)}</p>` : ''}
    </div>`;
  }).join('');
  return `<section class="cv-sec">${sectionTitle(TITLES.education)}${blocks}</section>`;
}

function skillsHtml(skills, highlight) {
  const list = skillList(skills, { highlight });
  if (!list) return '';
  return `<section class="cv-sec">${sectionTitle(TITLES.skills)}${list}</section>`;
}

function experienceHtml(rows, ctx) {
  if (!rows?.length) return '';
  const blocks = rows.map((row) => {
    const range = formatRange(row.start, row.end, row.current, ctx.dateFormat);
    const left = joinBits([
      row.title ? `<span class="strong">${esc(row.title)}</span>` : '',
      esc(row.company),
      row.link ? anchor(row.link, row.linkLabel || 'Website') : '',
    ]);
    return `<div class="entry">
      ${line(left, `<span class="strong">${esc(range)}</span>`)}
      ${row.location ? `<p class="muted">${esc(row.location)}</p>` : ''}
      ${bulletList(row.bullets, { highlight: ctx.highlight })}
    </div>`;
  }).join('');
  return `<section class="cv-sec">${sectionTitle(TITLES.experience)}${blocks}</section>`;
}

function projectsHtml(rows, ctx) {
  if (!rows?.length) return '';
  const blocks = rows.map((row) => {
    const range = formatRange(row.start, row.end, row.current, ctx.dateFormat);
    const left = joinBits([
      row.title ? `<span class="strong">${esc(row.title)}</span>` : '',
      esc(row.organization),
      row.link ? anchor(row.link, row.linkLabel || 'Project') : '',
    ]);
    return `<div class="entry">
      ${line(left, `<span class="strong">${esc(range)}</span>`)}
      ${bulletList(row.bullets, { highlight: ctx.highlight })}
    </div>`;
  }).join('');
  return `<section class="cv-sec">${sectionTitle(TITLES.projects)}${blocks}</section>`;
}

function certificatesHtml(rows, ctx) {
  if (!rows?.length) return '';
  const blocks = rows.map((row) => {
    const when = formatMonth(row.date, ctx.dateFormat);
    const title = `${esc(row.title)}${row.issuer ? ` (${esc(row.issuer)})` : ''}`;
    const left = joinBits([
      `<span class="strong">${title}</span>`,
      row.link ? anchor(row.link, row.linkLabel || 'Certificate') : '',
    ]);
    return `<div class="entry">
      ${line(left, `<span class="strong">${esc(when)}</span>`)}
      ${bulletList(row.bullets, { highlight: ctx.highlight })}
    </div>`;
  }).join('');
  return `<section class="cv-sec">${sectionTitle(TITLES.certificates)}${blocks}</section>`;
}

function customHtml(section, ctx) {
  if (!section || !section.entries?.length) return '';
  const blocks = section.entries.map((row) => {
    const range = row.date
      ? formatMonth(row.date, ctx.dateFormat)
      : formatRange(row.start, row.end, row.current, ctx.dateFormat);
    const left = joinBits([
      row.title ? `<span class="strong">${esc(row.title)}</span>` : '',
      esc(row.subtitle),
      row.link ? anchor(row.link, row.linkLabel || 'Link') : '',
    ]);
    return `<div class="entry">
      ${line(left, `<span class="strong">${esc(range)}</span>`)}
      ${row.location ? `<p class="muted">${esc(row.location)}</p>` : ''}
      ${row.text ? `<p>${esc(row.text)}</p>` : ''}
      ${bulletList(row.bullets, { highlight: ctx.highlight })}
    </div>`;
  }).join('');
  return `<section class="cv-sec">${sectionTitle(section.title || 'Section')}${blocks}</section>`;
}

function headerClassic(personal) {
  const links = profileLinks(personal);
  const contact = [
    personal.email ? `<div><dt>Email</dt><dd>${anchor(`mailto:${personal.email}`, personal.email)}</dd></div>` : '',
    personal.phone ? `<div><dt>Mobile</dt><dd>${esc(personal.phone)}</dd></div>` : '',
  ].join('');
  return `<header class="cv-head classic-head">
    <div class="classic-id">
      <h1>${esc(personal.fullName || 'Your Name')}</h1>
      ${personal.headline ? `<p class="headline">${esc(personal.headline)}</p>` : ''}
      ${links ? `<p class="links">${links}</p>` : ''}
      ${personal.location ? `<p class="loc">${esc(personal.location)}</p>` : ''}
    </div>
    <dl class="classic-contact">${contact}</dl>
  </header>`;
}

function headerMinimal(personal) {
  const bits = [
    personal.email ? anchor(`mailto:${personal.email}`, personal.email) : '',
    personal.phone ? esc(personal.phone) : '',
    personal.location ? esc(personal.location) : '',
    profileLinks(personal),
  ].filter(Boolean).join('<span class="sep"> · </span>');
  return `<header class="cv-head minimal-head">
    <h1>${esc(personal.fullName || 'Your Name')}</h1>
    ${personal.headline ? `<p class="headline">${esc(personal.headline)}</p>` : ''}
    ${bits ? `<p class="links">${bits}</p>` : ''}
  </header>`;
}

function headerExecutive(personal) {
  const bits = [
    personal.email ? anchor(`mailto:${personal.email}`, personal.email) : '',
    personal.phone ? esc(personal.phone) : '',
    personal.location ? esc(personal.location) : '',
  ].filter(Boolean).join('<span class="sep"> · </span>');
  const links = profileLinks(personal);
  return `<header class="cv-head exec-head">
    <h1>${esc(personal.fullName || 'Your Name')}</h1>
    ${personal.headline ? `<p class="headline">${esc(personal.headline)}</p>` : ''}
    ${bits ? `<p class="links">${bits}</p>` : ''}
    ${links ? `<p class="links">${links}</p>` : ''}
  </header>`;
}

const HEADERS = {
  classic: headerClassic,
  compact: headerClassic,
  minimal: headerMinimal,
  executive: headerExecutive,
};

export function renderSingle(content, options = {}) {
  const variant = options.variant || 'classic';
  const vars = themeVars(options.theme);
  const ctx = { dateFormat: vars.dateFormat, highlight: Boolean(options.highlightWeak) };
  const c = content || {};
  const ids = orderedIds(c, options.sectionOrder, options.hiddenSections);
  const customById = new Map((c.customSections || []).map((section) => [section.id, section]));
  const parts = ids.map((id) => {
    if (id === 'summary') return summaryHtml(c.summary, ctx.highlight);
    if (id === 'education') return educationHtml(c.education, ctx);
    if (id === 'skills') return skillsHtml(c.skills, ctx.highlight);
    if (id === 'experience') return experienceHtml(c.experience, ctx);
    if (id === 'projects') return projectsHtml(c.projects, ctx);
    if (id === 'certificates') return certificatesHtml(c.certificates, ctx);
    return customHtml(customById.get(id), ctx);
  }).join('');

  const header = (HEADERS[variant] || headerClassic)(c.personal || {});
  const pdfClass = options.forPdf ? ' for-pdf' : ' screen';
  return `<article class="sheet cv-${variant} page-${vars.page}${pdfClass}" style="${vars.style}">
    ${header}
    ${parts}
  </article>`;
}
