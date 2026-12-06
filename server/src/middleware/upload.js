/**
 * Upload limits. Photos and CV imports stay in memory. Photos are then
 * saved on the CV document, because a Vercel function has no durable disk.
 */
import multer from 'multer';

export const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
});

export const fileUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});
