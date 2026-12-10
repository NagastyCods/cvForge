/**
 * Split-screen CV builder. The form edits one JSON document; every template
 * renders that same document, so switching skins does not drop fields.
 */
import { api, track } from './api.js';
import { toast } from './toast.js';
import { openModal } from './modal.js';
import { requireUser, bindLogout } from './shell.js';
import { renderCv } from '/shared/templates/render.js';
import { esc } from '/shared/templates/helpers.js';
import {
  FONT_OPTIONS, DATE_FORMATS, CUSTOM_SECTION_TYPES, completeness,
  blankEntry, blankCustomSection, uid, DEFAULT_SECTION_ORDER,
} from '/shared/schema.js';

bindLogout();
const user = await requireUser();
if (!user) throw new Error('redirect');

const params = new URLSearchParams(location.search);
let doc = null;
let step = 'personal';
let templates = [];
const undo = [];
const redo = [];
let pendingBefore = null;
let undoTimer = null;
let saveTimer = null;
let previewTimer = null;
let highlightWeak = true;

const STEPS = [
  ['personal', 'Personal'], ['summary', 'Summary'], ['education', 'Education'],
  ['skills', 'Skills'], ['experience', 'Experience'], ['projects', 'Projects'],
  ['certificates', 'Certificates'], ['extra', 'More'], ['design', 'Design'], ['assist', 'AI & ATS'],
];

const $ = (sel) => document.querySelector(sel);
const formRoot = $('#formRoot');
const sheet = $('#sheet');
const scale = $('#previewScale');

function dump() {
  return JSON.stringify({
    content: doc.content, theme: doc.theme, templateId: doc.templateId,
    sectionOrder: doc.sectionOrder, hiddenSections: doc.hiddenSections, title: doc.title,
  });
}
function applyDump(raw) {
  const next = JSON.parse(raw);
  Object.assign(doc, next);
}
function snapshotSoon() {
  if (pendingBefore == null) pendingBefore = dump();
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => {
    const after = dump();
    if (pendingBefore && pendingBefore !== after) {
      undo.push(pendingBefore);
      if (undo.length > 60) undo.shift();
      redo.length = 0;
    }
    pendingBefore = null;
  }, 450);
}
function restore(stack, other) {
  if (!stack.length) return;
  other.push(dump());
  applyDump(stack.pop());
  pendingBefore = null;
  dirty();
  render();
}

function dirty() {
  doc._dirty = true;
  $('#saveState').textContent = 'Unsaved';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 4000);
  clearTimeout(previewTimer);
  previewTimer = setTimeout(renderPreview, 120);
}

async function save() {
  if (!doc?._dirty) return;
  $('#saveState').textContent = 'Saving…';
  try {
    const { data } = await api(`/cvs/${doc.id}`, {
      method: 'PATCH',
      json: {
        title: doc.title,
        content: doc.content,
        theme: doc.theme,
        templateId: doc.templateId,
        sectionOrder: doc.sectionOrder,
        hiddenSections: doc.hiddenSections,
        baseUpdatedAt: doc.updatedAt,
      },
    });
    doc.updatedAt = data.updatedAt;
    doc.completeness = data.completeness;
    doc.entitled = data.entitled;
    doc.versions = data.versions;
    doc._dirty = false;
    $('#saveState').textContent = 'Saved ✓';
    paintMeter();
  } catch (err) {
    $('#saveState').textContent = 'Not saved';
    if (err.code === 'CONFLICT') toast('This CV changed in another tab. Reload before editing more.', 'error');
    else toast(err.message, 'error');
  }
}

function paintMeter() {
  const report = completeness(doc.content);
  $('#meterFill').style.width = `${report.score}%`;
  $('#meterLabel').textContent = `Your CV is ${report.score}% complete`;
  $('#tips').textContent = report.tips[0]?.text || 'Looking solid. Read it out loud once before you download.';
}

function supportsPhoto() {
  return Boolean(templates.find((item) => item.id === doc.templateId)?.supportsPhoto);
}

function renderPreview() {
  const photoSrc = doc.photoUrl || '';
  sheet.innerHTML = renderCv(doc, { photoSrc, highlightWeak });
  const wrap = sheet.querySelector('.sheet');
  if (!doc.entitled) {
    const mark = document.createElement('div');
    mark.className = 'watermark';
    mark.textContent = 'Preview — unlock to download';
    sheet.append(mark);
    document.body.classList.add('locked');
  } else {
    document.body.classList.remove('locked');
  }
  const available = scale.parentElement.clientWidth - 24;
  const width = wrap?.offsetWidth || 794;
  const factor = Math.min(1, available / width);
  scale.style.transform = `scale(${factor})`;
  scale.style.height = `${(wrap?.offsetHeight || 1100) * factor}px`;
}

function field(path, label, value, type = 'text') {
  const id = `f-${path.replace(/[.[\]]/g, '-')}`;
  if (type === 'textarea') {
    return `<label class="field" for="${id}"><span>${esc(label)}</span><textarea id="${id}" data-path="${esc(path)}">${esc(value || '')}</textarea></label>`;
  }
  if (type === 'checkbox') {
    return `<label class="field"><span><input id="${id}" data-path="${esc(path)}" type="checkbox" ${value ? 'checked' : ''}> ${esc(label)}</span></label>`;
  }
  return `<label class="field"><span>${esc(label)}</span><input id="${id}" data-path="${esc(path)}" type="${type}" value="${esc(value || '')}"></label>`;
}

function bulletsField(path, lines) {
  return `<label class="field"><span>Bullets, one per line</span><textarea data-path="${esc(path)}" data-kind="bullets">${esc((lines || []).join('\n'))}</textarea></label>`;
}

function cardChrome(section, index, title) {
  return `<header>
    <strong>${esc(title || 'Entry')}</strong>
    <span class="row-actions">
      <button type="button" class="handle" draggable="true" data-drag="${section}" data-index="${index}" aria-label="Drag to reorder"><i class="fa-solid fa-grip" aria-hidden="true"></i></button>
      <button type="button" class="btn ghost small" data-up="${section}" data-index="${index}"><i class="fa-solid fa-arrow-up" aria-hidden="true"></i>Up</button>
      <button type="button" class="btn ghost small" data-down="${section}" data-index="${index}"><i class="fa-solid fa-arrow-down" aria-hidden="true"></i>Down</button>
      <button type="button" class="btn ghost small" data-dup="${section}" data-index="${index}"><i class="fa-regular fa-copy" aria-hidden="true"></i>Duplicate</button>
      <button type="button" class="btn danger small" data-del="${section}" data-index="${index}"><i class="fa-solid fa-trash" aria-hidden="true"></i>Remove</button>
    </span>
  </header>`;
}

function renderPersonal() {
  const p = doc.content.personal;
  return `<h2>Personal info</h2>
    ${field('personal.fullName', 'Full name', p.fullName)}
    ${field('personal.headline', 'Headline', p.headline)}
    <div class="grid-2">
      ${field('personal.email', 'Email', p.email, 'email')}
      ${field('personal.phone', 'Mobile', p.phone)}
    </div>
    ${field('personal.location', 'Location', p.location)}
    ${field('personal.linkedin', 'LinkedIn URL', p.linkedin, 'url')}
    ${field('personal.github', 'GitHub URL', p.github, 'url')}
    ${field('personal.portfolio', 'Portfolio URL', p.portfolio, 'url')}
    ${field('personal.website', 'Website URL', p.website, 'url')}
    ${supportsPhoto() ? `<label class="field"><span>Photo (this template uses it)</span><input type="file" id="photoInput" accept="image/jpeg,image/png,image/webp"></label>` : '<p class="muted">The selected template does not show a photo. Switch to Modern or Creative if you want one.</p>'}`;
}

function renderSummary() {
  return `<h2>Summary</h2>
    ${field('summary', 'Professional summary', doc.content.summary, 'textarea')}
    <div class="row-actions">
      <label>Tone <select id="tone">${['Professional', 'Confident', 'Concise', 'Creative'].map((tone) => `<option>${tone}</option>`).join('')}</select></label>
      <button type="button" class="btn small" id="genSummary"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i>Generate</button>
      <button type="button" class="btn secondary small" id="regenSummary"><i class="fa-solid fa-shuffle" aria-hidden="true"></i>3 variations</button>
    </div>
    <div class="grid-2">
      ${field('personal.headline', 'Target role for the generator', doc.content.personal.headline)}
      <label class="field"><span>Years of experience</span><input id="years" type="text" inputmode="numeric" value="4"></label>
    </div>`;
}

function listSection(key, title, inner) {
  const rows = doc.content[key] || [];
  const cards = rows.map((row, index) => `<article class="entry-card" data-card="${key}" data-index="${index}">${cardChrome(key, index, row.title || row.institution || row.category || title)}${inner(row, index)}</article>`).join('');
  return `<h2>${esc(title)}</h2>${cards}<button type="button" class="btn secondary" data-add="${key}"><i class="fa-solid fa-plus" aria-hidden="true"></i>Add ${esc(title.toLowerCase())}</button>`;
}

function renderEducation() {
  return listSection('education', 'Education', (row, index) => `
    ${field(`education.${index}.institution`, 'Institution', row.institution)}
    <div class="grid-2">
      ${field(`education.${index}.location`, 'Location', row.location)}
      ${field(`education.${index}.degree`, 'Degree', row.degree)}
      ${field(`education.${index}.gpa`, 'GPA', row.gpa)}
      ${field(`education.${index}.start`, 'Start', row.start, 'month')}
      ${field(`education.${index}.end`, 'End', row.end, 'month')}
    </div>
    ${field(`education.${index}.current`, 'I am still here', row.current, 'checkbox')}
    ${field(`education.${index}.details`, 'Optional detail', row.details)}`);
}

function renderSkills() {
  const blocks = (doc.content.skills || []).map((group, index) => `
    <article class="entry-card" data-card="skills" data-index="${index}">
      ${cardChrome('skills', index, group.category || 'Skill group')}
      ${field(`skills.${index}.category`, 'Category', group.category)}
      <div class="tags">${(group.items || []).map((item, itemIndex) => `<button type="button" data-untag="${index}" data-item="${itemIndex}">${esc(item)} ×</button>`).join('')}
        <input data-tag="${index}" type="text" placeholder="Type a skill and press Enter" aria-label="Add skill">
      </div>
    </article>`).join('');
  return `<h2>Skills</h2><p class="muted">Categories stay bold in the Classic template. Press Enter to add a tag.</p>${blocks}<button type="button" class="btn secondary" data-add="skills"><i class="fa-solid fa-plus" aria-hidden="true"></i>Add category</button>`;
}

function roleCard(key, row, index) {
  const orgKey = key === 'projects' ? 'organization' : 'company';
  const orgLabel = key === 'projects' ? 'Organization' : 'Company';
  return `
    ${field(`${key}.${index}.title`, 'Title', row.title)}
    <div class="grid-2">
      ${field(`${key}.${index}.${orgKey}`, orgLabel, row[orgKey])}
      ${key === 'experience' ? field(`${key}.${index}.location`, 'Location', row.location || '') : ''}
      ${field(`${key}.${index}.link`, 'Link', row.link, 'url')}
      ${field(`${key}.${index}.linkLabel`, 'Link label', row.linkLabel)}
      ${field(`${key}.${index}.start`, 'Start', row.start, 'month')}
      ${field(`${key}.${index}.end`, 'End', row.end, 'month')}
    </div>
    ${field(`${key}.${index}.current`, 'Present', row.current, 'checkbox')}
    ${bulletsField(`${key}.${index}.bullets`, row.bullets)}
    <div class="row-actions">
      <button type="button" class="btn small" data-improve="${key}" data-index="${index}"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i>Improve bullets</button>
      <button type="button" class="btn secondary small" data-from-notes="${key}" data-index="${index}"><i class="fa-solid fa-list-check" aria-hidden="true"></i>Generate from notes</button>
    </div>`;
}

function renderExperience() {
  return listSection('experience', 'Work experience', (row, i) => roleCard('experience', row, i));
}
function renderProjects() {
  return listSection('projects', 'Projects', (row, i) => roleCard('projects', row, i));
}
function renderCertificates() {
  return listSection('certificates', 'Certificates', (row, index) => `
    ${field(`certificates.${index}.title`, 'Certificate', row.title)}
    <div class="grid-2">
      ${field(`certificates.${index}.issuer`, 'Issuer', row.issuer)}
      ${field(`certificates.${index}.date`, 'Date', row.date, 'month')}
      ${field(`certificates.${index}.link`, 'Link', row.link, 'url')}
      ${field(`certificates.${index}.linkLabel`, 'Link label', row.linkLabel)}
    </div>
    ${bulletsField(`certificates.${index}.bullets`, row.bullets)}`);
}

function renderExtra() {
  const blocks = (doc.content.customSections || []).map((section, sIndex) => `
    <article class="entry-card">
      <header><strong>${esc(section.title)}</strong>
        <button type="button" class="btn danger small" data-del-section="${sIndex}"><i class="fa-solid fa-trash" aria-hidden="true"></i>Remove section</button>
      </header>
      ${field(`customSections.${sIndex}.title`, 'Section title', section.title)}
      ${(section.entries || []).map((entry, eIndex) => `
        <div class="entry-card">
          ${field(`customSections.${sIndex}.entries.${eIndex}.title`, 'Title', entry.title)}
          ${field(`customSections.${sIndex}.entries.${eIndex}.subtitle`, 'Subtitle', entry.subtitle)}
          ${field(`customSections.${sIndex}.entries.${eIndex}.text`, 'Note', entry.text, 'textarea')}
          ${bulletsField(`customSections.${sIndex}.entries.${eIndex}.bullets`, entry.bullets)}
          <button type="button" class="btn danger small" data-del-entry="${sIndex}:${eIndex}"><i class="fa-solid fa-trash" aria-hidden="true"></i>Remove entry</button>
        </div>`).join('')}
      <button type="button" class="btn secondary small" data-add-entry="${sIndex}"><i class="fa-solid fa-plus" aria-hidden="true"></i>Add entry</button>
    </article>`).join('');
  const options = CUSTOM_SECTION_TYPES.map((type) => `<option value="${type.key}">${esc(type.title)}</option>`).join('');
  return `<h2>Optional sections</h2><p class="muted">Languages, awards, volunteering, publications, references — or a section of your own.</p>
    ${blocks}
    <label class="field"><span>Add a section</span><select id="customType">${options}</select></label>
    <button type="button" class="btn" id="addCustom"><i class="fa-solid fa-plus" aria-hidden="true"></i>Add section</button>`;
}

function renderDesign() {
  const order = doc.sectionOrder.length ? doc.sectionOrder : DEFAULT_SECTION_ORDER;
  const labels = {
    summary: 'Summary', education: 'Education', skills: 'Skills', experience: 'Experience',
    projects: 'Projects', certificates: 'Certificates',
  };
  for (const section of doc.content.customSections || []) labels[section.id] = section.title;
  const rows = order.map((id, index) => `
    <div class="row-actions">
      <span>${esc(labels[id] || id)}</span>
      <button type="button" class="btn ghost small" data-section-up="${index}"><i class="fa-solid fa-arrow-up" aria-hidden="true"></i>Up</button>
      <button type="button" class="btn ghost small" data-section-down="${index}"><i class="fa-solid fa-arrow-down" aria-hidden="true"></i>Down</button>
      <label><input type="checkbox" data-hide="${esc(id)}" ${doc.hiddenSections.includes(id) ? '' : 'checked'}> Show</label>
    </div>`).join('');
  const fonts = FONT_OPTIONS.map((font) => `<option value="${esc(font.id)}" ${doc.theme.font === font.id ? 'selected' : ''}>${esc(font.label)}</option>`).join('');
  const dates = DATE_FORMATS.map((fmt) => `<option ${doc.theme.dateFormat === fmt ? 'selected' : ''}>${fmt}</option>`).join('');
  const templateButtons = templates.map((item) => `<button type="button" class="btn ${doc.templateId === item.id ? '' : 'secondary'} small" data-template="${item.id}">${esc(item.name)}</button>`).join('');
  const versions = (doc.versions || []).slice(0, 8).map((version) => `<button type="button" class="btn ghost small" data-restore="${version.id}">${esc(new Date(version.savedAt).toLocaleString())}</button>`).join('') || '<p class="muted">Versions appear as you edit.</p>';
  return `<h2>Design</h2>
    <p class="muted">Switching templates keeps your text.</p>
    <div class="row-actions">${templateButtons}</div>
    <div class="grid-2">
      <label class="field"><span>Accent</span><input id="accent" type="color" value="${esc(doc.theme.accent || '#1f6b4a')}"></label>
      <label class="field"><span>Font</span><select id="font">${fonts}</select></label>
      <label class="field"><span>Font size (${doc.theme.fontSize} pt)</span><input id="fontSize" type="range" min="9" max="13" step="0.5" value="${doc.theme.fontSize}"></label>
      <label class="field"><span>Line spacing</span><input id="leading" type="range" min="1.05" max="1.7" step="0.01" value="${doc.theme.lineSpacing}"></label>
      <label class="field"><span>Margin (${doc.theme.margin} mm)</span><input id="margin" type="range" min="8" max="20" step="1" value="${doc.theme.margin}"></label>
      <label class="field"><span>Date format</span><select id="dateFormat">${dates}</select></label>
      <label class="field"><span>Page size</span><select id="pageSize"><option ${doc.theme.pageSize === 'A4' ? 'selected' : ''}>A4</option><option ${doc.theme.pageSize === 'Letter' ? 'selected' : ''}>Letter</option></select></label>
    </div>
    <label class="field"><span><input id="weakToggle" type="checkbox" ${highlightWeak ? 'checked' : ''}> Highlight weak phrases</span></label>
    <h3>Section order</h3>${rows}
    <h3>Recent versions</h3><div class="row-actions">${versions}</div>`;
}

function renderAssist() {
  return `<h2>AI & ATS</h2>
    <p class="muted" data-ai-meter>${user.ai.remaining} AI assists left today</p>
    <label class="field"><span>Job description</span><textarea id="jobText" placeholder="Paste a posting"></textarea></label>
    <div class="row-actions">
      <button type="button" class="btn small" id="tailorBtn"><i class="fa-solid fa-bullseye" aria-hidden="true"></i>Tailor</button>
      <button type="button" class="btn secondary small" id="atsBtn"><i class="fa-solid fa-chart-simple" aria-hidden="true"></i>ATS score</button>
      <button type="button" class="btn secondary small" id="proofBtn"><i class="fa-solid fa-spell-check" aria-hidden="true"></i>Proofread summary</button>
      <button type="button" class="btn secondary small" id="letterBtn"><i class="fa-regular fa-envelope" aria-hidden="true"></i>Cover letter</button>
    </div>
    <div id="assistOut"></div>
    <h3>Import</h3>
    <label class="field"><span>Existing CV (PDF or DOCX)</span><input type="file" id="importFile" accept=".pdf,.docx,application/pdf"></label>
    <label class="field"><span>Or paste LinkedIn / resume text</span><textarea id="importText"></textarea></label>
    <button type="button" class="btn secondary" id="importTextBtn"><i class="fa-solid fa-file-import" aria-hidden="true"></i>Parse pasted text</button>`;
}

const RENDERERS = {
  personal: renderPersonal, summary: renderSummary, education: renderEducation, skills: renderSkills,
  experience: renderExperience, projects: renderProjects, certificates: renderCertificates,
  extra: renderExtra, design: renderDesign, assist: renderAssist,
};

function renderSteps() {
  $('#stepNav').innerHTML = STEPS.map(([id, label]) => `<button type="button" data-step="${id}" ${id === step ? 'aria-current="step"' : ''}>${label}</button>`).join('');
}

function renderForm() {
  const scroll = formRoot.parentElement.scrollTop;
  formRoot.innerHTML = RENDERERS[step]();
  formRoot.parentElement.scrollTop = scroll;
}

function render() {
  renderSteps();
  renderForm();
  renderPreview();
  paintMeter();
  $('#titleInput').value = doc.title;
}

function setPath(path, value) {
  const parts = path.split('.');
  let cursor = path.startsWith('personal') || path.startsWith('summary') || path.split('.')[0] in doc.content ? doc.content : doc;
  if (path === 'summary') {
    doc.content.summary = value;
    return;
  }
  cursor = doc.content;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const key = /^\d+$/.test(parts[i]) ? Number(parts[i]) : parts[i];
    cursor = cursor[key];
  }
  const last = parts.at(-1);
  cursor[/^\d+$/.test(last) ? Number(last) : last] = value;
}

formRoot.addEventListener('input', (event) => {
  const target = event.target;
  if (target.dataset.path) {
    snapshotSoon();
    if (target.dataset.kind === 'bullets') setPath(target.dataset.path, target.value.split('\n').map((line) => line.trim()).filter(Boolean));
    else if (target.type === 'checkbox') setPath(target.dataset.path, target.checked);
    else setPath(target.dataset.path, target.value);
    dirty();
  }
});

formRoot.addEventListener('change', async (event) => {
  const target = event.target;
  if (target.id === 'photoInput' && target.files?.[0]) {
    const body = new FormData();
    body.append('photo', target.files[0]);
    try {
      const { data } = await api(`/cvs/${doc.id}/photo`, { method: 'POST', body });
      doc.photoUrl = `${data.photoUrl}?t=${Date.now()}`;
      renderPreview();
      toast('Photo added');
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  if (target.id === 'importFile' && target.files?.[0]) {
    const body = new FormData();
    body.append('file', target.files[0]);
    try {
      const { data } = await api('/cvs/import', { method: 'POST', body });
      reviewImport(data.content);
    } catch (err) {
      toast(err.message, 'error');
    }
  }
});

formRoot.addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.step) return;
  const add = button.dataset.add;
  if (add) {
    snapshotSoon();
    doc.content[add].push(blankEntry(add));
    dirty(); renderForm(); return;
  }
  if (button.dataset.del) {
    snapshotSoon();
    doc.content[button.dataset.del].splice(Number(button.dataset.index), 1);
    dirty(); renderForm(); return;
  }
  if (button.dataset.dup) {
    snapshotSoon();
    const copy = structuredClone(doc.content[button.dataset.dup][button.dataset.index]);
    copy.id = uid();
    doc.content[button.dataset.dup].splice(Number(button.dataset.index) + 1, 0, copy);
    dirty(); renderForm(); return;
  }
  if (button.dataset.up || button.dataset.down) {
    const key = button.dataset.up ? 'up' : 'down';
    const section = button.dataset[key];
    const index = Number(button.dataset.index);
    const next = key === 'up' ? index - 1 : index + 1;
    const list = doc.content[section];
    if (next < 0 || next >= list.length) return;
    snapshotSoon();
    [list[index], list[next]] = [list[next], list[index]];
    dirty(); renderForm(); return;
  }
  if (button.dataset.untag != null) {
    snapshotSoon();
    doc.content.skills[button.dataset.untag].items.splice(Number(button.dataset.item), 1);
    dirty(); renderForm(); return;
  }
  if (button.id === 'addCustom') {
    snapshotSoon();
    const section = blankCustomSection($('#customType').value);
    doc.content.customSections.push(section);
    doc.sectionOrder.push(section.id);
    dirty(); renderForm(); return;
  }
  if (button.dataset.delSection != null) {
    snapshotSoon();
    const [removed] = doc.content.customSections.splice(Number(button.dataset.delSection), 1);
    doc.sectionOrder = doc.sectionOrder.filter((id) => id !== removed?.id);
    dirty(); renderForm(); return;
  }
  if (button.dataset.addEntry != null) {
    snapshotSoon();
    doc.content.customSections[button.dataset.addEntry].entries.push(blankEntry('custom'));
    dirty(); renderForm(); return;
  }
  if (button.dataset.delEntry) {
    snapshotSoon();
    const [s, e] = button.dataset.delEntry.split(':').map(Number);
    doc.content.customSections[s].entries.splice(e, 1);
    dirty(); renderForm(); return;
  }
  if (button.dataset.template) {
    snapshotSoon();
    doc.templateId = button.dataset.template;
    track('template_pick', doc.templateId);
    dirty(); render(); return;
  }
  if (button.dataset.sectionUp || button.dataset.sectionDown) {
    const index = Number(button.dataset.sectionUp ?? button.dataset.sectionDown);
    const next = button.dataset.sectionUp != null ? index - 1 : index + 1;
    if (next < 0 || next >= doc.sectionOrder.length) return;
    snapshotSoon();
    const order = doc.sectionOrder;
    [order[index], order[next]] = [order[next], order[index]];
    dirty(); renderForm(); return;
  }
  if (button.dataset.restore) {
    try {
      const { data } = await api(`/cvs/${doc.id}/restore`, { method: 'POST', json: { versionId: button.dataset.restore } });
      adopt(data);
      toast('Version restored');
    } catch (err) {
      toast(err.message, 'error');
    }
    return;
  }
  if (button.dataset.improve || button.dataset.fromNotes) await aiBullets(button);
  if (button.id === 'genSummary') await aiSummary(1);
  if (button.id === 'regenSummary') await aiSummary(3);
  if (button.id === 'tailorBtn') await tailor();
  if (button.id === 'atsBtn') await ats();
  if (button.id === 'proofBtn') await proof();
  if (button.id === 'letterBtn') await letter();
  if (button.id === 'importTextBtn') {
    try {
      const { data } = await api('/cvs/import/text', { method: 'POST', json: { text: $('#importText').value } });
      reviewImport(data.content);
    } catch (err) {
      toast(err.message, 'error');
    }
  }
});

let dragFrom = null;
formRoot.addEventListener('dragstart', (event) => {
  const handle = event.target.closest('[data-drag]');
  if (!handle) return;
  dragFrom = { section: handle.dataset.drag, index: Number(handle.dataset.index) };
  event.dataTransfer.effectAllowed = 'move';
});
formRoot.addEventListener('dragover', (event) => {
  if (event.target.closest('[data-card]')) event.preventDefault();
});
formRoot.addEventListener('drop', (event) => {
  const card = event.target.closest('[data-card]');
  if (!card || !dragFrom || card.dataset.card !== dragFrom.section) return;
  event.preventDefault();
  const list = doc.content[dragFrom.section];
  const to = Number(card.dataset.index);
  if (to === dragFrom.index) return;
  snapshotSoon();
  const [item] = list.splice(dragFrom.index, 1);
  list.splice(to, 0, item);
  dragFrom = null;
  dirty();
  renderForm();
});

formRoot.addEventListener('keydown', (event) => {
  const input = event.target;
  if (event.key === 'Enter' && input.dataset.tag != null) {
    event.preventDefault();
    const value = input.value.trim();
    if (!value) return;
    snapshotSoon();
    doc.content.skills[input.dataset.tag].items.push(value);
    dirty();
    renderForm();
  }
});

formRoot.addEventListener('change', (event) => {
  const target = event.target;
  if (target.dataset.hide) {
    snapshotSoon();
    const id = target.dataset.hide;
    if (target.checked) doc.hiddenSections = doc.hiddenSections.filter((item) => item !== id);
    else if (!doc.hiddenSections.includes(id)) doc.hiddenSections.push(id);
    dirty();
    renderPreview();
  }
  const map = { accent: 'accent', font: 'font', fontSize: 'fontSize', leading: 'lineSpacing', margin: 'margin', dateFormat: 'dateFormat', pageSize: 'pageSize' };
  if (map[target.id]) {
    snapshotSoon();
    doc.theme[map[target.id]] = target.type === 'range' ? Number(target.value) : target.value;
    dirty();
    if (step === 'design') renderForm();
  }
  if (target.id === 'weakToggle') {
    highlightWeak = target.checked;
    renderPreview();
  }
});

async function aiSummary(variations) {
  try {
    const skills = (doc.content.skills || []).flatMap((group) => group.items).slice(0, 12).join(', ');
    const { data } = await api('/ai/summary', {
      method: 'POST',
      json: {
        cvId: doc.id,
        jobTitle: doc.content.personal.headline || 'Professional',
        years: $('#years')?.value || '',
        skills,
        tone: $('#tone')?.value || 'Professional',
        variations,
      },
    });
    chooseVariation(data.variations?.length ? data.variations : [data.text], (text) => {
      snapshotSoon();
      doc.content.summary = text;
      dirty();
      render();
    });
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function aiBullets(button) {
  const key = button.dataset.improve || button.dataset.fromNotes;
  const index = Number(button.dataset.index);
  const row = doc.content[key][index];
  try {
    if (button.dataset.improve) {
      const improved = [];
      for (const bullet of row.bullets || []) {
        const { data } = await api('/ai/improve-bullet', { method: 'POST', json: { cvId: doc.id, bullet, tone: 'Professional' } });
        improved.push(data.text);
      }
      if (!improved.length) return toast('Add a bullet first');
      snapshotSoon();
      row.bullets = improved;
    } else {
      const notes = window.prompt('Describe the role or project in a sentence or two.');
      if (!notes) return;
      const { data } = await api('/ai/generate-bullets', {
        method: 'POST',
        json: { cvId: doc.id, description: notes, role: row.title || '', tone: 'Professional' },
      });
      snapshotSoon();
      row.bullets = data.text.split('\n').map((line) => line.replace(/^[-•○]\s*/, '').trim()).filter(Boolean);
    }
    dirty();
    renderForm();
    toast('Bullets updated');
  } catch (err) {
    toast(err.message, 'error');
  }
}

function chooseVariation(options, apply) {
  if (options.length === 1) {
    apply(options[0]);
    return;
  }
  const html = options.map((text, index) => `<button type="button" class="btn secondary" data-pick="${index}" style="margin-bottom:8px;width:100%;text-align:left;border-radius:12px;white-space:normal">${esc(text)}</button>`).join('');
  openModal('Choose a variation', html, (root) => {
    root.querySelectorAll('[data-pick]').forEach((el) => {
      el.onclick = () => { apply(options[Number(el.dataset.pick)]); root.remove(); };
    });
  });
}

async function tailor() {
  try {
    const { data } = await api('/ai/tailor', { method: 'POST', json: { cvId: doc.id, jobDescription: $('#jobText').value, tone: 'Professional' } });
    const parsed = data.parsed || {};
    const out = $('#assistOut');
    out.innerHTML = `<h3>Match ${parsed.matchScore ?? '—'}%</h3><p>${esc((parsed.missing || []).slice(0, 8).join(', ') || 'No obvious gaps from the offline matcher.')}</p><button type="button" class="btn small" id="applySummary">Use suggested summary</button><pre style="white-space:pre-wrap">${esc(parsed.summary || data.text)}</pre>`;
    $('#applySummary')?.addEventListener('click', () => {
      if (!parsed.summary) return;
      snapshotSoon();
      doc.content.summary = parsed.summary;
      dirty();
      toast('Summary updated. Review it before you trust it.');
    });
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function ats() {
  try {
    const { data } = await api('/ai/ats-score', { method: 'POST', json: { cvId: doc.id } });
    const items = (data.suggestions || []).map((item) => `<li><strong>${esc(item.severity)}</strong> — ${esc(item.text)}</li>`).join('');
    $('#assistOut').innerHTML = `<h3>ATS score ${data.score}/100</h3><p>${esc(data.narrative || '')}</p><ul>${items}</ul>`;
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function proof() {
  try {
    const { data } = await api('/ai/proofread', { method: 'POST', json: { text: doc.content.summary || '' } });
    const issues = (data.parsed?.issues || []);
    $('#assistOut').innerHTML = issues.length
      ? `<ul>${issues.map((issue) => `<li>${esc(issue.excerpt || issue.type || '')}: ${esc(issue.suggestion || '')}</li>`).join('')}</ul>`
      : '<p>No obvious issues in the summary.</p>';
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function letter() {
  try {
    const { data } = await api('/ai/cover-letter', {
      method: 'POST',
      json: { cvId: doc.id, jobDescription: $('#jobText').value, company: '', role: doc.content.personal.headline || '', tone: 'Professional' },
    });
    $('#assistOut').innerHTML = `<h3>Cover letter</h3><textarea id="letterBox">${esc(data.text)}</textarea><button type="button" class="btn small" id="saveLetter">Save with this CV</button>`;
    $('#saveLetter').onclick = async () => {
      await api('/ai/cover-letter/save', { method: 'POST', json: { cvId: doc.id, content: $('#letterBox').value, role: doc.content.personal.headline || '' } });
      toast('Cover letter saved');
    };
  } catch (err) {
    toast(err.message, 'error');
  }
}

function reviewImport(content) {
  openModal('Use this imported CV?', '<p>Review it in the builder after you apply. You can undo.</p><button type="button" class="btn" id="applyImport">Replace current content</button>', (root, close) => {
    root.querySelector('#applyImport').onclick = () => {
      snapshotSoon();
      doc.content = content;
      dirty();
      render();
      close();
      toast('Imported. Check every line — parsers miss things.');
    };
  });
}

$('#stepNav').addEventListener('click', (event) => {
  const button = event.target.closest('[data-step]');
  if (!button) return;
  step = button.dataset.step;
  render();
});

$('#titleInput').addEventListener('input', (event) => {
  snapshotSoon();
  doc.title = event.target.value;
  dirty();
});
$('#undoBtn').onclick = () => restore(undo, redo);
$('#redoBtn').onclick = () => restore(redo, undo);
$('#saveBtn').onclick = save;

document.addEventListener('keydown', (event) => {
  const meta = event.metaKey || event.ctrlKey;
  if (meta && event.key.toLowerCase() === 's') { event.preventDefault(); save(); }
  if (meta && event.key.toLowerCase() === 'z' && !event.shiftKey) { event.preventDefault(); restore(undo, redo); }
  if (meta && (event.key.toLowerCase() === 'y' || (event.shiftKey && event.key.toLowerCase() === 'z'))) { event.preventDefault(); restore(redo, undo); }
  if (event.key === '?' && event.target.tagName !== 'INPUT' && event.target.tagName !== 'TEXTAREA') {
    openModal('Shortcuts', '<p>Ctrl+S save · Ctrl+Z undo · Ctrl+Y redo · ? this list</p><button type="button" class="btn secondary" data-close>Close</button>');
  }
});

$('#downloadBtn').onclick = async () => {
  if (!doc.entitled) {
    location.href = `/checkout?plan=single&cv=${doc.id}`;
    return;
  }
  openModal('Download', `<div class="row-actions"><button class="btn" data-format="pdf" type="button">PDF</button><button class="btn secondary" data-format="docx" type="button">DOCX</button></div>`, (root) => {
    root.querySelectorAll('[data-format]').forEach((button) => {
      button.onclick = async () => {
        try {
          const { data } = await api(`/download/${doc.id}`, { method: 'POST', json: { format: button.dataset.format } });
          track('download');
          location.href = data.url;
        } catch (err) {
          toast(err.message, 'error');
        }
      };
    });
  });
};

document.querySelectorAll('[data-pane]').forEach((button) => {
  button.addEventListener('click', () => {
    document.body.dataset.pane = button.dataset.pane;
    renderPreview();
  });
});
window.addEventListener('resize', () => renderPreview());
window.addEventListener('beforeunload', (event) => {
  if (doc?._dirty) { event.preventDefault(); event.returnValue = ''; }
});

function adopt(data) {
  doc = data;
  if (!doc.sectionOrder?.length) doc.sectionOrder = [...DEFAULT_SECTION_ORDER];
  doc.hiddenSections = doc.hiddenSections || [];
  doc._dirty = false;
}

async function boot() {
  const { data: templateData } = await api('/templates');
  templates = templateData;
  if (!params.get('id')) {
    const { data } = await api('/cvs', { method: 'POST', json: { fromSample: true, templateId: params.get('template') || 'classic' } });
    history.replaceState({}, '', `/builder?id=${data.id}`);
    adopt(data);
  } else {
    const { data } = await api(`/cvs/${params.get('id')}`);
    adopt(data);
  }
  render();
  if (!localStorage.getItem('cvforge-tour')) {
    const tour = document.createElement('div');
    tour.className = 'card tour';
    tour.innerHTML = '<p><strong>This is the real CV.</strong> Edit on the left. The page on the right updates as you type. A free CV keeps a watermark until you unlock the download.</p><button class="btn small" type="button">Got it</button>';
    tour.querySelector('button').onclick = () => { localStorage.setItem('cvforge-tour', '1'); tour.remove(); };
    document.body.append(tour);
  }
}

boot().catch((err) => toast(err.message, 'error'));
