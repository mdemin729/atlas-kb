# Telemetry

Atlas reports what it is used for as OpenTelemetry metrics: who comes, what they read and ask, what
the jobs and the agent cost, how much disk the clones take. It is off until an OTLP endpoint is
named, and then the server only sends: where the numbers are kept and shown is a choice of the
installation, not of the code.

## Switching it on

The server reads the standard OpenTelemetry variables, from the environment or from `.env`:

| Variable | Meaning |
| --- | --- |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Where to send, for example `http://127.0.0.1:4318`. Telemetry is on when this (or `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`) is set. |
| `OTEL_EXPORTER_OTLP_HEADERS` | Headers for the endpoint, for example `Authorization=Basic …` of a hosted service. |
| `OTEL_RESOURCE_ATTRIBUTES` | What to say of the installation, for example `deployment.environment.name=production`. |
| `OTEL_SERVICE_NAME` | The service name; `atlas` by default. |
| `OTEL_METRIC_EXPORT_INTERVAL` | Milliseconds between two exports; 60000 by default. |
| `OTEL_SDK_DISABLED=true` | Off, whatever else is set. |
| `ATLAS_TELEMETRY_DISK_MINUTES` | How often the sizes on disk are counted again; 15 by default, 0 never counts them. |

Only OTLP over HTTP with protobuf is spoken (`/v1/metrics` under the endpoint). Metrics are
cumulative. `service.instance.id` is the id of the installation (the one `/api/health` names), so a
restart continues the same series.

The `OTEL_*` variables are taken out of the server's environment once they are read: an agent
backend inherits that environment, the headers may hold a token, and a harness that finds an
endpoint there may start reporting to it on its own.

## The local stack

```
docker compose -f telemetry/docker-compose.yml up -d
```

starts `grafana/otel-lgtm`, one container with an OpenTelemetry Collector, Prometheus and Grafana.
Put `OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:4318` in `.env`, start Atlas, and open
<http://localhost:3300>: the dashboard **Atlas** is provisioned from `telemetry/grafana/dashboards/atlas.json`.
The data stays in a Docker volume until `docker compose … down -v`.

The image is its authors' development setup, not something to run in production.

## What is measured

Every metric is named `atlas.*`. Prometheus and Grafana show the names with underscores, a unit and
`_total` for counters: `atlas.usage.time` is `atlas_usage_time_seconds_total` there.

### Visitors

| Metric | Kind | Attributes | What it says |
| --- | --- | --- | --- |
| `atlas.signin.attempts` | counter | `outcome`: success, failure, limited | Attempts to sign in. |
| `atlas.visits` | counter | `visitor`: user, guest, local | Visits. A visit starts with a visitor's first sign of life after half an hour without one. |
| `atlas.visitors.unique` | gauge | `window`: 1d, 7d, 30d | Different visitors seen today, in the last 7 and in the last 30 days (UTC dates). |
| `atlas.visitors.active` | gauge | `visitor` | Visitors with the page in front of them in the last five minutes. |
| `atlas.sessions` | gauge | `state`: open, active | Browsers that are signed in, and those of them that asked for something in the last five minutes. |
| `atlas.accounts` | gauge | `role`, `state`: enabled, disabled | Accounts. |
| `atlas.usage.time` | counter, s | `area`: home, wiki, ask, jobs, settings; `kb`, `kb_id` in a wiki | Time spent with the page visible. |
| `atlas.wiki.page.views` | counter | `kb`, `kb_id` | Wiki pages opened. |

### Knowledge bases, jobs and disk

| Metric | Kind | Attributes | What it says |
| --- | --- | --- | --- |
| `atlas.kb.created`, `atlas.kb.deleted` | counter | `kind`: repo, system; `depth` | Knowledge bases added and deleted. |
| `atlas.kbs` | gauge | `kind`, `status` | Knowledge bases there are. |
| `atlas.kb.pages` | gauge | `kb`, `kb_id`, `kind` | Pages of a knowledge base. |
| `atlas.jobs.finished` | counter | `type`: generate, update, deepen, compose; `status` | Jobs that ended. |
| `atlas.job.duration` | histogram, s | `type`, `status` | How long a job ran. For `generate` it is the time to make a repository's wiki. |
| `atlas.job.queue.time` | histogram, s | `type` | How long a job waited before it started. |
| `atlas.jobs.active` | gauge | `type`, `status`: queued, running | Jobs under way. |
| `atlas.git.sync.duration` | histogram, s | `operation`: clone, fetch; `outcome` | How long a clone or a fetch took. |
| `atlas.kb.disk.usage` | gauge, By | `kb`, `kb_id`, `part`: clone, wiki | Bytes on disk of one knowledge base. |
| `atlas.disk.usage` | gauge, By | `part`: clones, wikis, staging, database | Bytes on disk of the data directory. |

### The agent, Ask and MCP

| Metric | Kind | Attributes | What it says |
| --- | --- | --- | --- |
| `atlas.agent.runs` | counter | `use`, `backend`, `model`, `outcome`: ok, failed, cancelled | Agent runs. `use` is a job's type, `ask`, or `other`. |
| `atlas.agent.tokens` | counter | `use`, `backend`, `model`, `direction`: input, output | Tokens of runs that came to an end. |
| `atlas.agent.cost` | counter, USD | `use`, `backend`, `model` | API-equivalent cost, where the backend reports one. |
| `atlas.agent.turns` | counter | `use`, `backend`, `model` | Turns. |
| `atlas.agent.run.duration` | histogram, s | `use`, `backend`, `model`, `outcome` | How long a run took. |
| `atlas.chats.created` | counter | `visitor` | Chats started in Ask. |
| `atlas.chat.questions` | counter | `outcome`: answered, failed, stopped, dropped | Questions asked. |
| `atlas.chat.answer.duration` | histogram, s | `outcome` | How long an answer took. |
| `atlas.chat.answers.active` | up-down counter | | Answers being written right now. |
| `atlas.mcp.tool.calls` | counter | `tool`, `outcome`: ok, error | Tool calls of other agents over MCP. |

### What the numbers do not say

- A run that fails or is cancelled reports no tokens, though it used some: a backend names them only
  at the end of a run. A job's tokens are those of its runs that finished.
- `atlas.agent.cost` is what the harness calls the price. With a subscription nothing of the kind is
  charged; the Google ADK backend reports none.
- Time is counted while a page is visible, from one sign of life to the next (every 30 seconds). A
  visitor with two tabs is one visitor; a hidden tab counts nothing.
- A guest is the browser they use: an id the page makes up and keeps in the browser's storage. The
  same person in two browsers is two guests, and a guest whose browser keeps no storage is not counted.
- A counter starts again from zero when the server restarts. `increase()` and `rate()` allow for it.

## Who did what stays in the database

No metric has a visitor as an attribute. Every value of an attribute is a time series that is paid
for, and a metrics store, most of all a hosted one, is no place for who read what. What is about
single visitors is kept in the `activity` table of `data/atlas.db` (a row per day, visitor and
knowledge base, for 400 days) and reaches the metrics only as totals. To see it:

```sql
-- Time per account and wiki in the last 30 days
SELECT COALESCE(u.username, a.visitor) AS who, a.kb_id, ROUND(SUM(a.seconds) / 60) AS minutes, SUM(a.views) AS views
FROM activity a LEFT JOIN users u ON a.visitor = 'u:' || u.id
WHERE a.day >= date('now', '-30 days') AND a.kb_id <> ''
GROUP BY 1, 2 ORDER BY minutes DESC;
```

The table is written only while telemetry is on, and it is not part of a backup.

## Where to send it

The code does not care; these are the options that were weighed for a small installation (some
150 time series, a sample a minute), and what came of it.

| | Local | Production on Google Cloud | Why |
| --- | --- | --- | --- |
| **Grafana** (`otel-lgtm`; Grafana Cloud) | One container, dashboards from files. **Chosen.** | Grafana Cloud Free takes OTLP straight from the server and shows the same dashboard; 14 days of history, 3 users. | Metrics are what it is best at, and the dashboard in this repository works in both places. |
| **Google Cloud Observability** | No emulator. | Managed Service for Prometheus through the OTLP endpoint `telemetry.googleapis.com`: about one to three dollars a month at this size, 24 months of history, nothing to run. **Recommended when history matters.** | Cheapest to own. It wants Google credentials on every request, so an OpenTelemetry Collector on the same machine takes the metrics from Atlas and passes them on; the names lose their suffixes there, so its dashboard is a second one. |
| **ClickHouse** (ClickStack) | Workable, 2–4 GB of memory. | A machine of its own at 25–50 dollars a month, or a managed service that is still in beta. | Built for logs and traces; metrics are its weakest part, and it is four processes for less data than the SQLite file holds. Worth another look when traces and logs are wanted. |

For production on a virtual machine the server keeps sending plain OTLP to `127.0.0.1:4318`, and what
listens there decides the rest: a Collector with Google's exporter, or nothing at all when the
endpoint is a hosted one. Neither production path has been run from this repository yet.
