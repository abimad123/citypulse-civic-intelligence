import { env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';
import { AppError } from '../../utils/errors.js';

export interface PasswordResetEmail {
  to: string;
  code: string;
  expiresInMinutes: number;
}

type OtpPurpose = 'password-reset' | 'registration';

const emailContent = (code: string, expiresInMinutes: number, purpose: OtpPurpose) => {
  const registration = purpose === 'registration';
  const subject = registration ? 'Verify your CityPulse email' : 'Your CityPulse password reset code';
  const action = registration ? 'verify your email and finish creating your account' : 'reset your password';
  const heading = registration ? 'Verify your CityPulse email' : 'Reset your CityPulse password';
  return {
    subject,
    text: `Your CityPulse verification code is ${code}. Use it to ${action}. It expires in ${expiresInMinutes} minutes. If you did not request this, you can ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;color:#0f1b2a;max-width:520px;margin:0 auto"><h1 style="font-size:22px">${heading}</h1><p>Use this verification code to ${action}:</p><p style="font-size:32px;font-weight:700;letter-spacing:8px;color:#1f4fe0">${code}</p><p>This code expires in ${expiresInMinutes} minutes. If you did not request this, you can ignore this email.</p><p style="color:#5b6b7c;font-size:13px">CityPulse Civic Intelligence</p></div>`,
  };
};

export async function sendOtpEmail(input: PasswordResetEmail, purpose: OtpPurpose): Promise<void> {
  if (env.EMAIL_PROVIDER === 'console') {
    logger.info({ provider: 'console', recipient: input.to, otp: input.code, purpose }, 'CityPulse verification code');
    return;
  }

  let response: Response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [input.to],
        ...emailContent(input.code, input.expiresInMinutes, purpose),
      }),
    });
  } catch (err) {
    const detail = err instanceof Error ? { error: err.message, errorType: err.name } : { error: 'Unknown transport error' };
    logger.error({ provider: 'resend', recipient: input.to, purpose, ...detail }, 'Resend verification email request failed');
    if (logDevelopmentFallback(input, purpose)) return;
    throw err;
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null) as { name?: unknown; message?: unknown; code?: unknown } | null;
    const detail = {
      provider: 'resend',
      recipient: input.to,
      purpose,
      status: response.status,
      errorType: typeof body?.name === 'string' ? body.name : undefined,
      errorCode: typeof body?.code === 'string' ? body.code : undefined,
      error: typeof body?.message === 'string' ? body.message : 'Resend returned a non-success response',
    };
    logger.error(detail, 'Resend rejected verification email');
    if (logDevelopmentFallback(input, purpose)) return;
    throw new Error('Verification email delivery failed');
  }
}

/** Keep local sign-up usable when Resend is unavailable; never bypass delivery in production. */
function logDevelopmentFallback(input: PasswordResetEmail, purpose: OtpPurpose): boolean {
  if (env.NODE_ENV !== 'development') return false;
  logger.warn({ provider: 'resend', fallback: 'console', recipient: input.to, purpose }, 'Resend unavailable; using the development console OTP');
  logger.info({ provider: 'console', recipient: input.to, otp: input.code, purpose }, 'CityPulse verification code');
  return true;
}

export async function sendPasswordResetEmail(input: PasswordResetEmail): Promise<void> {
  return sendOtpEmail(input, 'password-reset');
}

export interface ContactInquiry {
  name: string; email: string; topic: string; ticketId?: string; message: string;
}

export async function sendContactInquiry(input: ContactInquiry): Promise<void> {
  const subject = `CityPulse contact inquiry: ${input.topic}`;
  const ticket = input.ticketId ? `\nTicket ID: ${input.ticketId}` : '';
  const text = `Name: ${input.name}\nEmail: ${input.email}\nTopic: ${input.topic}${ticket}\n\n${input.message}`;
  const html = `<div style="font-family:Arial,sans-serif;color:#0f1b2a;max-width:600px;margin:0 auto"><h1>CityPulse contact inquiry</h1><p><b>Name:</b> ${escapeHtml(input.name)}</p><p><b>Email:</b> ${escapeHtml(input.email)}</p><p><b>Topic:</b> ${escapeHtml(input.topic)}</p>${input.ticketId ? `<p><b>Ticket ID:</b> ${escapeHtml(input.ticketId)}</p>` : ''}<p style="white-space:pre-wrap">${escapeHtml(input.message)}</p></div>`;
  if (env.EMAIL_PROVIDER === 'console') {
    if (env.NODE_ENV === 'development') logger.info({ contactInquiry: { ...input, email: '[REDACTED]' } }, 'CityPulse contact inquiry (delivery disabled)');
    return;
  }
  if (!env.CONTACT_EMAIL) throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Contact form is temporarily unavailable. Please try again later.');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [env.CONTACT_EMAIL], reply_to: input.email, subject, text, html }),
  });
  if (!response.ok) {
    logger.error({ status: response.status }, 'Resend contact inquiry delivery failed');
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Your message could not be sent right now. Please try again later.');
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
}
