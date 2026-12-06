/**
 * CVForge shared CV schema, defaults, and completeness score.
 * Imported by the browser (via /shared) and by the Node server.
 * One shape feeds every template, so switching templates never drops data.
 */

export const DEFAULT_SECTION_ORDER = [
  'summary',
  'education',
  'skills',
  'experience',
  'projects',
  'certificates',
];

export const CUSTOM_SECTION_TYPES = [
  { key: 'languages', title: 'Languages' },
  { key: 'awards', title: 'Awards' },
  { key: 'volunteering', title: 'Volunteering' },
  { key: 'publications', title: 'Publications' },
  { key: 'references', title: 'References' },
  { key: 'custom', title: 'Custom section' },
];

export const FONT_OPTIONS = [
  { id: 'Calibri', label: 'Calibri (ATS)', css: 'Calibri, Carlito, "Liberation Sans", "Segoe UI", sans-serif' },
  { id: 'Source Sans 3', label: 'Source Sans 3', css: '"Source Sans 3", "Segoe UI", sans-serif' },
  { id: 'Inter', label: 'Inter', css: 'Inter, "Segoe UI", sans-serif' },
  { id: 'Roboto', label: 'Roboto', css: 'Roboto, "Segoe UI", sans-serif' },
  { id: 'Georgia', label: 'Georgia', css: 'Georgia, "Liberation Serif", "Times New Roman", serif' },
  { id: 'EB Garamond', label: 'EB Garamond', css: '"EB Garamond", Garamond, Georgia, serif' },
];

export const DATE_FORMATS = ['MMM YYYY', 'MM/YYYY', 'YYYY'];

export function defaultTheme() {
  return {
    accent: '#1f6b4a',
    font: 'Calibri',
    fontSize: 10.5,
    lineSpacing: 1.28,
    margin: 12,
    dateFormat: 'MMM YYYY',
    pageSize: 'A4',
  };
}

export function emptyContent() {
  return {
    personal: {
      fullName: '',
      headline: '',
      email: '',
      phone: '',
      location: '',
      linkedin: '',
      github: '',
      portfolio: '',
      website: '',
    },
    summary: '',
    education: [],
    skills: [
      { id: uid(), category: 'Languages', items: [] },
      { id: uid(), category: 'Frameworks', items: [] },
      { id: uid(), category: 'Tools', items: [] },
      { id: uid(), category: 'Platforms', items: [] },
      { id: uid(), category: 'Soft Skills', items: [] },
    ],
    experience: [],
    projects: [],
    certificates: [],
    customSections: [],
  };
}

export function uid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

/** Blank rows the builder inserts. */
export function blankEntry(section) {
  const id = uid();
  if (section === 'education') {
    return { id, institution: '', location: '', degree: '', gpa: '', start: '', end: '', current: false, details: '' };
  }
  if (section === 'skills') {
    return { id, category: '', items: [] };
  }
  if (section === 'experience') {
    return { id, title: '', company: '', location: '', link: '', linkLabel: 'Website', start: '', end: '', current: false, bullets: [] };
  }
  if (section === 'projects') {
    return { id, title: '', organization: '', link: '', linkLabel: 'Project', start: '', end: '', current: false, bullets: [] };
  }
  if (section === 'certificates') {
    return { id, title: '', issuer: '', link: '', linkLabel: 'Certificate', date: '', bullets: [] };
  }
  return {
    id, title: '', subtitle: '', location: '', start: '', end: '', current: false, link: '', linkLabel: '', bullets: [], text: '',
  };
}

export function blankCustomSection(type = 'custom') {
  const known = CUSTOM_SECTION_TYPES.find((item) => item.key === type) || CUSTOM_SECTION_TYPES.at(-1);
  return {
    id: uid(),
    key: known.key,
    title: known.title,
    entries: [blankEntry('custom')],
  };
}

/**
 * Completeness is a coaching meter (0–100), separate from the stricter ATS score.
 * Tips are the next concrete edits, highest impact first.
 */
export function completeness(content) {
  const c = content || {};
  const p = c.personal || {};
  let score = 0;
  const tips = [];

  if ((p.fullName || '').trim()) score += 10;
  else tips.push({ id: 'name', text: 'Add your full name.' });

  if ((p.email || '').includes('@')) score += 8;
  else tips.push({ id: 'email', text: 'Add a professional email address.' });

  if ((p.phone || '').trim()) score += 6;
  else tips.push({ id: 'phone', text: 'Add a mobile number.' });

  if (p.linkedin || p.github || p.portfolio || p.website) score += 6;
  else tips.push({ id: 'links', text: 'Add a LinkedIn, GitHub, or portfolio link.' });

  if ((c.summary || '').trim().length >= 40) score += 12;
  else tips.push({ id: 'summary', text: 'Write a short summary (a few sentences is enough).' });

  if ((c.education || []).some((row) => (row.institution || '').trim())) score += 12;
  else tips.push({ id: 'education', text: 'Add at least one education entry.' });

  const skillCount = (c.skills || []).reduce((n, group) => n + (group.items || []).length, 0);
  if (skillCount >= 5) score += 12;
  else tips.push({ id: 'skills', text: 'List at least five skills, grouped by category.' });

  const jobs = c.experience || [];
  if (jobs.some((job) => (job.title || '').trim() && (job.company || '').trim())) score += 14;
  else tips.push({ id: 'experience', text: 'Add a role with a title and company.' });

  const bullets = jobs.flatMap((job) => job.bullets || []).filter((line) => line && line.trim());
  if (bullets.some((line) => /\d/.test(line))) score += 10;
  else tips.push({ id: 'metrics', text: 'Quantify one achievement with a number (%, time, money, or scale).' });

  if ((c.projects || []).length) score += 5;
  else tips.push({ id: 'projects', text: 'Add a project if you have one worth showing.' });

  if ((c.certificates || []).length) score += 5;

  return { score: Math.min(100, score), tips: tips.slice(0, 4) };
}
