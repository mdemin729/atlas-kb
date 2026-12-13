---
title: Micronaut Test
summary: Testing extensions for JUnit 5, Spock and Kotest that start a Micronaut ApplicationContext per test class, inject beans into tests and add mocks, test properties, @Sql and leak/type-pollution tools.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
---

# Micronaut Test

Micronaut Test (`micronaut-projects/micronaut-test`, version 5.2.0, Maven group `io.micronaut.test`) is a set of libraries that make Micronaut applications testable with JUnit Jupiter, Spock and Kotest. A test class annotated with `@MicronautTest` gets its own Micronaut `ApplicationContext` (and embedded server, if one is on the classpath). That context is started before the class and stopped after it. The test instance is itself a Micronaut bean, so `@Inject` fields, constructor and method parameters are resolved from the context.

On top of that lifecycle the project provides a few features. `@MockBean` declares test-scoped mocks that replace real beans and are recreated for every test. `@Property` and `TestPropertyProvider` supply per-class and per-method configuration, applied through `RefreshScope`. `@Sql` runs SQL scripts against JDBC or R2DBC resources in a chosen phase. The `TestExecutionListener`/`TestMethodInterceptor` SPI is what other modules (notably Micronaut Data's transaction support) use to wrap each test in a rolled-back transaction. There is also support for running the same tests against an external server or a packaged JAR/native executable. Separate modules add REST-assured integration, Netty leak detection and a type-pollution agent.

The code is Java (core, JUnit, Spock, auxiliary modules) and Kotlin (Kotest), built with Gradle on GraalVM 25 using the shared Micronaut build plugins. One abstract class, `AbstractMicronautExtension`, holds the shared logic. Each test framework gets a thin adapter plus its own `@MicronautTest` annotation.

## Context

```mermaid
flowchart LR
    tests["Application test code<br/>@MicronautTest, @MockBean, @Sql"]
    subgraph repo["micronaut-test"]
        adapters["junit5 / spock / kotest5 adapters"]
        core["micronaut-test-core"]
        aux["rest-assured, netty-leak,<br/>type-pollution"]
    end
    frameworks["JUnit Jupiter, Spock, Kotest"]
    mn["Micronaut core<br/>ApplicationContext"]
    data["Micronaut Data tx<br/>transaction listener"]
    dbs["Test databases"]

    frameworks -->|"lifecycle callbacks"| adapters
    tests --> adapters
    adapters --> core
    core -->|"build, start, inject"| mn
    mn -->|"listener beans"| data
    core -->|"@Sql scripts"| dbs
    tests --> aux
```

## Pages

- [Architecture](architecture.md): how the code is split into a framework-neutral core, thin JUnit 5/Spock/Kotest adapters and auxiliary test tools, and why it is built that way.
- [Interfaces](interfaces.md): the Maven artifacts, public annotations/SPIs and configuration properties micronaut-test provides, and the libraries, properties and resources it consumes at run time.
- [micronaut-test-core](components/test-core.md): the framework-neutral engine. Covers the AbstractMicronautExtension lifecycle, @MockBean scoping, test properties, the listener/interceptor SPI, @Sql script execution and the external-server EmbeddedServer beans.
- [micronaut-test-junit5](components/junit5.md): the JUnit Jupiter integration. Covers @MicronautTest, the MicronautJunit5Extension callbacks, parameter resolution, @Nested handling, the per-context resource lock for parallel runs and GraalVM native test support.
- [Spock and Kotest adapters](components/spock-and-kotest.md): how micronaut-test-spock and micronaut-test-kotest5 map their framework lifecycles and mocks onto the core.
- [Auxiliary modules](components/auxiliary-modules.md): the REST-assured RequestSpecification factory, the Netty LeakPresenceDetector extensions and the ByteBuddy type-pollution agent.
- [Runtime flows](flows.md): sequence diagrams for the JUnit class lifecycle, the per-test @Property/@MockBean refresh, @Sql execution and testing against an external executable server.
- [Development](development.md): toolchain, Gradle structure, module test setups, integration suites, CI workflows and release/publishing.
- [Glossary](glossary.md): project-specific terms such as spec definition, active spec class, mock alignment, focus event and resource scope.
