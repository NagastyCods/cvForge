/**
 * Offline writing helpers used when AI_API_KEY is empty, and as a
 * safety net if the provider errors. They only rearrange text the user
 * already supplied — they do not invent employers or metrics.
 */
import { atsScore } from '../../../../shared/atsScore.js';
import { localProofread } from '../../../../shared/weakPhrases.js';

const SWAPS = [
  [/^responsible for\s+/i, 'Owned '],
  [/^duties included\s+/i, 'Delivered '],
  [/^helped (with|to)\s+/i, 'Supported '],
  [/^worked on\s+/i, 'Delivered '],
  [/^assisted (with|in)\s+/i, 'Supported '],
  [/^participated in\s+/i, 'Contributed to '],
  [/^tasked with\s+/i, 'Led '],
];

function tidyBullet(bullet) {
  let line = String(bullet || '').trim().replace(/^[-•○]\s*/, '');
  line = line.replace(/^(I|i)\s+/, '');
  for (const [pattern, replacement] of SWAPS) line = line.replace(pattern, replacement);
  if (line) line = line.charAt(0).toUpperCase() + line.slice(1);
  line = line.replace(/\s+/g, ' ').replace(/[.]+$/, '');
  if (line && !/[.!?]$/.test(line)) line += '.';
  return line;
}

function keywordsFrom(text) {
  const stop = new Set('the and with for you your our this that from will are job role team work using have has been were was not but can all any into over per via about their they them its who how what when where which while within across after before under more most other such than then also into just like make made using use used skills skill experience year years ability able strong good great looking seeking candidate required requirements including include'.split(' '));
  const words = String(text || '').toLowerCase().match(/[a-z][a-z+.#]{2,}/g) || [];
  const freq = new Map();
  for (const word of words) {
    if (stop.has(word)) continue;
    freq.set(word, (freq.get(word) || 0) + 1);
  }
  return [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([word]) => word);
}

export function fallbackFor(action, value, extras = {}) {
  if (action === 'summary') {
    const years = value.years ? `${value.years} years of experience` : 'hands-on experience';
    const skills = value.skills ? ` Skilled in ${value.skills}.` : '';
    return `${value.jobTitle} with ${years}.${skills} Focused on clear delivery, measurable results, and work that other people can pick up. Seeking a role where that track record is useful.`.replace(/\s+/g, ' ').trim();
  }
  if (action === 'improve-bullet') return tidyBullet(value.bullet);
  if (action === 'generate-bullets') {
    const sentences = String(value.description || '')
      .split(/[.\n]/)
      .map((part) => tidyBullet(part))
      .filter((part) => part.length > 8)
      .slice(0, 4);
    if (sentences.length) return sentences.join('\n');
    const role = value.role || 'this role';
    return `Contributed to ${role} as described by the notes provided.\nDocumented the work so the next person could continue it.`;
  }
  if (action === 'tailor') {
    const keys = keywordsFrom(value.jobDescription);
    const hay = String(extras.cvText || '').toLowerCase();
    const present = keys.filter((word) => hay.includes(word));
    const missing = keys.filter((word) => !hay.includes(word)).slice(0, 8);
    const matchScore = keys.length ? Math.round((present.length / keys.length) * 100) : 0;
    const summary = extras.summary
      ? extras.summary
      : 'Summary will appear here once you add a few lines about your work.';
    const tailored = missing.length
      ? `${summary}\n\nRelevant to this role: ${present.slice(0, 6).join(', ') || 'see skills'}. Consider addressing: ${missing.slice(0, 5).join(', ')}.`
      : summary;
    return JSON.stringify({
      keywords: keys,
      missing,
      matchScore,
      summary: tailored,
      experience: [],
      note: 'Offline tailor. Connect an AI key for a full rewrite.',
    });
  }
  if (action === 'ats-score') {
    const review = extras.review || atsScore(extras.content || {});
    return JSON.stringify({
      narrative: review.suggestions[0]?.text || 'The structure is in good shape. Keep bullets specific.',
    });
  }
  if (action === 'cover-letter') {
    const name = extras.name || 'there';
    const role = value.role || 'the open role';
    const company = value.company || 'your team';
    return `Dear hiring team,\n\nI am applying for ${role} at ${company}. ${extras.summary || 'My CV outlines the work I have already done and the tools I use.'}\n\nThe posting asks for practical delivery. The roles and projects on my CV are the evidence I can offer, and I would be glad to walk through any of them.\n\nThank you for your time.\n\n${name}`;
  }
  if (action === 'proofread') {
    return JSON.stringify({ issues: localProofread(value.text) });
  }
  if (action === 'parse') {
    const text = String(value.text || '');
    const email = (text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i) || [''])[0];
    const phone = (text.match(/(\+?\d[\d\s().-]{7,}\d)/) || [''])[0].trim();
    const first = text.split('\n').map((line) => line.trim()).find((line) => line && line.length < 60 && !line.includes('@')) || '';
    return JSON.stringify({
      personal: {
        fullName: first, headline: '', email, phone, location: '', linkedin: '', github: '', portfolio: '', website: '',
      },
      summary: text.slice(0, 800),
      education: [],
      skills: [],
      experience: [],
      projects: [],
      certificates: [],
      customSections: [],
    });
  }
  return '';
}
