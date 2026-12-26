#!/usr/bin/env bash
# تشغيل ميزان في وضع الإنتاج (بيحتاج MONGODB_URI).
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -d server/node_modules ]; then
  echo "→ تثبيت حزم السيرفر"
  npm --prefix server install
fi

if [ ! -d web/dist ]; then
  echo "→ بناء الواجهة"
  npm --prefix web install
  npm --prefix web run build
fi

echo "→ تشغيل على المنفذ ${PORT:-4000}"
exec node server/src/index.js
