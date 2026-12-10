#!/usr/bin/env bash
set -euo pipefail
profile=${1:-minikube}
k=(kubectl --context "$profile" --namespace default)
"${k[@]}" wait --for=condition=available deployment/backend-deployment deployment/frontend-deployment deployment/database-deployment --timeout=120s
"${k[@]}" exec deploy/frontend-deployment -- curl -fsS --max-time 5 http://backend:3000/api/health | grep -q '"database":"connected"'
echo 'PASS frontend resolves backend; backend authenticates to and queries MySQL'
"${k[@]}" exec deploy/backend-deployment -- node -e 'require("dns").lookup("database", e=>{if(e){console.error(e);process.exit(1)}})'
echo 'PASS backend resolves database through DNS'
db_ip=$("${k[@]}" get svc database -o jsonpath='{.spec.clusterIP}')
front_ip=$("${k[@]}" get svc frontend -o jsonpath='{.spec.clusterIP}')
blocked() {
  local deployment=$1 target=$2 port=$3 rc=0
  "${k[@]}" exec "deploy/$deployment" -- bash -c 'timeout 4 bash -c '\''exec 3<>/dev/tcp/$1/$2'\'' _ "$1" "$2"; result=$?; case "$result" in 0) exit 10;; 1|124) exit 42;; *) exit 11;; esac' _ "$target" "$port" >/dev/null 2>&1 || rc=$?
  if [[ $rc != 42 ]]; then echo "FAIL: expected denied TCP from $deployment to $target:$port (exit $rc)" >&2; return 1; fi
  echo "PASS denied TCP $deployment -> $target:$port"
}
blocked frontend-deployment "$db_ip" 3306
blocked database-deployment "$front_ip" 80
