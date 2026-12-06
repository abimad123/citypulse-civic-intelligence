import { env } from '../../config/env.js';
import { LocalStorageProvider } from './local.storage.js';
import { SupabaseStorageProvider } from './supabase.storage.js';
import type { StorageProvider } from './storage.types.js';

let current: StorageProvider = env.STORAGE_PROVIDER === 'supabase'
  ? new SupabaseStorageProvider(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, env.SUPABASE_STORAGE_BUCKET)
  : new LocalStorageProvider(env.LOCAL_UPLOAD_DIR);
export const storage = (): StorageProvider => current;
export const setStorage = (p: StorageProvider): void => {
  current = p;
};
export type { StorageProvider } from './storage.types.js';
