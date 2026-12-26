#!/usr/bin/env bash
# اختبار: نص عن قضية مش مسجلة → مفيش ربط ومفيش مسودة، ومعاه اقتراحات.
set -u
BASE=http://localhost:4000
PASS=0; FAIL=0
ok() { echo "   PASS: $1"; PASS=$((PASS+1)); }
no() { echo "   FAIL: $1"; FAIL=$((FAIL+1)); }

# اقفل أي سيرفر قديم على البورت
(command -v fuser >/dev/null && fuser -k 4000/tcp >/dev/null 2>&1) || true; sleep 1
(node server/dev-local.js > /tmp/unmatched-server.log 2>&1 &)
for i in $(seq 1 60); do sleep 1; curl -s $BASE/api/health | grep -q '"ok":true' && break; done

TOKEN=$(curl -s -X POST $BASE/api/auth/token -H 'Content-Type: application/json' -d '{"email":"demo@mizan.app","password":"demo1234"}' | jq -r .token)
A="Authorization: Bearer $TOKEN"

echo "== 0) عدد المسودات قبل"
BEFORE=$(curl -s "$BASE/api/drafts" -H "$A" | jq 'length')
echo "   $BEFORE"

echo "== 1) نص عن قضية رقم 9999 لسنة 2030 (مش موجودة)"
RES=$(curl -s -X POST $BASE/api/drafts/intake -H "$A" -H 'Content-Type: application/json' \
  -d '{"sourceType":"voice","text":"النهاردة في محكمة الزقازيق القضية رقم 9999 لسنة 2030 اتأجلت لجلسة 5/3/2027 للمرافعة"}')
echo "   $(echo "$RES" | jq -c '{unmatched, message, suggestions: (.suggestions | length)}')"
echo "$RES" | jq -e '.unmatched == true' >/dev/null && ok "اتعلم كـ«قضية مش مسجلة»" || no "مفيش علم unmatched"
echo "$RES" | jq -e '.draft == null' >/dev/null && ok "مفيش مسودة اتعملت" || no "اتعملت مسودة رغم إن القضية مش موجودة"

echo "== 2) عدد المسودات بعد"
AFTER=$(curl -s "$BASE/api/drafts" -H "$A" | jq 'length')
echo "   $AFTER"
[ "$BEFORE" = "$AFTER" ] && ok "عدد المسودات مازال $BEFORE" || no "العدد اتغير من $BEFORE لـ $AFTER"

echo "== 3) اقتراحات قريبة موجودة"
echo "$RES" | jq -e '(.suggestions | length) > 0' >/dev/null && ok "فيه اقتراحات من مكتبه" || no "مفيش اقتراحات"

echo "== 4) نص عن قضية موجودة (1234 لسنة 2026) — لازم يتربط"
RES2=$(curl -s -X POST $BASE/api/drafts/intake -H "$A" -H 'Content-Type: application/json' \
  -d '{"sourceType":"voice","text":"القضية رقم 1234 لسنة 2026 اتأجلت لجلسة 30/12/2026 للمرافعة"}')
echo "   $(echo "$RES2" | jq -c '{unmatched: (.unmatched // false), case: .draft.caseId, note: .caseNote}')"
echo "$RES2" | jq -e '.draft.caseId != null' >/dev/null && ok "اتربطت بقضية موجودة" || no "ماتربطتش"

echo "== 5) حالة التفريغ"
curl -s "$BASE/api/drafts/transcriber" -H "$A" | jq -c .

echo "== 6) تسجيل صوت بدون مفتاح — رسالة واضحة مش سبينر"
printf '\x1a\x45\xdf\xa3' > /tmp/fake.webm; head -c 20000 /dev/urandom >> /tmp/fake.webm
AUD=$(curl -s -X POST "$BASE/api/drafts/audio" -H "$A" -H 'Content-Type: audio/webm' --data-binary @/tmp/fake.webm)
echo "   $(echo "$AUD" | jq -c '{ok, needsKey, message}')"
echo "$AUD" | jq -e '.needsKey == true' >/dev/null && ok "بيرجّع needsKey مع رسالة" || no "مفيش رسالة needsKey"

echo
echo "النتيجة: $PASS ناجح / $FAIL فاشل"
[ "$FAIL" -eq 0 ]
