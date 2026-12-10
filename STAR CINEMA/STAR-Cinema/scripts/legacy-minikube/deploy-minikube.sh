#!/usr/bin/env bash
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
PROFILE=${1:-minikube}
TAG=${STAR_CINEMA_TAG:-$(date -u +%Y%m%d%H%M%S)-$$}
if [[ ! $TAG =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$ ]]; then echo 'Invalid image tag' >&2; exit 1; fi
k=(kubectl --context "$PROFILE" --namespace default)
minikube -p "$PROFILE" status >/dev/null
work=$(mktemp -d); chmod 700 "$work"; trap 'rm -rf "$work"' EXIT
umask 077
# Check access before generating anything. Existing credentials belong to the running database.
"${k[@]}" get deployment --request-timeout=15s >/dev/null
database_secret=$("${k[@]}" get secret star-cinema-db-credentials --ignore-not-found -o name)
if [[ -z $database_secret ]]; then
  existing_pvc=$("${k[@]}" get pvc star-cinema-mysql-pvc --ignore-not-found -o name)
  if [[ -n $existing_pvc ]]; then echo 'Restore the database Secret that matches the existing PVC before deploying.' >&2; exit 1; fi
  printf %s cinema_app > "$work/username"
  openssl rand -hex 32 | tr -d '\n' > "$work/password"
  openssl rand -hex 32 | tr -d '\n' > "$work/root-password"
  "${k[@]}" create secret generic star-cinema-db-credentials --from-file=username="$work/username" --from-file=password="$work/password" --from-file=root-password="$work/root-password"
fi
application_secret=$("${k[@]}" get secret star-cinema-app-secrets --ignore-not-found -o name)
if [[ -z $application_secret ]]; then
  openssl rand -hex 32 | tr -d '\n' > "$work/jwt-secret"
  "${k[@]}" create secret generic star-cinema-app-secrets --from-file=jwt-secret="$work/jwt-secret"
fi
for component in frontend backend database; do
  image=$component; if [[ $component == database ]]; then image=db; fi
  minikube -p "$PROFILE" image build -t "star-cinema-$image:$TAG" "$ROOT/$component"
done
minikube -p "$PROFILE" addons enable metrics-server
"${k[@]}" apply -f "$ROOT/k8s/configmap.yaml" -f "$ROOT/k8s/network-policy.yaml"
for manifest in database-deployment backend-deployment-hpa frontend-deployment-hpa; do
  sed -E "s/(image: star-cinema-(db|backend|frontend)):latest/\\1:$TAG/" "$ROOT/k8s/$manifest.yaml" > "$work/$manifest.yaml"
  "${k[@]}" apply -f "$work/$manifest.yaml"
done
for workload in database-deployment backend-deployment frontend-deployment; do
  "${k[@]}" rollout status "deployment/$workload" --timeout=7m
done
"${k[@]}" get pods,svc,hpa,pvc,networkpolicy
printf 'Image tag: %s\n' "$TAG"
