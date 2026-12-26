#!/usr/bin/env bash
# تدقيق أمان + صحة بيانات على السيرفر المحلي (in-memory mongo)
set -u
BASE=http://localhost:4000
PASS=0; FAIL=0
ok() { echo "   PASS: $1"; PASS=$((PASS+1)); }
no() { echo "   FAIL: $1"; FAIL=$((FAIL+1)); }
chk() { if [ "$2" = "$3" ]; then ok "$1 ($3)"; else no "$1 — متوقع $3 وطلع $2"; fi; }

# اقفل أي سيرفر قديم على البورت
(command -v fuser >/dev/null && fuser -k 4000/tcp >/dev/null 2>&1) || true; sleep 1
(node server/dev-local.js > /tmp/audit-server.log 2>&1 &)
for i in $(seq 1 60); do sleep 1; curl -s $BASE/api/health | grep -q '"ok":true' && break; done

TA=$(curl -s -X POST $BASE/api/auth/token -H 'Content-Type: application/json' -d '{"email":"demo@mizan.app","password":"demo1234"}' | jq -r .token)
A="Authorization: Bearer $TA"
BMAIL="b$RANDOM@test.app"
curl -s -o /dev/null -X POST $BASE/api/auth/register -H 'Content-Type: application/json' -d "{\"officeName\":\"مكتب ب\",\"name\":\"محامي ب\",\"email\":\"$BMAIL\",\"password\":\"test1234\"}"
TB=$(curl -s -X POST $BASE/api/auth/token -H 'Content-Type: application/json' -d "{\"email\":\"$BMAIL\",\"password\":\"test1234\"}" | jq -r .token)
B="Authorization: Bearer $TB"

echo "== ١) رؤوس الأمان"
H=$(curl -sI $BASE/api/health)
echo "$H" | grep -qi 'content-security-policy' && ok "CSP موجود" || no "مفيش CSP"
echo "$H" | grep -qi 'strict-transport-security' && ok "HSTS موجود" || no "مفيش HSTS"
echo "$H" | grep -qi 'x-frame-options' && ok "X-Frame-Options موجود" || no "مفيش X-Frame-Options"
echo "$H" | grep -qi 'x-content-type-options: nosniff' && ok "nosniff موجود" || no "مفيش nosniff"
echo "$H" | grep -qi 'referrer-policy' && ok "Referrer-Policy موجود" || no "مفيش Referrer-Policy"
echo "$H" | grep -qi 'x-powered-by' && no "X-Powered-By ظاهر" || ok "X-Powered-By مخفي"

echo "== ٢) IDOR: مكتب ب يحاول يوصل لبيانات مكتب أ"
CASE_A=$(curl -s "$BASE/api/cases" -H "$A" | jq -r '.[0]._id')
CLIENT_A=$(curl -s "$BASE/api/clients" -H "$A" | jq -r '.[0]._id')
DRAFT_A=$(curl -s "$BASE/api/drafts?status=pending" -H "$A" | jq -r '.[0]._id // empty')
chk "قضية مكتب أ من حساب ب" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/cases/$CASE_A" -H "$B")" "404"
chk "تعديل قضية مكتب أ" "$(curl -s -o /dev/null -w '%{http_code}' -X PATCH "$BASE/api/cases/$CASE_A" -H "$B" -H 'Content-Type: application/json' -d '{"title":"hacked"}')" "404"
chk "تعديل موكل مكتب أ" "$(curl -s -o /dev/null -w '%{http_code}' -X PATCH "$BASE/api/clients/$CLIENT_A" -H "$B" -H 'Content-Type: application/json' -d '{"name":"hacked"}')" "404"
[ -n "$DRAFT_A" ] && chk "اعتماد مسودة مكتب أ" "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/drafts/$DRAFT_A/approve" -H "$B" -H 'Content-Type: application/json' -d '{}')" "404"
chk "قضايا مكتب أ من حساب ب (قايمة)" "$(curl -s "$BASE/api/cases" -H "$B" | jq 'length')" "0"

echo "== ٣) تسريب وسائط (تسجيل صوت/صورة)"
printf '\x1a\x45\xdf\xa3fake-audio-bytes-for-test' > /tmp/audit-audio.webm
MEDIA=$(curl -s -X POST $BASE/api/drafts/audio -H "$A" -H 'Content-Type: audio/webm' --data-binary @/tmp/audit-audio.webm | jq -r '.mediaUrl // empty')
if [ -n "$MEDIA" ]; then
  chk "ملف مكتب أ بدون توكن" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE$MEDIA")" "401"
  chk "ملف مكتب أ من حساب ب" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE$MEDIA" -H "$B")" "404"
  chk "ملف مكتب أ من صاحبه" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE$MEDIA" -H "$A")" "200"
else
  no "مقدرتش أرفع تسجيل للاختبار"
fi

echo "== ٤) NoSQL injection"
chk "دخول بكائن بدل إيميل" "$(curl -s -o /dev/null -w '%{http_code}' -X POST $BASE/api/auth/login -H 'Content-Type: application/json' -d '{"email":{"$ne":null},"password":{"$ne":null}}')" "401"
chk "فلتر حالة بكائن" "$(curl -s -g -o /dev/null -w '%{http_code}' "$BASE/api/cases?status[\$ne]=x" -H "$A")" "200"
chk "معرّف مش ObjectId" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/cases/not-an-id" -H "$A")" "400"

echo "== ٥) رفع ملفات"
head -c 3000 /dev/urandom > /tmp/bad.bin
chk "ملف عشوائي كصوت" "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/drafts/audio" -H "$A" -H 'Content-Type: audio/webm' --data-binary @/tmp/bad.bin)" "415"
B64=$(base64 -w0 /tmp/bad.bin)
chk "ملف عشوائي base64" "$(curl -s -o /dev/null -w '%{http_code}' -X POST $BASE/api/drafts/upload -H "$A" -H 'Content-Type: application/json' -d "{\"dataBase64\":\"$B64\",\"mimeType\":\"image/png\"}")" "415"

echo "== ٦) XSS: تخزين اسم فيه سكربت"
XSS=$(curl -s -X POST $BASE/api/clients -H "$A" -H 'Content-Type: application/json' -d '{"name":"<script>alert(1)</script>","phone":"01000000123"}')
echo "   $(echo "$XSS" | jq -c '{name}')"
echo "$XSS" | jq -e '.name == "<script>alert(1)</script>"' >/dev/null && ok "الاسم اتخزن كنص عادي (React بيهربها في العرض)" || no "الاسم اتغير"

echo "== ٧) rate limit على الدخول"
for i in $(seq 1 12); do code=$(curl -s -o /dev/null -w '%{http_code}' -X POST $BASE/api/auth/login -H 'Content-Type: application/json' -d '{"email":"demo@mizan.app","password":"wrong"}'); done
chk "بعد ١٢ محاولة غلط" "$code" "429"

echo "== ٨) توكن مزور"
chk "توكن معدّل" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/cases" -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.bad')" "401"

echo "== ٩) اللوجز مفيهاش بيانات موكلين"
if grep -q '201111111111\|أحمد سعيد' /tmp/audit-server.log; then no "لقيت رقم/اسم موكل في اللوج"; else ok "مفيش أرقام أو أسماء موكلين في اللوج"; fi

echo
echo "النتيجة: $PASS ناجح / $FAIL فاشل"
[ "$FAIL" -eq 0 ]
