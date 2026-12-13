---
title: Consul integration
summary: How the library talks to a Consul agent - HTTP client operations, service registration and TTL heartbeats, discovery, health indicator, blocking-query KV watch.
order: 20
sources:
  - discovery-client/src/main/java/io/micronaut/discovery/consul/client/v1/ConsulOperations.java
  - discovery-client/src/main/java/io/micronaut/discovery/consul/registration/ConsulAutoRegistration.java
  - discovery-client/src/main/java/io/micronaut/discovery/consul/watch/WatchFactory.java
  - discovery-client/src/main/java/io/micronaut/discovery/consul/ConsulConfiguration.java
---
# Consul integration

Package `io.micronaut.discovery.consul`. Activated when `consul.client.*` properties exist and `consul.client.enabled` is not false (`consul/condition/RequiresConsul.java`).

## HTTP client

`ConsulOperations` (`discovery-client/src/main/java/io/micronaut/discovery/consul/client/v1/ConsulOperations.java`) is a declarative client; `AbstractConsulClient` is annotated `@Client(id = "consul", path = "/v1")`, so the service id `consul` can be configured via `micronaut.http.services.consul.*`. `ConsulAclTokenFilter` adds the ACL token (`consul.client.acl-token`).

| Consul endpoint | Used for |
|---|---|
| `GET/PUT /v1/kv/{key}` | read (`?recurse`, `dc`, `raw`, `separator`) / write config values |
| `PUT /v1/agent/service/register`, `/agent/service/deregister/{service}` | service registration |
| `PUT /v1/agent/check/pass|warn|fail/{checkId}` | TTL check heartbeats |
| `GET /v1/health/service/{service}` | find instances (`passing`, `tag`, `dc`) |
| `GET /v1/catalog/services`, `/catalog/nodes`, `PUT /catalog/register|deregister` | catalog |
| `GET /v1/agent/services`, `/agent/members`, `/agent/self`, `/status/leader` | agent info; leader used by health indicator |

## Registration and heartbeat

`ConsulAutoRegistration` extends `DiscoveryServiceAutoRegistration`. It registers a `ConsulNewServiceEntry` (name, address, port, tags incl. `group=`/`zone=` and instance metadata, checks). For TTL (non-HTTP) checks it calls `pass` with check id `service:<generated id>` on UP and `fail` otherwise. If a pass fails and the service id is no longer in the agent's service list, it re-registers.

## Discovery

`ConsulServiceInstanceList` / `ConsulServiceInstance` map `ConsulHealthEntry` results to Micronaut `ServiceInstance`s. `ConsulHealthIndicator` (needs management on classpath; `consul.client.health-check` default true) reports Consul status.

## Config and watch

- `ConsulConfigurationClient` (legacy bootstrap, needs `micronaut.config-client.enabled=true`) reads KV from paths derived from `consul.client.config.path` with formats `NATIVE`, `JSON`, `YAML`, `PROPERTIES`. Import path: `ConsulPropertySourceImporter` (see [Remote configuration](remote-config.md)).
- Watch (`consul.client.watch.enabled`, package `consul/watch`): `WatchFactory` computes KV paths (`config/application`, `config/<app>` plus `,<profile>` variants, or the imported paths) and builds a `NativeWatcher` or `ConfigurationsWatcher` per format. Watchers use `BlockedQueriesConsulClient` (`GET /v1/kv/{key}?recurse&index=`), a Consul blocking query configured by `consul.client.blocking-queries.*` (`BlockedQueryClientFilter`). Changes go through `PropertiesChangeHandler`, which refreshes the environment.
