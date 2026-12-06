/**
 * Modern two-column template. Contact, skills, and education sit in a sidebar.
 * Experience stays in the main column. Text is still real HTML, not an image.
 */
import {
  anchor, bulletList, esc, formatMonth, formatRange, joinBits, line,
  profileLinks, skillList, themeVars,
} from './helpers.js';

export function renderModern(content, options = {}) {
  const vars = themeVars(options.theme);
  const c = content || {};
  const p = c.personal || {};
  const hidden = new Set(options.hiddenSections || []);
  const ctx = { highlight: Boolean(options.highlightWeak) };
  const df = vars.dateFormat;

  const contactBits = [
    p.email ? `<li>${anchor(`mailto:${p.email}`, p.email)}</li>` : '',
    p.phone ? `<li>${esc(p.phone)}</li>` : '',
    p.location ? `<li>${esc(p.location)}</li>` : '',
    profileLinks(p) ? `<li class="side-links">${profileLinks(p)}</li>` : '',
  ].join('');

  const photo = options.photoSrc
    ? `<img class="avatar" src="${esc(options.photoSrc)}" alt="">`
    : '';

  const education = hidden.has('education') ? '' : (c.education || []).map((row) => `
    <div class="side-block">
      <p class="strong">${esc(row.institution)}</p>
      <p>${esc(row.degree)}</p>
      <p class="muted">${esc(formatRange(row.start, row.end, row.current, df))}</p>
    </div>`).join('');

  const certs = hidden.has('certificates') ? '' : (c.certificates || []).map((row) => `
    <div class="side-block">
      <p class="strong">${esc(row.title)}</p>
      <p>${esc(row.issuer)} ${row.link ? anchor(row.link, row.linkLabel || 'Certificate') : ''}</p>
      <p class="muted">${esc(formatMonth(row.date, df))}</p>
    </div>`).join('');

  const jobs = hidden.has('experience') ? '' : `
    <section class="cv-sec"><h2>Work Experience</h2>
    ${(c.experience || []).map((row) => `
      <div class="entry">
        ${line(joinBits([`<span class="strong">${esc(row.title)}</span>`, esc(row.company), row.link ? anchor(row.link, row.linkLabel || 'Website') : '']), `<span class="strong">${esc(formatRange(row.start, row.end, row.current, df))}</span>`)}
        ${bulletList(row.bullets, ctx)}
      </div>`).join('')}
    </section>`;

  const projects = hidden.has('projects') ? '' : (c.projects || []).length ? `
    <section class="cv-sec"><h2>Projects</h2>
    ${(c.projects || []).map((row) => `
      <div class="entry">
        ${line(joinBits([`<span class="strong">${esc(row.title)}</span>`, esc(row.organization), row.link ? anchor(row.link, row.linkLabel || 'Project') : '']), `<span class="strong">${esc(formatRange(row.start, row.end, row.current, df))}</span>`)}
        ${bulletList(row.bullets, ctx)}
      </div>`).join('')}
    </section>` : '';

  const summary = hidden.has('summary') || !c.summary ? '' : `<section class="cv-sec"><h2>Summary</h2><p class="summary">${esc(c.summary)}</p></section>`;

  const extras = (c.customSections || [])
    .filter((section) => section.id && !hidden.has(section.id))
    .map((section) => `
      <section class="cv-sec"><h2>${esc(section.title)}</h2>
      ${(section.entries || []).map((row) => `<div class="entry">${line(`<span class="strong">${esc(row.title)}</span>`, esc(row.subtitle))}${row.text ? `<p>${esc(row.text)}</p>` : ''}${bulletList(row.bullets, ctx)}</div>`).join('')}
      </section>`).join('');

  const pdfClass = options.forPdf ? ' for-pdf' : ' screen';
  return `<article class="sheet cv-modern page-${vars.page}${pdfClass}" style="${vars.style}">
    <div class="modern-grid">
      <aside class="modern-side">
        ${photo}
        <h1>${esc(p.fullName || 'Your Name')}</h1>
        ${p.headline ? `<p class="headline">${esc(p.headline)}</p>` : ''}
        ${contactBits ? `<h2>Contact</h2><ul class="plain">${contactBits}</ul>` : ''}
        ${hidden.has('skills') ? '' : `<h2>Skills</h2>${skillList(c.skills, ctx)}`}
        ${education ? `<h2>Education</h2>${education}` : ''}
        ${certs ? `<h2>Certificates</h2>${certs}` : ''}
      </aside>
      <div class="modern-main">
        ${summary}
        ${jobs}
        ${projects}
        ${extras}
      </div>
    </div>
  </article>`;
}
