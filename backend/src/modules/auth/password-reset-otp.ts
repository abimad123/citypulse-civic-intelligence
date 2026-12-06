import { createHash, timingSafeEqual } from 'node:crypto';

export const OTP_MAX_ATTEMPTS = 5;

export function hashOtp(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

export function verifyOtp(code: string, codeHash: string): boolean {
  const candidate = Buffer.from(hashOtp(code), 'hex');
  const stored = Buffer.from(codeHash, 'hex');
  return candidate.length === stored.length && timingSafeEqual(candidate, stored);
}

export function isOtpExpired(expiresAt: Date, now = new Date()): boolean {
  return expiresAt.getTime() <= now.getTime();
}

export function hasOtpAttemptsRemaining(attempts: number): boolean {
  return attempts < OTP_MAX_ATTEMPTS;
}

/** State to persist for a failed guess; the fifth failure consumes the OTP immediately. */
export function nextOtpFailure(attempts: number): { attempts: number; exhausted: boolean } {
  const next = attempts + 1;
  return { attempts: next, exhausted: next >= OTP_MAX_ATTEMPTS };
}
