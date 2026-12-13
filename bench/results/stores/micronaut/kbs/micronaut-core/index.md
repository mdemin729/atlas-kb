---
title: Micronaut Core
summary: Core modules of the Micronaut Framework, a JVM framework with compile-time dependency injection, AOP, a Netty HTTP server and client, management endpoints and GraalPy support.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
---

# Micronaut Core

`micronaut-core` (version 5.3.0) is the core repository of the Micronaut Framework. It is a Gradle multi-project build that publishes about 50 JVM libraries: dependency injection and AOP, configuration, an HTTP router with a Netty-based server, HTTP clients (Netty and JDK), management endpoints, retry and circuit breaking, serverless function support and, recently, Python-on-GraalPy support.

Its defining idea is that framework infrastructure is computed at compile time. Annotation processors for Java, Groovy, Kotlin and Python generate bean definitions and proxies, so applications start fast, use little memory and work as GraalVM native images. The repository contains no deployable service. It also holds the TCK modules and integration test suites that check behaviour across implementations.

Main technologies: Java (built on Java 25 in CI), Kotlin, Groovy, Gradle with Micronaut build plugins, Netty 4.2, Reactor, Jackson 3, GraalVM and GraalPy.

```mermaid
flowchart LR
    dev["Application developer"] --> proc["inject-java / groovy / kotlin processors"]
    proc --> app["User application"]
    app --> rt["inject, aop, context, router, http-*"]
    rt --> netty["Netty"]
    rt --> mgmt["management endpoints"]
```

## Pages

- [Architecture](architecture.md): module map of the multi-project build, design decisions and directory layout.
- [Interfaces](interfaces.md): published artifacts, management endpoints, and consumed libraries and services.
- [Compile-time processing](components/compile-time-processing.md): how annotation processors and `core-processor` generate bean definitions.
- [Runtime context](components/runtime-context.md): `BeanContext`/`ApplicationContext`, AOP, `Micronaut.run`, scheduling, retry, discovery SPI.
- [HTTP server and router](components/http-server.md): routing, filters and the Netty embedded server.
- [HTTP client](components/http-client.md): client core, Netty and JDK implementations.
- [Management endpoints](components/management.md): `@Endpoint` model, built-in endpoints and health indicators.
- [Python support](components/python-support.md): GraalPy integration modules.
- [Runtime flows](flows.md): startup and HTTP request sequences.
- [Development](development.md): build, test and CI pipeline.
