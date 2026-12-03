import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import {
  createComplaintSchema,
  overrideTriageSchema,
} from '../../src/modules/complaints/complaint.schemas.js';
import { registerSchema } from '../../src/modules/auth/auth.schemas.js';
import { detectFileType } from '../../src/modules/media/file-signature.js';
import { signMediaUrl, verifyMediaSignature, prepareFile } from '../../src/modules/media/media.service.js';
import { LocalStorageProvider } from '../../src/integrations/storage/local.storage.js';
import { stableStringify } from '../../src/utils/crypto.js';

describe('request validation', () => {
  const valid = { description: 'Large pothole on the main road', lat: 30.9, lng: 75.85 };
  it('accepts frontend field names and labels, coerces multipart strings', () => {
    const r = createComplaintSchema.parse({
      ...valid,
      lat: '30.9',
      lng: '75.85',
      reportedCategory: 'Pothole',
      issueDuration: '1+ Week',
      openHazard: 'true',
    });
    expect(r).toMatchObject({
      latitude: 30.9,
      longitude: 75.85,
      reportedCategory: 'POTHOLE',
      issueDuration: 'OVER_A_WEEK',
      openHazard: true,
    });
  });
  it('rejects server-controlled fields (mass assignment)', () => {
    expect(createComplaintSchema.safeParse({ ...valid, priority: 'P1_CRITICAL' }).success).toBe(false);
    expect(createComplaintSchema.safeParse({ ...valid, stage: 'RESOLVED' }).success).toBe(false);
    expect(createComplaintSchema.safeParse({ ...valid, departmentId: 'x' }).success).toBe(false);
    expect(
      registerSchema.safeParse({ name: 'Asha', email: 'a@example.com', password: 'abcdefg1', role: 'ADMIN' })
        .success,
    ).toBe(false);
  });
  it('validates coordinates and required fields', () => {
    expect(createComplaintSchema.safeParse({ description: 'Large pothole on road' }).success).toBe(false);
    expect(createComplaintSchema.safeParse({ ...valid, lat: 91 }).success).toBe(false);
    expect(createComplaintSchema.safeParse({ ...valid, lat: 0, lng: 0 }).success).toBe(false);
    expect(createComplaintSchema.safeParse({ ...valid, description: 'short' }).success).toBe(false);
    expect(createComplaintSchema.safeParse({ ...valid, pincode: '012345' }).success).toBe(false);
  });
  it('override requires a reason and at least one change', () => {
    expect(overrideTriageSchema.safeParse({ priority: 'P1_CRITICAL' }).success).toBe(false);
    expect(overrideTriageSchema.safeParse({ reason: 'because it is urgent' }).success).toBe(false);
    expect(
      overrideTriageSchema.safeParse({ priority: 'P1 Critical', reason: 'because it is urgent' }).success,
    ).toBe(true);
  });
  it('stable stringify is key-order independent', () => {
    expect(stableStringify({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe(
      stableStringify({ a: [2, { c: 2, d: 1 }], b: 1 }),
    );
  });
});

describe('media security', () => {
  it('detects files by signature, not declared type', async () => {
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#000' } })
      .png()
      .toBuffer();
    expect(detectFileType(png)).toMatchObject({ mime: 'image/png' });
    expect(detectFileType(Buffer.from('<?php echo 1; ?>........'))).toBeNull();
  });
  it('rejects a non-image disguised as a photo', async () => {
    const fake = {
      buffer: Buffer.from('GIF89a-not-allowed-content'),
      size: 26,
      originalname: 'x.jpg',
    } as Express.Multer.File;
    await expect(prepareFile(fake, 'REPORT_PHOTO')).rejects.toMatchObject({ status: 415 });
  });
  it('rejects a corrupt image even when its signature is valid', async () => {
    // Valid PNG header followed by corrupt zlib/CRC data (an older demo fixture).
    const corrupt = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEklEQVR4nGNkYPjPgA0wMQwVAAA6SgEHkk+YQgAAAABJRU5ErkJggg==',
      'base64',
    );
    expect(detectFileType(corrupt)).toMatchObject({ mime: 'image/png' });
    await expect(
      prepareFile(
        { buffer: corrupt, size: corrupt.length, originalname: 'c.png' } as Express.Multer.File,
        'REPORT_PHOTO',
      ),
    ).rejects.toMatchObject({ status: 415 });
  });
  it('strips EXIF metadata from photos', async () => {
    const withExif = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#888' } })
      .jpeg()
      .withMetadata({ exif: { IFD0: { Copyright: 'secret-gps-owner' } } })
      .toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();
    const prepared = await prepareFile(
      { buffer: withExif, size: withExif.length, originalname: 'a.jpg' } as Express.Multer.File,
      'REPORT_PHOTO',
    );
    expect((await sharp(prepared.buffer).metadata()).exif).toBeUndefined();
    expect(prepared.metadataStripped).toBe(true);
    expect(prepared.checksumSha256).toMatch(/^[a-f0-9]{64}$/);
  });
  it('signed media URLs verify and reject tampering', () => {
    const url = new URL(signMediaUrl('11111111-1111-1111-1111-111111111111'), 'http://x');
    const exp = url.searchParams.get('exp')!;
    const sig = url.searchParams.get('sig')!;
    expect(verifyMediaSignature('11111111-1111-1111-1111-111111111111', exp, sig)).toBe(true);
    expect(verifyMediaSignature('22222222-2222-2222-2222-222222222222', exp, sig)).toBe(false);
    expect(verifyMediaSignature('11111111-1111-1111-1111-111111111111', String(Number(exp) + 1), sig)).toBe(
      false,
    );
    expect(verifyMediaSignature('11111111-1111-1111-1111-111111111111', '1', sig)).toBe(false);
  });
  it('local storage rejects path traversal keys', () => {
    const s = new LocalStorageProvider('/tmp/cp-storage-test');
    expect(() => s.resolve('../etc/passwd')).toThrow();
    expect(() => s.resolve('complaints/../../x.png')).toThrow();
    expect(s.resolve('complaints/abc/report-photo-1.png')).toContain('/tmp/cp-storage-test/complaints/abc');
  });
});
