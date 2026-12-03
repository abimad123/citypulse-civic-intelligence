import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { env } from '../../config/env.js';
import type { MediaKind } from '../../generated/prisma/enums.js';
import type { ComplaintMedia } from '../../generated/prisma/client.js';
import { storage } from '../../integrations/storage/index.js';
import { AppError } from '../../utils/errors.js';
import { hmacHex, safeEqualHex, sha256Hex } from '../../utils/crypto.js';
import { detectFileType } from './file-signature.js';

export interface PreparedFile {
  kind: MediaKind;
  buffer: Buffer;
  mimeType: string;
  ext: string;
  originalName: string | null;
  metadataStripped: boolean;
  checksumSha256: string;
}

/** Every media kind is an image except REPORT_AUDIO (so new photo kinds are images by default). */
const AUDIO_KINDS: MediaKind[] = ['REPORT_AUDIO'];

/**
 * Validates a file by magic number and size, decodes images with sharp (rejecting
 * corrupt/polyglot files), and re-encodes them, which drops EXIF/GPS metadata.
 */
export async function prepareFile(file: Express.Multer.File, kind: MediaKind): Promise<PreparedFile> {
  const detected = detectFileType(file.buffer);
  const wantsImage = !AUDIO_KINDS.includes(kind);
  if (!detected || (wantsImage ? detected.kind !== 'image' : detected.kind !== 'audio')) {
    throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', `Unsupported or mismatched file content for ${kind}`);
  }
  const limit = wantsImage ? env.MAX_IMAGE_BYTES : env.MAX_AUDIO_BYTES;
  if (file.size > limit) throw new AppError(413, 'PAYLOAD_TOO_LARGE', `File exceeds ${limit} bytes`);
  const originalName = file.originalname ? file.originalname.replace(/[^\w.\- ]/g, '_').slice(0, 120) : null;

  if (detected.kind === 'image') {
    let buffer: Buffer;
    try {
      const img = sharp(file.buffer, { failOn: 'error', limitInputPixels: 50_000_000 }).rotate();
      // sharp drops metadata by default on re-encode; .rotate() applies EXIF orientation first.
      buffer = env.STRIP_IMAGE_METADATA
        ? await img.toFormat(detected.ext === 'jpg' ? 'jpeg' : detected.ext).toBuffer()
        : file.buffer;
    } catch {
      throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Image could not be decoded');
    }
    return {
      kind,
      buffer,
      mimeType: detected.mime,
      ext: detected.ext,
      originalName,
      metadataStripped: env.STRIP_IMAGE_METADATA,
      checksumSha256: sha256Hex(buffer),
    };
  }
  return {
    kind,
    buffer: file.buffer,
    mimeType: detected.mime,
    ext: detected.ext,
    originalName,
    metadataStripped: false,
    checksumSha256: sha256Hex(file.buffer),
  };
}

export interface StoredFile extends PreparedFile {
  storageKey: string;
  storageProvider: string;
}

/** Writes prepared files; on any failure, removes the ones already written. */
export async function storeFiles(complaintId: string, files: PreparedFile[]): Promise<StoredFile[]> {
  const provider = storage();
  const stored: StoredFile[] = [];
  try {
    for (const f of files) {
      const storageKey = `complaints/${complaintId}/${f.kind.toLowerCase().replace(/_/g, '-')}-${randomUUID()}.${f.ext}`;
      await provider.put(storageKey, f.buffer, f.mimeType);
      stored.push({ ...f, storageKey, storageProvider: provider.name });
    }
    return stored;
  } catch (err) {
    await deleteStoredFiles(stored);
    throw err;
  }
}

export async function deleteStoredFiles(files: Pick<StoredFile, 'storageKey'>[]): Promise<void> {
  await Promise.allSettled(files.map((f) => storage().delete(f.storageKey)));
}

// ── Signed, expiring download URLs (so <img src> works without exposing static files) ──

export function signMediaUrl(mediaId: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + env.MEDIA_URL_TTL_SECONDS;
  const sig = hmacHex(env.MEDIA_URL_SECRET, `${mediaId}.${exp}`);
  return `/api/${env.API_VERSION}/media/${mediaId}/content?exp=${exp}&sig=${sig}`;
}

export function verifyMediaSignature(
  mediaId: string,
  exp: string | undefined,
  sig: string | undefined,
): boolean {
  if (!exp || !sig || !/^\d{1,12}$/.test(exp) || !/^[a-f0-9]{64}$/.test(sig)) return false;
  if (Number(exp) < Math.floor(Date.now() / 1000)) return false;
  return safeEqualHex(hmacHex(env.MEDIA_URL_SECRET, `${mediaId}.${exp}`), sig);
}

export function toMediaDto(m: ComplaintMedia) {
  return {
    id: m.id,
    kind: m.kind,
    mimeType: m.mimeType,
    sizeBytes: m.sizeBytes,
    checksumSha256: m.checksumSha256,
    metadataStripped: m.metadataStripped,
    workOrderId: m.workOrderId,
    uploadedById: m.uploadedById,
    createdAt: m.createdAt.toISOString(),
    url: signMediaUrl(m.id),
  };
}
