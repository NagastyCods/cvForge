/**
 * Deterministic ATS review. The score does not depend on a language model,
 * so it stays stable and testable. The AI layer may add prose on top.
 */
import { findWeakPhrases } from './weakPhrases.js';
import { cvToPlainText } from './plainText.js';

const ACTION_VERBS = [
  'led', 'built', 'shipped', 'launched', 'designed', 'reduced', 'increased',
  'cut', 'grew', 'owned', 'migrated', 'automated', 'mentored', 'wrote',
  'delivered', 'improved', 'introduced', 'negotiated', 'published', 'trained',
  'refactored', 'secured', 'saved', 'generated', 'resolved', 'simplified',
];

function words(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean);
}

export function atsScore(content) {
  const c = content || {};
  const p = c.personal || {};
  const suggestions = [];
  let score = 0;

  let contact = 0;
  if ((p.fullName || '').trim().length > 2) contact += 5;
  else suggestions.push({ severity: 'high', text: 'Add your full name at the top. Applicant systems key on it.' });
  if ((p.email || '').includes('@')) contact += 5;
  else suggestions.push({ severity: 'high', text: 'Add an email address. Many parsers treat it as required.' });
  if ((p.phone || '').replace(/\D/g, '').length >= 8) contact += 5;
  else suggestions.push({ severity: 'medium', text: 'Add a mobile number with country code.' });
  score += contact;

  const summary = (c.summary || '').trim();
  if (summary.length >= 80 && summary.length <= 700) score += 10;
  else if (summary.length > 0) {
    score += 5;
    suggestions.push({ severity: 'low', text: 'Keep the summary between roughly 40 and 80 words.' });
  } else {
    suggestions.push({ severity: 'medium', text: 'Add a short professional summary. It gives the parser a role label.' });
  }

  if ((c.education || []).length) score += 10;
  else suggestions.push({ severity: 'medium', text: 'Add an education section, even if the degree is in progress.' });

  const skillItems = (c.skills || []).flatMap((group) => group.items || []);
  if (skillItems.length >= 8) score += 10;
  else if (skillItems.length >= 3) {
    score += 6;
    suggestions.push({ severity: 'low', text: 'Add a few more specific skills. Mirror wording from the job post.' });
  } else {
    suggestions.push({ severity: 'high', text: 'Group skills into categories (languages, tools, platforms).' });
  }

  const jobs = c.experience || [];
  if (jobs.length) score += 15;
  else suggestions.push({ severity: 'high', text: 'Add work experience. Internships and freelance work count.' });

  const bullets = jobs.flatMap((job) => job.bullets || []).map((line) => line.trim()).filter(Boolean);
  const quantified = bullets.filter((line) => /\d/.test(line));
  if (bullets.length >= 3 && quantified.length >= 2) score += 15;
  else if (quantified.length >= 1) {
    score += 8;
    suggestions.push({ severity: 'medium', text: 'Add a number to more bullets: time saved, revenue, users, or error rate.' });
  } else if (bullets.length) {
    score += 4;
    suggestions.push({ severity: 'high', text: 'None of your bullets contain a metric. Add at least one measurable result.' });
  } else if (jobs.length) {
    suggestions.push({ severity: 'high', text: 'Each role needs 2–4 bullets. A title alone is hard to parse as achievement.' });
  }

  const verbHits = bullets.filter((line) => {
    const first = line.replace(/^[^A-Za-z]+/, '').split(/\s+/)[0]?.toLowerCase() || '';
    return ACTION_VERBS.includes(first);
  });
  if (bullets.length && verbHits.length >= Math.ceil(bullets.length / 2)) score += 10;
  else if (bullets.length) {
    score += 4;
    suggestions.push({ severity: 'medium', text: 'Start bullets with a strong verb (Built, Reduced, Led) rather than “Responsible for”.' });
  }

  const plain = cvToPlainText(c);
  const count = words(plain).length;
  if (count >= 280 && count <= 900) score += 10;
  else if (count < 280) {
    score += 4;
    suggestions.push({ severity: 'medium', text: `The CV is short (${count} words). Aim for roughly one page of specifics, not adjectives.` });
  } else {
    score += 5;
    suggestions.push({ severity: 'medium', text: `The CV is long (${count} words). Most roles want one page, two only if you have 8+ years.` });
  }

  const weak = findWeakPhrases(plain);
  if (!weak.length) score += 5;
  else {
    score += 1;
    suggestions.push({ severity: 'low', text: `Replace vague wording: ${weak.slice(0, 3).join(', ')}.` });
  }

  if (p.linkedin || p.github || p.portfolio) score += 5;
  else suggestions.push({ severity: 'low', text: 'Add one professional profile link under your name.' });

  const missingCore = ['experience', 'education', 'skills'].filter((key) => {
    const value = c[key];
    return !value || (Array.isArray(value) && value.length === 0);
  });
  if (!missingCore.length && summary) score += 5;

  const order = { high: 0, medium: 1, low: 2 };
  suggestions.sort((a, b) => order[a.severity] - order[b.severity]);

  return {
    score: Math.max(0, Math.min(100, score)),
    wordCount: count,
    bulletCount: bullets.length,
    quantifiedCount: quantified.length,
    weakPhrases: weak,
    suggestions: suggestions.slice(0, 8),
  };
}
