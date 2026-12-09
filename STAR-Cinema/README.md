# STAR Cinema on K3s + Amazon RDS

Online movie seat-booking app: React (Vite) + Nginx frontend and Node.js/Express API. MySQL is hosted on Amazon RDS; Kubernetes does **not** run a database Pod, Service, or PVC.

```text
Internet -> NodePort 30080 -> frontend (Nginx) -> backend (Express) -> Amazon RDS MySQL:3306
```

## Kubernetes resources

| Path | Purpose |
|---|---|
| `k8s/namespace.yaml` | `star-cinema` namespace |
| `k8s/configmap.yaml` | Non-secret settings and RDS endpoint (`DB_HOST`, `DB_PORT`, `DB_NAME`) |
| `k8s/deployments.yaml` | Frontend and backend Deployments only |
| `k8s/services.yaml` | Frontend NodePort 30080 and backend ClusterIP 3000 |
| `k8s/network-policy.yaml` | Default deny; frontend -> backend; backend -> RDS TCP 3306 and DNS |
| `k8s/hpa.yaml` | Frontend/backend autoscaling, 2-5 replicas at 70% CPU |
| `database/schema.sql`, `database/seed.sql` | SQL files to load into RDS; not a Kubernetes database workload |

## RDS settings

`k8s/configmap.yaml` currently targets:

- Endpoint: `production-mysql-db.c4luug0kwdb4.us-east-1.rds.amazonaws.com`
- Port: `3306`
- Database/schema: `star_cinema` (the supplied `database/schema.sql` creates and selects this schema)

The RDS security group must allow inbound TCP 3306 from the K3s worker security group. Keep RDS private. The backend Kubernetes Secret `star-cinema-db-credentials` contains keys `username` and `password`; use a dedicated least-privilege application user, not the RDS master account.

The backend NetworkPolicy currently permits TCP 3306 to `10.0.0.0/16`. This assumes the VPC CIDR is `10.0.0.0/16`; narrow it to the RDS subnet CIDRs once confirmed. NetworkPolicy enforcement depends on the K3s CNI/network-policy implementation.

## Deploy to K3s with ECR

Requirements: AWS CLI authenticated to account `917536732384`, Docker, kubectl configured for the K3s cluster, and IAM permissions for ECR repository describe/create, image push, and token retrieval.

Default region is `us-east-1`. The script builds and pushes only frontend and backend images, creates/updates the RDS credentials Secret, applies Kubernetes manifests, and waits for both Deployments.

```bash
chmod +x scripts/deploy.sh scripts/configure-rds-secret.sh
# Optional: configure the RDS Secret first (username defaults to dbadmin)
./scripts/configure-rds-secret.sh
# Then build, push, and deploy both application images
./scripts/deploy.sh
```

The deployment script defaults the RDS username prompt to `dbadmin` and asks for the password with hidden terminal input. It creates/updates `star-cinema-db-credentials` in Kubernetes without writing the password into project files. You can create/update that Secret separately with `./scripts/configure-rds-secret.sh`. Do not put the password in command-line arguments, YAML files, GitHub, or `.env` files. The password previously shared in chat should be rotated before production use; prefer a dedicated least-privilege application account rather than the RDS master account.

ECR authorization tokens expire after 12 hours. The deployment script creates an imagePullSecret from the current token; configure an automated refresh before expiry for a long-running production cluster, or use a suitable node-level credential provider.

Open `http://<worker-public-ip>:30080` for an initial test. Restrict inbound TCP 30080 in the worker security group to your trusted client IP. For production, put an ingress/load balancer and TLS in front of the frontend.

## Load the database schema

If the schema and seed have not already been loaded into RDS, run them from a machine that can reach the private RDS endpoint:

```bash
mysql -h production-mysql-db.c4luug0kwdb4.us-east-1.rds.amazonaws.com -P 3306 -u <RDS_ADMIN_OR_MIGRATION_USER> -p < database/schema.sql
mysql -h production-mysql-db.c4luug0kwdb4.us-east-1.rds.amazonaws.com -P 3306 -u <RDS_ADMIN_OR_MIGRATION_USER> -p < database/seed.sql
```

Create a dedicated application account with only the privileges required on `star_cinema`, then supply that account to `scripts/deploy.sh`.

## Verify

```bash
kubectl get nodes -o wide
kubectl get pods,svc,hpa -n star-cinema -o wide
kubectl logs deployment/backend-deployment -n star-cinema --tail=100
kubectl port-forward svc/backend 3000:3000 -n star-cinema
curl -i http://127.0.0.1:3000/api/health
```
