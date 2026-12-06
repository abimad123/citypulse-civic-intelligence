import { Readable } from 'node:stream';
import type { StorageProvider } from './storage.types.js';

/** Private Supabase bucket accessed with the server-only service role key. */
export class SupabaseStorageProvider implements StorageProvider {
  readonly name = 'supabase';
  private readonly baseUrl: string;

  constructor(url: string, private readonly serviceRoleKey: string, private readonly bucket: string) {
    this.baseUrl = `${url.replace(/\/$/, '')}/storage/v1/object`;
  }

  private objectUrl(key: string): string {
    if (!/^[a-z0-9-]+(\/[a-z0-9-]+)*\.[a-z0-9]{2,5}$/.test(key)) {
      throw new Error('Invalid storage key');
    }
    return `${this.baseUrl}/${encodeURIComponent(this.bucket)}/${key.split('/').map(encodeURIComponent).join('/')}`;
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return { apikey: this.serviceRoleKey, Authorization: `Bearer ${this.serviceRoleKey}`, ...extra };
  }

  async put(key: string, data: Buffer, mimeType: string): Promise<void> {
    const response = await fetch(this.objectUrl(key), {
      method: 'POST',
      headers: this.headers({ 'Content-Type': mimeType, 'x-upsert': 'false' }),
      body: new Uint8Array(data),
    });
    if (!response.ok) throw new Error(`Supabase object upload failed (${response.status})`);
  }

  async getStream(key: string): Promise<Readable> {
    const response = await fetch(this.objectUrl(key), { headers: this.headers() });
    if (!response.ok || !response.body) throw new Error(`Supabase object read failed (${response.status})`);
    return Readable.fromWeb(response.body as import('node:stream/web').ReadableStream);
  }

  async delete(key: string): Promise<void> {
    const response = await fetch(this.objectUrl(key), { method: 'DELETE', headers: this.headers() });
    if (!response.ok && response.status !== 404) throw new Error(`Supabase object delete failed (${response.status})`);
  }
}
