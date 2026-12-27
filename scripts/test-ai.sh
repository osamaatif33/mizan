#!/usr/bin/env bash
# اختبارات الوكيل الذكي: tool calling، الرد المنظم، لوحة التكلفة، عزل المكاتب
set -u
BASE=http://localhost:4000
PASS=0; FAIL=0
ok() { echo "   PASS: $1"; PASS=$((PASS+1)); }
no() { echo "   FAIL: $1"; FAIL=$((FAIL+1)); }
chk() { if [ "$2" = "$3" ]; then ok "$1 ($3)"; else no "$1 — متوقع $3 وطلع $2"; fi; }

(command -v fuser >/dev/null && fuser -k 4000/tcp >/dev/null 2>&1) || true; sleep 1
(node server/dev-local.js > /tmp/ai-server.log 2>&1 &)
for i in $(seq 1 60); do sleep 1; curl -s $BASE/api/health | grep -q '"ok":true' && break; done

JAR=/tmp/ai-jar.txt; rm -f $JAR
curl -s -c $JAR -o /dev/null -X POST $BASE/api/auth/login -H 'Content-Type: application/json' -d '{"email":"demo@mizan.app","password":"demo1234"}'
CSRF=$(awk '/mizan_csrf/ {print $7}' $JAR | tail -1)
[ -n "$CSRF" ] && ok "دخول وCSRF توكن موجود" || no "مفيش CSRF"

ask() { curl -s -b $JAR -X POST $BASE/api/ai/agent -H 'Content-Type: application/json' -H "X-CSRF-Token: $CSRF" -d "$(python3 -c 'import json,sys;print(json.dumps({"message":sys.argv[1]}))' "$1")"; }

echo "== ١) tool calling حقيقي"
R=$(ask 'النهاردة في محكمة الزقازيق القضية رقم 1234 لسنة 2026 اتأجلت لجلسة 30/12/2026 للمرافعة')
chk "نية تحديث الحالة" "$(echo "$R" | jq -r '.structured.intent')" "case_status_update"
chk "عدد الأدوات اللي اتنفذت" "$(echo "$R" | jq -r '.toolCalls | length')" "2"
chk "أدوات الرد" "$(echo "$R" | jq -r '.structured.toolsUsed | join(",")')" "update_case_status,schedule_reminder"
chk "الأداة نجحت" "$(echo "$R" | jq -r '.toolCalls[0].result.ok')" "true"
chk "الرد فيه تأكيد" "$(echo "$R" | jq -r '.structured.reply | contains("حدّثت")')" "true"

echo "== ٢) الأداة عدّلت البيانات فعلاً"
CASE=$(curl -s -b $JAR "$BASE/api/cases?q=1234")
chk "جلسة القضية اتحدثت لـ 30/12" "$(echo "$CASE" | jq -r '.[0].nextHearingAt | .[0:10]')" "2026-12-30"

echo "== ٣) الرد منظم ومتحقق منه"
chk "مفاتيح الرد المنظم" "$(echo "$R" | jq -r '.structured | keys_unsorted | sort | join(",")')" "caseNumber,intent,reply,toolsUsed"
chk "مفيش أخطاء مخطط" "$(echo "$R" | jq -r '.schemaErrors | length')" "0"
R2=$(ask 'صباح الخير يا أستاذ')
chk "كلام برّا المكتب بيرجع refuse" "$(echo "$R2" | jq -r '.structured.intent')" "refuse"
chk "مفيش أدوات في الرفض" "$(echo "$R2" | jq -r '.toolCalls | length')" "0"
R3=$(ask 'القضية اتأجلت لجلسة 30/12/2026')
chk "طلب من غير رقم قضية بيطلب الرقم" "$(echo "$R3" | jq -r '.structured.reply | contains("رقم القضية")')" "true"

echo "== ٤) لوحة التكلفة"
U=$(curl -s -b $JAR $BASE/api/ai/usage)
chk "عدد الطلبات متسجل" "$(echo "$U" | jq -r '.requests >= 3')" "true"
chk "السقف الشهري ظاهر" "$(echo "$U" | jq -r '.capUsd')" "5"
chk "التكلفة رقم مش نص" "$(echo "$U" | jq -r '.spendUsd | type')" "number"
chk "آخر الطلبات فيها توكنز" "$(echo "$U" | jq -r '.recent[0].promptTokens >= 0')" "true"
T=$(curl -s -b $JAR $BASE/api/ai/tools)
chk "عدد الأدوات المعلنة" "$(echo "$T" | jq -r '.tools | length')" "4"

echo "== ٥) حماية الطلبات"
CODE=$(curl -s -o /dev/null -w '%{http_code}' -b $JAR -X POST $BASE/api/ai/agent -H 'Content-Type: application/json' -d '{"message":"بيانات القضية رقم 1234"}')
chk "POST من غير CSRF" "$CODE" "403"
CODE=$(curl -s -o /dev/null -w '%{http_code}' -X POST $BASE/api/ai/agent -H 'Content-Type: application/json' -d '{"message":"بيانات القضية رقم 1234"}')
chk "POST من غير جلسة" "$CODE" "401"

echo "== ٦) عزل مكاتب من ناحية الـAPI"
B=/tmp/ai-b-jar.txt; rm -f $B
curl -s -c $B -o /dev/null -X POST $BASE/api/auth/register -H 'Content-Type: application/json' \
  -d '{"officeName":"مكتب ب","name":"محامي ب","email":"officeb@mizan.app","password":"officeb1234","phone":"201000000009"}'
BCSRF=$(awk '/mizan_csrf/ {print $7}' $B | tail -1)
CL=$(curl -s -b $B -X POST $BASE/api/clients -H 'Content-Type: application/json' -H "X-CSRF-Token: $BCSRF" -d '{"name":"موكل ب","phone":"201111222333"}' | jq -r '._id')
curl -s -b $B -o /dev/null -X POST $BASE/api/cases -H 'Content-Type: application/json' -H "X-CSRF-Token: $BCSRF" -d "{\"caseNumber\":\"7777 لسنة 2026\",\"title\":\"قضية سرية\",\"clientId\":\"$CL\"}"
R4=$(ask 'بيانات القضية رقم 7777')
chk "مكتب أ مش شايف قضية مكتب ب" "$(echo "$R4" | jq -r '.structured.reply | contains("مفيش قضية")')" "true"
chk "الأداة رجعت case_not_found" "$(echo "$R4" | jq -r '.toolCalls[0].result.error')" "case_not_found"
R5=$(curl -s -b $B -X POST $BASE/api/ai/agent -H 'Content-Type: application/json' -H "X-CSRF-Token: $BCSRF" -d '{"message":"بيانات القضية رقم 7777"}')
chk "مكتب ب شايف قضيته" "$(echo "$R5" | jq -r '.toolCalls[0].result.ok')" "true"

echo "== ٧) نتيجة التقييم متاحة للعرض"
E=$(curl -s -b $JAR $BASE/api/ai/eval/latest)
chk "آخر تقييم متاح" "$(echo "$E" | jq -r '.available')" "true"

echo ""
echo "النتيجة: $PASS ناجح / $FAIL فاشل"
(command -v fuser >/dev/null && fuser -k 4000/tcp >/dev/null 2>&1) || true
