import multer from 'multer';
import { env } from '../../config/env.js';

// Memory storage: files are inspected (signature, decode, re-encode) before anything is persisted.
export const uploadFiles = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Math.max(env.MAX_IMAGE_BYTES, env.MAX_AUDIO_BYTES),
    files: env.MAX_FILES_PER_REQUEST + 1,
    fields: 40,
    fieldSize: 16 * 1024,
    parts: 60,
  },
}).fields([
  { name: 'photos', maxCount: env.MAX_FILES_PER_REQUEST },
  { name: 'audio', maxCount: 1 },
  { name: 'evidence', maxCount: env.MAX_FILES_PER_REQUEST },
]);

export type UploadedFiles = Partial<Record<'photos' | 'audio' | 'evidence', Express.Multer.File[]>>;
