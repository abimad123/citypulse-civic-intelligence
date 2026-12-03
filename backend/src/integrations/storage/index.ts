import { env } from '../../config/env.js';
import { LocalStorageProvider } from './local.storage.js';
import type { StorageProvider } from './storage.types.js';

// Hosted providers (Cloudinary / Supabase Storage) are deferred: see docs/deployment.md.
let current: StorageProvider = new LocalStorageProvider(env.LOCAL_UPLOAD_DIR);
export const storage = (): StorageProvider => current;
export const setStorage = (p: StorageProvider): void => {
  current = p;
};
export type { StorageProvider } from './storage.types.js';
