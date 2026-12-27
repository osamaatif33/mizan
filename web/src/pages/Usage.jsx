import React, { useEffect, useState } from 'react';
import { api } from '../api.js';

const INTENT_LABEL = {
  case_lookup: 'قراءة قضية',
  case_status_update: 'تحديث حالة',
  reminder_schedule: 'تذكير',
  client_update: 'تحديث موكل',
  refuse: 'مرفوض',
};

export default function Usage() {
  const [data, setData] = useState(null);
  const [evalInfo, setEvalInfo] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/ai/usage').then(setData).catch((e) => setError(e.message));
    api('/ai/eval/latest').then(setEvalInfo).catch(() => {});
  }, []);

  if (error) return <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>;
  if (!data) return <div className="py-10 text-center text-sm text-ink-700/60">جارٍ التحميل…</div>;

  const pct = data.capUsd ? Math.min(100, Math.round((data.spendUsd / data.capUsd) * 100)) : 0;
  const maxDay = Math.max(1, ...data.byDay.map((d) => d.costUsd));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold">لوحة التكلفة</h1>
        <p className="mt-1 text-sm text-ink-700/80">توكنز وتكلفة كل طلب وكل مكتب، وسقف شهري لكل مكتب. الشهر: {data.month} — المزوّد: {data.provider === 'mock' ? 'محلي بدون مفتاح' : `${data.provider} · ${data.model}`}.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-ink-900/10 bg-white p-4">
          <div className="text-xs text-ink-700/70">مصروف الشهر</div>
          <div className="mt-1 text-2xl font-extrabold">${data.spendUsd}</div>
          <div className="mt-2 h-2 rounded-full bg-ink-900/10"><div className="h-2 rounded-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>
          <div className="mt-1 text-[11px] text-ink-700/70">{pct}% من السقف</div>
        </div>
        <div className="rounded-2xl border border-ink-900/10 bg-white p-4">
          <div className="text-xs text-ink-700/70">السقف الشهري</div>
          <div className="mt-1 text-2xl font-extrabold">${data.capUsd}</div>
          <div className="mt-1 text-[11px] text-ink-700/70">الباقي ${data.remainingUsd}</div>
        </div>
        <div className="rounded-2xl border border-ink-900/10 bg-white p-4">
          <div className="text-xs text-ink-700/70">التوكنز</div>
          <div className="mt-1 text-2xl font-extrabold">{data.promptTokens + data.completionTokens}</div>
          <div className="mt-1 text-[11px] text-ink-700/70">دخل {data.promptTokens} / خرج {data.completionTokens}</div>
        </div>
        <div className="rounded-2xl border border-ink-900/10 bg-white p-4">
          <div className="text-xs text-ink-700/70">عدد الطلبات</div>
          <div className="mt-1 text-2xl font-extrabold">{data.requests}</div>
          <div className="mt-1 text-[11px] text-ink-700/70">الشهر الحالي</div>
        </div>
      </div>

      {!!data.byDay.length && (
        <div className="rounded-2xl border border-ink-900/10 bg-white p-4">
          <div className="mb-3 text-sm font-bold">التكلفة اليومية</div>
          <div className="flex items-end gap-2">
            {data.byDay.map((d) => (
              <div key={d.day} className="flex-1 text-center">
                <div className="mx-auto w-full max-w-[42px] rounded-t bg-gold-400" style={{ height: `${Math.max(4, (d.costUsd / maxDay) * 80)}px` }} title={`$${d.costUsd}`} />
                <div className="mt-1 text-[10px] text-ink-700/70">{d.day.slice(5)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {evalInfo?.available && (
        <div className="rounded-2xl border border-ink-900/10 bg-white p-4">
          <div className="text-sm font-bold">آخر تقييم</div>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <span className="rounded-full bg-emerald-100 px-3 py-1 font-bold text-emerald-800">{evalInfo.successRate}%</span>
            <span>{evalInfo.passed}/{evalInfo.total} حالة صح</span>
            <span className="text-ink-700/70">المزوّد: {evalInfo.provider}</span>
            <span className="text-ink-700/70">كوميت: {evalInfo.commit}</span>
            <span className="text-ink-700/70">{new Date(evalInfo.ranAt).toLocaleString('ar-EG')}</span>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-ink-900/10 bg-white">
        <div className="border-b border-ink-900/10 px-4 py-3 text-sm font-bold">آخر ٢٠ طلب</div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-sand-50 text-ink-700/80">
              <tr>
                <th className="px-3 py-2 font-bold">الوقت</th>
                <th className="px-3 py-2 font-bold">النية</th>
                <th className="px-3 py-2 font-bold">توكنز</th>
                <th className="px-3 py-2 font-bold">تكلفة</th>
                <th className="px-3 py-2 font-bold">أدوات</th>
                <th className="px-3 py-2 font-bold">الحالة</th>
              </tr>
            </thead>
            <tbody>
              {data.recent.map((r) => (
                <tr key={r.requestId} className="border-t border-ink-900/5">
                  <td className="px-3 py-2 whitespace-nowrap">{new Date(r.createdAt).toLocaleString('ar-EG')}</td>
                  <td className="px-3 py-2">{INTENT_LABEL[r.intent] || r.intent || '—'}</td>
                  <td className="px-3 py-2">{r.promptTokens + r.completionTokens}</td>
                  <td className="px-3 py-2">${r.costUsd}</td>
                  <td className="px-3 py-2">{r.toolCalls}</td>
                  <td className="px-3 py-2">
                    {r.blocked ? <span className="rounded bg-red-100 px-1.5 py-0.5 text-red-700">موقوف بالسقف</span>
                      : r.ok ? <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">تم</span>
                      : <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">{r.errorCode || 'خطأ'}</span>}
                  </td>
                </tr>
              ))}
              {!data.recent.length && <tr><td colSpan={6} className="px-3 py-6 text-center text-ink-700/60">مفيش طلبات لسه</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
