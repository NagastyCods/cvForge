/**
 * CV CRUD, autosave with version snapshots, public slug, photo, and import.
 */
import QRCode from 'qrcode';
import { CV } from '../models/CV.js';
import { Template } from '../models/Template.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { paginate, pageMeta } from '../utils/paginate.js';
import { checkEntitlement, cvCreateLimit } from '../services/entitlement.js';
import { completeness, DEFAULT_SECTION_ORDER, defaultTheme } from '../../../shared/schema.js';
import { sampleContent } from '../../../shared/sampleCv.js';
import {
  sanitizeCvContent, sanitizeIdList, sanitizeTemplateId, sanitizeTheme,
} from '../../../shared/sanitizeCv.js';
import { extractUploadText, contentFromModelJson } from '../services/importCv.js';
import { refundAiCall, reserveAiCall, runAi } from '../services/ai/index.js';
import { validateAiInput } from '../services/ai/guard.js';
import { deletePhotoFile, hasPhoto, PHOTO_IN_DB, readPhotoBuffer } from '../services/photo.js';
import config from '../config/env.js';

const RESERVED_SLUGS = new Set(['admin', 'api', 'login', 'register', 'dashboard', 'builder', 'billing', 'checkout', 'account', 'cv', 'app', 'pricing']);

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function presentCv(cv, { full = false } = {}) {
  const base = {
    id: cv._id,
    title: cv.title,
    templateId: cv.templateId,
    theme: cv.theme,
    isPublic: cv.isPublic,
    slug: cv.slug || '',
    completeness: cv.completeness || 0,
    hasPhoto: hasPhoto(cv),
    photoUrl: hasPhoto(cv) ? `/api/v1/cvs/${cv._id}/photo` : '',
    updatedAt: cv.updatedAt,
    createdAt: cv.createdAt,
  };
  if (!full) return base;
  return {
    ...base,
    content: cv.content,
    sectionOrder: cv.sectionOrder,
    hiddenSections: cv.hiddenSections,
    coverLetter: cv.coverLetter || { content: '' },
    versions: (cv.versions || []).map((version) => ({
      id: version._id,
      label: version.label || '',
      savedAt: version.savedAt,
    })),
    entitled: undefined,
  };
}

async function ownCv(req, id, { withPhoto = false } = {}) {
  if (!/^[a-f0-9]{24}$/i.test(id || '')) throw new AppError('CV not found', 404, 'NOT_FOUND');
  let query = CV.findOne({ _id: id, user: req.user._id });
  if (withPhoto) query = query.select('+photoData');
  const cv = await query;
  if (!cv) throw new AppError('CV not found', 404, 'NOT_FOUND');
  return cv;
}

function allowedSectionIds(content) {
  const custom = (content.customSections || []).map((section) => section.id).filter(Boolean);
  return [...DEFAULT_SECTION_ORDER, ...custom];
}

function pushVersion(cv) {
  const last = cv.versions?.at(-1);
  if (last && Date.now() - new Date(last.savedAt).getTime() < 90 * 1000) return;
  cv.versions.push({
    content: cv.content,
    theme: cv.theme,
    templateId: cv.templateId,
    sectionOrder: cv.sectionOrder,
    hiddenSections: cv.hiddenSections,
    savedAt: new Date(),
  });
  if (cv.versions.length > 20) cv.versions.splice(0, cv.versions.length - 20);
}

export const listCvs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query);
  const filter = { user: req.user._id };
  const [rows, total] = await Promise.all([
    CV.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).select('-versions -content -coverLetter'),
    CV.countDocuments(filter),
  ]);
  const entitled = checkEntitlement(req.user, null);
  res.json({
    success: true,
    data: rows.map((cv) => ({
      ...presentCv(cv),
      entitled: entitled.ok || checkEntitlement(req.user, cv._id).ok,
    })),
    meta: pageMeta(page, limit, total),
  });
});

export const createCv = asyncHandler(async (req, res) => {
  const count = await CV.countDocuments({ user: req.user._id });
  const limit = cvCreateLimit(req.user);
  if (count >= limit) {
    throw new AppError(`Your plan allows ${limit} CVs. Upgrade or delete one to continue.`, 402, 'CV_LIMIT');
  }
  const fromSample = req.body.fromSample !== false && req.body.fromSample !== 'false';
  const content = sanitizeCvContent(req.body.content || (fromSample ? sampleContent() : {}));
  const templateId = sanitizeTemplateId(req.body.templateId || 'classic');
  const template = await Template.findOne({ key: templateId, enabled: true });
  if (!template && templateId !== 'classic') {
    throw new AppError('That template is not available', 400, 'TEMPLATE');
  }
  const order = sanitizeIdList(req.body.sectionOrder, allowedSectionIds(content));
  const cv = await CV.create({
    user: req.user._id,
    title: String(req.body.title || content.personal.fullName || 'Untitled CV').slice(0, 120),
    templateId,
    theme: sanitizeTheme(req.body.theme || defaultTheme()),
    content,
    sectionOrder: order.length ? order : [...DEFAULT_SECTION_ORDER, ...(content.customSections || []).map((s) => s.id)],
    hiddenSections: sanitizeIdList(req.body.hiddenSections, allowedSectionIds(content)),
    completeness: completeness(content).score,
  });
  res.status(201).json({
    success: true,
    data: { ...presentCv(cv, { full: true }), entitled: checkEntitlement(req.user, cv._id).ok },
  });
});

export const getCv = asyncHandler(async (req, res) => {
  const cv = await ownCv(req, req.params.id);
  res.json({
    success: true,
    data: { ...presentCv(cv, { full: true }), entitled: checkEntitlement(req.user, cv._id).ok },
  });
});

export const updateCv = asyncHandler(async (req, res) => {
  const cv = await ownCv(req, req.params.id);
  if (req.body.baseUpdatedAt && new Date(req.body.baseUpdatedAt).getTime() !== new Date(cv.updatedAt).getTime()) {
    throw new AppError('This CV was updated somewhere else. Reload to keep the latest copy.', 409, 'CONFLICT');
  }
  const nextContent = req.body.content ? sanitizeCvContent(req.body.content) : cv.content;
  const nextTemplateId = req.body.templateId
    ? sanitizeTemplateId(req.body.templateId)
    : cv.templateId;
  const nextTheme = req.body.theme
    ? sanitizeTheme({ ...cv.theme, ...req.body.theme })
    : cv.theme;
  const allowed = allowedSectionIds(nextContent);
  const nextSectionOrder = req.body.sectionOrder
    ? sanitizeIdList(req.body.sectionOrder, allowed)
    : cv.sectionOrder;
  const nextHiddenSections = req.body.hiddenSections
    ? sanitizeIdList(req.body.hiddenSections, allowed)
    : cv.hiddenSections;
  const changed = JSON.stringify(nextContent) !== JSON.stringify(cv.content)
    || nextTemplateId !== cv.templateId
    || JSON.stringify(nextTheme) !== JSON.stringify(cv.theme)
    || JSON.stringify(nextSectionOrder) !== JSON.stringify(cv.sectionOrder)
    || JSON.stringify(nextHiddenSections) !== JSON.stringify(cv.hiddenSections);
  if (changed) pushVersion(cv);

  if (req.body.templateId) {
    const templateId = nextTemplateId;
    const template = await Template.findOne({ key: templateId });
    if (template && template.enabled === false) throw new AppError('That template is disabled', 400, 'TEMPLATE');
    cv.templateId = templateId;
  }
  if (req.body.theme) cv.theme = nextTheme;
  if (req.body.title) cv.title = String(req.body.title).trim().slice(0, 120);
  cv.content = nextContent;
  if (req.body.sectionOrder) cv.sectionOrder = nextSectionOrder;
  if (req.body.hiddenSections) cv.hiddenSections = nextHiddenSections;
  cv.completeness = completeness(nextContent).score;
  await cv.save();
  res.json({
    success: true,
    data: { ...presentCv(cv, { full: true }), entitled: checkEntitlement(req.user, cv._id).ok },
  });
});

export const deleteCv = asyncHandler(async (req, res) => {
  const cv = await ownCv(req, req.params.id);
  await deletePhotoFile(cv);
  await cv.deleteOne();
  res.json({ success: true, data: { deleted: true } });
});

export const duplicateCv = asyncHandler(async (req, res) => {
  const count = await CV.countDocuments({ user: req.user._id });
  if (count >= cvCreateLimit(req.user)) {
    throw new AppError('CV limit reached', 402, 'CV_LIMIT');
  }
  const cv = await ownCv(req, req.params.id, { withPhoto: true });
  const photo = readPhotoBuffer(cv);
  const copy = await CV.create({
    user: req.user._id,
    title: `Copy of ${cv.title}`.slice(0, 120),
    templateId: cv.templateId,
    theme: cv.theme,
    content: cv.content,
    sectionOrder: cv.sectionOrder,
    hiddenSections: cv.hiddenSections,
    completeness: cv.completeness,
    isPublic: false,
    photoData: photo || undefined,
    photoMime: photo ? (cv.photoMime || 'image/jpeg') : '',
    photoPath: photo ? PHOTO_IN_DB : '',
  });
  res.status(201).json({ success: true, data: presentCv(copy, { full: true }) });
});

export const listVersions = asyncHandler(async (req, res) => {
  const cv = await ownCv(req, req.params.id);
  res.json({
    success: true,
    data: (cv.versions || []).map((version) => ({
      id: version._id, label: version.label || '', savedAt: version.savedAt,
    })).reverse(),
  });
});

export const restoreVersion = asyncHandler(async (req, res) => {
  const cv = await ownCv(req, req.params.id);
  const version = cv.versions.id(req.body.versionId);
  if (!version) throw new AppError('Version not found', 404, 'NOT_FOUND');
  pushVersion(cv);
  cv.content = version.content;
  cv.theme = version.theme;
  cv.templateId = version.templateId;
  cv.sectionOrder = version.sectionOrder;
  cv.hiddenSections = version.hiddenSections;
  cv.completeness = completeness(cv.content).score;
  await cv.save();
  res.json({ success: true, data: presentCv(cv, { full: true }) });
});

export const setShare = asyncHandler(async (req, res) => {
  const cv = await ownCv(req, req.params.id);
  const isPublic = Boolean(req.body.isPublic);
  let slug = slugify(req.body.slug || cv.slug || cv.content?.personal?.fullName || cv.title);
  if (isPublic) {
    if (!slug || slug.length < 3) slug = `cv-${String(cv._id).slice(-6)}`;
    if (RESERVED_SLUGS.has(slug)) throw new AppError('Choose a different link', 422, 'VALIDATION');
    const taken = await CV.findOne({ slug, _id: { $ne: cv._id } });
    if (taken) throw new AppError('That link is taken', 409, 'CONFLICT');
    cv.slug = slug;
  }
  cv.isPublic = isPublic;
  await cv.save();
  res.json({
    success: true,
    data: {
      isPublic: cv.isPublic,
      slug: cv.slug || '',
      url: cv.isPublic ? `${config.appUrl}/cv/${cv.slug}` : '',
    },
  });
});

export const qrCode = asyncHandler(async (req, res) => {
  const cv = await ownCv(req, req.params.id);
  if (!cv.isPublic || !cv.slug) throw new AppError('Turn on the public link first', 400, 'SHARE');
  const dataUrl = await QRCode.toDataURL(`${config.appUrl}/cv/${cv.slug}`, { margin: 1, width: 280 });
  res.json({ success: true, data: { dataUrl, url: `${config.appUrl}/cv/${cv.slug}` } });
});

export const uploadPhoto = asyncHandler(async (req, res) => {
  const cv = await ownCv(req, req.params.id);
  if (!req.file) throw new AppError('Choose an image', 422, 'VALIDATION');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(req.file.mimetype)) {
    throw new AppError('Upload a JPG, PNG, or WebP under 2MB', 422, 'VALIDATION');
  }
  await deletePhotoFile(cv);
  cv.photoData = req.file.buffer;
  cv.photoMime = req.file.mimetype;
  cv.photoPath = PHOTO_IN_DB;
  await cv.save();
  res.json({ success: true, data: { photoUrl: `/api/v1/cvs/${cv._id}/photo` } });
});

export const deletePhoto = asyncHandler(async (req, res) => {
  const cv = await ownCv(req, req.params.id);
  await deletePhotoFile(cv);
  cv.photoData = null;
  cv.photoPath = '';
  cv.photoMime = '';
  await cv.save();
  res.json({ success: true, data: { photoUrl: '' } });
});

export const readPhoto = asyncHandler(async (req, res) => {
  const cv = await ownCv(req, req.params.id, { withPhoto: true });
  const buf = readPhotoBuffer(cv);
  if (!buf) throw new AppError('No photo', 404, 'NOT_FOUND');
  res.setHeader('Content-Type', cv.photoMime || 'image/jpeg');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.send(buf);
});

export const importUpload = asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError('Upload a PDF or DOCX', 422, 'VALIDATION');
  const text = await extractUploadText(req.file);
  if (!text.trim()) throw new AppError('No text found in that file', 422, 'PARSE');
  const check = validateAiInput('parse', { text });
  if (!check.ok) throw new AppError(check.errors.join(' '), 422, 'VALIDATION');
  await reserveAiCall(req.user);
  let result;
  try {
    result = await runAi({ action: 'parse', value: check.value, userId: req.user._id });
  } catch (err) {
    await refundAiCall(req.user._id);
    throw err;
  }
  const content = contentFromModelJson(result.text);
  res.json({ success: true, data: { content, provider: result.provider } });
});

export const importText = asyncHandler(async (req, res) => {
  const check = validateAiInput('parse', { text: req.body.text || '' });
  if (!check.ok) throw new AppError(check.errors.join(' '), 422, 'VALIDATION');
  await reserveAiCall(req.user);
  let result;
  try {
    result = await runAi({ action: 'parse', value: check.value, userId: req.user._id });
  } catch (err) {
    await refundAiCall(req.user._id);
    throw err;
  }
  const content = contentFromModelJson(result.text);
  res.json({ success: true, data: { content, provider: result.provider } });
});
