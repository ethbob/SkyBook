import nodemailer from 'nodemailer';
import { createHmac } from 'node:crypto';

const gmailUrl = process.env.GMAIL_MAIL_URL;
const gmailSecret = process.env.GMAIL_MAIL_SECRET;
const gmailConfigured = Boolean(gmailUrl && gmailSecret && /^[a-f0-9]{64}$/.test(gmailSecret)
  && /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(gmailUrl));
const smtpHost = process.env.SMTP_HOST;
const smtpPort = Number(process.env.SMTP_PORT ?? 587);
const smtpUser = process.env.SMTP_USER;
const smtpPassword = process.env.SMTP_PASSWORD;
const smtpSender = process.env.SMTP_FROM;
const transport = smtpHost && smtpUser && smtpPassword && smtpSender ? nodemailer.createTransport({
  host: smtpHost, port: smtpPort, secure: smtpPort === 465, requireTLS: smtpPort !== 465,
  auth: { user: smtpUser, pass: smtpPassword }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000,
}) : null;

interface Message {
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
  attachments?: { filename: string; content: Buffer }[];
}

export const emailConfigured = Boolean(gmailConfigured || (transport && smtpSender));

export async function sendEmail(message: Message): Promise<boolean> {
  try {
    if (gmailConfigured) {
      const payload = JSON.stringify({
        to: message.to, subject: message.subject, text: message.text, idempotencyKey: message.idempotencyKey,
        sentAt: Date.now(), attachments: (message.attachments ?? []).map(file => ({ filename: file.filename, content: file.content.toString('base64') })),
      });
      const signature = createHmac('sha256', gmailSecret!).update(payload).digest('hex');
      const response = await fetch(gmailUrl!, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000),
        body: JSON.stringify({ payload, signature }),
      });
      const result = await response.json().catch(() => null);
      if (response.ok && result?.ok === true) return true;
      console.error('Gmail mail delivery failed:', response.status);
      return false;
    }
    if (!transport || !smtpSender) return false;
    const result = await transport.sendMail({ from: smtpSender, to: message.to, subject: message.subject,
      text: message.text, attachments: message.attachments });
    return result.accepted.length > 0;
  } catch (error) {
    // Never log addresses, credentials, PDF contents or private access links.
    console.error('Email delivery:', error instanceof Error ? error.name : 'Unknown error');
    return false;
  }
}
