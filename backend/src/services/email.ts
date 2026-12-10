import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

const sentDevEmails: EmailPayload[] = [];

export function getLastDevEmails(): EmailPayload[] {
  return sentDevEmails;
}

export async function sendEmail(payload: EmailPayload): Promise<void> {
  if (env.emailDriver === 'smtp' && env.smtpHost) {
    const transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: env.smtpUser
        ? {
            user: env.smtpUser,
            pass: env.smtpPass,
          }
        : undefined,
    });
    await transporter.sendMail({
      from: env.smtpFrom,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
    return;
  }

  sentDevEmails.unshift(payload);
  if (sentDevEmails.length > 50) sentDevEmails.pop();
  if (env.nodeEnv !== 'test') {
    console.log(`[Email:Console] To=${payload.to} | Subject=${payload.subject}\n${payload.text}`);
  }
}

export async function sendVerificationEmail(params: {
  email: string;
  fullName: string;
  username: string;
  verificationUrl: string;
}): Promise<void> {
  const { email, fullName, username, verificationUrl } = params;
  await sendEmail({
    to: email,
    subject: 'Verify your GurukulSetu account',
    text: `Namaste ${fullName},\n\nWelcome to GurukulSetu (Seekho. Badho. Safal Bano.).\nYour permanent Student Username is: ${username}\n\nPlease verify your email address by visiting:\n${verificationUrl}\n\nThis link expires in 24 hours.`,
    html: `
      <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#F5F7FC;">
        <div style="background:#FFFFFF;border-radius:12px;padding:32px;border:1px solid #E2E8F0;">
          <h2 style="color:#10192E;margin-top:0;">Welcome to GurukulSetu</h2>
          <p style="color:#334155;">Namaste <strong>${fullName}</strong>,</p>
          <p style="color:#334155;">Your student account has been created. Your permanent GurukulSetu Username is:</p>
          <div style="background:#EEF2FF;color:#3155D9;padding:12px 16px;border-radius:8px;font-weight:700;font-family:monospace;font-size:16px;">${username}</div>
          <p style="color:#334155;margin-top:20px;">Please verify your email address to activate all features:</p>
          <a href="${verificationUrl}" style="display:inline-block;background:#3155D9;color:#FFFFFF;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600;">Verify Email Address</a>
          <p style="color:#64748B;font-size:12px;margin-top:24px;">Seekho. Badho. Safal Bano.</p>
        </div>
      </div>
    `,
  });
}
