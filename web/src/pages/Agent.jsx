import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';

const EXAMPLES = [
  'القضية رقم 1234 اتأجلت لجلسة 30/12/2026 للمرافعة',
  'كسبنا القضية رقم 567 والحمد لله',
  'فكرني بجلسة القضية 89 يوم 15/01/2027',
  'ابعت للموكل في القضية 1234: الجلسة الجاية 30/12 الساعة 9 الصبح',
  'بيانات القضية رقم 1234',
];

const INTENT_LABEL = {
  case_lookup: 'قراءة قضية',
  case_status_update: 'تحديث حالة',
  reminder_schedule: 'تذكير/جلسة',
  client_update: 'تحديث للموكل',
  refuse: 'مش طلب مكتبي',
};

const TOOL_LABEL = {
  get_case: 'قراءة بيانات القضية',
  update_case_status: 'تحديث حالة القضية',
  schedule_reminder: 'جدولة تذكير',
  send_client_update: 'إرسال تحديث للموكل',
};

export default function Agent() {
  const [turns, setTurns] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [meta, setMeta] = useState({ activeProvider: '—', tools: [] });
  const boxRef = useRef(null);

  useEffect(() => {
    api('/ai/tools').then((d) => setMeta(d)).catch(() => {});
  }, []);

  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [turns, busy]);

  const send = async (value) => {
    const message = String(value ?? text).trim();
    if (!message || busy) return;
    setText('');
    setTurns((t) => [...t, { role: 'user', text: message }]);
    setBusy(true);
    try {
      const res = await api('/ai/agent', { method: 'POST', body: { message } });
      setTurns((t) => [...t, { role: 'agent', res }]);
    } catch (e) {
      setTurns((t) => [...t, { role: 'agent', error: e.message, code: e.data?.code, detail: e.data?.error }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">الوكيل الذكي</h1>
          <p className="mt-1 text-sm text-ink-700/80">
            الوكيل بيفهم الطلب، بينادي أدوات المكتب (قراءة قضية، تحديث حالة، جدولة تذكير، إرسال للموكل)، وكل رد بيرجع JSON بمخطط ثابت متحقق منه.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-full bg-ink-900/5 px-3 py-1 font-bold">المزوّد: {meta.activeProvider}</span>
          <span className="rounded-full bg-ink-900/5 px-3 py-1">{meta.tools?.length || 0} أدوات</span>
          <Link to="/usage" className="rounded-full bg-gold-400/20 px-3 py-1 font-bold text-ink-900">لوحة التكلفة ←</Link>
        </div>
      </div>

      <div className="rounded-2xl border border-ink-900/10 bg-white p-4">
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <button key={ex} onClick={() => send(ex)} disabled={busy} className="rounded-full border border-ink-900/10 px-3 py-1.5 text-xs hover:bg-ink-900/5 disabled:opacity-50">
              {ex.length > 46 ? ex.slice(0, 46) + '…' : ex}
            </button>
          ))}
        </div>
      </div>

      <div ref={boxRef} className="max-h-[52vh] space-y-3 overflow-y-auto rounded-2xl border border-ink-900/10 bg-sand-50/60 p-4">
        {!turns.length && <div className="py-10 text-center text-sm text-ink-700/60">اكتب طلبك أو اختار مثال من فوق.</div>}
        {turns.map((t, i) => (
          <div key={i} className={t.role === 'user' ? 'text-left' : 'text-right'}>
            {t.role === 'user' ? (
              <div className="inline-block max-w-[85%] rounded-2xl bg-ink-900 px-4 py-2 text-sm text-white">{t.text}</div>
            ) : t.error ? (
              <div className="inline-block max-w-[85%] rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-right text-sm text-red-700">
                <div className="font-bold">{t.detail || t.error}</div>
                {t.code && <div className="mt-1 text-[11px] opacity-70">كود: {t.code}</div>}
              </div>
            ) : (
              <div className="inline-block w-full max-w-[92%] rounded-2xl border border-ink-900/10 bg-white px-4 py-3 text-sm">
                <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">{INTENT_LABEL[t.res.structured?.intent] || t.res.structured?.intent}</span>
                  <span className="rounded-full bg-ink-900/5 px-2 py-0.5">توكنز {(t.res.usage?.promptTokens || 0) + (t.res.usage?.completionTokens || 0)}</span>
                  <span className="rounded-full bg-ink-900/5 px-2 py-0.5">${t.res.usage?.costUsd ?? 0}</span>
                  <span className="rounded-full bg-ink-900/5 px-2 py-0.5">{t.res.usage?.steps} خطوة</span>
                </div>
                <div className="leading-7">{t.res.structured?.reply}</div>
                {!!t.res.toolCalls?.length && (
                  <ul className="mt-3 space-y-1.5 border-t border-ink-900/10 pt-2 text-[12px]">
                    {t.res.toolCalls.map((c, j) => (
                      <li key={j} className="flex flex-wrap items-center gap-2">
                        <span className={`rounded px-1.5 py-0.5 font-bold ${c.result?.ok ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                          {c.result?.ok ? '✓' : '!'}
                        </span>
                        <span className="font-semibold">{TOOL_LABEL[c.tool] || c.tool}</span>
                        <span className="text-ink-700/70">{[c.args?.caseNumber, c.args?.status, c.args?.date].filter(Boolean).join(' · ')}</span>
                        {!c.result?.ok && <span className="text-amber-700">({c.result?.error})</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="text-center text-xs text-ink-700/60">الوكيل شغال…</div>}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-end gap-2 rounded-2xl border border-ink-900/10 bg-white p-3">
        <label htmlFor="agent-input" className="sr-only">طلبك</label>
        <textarea
          id="agent-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
          rows={2}
          placeholder="مثال: القضية رقم 1234 اتأجلت لجلسة 30/12/2026"
          className="min-h-[52px] flex-1 resize-none rounded-xl border border-ink-900/10 px-3 py-2 text-sm outline-none focus:border-gold-400"
        />
        <button type="submit" disabled={busy || !text.trim()} className="rounded-xl bg-ink-900 px-5 py-3 text-sm font-bold text-white disabled:opacity-40">
          شغّل الوكيل
        </button>
      </form>
    </div>
  );
}
