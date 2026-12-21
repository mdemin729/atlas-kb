# Atlas on Google Cloud: one VM with a persistent disk

One Compute Engine VM runs the Atlas container. Everything Atlas keeps is on a separate persistent
disk, so the wikis, the database and the clones survive a restart, a new image and the VM itself.

```text
your machine ──IAP tunnel──▶ VM atlas (Debian, Docker)
                              └─ container: image from Artifact Registry
                                   /data       ◀─ disk atlas-data: /mnt/atlas/data   (ATLAS_DATA_DIR)
                                   /home/node  ◀─ disk atlas-data: /mnt/atlas/home   (agent sessions)
                              secrets from Secret Manager, kept in memory only
                              models through Vertex AI with the VM's service account
        daily: a snapshot of the disk, and `backup` copied to a Cloud Storage bucket
```

## Why a VM and not Cloud Run

Atlas needs one local POSIX filesystem under its data directory and exactly one process on it:
SQLite in WAL mode, git clones, and a publish that renames a directory. Measured in Cloud Run
(December 2026, us-central1):

| | Bucket mounted with Cloud Storage FUSE | Local disk |
| --- | --- | --- |
| Write the 170 pages of a wiki | 18–30 s | 28 ms |
| Replace a published wiki | 9–13 s; fails outright on a bucket without hierarchical namespace | 5 ms |
| `git clone` of a small repository | 116 s | 0.8 s |
| Two instances writing one SQLite file | I/O errors, and inserts reported as done that are not there afterwards | — |

Cloud Run cannot mount a persistent disk, its NFS mounts have no file locking, and during a
rollout the old and the new revision run at the same time, each of which would start the
unfinished jobs again. A persistent disk attaches read-write to one VM only, which is the guarantee
Atlas needs. Sharing the wikis between several instances is a later step and needs changes in the
app (Cloud Storage as the store of record, a local copy on every instance); it is not built.

## What it costs

A running e2-medium is about $25 a month, the two 20 GB disks about $4, the snapshots, the backups
and the secrets cents. A stopped VM costs only its disks:

```bash
gcloud compute instances stop atlas --zone us-central1-a
gcloud compute instances start atlas --zone us-central1-a
```

## Deploy

The scripts take the project from the active gcloud configuration (`gcloud config set project …`),
are safe to run again, and never log in to the VM. On Windows run them with Git Bash:
`deploy\gcp\sh 10-setup-project.sh`. Defaults (zone, machine type, names) are in `env.sh`. What
differs for your installation goes into `settings.env` next to it (git-ignored; copy
`settings.env.example`), so that every run of a script, from any terminal, sees the same values.

```bash
deploy/gcp/00-enable-apis.sh       # the APIs
deploy/gcp/10-setup-project.sh     # repository, bucket, service accounts, secrets, firewall rule, snapshot schedule
deploy/gcp/20-build-image.sh       # builds the working tree with Cloud Build (about five minutes)
deploy/gcp/30-create-vm.sh         # the disk and the VM; starts the standing charge
deploy/gcp/tunnel.sh               # then open http://localhost:4417
```

Sign in as `admin`. The temporary password is a secret only you and the VM can read; Atlas asks
for a new one at once:

```bash
gcloud secrets versions access latest --secret atlas-admin-password
```

The backend is Google ADK until another is chosen in Settings (`ATLAS_BACKEND` in `settings.env`
names another default). The VM's service account may call Gemini on Vertex AI, so it needs only a
model: choose it in Settings, or give a default one with `ATLAS_ADK_MODEL`.
`ATLAS_CLAUDE_VERTEX=1` points Claude Code at Vertex AI as well. A new project has no quota for
Claude models there and every call answers 429 until one is granted (console, Quotas,
`global_online_prediction_requests_per_base_model`). A changed setting reaches the VM with
`30-create-vm.sh`, which prints the environment it gives the container; the server is started
again with it, under the same rule about running jobs as a new version.

## A new version

```bash
deploy/gcp/40-deploy.sh            # build and deploy
deploy/gcp/40-deploy.sh --force    # do not wait for running jobs
deploy/gcp/status.sh --logs        # what the VM reports, and the container's log
```

`40-deploy.sh` changes the image and nothing else. The VM pulls the new image first and keeps
running the old one when that fails, then writes a backup and copies it to the bucket. It starts
the new container only when no job is queued or running, because an interrupted job
starts again from the beginning and pays for its agent again; `--force` interrupts them. The same
is true of stopping or rebooting the VM by hand: cancel the jobs first, or let them finish.

A change to `vm/startup.sh` reaches an existing VM with `30-create-vm.sh` and a reboot.

## What is where

| What | Where | Survives |
| --- | --- | --- |
| Wikis, database, clones, local backups | disk `atlas-data`, `/mnt/atlas/data` | everything but the deletion of the disk |
| Chat sessions of Claude Code and OpenCode | disk `atlas-data`, `/mnt/atlas/home` | the same |
| The key that encrypts stored access tokens | Secret Manager, `atlas-secret-key` | the disk and the VM; it is in no snapshot and no backup |
| The MCP token | Secret Manager, `atlas-mcp-token` | the same |
| Daily snapshots of the disk, kept seven days | Compute Engine, schedule `atlas-data-daily` | the disk |
| Daily `backup` of the wikis and records | `gs://atlas-backups-<project number>/backups` | the disk and the VM |

A snapshot brings back everything, including clones and connections. A backup is smaller and
restores into any installation (`npm run restore`), but holds no connections: see "Backup and
restore" in the main README.

The roles: the VM's account `atlas-vm` may write logs, call Vertex AI (`roles/aiplatform.user`),
pull from the image repository, read the three secrets and write objects in the backup bucket.
The build account `run-builder` has `roles/run.builder`. The firewall rule `atlas-allow-iap` lets
in Identity-Aware Proxy tunnels to ports 4417 and 22 and nothing else. The VM has an external
address for outgoing traffic only; note that the `default` network of a new project also has the
rule `default-allow-ssh`, which opens port 22 to the internet (to key holders only).

## Other agents and the MCP endpoint

The endpoint is `http://localhost:4417/mcp` through the tunnel, with the token:

```bash
claude mcp add --transport http atlas http://localhost:4417/mcp \
  --header "Authorization: Bearer $(gcloud secrets versions access latest --secret atlas-mcp-token)"
```

Reaching Atlas without a tunnel needs HTTPS in front of it (a domain name and a proxy on the VM
that passes `Host` on, or a load balancer) and `ATLAS_SECURE_COOKIES=1`. That is not part of these
scripts.

## Remove it

```bash
deploy/gcp/99-teardown.sh                 # the VM; the disk and everything else stay
deploy/gcp/99-teardown.sh --delete-data   # also the disk, after typing its name
```
