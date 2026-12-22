#!/usr/bin/env bash
# Builds the image from the working tree with Cloud Build and pushes it to the repository.
# Prints the image reference on stdout and everything else on stderr, so that
#   IMAGE="$(deploy/gcp/20-build-image.sh)"
# works. A build takes a few minutes and costs a few cents.

source "$(dirname "$0")/env.sh"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "${ROOT}"

# Tags sort by time, so the newest image is the last one.
TAG="$(date -u +%Y%m%d-%H%M%S)-$(git rev-parse --short HEAD 2>/dev/null || echo nogit)"
IMAGE="${IMAGE_PATH}:${TAG}"

# A relative path: Git Bash rewrites an argument that looks like an absolute Unix path.
CONFIG="deploy/gcp/.cloudbuild.$$.yaml"
trap 'rm -f "${CONFIG}"' EXIT
cat >"${CONFIG}" <<EOF
steps:
- name: gcr.io/cloud-builders/docker
  args: [build, -t, '${IMAGE}', .]
images: ['${IMAGE}']
serviceAccount: projects/${PROJECT_ID}/serviceAccounts/${BUILD_SA_EMAIL}
timeout: 1200s
options:
  logging: CLOUD_LOGGING_ONLY
EOF

# .dockerignore also decides what is uploaded: without it the benchmark data would go along.
gcloud builds submit . --project="${PROJECT_ID}" --region="${REGION}" \
  --config="${CONFIG}" --ignore-file=.dockerignore >&2

echo ">> built ${IMAGE}" >&2
echo "${IMAGE}"
