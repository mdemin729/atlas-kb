#!/usr/bin/env bash
# Creates the data disk and the VM, or brings the metadata of an existing VM up to date.
#
#   deploy/gcp/30-create-vm.sh [image]
#
# Without an image the newest one in the repository is used. Idempotent: the disk is never
# recreated, and a VM that exists only gets its metadata again (reboot it to apply a changed
# vm/startup.sh). This is also how a changed setting reaches the VM: the environment of the
# container is written from env.sh and settings.env every time, and printed below.
#
# STANDING CHARGE while the VM runs: about $25 a month for an e2-medium, plus about $4 for the two
# disks and a little for snapshots. A stopped VM costs only the disks:
#   gcloud compute instances stop atlas --zone <zone>

source "$(dirname "$0")/env.sh"
cd "$(dirname "$0")"

IMAGE="${1:-$(latest_image)}"
[[ -n "${IMAGE}" ]] || { echo "No image in ${IMAGE_PATH}: run deploy/gcp/20-build-image.sh first" >&2; exit 1; }

exists() { "$@" >/dev/null 2>&1; }

if ! exists gcloud compute disks describe "${DATA_DISK}" --zone="${ZONE}" --project="${PROJECT_ID}"; then
  gcloud compute disks create "${DATA_DISK}" --zone="${ZONE}" --project="${PROJECT_ID}" \
    --type=pd-balanced --size="${DATA_DISK_SIZE}" --resource-policies="${SNAPSHOT_POLICY}"
fi

# Relative paths: Git Bash rewrites an argument that looks like an absolute Unix path.
ENV_FILE=".atlas-env.$$"
trap 'rm -f "${ENV_FILE}"' EXIT
atlas_env >"${ENV_FILE}"
echo ">> environment of the container (secrets are not part of it):" >&2
sed 's/^/     /' "${ENV_FILE}" >&2

METADATA="enable-guest-attributes=TRUE,enable-oslogin=TRUE,atlas-image=${IMAGE},atlas-admin-user=${ATLAS_ADMIN_USER}"
METADATA+=",atlas-backup-bucket=${BACKUP_BUCKET},atlas-secret-key-name=${SECRET_KEY_NAME}"
METADATA+=",atlas-secret-admin-name=${SECRET_ADMIN_NAME},atlas-secret-mcp-name=${SECRET_MCP_NAME}"
FILES="startup-script=vm/startup.sh,atlas-env=${ENV_FILE}"

if exists gcloud compute instances describe "${VM_NAME}" --zone="${ZONE}" --project="${PROJECT_ID}"; then
  # atlas-deploy-force=no: a --force of an earlier deploy must not let this change interrupt jobs.
  gcloud compute instances add-metadata "${VM_NAME}" --zone="${ZONE}" --project="${PROJECT_ID}" \
    --metadata="${METADATA},atlas-deploy-force=no" --metadata-from-file="${FILES}" >/dev/null
  echo ">> ${VM_NAME} exists: metadata updated, image ${IMAGE}" >&2
else
  echo ">> creating ${VM_NAME} (${MACHINE_TYPE}): this starts a standing charge of about \$25 a month" >&2
  # An external address is there for outgoing traffic only (git hosts, the image, the models):
  # the firewall lets nothing in but IAP tunnels. Without one the VM would need Cloud NAT, which
  # costs more than the VM.
  gcloud compute instances create "${VM_NAME}" --zone="${ZONE}" --project="${PROJECT_ID}" \
    --machine-type="${MACHINE_TYPE}" \
    --image-family=debian-13 --image-project=debian-cloud \
    --boot-disk-size=20GB --boot-disk-type=pd-balanced \
    --disk="name=${DATA_DISK},device-name=atlas-data,mode=rw,auto-delete=no" \
    --network="${NETWORK}" --tags="${NETWORK_TAG}" \
    --service-account="${VM_SA_EMAIL}" --scopes=cloud-platform \
    --shielded-secure-boot --shielded-vtpm --shielded-integrity-monitoring \
    --metadata="${METADATA}" --metadata-from-file="${FILES}" >&2
fi

./status.sh --wait "${IMAGE}" "$(config_hash "${IMAGE}")"
