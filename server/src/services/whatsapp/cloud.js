// WhatsApp Cloud API provider (Meta direct, no BSP).
// Docs: https://developers.facebook.com/docs/whatsapp/cloud-api
import { config } from '../../config.js';

function endpoint(phoneNumberId) {
  return `https://graph.facebook.com/${config.whatsapp.apiVersion}/${phoneNumberId}/messages`;
}

async function post({ phoneNumberId, token, payload }) {
  const res = await fetch(endpoint(phoneNumberId), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data?.error?.message || `Cloud API error ${res.status}`;
    throw new Error(message);
  }
  return { providerMessageId: data?.messages?.[0]?.id, status: 'sent', provider: 'cloud' };
}

export function cloudProvider(creds) {
  const phoneNumberId = creds?.phoneNumberId || config.whatsapp.phoneNumberId;
  const token = creds?.token || config.whatsapp.token;
  if (!phoneNumberId || !token) throw new Error('Cloud API credentials missing for this office');

  return {
    name: 'cloud',

    // Utility template: body parameters only. Template must be approved in WhatsApp Manager.
    async sendTemplate({ to, templateName, params = [], lang = config.whatsapp.templateLang }) {
      const payload = {
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: {
          name: templateName,
          language: { code: lang },
          components: params.length
            ? [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: String(p) })) }]
            : [],
        },
      };
      return post({ phoneNumberId, token, payload });
    },

    // Free-form text: only valid inside an open 24h customer service window.
    async sendText({ to, body }) {
      const payload = { messaging_product: 'whatsapp', to, type: 'text', text: { body, preview_url: false } };
      return post({ phoneNumberId, token, payload });
    },
  };
}
