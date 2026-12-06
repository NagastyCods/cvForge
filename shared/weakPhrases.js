/**
 * Phrases that read as vague on a CV. Shared so the preview highlighter
 * and the ATS review flag the same wording.
 */
export const WEAK_PHRASES = [
  'responsible for',
  'duties included',
  'helped with',
  'helped to',
  'worked on',
  'worked with',
  'assisted with',
  'assisted in',
  'participated in',
  'was involved',
  'various tasks',
  'various duties',
  'a lot of',
  'some of the',
  'etc.',
  'stuff',
  'things',
  'hard worker',
  'team player',
  'go-getter',
  'synergy',
  'leveraged',
  'utilize',
  'utilized',
];

export const WEAK_OPENERS = [
  'responsible for',
  'helped',
  'worked',
  'assisted',
  'participated',
  'duties',
];

const MISSPELLINGS = {
  seperate: 'separate',
  definately: 'definitely',
  experiance: 'experience',
  managment: 'management',
  recieve: 'receive',
  occured: 'occurred',
  sucess: 'success',
  enviroment: 'environment',
  acheive: 'achieve',
  commited: 'committed',
  independant: 'independent',
  publically: 'publicly',
  teh: 'the',
  taht: 'that',
};

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Wrap weak phrases in already-escaped HTML. */
export function markWeakHtml(escaped) {
  let out = String(escaped ?? '');
  for (const phrase of WEAK_PHRASES) {
    const re = new RegExp(`(${escapeRegExp(phrase)})`, 'ig');
    out = out.replace(re, '<mark class="weak">$1</mark>');
  }
  return out;
}

export function findWeakPhrases(text) {
  const source = String(text || '');
  const lower = source.toLowerCase();
  const found = [];
  for (const phrase of WEAK_PHRASES) {
    if (lower.includes(phrase)) found.push(phrase);
  }
  return found;
}

/** Lightweight proofread used when no language model is configured. */
export function localProofread(text) {
  const source = String(text || '');
  const issues = [];
  if (/\s{2,}/.test(source)) {
    issues.push({ type: 'spacing', excerpt: 'double space', suggestion: 'Use a single space.' });
  }
  const repeated = source.match(/\b([A-Za-z]+)\s+\1\b/i);
  if (repeated) {
    issues.push({ type: 'repeat', excerpt: repeated[0], suggestion: `Remove the repeated “${repeated[1]}”.` });
  }
  const words = source.split(/[^A-Za-z']+/);
  for (const word of words) {
    const fix = MISSPELLINGS[word.toLowerCase()];
    if (fix) issues.push({ type: 'spelling', excerpt: word, suggestion: fix });
  }
  for (const phrase of findWeakPhrases(source)) {
    issues.push({
      type: 'weak',
      excerpt: phrase,
      suggestion: 'Replace with a specific action verb and a result.',
    });
  }
  return issues.slice(0, 30);
}
