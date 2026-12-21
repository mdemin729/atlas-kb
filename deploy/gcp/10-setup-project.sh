#!/usr/bin/env bash
# Creates everything around the VM that costs nothing or next to nothing while it is unused: the
# image repository, the backup bucket, the service accounts and their roles, the secrets, the
# firewall rule and the snapshot schedule. Idempotent: what exists is left as it is, and a secret
# that has a value keeps it.

source "$(dirname "$0")/env.sh"

exists() { "$@" >/dev/null 2>&1; }
bind_project() { # member role
  gcloud projects add-iam-policy-binding "${PROJECT_ID}" --member="$1" --role="$2" --condition=None --quiet >/dev/null
}

# --- image repository ---------------------------------------------------------------------------
exists gcloud artifacts repositories describe "${IMAGE_REPO}" --location="${REGION}" --project="${PROJECT_ID}" ||
  gcloud artifacts repositories create "${IMAGE_REPO}" --location="${REGION}" --project="${PROJECT_ID}" \
    --repository-format=docker --description="Images of the Atlas server"

# --- service accounts ---------------------------------------------------------------------------
new_account=""
for pair in "${BUILD_SA}:Cloud Build identity for image builds" "${VM_SA}:Atlas server on its VM"; do
  name="${pair%%:*}"
  if ! exists gcloud iam service-accounts describe "${name}@${PROJECT_ID}.iam.gserviceaccount.com" --project="${PROJECT_ID}"; then
    gcloud iam service-accounts create "${name}" --project="${PROJECT_ID}" --display-name="${pair#*:}"
    new_account=1
  fi
done
[[ -z "${new_account}" ]] || sleep 15 # a new service account takes a few seconds to become usable

# The build: read the uploaded sources, write build logs, push the image.
bind_project "serviceAccount:${BUILD_SA_EMAIL}" roles/run.builder
# The VM: write the container's log, and call models on Vertex AI.
bind_project "serviceAccount:${VM_SA_EMAIL}" roles/logging.logWriter
bind_project "serviceAccount:${VM_SA_EMAIL}" roles/aiplatform.user
# The VM: pull the image, from this repository only.
gcloud artifacts repositories add-iam-policy-binding "${IMAGE_REPO}" --location="${REGION}" --project="${PROJECT_ID}" \
  --member="serviceAccount:${VM_SA_EMAIL}" --role=roles/artifactregistry.reader --quiet >/dev/null

# --- backup bucket ------------------------------------------------------------------------------
exists gcloud storage buckets describe "gs://${BACKUP_BUCKET}" --project="${PROJECT_ID}" ||
  gcloud storage buckets create "gs://${BACKUP_BUCKET}" --project="${PROJECT_ID}" --location="${REGION}" \
    --uniform-bucket-level-access --public-access-prevention
gcloud storage buckets add-iam-policy-binding "gs://${BACKUP_BUCKET}" \
  --member="serviceAccount:${VM_SA_EMAIL}" --role=roles/storage.objectUser --quiet >/dev/null

# --- secrets ------------------------------------------------------------------------------------
# A value is generated here and piped straight into Secret Manager: it is never in a file, in this
# terminal or in git. Only the VM's service account may read it (and whoever owns the project).
secret() { # name, command that prints the value
  local name="$1"; shift
  exists gcloud secrets describe "${name}" --project="${PROJECT_ID}" ||
    gcloud secrets create "${name}" --project="${PROJECT_ID}" --replication-policy=automatic
  # On a line of its own: a listing that fails must stop the script. Inside the test below it would
  # read as "no value yet", and a second value of the key would make every stored token unreadable.
  local versions
  versions="$(gcloud secrets versions list "${name}" --project="${PROJECT_ID}" --limit=1 --format='value(name)')"
  if [[ -z "${versions}" ]]; then
    "$@" | tr -d '\r\n' | gcloud secrets versions add "${name}" --project="${PROJECT_ID}" --data-file=- >/dev/null
    echo ">> secret ${name}: a value was generated" >&2
  fi
  gcloud secrets add-iam-policy-binding "${name}" --project="${PROJECT_ID}" \
    --member="serviceAccount:${VM_SA_EMAIL}" --role=roles/secretmanager.secretAccessor --quiet >/dev/null
}
# The key that encrypts stored access tokens: 32 bytes, base64. Losing it means entering the
# connections again; it is on no disk of the VM and in no backup.
secret "${SECRET_KEY_NAME}" openssl rand -base64 32
# The temporary password of the first administrator.
secret "${SECRET_ADMIN_NAME}" openssl rand -base64 18
# What another agent sends to the MCP endpoint.
secret "${SECRET_MCP_NAME}" openssl rand -hex 32

# --- network ------------------------------------------------------------------------------------
# The app and SSH are reachable only through Identity-Aware Proxy, whose tunnels come from this
# range. Nothing is opened to the internet.
exists gcloud compute firewall-rules describe atlas-allow-iap --project="${PROJECT_ID}" ||
  gcloud compute firewall-rules create atlas-allow-iap --project="${PROJECT_ID}" --network="${NETWORK}" \
    --direction=INGRESS --allow=tcp:4417,tcp:22 --source-ranges=35.235.240.0/20 --target-tags="${NETWORK_TAG}" \
    --description="IAP tunnels to the Atlas VM"

# --- snapshot schedule --------------------------------------------------------------------------
exists gcloud compute resource-policies describe "${SNAPSHOT_POLICY}" --region="${REGION}" --project="${PROJECT_ID}" ||
  gcloud compute resource-policies create snapshot-schedule "${SNAPSHOT_POLICY}" --region="${REGION}" --project="${PROJECT_ID}" \
    --daily-schedule --start-time=03:00 --max-retention-days=7 --on-source-disk-delete=keep-auto-snapshots \
    --storage-location="${REGION}"

echo ">> project is set up: repository ${IMAGE_REPO}, bucket gs://${BACKUP_BUCKET}, accounts ${BUILD_SA} and ${VM_SA}," >&2
echo "   secrets ${SECRET_KEY_NAME}, ${SECRET_ADMIN_NAME}, ${SECRET_MCP_NAME}, firewall rule atlas-allow-iap, schedule ${SNAPSHOT_POLICY}" >&2
