import React, { useEffect, useMemo, useState } from 'react';
import { api, formatDate, formatShort } from '../api.js';
import { useSocket } from '../App.jsx';
import VoiceRecorder from '../components/VoiceRecorder.jsx';

const SOURCE_LABEL = { voice: 'فويس نوت', image: 'صورة قرار', text: 'رسالة نصية' };

export default function Approvals() {
  const [drafts, setDrafts] = useState([]);
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [intake, setIntake] = useState({ caseId: '', text: '' });
  const [intakeNote, setIntakeNote] = useState('');
  const [intakeBusy, setIntakeBusy] = useState(false);
  const [file, setFile] = useState(null);
  const [unmatched, setUnmatched] = useState(null);
  const socket = useSocket();

  const load = async () => {
    const data = await api('/drafts?status=pending');
    setDrafts(data);
    setLoading(false);
  };

  useEffect(() => { load().catch((e) => { setError(e.message); setLoading(false); }); }, []);
  useEffect(() => { api('/cases').then(setCases).catch(() => {}); }, []);

  const sendIntake = async (e) => {
    e.preventDefault();
    if (!intake.text.trim()) return;
    setIntakeBusy(true);
    setIntakeNote('');
    try {
      const res = await api('/drafts/intake', { method: 'POST', body: { caseId: intake.caseId || undefined, text: intake.text, sourceType: 'voice' } });
      if (res.unmatched) { setUnmatched({ ...res, text: intake.text }); return; }
      setUnmatched(null);
      setIntake({ caseId: '', text: '' });
      setIntakeNote('وصل قرار جديد وتحوّل لمسودة تحت');
      load();
    } catch (err) {
      setIntakeNote(err.message);
    } finally {
      setIntakeBusy(false);
    }
  };
  useEffect(() => {
    if (!socket) return;
    const handler = () => load().catch(() => {});
    socket.on('draft:new', handler);
    return () => socket.off('draft:new', handler);
  }, [socket]);

  const toBase64 = (f) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = reject;
    r.readAsDataURL(f);
  });

  const sendUpload = async (e) => {
    e.preventDefault();
    if (!file) return;
    setIntakeBusy(true);
    setIntakeNote('');
    try {
      const dataBase64 = await toBase64(file);
      await api('/drafts/upload', {
        method: 'POST',
        body: {
          caseId: intake.caseId || undefined,
          sourceType: file.type.startsWith('audio') ? 'voice' : 'image',
          filename: file.name,
          mimeType: file.type,
          dataBase64,
          text: intake.text,
        },
      });
      setFile(null);
      setIntake({ caseId: '', text: '' });
      setIntakeNote('الملف اترفع واتعمل مسودة — راجعها تحت');
      load();
    } catch (err) {
      setIntakeNote(err.message);
    } finally {
      setIntakeBusy(false);
    }
  };

  const onVoice = (data) => {
    if (data.unmatched) { setUnmatched({ ...data, text: data.transcript }); setIntakeNote(''); return; }
    setUnmatched(null);
    setIntakeNote('التسجيل اتحوّل لنص واتعمل مسودة — راجعها تحت');
    load();
  };

  const linkToCase = async (caseId) => {
    if (!unmatched) return;
    setIntakeBusy(true);
    setIntakeNote('');
    try {
      const res = await api('/drafts/intake', {
        method: 'POST',
        body: { caseId, text: unmatched.transcript || unmatched.text || '', sourceType: 'voice' },
      });
      if (res.unmatched) { setIntakeNote(res.message || 'القضية لسه مش متطابقة'); return; }
      setUnmatched(null);
      setIntake({ caseId: '', text: '' });
      setIntakeNote('اتربطت بالقضية واتعملت مسودة تحت');
      load();
    } catch (err) {
      setIntakeNote(err.message);
    } finally {
      setIntakeBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold">اعتماد القرارات</h1>
        <p className="mt-1 text-sm text-ink-700/75">كل قرار جاي من واتساب بيظهر هنا. راجعه، عدّل لو محتاج، وبعدين ابعت التحديث للموكل بضغطة.</p>
      </div>

      <form onSubmit={sendIntake} className="card space-y-3 p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-extrabold">وصل قرار جديد؟ الصقه هنا</h2>
          <span className="text-[11px] text-ink-700/70">في الإنتاج بييجي تلقائيًا من واتساب</span>
        </div>
        <div className="grid gap-3 md:grid-cols-[220px_1fr]">
          <div>
            <label className="label">القضية (اختياري — بيتعرف عليها من رقم القضية)</label>
            <select className="input" value={intake.caseId} onChange={(e) => setIntake({ ...intake, caseId: e.target.value })}>
              <option value="">— بدون —</option>
              {cases.map((c) => <option key={c._id} value={c._id}>{c.caseNumber} — {c.title}</option>)}
            </select>
          </div>
          <div>
            <label className="label">نص القرار (تفريغ الفويس نوت)</label>
            <textarea className="input" rows={2} value={intake.text} onChange={(e) => setIntake({ ...intake, text: e.target.value })}
              placeholder="مثال: النهاردة في محكمة الزقازيق، القضية رقم 1234 لسنة 2026 اتأجلت لجلسة 30/12/2026 للمرافعة" />
          </div>
        </div>
        <VoiceRecorder caseId={intake.caseId} onResult={onVoice} />

        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-primary" disabled={intakeBusy}>{intakeBusy ? 'جارٍ التحليل…' : 'حلّل النص واعمل مسودة'}</button>
          <label className="btn-ghost cursor-pointer">
            <input type="file" className="hidden" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            {file ? `ملف: ${file.name.slice(0, 24)}` : 'أو ارفع صورة قرار'}
          </label>
          {file && <button type="button" className="btn-ghost" onClick={sendUpload} disabled={intakeBusy}>ارفع واعمل مسودة</button>}
          {intakeNote && <span className="text-xs font-semibold text-emerald-700">{intakeNote}</span>}
        </div>
      </form>

      {unmatched && (
        <div className="card space-y-3 border-amber-300 bg-amber-50/70 p-5">
          <div className="flex items-center gap-2">
            <span className="text-lg">⚠️</span>
            <h2 className="font-extrabold text-amber-900">القضية دي مش مسجلة عندك</h2>
          </div>
          <p className="text-sm leading-6 text-amber-900/80">
            {unmatched.message} مفيش ربط تلقائي ولا استخراج وهمي — اختار القضية الصح من مكتبك أو ضيف قضية جديدة.
          </p>
          {unmatched.extracted?.caseNumber && (
            <div className="rounded-xl border border-amber-200 bg-white/70 px-3 py-2 text-xs text-ink-700/80">
              اللي اتقرأ من التسجيل: رقم القضية <b>{unmatched.extracted.caseNumber}</b>
              {unmatched.extracted.court ? ` — ${unmatched.extracted.court}` : ''}
              {unmatched.extracted.nextDate ? ` — موعد مقترح ${formatShort(unmatched.extracted.nextDate)}` : ''}
            </div>
          )}
          {unmatched.suggestions?.length > 0 ? (
            <>
              <div className="text-xs font-bold text-ink-700">أقرب قضايا في مكتبك:</div>
              <div className="flex flex-wrap gap-2">
                {unmatched.suggestions.map((c) => (
                  <button key={c._id} type="button" className="btn-ghost text-xs" disabled={intakeBusy} onClick={() => linkToCase(c._id)}>
                    {c.caseNumber} — {c.title}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="text-xs text-ink-700/70">مفيش قضايا قريبة من الرقم ده في مكتبك.</div>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            <a className="btn-gold text-xs" href="/cases">ضيف قضية جديدة</a>
            <button type="button" className="btn-ghost text-xs" onClick={() => { setUnmatched(null); setIntakeNote(''); }}>إلغاء</button>
          </div>
        </div>
      )}

      {error && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</div>}
      {loading && <div className="text-sm text-ink-700/75">جارٍ التحميل…</div>}
      {!loading && drafts.length === 0 && (
        <div className="card p-8 text-center text-sm text-ink-700/75">مفيش قرارات بانتظار الاعتماد دلوقتي.</div>
      )}

      <div className="space-y-4">
        {drafts.map((d) => (
          <DraftCard key={d._id} draft={d} busy={busyId === d._id} onDone={load} setBusy={setBusyId} />
        ))}
      </div>
    </div>
  );
}

function DraftCard({ draft, busy, onDone, setBusy }) {
  const [result, setResult] = useState(draft.extracted?.result || '');
  const [decisionType, setDecisionType] = useState(draft.extracted?.decisionType || '');
  const [nextDate, setNextDate] = useState(draft.extracted?.nextDate ? new Date(draft.extracted.nextDate).toISOString().slice(0, 10) : '');
  const [clientMessage, setClientMessage] = useState(draft.clientMessage || '');
  const [error, setError] = useState('');

  const confidence = Math.round((draft.extracted?.confidence || 0) * 100);

  const approve = async () => {
    setBusy(draft._id);
    setError('');
    try {
      await api(`/drafts/${draft._id}/approve`, {
        method: 'POST',
        body: { result, decisionType, nextDate: nextDate || null, clientMessage },
      });
      await onDone();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const reject = async () => {
    setBusy(draft._id);
    try {
      await api(`/drafts/${draft._id}/reject`, { method: 'POST' });
      await onDone();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sand-200 bg-sand-50 px-5 py-3">
        <div className="flex items-center gap-2">
          <span className="badge bg-ink-900 text-white">{SOURCE_LABEL[draft.sourceType] || draft.sourceType}</span>
          <span className="text-sm font-bold">{draft.caseId?.title || 'قرار غير مرتبط بقضية'}</span>
          {draft.caseId?.caseNumber && <span className="text-xs text-ink-700/75">({draft.caseId.caseNumber})</span>}
        </div>
        <div className="flex items-center gap-3 text-xs text-ink-700/75">
          <span>دقة الاستخراج {confidence}%</span>
          <span>{formatShort(draft.createdAt)}</span>
        </div>
      </div>

      <div className="grid gap-5 p-5 md:grid-cols-2">
        <div className="space-y-3">
          <div>
            <div className="label">النص الوارد</div>
            <div className="rounded-xl bg-sand-100 p-3 text-sm leading-6 text-ink-800">{draft.rawText || '—'}</div>
          </div>
          <div>
            <label className="label">القرار</label>
            <input className="input" value={result} onChange={(e) => setResult(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">نوع القرار</label>
              <input className="input" value={decisionType} onChange={(e) => setDecisionType(e.target.value)} placeholder="تأجيل / حجز للحكم…" />
            </div>
            <div>
              <label className="label">الموعد القادم</label>
              <input className="input" type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <div className="label">الرسالة اللي هتتبعت للموكل{draft.clientId?.name ? ` — ${draft.clientId.name}` : ''}</div>
            <textarea className="input min-h-[160px] leading-7" value={clientMessage} onChange={(e) => setClientMessage(e.target.value)} />
          </div>
          {draft.clientId?.phone && <div className="text-[11px] text-ink-700/70">واتساب: +{draft.clientId.phone}</div>}
          {error && <div className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{error}</div>}
          <div className="flex gap-2">
            <button className="btn-gold flex-1 py-2.5" disabled={busy} onClick={approve}>
              {busy ? 'جارٍ الإرسال…' : 'اعتمد وابعت للموكل'}
            </button>
            <button className="btn-ghost" disabled={busy} onClick={reject}>تجاهل</button>
          </div>
        </div>
      </div>
    </div>
  );
}
