import { describe, expect, it } from 'vitest';
import { AppError } from '../../src/utils/errors.js';
import { parseRegisterInitiate, registerInitiateSchema } from '../../src/modules/auth/auth.schemas.js';
import { hashOtp, verifyOtp } from '../../src/modules/auth/password-reset-otp.js';

const validRegistration = {
  fullName: 'Asha Verma',
  email: ' Asha@Example.com ',
  password: 'Password1',
  phone: '9876543210',
  pincode: '141002',
  dpdpConsent: true as const,
};

describe('citizen registration OTP validation', () => {
  it('rejects missing or false DPDP consent with a dedicated error', () => {
    for (const dpdpConsent of [false, undefined]) {
      try {
        parseRegisterInitiate({ ...validRegistration, dpdpConsent });
        throw new Error('Expected consent rejection');
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).code).toBe('DPDP_CONSENT_REQUIRED');
      }
    }
  });

  it('normalizes valid Indian phone numbers to +91 and validates six-digit pincodes', () => {
    const parsed = parseRegisterInitiate(validRegistration);
    expect(parsed.email).toBe('asha@example.com');
    expect(parsed.phone).toBe('+919876543210');
    expect(parsed.pincode).toBe('141002');
    expect(registerInitiateSchema.safeParse({ ...validRegistration, phone: '5876543210' }).success).toBe(false);
    expect(registerInitiateSchema.safeParse({ ...validRegistration, pincode: '041002' }).success).toBe(false);
    expect(registerInitiateSchema.safeParse({ ...validRegistration, pincode: '14102' }).success).toBe(false);
  });

  it('verifies the hashed six-digit OTP without storing the raw code', () => {
    const hash = hashOtp('123456');
    expect(verifyOtp('123456', hash)).toBe(true);
    expect(verifyOtp('123457', hash)).toBe(false);
    expect(hash).not.toContain('123456');
  });
});
