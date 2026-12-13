---
title: Micronaut Micrometer
summary: Micronaut framework integration for Micrometer - composite meter registry, built-in binders, @Timed/@Counted/@Observed support, metrics and Prometheus endpoints, and 21 backend registry modules.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
---

# Micronaut Micrometer

micronaut-micrometer (`micronaut-projects/micronaut-micrometer`, version `6.1.2` in this checkout) integrates the [Micrometer](https://micrometer.io) metrics and observation libraries with the Micronaut framework. It is a multi-module Java library published to Maven Central under the group `io.micronaut.micrometer`; applications add the modules they need and Micronaut's compile-time dependency injection wires everything up at startup, guarded by classpath and configuration conditions.

At its centre, `micronaut-micrometer-core` creates a primary `CompositeMeterRegistry` that fans out to every backend registry on the classpath, binds standard metrics (JVM, system, executors, JDBC/R2DBC pools, caches, Logback, Netty, gRPC, retry, HTTP server and client), implements Micrometer's `@Timed` and `@Counted` as Micronaut AOP advice, and exposes a `metrics` management endpoint. Twenty-one `micronaut-micrometer-registry-*` modules each contribute one Micrometer registry (Prometheus with its `/prometheus` scrape endpoint, Prometheus Pushgateway, Datadog, CloudWatch, OTLP, StatsD, Stackdriver, New Relic, and more), configured by passing `micronaut.metrics.export.<backend>.*` straight through to Micrometer.

The observation modules add the Micrometer Observation API: an `ObservationRegistry` with meter and (optionally) tracing handlers, `@Observed` support, HTTP server/client observation filters with context propagation, and JDBC observation by proxying `DataSource` beans. A small annotation-processor module makes Micrometer's annotations interceptable at compile time.

**Main technologies:** Java (built and tested on GraalVM JDK 25), Micronaut 5.2, Micrometer 1.17, Micrometer Tracing 1.7, Project Reactor, Netty, Gradle with Micronaut build plugins, Spock/JUnit 5, AsciiDoc user guide.

```mermaid
flowchart LR
    dev["Micronaut application developer"]
    subgraph host["Micronaut application"]
        mm["micronaut-micrometer modules"]
    end
    scraper["Prometheus / operators"]
    backends["Metrics backends<br/>Datadog, CloudWatch, OTLP, StatsD, ..."]
    pgw["Prometheus Pushgateway"]
    tracer["Micrometer Tracing bridge<br/>(optional, from the app)"]

    dev -->|"dependencies + configuration + annotations"| mm
    scraper -->|"GET /metrics, GET /prometheus"| host
    mm -->|"push via Micrometer registries"| backends
    mm -->|"scheduled push"| pgw
    tracer -->|"Tracer, Propagator beans"| mm
```

The minimum Java version for consumers is set by the shared Micronaut build plugins and could not be determined from this repository.

## Pages

- [Architecture](architecture.md) — C4-style view of micronaut-micrometer - how the core, registry, observation and annotation modules fit together, the bean-conditional design, and how directories map to modules.
- [Interfaces](interfaces.md) — Everything crossing the repository boundary - published io.micronaut.micrometer Maven artifacts, the /metrics and /prometheus endpoints, metric names, SPIs, and the libraries, backends and configuration consumed.
- [Core module (micrometer-core)](components/core.md) — How micrometer-core builds the primary CompositeMeterRegistry, applies configurers, filters, binders and common tags, implements @Timed/@Counted and serves the metrics endpoint.
- [Built-in binders and HTTP metrics](components/binders.md) — Inventory of the metric sources in micrometer-core (JVM, system, executors, JDBC/R2DBC pools, JCache, Logback, Netty, gRPC, retry, HTTP server/client) with their enable flags, metric names and activation rules.
- [Registry modules (micrometer-registry-*)](components/registries.md) — The 21 backend registry modules - artifact, config prefix and wrapped Micrometer registry for each, plus the special cases (Prometheus endpoint, Pushgateway, CloudWatch, Stackdriver, StatsD native image, New Relic, Graphite).
- [Observation modules and annotation processing](components/observation.md) — How micrometer-observation, micrometer-observation-http, micrometer-observation-datasource and micrometer-annotation wire the Micrometer Observation API, @Observed, HTTP filters, JDBC proxying and tracing handlers.
- [Runtime flows](flows.md) — Sequence diagrams for application startup wiring of the composite registry, a measured HTTP request, a @Timed method call, a Prometheus scrape, and an observed HTTP request with tracing.
- [Configuration reference](configuration.md) — Every configuration property read by the code - micronaut.metrics.* (global, export, binders, web, tags) and micrometer.observation.* - with defaults and the class that reads it.
- [Development, build and release](development.md) — How to build and test the Gradle multi-project, what the buildSrc convention plugins and test suites do, and how CI, native tests, docs publishing and Maven Central releases work.
