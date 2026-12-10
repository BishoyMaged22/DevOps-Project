#!/usr/bin/env bash
set -euo pipefail
k=(kubectl --context "${1:-minikube}" --namespace default)
query() { "${k[@]}" exec deploy/database-deployment -- sh -ec 'MYSQL_PWD="$MYSQL_PASSWORD" mysql --protocol=TCP -h127.0.0.1 -u"$MYSQL_USER" "$MYSQL_DATABASE" -NBe "$1"' _ "$1"; }
claim() { "${k[@]}" get pvc star-cinema-mysql-pvc -o jsonpath='{.metadata.uid}/{.spec.volumeName}'; }
pod() { "${k[@]}" get pods -l app=star-cinema-database -o jsonpath='{.items[0].metadata.uid}'; }
old_pod=$(pod); old_claim=$(claim)
id=$(query 'SELECT id FROM bookings ORDER BY id DESC LIMIT 1')
if [[ ! $id =~ ^[0-9]+$ ]]; then echo 'Create a test booking first.' >&2; exit 1; fi
select_row="SELECT id,user_id,showtime_id,seat_code,created_at FROM bookings WHERE id=$id"
row=$(query "$select_row")
"${k[@]}" rollout restart deployment/database-deployment
"${k[@]}" rollout status deployment/database-deployment --timeout=6m
new_pod=$(pod); new_claim=$(claim); after=$(query "$select_row")
[[ -n $old_pod && $old_pod != "$new_pod" && $old_claim == "$new_claim" && -n $row && $row == "$after" ]]
printf 'PASS new MySQL Pod %s, original PVC/PV %s, preserved booking %s\n' "$new_pod" "$new_claim" "$id"
