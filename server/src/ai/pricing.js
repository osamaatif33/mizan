// أسعار الموديلات لكل مليون توكن (دولار) — تُحدَّث من صفحة أسعار المزوّد
export const PRICING = {
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gpt-4.1-mini': { input: 0.4, output: 1.6 },
  'gpt-4o': { input: 2.5, output: 10 },
  // Gemini 3.8 Flash — أسعار الطبقة المدفوعة (ديسمبر ٢٠٢٦)؛ الطبقة المجانية مجانية بالكامل
  'gemini-3.8-flash': { input: 0.75, output: 3.75 },
  'gemini-3.5-flash': { input: 0.3, output: 2.5 },
  'gemini-3.5-flash-lite': { input: 0.1, output: 0.4 },
  mock: { input: 0, output: 0 },
};

export function priceFor(model) {
  return PRICING[model] || PRICING['gpt-4o-mini'];
}

export function costUsd({ model, promptTokens = 0, completionTokens = 0 }) {
  const p = priceFor(model);
  const cost = (promptTokens / 1_000_000) * p.input + (completionTokens / 1_000_000) * p.output;
  return Math.round(cost * 1e6) / 1e6;
}

// تقدير توكنز محلي (٤ حروف ≈ توكن) للوضع بدون مفتاح
export function estimateTokens(text) {
  return Math.max(1, Math.ceil(String(text || '').length / 4));
}
