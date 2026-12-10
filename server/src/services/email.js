/**
 * Transactional email. With SMTP_HOST unset, messages are written to the
 * log so local development works without a mailbox.
 */
import nodemailer from 'nodemailer';
import config from '../config/env.js';
import { logger } from '../utils/logger.js';

let transport;

function getTransport() {
  if (!config.smtp.host) return null;
  if (!transport) {
    transport = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    });
  }
  return transport;
}

async function send({ to, subject, text, html }) {
  const message = { from: config.smtp.from, to, subject, text, html };
  const tx = getTransport();
  if (!tx) {
    logger.info(`Email (not sent, no SMTP): ${subject} → ${to}\n${text}`);
    return false;
  }
  await tx.sendMail(message);
  return true;
}

function shell(title, body) {
  return `<div style="font-family:Georgia,serif;background:#f6f3ee;padding:24px">
    <div style="max-width:520px;margin:0 auto;background:#fff;padding:28px;border:1px solid #e4ddd2">
      <p style="letter-spacing:.14em;text-transform:uppercase;font-size:12px;color:#1f6b4a">CVForge</p>
      <h1 style="font-size:22px;color:#1c1915">${title}</h1>
      <div style="font-family:Calibri,sans-serif;font-size:15px;line-height:1.5;color:#1c1915">${body}</div>
    </div>
  </div>`;
}

export function sendVerification(user, token) {
  const url = `${config.appUrl}/verify-email?token=${encodeURIComponent(token)}`;
  const text = `Confirm your CVForge email: ${url}\nThis link expires in 24 hours.`;
  return send({
    to: user.email,
    subject: 'Confirm your CVForge email',
    text,
    html: shell('Confirm your email', `<p>Hello ${user.name},</p><p><a href="${url}">Confirm your email</a> to sign in. The link expires in 24 hours.</p>`),
  });
}

export function sendPasswordReset(user, token) {
  const url = `${config.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
  const text = `Reset your CVForge password: ${url}\nThis link expires in 1 hour. If you did not ask, ignore this email.`;
  return send({
    to: user.email,
    subject: 'Reset your CVForge password',
    text,
    html: shell('Reset your password', `<p><a href="${url}">Choose a new password</a>. This link expires in 1 hour.</p>`),
  });
}

export function sendAlreadyRegistered(email) {
  const url = `${config.appUrl}/login`;
  return send({
    to: email,
    subject: 'You already have a CVForge account',
    text: `An account with this email already exists. Sign in: ${url}`,
    html: shell('You already have an account', `<p><a href="${url}">Sign in</a> or reset your password if you have forgotten it.</p>`),
  });
}

export function sendReceipt(user, payment) {
  const text = [
    `Thanks for your payment.`,
    `Invoice: ${payment.invoiceNumber}`,
    `Plan: ${payment.planId}`,
    `Amount: ${payment.currency} ${payment.amount}`,
    `Reference: ${payment.reference}`,
    `A 7-day money-back guarantee applies. Request a refund from your billing page.`,
  ].join('\n');
  return send({
    to: user.email,
    subject: `CVForge receipt ${payment.invoiceNumber}`,
    text,
    html: shell('Payment received', `<p>${text.replace(/\n/g, '<br>')}</p>`),
  });
}

export function sendRefundUpdate(user, payment, decision) {
  const text = `Your refund request for ${payment.invoiceNumber} was ${decision}.`;
  return send({
    to: user.email,
    subject: `Refund ${decision} — ${payment.invoiceNumber}`,
    text,
    html: shell('Refund update', `<p>${text}</p>`),
  });
}
