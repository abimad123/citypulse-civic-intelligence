import { env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';

export interface PasswordResetEmail {
  to: string;
  code: string;
  expiresInMinutes: number;
}

const emailContent = (code: string, expiresInMinutes: number) => ({
  subject: 'Your CityPulse password reset code',
  text: `Your CityPulse password reset code is ${code}. It expires in ${expiresInMinutes} minutes. If you did not request this, you can ignore this email.`,
  html: `<div style="font-family:Arial,sans-serif;color:#0f1b2a;max-width:520px;margin:0 auto"><h1 style="font-size:22px">Reset your CityPulse password</h1><p>Use this verification code to reset your password:</p><p style="font-size:32px;font-weight:700;letter-spacing:8px;color:#1f4fe0">${code}</p><p>This code expires in ${expiresInMinutes} minutes. If you did not request this, you can ignore this email.</p><p style="color:#5b6b7c;font-size:13px">CityPulse Civic Intelligence</p></div>`,
});

export async function sendPasswordResetEmail(input: PasswordResetEmail): Promise<void> {
  if (env.EMAIL_PROVIDER === 'console') {
    if (env.NODE_ENV === 'development') {
      logger.info({ to: input.to, otp: input.code }, 'Password reset verification code');
    }
    return;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [input.to],
      ...emailContent(input.code, input.expiresInMinutes),
    }),
  });
  if (!response.ok) {
    logger.error({ status: response.status }, 'Resend password reset email failed');
    throw new Error('Password reset email delivery failed');
  }
}
