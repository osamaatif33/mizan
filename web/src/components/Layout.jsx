import React, { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../App.jsx';

const links = [
  { to: '/', label: 'الرئيسية', icon: '▦' },
  { to: '/assistant', label: 'مساعد المكتب', icon: '✦' },
  { to: '/agent', label: 'الوكيل الذكي', icon: '⌘' },
  { to: '/usage', label: 'لوحة التكلفة', icon: '₵' },
  { to: '/approvals', label: 'اعتماد القرارات', icon: '✓' },
  { to: '/cases', label: 'القضايا', icon: '⚖' },
  { to: '/clients', label: 'الموكلين', icon: '☎' },
  { to: '/fees', label: 'الأتعاب', icon: '£' },
  { to: '/chat', label: 'محادثات الموكلين', icon: '✉' },
  { to: '/settings', label: 'الإعدادات', icon: '⚙' },
];

function SidebarBody({ user, office, logout, onNavigate }) {
  const navigate = useNavigate();
  return (
    <>
      <div className="flex items-center justify-between px-6 py-6">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gold-400 text-lg font-black text-ink-900">م</div>
          <div>
            <div className="text-lg font-extrabold leading-tight">ميزان</div>
            <div className="text-[11px] text-sand-200/80">وكيل المكتب على واتساب</div>
          </div>
        </div>
        {onNavigate && (
          <button
            onClick={onNavigate}
            aria-label="إغلاق القائمة"
            className="grid h-9 w-9 place-items-center rounded-lg border border-white/15 text-sand-100 md:hidden"
          >
            ✕
          </button>
        )}
      </div>

      <nav className="mt-2 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {links.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            end={l.to === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition ${
                isActive ? 'bg-white/10 text-white' : 'text-sand-200/70 hover:bg-white/5 hover:text-white'
              }`
            }
          >
            <span className="w-4 text-center opacity-80">{l.icon}</span>
            {l.label}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="text-sm font-bold">{user?.name}</div>
        <div className="mb-3 text-[11px] text-sand-200/80">{office?.name}</div>
        <button
          className="btn w-full border border-white/15 text-xs text-sand-100 hover:bg-white/10"
          onClick={() => { onNavigate?.(); logout(); navigate('/'); }}
        >
          خروج
        </button>
      </div>
    </>
  );
}

export default function Layout({ children }) {
  const { user, office, logout } = useAuth();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  const badge = (
    <span className="badge bg-emerald-50 text-emerald-700">واتساب: {office?.whatsapp?.provider === 'cloud' ? 'متصل' : 'تجريبي (mock)'}</span>
  );

  return (
    <div className="flex min-h-full">
      <aside className="hidden w-64 shrink-0 flex-col bg-ink-900 text-sand-100 md:flex">
        <SidebarBody user={user} office={office} logout={logout} />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-ink-900/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 right-0 flex w-72 max-w-[85%] flex-col bg-ink-900 text-sand-100 shadow-2xl">
            <SidebarBody user={user} office={office} logout={logout} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-sand-200 bg-white/90 px-3 py-2.5 backdrop-blur md:px-8 md:py-3">
          <div className="flex items-center gap-2 md:hidden">
            <button
              onClick={() => setOpen(true)}
              aria-label="فتح القائمة"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-sand-200 bg-white text-lg text-ink-800"
            >
              ☰
            </button>
            <div className="text-sm font-bold">ميزان</div>
          </div>
          <div className="hidden text-sm text-ink-700/70 md:block">
            {new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </div>
          <div className="flex items-center gap-2">{badge}</div>
        </header>
        <div className="mx-auto w-full max-w-6xl px-3 py-4 md:px-8 md:py-6">{children}</div>
      </main>
    </div>
  );
}
