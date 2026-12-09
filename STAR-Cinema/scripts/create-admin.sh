#!/usr/bin/env bash
# Creates the first cinema administrator inside the running backend Pod.
#   ./scripts/create-admin.sh admin@example.com "Cinema Administrator"   (password is prompted)
set -euo pipefail
NAMESPACE=${NAMESPACE:-star-cinema}
email=${1:?Usage: $0 <email> [display name]}
name=${2:-Cinema Administrator}
read -r -s -p 'Password (min 12 characters): ' password; echo
printf %s "$password" | kubectl -n "$NAMESPACE" exec -i deploy/backend-deployment -- node scripts/create-admin.js "$email" "$name"
