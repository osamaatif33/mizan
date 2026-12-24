# نشر ميزان على Render + MongoDB Atlas (المجاني بالكامل)

الهدف: لينك شغّال في نص ساعة من لحظة الموافقة. مفيش خطوة بتدفع فلوس.

---

## الجزء الأول: MongoDB Atlas (قاعدة البيانات)

1. افتح https://cloud.mongodb.com/ وسجّل دخول (Google أو إيميل).
2. **Create** → **M0 / Free** → اختار مزوّد وأقرب ريجن (AWS eu-central-1 أو eu-west-1 مناسب لمصر) → **Create Deployment**.
3. **Database Access → Add New Database User**:
   - Username: `mizan_app`
   - Password: **Generate Secure Password** وانسخه فورًا.
   - Role: `Read and write to any database`.
4. **Network Access → Add IP Address** → `0.0.0.0/0` (لأن Render بيدخل من IPs متغيّرة؛ ده مقبول لمشروع MVP).
5. **Database → Connect → Drivers** → انسخ الـconnection string:
   ```
   mongodb+srv://mizan_app:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
   ```
   غيّر `<password>` بالباسورد، وضيف اسم الداتابيز قبل علامة الاستفهام:
   ```
   mongodb+srv://mizan_app:PASS@cluster0.xxxxx.mongodb.net/mizan?retryWrites=true&w=majority
   ```

> لو الـcluster موجود بالفعل من مشروع تاني (AgriCore مثلاً): **متلمسش الداتابيز القديمة** — استخدم نفس الـconnection string وحدد `/mizan` كاسم داتابيز، أو اعمل user جديد ليه صلاحية على `mizan` بس.

---

## الجزء الثاني: Render (السيرفر)

الكود على GitHub: `osamaatif33/mizan` (private) وفيه `render.yaml` جاهز.

1. افتح https://dashboard.render.com/ وسجّل دخول.
2. **New → Blueprint** → اختار ريبو `mizan` → **Connect**.
   - لو الريبو مش ظاهر: **Configure account → GitHub → Install** وامنح صلاحية على الريبو.
3. Render هيقرأ `render.yaml` ويوري الخدمة `mizan` — اضغط **Apply**.
4. من صفحة الخدمة: **Environment → Add Environment Variable**:

| Key | Value |
| --- | --- |
| `MONGODB_URI` | connection string من Atlas |
| `JWT_SECRET` | أي نص طويل عشوائي (Render بيولّد واحد تلقائيًا لو سايبه) |
| `WHATSAPP_PROVIDER` | `mock` (بعدين `cloud`) |
| `WHATSAPP_VERIFY_TOKEN` | `mizan-verify` |
| `WHATSAPP_PHONE_NUMBER_ID` | من تطبيق ميتا |
| `WHATSAPP_WABA_ID` | من تطبيق ميتا |
| `WHATSAPP_TOKEN` | توكن ميتا |
| `AI_EXTRACTOR` | `rule` |

5. **Manual Deploy → Deploy latest commit** → استنى البيلد (٢–٤ دقايق أول مرة).
6. اللينك: `https://mizan-app.onrender.com` (لو الاسم محجوز، Render بيقترح اسم تاني — غيّره من Settings → Name).
7. أول تشغيل على داتابيز فاضية بيعمل **مكتب تجريبي** تلقائيًا: `demo@mizan.app` / `demo1234`.

### ملاحظات Render free
- الخدمة بتنام بعد ~١٥ دقيقة بدون استخدام؛ أول فتح بعد النوم بياخد ٣٠–٦٠ ثانية.
- مفيش تخزين دائم على القرص — كل حاجة في Atlas، وده اللي إحنا عاملينه.
- لو البيلد فشل: راجع اللوج، أغلب الأسباب `npm` مش لاقي الملفات (اتأكد إن الريبو كامل) أو نسخة Node.

---

## الجزء الثالث: التحقق بعد النشر

1. `https://<domain>/api/health` → `{"ok":true,"service":"mizan"}`.
2. افتح اللينك → دخول بالحساب التجريبي → الرئيسية فيها ٣ قضايا و٣ موكلين.
3. من شاشة «اعتماد القرارات» الصق قرار تجريبي → اتأكد إن المسودة ظهرت.
4. اضغط «اعتمد وابعت» → الرسالة تتسجل في «رسائل واتساب» جوه القضية (mock = مش بتتبعت فعليًا).
5. بعد ربط ميتا: `curl "https://<domain>/webhook/whatsapp?hub.mode=subscribe&hub.verify_token=mizan-verify&hub.challenge=12345"` لازم يرجع `12345`.

---

## الأخطاء الشائعة

| المشكلة | السبب | الحل |
| --- | --- | --- |
| البيلد بيفشل عند `vite build` | نسخة Node قديمة | `NODE_VERSION=22.11.0` في env |
| السيرفر بيقف عند البدء | `MONGODB_URI` غلط أو IP مش مسموح | راجع Atlas Network Access |
| `401` على كل الـAPI | `JWT_SECRET` اتغيّر بعد تسجيل الدخول | سجّل خروج ودخول تاني |
| Webhook بيرجع 403 | `WHATSAPP_VERIFY_TOKEN` مختلف بين ميتا والـenv | وحّد القيمة وأعد التحقق |
