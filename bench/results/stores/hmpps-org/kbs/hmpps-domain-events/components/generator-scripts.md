---
title: Generator scripts
summary: How script/message-spec.py and script/generate-asyncapi-message-specs.py pull sample domain events from Application Insights and convert them into AsyncAPI YAML, including env vars and override merging.
order: 30
sources:
  - script/message-spec.py
  - script/generate-asyncapi-message-specs.py
  - script/lib/application_insights.py
  - script/lib/asyncapi.py
  - script/requirements.txt
---
# Generator scripts

## Setup

```shell
python3 -m venv .venv && source .venv/bin/activate
cd script && pip3 install -r requirements.txt
```

Required environment variables: `APP_INSIGHTS_APPLICATION_GUID` (from the App Insights resource, `properties.AppId`) and `APP_INSIGHTS_API_KEY` (issued by the platform team; value never stored in the repo).

## Scripts

| Script | Behaviour |
|---|---|
| `script/message-spec.py <event> [-j] [-d DAYS]` | Fetches one latest message for an event type (default last 7 days) and prints AsyncAPI YAML, or raw JSON with `-j`. |
| `script/generate-asyncapi-message-specs.py` | Lists all event types seen in the last 7 days and writes each to `spec/auto/<dir>/<file>.yaml`, merging `spec/override/...` if present. |

Note: `generate-asyncapi-message-specs.py` calls `single_domain_event(domain_event_type)` without the `days` argument that `script/lib/application_insights.py:20` requires, so as written it would raise a TypeError; this was not verified by running it.

## Flow

```mermaid
sequenceDiagram
    participant dev as Developer
    participant gen as generate-asyncapi-message-specs.py
    participant lib as lib.application_insights
    participant ai as Application Insights API
    participant fs as spec/auto and spec/override
    dev->>gen: run
    gen->>lib: domain_event_types
    lib->>ai: customEvents by name, role hmpps-domain-event-logger, 7d
    ai-->>lib: event type names
    loop each event type
        gen->>lib: single_domain_event
        lib->>ai: latest customEvent
        ai-->>lib: rawMessage
        gen->>fs: read override if exists
        gen->>fs: write merged YAML
    end
```

## Details

- Queries use KQL against `https://api.applicationinsights.io/v1/apps/<guid>/query`, filtered to `cloud_RoleName == 'hmpps-domain-event-logger'`. The message body is nested: `rawMessage` JSON -> `Message` JSON string (the SNS envelope).
- `script/lib/asyncapi.py` maps JSON values to schema nodes (`str`, `int`, `dict`, `list`), recording each value as `example`. Other types (booleans, floats, null) are left as raw values.
- Output file naming: event `a.b.c` -> directory `a`, file `b-c.yaml`, with non-word characters stripped.
- Merging uses `hiyapyco` `METHOD_MERGE` with the override file as the second layer.
- Dependencies are pinned in `script/requirements.txt`; Dependabot updates them monthly.
