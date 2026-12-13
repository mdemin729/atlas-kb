---
title: Architecture
summary: Module map of micronaut-micrometer, from core metrics, registry modules and observation modules to the BOM, with context diagram, design decisions and directory layout.
order: 10
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - buildSrc/src/main/groovy/io.micronaut.build.internal.micrometer-registry.gradle
  - micrometer-core/build.gradle.kts
  - micrometer-observation/build.gradle
---

# Architecture

`micronaut-micrometer` is a multi-module Gradle build (`rootProject.name = 'micrometer-parent'`, group `io.micronaut.micrometer`, version `6.1.2` per `gradle.properties`). It is a set of **libraries**, not a service: applications add the modules they need as dependencies and Micronaut's compile-time bean processing wires everything up.

## Context view

```mermaid
flowchart LR
    app["Micronaut application"]
    subgraph repo["micronaut-micrometer modules"]
        core["micrometer-core"]
        regs["micrometer-registry-*"]
        obs["micrometer-observation*"]
    end
    micrometer["Micrometer (io.micrometer)"]
    mnCore["Micronaut core / management / http"]
    backends["Monitoring backends (Prometheus, Datadog, CloudWatch, ...)"]
    scraper["Scraper / operator"]

    app -->|"depends on"| repo
    repo -->|"uses MeterRegistry, ObservationRegistry"| micrometer
    repo -->|"beans, filters, endpoints"| mnCore
    regs -->|"push metrics"| backends
    scraper -->|"GET /prometheus, /metrics"| app
```

External systems: Micrometer itself (version `managed-micrometer = 1.17.1` in `gradle/libs.versions.toml`), Micronaut core/management/HTTP, optional Micronaut sibling projects (cache, grpc, r2dbc, sql, reactor), and the monitoring backends each registry module talks to.

## Modules

| Module | Role |
|---|---|
| `micrometer-annotation` | Annotation processor mappers (`CountedAnnotationMapper`, `TimedSetAnnotationMapper`, `ObservedAnnotationMapper`) that bind Micrometer annotations to Micronaut AOP interceptors. |
| `micrometer-core` | The integration core: `CompositeMeterRegistry`, binders, HTTP metrics filters, `@Timed`/`@Counted` interceptors, `/metrics` endpoint. See [Core](components/core.md). |
| `micrometer-registry-*` (24 modules) | One `@Factory` per monitoring system creating a `MeterRegistry`. See [Registries](components/registries.md). |
| `micrometer-observation` | `ObservationRegistry` setup, `@Observed` interceptor, handler grouping, Reactor context propagation. See [Observation](components/observation.md). |
| `micrometer-observation-http` | HTTP client/server filters using the Observation API. |
| `micrometer-observation-datasource` | Wraps `DataSource` beans with a proxy that emits observations. |
| `micrometer-bom` | Published Bill of Materials (`io.micronaut.build.internal.bom`). |
| `test-suite`, `test-suite-groovy`, `test-suite-kotlin`, `test-suite-python`, `test-suite:*` | Test and documentation-snippet projects; not published libraries. |

```mermaid
flowchart TD
    annotation["micrometer-annotation"]
    core["micrometer-core"]
    reg["micrometer-registry-*"]
    obs["micrometer-observation"]
    obsHttp["micrometer-observation-http"]
    obsDs["micrometer-observation-datasource"]
    bom["micrometer-bom"]

    reg -->|"api"| core
    obs -->|"api"| annotation
    obsHttp --> obs
    obsDs --> obs
    bom -.->|"constrains versions of"| core
```

The registry convention plugin (`buildSrc/src/main/groovy/io.micronaut.build.internal.micrometer-registry.gradle`) gives every registry `api libs.managed.micrometer.core` and `api projects.micronautMicrometerCore`, with `micronaut-management` as `compileOnly`. The dependency edges for `obsHttp` and `obsDs` on `obs` are assumed from the module naming and the use of `io.micronaut.micrometer.observation.*` types (for example `ObservationPropagationContext` in `ObservationServerFilter`); their build files were not read.

## Key design decisions

- **Metrics via a composite registry.** `MeterRegistryFactory.compositeMeterRegistry` (`micrometer-core/.../micrometer/MeterRegistryFactory.java:60`) is the `@Primary` bean. It adds every `MeterRegistry` bean found, so several backends can run at once. If none exist it falls back to a `SimpleMeterRegistry`.
- **Everything is opt-out through properties.** The `@RequiresMetrics` meta-annotation (`.../annotation/RequiresMetrics.java`) requires `micronaut.metrics.enabled` not equal to `false` plus a `MeterRegistry` bean. Binders use `micronaut.metrics.binders.<name>.enabled`; registries use `micronaut.metrics.export.<name>.enabled`.
- **Optional dependencies are `compileOnly`.** Netty, gRPC, JCache, Logback, JDBC, R2DBC and Retry are `compileOnly` in `micrometer-core/build.gradle.kts`, and binders are guarded by `@Requires(classes = ...)` or `@Requires(beans = ...)`, so core works without them.
- **Registry configuration is passed through as flat properties.** `ExportConfigurationProperties` maps `micronaut.metrics.export.*` into a `java.util.Properties`, which each factory hands to Micrometer's own config (for example `new PrometheusMeterRegistry(exportConfig::getProperty)`). No per-backend config classes are needed.
- **Two parallel instrumentation systems.** The classic Meter API (`micrometer-core`) and the Observation API (`micrometer-observation*`). They are independent modules and can be used separately. The older web filter `ServerRequestMeterRegistryFilter` is `@Deprecated(forRemoval = true, since = "5.9")`.
- **Native-image friendly.** `@TypeHint` and `@Introspected` are used on endpoint payloads and registry types, and `micronaut-graal` is an annotation processor.
- **Binary compatibility is checked.** `config/accepted-api-changes.json` suggests API-compatibility checks run in the build; CI uploads `binary-compatibility-*.html` reports.

## Directory layout

| Path | Contents |
|---|---|
| `micrometer-*/src/main/java` | Module sources; packages `io.micronaut.configuration.metrics.*` (metrics) and `io.micronaut.micrometer.*` (observation and annotation). |
| `buildSrc/` | Convention plugins: `micrometer-base`, `micrometer-module`, `micrometer-registry`, `micrometer-test-suite`. |
| `gradle/libs.versions.toml` | Version catalog, including managed Micrometer and Micronaut sibling versions. |
| `config/` | Checkstyle, license header, accepted API changes. |
| `.github/workflows/` | CI, release, snapshot, GraalVM and Python workflows. |
| `.agents/`, `.clinerules/` | Instructions for AI coding tools; not part of the product. |

See [Development](development.md) for build and CI, and [Interfaces](interfaces.md) for the externally visible surface.
