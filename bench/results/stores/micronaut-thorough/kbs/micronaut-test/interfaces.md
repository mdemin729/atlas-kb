---
title: Interfaces
summary: Published Maven artifacts, annotations and configuration properties provided by Micronaut Test, and the Micronaut, test-framework and database dependencies it consumes.
order: 15
provides:
  - kind: package
    name: "io.micronaut.test:micronaut-test-core"
  - kind: package
    name: "io.micronaut.test:micronaut-test-junit5"
  - kind: package
    name: "io.micronaut.test:micronaut-test-spock"
  - kind: package
    name: "io.micronaut.test:micronaut-test-kotest5"
  - kind: package
    name: "io.micronaut.test:micronaut-test-rest-assured"
  - kind: package
    name: "io.micronaut.test:micronaut-test-netty-leak"
  - kind: package
    name: "io.micronaut.test:micronaut-test-type-pollution"
  - kind: package
    name: "io.micronaut.test:micronaut-test-bom"
consumes:
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-context"
  - kind: package
    name: "io.micronaut:micronaut-http-server"
    note: compileOnly in test-core
  - kind: package
    name: "org.junit.jupiter:junit-jupiter-api"
  - kind: package
    name: "org.spockframework:spock-core"
  - kind: package
    name: "io.kotest:kotest-runner-junit5-jvm"
  - kind: package
    name: "io.rest-assured:rest-assured"
  - kind: package
    name: "io.netty:netty-common"
  - kind: package
    name: "net.bytebuddy:byte-buddy"
  - kind: package
    name: "io.micronaut.data:micronaut-data-connection-jdbc"
    note: compileOnly in test-core
  - kind: package
    name: "io.r2dbc:r2dbc-spi"
    note: compileOnly in test-core
---

# Interfaces

Micronaut Test is a library; it exposes no network endpoints. Artifact ids follow the standardized naming (`micronaut-` + project name) configured in `settings.gradle`; group is `io.micronaut.test` (`gradle.properties`). Exact third-party coordinates in the `consumes` list are inferred from the Gradle catalog aliases (`mn.*`, `libs.*`) and not verified against the catalogs.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.test:micronaut-test-core` | Lifecycle base class, SPI, `@MockBean`, `@Sql`, `TestPropertyProvider` | `test-core/build.gradle` |
| package | `io.micronaut.test:micronaut-test-junit5` | `@MicronautTest`, `MicronautJunit5Extension` | `test-junit5/build.gradle` |
| package | `io.micronaut.test:micronaut-test-spock` | Spock `@MicronautTest` and extension | `test-spock/build.gradle` |
| package | `io.micronaut.test:micronaut-test-kotest5` | Kotest 5 extension | `test-kotest5/build.gradle` |
| package | `io.micronaut.test:micronaut-test-rest-assured` | `RequestSpecification` bean factory | `test-rest-assured/build.gradle` |
| package | `io.micronaut.test:micronaut-test-netty-leak` | Auto-registered leak detection extensions | `test-netty-leak/build.gradle.kts` |
| package | `io.micronaut.test:micronaut-test-type-pollution` | Type pollution instrumentation | `test-type-pollution/build.gradle.kts` |
| package | `io.micronaut.test:micronaut-test-bom` | Version BOM | `test-bom/build.gradle` |
| other | `@MicronautTest` (junit5, spock, kotest5 variants) | Marks a test as a Micronaut test | `test-junit5/.../annotation/MicronautTest.java` |
| other | `@MockBean`, `@Sql` | Mocks and SQL scripts | `test-core/.../annotation/` |
| other | `TestExecutionListener`, `TestMethodInterceptor`, `TestPropertyProviderFactory` | SPI other modules implement as beans / service-loaded | `test-core/.../context/`, `.../support/` |
| other | `micronaut.test.server.url`, `micronaut.test.server.executable` | Properties to test against an existing or externally launched server | `TestEmbeddedServer.java`, `TestExecutableEmbeddedServer.java` |
| other | `micronaut.test.parallel.methods` | JVM property disabling the per-context lock | `MicronautTestResourceLocksProvider.java` |
| other | `micronaut.test.rollback`, `micronaut.test.transactional`, `micronaut.test.transaction-mode`, `micronaut.test.transactional-default` | Properties set for transaction modules to read | `AbstractMicronautExtension.java:83-86` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-inject` | `api` in all adapters | `test-core/build.gradle` |
| package | `io.micronaut:micronaut-context` | `ApplicationContext`, environment | `test-junit5/build.gradle` |
| package | `io.micronaut:micronaut-http-server` | `EmbeddedServer`, compileOnly | `test-core/build.gradle` |
| package | `io.micronaut.data:micronaut-data-connection-jdbc` | SQL handler, compileOnly | `test-core/build.gradle` |
| package | `io.r2dbc:r2dbc-spi` | R2DBC `@Sql`, compileOnly | `test-core/build.gradle` |
| package | `org.junit.jupiter:junit-jupiter-api` | JUnit 5 API | `test-junit5/build.gradle` |
| package | `org.spockframework:spock-core` | Spock | `test-spock/build.gradle` |
| package | `io.kotest:kotest-runner-junit5-jvm` | Kotest runner | `test-kotest5/build.gradle` |
| package | `io.rest-assured:rest-assured` | REST Assured | `test-rest-assured/build.gradle` |
| package | `io.netty:netty-common` | `LeakPresenceDetector` | `test-netty-leak/build.gradle.kts` |
| package | `net.bytebuddy:byte-buddy` | Instrumentation | `test-type-pollution/build.gradle.kts` |
| datastore | test `DataSource` named `default` (configurable) | Target of `@Sql` scripts | `Sql.java` |
| service | external HTTP server at `micronaut.test.server.url` | Optional test target | `TestEmbeddedServer.java` |
