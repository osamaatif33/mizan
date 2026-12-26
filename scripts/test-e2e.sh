#!/usr/bin/env bash
# اختبار شامل محلي: كل رحلة المستخدم من أول الدخول لآخر رد على الموكل.
set -u
BASE=http://localhost:4000
j() { jq -c "$@"; }

echo "== 0) تشغيل السيرفر"
# اقفل أي سيرفر قديم على البورت
(command -v fuser >/dev/null && fuser -k 4000/tcp >/dev/null 2>&1) || true; sleep 1
(node server/dev-local.js > /tmp/e2e-server.log 2>&1 &)
for i in $(seq 1 60); do sleep 1; curl -s $BASE/api/health | grep -q '"ok":true' && { echo "   up in ${i}s"; break; }; done

echo "== 1) تسجيل الدخول"
TOKEN=$(curl -s -X POST $BASE/api/auth/token -H 'Content-Type: application/json' -d '{"email":"demo@mizan.app","password":"demo1234"}' | jq -r .token)
[ -n "$TOKEN" ] && echo "   ok" || { echo "   FAIL"; exit 1; }
AUTH="Authorization: Bearer $TOKEN"

echo "== 2) إضافة قضية جديدة بموكل جديد"
NEW=$(curl -s -X POST $BASE/api/cases -H "$AUTH" -H 'Content-Type: application/json' \
 -d '{"caseNumber":"777 لسنة 2027","title":"نزاع إيجار محل","court":"محكمة الزقازيق الابتدائية","type":"مدني","clientName":"سامي فؤاد","clientPhone":"01099998888","opposingParty":"مالك العقار"}')
CASE_ID=$(echo "$NEW" | jq -r ._id); CLIENT_ID=$(echo "$NEW" | jq -r .clientId._id)
echo "   case=$CASE_ID client=$CLIENT_ID"

echo "== 3) قرار نصي → مسودة"
D=$(curl -s -X POST $BASE/api/drafts/intake -H "$AUTH" -H 'Content-Type: application/json' \
 -d "{\"caseId\":\"$CASE_ID\",\"sourceType\":\"voice\",\"text\":\"النهاردة في محكمة الزقازيق القضية رقم 777 لسنة 2027 اتأجلت لجلسة 15/1/2027 للمرافعة\"}")
echo "   extracted: $(echo "$D" | jq -c '.draft.extracted | {decisionType,nextDate,caseNumber,confidence}')"

echo "== 4) رفع صورة قرار → مسودة"
# صورة PNG حقيقية 1x1 — الفحص بقى بيتأكد من البايتات نفسها
printf '\x89\x50\x4e\x47\x0d\x0a\x1a\x0a\x00\x00\x00\x0d\x49\x48\x44\x52\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\x0a\x49\x44\x41\x54\x78\x9c\x63\x00\x01\x00\x00\x05\x00\x01\x0d\x0a\x2d\xb4\x00\x00\x00\x00\x49\x45\x4e\x44\xae\x42\x60\x82' > /tmp/e2e.png
B64=$(base64 -w0 /tmp/e2e.png)
U=$(curl -s -X POST $BASE/api/drafts/upload -H "$AUTH" -H 'Content-Type: application/json' \
 -d "{\"caseId\":\"$CASE_ID\",\"sourceType\":\"image\",\"filename\":\"decision.png\",\"mimeType\":\"image/png\",\"dataBase64\":\"$B64\",\"text\":\"صورة قرار: حجزت المحكمة القضية للحكم بجلسة 20/2/2027\"}")
echo "   media: $(echo "$U" | jq -r '.draft.mediaUrl')  decision: $(echo "$U" | jq -r '.draft.extracted.decisionType')"

echo "== 5) اعتماد أول مسودة → تحديث الموكل + تحديث موعد القضية"
DRAFT=$(curl -s "$BASE/api/drafts?status=pending" -H "$AUTH" | jq -r '[.[]|select(.caseId.caseNumber=="777 لسنة 2027")][0]._id')
AP=$(curl -s -X POST "$BASE/api/drafts/$DRAFT/approve" -H "$AUTH" -H 'Content-Type: application/json' -d '{}')
echo "   status=$(echo "$AP" | jq -r .draft.status) provider=$(echo "$AP" | jq -r .send.provider) next=$(curl -s $BASE/api/cases/$CASE_ID -H "$AUTH" | jq -r .case.nextHearingAt)"

echo "== 6) رسالة من الموكل → رد تلقائي من بيانات القضية"
curl -s -X POST $BASE/webhook/whatsapp -H 'Content-Type: application/json' -d "{\"object\":\"whatsapp_business_account\",\"entry\":[{\"changes\":[{\"value\":{\"metadata\":{\"phone_number_id\":\"x\"},\"messages\":[{\"from\":\"201099998888\",\"id\":\"wamid.C1\",\"type\":\"text\",\"text\":{\"body\":\"الجلسة القادمة امتى؟\"}}]}}]}]}" > /dev/null
sleep 2
curl -s "$BASE/api/chat/$CLIENT_ID" -H "$AUTH" | jq -c '.messages | map({d:.direction, body:.body})'

echo "== 7) سؤال حساس → تحويل للمحامي"
curl -s -X POST $BASE/webhook/whatsapp -H 'Content-Type: application/json' -d "{\"object\":\"whatsapp_business_account\",\"entry\":[{\"changes\":[{\"value\":{\"metadata\":{\"phone_number_id\":\"x\"},\"messages\":[{\"from\":\"201099998888\",\"id\":\"wamid.C2\",\"type\":\"text\",\"text\":{\"body\":\"انا عايز استأنف الحكم، رأيك ايه؟\"}}]}}]}]}" > /dev/null
sleep 2
curl -s "$BASE/api/chat/$CLIENT_ID" -H "$AUTH" | jq -c '.messages | map(select(.direction=="out")) | last | .body'

echo "== 8) رد يدوي من المحامي"
curl -s -X POST "$BASE/api/chat/$CLIENT_ID" -H "$AUTH" -H 'Content-Type: application/json' -d '{"body":"هكلمك الساعة ٦ المساء بخصوص الاستئناف"}' | jq -c '{direction,status,provider}'

echo "== 9) تذكير أتعاب"
FEE=$(curl -s $BASE/api/fees -H "$AUTH" | jq -r '.[0]._id')
curl -s -X POST "$BASE/api/fees/$FEE/remind" -H "$AUTH" | jq -c '{reminders:.fee.remindersSent, provider:.send.provider}'

echo "== 10) تنبيه جلسة (cron): فحص المنطق مباشرة"
curl -s $BASE/api/stats -H "$AUTH" | jq -c '{counts, upcoming:[.upcomingHearings[]|.caseNumber]}'

echo "== 11) حدود الأمان: بدون توكن"
curl -s -o /dev/null -w "   /api/cases بدون توكن → %{http_code}\n" $BASE/api/cases
echo "== 12) عزل المكاتب: مكتب تاني مش بيشوف القضايا"
TOK2MAIL="c$RANDOM@test.app"
curl -s -o /dev/null -X POST $BASE/api/auth/register -H 'Content-Type: application/json' -d "{\"officeName\":\"مكتب ج\",\"name\":\"محامي ج\",\"email\":\"$TOK2MAIL\",\"password\":\"test1234\"}"
TOK2=$(curl -s -X POST $BASE/api/auth/token -H 'Content-Type: application/json' -d "{\"email\":\"$TOK2MAIL\",\"password\":\"test1234\"}" | jq -r .token)
curl -s $BASE/api/cases -H "Authorization: Bearer $TOK2" | jq -c '{other_office_cases: length}'
echo "DONE"
