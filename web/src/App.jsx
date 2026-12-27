import React, { createContext, Suspense, useContext, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { api } from './api.js';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
const Dashboard = React.lazy(() => import('./pages/Dashboard.jsx'));
const Cases = React.lazy(() => import('./pages/Cases.jsx'));
const CaseDetail = React.lazy(() => import('./pages/CaseDetail.jsx'));
const Approvals = React.lazy(() => import('./pages/Approvals.jsx'));
const Clients = React.lazy(() => import('./pages/Clients.jsx'));
const Fees = React.lazy(() => import('./pages/Fees.jsx'));
const Chat = React.lazy(() => import('./pages/Chat.jsx'));
const Assistant = React.lazy(() => import('./pages/Assistant.jsx'));
const Settings = React.lazy(() => import('./pages/Settings.jsx'));
const Agent = React.lazy(() => import('./pages/Agent.jsx'));
const Usage = React.lazy(() => import('./pages/Usage.jsx'));

const AuthContext = createContext(null);
const SocketContext = createContext(null);

export const useAuth = () => useContext(AuthContext);
export const useSocket = () => useContext(SocketContext);

export default function App() {
  const [session, setSession] = useState({ loading: true, user: null, office: null });
  const [socket, setSocket] = useState(null);
  const [toasts, setToasts] = useState([]);

  const pushToast = (toast) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, ...toast }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
  };

  useEffect(() => {
    api('/auth/me')
      .then((data) => setSession({ loading: false, user: data.user, office: data.office }))
      .catch(() => setSession({ loading: false, user: null, office: null }));
  }, []);

  useEffect(() => {
    if (!session.user) return;
    let s = null;
    let disposed = false;
    (async () => {
      const { io } = await import('socket.io-client');
      if (disposed) return;
      s = io('/', { withCredentials: true });
      s.on('draft:new', (p) => pushToast({ kind: 'info', text: `قرار جديد من واتساب${p?.clientName ? ' — ' + p.clientName : ''}` }));
      s.on('reminder:hearing', (p) => pushToast({ kind: 'warn', text: `جلسة قريبة: ${p.caseNumber} — ${p.when}` }));
      s.on('client:message', (p) => pushToast({ kind: 'info', text: `رسالة من ${p.clientName}` }));
      setSocket(s);
    })();
    return () => { disposed = true; s?.disconnect(); };
  }, [session.user]);

  const login = async (payload, mode) => {
    const data = await api(mode === 'register' ? '/auth/register' : '/auth/login', { method: 'POST', body: payload });
    setSession({ loading: false, user: data.user, office: data.office });
  };

  const logout = async () => {
    try { await api('/auth/logout', { method: 'POST' }); } catch (e) {}
    setSession({ loading: false, user: null, office: null });
  };

  if (session.loading) {
    return <div className="grid h-full place-items-center text-ink-700">جارٍ التحميل…</div>;
  }

  return (
    <AuthContext.Provider value={{ ...session, login, logout, setSession }}>
      <SocketContext.Provider value={socket}>
        {!session.user ? (
          <Routes>
            <Route path="*" element={<Login />} />
          </Routes>
        ) : (
          <>
            <Layout>
              <Suspense fallback={<div className="py-10 text-center text-sm text-ink-700/70">جارٍ التحميل…</div>}>
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/assistant" element={<Assistant />} />
                <Route path="/agent" element={<Agent />} />
                <Route path="/usage" element={<Usage />} />
                <Route path="/cases" element={<Cases />} />
                <Route path="/cases/:id" element={<CaseDetail />} />
                <Route path="/approvals" element={<Approvals />} />
                <Route path="/clients" element={<Clients />} />
                <Route path="/fees" element={<Fees />} />
                <Route path="/chat" element={<Chat />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="*" element={<Navigate to="/" />} />
              </Routes>
              </Suspense>
            </Layout>
            <div className="fixed bottom-4 left-4 z-50 space-y-2">
              {toasts.map((t) => (
                <div key={t.id} className={`rounded-xl px-4 py-3 text-sm font-semibold shadow-lg ${t.kind === 'warn' ? 'bg-amber-100 text-amber-900' : t.kind === 'error' ? 'bg-red-100 text-red-900' : 'bg-white text-ink-900 border border-sand-200'}`}>
                  {t.text}
                </div>
              ))}
            </div>
          </>
        )}
      </SocketContext.Provider>
    </AuthContext.Provider>
  );
}
