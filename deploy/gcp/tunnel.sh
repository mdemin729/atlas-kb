#!/usr/bin/env bash
# Opens the app on this machine through an Identity-Aware Proxy tunnel. Leave it running and open
# http://localhost:4417. Whoever runs this needs the role "IAP-secured Tunnel User" in the
# project; its owner has it.
#
#   deploy/gcp/tunnel.sh [local port]

source "$(dirname "$0")/env.sh"
PORT="${1:-4417}"

echo ">> http://localhost:${PORT}  (Ctrl+C closes the tunnel)" >&2
gcloud compute start-iap-tunnel "${VM_NAME}" 4417 --zone="${ZONE}" --project="${PROJECT_ID}" \
  --local-host-port="localhost:${PORT}"
