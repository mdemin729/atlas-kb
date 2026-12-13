---
title: Runtime flows
summary: Sequence diagrams for the main runtime scenarios - consul:// config import at startup, Consul registration with TTL heartbeat and re-registration, service lookup by id, and Consul KV watch refresh.
order: 60
sources:
  - discovery-client/src/main/java/io/micronaut/discovery/consul/imports/ConsulPropertySourceImporter.java
  - discovery-client/src/main/java/io/micronaut/discovery/imports/RemoteConfigImporterContextFactory.java
  - discovery-client/src/main/java/io/micronaut/discovery/consul/registration/ConsulAutoRegistration.java
  - discovery-client/src/main/java/io/micronaut/discovery/consul/client/v1/AbstractConsulClient.java
  - discovery-client/src/main/java/io/micronaut/discovery/consul/watch
---

# Runtime flows

## 1. Importing configuration with `consul://`

```mermaid
sequenceDiagram
    participant env as Micronaut Environment
    participant imp as ConsulPropertySourceImporter
    participant bind as RemoteConfigImportOptionBinder
    participant ctx as Importer child context
    participant cc as ConsulClient
    participant consul as Consul agent
    env->>imp: import consul://host:8500/config/app?format=json
    imp->>bind: bind query options and user-info
    bind-->>imp: consul.client.* properties
    imp->>ctx: RemoteConfigImporterContextFactory.build(properties)
    imp->>cc: readValues(path, dc) and blockFirst
    cc->>consul: GET /v1/kv/config/app?recurse=true
    consul-->>cc: KeyValue list (Base64 values)
    cc-->>imp: KeyValue list
    imp->>imp: decode by format (native, json, yaml, properties, file)
    imp-->>env: PropertySource at EnvironmentPropertySource.POSITION + 100
```

The retry policy and `optional` handling come from Micronaut core's `RetryablePropertySourceImporter`. The child context is cached for as long as the import properties stay the same, and it is closed when the importer closes. See [Distributed configuration](components/distributed-configuration.md).

## 2. Consul registration, TTL heartbeat and recovery

```mermaid
sequenceDiagram
    participant core as AutoRegistration lifecycle
    participant reg as ConsulAutoRegistration
    participant cc as ConsulClient
    participant consul as Consul agent
    core->>reg: register(instance) on server startup
    reg->>cc: register(ConsulNewServiceEntry with TTL check)
    cc->>consul: PUT /v1/agent/service/register
    consul-->>reg: 200, registered set to true
    loop every heartbeat interval
        core->>reg: pulsate(instance, status)
        alt status is UP
            reg->>cc: pass(service:id)
            cc->>consul: PUT /v1/agent/check/pass/service:id
        else status is not UP
            reg->>cc: fail(service:id, description)
            cc->>consul: PUT /v1/agent/check/fail/service:id
        end
    end
    opt pass fails
        reg->>cc: getServiceIds
        cc->>consul: GET /v1/catalog/services
        reg->>reg: register again if id missing
    end
    core->>reg: deregister(instance) on shutdown
    reg->>cc: deregister(id)
    cc->>consul: PUT /v1/agent/service/deregister/id
```

The TTL is the heartbeat interval plus 10 seconds. With `check.http=true`, Consul polls `{serverUrl}{health-path}` itself and `pulsate` does nothing. If registration fails and `fail-fast` is set, the embedded server is stopped. Eureka follows the same pattern: a heartbeat with `PUT /eureka/apps/{app}/{id}`, re-registration on a 404, and `updateStatus` when the health status changes. See [Consul](components/consul.md) and [Eureka](components/eureka.md).

## 3. Calling another service by id

```mermaid
sequenceDiagram
    participant app as App code with Client id billing
    participant lb as Micronaut load balancer
    participant cc as AbstractConsulClient
    participant consul as Consul agent
    app->>lb: request to service billing
    lb->>cc: getInstances(billing)
    cc->>consul: GET /v1/health/service/billing?passing=false
    consul-->>cc: ConsulHealthEntry list
    cc-->>lb: ConsulServiceInstance list (scheme from discovery.schemes, default http)
    lb->>app: request is sent to the chosen instance
```

`billing` is only an example id. Micronaut core does the load-balancer selection, not this library. If `consul.client.discovery.enabled=false` the list is empty. With Eureka the lookup is `GET /eureka/apps/{appId}` and a 404 returns an empty list.

## 4. Consul KV watch and refresh

```mermaid
sequenceDiagram
    participant trig as WatchTrigger
    participant w as NativeWatcher
    participant bq as BlockedQueriesConsulClient
    participant consul as Consul agent
    participant h as PropertiesChangeHandler
    participant env as Environment
    trig->>w: start on StartupEvent
    loop per KV path
        w->>bq: watchValues(path/, recurse, lastModifyIndex)
        bq->>consul: GET /v1/kv/path/?recurse=true&index=N&wait=10m
        consul-->>bq: returns on change or after wait
        bq-->>w: KeyValue list
        alt values changed
            w->>h: handleChanges(path, previous, next)
            h->>env: replace PropertySource consul-name
            h->>env: publish RefreshEvent(diff)
        end
    end
    trig->>w: stop on ShutdownEvent
```

The first response only initialises the watcher and does not publish anything. A read timeout starts the poll again, and a 404 or any other error stops watching that path. For paths that came from `consul://...?watch=true`, the handler runs `environment.refreshAndDiff()` on the blocking executor and publishes that diff instead.
