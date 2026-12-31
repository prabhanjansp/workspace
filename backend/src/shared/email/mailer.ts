import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

export interface PasswordResetEmailPayload {
  to: string;
  displayName: string;
  resetUrl: string;
  expiresMinutes: number;
}

export interface WorkspaceInvitationEmailPayload {
  to: string;
  inviterName: string;
  workspaceName: string;
  role: string;
  inviteUrl: string;
  expiresDays: number;
}

export interface Mailer {
  sendPasswordResetEmail(payload: PasswordResetEmailPayload): Promise<void>;
  sendWorkspaceInvitationEmail(payload: WorkspaceInvitationEmailPayload): Promise<void>;
}

export class SmtpMailer implements Mailer {
  private readonly transporter: Transporter;

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: false,
    });
  }

  async sendPasswordResetEmail(payload: PasswordResetEmailPayload): Promise<void> {
    await this.transporter.sendMail({
      from: env.SMTP_FROM,
      to: payload.to,
      subject: 'Reset your WorkSpace password',
      text: [
        `Hi ${payload.displayName},`,
        '',
        'We received a request to reset your WorkSpace password.',
        `Reset link (valid for ${payload.expiresMinutes} minutes): ${payload.resetUrl}`,
        '',
        'If you did not request this, you can safely ignore this email.',
      ].join('\n'),
      html: [
        `<p>Hi ${payload.displayName},</p>`,
        `<p>We received a request to reset your WorkSpace password.</p>`,
        `<p><a href="${payload.resetUrl}">Reset Password</a> (valid for ${payload.expiresMinutes} minutes)</p>`,
        `<p>If you did not request this, you can safely ignore this email.</p>`,
      ].join(''),
    });
  }

  async sendWorkspaceInvitationEmail(payload: WorkspaceInvitationEmailPayload): Promise<void> {
    await this.transporter.sendMail({
      from: env.SMTP_FROM,
      to: payload.to,
      subject: `You were invited to ${payload.workspaceName} on WorkSpace`,
      text: [
        `${payload.inviterName} invited you to join "${payload.workspaceName}" as ${payload.role}.`,
        '',
        `Accept invitation (valid for ${payload.expiresDays} days): ${payload.inviteUrl}`,
      ].join('\n'),
      html: [
        `<p><strong>${payload.inviterName}</strong> invited you to join <strong>${payload.workspaceName}</strong> as <code>${payload.role}</code>.</p>`,
        `<p><a href="${payload.inviteUrl}">Accept Invitation</a> (valid for ${payload.expiresDays} days)</p>`,
      ].join(''),
    });
  }
}

export class LoggingMailer implements Mailer {
  async sendPasswordResetEmail(payload: PasswordResetEmailPayload): Promise<void> {
    logger.info(
      { to: payload.to, expiresMinutes: payload.expiresMinutes },
      'SMTP_HOST not configured; password reset email logged instead of sent',
    );
  }

  async sendWorkspaceInvitationEmail(payload: WorkspaceInvitationEmailPayload): Promise<void> {
    logger.info(
      { to: payload.to, workspaceName: payload.workspaceName, role: payload.role },
      'SMTP_HOST not configured; workspace invitation email logged instead of sent',
    );
  }
}

export function createDefaultMailer(): Mailer {
  if (env.SMTP_HOST && env.NODE_ENV !== 'test') {
    return new SmtpMailer();
  }
  return new LoggingMailer();
}
