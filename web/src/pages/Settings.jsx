import React from 'react';
import { useAuth } from '../App.jsx';

export default function Settings() {
  const { office, user } = useAuth();
  const wa = office?.whatsapp || {};

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold">الإعدادات</h1>
        <p className="mt-1 text-sm text-ink-700/75">حالة الربط بواتساب وبيانات المكتب.</p>
      </div>

      <div className="card p-5">
        <h2 className="mb-3 font-extrabold">المكتب</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-sand-100 p-3"><div className="text-[11px] text-ink-700/70">الاسم</div><div className="text-sm font-bold">{office?.name}</div></div>
          <div className="rounded-xl bg-sand-100 p-3"><div className="text-[11px] text-ink-700/70">المستخدم</div><div className="text-sm font-bold">{user?.name} ({user?.role === 'owner' ? 'مالك' : 'مساعد'})</div></div>
        </div>
      </div>

      <div className="card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-extrabold">ربط واتساب</h2>
          <span className={`badge ${wa.provider === 'cloud' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
            {wa.provider === 'cloud' ? 'Cloud API متصل' : 'مزوّد تجريبي (mock)'}
          </span>
        </div>
        <p className="text-sm text-ink-700/75">
          النظام شغّال دلوقتي بالمزوّد التجريبي: كل الرسائل بتتسجل من غير ما تتبعت فعليًا. أول ما القيم الثلاثة دي توصل، بيتحوّل تلقائيًا لـWhatsApp Cloud API:
        </p>
        <ol className="mt-3 space-y-2 text-sm">
          <li className="rounded-xl border border-sand-200 px-3 py-2"><span className="font-bold">Phone number ID</span> — من صفحة إعداد الـAPI في تطبيق ميتا</li>
          <li className="rounded-xl border border-sand-200 px-3 py-2"><span className="font-bold">WABA ID</span> — معرّف حساب واتساب للأعمال</li>
          <li className="rounded-xl border border-sand-200 px-3 py-2"><span className="font-bold">Access token</span> — توكن مؤقت للتجربة</li>
        </ol>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-sand-100 p-3"><div className="text-[11px] text-ink-700/70">Phone number ID</div><div className="text-sm font-bold">{wa.phoneNumberId || '—'}</div></div>
          <div className="rounded-xl bg-sand-100 p-3"><div className="text-[11px] text-ink-700/70">WABA ID</div><div className="text-sm font-bold">{wa.wabaId || '—'}</div></div>
        </div>
      </div>

      <div className="card p-5">
        <h2 className="mb-3 font-extrabold">القوالب المعتمدة المطلوبة</h2>
        <ul className="space-y-2 text-sm">
          <li className="rounded-xl border border-sand-200 px-3 py-2"><span className="font-bold">hearing_update</span> — تحديث جلسة للموكل (utility)</li>
          <li className="rounded-xl border border-sand-200 px-3 py-2"><span className="font-bold">fee_reminder</span> — تذكير أتعاب (utility)</li>
        </ul>
        <p className="mt-3 text-xs text-ink-700/70">الرسائل اللي بترد على سؤال موكل داخل نافذة ٢٤ ساعة مش محتاجة قالب.</p>
      </div>
    </div>
  );
}
