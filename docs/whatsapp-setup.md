# تشغيل واتساب الحقيقي على ميزان (WhatsApp Cloud API من ميتا مباشرة)

كل اللي تحت مجاني: مفيش اشتراك شهري، ومفيش BSP (مش Twilio ولا 360dialog). بتدفع بس لكل رسالة بعد الحد المجاني.

آخر تحديث للمعلومات دي: ٢٤ ديسمبر ٢٠٢٦ — المصادر في آخر الملف.

---

## ١) إيه اللي بيتطلب من صاحب المكتب؟

| المطلوب | مين يعمله | ملاحظات |
| --- | --- | --- |
| حساب فيسبوك شخصي | صاحب المكتب | أي حساب قديم شغّال؛ هو اللي بيملك التطبيق |
| تسجيل مطوّر على developers.facebook.com | صاحب المكتب | دقيقة واحدة، بموافقة على شروط ميتا |
| Business portfolio (حافظة أعمال) | صاحب المكتب | ممكن تكون موجودة لو عنده صفحة فيسبوك/انستجرام بزنس |
| رقم موبايل مخصص للمكتب | صاحب المكتب | **مهم:** رقم مش مستخدم على واتساب عادي. لو مستخدم لازم يتشال من واتساب الأول |
| موافقة العميل (opt-in) على استقبال رسايل واتساب | المكتب | مطلوبة بسياسة واتساب للأعمال، بتتاخد في عقد الأتعاب أو رسالة |

النظام (ميزان) مش محتاج من صاحب المكتب غير ٣ قيم في الآخر: `Phone number ID` و `WABA ID` و `Access token`.

---

## ٢) إنشاء التطبيق وأخذ رقم تجريبي مجاني

1. افتح https://developers.facebook.com/ → **Get Started** → سجّل مطوّر.
2. **My Apps → Create app** → اسم التطبيق (مثال: Mizan) → use case: **Connect with customers via WhatsApp**.
3. اختار **Business portfolio** (أو اعمل واحدة جديدة باسم المكتب).
4. بعد الإنشاء، هتتحوّل لصفحة **Quickstart / API Setup**. **ميتا بتعمل رقم اختبار مجاني وتُسجّله تلقائيًا** في الخطوة دي — مش محتاج تشتري خط عشان تجرب.
5. من نفس الصفحة:
   - **Phone number ID** (رقم طويل) — ده اللي بيتحط في `WHATSAPP_PHONE_NUMBER_ID`.
   - **WhatsApp Business Account ID (WABA ID)** — بيتحط في `WHATSAPP_WABA_ID`.
   - **Generate access token** — توكن مؤقت ٢٤ ساعة للتجربة (`WHATSAPP_TOKEN`).
6. في خانة **To** ضيف رقم الموبايل اللي هيستقبل التجربة (رقمك أو رقم شريك)، وأكّد الكود اللي هيوصله.
7. ابعت رسالة تجريبية من الزرار اللي جنب الرقم — لو وصلت، الربط سليم.

### حدود الرقم التجريبي
- بيبعت لعدد محدود من الأرقام (٥ أرقام) لازم تضيفها وتأكدها في لوحة التطبيق.
- أي رقم مش مضاف بيرجع خطأ `131030 — Recipient phone number not in allowed list`.
- الرقم التجريبي **مش** بيتحول لرقم حقيقي؛ للإنتاج بتضيف رقم المكتب كـ business phone number.

---

## ٣) ربط ميزان بالـwebhook

1. في لوحة التطبيق: **WhatsApp → Configuration → Webhook → Edit**.
2. **Callback URL**: `https://<your-app>.onrender.com/webhook/whatsapp`
3. **Verify token**: نفس قيمة `WHATSAPP_VERIFY_TOKEN` في `.env` (الافتراضي `mizan-verify`).
4. اضغط **Verify and save** — ميزان بيرد على تحدي `hub.challenge` تلقائيًا.
5. اشترك في الحقل **messages** (وبتفيد `message_template_status_update` لو عايز إشعارات اعتماد القوالب).

بعد كده في `.env`:

```
WHATSAPP_PROVIDER=cloud
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_WABA_ID=...
WHATSAPP_TOKEN=...
WHATSAPP_VERIFY_TOKEN=...
```

---

## ٤) القوالب (Utility) — شروط الموافقة

- الفئة **Utility** = رسالة مرتبطة بإجراء أو طلب من المستخدم، **بدون أي محتوى دعائي**. لو فيها عرض أو ترويج بتتحول Marketing (أغلى ١٨ مرة في مصر).
- المكوّنات المسموحة: هيدر اختياري، **بودي واحد إجباري**، فوتر اختياري، حتى ١٠ أزرار.
- أي متغير `{{1}}` لازم معاه **قيمة نموذجية (sample)** وقت التقديم.
- **مدة المراجعة: حتى ٢٤ ساعة** (غالبًا دقايق). بعد القرار بيجيلك إشعار في WhatsApp Manager + إيميل + webhook `message_template_status_change`.
- الحالة بعد الموافقة: `Active - Quality pending`، وتقدر تبعت على طول.
- مرفوض؟ عدّل وأعد التقديم أو اعترض.
- الاسم واللغة: سمّي القوالب بأسماء واضحة (`client_update`, `hearing_alert`, `fee_reminder`) ولغة `ar`.

### القوالب الجاهزة (انسخها زي ما هي)

**1. `client_update` — تحديث موكل بعد الجلسة**
```
أستاذ/ة {{1}}، تحديث قضيتكم رقم {{2}}: {{3}}. الجلسة القادمة: {{4}}. للاستفسار رد على هذه الرسالة — {{5}}.
```
samples: `أحمد سعيد` / `1234 لسنة 2026` / `تأجيل للمرافعة` / `الأربعاء 30 ديسمبر 2026` / `مكتب النور للمحاماة`

**2. `hearing_alert` — تنبيه جلسة للمحامي**
```
تذكير بجلسة {{1}} في {{2}} — القضية رقم {{3}} ({{4}}). يرجى مراجعة ملف القضية.
```
samples: `غدًا الثلاثاء 30 ديسمبر` / `محكمة الزقازيق الابتدائية` / `1234 لسنة 2026` / `أحمد سعيد`

**3. `fee_reminder` — تذكير أتعاب**
```
أستاذ/ة {{1}}، تذكير ودّي من {{2}} بخصوص أتعاب القضية رقم {{3}} بمبلغ {{4}} جنيه، والمستحقة بتاريخ {{5}}. شكرًا لتعاونكم.
```
samples: `منى عبد الرحمن` / `مكتب النور للمحاماة` / `567 لسنة 2025` / `12000` / `الثلاثاء 22 ديسمبر 2026`

> ملاحظة: القوالب دي للرسائل اللي **بيبدأها المكتب**. الرد على سؤال موكل داخل نافذة الـ٢٤ ساعة نص عادي بدون قالب.

---

## ٥) الانتقال للإنتاج (بعد أول مكتب بيدفع)

1. **رقم حقيقي**: أضف رقم المكتب كـ business phone number، سجّله، وأكّد الكود (SMS أو مكالمة).
2. **اسم العرض (Display name)**: بيتراجع من ميتا؛ لازم يطابق اسم المكتب.
3. **توكن دائم**: اعمل **System User** في Business Settings وصلاحياته على الـWABA، وولّد توكن طويل الأجل بدل المؤقت.
4. **التحقق من النشاط التجاري (Business Verification)**: مطلوب مع التوسّع (حدود إرسال أعلى وأسماء عرض) — بيرفع مستندات الشركة/السجل التجاري.
5. **وسيلة دفع في Billing Hub**: بدونها ميتا بتسلّم داخل الحد المجاني بس وتقف بعده.

---

## ٦) التكلفة (مصر — rate card ميتا الرسمي، ساري ١ أكتوبر ٢٠٢٦)

| الفئة | لكل رسالة (USD) | يعني |
| --- | --- | --- |
| Utility | $0.0036 | ~٠.١٩ جنيه — تحديث الموكل وتذكير الأتعاب |
| Service | $0.0036 | ~٠.١٩ جنيه — بعد أول ١٠٠٠ رسالة خدمة مجانية لكل رقم كل شهر |
| Marketing | $0.0644 | ~٣.٤ جنيه — لو القالب اتصنّف تسويقي |
| Authentication-International | $0.065 | ~٣.٤ جنيه |

- **١٠٠٠ رسالة خدمة مجانية لكل رقم كل شهر**، بدون ترحيل للشهر اللي بعده.
- الرسائل اللي بتبعت **من العميل للمكتب** مجانية.
- مفيش اشتراك شهري ولا رسوم على الرقم التجريبي.

---

## المصادر

- Get started (Cloud API): https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started
- Business phone numbers (الرقم التجريبي + شروط التسجيل): https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/phone-numbers
- Template review (مدة الموافقة + samples): https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-review
- Template categorization (Utility vs Marketing + أمثلة): https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization
- Utility templates (المكوّنات): https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/utility-templates/utility-templates
- Pricing + rate cards: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing
- سياسة واتساب للأعمال (opt-in): https://business.whatsapp.com/policy
