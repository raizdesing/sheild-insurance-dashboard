#!/usr/bin/env bash
set -euo pipefail
image="${1:-shield-dashboard:ci}"
python3 tests/mock_gateway.py &
mock=$!
name="shield-dashboard-smoke-$$"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true; kill "$mock" 2>/dev/null || true' EXIT
docker run -d --network host --name "$name" "$image"
for i in {1..20}; do curl -fsS http://127.0.0.1:8090/ui-health && break; sleep 1; done
curl -fsS http://127.0.0.1:8090/ | grep -q 'Service workspace'
curl -fsS -H 'X-Shield-Dashboard: 1' http://127.0.0.1:8090/proxy/actuator/health | grep -q UP
curl -fsS -H 'X-Shield-Dashboard: 1' http://127.0.0.1:8090/proxy/api/claim-manager/claims | grep -q test-claim
curl -fsS -H 'X-Shield-Dashboard: 1' -H 'Content-Type: application/json' -d '{"claim_id":"test-claim"}' http://127.0.0.1:8090/proxy/api/claim-manager/get_claim_status | grep -q pending
test "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8090/proxy/api/claim-manager/claims)" = 403
test "$(curl -s -o /dev/null -w '%{http_code}' -H 'X-Shield-Dashboard: 1' http://127.0.0.1:8090/proxy/internal/claim-manager/validate_claim_id)" = 404
echo "Dashboard proxy smoke tests passed."
