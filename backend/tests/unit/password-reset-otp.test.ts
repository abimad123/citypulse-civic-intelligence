import { describe, expect, it } from 'vitest';
import { hasOtpAttemptsRemaining, hashOtp, isOtpExpired, OTP_MAX_ATTEMPTS, verifyOtp } from '../../src/modules/auth/password-reset-otp.js';

describe('password reset OTP helpers', () => {
  it('stores only a SHA-256 hash and verifies the matching code', () => {
    const hash = hashOtp('123456');
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toBe('123456');
    expect(verifyOtp('123456', hash)).toBe(true);
    expect(verifyOtp('654321', hash)).toBe(false);
  });

  it('treats the expiry instant and earlier times as expired', () => {
    const now = new Date('2026-12-06T00:10:00.000Z');
    expect(isOtpExpired(new Date(now.getTime() - 1), now)).toBe(true);
    expect(isOtpExpired(now, now)).toBe(true);
    expect(isOtpExpired(new Date(now.getTime() + 1), now)).toBe(false);
  });

  it('allows fewer than five attempts and blocks at the maximum', () => {
    expect(OTP_MAX_ATTEMPTS).toBe(5);
    expect(hasOtpAttemptsRemaining(0)).toBe(true);
    expect(hasOtpAttemptsRemaining(4)).toBe(true);
    expect(hasOtpAttemptsRemaining(5)).toBe(false);
  });
});
