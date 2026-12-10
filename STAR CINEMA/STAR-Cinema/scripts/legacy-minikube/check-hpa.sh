#!/usr/bin/env bash
set -euo pipefail
profile=${1:-minikube}; tier=${2:-backend}
case "$tier" in frontend|backend) ;; *) echo 'Use frontend or backend.' >&2; exit 1;; esac
k=(kubectl --context "$profile" --namespace default)
"${k[@]}" wait "hpa/$tier-hpa" --for=condition=ScalingActive --timeout=180s
before=$("${k[@]}" get "deploy/$tier-deployment" -o jsonpath='{.spec.replicas}')
if [[ $before -ge 5 ]]; then echo 'HPA is already at its maximum. Repeat after the load drops.' >&2; exit 1; fi
# A bounded CPU load in one test pod exercises the HPA's CPU signal.
"${k[@]}" exec "deploy/$tier-deployment" -- sh -c 'timeout 95s yes >/dev/null; test "$?" = 124' &
load_pid=$!
for ((i=0; i<26; i++)); do
  if ! kill -0 "$load_pid" 2>/dev/null; then wait "$load_pid" || { echo 'Load process failed.' >&2; exit 1; }; fi
  "${k[@]}" get "hpa/$tier-hpa"
  now=$("${k[@]}" get "deploy/$tier-deployment" -o jsonpath='{.spec.replicas}')
  ready=$("${k[@]}" get "deploy/$tier-deployment" -o jsonpath='{.status.readyReplicas}')
  if [[ $now -gt $before && ${ready:-0} -gt $before ]]; then
    echo "PASS $tier grew from $before to $ready ready Pods"; wait "$load_pid"; exit 0
  fi
  sleep 5
done
wait "$load_pid" || true
"${k[@]}" describe "hpa/$tier-hpa"; exit 1
