import React, { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function Clients() {
  const [clients, setClients] = useState([]);
  const [form, setForm] = useState({ name: '', phone: '', notes: '' });
  const [error, setError] = useState('');

  const load = () => api('/clients').then(setClients).catch(() => {});
  useEffect(() => { load(); }, []);

  const add = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api('/clients', { method: 'POST', body: form });
      setForm({ name: '', phone: '', notes: '' });
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold">الموكلين</h1>
        <p className="mt-1 text-sm text-ink-700/60">{clients.length} موكل مسجّل.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <form onSubmit={add} className="card space-y-3 p-5">
          <h2 className="font-extrabold">إضافة موكل</h2>
          <div><label className="label">الاسم</label><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
          <div><label className="label">رقم الواتساب</label><input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="01xxxxxxxxx" required /></div>
          <div><label className="label">ملاحظات</label><textarea className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          {error && <div className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{error}</div>}
          <button className="btn-gold w-full">حفظ</button>
        </form>

        <div className="card overflow-hidden lg:col-span-2">
          <div className="overflow-x-auto"><table className="w-full text-right text-sm sm:min-w-[560px]">
            <thead className="bg-sand-100 text-xs text-ink-700/70">
              <tr><th className="px-4 py-3 font-bold">الاسم</th><th className="px-4 py-3 font-bold">واتساب</th><th className="px-4 py-3 font-bold">قضايا</th><th className="px-4 py-3 font-bold">ملاحظات</th></tr>
            </thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c._id} className="border-t border-sand-200">
                  <td className="px-4 py-3 font-bold">{c.name}</td>
                  <td className="px-4 py-3 text-ink-700/70">+{c.phone}</td>
                  <td className="px-4 py-3">{c.caseCount}</td>
                  <td className="px-4 py-3 text-ink-700/60">{c.notes || '—'}</td>
                </tr>
              ))}
              {clients.length === 0 && <tr><td colSpan="4" className="px-4 py-8 text-center text-ink-700/50">مفيش موكلين بعد.</td></tr>}
            </tbody>
          </table></div>
        </div>
      </div>
    </div>
  );
}
