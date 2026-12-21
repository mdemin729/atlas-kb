#!/usr/bin/env bash
# Says what the VM reports about itself. Nothing is changed.
#
#   deploy/gcp/status.sh                  once
#   deploy/gcp/status.sh --wait [image [config hash]]
#                                         until the server answers (with that image, started from
#                                         that configuration), 15 minutes at most
#   deploy/gcp/status.sh --logs           also the last lines of the container's log

source "$(dirname "$0")/env.sh"

if [[ "${1:-}" == "--wait" ]]; then
  want="running ${2:-}"
  last=""
  for _ in $(seq 90); do
    status="$(guest_attribute status)"
    [[ "${status}" == "${last}" ]] || echo ">> ${status:-the VM has not reported yet}" >&2
    last="${status}"
    # A status is believed only with a heartbeat of the last minute: the attributes of a VM
    # that was stopped still say "running".
    beat="$(guest_attribute heartbeat)"
    # With a hash, the server must also have been started from that configuration: after a change
    # of the settings alone the status already says "running" with this image.
    if [[ "${status}" == "${want}"* && $(( $(date +%s) - ${beat:-0} )) -lt 60 ]] &&
      [[ -z "${3:-}" || "$(guest_attribute config)" == "$3" ]]; then up=1; break; fi
    if [[ "${status}" == "cannot pull"* ]]; then echo "The VM could not pull the image and keeps what it runs." >&2; exit 1; fi
    sleep 10
  done
  [[ -n "${up:-}" ]] || { echo "The server did not come up; see deploy/gcp/status.sh --logs" >&2; exit 1; }
fi

echo "status:            $(guest_attribute status)"
echo "data disk since:   $(guest_attribute data-initialized)"
echo "last backup:       $(guest_attribute last-backup)"
echo "open the app with: deploy/gcp/tunnel.sh   (then http://localhost:4417)"

if [[ "${1:-}" == "--logs" ]]; then
  gcloud logging read "resource.type=\"gce_instance\" AND jsonPayload.container.name=\"/atlas\"" \
    --project="${PROJECT_ID}" --freshness=1d --limit=40 --format='value(timestamp,jsonPayload.message)' | tac
  echo "--- startup script and services (serial console) ---"
  gcloud compute instances get-serial-port-output "${VM_NAME}" --zone="${ZONE}" --project="${PROJECT_ID}" 2>/dev/null |
    grep -E "atlas-(run|watch|backup)\\[|startup-script.*(rror|ailed)" | tail -n 30
fi
