# خطوات إنشاء تطبيق واتساب Cloud API (ميتا مباشرة)

كل الخطوات مجانية ومحتاجة حساب فيسبوك/ميتا + موبايل عليه واتساب. مفيش كارت ائتمان.

1. افتح https://developers.facebook.com/ وسجّل كمطوّر (Get Started).
2. من Dashboard → **Create app** → اسم التطبيق (مثال: Mizan) → use case: **Connect with customers via WhatsApp**.
3. اختار **Business portfolio** (لو مفيش، اعمل واحد جديد باسم المكتب).
4. من صفحة «Quickstart / API Setup»:
   - هتلاقي **Test number** مجاني جاهز (رقم ميتا التجريبي).
   - **Phone number ID** و**WhatsApp Business Account ID (WABA ID)** مكتوبين فوق.
   - زرار **Generate access token** → توكن مؤقت (٢٤ ساعة) للتجربة.
5. في «To» ضيف رقم موبايلك (أو رقم أي حد هيستقبل التجربة) واضغط Send message للتأكد.
6. ابعت القيم الثلاثة: `Phone number ID` + `WABA ID` + `Access token`.
7. القوالب: WhatsApp Manager → Message templates → Create template → الفئة **Utility** → اكتب النص بالمتغيرات {{1}} {{2}} → Submit (المراجعة عادة دقايق).
8. Webhook: App Dashboard → WhatsApp → Configuration → Callback URL = `https://<domain>/webhook/whatsapp` و Verify token = نفس `WHATSAPP_VERIFY_TOKEN` → Subscribe لحقل `messages`.

ملاحظات:
- الرقم التجريبي بيبعت لحد ٥ أرقام موثّقة في التطبيق.
- التوكن المؤقت بيخلص بعد ٢٤ ساعة؛ للإنتاج بتحتاج System User token دائم.
- الرسائل اللي بتبدأ من البزنس (تحديث/تذكير) لازم قالب معتمد. الردود داخل نافذة ٢٤ ساعة نص عادي.
