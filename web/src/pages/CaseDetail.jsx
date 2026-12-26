import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, formatDate, formatShort, money } from '../api.js';

export default function CaseDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api(`/cases/${id}`).then(setData).catch(() => {});
  useEffect(() => { load(); }, [id]);

  const simulate = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      await api('/drafts/intake', { method: 'POST', body: { caseId: id, text, sourceType: 'voice' } });
      setNote('وصل قرار جديد — راجع شاشة اعتماد القرارات');
      setText('');
      load();
    } catch (err) {
      setNote(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!data) return <div className="text-sm text-ink-700/75">جارٍ التحميل…</div>;
  const c = data.case;

  return (
    <div className="space-y-5">
      <div className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-ink-700/70">{c.caseNumber}</div>
            <h1 className="text-xl font-extrabold">{c.title}</h1>
            <div className="mt-1 text-sm text-ink-700/70">{c.court} · {c.type} · الخصم: {c.opposingParty || '—'}</div>
          </div>
          <div className="text-left">
            <div className="text-xs text-ink-700/70">الجلسة القادمة</div>
            <div className="text-sm font-bold">{c.nextHearingAt ? formatDate(c.nextHearingAt) : 'غير محددة'}</div>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-sand-100 p-3">
            <div className="text-[11px] text-ink-700/70">الموكل</div>
            <div className="text-sm font-bold">{c.clientId?.name}</div>
            <div className="text-[11px] text-ink-700/75">+{c.clientId?.phone}</div>
          </div>
          <div className="rounded-xl bg-sand-100 p-3">
            <div className="text-[11px] text-ink-700/70">عدد الجلسات المسجّلة</div>
            <div className="text-sm font-bold">{data.hearings.length}</div>
          </div>
          <div className="rounded-xl bg-sand-100 p-3">
            <div className="text-[11px] text-ink-700/70">تحديثات مرسلة للموكل</div>
            <div className="text-sm font-bold">{data.messages.filter((m) => m.direction === 'out').length}</div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-3 font-extrabold">استقبال قرار جديد (محاكاة واتساب)</h2>
          <p className="mb-3 text-xs text-ink-700/75">في الإنتاج ده بييجي من فويس نوت أو صورة قرار. هنا الصق النص اللي المحامي هيقوله:</p>
          <form onSubmit={simulate} className="space-y-2">
            <textarea className="input min-h-[110px]" value={text} onChange={(e) => setText(e.target.value)}
              placeholder="مثال: القضية رقم 1234 لسنة 2026 اتأجلت لجلسة 28/12/2026 للمرافعة" />
            <button className="btn-primary w-full" disabled={busy}>{busy ? 'جارٍ التحليل…' : 'حلّل واعمل مسودة'}</button>
            {note && <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">{note}</div>}
          </form>
        </div>

        <div className="card p-5">
          <h2 className="mb-3 font-extrabold">الأتعاب</h2>
          {data.fees.length === 0 && <div className="text-sm text-ink-700/70">مفيش أتعاب مسجّلة.</div>}
          <ul className="space-y-2">
            {data.fees.map((f) => (
              <li key={f._id} className="flex items-center justify-between rounded-xl border border-sand-200 px-3 py-2">
                <span className="text-sm font-bold">{money(f.amount)} جنيه</span>
                <span className="text-[11px] text-ink-700/75">{formatShort(f.dueDate)}</span>
                <span className={`badge ${f.status === 'paid' ? 'bg-emerald-50 text-emerald-700' : f.status === 'overdue' ? 'bg-red-50 text-red-700' : 'bg-amber-100 text-amber-800'}`}>
                  {f.status === 'paid' ? 'مدفوعة' : f.status === 'overdue' ? 'متأخرة' : 'مستحقة'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="card p-5">
        <h2 className="mb-3 font-extrabold">سجل الجلسات والقرارات</h2>
        {data.hearings.length === 0 && <div className="text-sm text-ink-700/70">مفيش جلسات مسجّلة.</div>}
        <ol className="space-y-3">
          {data.hearings.map((h) => (
            <li key={h._id} className="rounded-xl border border-sand-200 p-3">
              <div className="flex items-center justify-between text-xs text-ink-700/75">
                <span>{formatDate(h.date)}</span>
                <span className="badge bg-sand-100 text-ink-700/70">{h.source === 'voice' ? 'فويس' : h.source === 'image' ? 'صورة' : 'يدوي'}</span>
              </div>
              <div className="mt-1 text-sm font-semibold">{h.result || '—'}</div>
              {h.nextDate && <div className="mt-1 text-xs text-ink-700/75">الجلسة التالية: {formatShort(h.nextDate)}</div>}
            </li>
          ))}
        </ol>
      </div>

      <div className="card p-5">
        <h2 className="mb-3 font-extrabold">رسائل واتساب</h2>
        {data.messages.length === 0 && <div className="text-sm text-ink-700/70">مفيش رسائل بعد.</div>}
        <ul className="space-y-2">
          {data.messages.map((m) => (
            <li key={m._id} className={`rounded-xl px-3 py-2 text-sm ${m.direction === 'out' ? 'bg-emerald-50' : 'bg-sand-100'}`}>
              <div className="mb-1 flex items-center justify-between text-[11px] text-ink-700/70">
                <span>{m.direction === 'out' ? '→ للموكل' : '← من الموكل'} · {m.templateName || 'نص'}</span>
                <span>{formatShort(m.createdAt)}</span>
              </div>
              {m.body}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
