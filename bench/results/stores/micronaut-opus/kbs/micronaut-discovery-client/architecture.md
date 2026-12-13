---
title: Architecture
summary: C4-style view of micronaut-discovery-client - the single library module, its provider packages (Consul, Eureka, Vault, Spring Cloud Config), how they plug into Micronaut, and the key design decisions.
order: 10
sources:
  - settings.gradle
  - discovery-client/build.gradle
  - discovery-client/src/main/java/io/micronaut/discovery
  - discovery-client/src/main/resources/META-INF/services/io.micronaut.context.env.PropertySourceImporter
  - buildSrc/src/main/groovy
---

# Architecture

## What kind of system this is

`micronaut-discovery-client` is a **library**, not a deployable service. It is a single Java module (`discovery-client`) published to Maven Central as `io.micronaut.discovery:micronaut-discovery-client`, plus a BOM (`discovery-client-bom`). A Micronaut application adds it to its classpath and, depending on configuration, the library activates beans that:

- register the running application with **HashiCorp Consul** or **Netflix Eureka** and keep the registration alive with heartbeats/TTL checks;
- resolve other services by id through Consul or Eureka (Micronaut's `DiscoveryClient` SPI), which powers `@Client(id = "...")` load balancing;
- load distributed configuration from **Consul KV**, **HashiCorp Vault** (KV v1/v2) or a **Spring Cloud Config Server**, either through the modern `micronaut.config.import` importers or the deprecated bootstrap `ConfigurationClient` path;
- optionally watch Consul KV with blocking queries and publish `RefreshEvent`s when values change.

Everything else in the repository (`discovery-client-tests`, `test-suite-*`) is test or documentation code.

## Context view

```mermaid
flowchart LR
    app["Micronaut application<br/>(uses this library)"]
    lib["micronaut-discovery-client<br/>(io.micronaut.discovery)"]
    core["Micronaut core<br/>discovery-core, http-client, retry, reactor"]
    consul["HashiCorp Consul agent<br/>HTTP API /v1"]
    eureka["Netflix Eureka server<br/>REST /eureka"]
    vault["HashiCorp Vault<br/>KV v1 / v2"]
    scc["Spring Cloud Config Server"]
    dns["DNS (TXT records)"]

    app -->|"depends on"| lib
    lib -->|"implements SPIs of"| core
    lib -->|"register, discover, KV, health"| consul
    lib -->|"register, heartbeat, discover"| eureka
    lib -->|"read secrets"| vault
    lib -->|"read app/profile config"| scc
    lib -.->|"optional server lookup"| dns
```

All network access goes through Micronaut declarative HTTP clients (`@Client` interfaces compiled at build time). DNS lookup (`DnsResolver`, JNDI `com.sun.jndi.dns.DnsContextFactory`) is only used when `shouldUseDns` is enabled on a discovery client configuration (`discovery-client/src/main/java/io/micronaut/discovery/client/DnsResolver.java`).

## Component view

```mermaid
flowchart TD
    subgraph shared["io.micronaut.discovery.client (shared base)"]
        dcc["DiscoveryClientConfiguration"]
        dsil["DiscoveryServerInstanceList"]
        dsar["DiscoveryServiceAutoRegistration"]
        dpsl["DistributedPropertySourceLocator<br/>(legacy bootstrap)"]
    end
    subgraph imports["io.micronaut.discovery.imports"]
        binder["RemoteConfigImportOptionBinder"]
        ctxf["RemoteConfigImporterContextFactory"]
    end
    subgraph consulPkg["io.micronaut.discovery.consul"]
        consulClient["AbstractConsulClient / ConsulClient"]
        consulReg["ConsulAutoRegistration"]
        consulImp["ConsulPropertySourceImporter"]
        consulWatch["watch: WatchFactory, Watchers"]
    end
    subgraph eurekaPkg["io.micronaut.discovery.eureka"]
        eurekaClient["AbstractEurekaClient"]
        eurekaReg["EurekaAutoRegistration"]
    end
    subgraph cfgPkg["vault and spring packages"]
        vaultImp["VaultPropertySourceImporter"]
        springImp["SpringCloudPropertySourceImporter"]
    end

    consulReg --> dsar
    eurekaReg --> dsar
    consulReg --> consulClient
    eurekaReg --> eurekaClient
    consulImp --> binder
    vaultImp --> binder
    springImp --> binder
    consulImp --> ctxf
    vaultImp --> ctxf
    springImp --> ctxf
    consulImp -.->|"watch=true metadata"| consulWatch
```

| Package | Responsibility | Page |
|---|---|---|
| `io.micronaut.discovery.client` | Shared base classes: `DiscoveryClientConfiguration` (host/port/zones/DNS), `DiscoveryServerInstanceList`, `DiscoveryServiceAutoRegistration`, `DistributedPropertySourceLocator`, DNS helpers | [Service discovery and registration](components/service-discovery.md) |
| `io.micronaut.discovery.consul` (+ `client.v1`, `registration`, `health`, `condition`) | Consul HTTP client, auto registration with TTL/HTTP checks, `DiscoveryClient` implementation, health indicator | [Consul](components/consul.md) |
| `io.micronaut.discovery.consul.watch`, `client.v1.blockingqueries` | Long-polling KV watcher that refreshes the environment | [Consul](components/consul.md) |
| `io.micronaut.discovery.eureka` (+ `client.v2`, `registration`, `health`, `condition`) | Eureka REST client, registration and heartbeat, `DiscoveryClient` implementation | [Eureka](components/eureka.md) |
| `io.micronaut.discovery.imports`, `*.imports` | `micronaut.config.import` importers for `consul://`, `vault://`, `springcloud://` | [Distributed configuration](components/distributed-configuration.md) |
| `io.micronaut.discovery.consul.config`, `vault.config`, `spring.config` | Deprecated bootstrap `ConfigurationClient` implementations and the Vault / Spring Cloud HTTP clients | [Distributed configuration](components/distributed-configuration.md) |

## Key design decisions

### Configuration-driven activation
No bean does anything unless its configuration prefix is present. Consul beans carry `@RequiresConsul`, which requires `consul.client` to be set and `consul.client.enabled` not false (`discovery-client/src/main/java/io/micronaut/discovery/consul/condition/RequiresConsul.java`). Eureka uses `RequiresEurekaCondition`: `eureka.client.*` must exist and discovery or registration must be enabled (`discovery-client/src/main/java/io/micronaut/discovery/eureka/condition/RequiresEurekaCondition.java`). Vault requires `vault.client`; the Vault client version is selected by package-level `@Requires(property = "vault.client.kv-version", value = "V1"|"V2")` in `discovery-client/src/main/java/io/micronaut/discovery/vault/config/v1/package-info.java` and `v2/package-info.java`. Spring Cloud requires `spring.cloud.config.enabled=true`. This lets one artifact serve all providers without classpath splitting.

### Compile-time declarative HTTP clients
Provider APIs are declared as annotated interfaces/abstract classes (`ConsulOperations`, `EurekaOperations`, `VaultConfigHttpClientV1/V2`, `SpringCloudConfigClient`). Micronaut generates the implementations at compile time, which keeps the module GraalVM-native friendly; `@TypeHint` and `META-INF/native-image/.../reflect-config.json` cover the remaining reflection. Retries are declared with `@Retryable` and configured by expressions such as `${consul.client.registration.retry-count:3}`.

### Two configuration-loading paths
- **Preferred (5.x):** `PropertySourceImporter` implementations registered through `discovery-client/src/main/resources/META-INF/services/io.micronaut.context.env.PropertySourceImporter`, triggered by `micronaut.config.import` URIs. Each importer builds a small, isolated **child `ApplicationContext`** (`RemoteConfigImporterContextFactory`) that only scans the needed packages and has registration/discovery disabled, so it can reuse the existing HTTP client beans before the main context exists.
- **Legacy:** `ConfigurationClient` beans run in the bootstrap context through `DistributedPropertySourceLocator` when `micronaut.config-client.enabled=true`. Each use logs a one-time deprecation warning (`LegacyConfigurationClientDeprecationLogger`).

### Bootstrap compatibility
Beans needed before the main context starts (configurations, Consul client, Vault/Spring Cloud clients, legacy config clients) are annotated `@BootstrapContextCompatible`. Registration, health and watch beans are not, because they need the running server.

### Reactive, non-blocking I/O with selective blocking
All client calls return Reactive Streams `Publisher`s, consumed with Reactor (`Flux`/`Mono`). Blocking happens only where the framework requires a synchronous answer: config import (`blockFirst()` in `ConsulImportSupport`, `VaultImportSupport`, `SpringCloudImportSupport`), the legacy locator (`block()` with `micronaut.config-client.read-timeout`, default 10s), and fail-fast deregistration.

### Serialization neutrality
Jackson Databind and Micronaut Serde are both `compileOnly`; the application chooses one. Eureka's client relies on Jackson root-wrapping features (`@JacksonFeatures` on `AbstractEurekaClient`). The 5.2.0 release changed Consul address fields from `InetAddress` to `String` so they decode under Jackson 3.2 without DNS lookups (`src/main/docs/guide/breaks.adoc`).

## Directory layout

| Path | Contents |
|---|---|
| `discovery-client/` | The published library: `src/main/java/io/micronaut/discovery/**`, native-image metadata, service loader file; Spock tests in `src/test/groovy` |
| `discovery-client-bom/` | BOM (`io.micronaut.build.internal.bom` plugin) |
| `discovery-client-tests/` | Extra Spock tests run against Micronaut Serde instead of Jackson Databind |
| `test-suite-consul-graal*`, `test-suite-consul-utils`, `test-suite-consul-watch` | Consul integration and GraalVM native tests (Testcontainers image `consul:1.9.0`) |
| `test-suite-spring-cloud-config-server/` | JUnit 5 tests of Spring Cloud Config response models |
| `test-suite-docs-{java,kotlin,groovy,python}/` | Code samples for the user guide |
| `src/main/docs/guide/` | Asciidoc user guide (`toc.yml`) |
| `buildSrc/` | Convention plugins `io.micronaut.build.internal.discovery-client-*` |
| `gradle/libs.versions.toml` | Version catalog (Micronaut 5.2.x, Serde, Reactor, Validation, Testcontainers) |

See [Development](development.md) for build and CI details.
