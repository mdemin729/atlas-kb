---
title: micronaut-micrometer
summary: Micronaut integration library for Micrometer, providing metric registries, binders, HTTP and JDBC instrumentation, observation support and management endpoints for many monitoring backends.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
---

# micronaut-micrometer

This repository (`micronaut-projects/micronaut-micrometer`, version 6.1.2) integrates [Micrometer](https://micrometer.io) with the Micronaut framework. Applications add `micronaut-micrometer-core` and one or more `micronaut-micrometer-registry-*` modules. Micronaut then creates a composite `MeterRegistry`, binds JVM, system, HTTP, pool and Netty metrics, and exports them to the chosen backends.

A second family of modules (`micrometer-observation*`) supports Micrometer's Observation API: `@Observed`, HTTP client and server observations, and JDBC `DataSource` observations. A BOM module aligns all versions.

Technologies: Java, Gradle (convention plugins in `buildSrc`), Micronaut compile-time DI/AOP, Micrometer 1.17, Reactor, and GraalVM native-image support.

```mermaid
flowchart LR
    app["Micronaut app"] --> core["micrometer-core"]
    app --> regs["micrometer-registry-*"]
    app --> obs["micrometer-observation*"]
    regs --> core
    core --> mm["Micrometer"]
    obs --> mm
    regs -->|"export"| backends["Monitoring backends"]
```

## Pages

- [Architecture](architecture.md): module map, context, design decisions, directory layout.
- [Interfaces](interfaces.md): published artifacts, endpoints and configuration, plus consumed dependencies and backends.
- [micrometer-core](components/core.md): composite registry assembly, binders, interceptors, `/metrics` endpoint.
- [Registry modules](components/registries.md): the per-backend `micrometer-registry-*` modules and the Prometheus endpoint.
- [Observation modules](components/observation.md): `@Observed`, HTTP and DataSource observations.
- [Development](development.md): build, tests, CI and release.
