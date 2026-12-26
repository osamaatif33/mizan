import React, { useEffect, useState } from 'react';
import { api, formatShort, money } from '../api.js';

export default function Fees() {
  const [fees, setFees] = useState([]);
  const [note, setNote] = useState('');

  const load = () => api('/fees').then(setFees).catch(() => {});
  useEffect(() => { load(); }, []);

  const remind = async (id) => {
    setNote('');
    try {
      const res = await api(`/fees/${id}/remind`, { method: 'POST' });
      setNote(`اتسجل تذكير رقم ${res.fee.remindersSent} للموكل (${res.send.provider})`);
      load();
    } catch (e) {
      setNote(e.message);
    }
  };

  const markPaid = async (id) => {
    await api(`/fees/${id}/paid`, { method: 'POST' });
    load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold">الأتعاب</h1>
        <p className="mt-1 text-sm text-ink-700/60">تذكير الموكل بضغطة واحدة على واتساب.</p>
      </div>
      {note && <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">{note}</div>}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto"><table className="w-full text-right text-sm sm:min-w-[560px]">
          <thead className="bg-sand-100 text-xs text-ink-700/70">
            <tr>
              <th className="px-4 py-3 font-bold">الموكل</th>
              <th className="hidden px-4 py-3 font-bold md:table-cell">القضية</th>
              <th className="px-4 py-3 font-bold">المبلغ</th>
              <th className="px-4 py-3 font-bold">الاستحقاق</th>
              <th className="px-4 py-3 font-bold">الحالة</th>
              <th className="hidden px-4 py-3 font-bold md:table-cell">تذكيرات</th>
              <th className="px-4 py-3 font-bold"></th>
            </tr>
          </thead>
          <tbody>
            {fees.map((f) => (
              <tr key={f._id} className="border-t border-sand-200">
                <td className="px-4 py-3 font-bold">{f.clientId?.name}</td>
                <td className="hidden px-4 py-3 text-ink-700/70 md:table-cell">{f.caseId?.caseNumber}</td>
                <td className="px-4 py-3">{money(f.amount)} ج</td>
                <td className="px-4 py-3">{formatShort(f.dueDate)}</td>
                <td className="px-4 py-3">
                  <span className={`badge ${f.state === 'paid' ? 'bg-emerald-50 text-emerald-700' : f.state === 'overdue' ? 'bg-red-50 text-red-700' : 'bg-amber-100 text-amber-800'}`}>
                    {f.state === 'paid' ? 'مدفوعة' : f.state === 'overdue' ? 'متأخرة' : 'مستحقة'}
                  </span>
                </td>
                <td className="hidden px-4 py-3 text-ink-700/60 md:table-cell">{f.remindersSent}</td>
                <td className="px-4 py-3">
                  {f.state !== 'paid' && (
                    <div className="flex gap-2">
                      <button className="btn-ghost px-3 py-1 text-xs" onClick={() => remind(f._id)}>تذكير</button>
                      <button className="btn-ghost px-3 py-1 text-xs" onClick={() => markPaid(f._id)}>مدفوعة</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {fees.length === 0 && <tr><td colSpan="7" className="px-4 py-8 text-center text-ink-700/50">مفيش أتعاب مسجّلة.</td></tr>}
          </tbody>
        </table></div>
      </div>
    </div>
  );
}
