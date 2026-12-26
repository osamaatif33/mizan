import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatDate, daysUntil, money } from '../api.js';
import { useSocket } from '../App.jsx';

function Stat({ label, value, hint, tone = 'ink' }) {
  return (
    <div className="card p-4">
      <div className="text-xs font-semibold text-ink-700/75">{label}</div>
      <div className={`mt-1 text-3xl font-black ${tone === 'gold' ? 'text-gold-500' : 'text-ink-900'}`}>{value}</div>
      {hint && <div className="mt-1 text-[11px] text-ink-700/70">{hint}</div>}
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const socket = useSocket();

  const load = () => api('/stats').then(setData).catch(() => {});
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!socket) return;
    const handler = () => load();
    socket.on('draft:new', handler);
    socket.on('draft:updated', handler);
    return () => { socket.off('draft:new', handler); socket.off('draft:updated', handler); };
  }, [socket]);

  if (!data) return <div className="text-sm text-ink-700/75">جارٍ التحميل…</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold">الرئيسية</h1>
        <p className="mt-1 text-sm text-ink-700/75">نظرة سريعة على المكتب: الجلسات القادمة، القرارات المنتظرة، والأتعاب.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="قضايا نشطة" value={data.counts.cases} />
        <Stat label="موكلين" value={data.counts.clients} />
        <Stat label="قرارات بانتظار الاعتماد" value={data.counts.pendingDrafts} tone="gold" hint="من واتساب" />
        <Stat label="تحديثات مرسلة (٣٠ يوم)" value={data.counts.sentMessages} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-extrabold">الجلسات القادمة (٧ أيام)</h2>
            <Link to="/cases" className="text-xs font-semibold text-gold-500">كل القضايا</Link>
          </div>
          {data.upcomingHearings.length === 0 && <div className="text-sm text-ink-700/70">مفيش جلسات قريبة.</div>}
          <ul className="space-y-2">
            {data.upcomingHearings.map((c) => {
              const d = daysUntil(c.nextHearingAt);
              return (
                <li key={c._id} className="flex items-center justify-between rounded-xl border border-sand-200 px-3 py-2">
                  <div>
                    <Link to={`/cases/${c._id}`} className="text-sm font-bold hover:text-gold-500">{c.title}</Link>
                    <div className="text-[11px] text-ink-700/75">{c.caseNumber} · {c.court} · {c.clientId?.name}</div>
                  </div>
                  <div className="text-left">
                    <div className="text-xs font-bold">{formatDate(c.nextHearingAt)}</div>
                    <div className={`text-[11px] font-semibold ${d <= 1 ? 'text-red-600' : 'text-ink-700/70'}`}>بعد {d} يوم</div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-extrabold">قرارات محتاجة اعتمادك</h2>
            <Link to="/approvals" className="text-xs font-semibold text-gold-500">افتح الشاشة</Link>
          </div>
          {data.lastDrafts.length === 0 && <div className="text-sm text-ink-700/70">مفيش قرارات جديدة.</div>}
          <ul className="space-y-2">
            {data.lastDrafts.map((d) => (
              <li key={d._id} className="rounded-xl border border-sand-200 px-3 py-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">{d.caseId?.title || 'قرار غير مرتبط بقضية'}</span>
                  <span className={`badge ${d.status === 'pending' ? 'bg-amber-100 text-amber-800' : d.status === 'sent' ? 'bg-emerald-50 text-emerald-700' : 'bg-sand-100 text-ink-700/75'}`}>
                    {d.status === 'pending' ? 'بانتظار الاعتماد' : d.status === 'sent' ? 'اتبعت' : 'مرفوض'}
                  </span>
                </div>
                <div className="mt-1 line-clamp-2 text-[11px] text-ink-700/75">{d.extracted?.result}</div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-extrabold">أتعاب مستحقة قريب</h2>
          <Link to="/fees" className="text-xs font-semibold text-gold-500">كل الأتعاب</Link>
        </div>
        {data.dueFees.length === 0 && <div className="text-sm text-ink-700/70">مفيش أتعاب مستحقة في الأسبوع ده.</div>}
        <ul className="space-y-2">
          {data.dueFees.map((f) => (
            <li key={f._id} className="flex items-center justify-between rounded-xl border border-sand-200 px-3 py-2">
              <span className="text-sm font-bold">{f.clientId?.name}</span>
              <span className="text-sm">{money(f.amount)} جنيه</span>
              <span className="text-[11px] text-ink-700/75">{formatDate(f.dueDate)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
