#!/usr/bin/env bash
# Create/update the Kubernetes Secret used by the STAR Cinema backend.
# Password is entered interactively and is never written into the repository.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
NAMESPACE=${NAMESPACE:-star-cinema}
DB_USER=${DB_USER:-dbadmin}

command -v kubectl >/dev/null || { echo 'kubectl is required' >&2; exit 1; }

read -r -p "RDS username [$DB_USER]: " entered_user
DB_USER=${entered_user:-$DB_USER}
if [[ -z $DB_USER ]]; then
  echo 'RDS username cannot be empty.' >&2
  exit 1
fi
read -r -s -p 'RDS password (input hidden): ' DB_PASSWORD
printf '\n'
if [[ -z $DB_PASSWORD ]]; then
  echo 'RDS password cannot be empty.' >&2
  exit 1
fi

work=$(mktemp -d)
chmod 700 "$work"
trap 'unset DB_PASSWORD; rm -rf "$work"' EXIT
umask 077
printf '%s' "$DB_USER" > "$work/username"
printf '%s' "$DB_PASSWORD" > "$work/password"
unset DB_PASSWORD

kubectl apply -f "$ROOT/k8s/namespace.yaml"
kubectl -n "$NAMESPACE" create secret generic star-cinema-db-credentials \
  --from-file=username="$work/username" \
  --from-file=password="$work/password" \
  --dry-run=client -o yaml | kubectl -n "$NAMESPACE" apply -f -

printf '\nSecret updated in namespace %s.\n' "$NAMESPACE"
printf 'The password was not saved in the project files.\n'
