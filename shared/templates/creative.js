/**
 * Creative template: accent rail, optional photo, pill-style skills.
 * Still real text. The photo is omitted when the CV has none.
 */
import {
  anchor, bulletList, esc, formatMonth, formatRange, joinBits, line, orderedIds, profileLinks, themeVars,
} from './helpers.js';

export function renderCreative(content, options = {}) {
  const vars = themeVars(options.theme);
  const c = content || {};
  const p = c.personal || {};
  const df = vars.dateFormat;
  const ctx = { highlight: Boolean(options.highlightWeak) };
  const hidden = new Set(options.hiddenSections || []);
  const ids = orderedIds(c, options.sectionOrder, options.hiddenSections);

  const photo = options.photoSrc
    ? `<img class="avatar" src="${esc(options.photoSrc)}" alt="">`
    : '';

  const contact = [
    p.email ? anchor(`mailto:${p.email}`, p.email) : '',
    p.phone ? esc(p.phone) : '',
    p.location ? esc(p.location) : '',
    profileLinks(p),
  ].filter(Boolean).join('<span class="sep"> · </span>');

  function block(id) {
    if (hidden.has(id)) return '';
    if (id === 'summary' && c.summary) {
      return `<section class="cv-sec"><h2>Summary</h2><p class="summary">${esc(c.summary)}</p></section>`;
    }
    if (id === 'skills') {
      const pills = (c.skills || []).map((group) => {
        const chips = (group.items || []).map((item) => `<span class="pill">${esc(item)}</span>`).join('');
        if (!chips) return '';
        return `<p class="pill-row"><span class="strong">${esc(group.category)}</span> ${chips}</p>`;
      }).join('');
      return pills ? `<section class="cv-sec"><h2>Skills</h2>${pills}</section>` : '';
    }
    if (id === 'education') {
      const rows = (c.education || []).map((row) => `<div class="entry">${line(`<span class="strong">${esc(row.institution)}</span>`, esc(row.location))}${line(esc([row.degree, row.gpa ? `GPA ${row.gpa}` : ''].filter(Boolean).join(', ')), `<span class="strong">${esc(formatRange(row.start, row.end, row.current, df))}</span>`)}</div>`).join('');
      return rows ? `<section class="cv-sec"><h2>Education</h2>${rows}</section>` : '';
    }
    if (id === 'experience') {
      const rows = (c.experience || []).map((row) => `<div class="entry">${line(joinBits([`<span class="strong">${esc(row.title)}</span>`, esc(row.company), row.link ? anchor(row.link, row.linkLabel || 'Website') : '']), `<span class="strong">${esc(formatRange(row.start, row.end, row.current, df))}</span>`)}${bulletList(row.bullets, ctx)}</div>`).join('');
      return rows ? `<section class="cv-sec"><h2>Experience</h2>${rows}</section>` : '';
    }
    if (id === 'projects') {
      const rows = (c.projects || []).map((row) => `<div class="entry">${line(joinBits([`<span class="strong">${esc(row.title)}</span>`, row.link ? anchor(row.link, row.linkLabel || 'Project') : '']), `<span class="strong">${esc(formatRange(row.start, row.end, row.current, df))}</span>`)}${bulletList(row.bullets, ctx)}</div>`).join('');
      return rows ? `<section class="cv-sec"><h2>Projects</h2>${rows}</section>` : '';
    }
    if (id === 'certificates') {
      const rows = (c.certificates || []).map((row) => `<div class="entry">${line(joinBits([`<span class="strong">${esc(row.title)}</span>`, esc(row.issuer), row.link ? anchor(row.link, row.linkLabel || 'Certificate') : '']), `<span class="strong">${esc(formatMonth(row.date, df))}</span>`)}${bulletList(row.bullets, ctx)}</div>`).join('');
      return rows ? `<section class="cv-sec"><h2>Certificates</h2>${rows}</section>` : '';
    }
    const section = (c.customSections || []).find((item) => item.id === id);
    if (!section) return '';
    const rows = (section.entries || []).map((row) => `<div class="entry">${line(`<span class="strong">${esc(row.title)}</span>`, esc(row.subtitle))}${row.text ? `<p>${esc(row.text)}</p>` : ''}${bulletList(row.bullets, ctx)}</div>`).join('');
    return `<section class="cv-sec"><h2>${esc(section.title)}</h2>${rows}</section>`;
  }

  const pdfClass = options.forPdf ? ' for-pdf' : ' screen';
  return `<article class="sheet cv-creative page-${vars.page}${pdfClass}" style="${vars.style}">
    <header class="creative-head">
      <div>
        <h1>${esc(p.fullName || 'Your Name')}</h1>
        ${p.headline ? `<p class="headline">${esc(p.headline)}</p>` : ''}
        ${contact ? `<p class="links">${contact}</p>` : ''}
      </div>
      ${photo}
    </header>
    ${ids.map(block).join('')}
  </article>`;
}
