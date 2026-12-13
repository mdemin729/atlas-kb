---
title: Micronaut Test
summary: Micronaut Test (v5.2.0) provides JUnit 5, Spock and Kotest extensions, @MockBean, @Sql and diagnostics for testing Micronaut applications.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
---

# Micronaut Test

Micronaut Test is a multi-module Gradle library (`io.micronaut.test`, version 5.2.0) that makes Micronaut applications testable with the major JVM test frameworks. Annotating a test class with `@MicronautTest` starts a Micronaut `ApplicationContext` (and, by default, the embedded server), injects beans into the test, scopes `@MockBean` mocks to that test, and manages property overrides, transactions/rollback hooks and `@Sql` scripts.

A shared `test-core` module holds all runner-independent logic; thin adapters bind it to JUnit 5, Spock and Kotest 5. Extra modules provide a REST Assured `RequestSpecification` factory, Netty buffer-leak detection, a type-pollution agent, and a BOM.

Technologies: Java (Kotlin for Kotest), Gradle with Micronaut build plugins, Micronaut core/AOP, JUnit Platform, Spock, Kotest, GraalVM native tests, ByteBuddy, Asciidoc docs.

```mermaid
flowchart LR
    app["Application tests"] --> mt["Micronaut Test modules"]
    mt --> runners["JUnit 5 / Spock / Kotest"]
    mt --> mn["Micronaut ApplicationContext"]
    mt --> db["Test databases via @Sql"]
```

## Pages

- [Architecture](architecture.md) — context, module graph, design decisions, directory layout.
- [Interfaces](interfaces.md) — published artifacts, annotations, SPI, properties, and consumed dependencies.
- [test-core module](components/test-core.md) — shared lifecycle, `@MockBean`, `@Sql`, external servers.
- [test-junit5 module](components/junit5.md) — `@MicronautTest` for JUnit 5 and the parallel-execution lock.
- [Spock, Kotest 5 and REST Assured modules](components/other-frameworks.md) — remaining adapters and test suites.
- [Diagnostic modules](components/diagnostics.md) — Netty leak detection and type-pollution agent.
- [Runtime flows](flows.md) — class startup, per-method execution, teardown.
- [Development and release](development.md) — build, CI, release.
