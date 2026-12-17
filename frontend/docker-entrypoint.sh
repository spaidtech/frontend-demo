#!/bin/sh
set -eu

RAW_URL="${API_BASE_URL:-}"
# Remove trailing slashes so client requests like `${API_BASE_URL}/api/tasks` never double-slash
CLEAN_URL="$(printf '%s' "$RAW_URL" | tr -d '\r\n' | sed 's:/*$::')"
# Escape backslashes and double quotes for safe JS string embedding
ESCAPED_URL="$(printf '%s' "$CLEAN_URL" | sed 's/\\/\\\\/g; s/"/\\"/g')"

cat <<EOF > /usr/share/nginx/html/env-config.js
window.__ENV__ = {
  API_BASE_URL: "${ESCAPED_URL}"
};
EOF

echo "[TaskFlow Frontend] Generated /usr/share/nginx/html/env-config.js with API_BASE_URL=\"${CLEAN_URL}\""

exec "$@"
