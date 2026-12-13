---
title: Architecture
summary: Context, module layout and design decisions of micronaut-discovery-client - one main library module plus a BOM and test suites, with Consul, Eureka, Vault and Spring Cloud Config backends.
order: 10
sources:
  - settings.gradle
  - gradle.properties
  - discovery-client/build.gradle
  - discovery-client/src/main/resources/META-INF/services/io.micronaut.context.env.PropertySourceImporter
  - discovery-client/src/main/java/io/micronaut/discovery/imports/RemoteConfigImporterContextFactory.java
---
# Architecture

## Context

The repository publishes a Micronaut library (`io.micronaut.discovery:micronaut-discovery-client`, version 5.2.0 per `gradle.properties`). It is embedded in a user's Micronaut application. At run time it talks over HTTP to external discovery and configuration servers.

```mermaid
flowchart LR
    app["Micronaut application<br/>(uses discovery-client)"]
    lib["micronaut-discovery-client"]
    consul["HashiCorp Consul agent<br/>(/v1 API)"]
    eureka["Eureka server<br/>(context path /eureka)"]
    vault["HashiCorp Vault<br/>(KV v1 / v2)"]
    spring["Spring Cloud Config Server"]
    core["micronaut-core:<br/>discovery-core, http-client, retry"]
    app --> lib
    lib --> core
    lib -->|"register, heartbeat, discover, KV read, watch"| consul
    lib -->|"register, heartbeat, discover"| eureka
    lib -->|"read secrets"| vault
    lib -->|"read config"| spring
```

## Modules (Gradle projects)

Declared in `settings.gradle`:

| Project | Role |
|---|---|
| `discovery-client` | The only shipped code: all Java under `io.micronaut.discovery.*` |
| `discovery-client-bom` | Bill of materials for the artifact |
| `discovery-client-tests` | Shared Spock tests (e.g. Consul address serde, Vault serialization) |
| `test-suite-consul-graal`, `-graal-serde`, `-graal-jacksondatabind`, `-watch`, `-utils`, `test-suite-spring-cloud-config-server` | Integration/native-image test suites |
| `test-suite-docs-java/kotlin/groovy/python` | Documentation example suites |
| `buildSrc` | Convention plugins `io.micronaut.build.internal.discovery-client-*` |

## Packages inside `discovery-client`

```mermaid
flowchart TD
    client["discovery.client<br/>base config, auto-registration, DNS"]
    consul["discovery.consul<br/>client.v1, registration, watch, health, config, imports"]
    eureka["discovery.eureka<br/>client.v2, registration, health"]
    vault["discovery.vault<br/>config v1/v2, imports"]
    spring["discovery.spring<br/>config client, imports"]
    imports["discovery.imports<br/>shared import plumbing"]
    consul --> client
    eureka --> client
    vault --> imports
    spring --> imports
    consul --> imports
```

- Each backend has declarative HTTP clients (`@Client` interfaces), a `@ConfigurationProperties` class and conditional beans guarded by `@Requires`. See [Consul](components/consul.md), [Eureka](components/eureka.md) and [Remote configuration](components/remote-config.md).
- `DiscoveryClientConfiguration` (`discovery-client/src/main/java/io/micronaut/discovery/client/DiscoveryClientConfiguration.java`) extends `HttpClientConfiguration` and is the base for Consul and Eureka settings (host, port, secure, context path, experimental DNS).
- `DiscoveryServiceAutoRegistration` is the shared template for `ConsulAutoRegistration` and `EurekaAutoRegistration`.

## Design decisions

- **Everything is opt-in via configuration.** Beans activate only when properties exist: `consul.client.*` (`RequiresConsul`), `eureka.client.*` (`RequiresEureka`), `vault.client.*`, `spring.cloud.config.enabled`. Nothing starts without them.
- **Two config mechanisms.** The preferred path is `micronaut.config.import` with `consul://`, `vault://`, `springcloud://` URIs, implemented as `PropertySourceImporter` services registered in `META-INF/services`. The legacy bootstrap `ConfigurationClient` path (`DistributedPropertySourceLocator`, `micronaut.config-client.enabled`) is retained but deprecated (`LegacyConfigurationClientDeprecationLogger`).
- **Importers use a private ApplicationContext.** Imports run before the main context exists, so `RemoteConfigImporterContextFactory` builds a minimal context limited to selected packages, with events and eager beans disabled, to reuse the existing HTTP clients.
- **Compile-time clients and serde.** Annotation processors (`micronaut.graal`, validation, serde) generate metadata; Jackson/serde/management are `compileOnly`, so users supply their own. GraalVM reflection metadata lives in `src/main/resources/META-INF/native-image`.
- **Reactive API.** Clients return `Publisher`; Reactor is an implementation dependency.
- **Retries** use `@Retryable` with property-driven attempts/delay (e.g. Consul registration, Vault `retry-count`/`retry-delay`).

## Directory map

| Path | Content |
|---|---|
| `discovery-client/src/main/java/io/micronaut/discovery/` | Library code by backend |
| `src/main/docs/guide/` | Asciidoc user guide |
| `buildSrc/src/main/groovy/` | Build conventions |
| `config/` | Checkstyle, license header, accepted API changes (`accepted-api-changes.json`) |
| `.github/workflows/` | CI (see [Development](development.md)) |
