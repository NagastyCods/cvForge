/**
 * Server-side (and shared) CV sanitizer.
 * Drops unknown keys, strips tags, and enforces length caps so a crafted
 * payload cannot bloat the database or smuggle markup into the PDF.
 */
import xss from 'xss';

const strip = (value) => xss(String(value ?? ''), {
  whiteList: {},
  stripIgnoreTag: true,
  stripIgnoreTagBody: ['script', 'style'],
});

function text(value, max) {
  return strip(value).replace(/\0/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function multiline(value, max) {
  return strip(value).replace(/\0/g, '').replace(/\r\n/g, '\n').trim().slice(0, max);
}

function flag(value) {
  return value === true || value === 'true' || value === 'on';
}

function month(value) {
  const v = text(value, 7);
  return /^\d{4}-\d{2}$/.test(v) ? v : '';
}

function bullets(list) {
  if (!Array.isArray(list)) return [];
  return list.map((item) => text(item, 400)).filter(Boolean).slice(0, 12);
}

function items(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const clean = text(item, 40);
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 30) break;
  }
  return out;
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const FONTS = new Set(['Calibri', 'Source Sans 3', 'Inter', 'Roboto', 'Georgia', 'EB Garamond']);
const DATES = new Set(['MMM YYYY', 'MM/YYYY', 'YYYY']);

function clamp(n, min, max, fallback) {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function sanitizeTheme(input = {}) {
  return {
    accent: HEX.test(input.accent || '') ? input.accent : '#1f6b4a',
    font: FONTS.has(input.font) ? input.font : 'Calibri',
    fontSize: clamp(input.fontSize, 9, 13, 10.5),
    lineSpacing: clamp(input.lineSpacing, 1.05, 1.7, 1.28),
    margin: clamp(input.margin, 8, 20, 12),
    dateFormat: DATES.has(input.dateFormat) ? input.dateFormat : 'MMM YYYY',
    pageSize: input.pageSize === 'Letter' ? 'Letter' : 'A4',
  };
}

export const TEMPLATE_IDS = ['classic', 'modern', 'minimal', 'executive', 'creative', 'compact'];

export function sanitizeTemplateId(id) {
  return TEMPLATE_IDS.includes(id) ? id : 'classic';
}

function education(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 12).map((row) => ({
    id: text(row?.id, 40) || undefined,
    institution: text(row?.institution, 120),
    location: text(row?.location, 80),
    degree: text(row?.degree, 160),
    gpa: text(row?.gpa, 20),
    start: month(row?.start),
    end: month(row?.end),
    current: flag(row?.current),
    details: text(row?.details, 300),
  })).filter((row) => row.institution || row.degree);
}

function skills(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 12).map((row) => ({
    id: text(row?.id, 40) || undefined,
    category: text(row?.category, 40),
    items: items(row?.items),
  })).filter((row) => row.category);
}

function experience(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 20).map((row) => ({
    id: text(row?.id, 40) || undefined,
    title: text(row?.title, 120),
    company: text(row?.company, 120),
    location: text(row?.location, 80),
    link: text(row?.link, 300),
    linkLabel: text(row?.linkLabel, 40) || 'Website',
    start: month(row?.start),
    end: month(row?.end),
    current: flag(row?.current),
    bullets: bullets(row?.bullets),
  })).filter((row) => row.title || row.company);
}

function projects(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 20).map((row) => ({
    id: text(row?.id, 40) || undefined,
    title: text(row?.title, 120),
    organization: text(row?.organization, 120),
    link: text(row?.link, 300),
    linkLabel: text(row?.linkLabel, 40) || 'Project',
    start: month(row?.start),
    end: month(row?.end),
    current: flag(row?.current),
    bullets: bullets(row?.bullets),
  })).filter((row) => row.title);
}

function certificates(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 20).map((row) => ({
    id: text(row?.id, 40) || undefined,
    title: text(row?.title, 160),
    issuer: text(row?.issuer, 120),
    link: text(row?.link, 300),
    linkLabel: text(row?.linkLabel, 40) || 'Certificate',
    date: month(row?.date),
    bullets: bullets(row?.bullets),
  })).filter((row) => row.title);
}

function customSections(list) {
  if (!Array.isArray(list)) return [];
  const keys = new Set(['languages', 'awards', 'volunteering', 'publications', 'references', 'custom']);
  return list.slice(0, 8).map((section) => ({
    id: text(section?.id, 40) || undefined,
    key: keys.has(section?.key) ? section.key : 'custom',
    title: text(section?.title, 60) || 'Section',
    entries: Array.isArray(section?.entries) ? section.entries.slice(0, 15).map((row) => ({
      id: text(row?.id, 40) || undefined,
      title: text(row?.title, 120),
      subtitle: text(row?.subtitle, 120),
      location: text(row?.location, 80),
      start: month(row?.start),
      end: month(row?.end),
      current: flag(row?.current),
      link: text(row?.link, 300),
      linkLabel: text(row?.linkLabel, 40),
      bullets: bullets(row?.bullets),
      text: text(row?.text, 300),
    })).filter((row) => row.title || row.text || (row.bullets || []).length) : [],
  })).filter((section) => section.entries.length || section.title);
}

export function sanitizeCvContent(input = {}) {
  const personal = input.personal || {};
  return {
    personal: {
      fullName: text(personal.fullName, 80),
      headline: text(personal.headline, 80),
      email: text(personal.email, 120),
      phone: text(personal.phone, 40),
      location: text(personal.location, 80),
      linkedin: text(personal.linkedin, 300),
      github: text(personal.github, 300),
      portfolio: text(personal.portfolio, 300),
      website: text(personal.website, 300),
    },
    summary: multiline(input.summary, 2000),
    education: education(input.education),
    skills: skills(input.skills),
    experience: experience(input.experience),
    projects: projects(input.projects),
    certificates: certificates(input.certificates),
    customSections: customSections(input.customSections),
  };
}

export function sanitizeIdList(list, allowed) {
  if (!Array.isArray(list)) return [];
  const ok = new Set(allowed);
  const out = [];
  for (const item of list) {
    const id = text(item, 40);
    if (id && ok.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

export { cvToPlainText } from './plainText.js';
