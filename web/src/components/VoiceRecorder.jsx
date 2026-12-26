import React, { useEffect, useRef, useState } from 'react';
import { getToken } from '../api.js';

const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
const MAX_SECONDS = 180;

function pickMime() {
  if (typeof window === 'undefined' || !window.MediaRecorder) return '';
  return MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m)) || '';
}

export default function VoiceRecorder({ caseId, onResult }) {
  const [state, setState] = useState('idle'); // idle | recording | uploading | done | error
  const [secs, setSecs] = useState(0);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [transcriber, setTranscriber] = useState(null);

  const recRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const streamRef = useRef(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    fetch('/api/drafts/transcriber', { headers: { Authorization: `Bearer ${getToken()}` } })
      .then((r) => r.json())
      .then(setTranscriber)
      .catch(() => {});
  }, []);

  useEffect(() => () => {
    clearInterval(timerRef.current);
    streamRef.current?.getTracks?.().forEach((t) => t.stop());
  }, []);

  const cleanup = () => {
    clearInterval(timerRef.current);
    streamRef.current?.getTracks?.().forEach((t) => t.stop());
    streamRef.current = null;
    recRef.current = null;
  };

  const fail = (message) => {
    cleanup();
    setError(message);
    setState('error');
  };

  async function start() {
    setError('');
    setProgress(0);
    setSecs(0);
    cancelledRef.current = false;

    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      return fail('المتصفح ده مش بيدعم التسجيل. استخدم Chrome أو Safari حديث، أو ارفع ملف صوتي.');
    }
    if (!window.isSecureContext) {
      return fail('التسجيل بيشتغل على HTTPS بس. افتح الموقع بالرابط الآمن وجرّب تاني.');
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickMime();
      const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recRef.current = rec;
      chunksRef.current = [];

      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunksRef.current.push(e.data); };
      rec.onerror = () => fail('حصل خطأ في التسجيل — جرّب تاني.');
      rec.onstop = () => {
        const type = rec.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type });
        cleanup();
        if (cancelledRef.current) { setState('idle'); return; }
        if (!blob.size) return fail('التسجيل طلع فاضي — جرّب تاني.');
        upload(blob);
      };

      rec.start(1000);
      setState('recording');
      timerRef.current = setInterval(() => {
        setSecs((s) => {
          if (s + 1 >= MAX_SECONDS) { try { rec.stop(); } catch (e) {} return MAX_SECONDS; }
          return s + 1;
        });
      }, 1000);
    } catch (err) {
      const denied = err?.name === 'NotAllowedError' || err?.name === 'SecurityError';
      fail(denied
        ? 'المتصفح رفض إذن الميكروفون. من إعدادات الموقع في المتصفح اسمح بالميكروفون وجرّب تاني.'
        : `مش قادر أفتح الميكروفون (${err?.name || 'خطأ'}). اتأكد إن مفيش تطبيق تاني بيستخدمه.`);
    }
  }

  function stop() {
    try { recRef.current?.stop(); } catch (e) { fail('مش قادر أوقف التسجيل — جرّب تاني.'); }
  }

  function cancel() {
    cancelledRef.current = true;
    try { recRef.current?.stop(); } catch (e) {}
    cleanup();
    setState('idle');
    setSecs(0);
    setProgress(0);
  }

  function upload(blob) {
    setState('uploading');
    setProgress(0);
    const xhr = new XMLHttpRequest();
    const url = `/api/drafts/audio${caseId ? `?caseId=${encodeURIComponent(caseId)}` : ''}`;
    xhr.open('POST', url);
    xhr.setRequestHeader('Authorization', `Bearer ${getToken()}`);
    xhr.setRequestHeader('Content-Type', blob.type || 'audio/webm');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText || '{}'); } catch (e) {}
      if (xhr.status >= 200 && xhr.status < 300 && data.ok !== false) {
        setState('done');
        setSecs(0);
        onResult?.(data);
        return;
      }
      fail(data.message || (xhr.status === 401 ? 'الجلسة انتهت — سجّل الدخول تاني.' : `الرفع فشل (${xhr.status}).`));
    };
    xhr.onerror = () => fail('الشبكة قطعت أثناء رفع التسجيل — جرّب تاني.');
    xhr.send(blob);
  }

  const mmss = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;

  return (
    <div className="rounded-2xl border border-sand-200 bg-sand-50 p-3">
      {state === 'idle' && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={start} className="btn-primary gap-2">
            <span className="text-base">🎙</span> سجّل قرار الجلسة
          </button>
          <span className="text-xs text-ink-700/75">اضغط، اتكلم، وبعدين «إيقاف وحلّل» — التسجيل بيتبعت للسيرفر على طول.</span>
        </div>
      )}

      {state === 'recording' && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-bold text-red-700">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-600" />
            جارٍ التسجيل
          </span>
          <span className="font-mono text-sm font-bold text-ink-800" dir="ltr">{mmss}</span>
          <button type="button" onClick={stop} className="btn-gold">إيقاف وحلّل</button>
          <button type="button" onClick={cancel} className="btn-ghost">إلغاء</button>
        </div>
      )}

      {state === 'uploading' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-ink-700">
            <span>بنرفع التسجيل ونفرّغه…</span>
            <span dir="ltr">{progress}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-sand-200">
            <div className="h-full rounded-full bg-gold-400 transition-all" style={{ width: `${Math.max(progress, 4)}%` }} />
          </div>
        </div>
      )}

      {state === 'done' && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="badge bg-emerald-50 text-emerald-700">التسجيل اترفع واتفرّغ</span>
          <button type="button" className="btn-ghost" onClick={() => setState('idle')}>سجّل تاني</button>
        </div>
      )}

      {state === 'error' && (
        <div className="space-y-2">
          <div className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</div>
          <button type="button" className="btn-ghost" onClick={() => { setError(''); setState('idle'); }}>جرّب تاني</button>
        </div>
      )}

      {transcriber && !transcriber.ready && state === 'idle' && (
        <p className="mt-2 text-[11px] leading-5 text-amber-700">
          التفريغ الصوتي الحقيقي مش مفعّل على السيرفر لسه (محتاج مفتاح OpenAI). التسجيل هيترفع ويتحفظ، وباقي الخطوات جاهزة.
        </p>
      )}
    </div>
  );
}
