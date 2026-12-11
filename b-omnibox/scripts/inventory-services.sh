#!/usr/bin/env bash
# CHẠY TRÊN LAPTOP – kiểm kê mọi chỗ b-command-service, b-filter-service, m-access-service đọc/ghi
# user-service, third-party-service, access-service (note.md §10.15). Chỉ đọc mã nguồn, không chạy service.
#   bash scripts/inventory-services.sh [~/gcalls] > inventory-services.md
# Kết quả: file:dòng + đoạn mã (chuỗi giống mật khẩu / token / URI có mật khẩu đã che). Gửi file này cho Claude.
set -euo pipefail
ROOT="${1:-$HOME/gcalls}"
SVCS=(m-access-service b-filter-service b-command-service)
mask() { sed -E 's#(mongodb(\+srv)?://)[^@/ ]+@#\1***@#g; s#((pass(word)?|pwd|secret|token|api[_-]?key|authorization)["'"'"' ]*[:=]["'"'"' ]*)[^"'"'"' ,)]+#\1***#Ig' | cut -c1-220; }
g() { grep -rnE --include='*.js' --include='*.ts' --exclude-dir=node_modules --exclude-dir=.git "$@" || true; }

echo "# Kiểm kê truy cập DB – $(date -u +%F)"
for s in "${SVCS[@]}"; do
  d="$ROOT/$s"; [ -d "$d" ] || { echo; echo "## $s – KHÔNG THẤY thư mục $d"; continue; }
  echo; echo "## $s ($(git -C "$d" rev-parse --short HEAD 2>/dev/null || echo '?'))"
  echo; echo "### Kết nối DB / tên database"
  echo '```'; g -i "(user-service|third-party-service|access-service|customer-service|record-service|useDb|getSiblingDB|\.db\()" "$d" | sed "s#$d/##" | mask; echo '```'
  echo; echo "### Model / collection (agent_, role_, team_, sipAccount_, agentLogs_, integrator, template, endpoint, nhà cung cấp, callcenter, user…)"
  echo '```'; g "(['\"\`](agent|role|team|sipAccount|agentLogs)_|['\"\`](integrator|template|endpoint|hubspot|nhanh|vietguy|sapo|mio|nexmo|fpt|clickToCall|callcenter|user|confirm|reminder|key|button)['\"\`]|mongoose\.model\(|\.model\(|collection\()" "$d" | sed "s#$d/##" | mask; echo '```'
  echo; echo "### Route HTTP"
  echo '```'; g "(router|app)\.(get|post|put|patch|delete|all|route|use)\(" "$d" | sed "s#$d/##" | mask; echo '```'
  echo; echo "### Gọi sang service khác (b-filter / b-command / b-record / integrate / mobile)"
  echo '```'; g -i "(FILTER_|COMMAND_|RECORD_|filter-service|command-service|record-service|integrate\.gcalls|mobile\.gcalls|axios|request\()" "$d" | sed "s#$d/##" | mask; echo '```'
  echo; echo "### Phát sự kiện (redis / socket / pubsub)"
  echo '```'; g -i "(publish\(|\.emit\(|pubsub|redis\.|bull|queue\.add)" "$d" | sed "s#$d/##" | mask; echo '```'
done
