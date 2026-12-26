// تفريغ التسجيلات الصوتية. Whisper بيتفعّل أول ما OPENAI_API_KEY يتحط في البيئة — من غير أي تعديل كود.
import { config } from '../config.js';

export function transcriberStatus() {
  return {
    ready: Boolean(config.ai.openaiKey),
    provider: config.ai.openaiKey ? 'openai' : 'none',
    model: config.ai.openaiKey ? (process.env.OPENAI_TRANSCRIBE_MODEL || 'whisper-1') : null,
  };
}

export async function transcribeAudio({ buffer, mimeType, filename, language = 'ar' }) {
  if (!buffer || !buffer.length) return { ok: false, reason: 'empty' };
  if (!config.ai.openaiKey) return { ok: false, reason: 'no-key' };

  const model = process.env.OPENAI_TRANSCRIBE_MODEL || 'whisper-1';
  const form = new FormData();
  const blob = new Blob([buffer], { type: mimeType || 'audio/webm' });
  form.append('file', blob, filename || 'decision.webm');
  form.append('model', model);
  form.append('language', language);
  form.append('response_format', 'json');

  try {
    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.ai.openaiKey}` },
      body: form,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, reason: 'provider', status: res.status, message: data?.error?.message || 'فشل التفريغ' };
    }
    const text = String(data.text || '').trim();
    if (!text) return { ok: false, reason: 'empty-transcript' };
    return { ok: true, provider: 'openai', model, text };
  } catch (err) {
    return { ok: false, reason: 'network', message: err.message };
  }
}
