# ميزان — وكيل مكتب المحاماة على واتساب

MVP لمنتج موجه للمحامي الفردي والمكاتب الصغيرة: المحامي يبعت فويس نوت أو صورة قرار الجلسة على واتساب، النظام يستخرج القرار والموعد القادم ورقم القضية، المحامي يراجع ويعتمد بضغطة، والموكل بياخد تحديث جاهز على واتساب. وكمان تذكيرات الجلسات والأتعاب.

## الستاك

| الطبقة | التقنية |
| --- | --- |
| الواجهة | React 18 + Vite + Tailwind (عربي RTL) |
| الخادم | Node.js + Express |
| قاعدة البيانات | MongoDB + Mongoose |
| اللحظي | Socket.IO (إشعارات القرارات والجلسات) |
| الأمان | JWT + bcrypt + أدوار + عزل بيانات كل مكتب (`officeId` على كل استعلام) |
| واتساب | WhatsApp Cloud API (ميتا مباشرة) — ومزوّد `mock` للتطوير |

## التشغيل محليًا

```bash
cd server && npm install
cd ../web && npm install && npm run build
cd ../server && node dev-local.js      # يشغّل MongoDB في الذاكرة + يزرع بيانات تجريبية
```

افتح http://localhost:4000 — حساب تجريبي: `demo@mizan.app` / `demo1234`.

## المسار الكامل (شغّال بالمزوّد التجريبي)

1. المحامي يبعت قرار (فويس/صورة/نص) → `POST /webhook/whatsapp` أو شاشة «استقبال قرار».
2. `services/extract.js` يستخرج: القرار، نوعه، الموعد القادم، رقم القضية، المحكمة، ونسبة ثقة.
3. يتعمل **مسودة** تظهر للمحامي لحظيًا (Socket.IO) في شاشة «اعتماد القرارات»، ويقدر يعدّل أي حقل والرسالة.
4. «اعتمد وابعت» → يسجّل الجلسة، يحدّث موعد القضية، ويبعت القالب `hearing_update` للموكل ويوثّق الرسالة.
5. تذكيرات الأتعاب: `fee_reminder` بضغطة من شاشة الأتعاب.
6. تذكير الجلسات تلقائيًا قبل ٢٤ ساعة (cron كل ١٠ دقايق).

## التحويل لواتساب حقيقي (Cloud API)

املأ في متغيرات البيئة:

```
WHATSAPP_PROVIDER=cloud
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_TOKEN=...
WHATSAPP_VERIFY_TOKEN=...
```

ويبقى webhook على `https://<domain>/webhook/whatsapp`. القيم دي بتتجاب من تطبيق ميتا (Meta app بحالة استخدام WhatsApp).

- خطوات واتساب كاملة + القوالب الجاهزة + التكلفة: `docs/whatsapp-setup.md`
- خطوات النشر على Render + Atlas: `docs/deploy.md`

### القوالب المطلوبة (utility)

**hearing_update** — تحديث جلسة
```
أستاذ/ة {{1}}، تحديث قضيتكم: {{2}}. لأي استفسار رد على الرسالة.
```

**fee_reminder** — تذكير أتعاب
```
أستاذ/ة {{1}}، تذكير ودّي بخصوص أتعاب القضية بمبلغ {{2}} جنيه، والمستحقة {{3}}.
```

الرسائل اللي بترد على سؤال موكل داخل نافذة ٢٤ ساعة مش محتاجة قالب.

## أسعار ميتا (مصر، من rate card الرسمي، ساري ١ أكتوبر ٢٠٢٦)

| الفئة | لكل رسالة (USD) | ≈ جنيه |
| --- | --- | --- |
| Utility | $0.0036 | ~٠.١٩ |
| Service | $0.0036 (بعد ١٠٠٠ مجانية/شهر لكل رقم) | ~٠.١٩ |
| Marketing | $0.0644 | ~٣.٤ |
| Authentication-International | $0.065 | ~٣.٤ |

المصدر: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing

## اللي لسه mock

- **الصوت (Whisper) وOCR**: الواجهات جاهزة في `AI_TRANSCRIBER` / `AI_OCR` لكن مفعّلة على `mock`. الاستخراج شغّال على النص (من المحامي مباشرة أو من transcript).
- **الرد الذكي على أسئلة الموكلين (RAG)**: مرحلة ٢ في الخطة.

## هيكل المشروع

```
server/src
  models/       Office, User, Client, Case, Hearing, DecisionDraft, Fee, MessageLog
  routes/       auth, clients, cases, drafts, fees, stats, webhook
  services/     extract.js (المستخرج العربي), intake.js, reminders.js, whatsapp/{mock,cloud}
web/src
  pages/        Login, Dashboard, Approvals, Cases, CaseDetail, Clients, Fees, Settings
```
