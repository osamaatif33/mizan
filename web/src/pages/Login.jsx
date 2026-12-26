import React, { useState } from 'react';
import { useAuth } from '../App.jsx';

export default function Login() {
  const { login } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ email: 'demo@mizan.app', password: 'demo1234', officeName: '', name: '', phone: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(form, mode);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-full place-items-center bg-ink-900 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center text-sand-100">
          <div aria-hidden="true" className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-gold-400 text-2xl font-black text-ink-900">م</div>
          <h1 className="text-2xl font-extrabold">ميزان</h1>
          <p className="mt-1 text-sm text-sand-200/80">وكيل مكتب المحاماة على واتساب</p>
        </div>

        <form onSubmit={submit} className="card space-y-4 p-6">
          <div role="tablist" aria-label="دخول أو مكتب جديد" className="flex rounded-xl bg-sand-100 p-1 text-sm font-semibold">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => setMode('login')}
              className={`flex-1 rounded-lg py-2 ${mode === 'login' ? 'bg-white shadow-sm' : 'text-ink-700/70'}`}
            >
              دخول
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => setMode('register')}
              className={`flex-1 rounded-lg py-2 ${mode === 'register' ? 'bg-white shadow-sm' : 'text-ink-700/70'}`}
            >
              مكتب جديد
            </button>
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label htmlFor="officeName" className="label">اسم المكتب</label>
                <input id="officeName" name="officeName" autoComplete="organization" className="input" value={form.officeName} onChange={set('officeName')} placeholder="مكتب النور للمحاماة" />
              </div>
              <div>
                <label htmlFor="lawyerName" className="label">اسم المحامي</label>
                <input id="lawyerName" name="name" autoComplete="name" className="input" value={form.name} onChange={set('name')} placeholder="أ. محمود النور" />
              </div>
              <div>
                <label htmlFor="phone" className="label">رقم الواتساب (بصيغة دولية)</label>
                <input id="phone" name="phone" inputMode="tel" autoComplete="tel" className="input" value={form.phone} onChange={set('phone')} placeholder="201000000000" />
              </div>
            </>
          )}

          <div>
            <label htmlFor="email" className="label">الإيميل</label>
            <input id="email" name="email" type="email" autoComplete="email" className="input" value={form.email} onChange={set('email')} />
          </div>
          <div>
            <label htmlFor="password" className="label">كلمة السر</label>
            <input id="password" name="password" type="password" autoComplete="current-password" className="input" value={form.password} onChange={set('password')} />
          </div>

          {error && <div role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</div>}

          <button className="btn-gold w-full py-2.5" disabled={busy}>
            {busy ? 'لحظة…' : mode === 'login' ? 'دخول' : 'إنشاء المكتب'}
          </button>

          <p className="text-center text-xs text-ink-700/70">
            حساب تجريبي: demo@mizan.app / demo1234
          </p>
        </form>
      </div>
    </main>
  );
}
