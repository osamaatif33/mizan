#!/usr/bin/env bash
# اختبارات الجلسة الجديدة: كوكي HttpOnly + CSRF + إبطال فوري + قفل الحساب
set -u
BASE=http://localhost:4000
PASS=0; FAIL=0
ok() { echo "   PASS: $1"; PASS=$((PASS+1)); }
no() { echo "   FAIL: $1"; FAIL=$((FAIL+1)); }
chk() { if [ "$2" = "$3" ]; then ok "$1 ($3)"; else no "$1 — متوقع $3 وطلع $2"; fi; }

# اقفل أي سيرفر قديم على البورت
(command -v fuser >/dev/null && fuser -k 4000/tcp >/dev/null 2>&1) || true; sleep 1
(node server/dev-local.js > /tmp/auth-server.log 2>&1 &)
for i in $(seq 1 60); do sleep 1; curl -s $BASE/api/health | grep -q '"ok":true' && break; done

JAR=/tmp/auth-jar.txt; rm -f $JAR
echo "== ١) تسجيل الدخول بكوكي"
HEAD=$(curl -s -D - -o /dev/null -c $JAR -X POST $BASE/api/auth/login -H 'Content-Type: application/json' -d '{"email":"demo@mizan.app","password":"demo1234"}')
echo "$HEAD" | grep -qi 'set-cookie: mizan_session' && ok "كوكي الجلسة اتحط" || no "مفيش كوكي جلسة"
echo "$HEAD" | grep -qi 'httponly' && ok "الكوكي HttpOnly" || no "الكوكي مش HttpOnly"
echo "$HEAD" | grep -qi 'samesite=lax' && ok "الكوكي SameSite=Lax" || no "مفيش SameSite"
echo "$HEAD" | grep -qi 'set-cookie: mizan_csrf' && ok "كوكي CSRF موجود" || no "مفيش كوكي CSRF"
echo "$HEAD" | grep -qi 'secure' && ok "الكوكي Secure" || echo "   ملاحظة: محليًا على http مفيش Secure (على Render بيبقى Secure)"

echo "== ٢) القراءة بالكوكي"
chk "GET /api/cases بالكوكي" "$(curl -s -o /dev/null -w '%{http_code}' -b $JAR $BASE/api/cases)" "200"

echo "== ٣) CSRF"
chk "POST بدون هيدر CSRF" "$(curl -s -o /dev/null -w '%{http_code}' -b $JAR -X POST $BASE/api/clients -H 'Content-Type: application/json' -d '{"name":"x","phone":"01000000009"}')" "403"
CSRF=$(grep mizan_csrf $JAR | awk '{print $7}')
chk "POST مع هيدر CSRF" "$(curl -s -o /dev/null -w '%{http_code}' -b $JAR -X POST $BASE/api/clients -H 'Content-Type: application/json' -H "X-CSRF-Token: $CSRF" -d '{"name":"عميل CSRF","phone":"01000000009"}')" "201"
chk "POST بهيدر CSRF غلط" "$(curl -s -o /dev/null -w '%{http_code}' -b $JAR -X POST $BASE/api/clients -H 'Content-Type: application/json' -H 'X-CSRF-Token: wrong' -d '{"name":"x","phone":"01000000010"}')" "403"

echo "== ٤) إبطال الجلسة عند الخروج"
curl -s -b $JAR -X POST $BASE/api/auth/logout -H "X-CSRF-Token: $CSRF" > /dev/null
chk "استخدام الكوكي القديم بعد الخروج" "$(curl -s -o /dev/null -w '%{http_code}' -b $JAR $BASE/api/cases)" "401"

echo "== ٥) قفل الحساب بعد محاولات غلط"
JAR2=/tmp/auth-jar2.txt; rm -f $JAR2
for i in 1 2 3 4 5; do
  CODE=$(curl -s -o /tmp/lock.json -w '%{http_code}' -X POST $BASE/api/auth/login -H 'Content-Type: application/json' -d '{"email":"demo@mizan.app","password":"wrong"}')
done
chk "المحاولة الخامسة" "$CODE" "423"
echo "   رسالة: $(jq -r .error /tmp/lock.json)"
chk "دخول صحيح والحساب مقفول" "$(curl -s -o /dev/null -w '%{http_code}' -X POST $BASE/api/auth/login -H 'Content-Type: application/json' -d '{"email":"demo@mizan.app","password":"demo1234"}')" "423"

echo
echo "النتيجة: $PASS ناجح / $FAIL فاشل"
[ "$FAIL" -eq 0 ]
