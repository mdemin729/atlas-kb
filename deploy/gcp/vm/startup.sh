#!/usr/bin/env bash
# Runs as root at every boot of the Atlas VM (the instance metadata value `startup-script`).
# Idempotent. It prepares the machine and installs four things:
#
#   atlas.service         runs the container of the image named in the metadata value `atlas-image`
#   atlas-watch.service   starts the container again when that value (or `atlas-env`) changes, and
#                         reports what the VM is doing in the guest attributes `atlas/*`
#   atlas-backup.timer    writes a backup every day and copies it to the bucket
#   /mnt/atlas            the data disk: data/ is ATLAS_DATA_DIR, home/ is the agents' home
#
# The scripts in deploy/gcp never log in to the VM: they change metadata and read guest attributes.

set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

DEVICE=/dev/disk/by-id/google-atlas-data
MOUNT=/mnt/atlas

# --- packages -----------------------------------------------------------------------------------
# A new machine runs apt jobs of its own at its first boot: wait for their lock instead of failing.
APT="apt-get -o DPkg::Lock::Timeout=600"
if ! command -v docker >/dev/null || ! command -v curl >/dev/null; then
  ${APT} update -q
  ${APT} install -y -q docker.io curl
fi
command -v gcloud >/dev/null || { ${APT} update -q; ${APT} install -y -q google-cloud-cli; }
systemctl enable --now docker

# --- data disk ----------------------------------------------------------------------------------
for _ in $(seq 60); do [[ -e "${DEVICE}" ]] && break; sleep 1; done
[[ -e "${DEVICE}" ]] || { echo "The data disk ${DEVICE} is not attached" >&2; exit 1; }

# Only a disk that certainly has no filesystem is formatted: blkid answers 2 for "nothing found".
# Any other failure stops here, because formatting a disk that could not be read destroys the data.
status=0
blkid -p "${DEVICE}" >/dev/null 2>&1 || status=$?
if [[ "${status}" == 2 ]]; then
  mkfs.ext4 -q -m 0 -E lazy_itable_init=0,lazy_journal_init=0,discard "${DEVICE}"
elif [[ "${status}" != 0 ]]; then
  echo "blkid could not read ${DEVICE} (exit ${status}); not touching it" >&2
  exit 1
fi

mkdir -p "${MOUNT}"
grep -q "^${DEVICE} " /etc/fstab || echo "${DEVICE} ${MOUNT} ext4 discard,defaults,nofail 0 2" >>/etc/fstab
mountpoint -q "${MOUNT}" || mount "${MOUNT}"
mkdir -p "${MOUNT}/data" "${MOUNT}/home" /var/lib/atlas
# The container runs as the `node` user of its image, uid 1000.
chown 1000:1000 "${MOUNT}/data" "${MOUNT}/home"
# When this disk was first prepared: it tells a disk that was kept from one that was made anew.
[[ -f "${MOUNT}/.initialized" ]] || date -u +%Y-%m-%dT%H:%M:%SZ >"${MOUNT}/.initialized"

# --- shared functions ---------------------------------------------------------------------------
cat >/usr/local/lib/atlas-common.sh <<'EOF'
MD=http://metadata.google.internal/computeMetadata/v1
# A metadata value of the instance. Prints nothing for a value that is not set, and fails when the
# metadata server could not be asked: an answer that did not come must not pass for an empty value.
md() {
  local reply
  for _ in 1 2 3 4 5; do
    if reply="$(curl -s -m 10 -H Metadata-Flavor:Google -w '\n%{http_code}' "${MD}/instance/attributes/$1")"; then
      case "${reply##*$'\n'}" in
        200) printf '%s' "${reply%$'\n'*}"; return 0 ;;
        404) return 0 ;;
      esac
    fi
    sleep 2
  done
  return 1
}
report() { curl -sf -X PUT -H Metadata-Flavor:Google --data "$2" "${MD}/instance/guest-attributes/atlas/$1" >/dev/null || true; }
# What the container is started from, as one hash. A change of it is a reason to start the
# container again. deploy/gcp/env.sh computes the same hash (config_hash) from the same three values.
wanted() {
  local image env user
  image="$(md atlas-image)" && env="$(md atlas-env)" && user="$(md atlas-admin-user)" || return 1
  printf '%s\n%s\n%s' "${image}" "${env}" "${user}" | sha256sum | cut -d' ' -f1
}
# Pulls an image with the VM's service account. The registry token is kept in memory only.
pull_image() {
  export DOCKER_CONFIG=/run/atlas-docker
  mkdir -p -m 700 "${DOCKER_CONFIG}"
  gcloud auth print-access-token --quiet | docker login -u oauth2accesstoken --password-stdin "https://${1%%/*}" >/dev/null 2>&1 &&
    docker pull -q "$1" >/dev/null
}
# Jobs that a restart would interrupt: each one starts again from the beginning and pays for the
# agent again. Asked of the database inside the running container. Prints 0 when no container
# runs, and "unknown" when a running one could not be asked, which nobody may take for none.
unfinished_jobs() {
  [[ "$(docker inspect -f '{{.State.Running}}' atlas 2>/dev/null)" == true ]] || { echo 0; return; }
  docker exec atlas node --disable-warning=ExperimentalWarning --input-type=module -e '
    import { DatabaseSync } from "node:sqlite";
    const db = new DatabaseSync(process.env.ATLAS_DATA_DIR + "/atlas.db", { readOnly: true });
    console.log(db.prepare("SELECT count(*) AS n FROM jobs WHERE status IN (\x27queued\x27, \x27running\x27)").get().n);
  ' 2>/dev/null || echo unknown
}
EOF

# --- the container ------------------------------------------------------------------------------
cat >/usr/local/bin/atlas-run <<'EOF'
#!/usr/bin/env bash
# ExecStart of atlas.service: pulls the image, fetches the secrets and runs the container in the
# foreground. Secrets live under /run/atlas, which is memory and is removed when the service stops.
set -euo pipefail
source /usr/local/lib/atlas-common.sh
umask 077

# Every value is read into a variable first: a failed read then stops this script (systemd starts
# it again), where one inside an `echo "...$(...)"` would leave an empty value behind.
IMAGE="$(md atlas-image)"
[[ -n "${IMAGE}" ]] || { report status "no image: the metadata value atlas-image is empty"; exit 1; }
ENVIRONMENT="$(md atlas-env)"
ADMIN_USER="$(md atlas-admin-user)"
APPLIED="$(wanted)"
PROJECT="$(curl -sf -H Metadata-Flavor:Google "${MD}/project/project-id")"
RUN=/run/atlas
# Recorded before anything else can fail: the watcher starts the service again only for a change
# it has not been started with yet, and systemd repeats a start that failed.
echo "${APPLIED}" >/var/lib/atlas/applied
echo "${IMAGE}" >/var/lib/atlas/image

report status "starting ${IMAGE}"
# The watcher pulls an image before it restarts this service. After a boot nobody has, and an
# image that is already on the disk starts without the registry.
pull_image "${IMAGE}" || docker image inspect "${IMAGE}" >/dev/null 2>&1 ||
  { report status "cannot pull ${IMAGE}"; exit 1; }

secret() { gcloud secrets versions access latest --secret="$1" --project="${PROJECT}" --quiet; }
KEY="$(secret "$(md atlas-secret-key-name)")"
ADMIN_PASSWORD="$(secret "$(md atlas-secret-admin-name)")"
MCP_TOKEN="$(secret "$(md atlas-secret-mcp-name)")"
[[ -n "${KEY}" && -n "${ADMIN_PASSWORD}" && -n "${MCP_TOKEN}" ]] || { report status "a secret is empty"; exit 1; }
mkdir -p "${RUN}/keys"
printf '%s' "${KEY}" >"${RUN}/keys/secret.key"
chown -R 1000:1000 "${RUN}/keys"
{
  echo "${ENVIRONMENT}"
  echo "ATLAS_ADMIN_USER=${ADMIN_USER}"
  echo "ATLAS_ADMIN_PASSWORD=${ADMIN_PASSWORD}"
  echo "ATLAS_MCP_TOKEN=${MCP_TOKEN}"
} >"${RUN}/env"

docker rm -f atlas >/dev/null 2>&1 || true
# --network host: the server listens on the VM's own port 4417, which the firewall opens to IAP
# tunnels only, and the agents reach the metadata server for their credentials as the VM does.
exec docker run --name atlas --rm --init --network host --user 1000:1000 \
  --log-driver gcplogs --stop-timeout 30 \
  --env-file "${RUN}/env" \
  -e ATLAS_HOST=0.0.0.0 -e ATLAS_PORT=4417 -e ATLAS_DATA_DIR=/data \
  -e ATLAS_SECRET_KEY_FILE=/run/atlas-keys/secret.key -e HOME=/home/node \
  -v /mnt/atlas/data:/data -v /mnt/atlas/home:/home/node -v "${RUN}/keys:/run/atlas-keys:ro" \
  "${IMAGE}"
EOF

cat >/etc/systemd/system/atlas.service <<'EOF'
[Unit]
Description=Atlas server (container)
Requires=docker.service
After=docker.service network-online.target
Wants=network-online.target
RequiresMountsFor=/mnt/atlas

[Service]
RuntimeDirectory=atlas
RuntimeDirectoryMode=0700
ExecStart=/usr/local/bin/atlas-run
ExecStop=/usr/bin/docker stop atlas
Restart=always
RestartSec=15

[Install]
WantedBy=multi-user.target
EOF

# --- the watcher --------------------------------------------------------------------------------
cat >/usr/local/bin/atlas-watch <<'EOF'
#!/usr/bin/env bash
# Starts the container again when what it is started from changed in the metadata, but not while
# jobs are queued or running, unless the metadata value atlas-deploy-force names the same image.
set -uo pipefail
source /usr/local/lib/atlas-common.sh
report data-initialized "$(cat /mnt/atlas/.initialized 2>/dev/null)"

while true; do
  # A round in which the metadata could not be read changes nothing.
  if ! { want="$(wanted)" && image="$(md atlas-image)" && force="$(md atlas-deploy-force)"; }; then
    sleep 15
    continue
  fi
  if [[ -n "${image}" && "${want}" != "$(cat /var/lib/atlas/applied 2>/dev/null)" ]]; then
    jobs="$(unfinished_jobs)"
    if [[ "${jobs}" != 0 && "${force}" != "${image}" ]]; then
      report status "waiting: ${jobs} job(s) queued or running, ${image} is not started yet"
    elif ! pull_image "${image}"; then
      # The container that runs is left alone until the new image is on this machine.
      report status "cannot pull ${image}: still on $(cat /var/lib/atlas/image 2>/dev/null)"
    else
      # What the server holds goes to the bucket before it is replaced. A server that is not
      # running has nothing new to save.
      report status "backing up before ${image}"
      systemctl start atlas-backup.service || true
      report status "restarting with ${image}"
      systemctl restart atlas
    fi
  elif curl -sf -m 5 http://127.0.0.1:4417/api/health >/dev/null; then
    report status "running $(cat /var/lib/atlas/image 2>/dev/null)"
    report config "$(cat /var/lib/atlas/applied 2>/dev/null)"
    # Guest attributes outlive a stop of the VM: the time says that the status is of now.
    report heartbeat "$(date +%s)"
  elif ! systemctl is-active -q atlas; then
    report status "stopped: atlas.service is $(systemctl is-active atlas)"
  fi
  sleep 15
done
EOF

cat >/etc/systemd/system/atlas-watch.service <<'EOF'
[Unit]
Description=Atlas deployment watcher
After=atlas.service

[Service]
ExecStart=/usr/local/bin/atlas-watch
Restart=always
RestartSec=15

[Install]
WantedBy=multi-user.target
EOF

# --- backups ------------------------------------------------------------------------------------
cat >/usr/local/bin/atlas-backup <<'EOF'
#!/usr/bin/env bash
# A backup of the wikis and the records (not of clones, connections or the key), written by the
# running server's own command and copied to the bucket. The seven newest stay on the disk.
set -euo pipefail
source /usr/local/lib/atlas-common.sh
docker exec atlas node --disable-warning=ExperimentalWarning server/backup-cli.ts backup
bucket="$(md atlas-backup-bucket)"
[[ -z "${bucket}" ]] || gcloud storage rsync --recursive --quiet /mnt/atlas/data/backups "gs://${bucket}/backups"
ls -1dt /mnt/atlas/data/backups/atlas-backup-* 2>/dev/null | tail -n +8 | xargs -r rm -rf
report last-backup "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
EOF

cat >/etc/systemd/system/atlas-backup.service <<'EOF'
[Unit]
Description=Atlas backup to Cloud Storage
After=atlas.service

[Service]
Type=oneshot
ExecStart=/usr/local/bin/atlas-backup
EOF

cat >/etc/systemd/system/atlas-backup.timer <<'EOF'
[Unit]
Description=Daily Atlas backup

[Timer]
OnCalendar=*-*-* 02:30:00
Persistent=true

[Install]
WantedBy=timers.target
EOF

chmod +x /usr/local/bin/atlas-run /usr/local/bin/atlas-watch /usr/local/bin/atlas-backup
systemctl daemon-reload
systemctl enable atlas.service atlas-watch.service atlas-backup.timer
systemctl restart atlas-watch.service
systemctl start atlas-backup.timer
# Already running after a reboot of a prepared machine: the watcher restarts it when it has to.
systemctl is-active -q atlas.service || systemctl start --no-block atlas.service
