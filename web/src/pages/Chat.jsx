import React, { useEffect, useState } from 'react';
import { api, formatShort } from '../api.js';
import { useSocket } from '../App.jsx';

export default function Chat() {
  const [threads, setThreads] = useState([]);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const socket = useSocket();

  const loadThreads = () => api('/chat').then(setThreads).catch(() => {});
  const loadMessages = (id) => api(`/chat/${id}`).then((d) => setMessages(d.messages)).catch(() => {});

  useEffect(() => { loadThreads(); }, []);
  useEffect(() => { if (active) loadMessages(active); }, [active]);
  useEffect(() => {
    if (!socket) return;
    const h = () => { loadThreads(); if (active) loadMessages(active); };
    socket.on('chat:message', h);
    socket.on('client:message', h);
    return () => { socket.off('chat:message', h); socket.off('client:message', h); };
  }, [socket, active]);

  const send = async (auto) => {
    if (!active) return;
    if (!auto && !text.trim()) return;
    setNote('');
    try {
      await api(`/chat/${active}`, { method: 'POST', body: { body: text, auto } });
      setText('');
      loadMessages(active);
      loadThreads();
    } catch (e) {
      setNote(e.message);
    }
  };

  const activeClient = threads.find((t) => t.clientId === active)?.client;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold">محادثات الموكلين</h1>
        <p className="mt-1 text-sm text-ink-700/60">الوكيل بيرد تلقائيًا من بيانات القضية، وأي سؤال قانوني بيتحوّل للمحامي.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-[260px_1fr]">
        <div className="card overflow-hidden">
          <div className="border-b border-sand-200 px-4 py-3 text-sm font-bold">الموكلين</div>
          <ul className="max-h-[520px] divide-y divide-sand-200 overflow-auto">
            {threads.map((t) => (
              <li key={t.clientId}>
                <button
                  onClick={() => setActive(t.clientId)}
                  className={`w-full px-4 py-3 text-right transition ${active === t.clientId ? 'bg-sand-100' : 'hover:bg-sand-50'}`}
                >
                  <div className="text-sm font-bold">{t.client?.name || 'موكل'}</div>
                  <div className="truncate text-[11px] text-ink-700/60">{t.lastDirection === 'in' ? '← ' : '→ '}{t.lastMessage}</div>
                </button>
              </li>
            ))}
            {threads.length === 0 && <li className="px-4 py-6 text-center text-xs text-ink-700/50">مفيش محادثات بعد.</li>}
          </ul>
        </div>

        <div className="card flex min-h-[520px] flex-col">
          {!active && <div className="grid flex-1 place-items-center text-sm text-ink-700/50">اختار موكل من القائمة.</div>}
          {active && (
            <>
              <div className="flex items-center justify-between border-b border-sand-200 px-4 py-3">
                <div className="text-sm font-bold">{activeClient?.name}</div>
                <div className="text-[11px] text-ink-700/50">+{activeClient?.phone}</div>
              </div>
              <div className="flex-1 space-y-2 overflow-auto p-4">
                {messages.map((m) => (
                  <div key={m._id} className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${m.direction === 'out' ? 'ml-auto bg-emerald-50' : 'bg-sand-100'}`}>
                    <div>{m.body}</div>
                    <div className="mt-1 text-[10px] text-ink-700/40">{formatShort(m.createdAt)}</div>
                  </div>
                ))}
                {messages.length === 0 && <div className="text-center text-xs text-ink-700/50">مفيش رسائل.</div>}
              </div>
              <div className="border-t border-sand-200 p-3">
                {note && <div className="mb-2 rounded-xl bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700">{note}</div>}
                <div className="flex gap-2">
                  <input className="input" placeholder="اكتب رد…" value={text} onChange={(e) => setText(e.target.value)} />
                  <button className="btn-ghost whitespace-nowrap" onClick={() => send(true)} title="رد من بيانات القضية">رد تلقائي</button>
                  <button className="btn-gold" onClick={() => send(false)}>إرسال</button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
