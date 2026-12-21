#!/usr/bin/env bash
# Enables the APIs the deployment needs. Idempotent. Enabling an API costs nothing by itself.

source "$(dirname "$0")/env.sh"

APIS=(
  compute.googleapis.com           # the VM, its disks and snapshots
  iap.googleapis.com               # the tunnel the app is reached through
  artifactregistry.googleapis.com  # the image of the app
  cloudbuild.googleapis.com        # builds the image
  secretmanager.googleapis.com     # the token key, the first password, the MCP token
  storage.googleapis.com           # the bucket the backups are copied to
  aiplatform.googleapis.com        # the models (Gemini, and Claude when it is enabled)
  logging.googleapis.com           # the log of the container
  iam.googleapis.com               # service accounts
)

gcloud services enable "${APIS[@]}" --project="${PROJECT_ID}"
echo ">> APIs enabled" >&2
