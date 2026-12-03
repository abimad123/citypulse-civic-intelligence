/** Magic-number detection: the declared MIME type is never trusted on its own. */
export type DetectedType =
  | { kind: 'image'; mime: 'image/jpeg' | 'image/png' | 'image/webp'; ext: 'jpg' | 'png' | 'webp' }
  | {
      kind: 'audio';
      mime: 'audio/webm' | 'audio/ogg' | 'audio/mpeg' | 'audio/wav' | 'audio/mp4';
      ext: 'webm' | 'ogg' | 'mp3' | 'wav' | 'm4a';
    };

const ascii = (b: Buffer, start: number, end: number) => b.subarray(start, end).toString('latin1');

export function detectFileType(b: Buffer): DetectedType | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
    return { kind: 'image', mime: 'image/jpeg', ext: 'jpg' };
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return { kind: 'image', mime: 'image/png', ext: 'png' };
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP')
    return { kind: 'image', mime: 'image/webp', ext: 'webp' };
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3)
    return { kind: 'audio', mime: 'audio/webm', ext: 'webm' };
  if (ascii(b, 0, 4) === 'OggS') return { kind: 'audio', mime: 'audio/ogg', ext: 'ogg' };
  if (ascii(b, 0, 3) === 'ID3' || (b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0))
    return { kind: 'audio', mime: 'audio/mpeg', ext: 'mp3' };
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WAVE')
    return { kind: 'audio', mime: 'audio/wav', ext: 'wav' };
  if (ascii(b, 4, 8) === 'ftyp' && /^(M4A |isom|mp42|M4B )$/.test(ascii(b, 8, 12)))
    return { kind: 'audio', mime: 'audio/mp4', ext: 'm4a' };
  return null;
}
