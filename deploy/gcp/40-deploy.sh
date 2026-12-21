#!/usr/bin/env bash
# Puts a new image on the VM. The data disk is not touched, and neither are the settings of the
# container: those are written by 30-create-vm.sh.
#
#   deploy/gcp/40-deploy.sh                    build the working tree and deploy it
#   deploy/gcp/40-deploy.sh <image>            deploy an image that is already in the repository
#   deploy/gcp/40-deploy.sh [<image>] --force  do not wait for running jobs
#
# The VM starts the new container only when no job is queued or running: a job that is interrupted
# starts again from the beginning and pays for its agent again. --force interrupts them.

source "$(dirname "$0")/env.sh"
cd "$(dirname "$0")"

FORCE="" IMAGE=""
for arg in "$@"; do
  if [[ "${arg}" == "--force" ]]; then FORCE=1; else IMAGE="${arg}"; fi
done
[[ -n "${IMAGE}" ]] || IMAGE="$(QUIET=1 ./20-build-image.sh)"

# The force is written with every deploy, so that one --force does not hold for the deploys after it.
if [[ -n "${FORCE}" ]]; then FORCED="${IMAGE}"; else FORCED="no"; fi
gcloud compute instances add-metadata "${VM_NAME}" --zone="${ZONE}" --project="${PROJECT_ID}" \
  --metadata="atlas-image=${IMAGE},atlas-deploy-force=${FORCED}" >/dev/null
echo ">> ${VM_NAME} is asked to run ${IMAGE}" >&2

./status.sh --wait "${IMAGE}"
