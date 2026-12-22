#!/usr/bin/env bash
# Deletes the VM. The data disk, its snapshots, the bucket, the secrets and the images stay, so
# 30-create-vm.sh brings the same installation back.
#
#   deploy/gcp/99-teardown.sh                 the VM only
#   deploy/gcp/99-teardown.sh --delete-data   also the data disk: the wikis, the database, the clones
#
# Never run by another script. What is left afterwards costs cents a month; remove it by hand when
# the installation is gone for good (the bucket, the secrets, the repository, the snapshots).

source "$(dirname "$0")/env.sh"

if gcloud compute instances describe "${VM_NAME}" --zone="${ZONE}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud compute instances delete "${VM_NAME}" --zone="${ZONE}" --project="${PROJECT_ID}" --quiet
fi

if [[ "${1:-}" == "--delete-data" ]]; then
  read -r -p "Delete the disk ${DATA_DISK} with every wiki on it? Type its name to confirm: " answer
  [[ "${answer}" == "${DATA_DISK}" ]] || { echo "Not deleted." >&2; exit 1; }
  gcloud compute disks delete "${DATA_DISK}" --zone="${ZONE}" --project="${PROJECT_ID}" --quiet
else
  echo ">> the disk ${DATA_DISK} is kept" >&2
fi
