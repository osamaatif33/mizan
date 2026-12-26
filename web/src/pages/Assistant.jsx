import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

const GREETING = 'أهلاً أستاذ. أنا مساعد بيانات المكتب — بجاوب على ٦ أنواع: موكل بالاسم، قضية برقمها، الجلسات، الأتعاب، القرارات المستنية اعتماد، وأعداد المكتب. أي سؤال برّا دول مش هخمّن فيه، والرد كله من بيانات مكتبك.';

export default function Assistant() {
  const [messages, setMessages] = useState([{ role: 'assistant', text: GREETING, intro: true }]);
  const [suggestions, setSuggestions] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    api('/assistant/suggestions').then((d) => setSuggestions(d.suggestions || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [messages, busy]);

  const ask = async (question) => {
    const q = String(question ?? text).trim();
    if (!q || busy) return;
    setText('');
    setMessages((m) => [...m, { role: 'user', text: q }]);
    setBusy(true);
    try {
      const res = await api('/assistant/ask', { method: 'POST', body: { question: q } });
      setMessages((m) => [...m, { role: 'assistant', text: res.answer, intent: res.intent }]);
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', text: e.message, error: true }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold">مساعد المكتب</h1>
        <p className="mt-1 text-sm text-ink-700/60">اسأل بالعربي الطبيعي — المساعد بيقرأ من قضايا مكتبك وموكلينك وجلساتك وقراراتك، مش من أي حاجة برّه.</p>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-sand-200 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-gold-400 text-ink-900">✦</span>
            مساعد ميزان
          </div>
          <span className="badge bg-emerald-50 text-emerald-700">بيانات مكتبك فقط</span>
        </div>

        <div ref={boxRef} className="max-h-[440px] min-h-[300px] space-y-4 overflow-auto bg-sand-50/60 px-4 py-5">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-start' : 'justify-end'}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-7 shadow-sm ${
                  m.role === 'user'
                    ? 'bg-ink-900 text-sand-50'
                    : m.error
                    ? 'bg-red-50 text-red-700'
                    : 'border border-sand-200 bg-white text-ink-800'
                }`}
              >
                {m.role === 'assistant' && !m.error && (
                  <div className="mb-1 text-[11px] font-bold text-gold-500">{m.intro ? 'مساعد ميزان' : 'من بيانات المكتب'}</div>
                )}
                <div className="whitespace-pre-line">{m.text}</div>
              </div>
            </div>
          ))}

          {busy && (
            <div className="flex justify-end">
              <div className="rounded-2xl border border-sand-200 bg-white px-4 py-3 text-sm text-ink-700/60">بيدور في ملفات المكتب…</div>
            </div>
          )}
        </div>

        {suggestions.length > 0 && (
          <div className="flex flex-wrap gap-2 border-t border-sand-200 px-4 py-3">
            {suggestions.map((s) => (
              <button
                key={s}
                onClick={() => ask(s)}
                className="rounded-full border border-sand-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-700 transition hover:border-gold-400 hover:text-ink-900"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => { e.preventDefault(); ask(); }}
          className="flex items-center gap-2 border-t border-sand-200 bg-white px-4 py-3"
        >
          <input
            className="input flex-1"
            placeholder="مثال: قضايا أحمد سعيد إيه آخر جلسة فيها؟"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button className="btn btn-primary" disabled={busy || !text.trim()}>اسأل</button>
        </form>
      </div>
    </div>
  );
}
