#!/usr/bin/env bash
# Build and deploy STAR Cinema to K3s using Amazon ECR and Amazon RDS.
# Run from anywhere: ./scripts/deploy.sh
# Optional: AWS_REGION, AWS_ACCOUNT_ID, STAR_CINEMA_TAG, NAMESPACE, KUBE_CONTEXT
# RDS username defaults to dbadmin; password is always entered interactively (hidden).
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
NAMESPACE=${NAMESPACE:-star-cinema}
AWS_REGION=${AWS_REGION:-us-east-1}
AWS_ACCOUNT_ID=${AWS_ACCOUNT_ID:-917536732384}
REGISTRY="${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"
TAG=${STAR_CINEMA_TAG:-$(date -u +%Y%m%d%H%M%S)}

if [[ ! $TAG =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$ ]]; then
  echo 'Invalid image tag' >&2; exit 1
fi
if [[ ! $AWS_ACCOUNT_ID =~ ^[0-9]{12}$ ]]; then
  echo 'AWS_ACCOUNT_ID must be a 12-digit account ID' >&2; exit 1
fi

kc=(kubectl)
if [[ -n ${KUBE_CONTEXT:-} ]]; then kc+=(--context "$KUBE_CONTEXT"); fi
k=("${kc[@]}" --namespace "$NAMESPACE")
work=$(mktemp -d)
chmod 700 "$work"
trap 'unset DB_PASSWORD ECR_PASSWORD 2>/dev/null || true; rm -rf "$work"' EXIT
umask 077

command -v aws >/dev/null || { echo 'AWS CLI is required' >&2; exit 1; }
command -v docker >/dev/null || { echo 'Docker is required' >&2; exit 1; }
command -v kubectl >/dev/null || { echo 'kubectl is required' >&2; exit 1; }
command -v openssl >/dev/null || { echo 'openssl is required' >&2; exit 1; }

"${kc[@]}" get nodes --request-timeout=15s >/dev/null
"${kc[@]}" apply -f "$ROOT/k8s/namespace.yaml"

# Create the RDS Secret on first deployment. If it already exists, keep it stable.
# Use scripts/configure-rds-secret.sh when credentials need to be rotated.
if [[ -z $("${k[@]}" get secret star-cinema-db-credentials --ignore-not-found -o name) ]]; then
  DB_USER=${DB_USER:-dbadmin}
  read -r -p "RDS username [$DB_USER]: " entered_db_user
  DB_USER=${entered_db_user:-$DB_USER}
  read -r -s -p 'RDS password (input hidden): ' DB_PASSWORD
  printf '\n'
  if [[ -z $DB_USER || -z $DB_PASSWORD ]]; then
    echo 'RDS username and password are required' >&2; exit 1
  fi
  printf '%s' "$DB_USER" > "$work/username"
  printf '%s' "$DB_PASSWORD" > "$work/password"
  "${k[@]}" create secret generic star-cinema-db-credentials \
    --from-file=username="$work/username" \
    --from-file=password="$work/password" \
    --dry-run=client -o yaml | "${k[@]}" apply -f -
  unset DB_PASSWORD
else
  echo 'Existing RDS credentials Secret found; keeping it. Use scripts/configure-rds-secret.sh to rotate credentials.'
fi

# Keep an existing JWT secret stable across deployments.
if [[ -z $("${k[@]}" get secret star-cinema-app-secrets --ignore-not-found -o name) ]]; then
  openssl rand -hex 32 > "$work/jwt-secret"
  "${k[@]}" create secret generic star-cinema-app-secrets --from-file=jwt-secret="$work/jwt-secret"
fi

# ECR login and repositories (only frontend and backend; RDS replaces any DB Pod).
aws ecr get-login-password --region "$AWS_REGION" \
  | docker login --username AWS --password-stdin "$REGISTRY"
for component in frontend backend; do
  aws ecr describe-repositories --region "$AWS_REGION" --repository-names "star-cinema-${component}" >/dev/null 2>&1 \
    || aws ecr create-repository --region "$AWS_REGION" --repository-name "star-cinema-${component}" >/dev/null
  docker build -t "$REGISTRY/star-cinema-${component}:$TAG" "$ROOT/$component"
  docker push "$REGISTRY/star-cinema-${component}:$TAG"
done

# Create/update the Kubernetes pull secret using the short-lived ECR token.
ECR_PASSWORD=$(aws ecr get-login-password --region "$AWS_REGION")
printf '%s' "$ECR_PASSWORD" | docker login --username AWS --password-stdin "$REGISTRY" >/dev/null
"${k[@]}" create secret docker-registry ecr-registry-credentials \
  --docker-server="$REGISTRY" \
  --docker-username=AWS \
  --docker-password="$ECR_PASSWORD" \
  --dry-run=client -o yaml | "${k[@]}" apply -f -
unset ECR_PASSWORD
"${k[@]}" patch serviceaccount default --type=merge \
  -p '{"imagePullSecrets":[{"name":"ecr-registry-credentials"}]}'

# Inject immutable image tags without changing the tracked manifests.
cp -r "$ROOT/k8s" "$work/k8s"
cat >> "$work/k8s/kustomization.yaml" <<EOF
images:
  - name: star-cinema-frontend
    newName: $REGISTRY/star-cinema-frontend
    newTag: "$TAG"
  - name: star-cinema-backend
    newName: $REGISTRY/star-cinema-backend
    newTag: "$TAG"
EOF
"${kc[@]}" apply -k "$work/k8s"

for workload in backend-deployment frontend-deployment; do
  "${k[@]}" rollout status "deployment/$workload" --timeout=10m
done
"${k[@]}" get pods,svc,hpa,networkpolicy
printf '\nImage tag: %s\n' "$TAG"
printf 'Frontend test: http://<worker-public-ip>:30080\n'
printf 'Note: ECR pull credentials expire after 12 hours; configure automatic refresh for long-running production clusters.\n'
