import nodemailer from 'nodemailer';
import { adminDb, admin } from '@/lib/firebase/admin';

export type EmailProviderName = 'resend' | 'gmail' | 'none';

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface SendEmailResult {
  success: boolean;
  provider: EmailProviderName;
  messageId: string | null;
  attempts: number;
  errorMessage: string | null;
  skipped?: boolean;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmailAddress(email: string | null | undefined): email is string {
  if (!email || typeof email !== 'string') return false;
  const trimmed = email.trim();
  if (trimmed.length > 254) return false;
  return EMAIL_REGEX.test(trimmed);
}

export function getActiveEmailProvider(): EmailProviderName {
  if (process.env.RESEND_API_KEY) return 'resend';
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) return 'gmail';
  return 'none';
}

function getFromAddress(provider: EmailProviderName): string {
  if (process.env.EMAIL_FROM) return process.env.EMAIL_FROM;
  if (provider === 'gmail' && process.env.GMAIL_USER) {
    return `MSDev <${process.env.GMAIL_USER}>`;
  }
  return 'MSDev <notifications@msdev.local>';
}

function isRetryableError(error: unknown, statusCode?: number): boolean {
  if (statusCode === 429 || (statusCode !== undefined && statusCode >= 500)) {
    return true;
  }
  const msg = String((error as { message?: string })?.message || '').toLowerCase();
  const code = String((error as { code?: string })?.code || '').toUpperCase();
  const transientCodes = new Set(['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'EAI_AGAIN', 'ESOCKET']);
  if (transientCodes.has(code)) return true;
  if (msg.includes('timeout') || msg.includes('rate limit') || msg.includes('temporarily')) {
    return true;
  }
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function sendViaResend(input: SendEmailInput): Promise<{ messageId: string | null; statusCode: number }> {
  const apiKey = process.env.RESEND_API_KEY!;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: getFromAddress('resend'),
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
    }),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(
      (payload as { message?: string }).message || `Resend HTTP ${res.status}`
    ) as Error & { statusCode?: number };
    err.statusCode = res.status;
    throw err;
  }

  return {
    messageId: (payload as { id?: string }).id || null,
    statusCode: res.status,
  };
}

async function sendViaGmail(input: SendEmailInput): Promise<{ messageId: string | null }> {
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  });

  const info = await transporter.sendMail({
    from: getFromAddress('gmail'),
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
  });

  return { messageId: info.messageId || null };
}

async function logEmailAttempt(
  input: SendEmailInput,
  result: SendEmailResult,
  from: string
): Promise<void> {
  if (!adminDb) return;
  try {
    await adminDb.collection('email_logs').add({
      direction: 'sent',
      from,
      to: input.to.trim().toLowerCase(),
      subject: input.subject,
      text: input.text,
      html: input.html,
      provider: result.provider,
      deliveryStatus: result.success ? 'sent' : result.skipped ? 'skipped' : 'failed',
      messageId: result.messageId,
      attempts: result.attempts,
      errorMessage: result.errorMessage,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  } catch (err) {
    // Never interrupt email sending if audit logging fails
    console.error('[EmailLog] Failed to record email log:', err);
  }
}

/**
 * Server-side transactional email sender with safe exponential backoff retries
 * for temporary failures. Supports Resend (preferred if RESEND_API_KEY is set)
 * and existing Gmail SMTP via nodemailer (GMAIL_USER + GMAIL_APP_PASSWORD).
 */
export async function sendTransactionalEmail(
  input: SendEmailInput,
  maxAttempts = 3
): Promise<SendEmailResult> {
  const provider = getActiveEmailProvider();
  const from = getFromAddress(provider);

  if (!isValidEmailAddress(input.to)) {
    const res: SendEmailResult = {
      success: false,
      provider,
      messageId: null,
      attempts: 0,
      errorMessage: 'Invalid recipient email address',
    };
    await logEmailAttempt(input, res, from);
    return res;
  }

  if (provider === 'none') {
    const res: SendEmailResult = {
      success: false,
      provider: 'none',
      messageId: null,
      attempts: 0,
      skipped: true,
      errorMessage:
        'No email provider configured. Set RESEND_API_KEY (and EMAIL_FROM) or GMAIL_USER and GMAIL_APP_PASSWORD in server environment variables.',
    };
    await logEmailAttempt(input, res, from);
    return res;
  }

  let lastError = 'Unknown email delivery failure';
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result =
        provider === 'resend'
          ? await sendViaResend(input)
          : await sendViaGmail(input);

      const okRes: SendEmailResult = {
        success: true,
        provider,
        messageId: result.messageId,
        attempts: attempt,
        errorMessage: null,
      };
      await logEmailAttempt(input, okRes, from);
      return okRes;
    } catch (err: unknown) {
      const statusCode = (err as { statusCode?: number })?.statusCode;
      lastError = err instanceof Error ? err.message : String(err);

      if (attempt < maxAttempts && isRetryableError(err, statusCode)) {
        await sleep(250 * Math.pow(2, attempt - 1));
        continue;
      }

      const failRes: SendEmailResult = {
        success: false,
        provider,
        messageId: null,
        attempts: attempt,
        errorMessage: lastError,
      };
      await logEmailAttempt(input, failRes, from);
      return failRes;
    }
  }

  const finalFail: SendEmailResult = {
    success: false,
    provider,
    messageId: null,
    attempts: maxAttempts,
    errorMessage: lastError,
  };
  await logEmailAttempt(input, finalFail, from);
  return finalFail;
}
