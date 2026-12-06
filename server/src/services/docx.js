/**
 * DOCX export. Single column, real text, clickable links.
 * Layout follows the Classic ATS reading order regardless of template,
 * because Word's floating columns are unreliable for ATS parsers.
 */
import {
  Document, Packer, Paragraph, TextRun, ExternalHyperlink, AlignmentType, BorderStyle, LevelFormat,
} from 'docx';
import { safeUrl } from '../../../shared/templates/helpers.js';

const NAVY = '1A1A1A';

function run(text, opts = {}) {
  return new TextRun({
    text: text || '',
    font: 'Calibri',
    size: opts.size || 21,
    bold: Boolean(opts.bold),
    color: opts.color || NAVY,
    italics: Boolean(opts.italics),
  });
}

function para(children, opts = {}) {
  return new Paragraph({
    spacing: { after: opts.after ?? 60, before: opts.before ?? 0, line: 276 },
    alignment: opts.align,
    border: opts.border,
    children,
  });
}

function linkRun(url, label) {
  const href = safeUrl(url);
  if (!href) return run(label);
  return new ExternalHyperlink({
    link: href,
    children: [new TextRun({ text: label, font: 'Calibri', size: 21, style: 'Hyperlink', color: '1155CC', underline: {} })],
  });
}

function bullet(text) {
  return new Paragraph({
    spacing: { after: 40 },
    numbering: { reference: 'hollow', level: 0 },
    children: [run(text)],
  });
}

function sectionHeading(text) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 200, after: 80 },
    border: {
      top: { style: BorderStyle.SINGLE, size: 6, color: '222222', space: 4 },
      bottom: { style: BorderStyle.SINGLE, size: 6, color: '222222', space: 1 },
    },
    children: [run(text.toUpperCase(), { bold: true, size: 22 })],
  });
}

function range(start, end, current) {
  const fmt = (value) => {
    const match = String(value || '').match(/^(\d{4})-(\d{2})/);
    if (!match) return '';
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[Number(match[2]) - 1]} ${match[1]}`;
  };
  const a = fmt(start);
  const b = current ? 'Present' : fmt(end);
  if (a && b) return `${a} – ${b}`;
  return a || b || '';
}

export async function cvToDocx(cv) {
  const c = cv.content || {};
  const p = c.personal || {};
  const page = cv.theme?.pageSize === 'Letter'
    ? { width: 12240, height: 15840 }
    : { width: 11906, height: 16838 };
  const margin = Math.round((Number(cv.theme?.margin) || 12) * 56.7);
  const children = [];

  children.push(para([run((p.fullName || 'Your Name').toUpperCase(), { bold: true, size: 40 })], { after: 40 }));
  if (p.headline) children.push(para([run(p.headline, { italics: true })], { after: 40 }));

  const contact = [];
  if (p.email) contact.push(linkRun(`mailto:${p.email}`, p.email));
  if (p.phone) contact.push(run(contact.length ? `  ·  ${p.phone}` : p.phone));
  if (p.location) contact.push(run(`  ·  ${p.location}`));
  if (contact.length) children.push(para(contact, { after: 40 }));

  const links = [];
  for (const [key, label] of [['linkedin', 'LinkedIn'], ['github', 'GitHub'], ['portfolio', 'Portfolio'], ['website', 'Website']]) {
    if (!p[key]) continue;
    if (links.length) links.push(run('  |  '));
    links.push(linkRun(p[key], label));
  }
  if (links.length) children.push(para(links, { after: 80 }));

  if (c.summary) {
    children.push(sectionHeading('Summary'));
    children.push(para([run(c.summary)], { after: 80 }));
  }

  if (c.education?.length) {
    children.push(sectionHeading('Education'));
    for (const row of c.education) {
      children.push(para([
        run(row.institution, { bold: true }),
        run(row.location ? `    ${row.location}` : ''),
      ], { after: 20 }));
      const degree = [row.degree, row.gpa ? `GPA ${row.gpa}` : ''].filter(Boolean).join(', ');
      children.push(para([
        run(degree),
        run(`    ${range(row.start, row.end, row.current)}`, { bold: true }),
      ], { after: 60 }));
    }
  }

  if (c.skills?.some((group) => group.items?.length)) {
    children.push(sectionHeading('Skills Summary'));
    for (const group of c.skills) {
      if (!group.items?.length) continue;
      children.push(para([
        run(`${group.category}: `, { bold: true }),
        run(group.items.join(', ')),
      ], { after: 40 }));
    }
  }

  const addRoles = (title, rows, mapLeft) => {
    if (!rows?.length) return;
    children.push(sectionHeading(title));
    for (const row of rows) {
      const bits = mapLeft(row);
      children.push(para(bits, { after: 20 }));
      for (const line of row.bullets || []) {
        if (line) children.push(bullet(line));
      }
    }
  };

  addRoles('Work Experience', c.experience, (row) => {
    const bits = [run(row.title, { bold: true })];
    if (row.company) bits.push(run(` | ${row.company}`));
    if (row.link) bits.push(run(' | '), linkRun(row.link, row.linkLabel || 'Website'));
    bits.push(run(`    ${range(row.start, row.end, row.current)}`, { bold: true }));
    return bits;
  });

  addRoles('Projects', c.projects, (row) => {
    const bits = [run(row.title, { bold: true })];
    if (row.organization) bits.push(run(` | ${row.organization}`));
    if (row.link) bits.push(run(' | '), linkRun(row.link, row.linkLabel || 'Project'));
    bits.push(run(`    ${range(row.start, row.end, row.current)}`, { bold: true }));
    return bits;
  });

  if (c.certificates?.length) {
    children.push(sectionHeading('Certificates'));
    for (const row of c.certificates) {
      const bits = [run(`${row.title}${row.issuer ? ` (${row.issuer})` : ''}`, { bold: true })];
      if (row.link) bits.push(run(' | '), linkRun(row.link, row.linkLabel || 'Certificate'));
      const when = range(row.date, '', false);
      if (when) bits.push(run(`    ${when}`, { bold: true }));
      children.push(para(bits, { after: 20 }));
      for (const line of row.bullets || []) if (line) children.push(bullet(line));
    }
  }

  for (const section of c.customSections || []) {
    if (!section.entries?.length) continue;
    children.push(sectionHeading(section.title || 'Section'));
    for (const row of section.entries) {
      children.push(para([
        run(row.title || '', { bold: true }),
        run(row.subtitle ? ` | ${row.subtitle}` : ''),
      ], { after: 20 }));
      if (row.text) children.push(para([run(row.text)]));
      for (const line of row.bullets || []) if (line) children.push(bullet(line));
    }
  }

  const doc = new Document({
    styles: {
      default: { document: { styles: [] } },
      paragraphStyles: [{
        id: 'Hyperlink',
        name: 'Hyperlink',
        basedOn: 'DefaultParagraphFont',
        run: { color: '1155CC', underline: { type: 'single' } },
      }],
    },
    numbering: {
      config: [{
        reference: 'hollow',
        levels: [{
          level: 0,
          format: LevelFormat.BULLET,
          text: '○',
          alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 420, hanging: 240 } } },
        }],
      }],
    },
    sections: [{
      properties: {
        page: {
          size: page,
          margin: { top: margin, bottom: margin, left: margin, right: margin },
        },
      },
      children,
    }],
  });

  return Packer.toBuffer(doc);
}
