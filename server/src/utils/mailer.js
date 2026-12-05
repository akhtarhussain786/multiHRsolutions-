import nodemailer from 'nodemailer';
import { decryptSecret } from './crypto.js';
import { interpolatePlaceholders } from './templateRenderer.js';

export async function sendDocumentEmail({
  company,
  document,
  recipientEmail,
  subject,
  messageBody,
  pdfBuffer,
}) {
  const cfg = company.emailConfig || {};
  if (!cfg.enabled || !cfg.host || !cfg.user || !cfg.encryptedPass) {
    return {
      status: 'not_confirmed',
      providerResponse:
        'Company SMTP mailbox is not configured or disabled. Configure Email Settings before sending.',
    };
  }

  let password;
  try {
    password = decryptSecret(cfg.encryptedPass);
  } catch {
    return {
      status: 'failed',
      providerResponse: 'Unable to decrypt saved SMTP credentials.',
    };
  }

  const context = {
    company,
    employee: document.snapshot?.employee || {},
    document: {
      number: document.documentNumber,
      title: document.documentType.replace(/_/g, ' ').toUpperCase(),
    },
  };

  const finalSubject =
    subject ||
    interpolatePlaceholders(
      cfg.defaultSubjectTemplate || '{{document.title}} - {{company.name}}',
      context
    );
  const finalBody =
    messageBody ||
    interpolatePlaceholders(
      cfg.defaultMessageTemplate || 'Please find attached your HR document.',
      context
    );

  try {
    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: Number(cfg.port || 587),
      secure: Boolean(cfg.secure),
      auth: {
        user: cfg.user,
        pass: password,
      },
    });

    const info = await transporter.sendMail({
      from: `"${cfg.fromName || company.legalName}" <${cfg.fromEmail || cfg.user}>`,
      to: recipientEmail,
      subject: finalSubject,
      text: finalBody,
      attachments: [
        {
          filename: `${document.documentNumber.replace(/[/\\]/g, '_')}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        },
      ],
    });

    const accepted = Array.isArray(info.accepted) && info.accepted.length > 0;
    return {
      status: accepted ? 'sent_confirmed' : 'not_confirmed',
      providerResponse: `SMTP ${info.messageId || 'ok'} | accepted: ${info.accepted?.join(',') || 'none'}`,
      subject: finalSubject,
      messagePreview: finalBody.slice(0, 300),
      confirmedAt: accepted ? new Date() : null,
    };
  } catch (err) {
    return {
      status: 'failed',
      providerResponse: err.message,
      subject: finalSubject,
      messagePreview: finalBody.slice(0, 300),
      confirmedAt: null,
    };
  }
}
