#!/usr/bin/env bash
# Guest-tablet smoke test. Assumes:
#   - `docker compose up -d frontend-guest` already ran
#   - Staff stack is up on :80 (auth, reception, room-service)
#
# What it checks:
#   1. Tablet nginx serves the SPA index at :8080/
#   2. /api/* requests through tablet nginx reach the backend (and require auth where expected)
#   3. End-to-end tablet flow: create API token → resolve room → place order → fetch order
#
# Run from repo root:  bash frontend-guest/smoke-test.sh
set -euo pipefail

PASS() { echo "  PASS  $*"; }
FAIL() { echo "  FAIL  $*" >&2; exit 1; }
SECTION() { echo ""; echo "=== $* ==="; }

SECTION "1. Container is up and healthy"
status=$(docker inspect hotelos-frontend-guest --format '{{.State.Health.Status}}' 2>/dev/null || echo "missing")
[[ "$status" == "healthy" ]] && PASS "container healthy" || FAIL "expected healthy, got: $status"

SECTION "2. SPA index served at :8080"
http=$(curl -s -o /tmp/tablet-index.html -w "%{http_code}" http://localhost:8080/)
[[ "$http" == "200" ]] && PASS "GET / -> 200" || FAIL "GET / -> HTTP $http"
grep -q "HotelOS" /tmp/tablet-index.html && PASS "index contains 'HotelOS'" || FAIL "index missing 'HotelOS'"
grep -q 'src="/assets' /tmp/tablet-index.html && PASS "vite bundle present" || FAIL "vite bundle missing"

SECTION "3. SPA fallback on deep paths"
http=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:8080/menu)
[[ "$http" == "200" ]] && PASS "GET /menu -> 200 (SPA fallback)" || FAIL "GET /menu -> HTTP $http"

SECTION "4. /api proxy through tablet nginx"
http=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:8080/api/auth/me)
[[ "$http" == "401" ]] && PASS "/api/auth/me unauthenticated -> 401 (proxy works, auth enforced)" \
  || FAIL "expected 401 from /api proxy, got $http"

SECTION "5. Admin login for token issuance"
TOKEN=$(curl -s -X POST http://localhost/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")
[[ -n "$TOKEN" ]] && PASS "admin JWT obtained" || FAIL "admin login failed"

SECTION "6. Create a long-lived API token for the tablet"
HOS=$(curl -s -X POST http://localhost/api/admin/api-tokens \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"smoke-test-tablet","scopes":["write"],"expires_in_days":null}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")
[[ "$HOS" == hos_* ]] && PASS "hos_ token issued: ${HOS:0:18}..." || FAIL "token issuance failed"

SECTION "7. Token authenticates via tablet nginx"
USER=$(curl -s http://localhost:8080/api/auth/me -H "Authorization: Bearer $HOS" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'{d.get(\"username\",\"\")}/{d.get(\"role\",\"\")}')")
[[ "$USER" == "admin/admin" ]] && PASS "token -> /me returns admin via :8080" \
  || FAIL "expected admin/admin, got $USER"

SECTION "8. Resolve a room number to UUID"
ROOM_NUMBER="101"
ROOM_ID=$(curl -s http://localhost:8080/api/reception/rooms -H "Authorization: Bearer $HOS" \
  | python3 -c "import sys,json; rooms=json.load(sys.stdin); m=[r for r in rooms if str(r['number'])=='$ROOM_NUMBER']; print(m[0]['id'] if m else '')")
[[ -n "$ROOM_ID" ]] && PASS "room $ROOM_NUMBER -> $ROOM_ID" || FAIL "room $ROOM_NUMBER not found"

SECTION "9. Menu listing via tablet"
COUNT=$(curl -s http://localhost:8080/api/room-service/menu -H "Authorization: Bearer $HOS" \
  | python3 -c "import sys,json; print(len(json.load(sys.stdin)))")
[[ "$COUNT" -gt 0 ]] && PASS "menu has $COUNT items" || FAIL "menu empty"

SECTION "10. Find an active stay for the room (or check guest in)"
ROOM_DETAIL=$(curl -s http://localhost:8080/api/reception/rooms/$ROOM_ID -H "Authorization: Bearer $HOS")
STAY_ID=$(echo "$ROOM_DETAIL" | python3 -c "import sys,json; r=json.load(sys.stdin); s=[x for x in (r.get('stays') or []) if x['status']=='checked_in']; print(s[0]['id'] if s else '')")
if [[ -z "$STAY_ID" ]]; then
  echo "  ...  no active stay; performing check-in for the test"
  CI=$(curl -s -X POST http://localhost:8080/api/reception/checkin \
    -H "Authorization: Bearer $HOS" -H "Content-Type: application/json" \
    -d "{\"full_name\":\"Tablet Demo\",\"passport\":\"TAB-1\",\"phone\":\"+998900000001\",\"room_type\":\"double\"}")
  STAY_ID=$(echo "$CI" | python3 -c "import sys,json; print(json.load(sys.stdin).get('stay_id',''))")
fi
[[ -n "$STAY_ID" ]] && PASS "active stay: $STAY_ID" || FAIL "no stay and check-in failed"

SECTION "11. Place an order via tablet"
FIRST_ITEM=$(curl -s http://localhost:8080/api/room-service/menu -H "Authorization: Bearer $HOS" \
  | python3 -c "import sys,json; print(json.load(sys.stdin)[0]['id'])")
ORDER=$(curl -s -X POST http://localhost:8080/api/room-service/orders \
  -H "Authorization: Bearer $HOS" -H "Content-Type: application/json" \
  -d "{\"stay_id\":\"$STAY_ID\",\"items\":[{\"menu_item_id\":\"$FIRST_ITEM\",\"quantity\":2}],\"notes\":\"smoke test\"}")
ORDER_ID=$(echo "$ORDER" | python3 -c "import sys,json; print(json.load(sys.stdin).get('id',''))")
[[ -n "$ORDER_ID" ]] && PASS "order placed: $ORDER_ID" || { echo "$ORDER"; FAIL "order POST failed"; }

SECTION "12. Fetch the placed order"
STATUS=$(curl -s http://localhost:8080/api/room-service/orders/$ORDER_ID -H "Authorization: Bearer $HOS" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('status',''))")
[[ -n "$STATUS" ]] && PASS "order status: $STATUS" || FAIL "order fetch failed"

echo ""
echo "================================================="
echo "  ALL 12 CHECKS PASSED — guest tablet is live"
echo "================================================="
