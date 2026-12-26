// Mock WhatsApp provider: records everything, delivers nothing.
// Lets the whole product run end-to-end before the Meta app exists.
import crypto from 'crypto';

export const mockProvider = {
  name: 'mock',

  async sendTemplate({ to, templateName, params = [], body }) {
    const id = `mock_${crypto.randomBytes(6).toString('hex')}`;
    console.log(`[whatsapp:mock] template=${templateName} to=***${String(to).slice(-3)} params=${params?.length || 0} id=${id}`);
    return { providerMessageId: id, status: 'sent', provider: 'mock', body: body || params.join(' | ') };
  },

  async sendText({ to, body }) {
    const id = `mock_${crypto.randomBytes(6).toString('hex')}`;
    console.log(`[whatsapp:mock] text to=***${String(to).slice(-3)} chars=${String(body || '').length} id=${id}`);
    return { providerMessageId: id, status: 'sent', provider: 'mock', body };
  },
};
