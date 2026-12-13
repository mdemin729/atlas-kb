---
title: Runtime flows
summary: Sequence diagrams for service registration with heartbeat, configuration import at startup, and Consul watch-driven refresh.
order: 50
sources:
  - discovery-client/src/main/java/io/micronaut/discovery/consul/registration/ConsulAutoRegistration.java
  - discovery-client/src/main/java/io/micronaut/discovery/consul/imports/ConsulPropertySourceImporter.java
  - discovery-client/src/main/java/io/micronaut/discovery/consul/watch/WatchFactory.java
---
# Runtime flows

## Service registration and heartbeat (Consul)

```mermaid
sequenceDiagram
    participant app as Micronaut app
    participant reg as ConsulAutoRegistration
    participant consul as Consul agent
    app->>reg: server startup event
    reg->>consul: PUT /v1/agent/service/register
    loop heartbeat interval
        reg->>consul: PUT /v1/agent/check/pass/service:id
        alt pass fails
            reg->>consul: GET /v1/agent/services
            reg->>consul: re-register if id missing
        end
    end
    app->>reg: shutdown
    reg->>consul: PUT /v1/agent/service/deregister/id
```

Registration requires `micronaut.application.name` and an embedded server. Eureka follows the same template (`DiscoveryServiceAutoRegistration`) with `POST /apps/{appId}` and `PUT /apps/{appId}/{instanceId}` heartbeats.

## Config import at startup

```mermaid
sequenceDiagram
    participant env as Environment
    participant imp as ConsulPropertySourceImporter
    participant ctx as Importer ApplicationContext
    participant consul as Consul KV
    env->>imp: micronaut.config.import consul://host:port/path
    imp->>ctx: build via RemoteConfigImporterContextFactory
    ctx->>consul: GET /v1/kv/path?recurse=true
    consul-->>ctx: key values
    ctx-->>imp: Map of properties
    imp-->>env: PropertySource consul://... at position +100
```

Failures are retried per the import's `RetryPolicy`; `optional` imports yield no property source.

## Watch and refresh

```mermaid
sequenceDiagram
    participant w as Watcher
    participant c as BlockedQueriesConsulClient
    participant consul as Consul KV
    participant h as PropertiesChangeHandler
    loop each kv path
        w->>c: watchValues(path, index)
        c->>consul: GET /v1/kv/path?index=N (blocks)
        consul-->>w: value with ModifyIndex
        w->>h: changed properties
    end
```

Only changed values (compared via `KvUtils.areEqual`) are forwarded to `PropertiesChangeHandler`.
