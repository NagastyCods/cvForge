/**
 * CV photos are stored on the CV document so a serverless host with a
 * read-only disk can still serve them. Older local installs may still
 * have a file path in photoPath; those files are read until replaced.
 */
import fs from 'fs';

export const PHOTO_IN_DB = 'db';

export function hasPhoto(cv) {
  if (!cv) return false;
  if (cv.photoData && (cv.photoData.length || cv.photoData.byteLength)) return true;
  return Boolean(cv.photoPath);
}

export function readPhotoBuffer(cv) {
  if (!cv) return null;
  if (cv.photoData && (cv.photoData.length || cv.photoData.byteLength)) {
    return Buffer.isBuffer(cv.photoData) ? cv.photoData : Buffer.from(cv.photoData);
  }
  if (cv.photoPath && cv.photoPath !== PHOTO_IN_DB && fs.existsSync(cv.photoPath)) {
    return fs.readFileSync(cv.photoPath);
  }
  return null;
}

export function photoDataUri(cv) {
  const buf = readPhotoBuffer(cv);
  if (!buf) return '';
  const mime = cv.photoMime || 'image/jpeg';
  return `data:${mime};base64,${buf.toString('base64')}`;
}

export async function deletePhotoFile(cv) {
  if (!cv?.photoPath || cv.photoPath === PHOTO_IN_DB) return;
  await fs.promises.unlink(cv.photoPath).catch(() => {});
}
