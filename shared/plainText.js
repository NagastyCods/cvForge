/**
 * Flatten a CV into plain text for scoring and AI context.
 * No dependencies, so the browser and the server can both import it.
 */
export function cvToPlainText(content, max = 12000) {
  const c = content || {};
  const p = c.personal || {};
  const lines = [
    p.fullName, p.headline, p.email, p.phone, p.location,
    p.linkedin, p.github, p.portfolio, p.website,
    c.summary,
  ];
  for (const row of c.education || []) lines.push(row.institution, row.degree, row.location, row.gpa);
  for (const group of c.skills || []) lines.push(group.category, ...(group.items || []));
  for (const row of c.experience || []) lines.push(row.title, row.company, ...(row.bullets || []));
  for (const row of c.projects || []) lines.push(row.title, row.organization, ...(row.bullets || []));
  for (const row of c.certificates || []) lines.push(row.title, row.issuer, ...(row.bullets || []));
  for (const section of c.customSections || []) {
    lines.push(section.title);
    for (const row of section.entries || []) lines.push(row.title, row.subtitle, row.text, ...(row.bullets || []));
  }
  return lines.filter(Boolean).join('\n').slice(0, max);
}
