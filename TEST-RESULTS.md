# STAR Cinema Test Results

We ran the production build of the React frontend on Nginx and connected it to Express on Node.js 22.23.5 and MySQL Community 8.4.13. Both browsers reached the API from the same address as the frontend. In the test environment the services ran as local processes, and their addresses in Nginx were set to local ports. The test used real booking data in a test database.

| What was tested | Observed result |
|---|---|
| Frontend build | `npm run build` succeeded, and Nginx served the production files to the browser. |
| Two accounts booking the same showtime | Both accounts registered from Chromium. The first booked two seats, and the second saw a conflict message when trying to confirm a seat someone else had already taken. The ticket owner cancelled it, and the second account was able to book the seat after refreshing. |
| Concurrent requests for the same seat | The first API request to get the booking returned `201` and the second returned `409`. When one seat in a group booking was taken, the other seats in the same request stayed available. |
| Permissions and administration | A customer account could not cancel another customer's booking or add a movie. The admin added a movie and showtime from the frontend, and a customer booked a seat in that showtime and saw the ticket in their account. |
| MySQL data persistence | We stopped the MySQL process and started it again on the same data folder. The test account was unchanged and the booking count matched the count before the restart. |
| Kubernetes files | We applied the six files with `kubectl apply --validate=strict` on Kubernetes API Server 1.35.0 with etcd. All 15 resources were registered. We also checked that selectors, Secret and ConfigMap keys, ports and DNS rules matched. |
| Docker files | Hadolint finished checking the three Dockerfiles with no errors. There were 4 `DL3008` warnings because Ubuntu packages take whatever version is available at build time. |

## Test status before running on the team cluster (historical record)

The attempt to run Minikube here stopped because the environment prevented QEMU from creating the Unix socket needed to start the node. The API server that accepted the files ran without a worker. Building the three images and running the Pods still needed to be confirmed on a cluster with a working container runtime.

After deploying with the commands in `README.md`, run the accounts and booking test through the frontend service address. The steps for the three tests, confirming that the CNI enforces the NetworkPolicy, that the HPA adds Pods under load, and that a booking comes back from the same PVC after the database Pod is replaced, are in the [Kubernetes guide](../k8s/README-K8S-AR.md).

The text output of the run is in the [test log](evidence/test-results.txt). From the same Chromium run there is a [two-seat booking confirmation screenshot](evidence/booking-confirmation.png) and a [showtime added confirmation screenshot](evidence/admin-showtime.png).

## Test update on the team machine — 26 November 2026

This update is based on the terminal output and booking screenshot sent after the earlier tests. The tests were not re-run while preparing the zip file.

| Test | Result |
|---|---|
| Frontend Docker build with `--no-cache` | PASS — 14.6 seconds |
| Backend Docker build with `--no-cache` | PASS — 12.4 seconds |
| MySQL Docker build with `--no-cache` | PASS — 35.7 seconds |
| Running the three containers on a separate Docker network | PASS |
| MySQL 8.4.13 initialization and running Schema and Seed | PASS |
| Frontend access via localhost:18080 | PASS — HTTP 200 |
| `/api/health` access through Nginx | PASS — HTTP 200, database: connected |
| Booking test from the frontend | My bookings screenshot shows a Dune: Part Two booking, seat C7, Confirmed |
| Kubernetes NetworkPolicy | PASS — allowed traffic worked and the traffic specified in the test was blocked |
| Kubernetes PVC | PASS — booking persisted after replacing the MySQL Pod with the same PVC/PV |
| Frontend HPA | PASS — scaled from 2 to 5 Ready Pods |
| Backend HPA | PASS — scaled from 2 to 3 Ready Pods |
| Docker Volume after container restart / replacement | Final result not received; not considered confirmed |

MySQL warnings about NUMA, the self-signed TLS certificate and secure-file-priv permissions did not prevent running locally. They need to be evaluated when setting up a production environment.

[Actual runtime log excerpts](evidence/team-runtime-2026-11-26.txt) · [Booking screenshot](evidence/team-booking-confirmation.png).

The ZIP integrity was checked, the configuration and Secrets files were reviewed, and the four Bash scripts were syntax-checked. This is not a redeployment on a new machine.
