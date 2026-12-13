---
title: Consul
summary: Consul integration - the declarative /v1 HTTP client, ACL token filter, auto registration with TTL or HTTP checks, service lookup, health indicator, and the blocking-query KV watcher.
order: 30
sources:
  - discovery-client/src/main/java/io/micronaut/discovery/consul/ConsulConfiguration.java
  - discovery-client/src/main/java/io/micronaut/discovery/consul/client/v1/ConsulOperations.java
  - discovery-client/src/main/java/io/micronaut/discovery/consul/client/v1/AbstractConsulClient.java
  - discovery-client/src/main/java/io/micronaut/discovery/consul/client/v1/ConsulAclTokenFilter.java
  - discovery-client/src/main/java/io/micronaut/discovery/consul/registration/ConsulAutoRegistration.java
  - discovery-client/src/main/java/io/micronaut/discovery/consul/health/ConsulHealthIndicator.java
  - discovery-client/src/main/java/io/micronaut/discovery/consul/watch
  - discovery-client/src/main/java/io/micronaut/discovery/consul/client/v1/blockingqueries
---

# Consul

The `io.micronaut.discovery.consul` packages integrate a Micronaut application with a HashiCorp Consul agent over its HTTP API (`/v1`). Consul configuration loading (importer and legacy client) is described in [Distributed configuration](distributed-configuration.md); this page covers the client itself, registration, discovery, health and the watcher.

## Activation and configuration

All Consul beans are gated by `@RequiresConsul` (`consul/condition/RequiresConsul.java`): the `consul.client` prefix must be present and `consul.client.enabled` must not be `false`.

`ConsulConfiguration` (`discovery-client/src/main/java/io/micronaut/discovery/consul/ConsulConfiguration.java`) extends `DiscoveryClientConfiguration` (itself an `HttpClientConfiguration`), so all Micronaut HTTP client settings apply under `consul.client.*`.

| Property | Default | Meaning |
|---|---|---|
| `consul.client.host` / `port` | `localhost` / `8500` | Agent address (`CONSULT_DEFAULT_PORT = 8500`) |
| `consul.client.default-zone`, `zones` | empty | Explicit agent URLs; override host/port |
| `consul.client.acl-token` | none | Sent as `X-Consul-Token`; `asl-token` is a deprecated alias |
| `consul.client.health-check` | `true` | Enables `ConsulHealthIndicator` |
| `consul.client.registration.*` | | `tags`, `meta`, `check.*`, `retry-count` (3), `retry-delay` (3s), plus core `RegistrationConfiguration` (`enabled`, `prefer-ip-address`, `ip-addr`, `health-path`, `fail-fast`, `timeout`, …) |
| `consul.client.registration.check.*` | enabled, TTL | `enabled`, `http` (false), `interval` (15s), `method` (GET), `headers`, `deregister-critical-service-after`, `id`, `notes`, `tls-skip-verify` |
| `consul.client.discovery.*` | | `enabled`, `passing` (false), per-service maps `tags`, `schemes`, `datacenters` |
| `consul.client.config.*` | | `format`, `path`, `datacenter`, `retry-count` (3), `retry-delay` (1s) |
| `consul.client.watch.enabled` | `false` | Enables the KV watcher package |
| `consul.client.blocking-queries.*` | | `max-wait-duration` (`10m`), `delay-duration` (50ms) |

## HTTP client

`ConsulOperations` (`discovery-client/src/main/java/io/micronaut/discovery/consul/client/v1/ConsulOperations.java`) declares the Consul endpoints; `ConsulClient` adds `DiscoveryClient` and the service id constant `consul`. `AbstractConsulClient` is annotated `@Client(id = "consul", path = "/v1", configuration = ConsulConfiguration.class)`, so the target host comes from `ConsulServiceInstanceList` (Micronaut resolves service id `consul` through it).

| Method | HTTP call | Retry |
|---|---|---|
| `putValue` | `PUT /v1/kv/{+key}` (text/plain) | – |
| `readValues(key)` | `GET /v1/kv/{+key}?recurse` | – |
| `readValues(key, dc, raw, separator)` | `GET /v1/kv/{+key}?recurse=true&dc&raw&separator` | config retry (3 × 1s) |
| `pass` / `warn` / `fail` | `PUT /v1/agent/check/{pass,warn,fail}/{checkId}?note` | registration retry on pass/fail |
| `status` | `GET /v1/status/leader` | default `@Retryable` |
| `register(ConsulCatalogEntry)` / `deregister(...)` | `PUT /v1/catalog/register` / `deregister` | – |
| `register(ConsulNewServiceEntry)` | `PUT /v1/agent/service/register` | registration retry (3 × 3s) |
| `deregister(String)` | `PUT /v1/agent/service/deregister/{service}` | registration retry |
| `findServices` | `GET /v1/agent/services` | – |
| `getMembers` / `getSelf` | `GET /v1/agent/members` / `GET /v1/agent/self` | – |
| `findHealthyServices` | `GET /v1/health/service/{service}?passing,tag,dc` | – |
| `getNodes` | `GET /v1/catalog/nodes[?dc=]` | – |
| `getServiceNames` | `GET /v1/catalog/services` | – |

`ConsulAclTokenFilter` (`@Filter(patterns = "/v1/**", serviceId = "consul")`) adds `X-Consul-Token` to every request when an ACL token is configured; it is disabled (`Toggleable`) otherwise.

Response models (`ConsulHealthEntry`, `ConsulServiceEntry`, `NodeEntry`, `MemberEntry`, `ConsulCatalogEntry`, `KeyValue`, `ConsulCheck`, …) live in the same package. Since 5.2.0, addresses are kept as Strings (`getHostString()`), not `InetAddress` (`src/main/docs/guide/breaks.adoc`).

## Service discovery

`AbstractConsulClient.getInstances(serviceId)`:

1. Returns an empty list if `consul.client.discovery.enabled=false`.
2. Hyphenates the id (`NameUtils.hyphenate`).
3. For id `consul`, returns the configured agent address itself.
4. Otherwise calls `findHealthyServices(serviceId, passing, tag, dc)` with per-service `tags`/`datacenters`, and wraps each entry in `ConsulServiceInstance` using the configured scheme (default `http`).

`getServiceIds()` returns the keys of `GET /v1/catalog/services`.

## Auto registration

`ConsulAutoRegistration` (`discovery-client/src/main/java/io/micronaut/discovery/consul/registration/ConsulAutoRegistration.java`) extends `DiscoveryServiceAutoRegistration` (see [Service discovery and registration](service-discovery.md)) and is triggered by Micronaut core's registration lifecycle (server startup, heartbeat, shutdown).

**register:** builds a `ConsulNewServiceEntry` with
- name = application name (validated),
- address = host, or the resolved IP / `ip-addr` when `prefer-ip-address` is set,
- id = `ServiceInstanceIdGenerator.generateId(...)`,
- tags = configured tags + `group=…`, `zone=…` from instance config + every instance metadata entry as `key=value`,
- meta = `registration.meta`,
- one `ConsulCheck` if `check.enabled`:
  - **TTL check** when heartbeat is enabled and `check.http=false`: `ttl = heartbeat interval + 10s`;
  - **HTTP check** otherwise: `interval`, `method`, headers, URL = server URL + `health-path` (default `/health`).
  - `deregister-critical-service-after` is sent in whole minutes (`"Nm"`).

then sends `PUT /v1/agent/service/register`.

**pulsate (heartbeat):** only for TTL checks. `UP` → `PUT /v1/agent/check/pass/service:{id}`; anything else → `fail` with the status description. If `pass` fails, it lists service ids and **re-registers** if this instance is missing (recovering from a Consul restart).

**deregister:** `PUT /v1/agent/service/deregister/{id}`; blocking when `fail-fast` is true.

## Health indicator

`ConsulHealthIndicator` (requires `micronaut-management` on the classpath and `consul.client.health-check=true`) calls `GET /v1/status/leader` and reports `consul` `UP` with detail `leader`, or `DOWN` with the exception.

## KV watcher

Package `io.micronaut.discovery.consul.watch` is active only when `consul.client.watch.enabled=true` (package-level `@Requires` in `discovery-client/src/main/java/io/micronaut/discovery/consul/watch/package-info.java`). It is enabled automatically by the Consul importer when the import URI has `watch=true`.

```mermaid
flowchart LR
    trigger["WatchTrigger<br/>StartupEvent / ShutdownEvent"]
    factory["WatchFactory"]
    native["NativeWatcher"]
    files["ConfigurationsWatcher<br/>json / yaml / properties"]
    bq["BlockedQueriesConsulClient<br/>GET /v1/kv/{key}?recurse&index"]
    filter["BlockedQueryClientFilter<br/>adds wait=10m"]
    handler["PropertiesChangeHandler"]
    env["Environment + RefreshEvent"]

    trigger --> factory
    factory --> native
    factory --> files
    native --> bq
    files --> bq
    bq --> filter
    native --> handler
    files --> handler
    handler --> env
```

- **Paths** (`WatchFactory.computeKvPaths`): importer-supplied `consul.client.watch.imported-paths` if present; otherwise `config/application`, `config/{appName}`, and `…,{env}` variants for each active environment (base path from `consul.client.config.path`, default `config/`).
- **Format:** `consul.client.watch.imported-format`, else `consul.client.config.format`. `NATIVE` → `NativeWatcher`; `JSON`/`YAML`/`PROPERTIES` → `ConfigurationsWatcher`; `FILE` is rejected with `ConfigurationException`.
- **Long polling:** `AbstractWatcher` delays each call by `delay-duration`, then calls `watchValues(key, recurse, index)` with the highest `ModifyIndex` seen (`NativeWatcher` watches `path/` recursively; `ConfigurationsWatcher` reads the single key non-recursively). `BlockedQueryClientFilter` appends `wait=<max-wait-duration>` whenever `index` is present; `BlockingQueriesConfiguration` sets the client read timeout to `wait + wait/16` so the HTTP call outlives the Consul wait.
- **Errors:** 404 stops watching that path; `ReadTimeoutException` re-subscribes; other errors stop watching that path and log.
- **Changes:** `PropertiesChangeHandler.handleChanges` diffs previous and next maps, replaces the property source named `consul-{name}` or `consul-{name}[{env}]` in the `Environment` while keeping order, and publishes a `RefreshEvent`. For importer-supplied paths it instead calls `environment.refreshAndDiff()` on the `TaskExecutors.BLOCKING` executor and publishes that diff.

## Non-obvious behaviour

- Consul's service id `consul` is reserved: `getInstances("consul")` never queries Consul.
- `consul.client.discovery.passing` defaults to `false`, so unhealthy instances are returned unless configured otherwise.
- The watcher's `isWatching()` only becomes true after the first successful response for at least one path.
