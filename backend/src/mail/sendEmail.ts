import nodemailer from 'nodemailer';

const brevoKey = process.env.BREVO_API_KEY;
const brevoSender = process.env.BREVO_SENDER_EMAIL;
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

export const emailConfigured = Boolean((brevoKey && brevoSender) || (transport && smtpSender));

export async function sendEmail(message: Message): Promise<boolean> {
  try {
    if (brevoKey && brevoSender) {
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': brevoKey, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          sender: { name: 'SkyBook', email: brevoSender }, to: [{ email: message.to }],
          subject: message.subject, textContent: message.text,
          headers: { IdempotencyKey: message.idempotencyKey },
          attachment: message.attachments?.map((file) => ({ name: file.filename, content: file.content.toString('base64') })),
        }),
      });
      if (response.ok) return true;
      const error = await response.json().catch(() => null);
      // Brevo reports an already accepted idempotent request as a duplicate.
      if (error?.code === 'duplicate_parameter' && /idempotency/i.test(String(error.message))) return true;
      console.error('Email provider HTTP status:', response.status);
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
