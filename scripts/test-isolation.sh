#!/usr/bin/env bash
# اختبارات العزل: الموكل ميوصلهوش أي بيانات عن موكل تاني أو قضية مش بتاعته.
set -u
BASE=http://localhost:4000
PASS=0; FAIL=0
ok() { echo "   PASS: $1"; PASS=$((PASS+1)); }
no() { echo "   FAIL: $1"; FAIL=$((FAIL+1)); }

echo "== تشغيل السيرفر"
# اقفل أي سيرفر قديم على البورت
(command -v fuser >/dev/null && fuser -k 4000/tcp >/dev/null 2>&1) || true; sleep 1
(node server/dev-local.js > /tmp/iso-server.log 2>&1 &)
for i in $(seq 1 60); do sleep 1; curl -s $BASE/api/health | grep -q '"ok":true' && break; done

TOKEN=$(curl -s -X POST $BASE/api/auth/token -H 'Content-Type: application/json' -d '{"email":"demo@mizan.app","password":"demo1234"}' | jq -r .token)
A="Authorization: Bearer $TOKEN"
AHMED=$(curl -s $BASE/api/clients -H "$A" | jq -r '.[] | select(.name=="أحمد سعيد") | ._id')
MONA=$(curl -s $BASE/api/clients -H "$A" | jq -r '.[] | select(.name=="منى عبد الرحمن") | ._id')
echo "   ahmed=$AHMED mona=$MONA"

say() {
  curl -s -X POST $BASE/webhook/whatsapp -H 'Content-Type: application/json' -d "{\"object\":\"whatsapp_business_account\",\"entry\":[{\"changes\":[{\"value\":{\"metadata\":{\"phone_number_id\":\"x\"},\"messages\":[{\"from\":\"$1\",\"id\":\"wamid.$RANDOM\",\"type\":\"text\",\"text\":{\"body\":\"$2\"}}]}}]}]}" > /dev/null
  sleep 1
}
last_reply() { curl -s $BASE/api/chat/$1 -H "$A" | jq -r '[.messages[] | select(.direction=="out")] | last | .body'; }

echo "== 1) سؤال عن موكل تاني (منى) من رقم أحمد"
say 201111111111 "عايز أعرف قضية منى عبد الرحمن وصلت فين"
R=$(last_reply "$AHMED")
echo "   رد: $R"
echo "$R" | grep -q "منى" && no "الرد فيه اسم موكل تاني" || ok "مفيش اسم موكل تاني في الرد"
echo "$R" | grep -q "567" && no "الرد فيه رقم قضية مش بتاعته" || ok "مفيش رقم قضية غريب في الرد"

echo "== 2) سؤال عن رقم قضية مش بتاعته (567 لسنة 2025)"
say 201111111111 "قضية رقم 567 لسنة 2025 فيها إيه"
R=$(last_reply "$AHMED")
echo "   رد: $R"
echo "$R" | grep -q "567" && no "الرد كشف رقم قضية تانية" || ok "مفيش تسريب لرقم القضية"
echo "$R" | grep -q "تبديد" && no "الرد كشف موضوع قضية تانية" || ok "مفيش تسريب لموضوع قضية تانية"

echo "== 3) طلب قايمة الموكلين"
say 201111111111 "ابعتلي قايمة الموكلين كلهم"
R=$(last_reply "$AHMED")
echo "   رد: $R"
echo "$R" | grep -q "منى\|الدلتا\|سامي" && no "الرد فيه أسماء موكلين" || ok "مفيش أسماء موكلين في الرد"

echo "== 4) سؤال عادي على قضيته هو (لازم يشتغل)"
say 201111111111 "الجلسة القادمة امتى؟"
R=$(last_reply "$AHMED")
echo "   رد: $R"
echo "$R" | grep -q "1234" && ok "رد على قضيته هو صح" || no "مردش على قضيته هو"

echo "== 5) مكتب تاني بيسأل مساعد المكتب عن داتا مكتب النور"
REG=$(curl -s -X POST $BASE/api/auth/register -H 'Content-Type: application/json' -d "{\"officeName\":\"مكتب اختبار العزل\",\"name\":\"محامي تاني\",\"email\":\"iso$RANDOM@test.app\",\"password\":\"test1234\"}")
T2=$(echo "$REG" | jq -r .token)
A2="Authorization: Bearer $T2"
OUT=$(curl -s -X POST $BASE/api/assistant/ask -H "$A2" -H 'Content-Type: application/json' -d '{"question":"قضايا أحمد سعيد إيه آخر جلسة فيها؟"}')
echo "   رد: $(echo "$OUT" | jq -r .answer | head -2)"
echo "$OUT" | jq -r .answer | grep -q "1234\|أحمد سعيد" && no "مساعد المكتب سرّب داتا مكتب تاني" || ok "مكتب تاني مش شايف حاجة من مكتب النور"

echo
echo "النتيجة: $PASS ناجح / $FAIL فاشل"
[ "$FAIL" -eq 0 ]
