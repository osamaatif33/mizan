import { mockProvider } from './mock.js';
import { cloudProvider } from './cloud.js';
import { config } from '../../config.js';

// Returns the provider for an office. Falls back to mock when the office
// has not connected its WhatsApp Business account yet.
export function providerFor(office, creds) {
  const kind = office?.whatsapp?.provider || config.whatsapp.provider;
  if (kind === 'cloud') {
    return cloudProvider(creds || {
      phoneNumberId: office?.whatsapp?.phoneNumberId,
      token: process.env.WHATSAPP_TOKEN || config.whatsapp.token,
    });
  }
  return mockProvider;
}

// Turns a Cloud API webhook payload into a flat list of inbound messages.
export function parseCloudWebhook(payload) {
  const out = [];
  const entries = payload?.entry || [];
  for (const entry of entries) {
    for (const change of entry.changes || []) {
      const value = change.value || {};
      const phoneNumberId = value?.metadata?.phone_number_id;
      for (const msg of value.messages || []) {
        out.push({
          phoneNumberId,
          from: msg.from,
          type: msg.type,
          text: msg.text?.body || msg.button?.text || '',
          mediaId: msg.audio?.id || msg.image?.id || msg.document?.id || null,
          mimeType: msg.audio?.mime_type || msg.image?.mime_type || msg.document?.mime_type || null,
          providerMessageId: msg.id,
          timestamp: msg.timestamp,
          profileName: value?.contacts?.[0]?.profile?.name,
        });
      }
    }
  }
  return out;
}
