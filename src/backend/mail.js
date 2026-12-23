import nodemailer from 'nodemailer';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export function mailConfigured() {
  return process.env.NODE_ENV !== 'production' || Boolean(process.env.SMTP_HOST && process.env.APP_URL);
}

export async function sendPasswordReset(email, link) {
  const smtp = process.env.SMTP_HOST;
  const transport = smtp ? nodemailer.createTransport({
    host: smtp,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    ...(process.env.SMTP_USER ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } } : {})
  }) : nodemailer.createTransport({ jsonTransport: true });

  const result = await transport.sendMail({
    from: process.env.MAIL_FROM || 'Respawn <no-reply@respawn.example>',
    to: email,
    subject: 'Reset your Respawn password',
    text: `You requested a password reset for Respawn. Open this link within 30 minutes to choose a new password:\n\n${link}\n\nIf you did not request this reset, you can ignore this message.`
  });

  if (!smtp) {
    const directory = process.env.MAIL_OUTBOX_DIR || path.resolve('.data', 'mail');
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, `${Date.now()}-${randomUUID()}.json`), result.message, { flag: 'wx', mode: 0o600 });
  }
}

