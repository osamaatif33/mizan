import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatShort } from '../api.js';

export default function Cases() {
  const [cases, setCases] = useState([]);
  const [clients, setClients] = useState([]);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ caseNumber: '', title: '', court: '', type: 'مدني', clientId: '', clientName: '', clientPhone: '', opposingParty: '', nextHearingAt: '' });

  const load = () => api(`/cases${q ? `?q=${encodeURIComponent(q)}` : ''}`).then(setCases).catch(() => {});
  useEffect(() => { load(); }, [q]);
  useEffect(() => { api('/clients').then(setClients).catch(() => {}); }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const create = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api('/cases', { method: 'POST', body: form });
      setOpen(false);
      setForm({ caseNumber: '', title: '', court: '', type: 'مدني', clientId: '', clientName: '', clientPhone: '', opposingParty: '', nextHearingAt: '' });
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">القضايا</h1>
          <p className="mt-1 text-sm text-ink-700/75">{cases.length} قضية مسجّلة في المكتب.</p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <input className="input w-full sm:w-56" placeholder="ابحث برقم أو عنوان…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn-gold w-full whitespace-nowrap sm:w-auto" onClick={() => setOpen(true)}>+ قضية جديدة</button>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto"><table className="w-full text-right text-sm sm:min-w-[560px]">
          <thead className="bg-sand-100 text-xs text-ink-700/70">
            <tr>
              <th className="px-4 py-3 font-bold">رقم القضية</th>
              <th className="px-4 py-3 font-bold">العنوان</th>
              <th className="hidden px-4 py-3 font-bold md:table-cell">الموكل</th>
              <th className="hidden px-4 py-3 font-bold md:table-cell">المحكمة</th>
              <th className="px-4 py-3 font-bold">الجلسة القادمة</th>
              <th className="px-4 py-3 font-bold">قرارات</th>
            </tr>
          </thead>
          <tbody>
            {cases.map((c) => (
              <tr key={c._id} className="border-t border-sand-200 hover:bg-sand-50">
                <td className="px-4 py-3 font-bold">{c.caseNumber}</td>
                <td className="px-4 py-3"><Link to={`/cases/${c._id}`} className="font-semibold hover:text-gold-500">{c.title}</Link></td>
                <td className="hidden px-4 py-3 text-ink-700/70 md:table-cell">{c.clientId?.name}</td>
                <td className="hidden px-4 py-3 text-ink-700/70 md:table-cell">{c.court}</td>
                <td className="px-4 py-3">{c.nextHearingAt ? formatShort(c.nextHearingAt) : '—'}</td>
                <td className="px-4 py-3">{c.pendingDrafts ? <span className="badge bg-amber-100 text-amber-800">{c.pendingDrafts} بانتظار</span> : <span className="text-xs text-ink-700/75">—</span>}</td>
              </tr>
            ))}
            {cases.length === 0 && (
              <tr><td colSpan="6" className="px-4 py-8 text-center text-ink-700/70">مفيش قضايا مطابقة.</td></tr>
            )}
          </tbody>
        </table></div>
      </div>

      {open && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-ink-900/50 p-4" onClick={() => setOpen(false)}>
          <form className="card w-full max-w-lg space-y-3 p-5" onClick={(e) => e.stopPropagation()} onSubmit={create}>
            <h2 className="text-lg font-extrabold">قضية جديدة</h2>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">رقم القضية</label><input className="input" value={form.caseNumber} onChange={set('caseNumber')} required /></div>
              <div><label className="label">النوع</label>
                <select className="input" value={form.type} onChange={set('type')}>
                  {['مدني', 'جنائي', 'تجاري', 'أسرة', 'إداري', 'عمالي'].map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>
            </div>
            <div><label className="label">عنوان القضية</label><input className="input" value={form.title} onChange={set('title')} required /></div>
            <div><label className="label">المحكمة</label><input className="input" value={form.court} onChange={set('court')} /></div>
            <div><label className="label">الخصم</label><input className="input" value={form.opposingParty} onChange={set('opposingParty')} /></div>
            <div>
              <label className="label">الموكل</label>
              <select className="input" value={form.clientId} onChange={set('clientId')}>
                <option value="">— موكل جديد —</option>
                {clients.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
            {!form.clientId && (
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label">اسم الموكل</label><input className="input" value={form.clientName} onChange={set('clientName')} /></div>
                <div><label className="label">رقم الواتساب</label><input className="input" value={form.clientPhone} onChange={set('clientPhone')} placeholder="01xxxxxxxxx" /></div>
              </div>
            )}
            <div><label className="label">تاريخ الجلسة القادمة</label><input className="input" type="date" value={form.nextHearingAt} onChange={set('nextHearingAt')} /></div>
            {error && <div className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{error}</div>}
            <div className="flex gap-2 pt-1">
              <button className="btn-gold flex-1">حفظ</button>
              <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>إلغاء</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
