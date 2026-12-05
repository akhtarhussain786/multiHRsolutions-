import { decryptSecret } from './crypto.js';
import { interpolatePlaceholders } from './templateRenderer.js';

function sanitizePhoneNumber(phone, defaultCountryCode = '91') {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) {
    return `${defaultCountryCode}${digits}`;
  }
  return digits;
}

/**
 * Supports WhatsApp Option A (Desktop/Web manual share) and Option B (Official Business API).
 * Strictly avoids claiming confirmed delivery unless Business API confirms acceptance.
 */
export async function dispatchWhatsApp({
  company,
  document,
  recipientPhone,
  customMessage,
  publicDocumentUrl = '',
}) {
  const cfg = company.whatsappConfig || {};
  const cleanPhone = sanitizePhoneNumber(recipientPhone, cfg.countryCode || '91');
  if (!cleanPhone) {
    return {
      channel: cfg.mode === 'business_api' ? 'whatsapp_api' : 'whatsapp_web',
      status: 'failed',
      providerResponse: 'Invalid recipient WhatsApp phone number.',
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

  const text =
    customMessage ||
    interpolatePlaceholders(
      cfg.defaultMessageTemplate ||
        'Hello {{employee.fullName}}, your {{document.title}} ({{document.number}}) from {{company.legalName}} is ready.',
      context
    );

  // Option A: WhatsApp Desktop/Web link for manual PDF attachment by staff
  if (cfg.mode !== 'business_api') {
    const shareUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
    return {
      channel: 'whatsapp_web',
      status: 'opened_client',
      recipient: cleanPhone,
      messagePreview: text.slice(0, 300),
      shareUrl,
      providerResponse:
        'WhatsApp Desktop/Web link generated. Staff must attach the downloaded PDF and confirm send manually.',
      confirmedAt: null,
    };
  }

  // Option B: Official WhatsApp Business Cloud API
  if (!cfg.businessPhoneNumberId || !cfg.encryptedAccessToken) {
    return {
      channel: 'whatsapp_api',
      status: 'not_confirmed',
      recipient: cleanPhone,
      messagePreview: text.slice(0, 300),
      providerResponse:
        'WhatsApp Business API credentials are incomplete. Configure Phone Number ID and Access Token in Company Settings.',
      confirmedAt: null,
    };
  }

  let token;
  try {
    token = decryptSecret(cfg.encryptedAccessToken);
  } catch {
    return {
      channel: 'whatsapp_api',
      status: 'failed',
      recipient: cleanPhone,
      providerResponse: 'Failed to decrypt WhatsApp Business API token.',
      confirmedAt: null,
    };
  }

  try {
    const endpoint = `https://graph.facebook.com/v20.0/${encodeURIComponent(
      cfg.businessPhoneNumberId
    )}/messages`;

    const payload = publicDocumentUrl
      ? {
          messaging_product: 'whatsapp',
          to: cleanPhone,
          type: 'document',
          document: {
            link: publicDocumentUrl,
            caption: text,
            filename: `${document.documentNumber.replace(/[/\\]/g, '_')}.pdf`,
          },
        }
      : {
          messaging_product: 'whatsapp',
          to: cleanPhone,
          type: 'text',
          text: { body: text },
        };

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    if (response.ok && data?.messages?.[0]?.id) {
      return {
        channel: 'whatsapp_api',
        status: 'sent_confirmed',
        recipient: cleanPhone,
        messagePreview: text.slice(0, 300),
        providerResponse: `WhatsApp API Message ID: ${data.messages[0].id}`,
        confirmedAt: new Date(),
      };
    }

    return {
      channel: 'whatsapp_api',
      status: 'failed',
      recipient: cleanPhone,
      messagePreview: text.slice(0, 300),
      providerResponse: data?.error?.message || `HTTP ${response.status} from WhatsApp Cloud API`,
      confirmedAt: null,
    };
  } catch (err) {
    return {
      channel: 'whatsapp_api',
      status: 'failed',
      recipient: cleanPhone,
      messagePreview: text.slice(0, 300),
      providerResponse: err.message,
      confirmedAt: null,
    };
  }
}
