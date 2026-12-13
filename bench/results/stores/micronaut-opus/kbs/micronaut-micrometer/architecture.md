---
title: Architecture
summary: C4-style view of micronaut-micrometer - how the core, registry, observation and annotation modules fit together, the bean-conditional design, and how directories map to modules.
order: 10
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - buildSrc/src/main/groovy/io.micronaut.build.internal.micrometer-module.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.micrometer-registry.gradle
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/micrometer/MeterRegistryFactory.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/annotation/RequiresMetrics.java
  - micrometer-observation/src/main/java/io/micronaut/micrometer/observation/DefaultObservedFactory.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/web/WebMetricsServerCondition.java
---

# Architecture

micronaut-micrometer is a **library**, not a service. It is a multi-module Gradle build that publishes a family of Maven artifacts under the group `io.micronaut.micrometer` (`gradle.properties`). Applications built on the Micronaut framework add one or more of these artifacts to their classpath; at startup the Micronaut bean context discovers the factories and listeners in them and wires [Micrometer](https://micrometer.io) meter registries, metric binders, AOP interceptors, HTTP filters and management endpoints into the application. Nothing in this repository runs on its own.

## Context view

```mermaid
flowchart LR
    dev["Application developer"]
    subgraph app["Micronaut application (JVM process)"]
        lib["micronaut-micrometer modules"]
        mn["Micronaut core / http / management / jdbc / cache / grpc"]
    end
    ops["Operator or Prometheus scraper"]
    backends["Metrics backends<br/>Datadog, CloudWatch, OTLP, StatsD, Graphite, ..."]
    pgw["Prometheus Pushgateway"]
    tracing["Micrometer Tracing bridge<br/>(supplied by the app, e.g. micronaut-tracing)"]

    dev -->|"adds dependency, annotates with @Timed / @Counted / @Observed"| lib
    lib -->|"hooks into beans, filters, endpoints"| mn
    ops -->|"GET /metrics, GET /prometheus"| app
    lib -->|"push via Micrometer registry"| backends
    lib -->|"scheduled push"| pgw
    tracing -->|"Tracer, Propagator beans"| lib
```

- **Users** are developers of Micronaut applications (who choose modules and configure them under `micronaut.metrics.*` / `micrometer.observation.*`) and operators who read the metrics.
- **External systems** are the monitoring backends. This repository never talks to them directly: each `micrometer-registry-*` module instantiates the corresponding Micrometer registry, and the Micrometer library does the network I/O (push for most, pull for Prometheus via the `/prometheus` endpoint).
- **Micrometer Tracing** is optional. The observation module only creates tracing handlers when the application supplies `io.micrometer.tracing.Tracer` (and `Propagator`) beans (`micrometer-observation/src/main/java/io/micronaut/micrometer/observation/DefaultObservedFactory.java:91`).

## Container / module view

```mermaid
flowchart TD
    bom["micrometer-bom<br/>(platform BOM)"]
    ann["micrometer-annotation<br/>(compile-time AnnotationMappers)"]
    core["micrometer-core<br/>(composite registry, binders, interceptors, /metrics)"]
    regs["micrometer-registry-* (21 modules)<br/>one Micrometer registry each"]
    prom["micrometer-registry-prometheus<br/>(+ /prometheus endpoint)"]
    pgw["micrometer-registry-prometheus-pushgateway"]
    obs["micrometer-observation<br/>(ObservationRegistry, @Observed)"]
    obshttp["micrometer-observation-http<br/>(server/client observation filters)"]
    obsds["micrometer-observation-datasource<br/>(JDBC proxy via datasource-micrometer)"]

    regs -->|"api"| core
    prom -->|"api"| core
    pgw -->|"api"| prom
    obs -->|"api"| ann
    obshttp -->|"api"| obs
    obshttp -->|"api"| ann
    core -.->|"test annotation processor"| ann
    bom -.->|"manages versions of all"| core
```

| Module (directory) | Responsibility | Page |
|---|---|---|
| `micrometer-core` | `CompositeMeterRegistry` factory, `ExportConfigurationProperties`, built-in binders (JVM, system, executor, JDBC/R2DBC pools, JCache, Logback, Netty, gRPC, retry, HTTP), `@Timed`/`@Counted` interceptors, `metrics` management endpoint, logging registry | [Core](components/core.md), [Binders](components/binders.md) |
| `micrometer-registry-*` | One `@Factory` per backend creating the Micrometer registry from `micronaut.metrics.export.<backend>` | [Registries](components/registries.md) |
| `micrometer-annotation` | `AnnotationMapper`s that turn `@Timed`, `@Counted`, `@Observed` into Micronaut interceptor bindings at compile time | [Observation](components/observation.md) |
| `micrometer-observation` | `ObservationRegistry` bean, handler grouping, `@Observed` interceptor, context propagation | [Observation](components/observation.md) |
| `micrometer-observation-http` | `ObservationServerFilter` / `ObservationClientFilter` | [Observation](components/observation.md) |
| `micrometer-observation-datasource` | Wraps every `DataSource` bean in a `datasource-proxy` with observation listener | [Observation](components/observation.md) |
| `micrometer-bom` | Bill of materials for all published modules and managed third-party versions | [Development](development.md) |
| `test-suite*`, `test-suite/*` | Documentation examples in Java, Groovy, Kotlin, Python; serialization and datasource-observation integration tests (not published) | [Development](development.md) |

## Key design decisions

### Everything is conditional on the classpath and configuration

Every bean in the project carries `@Requires` conditions. The central one is `@RequiresMetrics` (`micrometer-core/src/main/java/io/micronaut/configuration/metrics/annotation/RequiresMetrics.java:42`): `micronaut.metrics.enabled` must not be `false` and a `MeterRegistry` bean must exist. Binders add their own `micronaut.metrics.binders.<name>.enabled` flag and usually a class/bean requirement (e.g. `DataSourcePoolMetadata`, `CacheManager`, `ConnectionPool`). Registry modules are gated by a package-level `@Requires(property = "micronaut.metrics.export.<backend>.enabled", notEquals = "false")` in their `package-info.java`. The consequence: adding a jar turns a feature on by default; turning it off is done by configuration. Integrations with optional Micronaut modules (`micronaut-management`, `micronaut-http-server-netty`, `micronaut-jdbc`, `micronaut-cache`, gRPC, R2DBC, Logback, retry) are `compileOnly` in `micrometer-core/build.gradle.kts`, so the application decides which ones are present.

### One composite registry fans out to all backends

`MeterRegistryFactory` (`micrometer-core/src/main/java/io/micronaut/configuration/metrics/micrometer/MeterRegistryFactory.java:60`) collects every `MeterRegistry` bean the registry modules created, adds them to a `@Primary CompositeMeterRegistry`, and falls back to a `SimpleMeterRegistry` when none exist. Application code and all binders inject `MeterRegistry` and therefore write to the composite. Details in [Core](components/core.md).

### Registry configuration is passed through, not modelled

Registry factories do not define per-backend configuration classes. `ExportConfigurationProperties` binds `micronaut.metrics.export.*` into a flat `java.util.Properties` with camelCase keys, and each factory passes `exportConfig::getProperty` as the Micrometer `*Config` lambda. Micrometer then reads keys like `datadog.apiKey` or `prometheus.step` itself. This keeps the modules thin (one class each) and means any option a Micrometer registry supports is configurable without code changes here. The New Relic Telemetry module is the only one with its own config interface (`NewRelicTelemetryMicronautConfig`), still backed by the same properties.

### Two generations of HTTP instrumentation coexist

`micrometer-core` has meter-based HTTP filters (`ServerMetricsFilter`, `ClientMetricsFilter`) producing `http.server.requests` / `http.client.requests` timers. `micrometer-observation-http` produces observations with the same names. To avoid double-counting, `WebMetricsServerCondition` (`micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/web/WebMetricsServerCondition.java:27`) disables the core server filter when `ObservationServerFilter` is on the classpath, unless `micrometer.observation.http.server.enabled` is explicitly set to `false`. `WebMetricsClientCondition` does the same on the client side.

### Native image support

Modules carry `@TypeHint`s and, for StatsD, a native-image-specific UDP line sink (`NativeImageStatsdCondition`) because Micronaut applications are routinely compiled with GraalVM. CI runs a native test job (`.github/workflows/graalvm-latest.yml`).

## Directory layout

| Path | Contents |
|---|---|
| `micrometer-*/src/main/java` | Module sources. Core packages live under `io.micronaut.configuration.metrics.*`; observation and annotation modules under `io.micronaut.micrometer.*`. |
| `micrometer-*/src/test` | Spock (Groovy) and JUnit tests per module |
| `buildSrc/src/main/groovy` | Convention plugins: `micrometer-base`, `micrometer-module`, `micrometer-registry`, `micrometer-test-suite` |
| `gradle/libs.versions.toml` | Version catalog (Micronaut 5.2.x, Micrometer 1.17.1, Micrometer Tracing 1.7.1) |
| `src/main/docs/guide` | AsciiDoc user guide published to GitHub Pages |
| `test-suite`, `test-suite-groovy`, `test-suite-kotlin`, `test-suite-python` | Sources for the guide's `snippet::` examples, compiled and tested in each language |
| `config/` | Checkstyle, license header, `accepted-api-changes.json` for binary-compatibility checks |
| `.github/workflows` | CI, release, native, Python, Sonar, vulnerability audit |
