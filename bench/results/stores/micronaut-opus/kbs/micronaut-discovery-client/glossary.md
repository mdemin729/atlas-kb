---
title: Glossary
summary: Definitions of project-specific and domain terms used in micronaut-discovery-client - config import, bootstrap ConfigurationClient, native/file formats, TTL check, blocking query, service id, zones.
order: 80
sources:
  - discovery-client/src/main/java/io/micronaut/discovery
  - src/main/docs/guide/toc.yml
---

# Glossary

| Term | Meaning in this repository |
|---|---|
| **Config import** | Micronaut 5 mechanism: `micronaut.config.import` lists URIs, and a `PropertySourceImporter` matching the URI scheme loads each one. This library provides the `consul`, `vault` and `springcloud` importers. It is the preferred way to load remote config. See [Distributed configuration](components/distributed-configuration.md). |
| **Bootstrap / legacy `ConfigurationClient`** | The older path. With `micronaut.config-client.enabled=true`, a bootstrap context runs `DistributedPropertySourceLocator`, which calls the `ConfigurationClient` bean. It is deprecated and logs a warning once. |
| **Importer child context** | A minimal `ApplicationContext` built by `RemoteConfigImporterContextFactory` so that importers can use the declarative HTTP clients before the main context exists. |
| **`@BootstrapContextCompatible`** | Marks beans that may be created in the bootstrap context (configurations, clients, legacy config clients). |
| **Service id** | The logical name used to resolve instances (`@Client(id = "...")`). `consul` and `eureka` are reserved for the discovery servers themselves. Application ids are hyphenated before lookup. |
| **`DiscoveryClient`** | Micronaut core SPI (`getInstances`, `getServiceIds`), implemented by `AbstractConsulClient` and `AbstractEurekaClient`. |
| **`ServiceInstanceList`** | Micronaut core SPI that supplies static instances for an id. `ConsulServiceInstanceList` and `EurekaServiceInstanceList` supply the discovery server addresses. |
| **Auto registration** | Core `AutoRegistration` lifecycle: `register` when the server starts, `pulsate` on each heartbeat, `deregister` on shutdown. Implemented by `ConsulAutoRegistration` and `EurekaAutoRegistration`. |
| **Pulsate** | The heartbeat callback that receives the current `HealthStatus`. |
| **TTL check** | A Consul check that the service must keep passing (`/agent/check/pass/...`). It is used when the heartbeat is enabled and `check.http=false`. The TTL is the heartbeat interval plus 10s. |
| **HTTP check** | A Consul check where Consul polls `{server}{health-path}` (default `/health`) at `check.interval`. |
| **Fail fast** | For registration: stop the embedded server if registration fails, and block on deregistration. For config: fail startup when config cannot be found. |
| **Native format** | Consul KV layout where each key is one property (`config/application/foo.bar = value`). |
| **File format** | Consul KV layout where keys are file names with extensions (`config/application.yml`) and values are whole documents. |
| **JSON / YAML / PROPERTIES format** | Consul KV layout where a key such as `config/application,dev` holds one document in that format. |
| **`application[env]` / `name,env`** | How property sources are named for each environment. Consul keys use `,env`. Property source names use `[env]`. |
| **Blocking query** | Consul long polling: a `GET` with `index=N&wait=10m` returns only after the data changes or the wait expires. The KV watcher uses it. |
| **KV watcher** | `io.micronaut.discovery.consul.watch`. Polls Consul KV paths and publishes `RefreshEvent`s when values change. |
| **`RefreshEvent`** | Micronaut event that refreshes `@Refreshable` beans and configuration properties. |
| **Default zone / zones** | Lists of discovery server URLs. `zones` maps a zone name to URLs (Eureka terminology). |
| **KV v1 / v2** | The versions of the Vault key-value secrets engine. v2 paths contain `/data/`. |
| **Label** | Spring Cloud Config Server version selector, usually a git branch or tag. |
| **`InstanceInfo` / `LeaseInfo` / `DataCenterInfo`** | Eureka registration payload models, including `AmazonInfo` for AWS metadata. |
