---
title: Architecture
summary: Module structure of micronaut-test - a framework-neutral core plus thin JUnit 5, Spock and Kotest adapters, auxiliary test tools, and the design decisions behind them.
order: 10
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - buildSrc/src/main/groovy/io.micronaut.build.internal.micronaut-test-module.gradle
  - test-core/build.gradle
  - test-core/src/main/java/io/micronaut/test/extensions/AbstractMicronautExtension.java
  - test-junit5/build.gradle
  - test-spock/build.gradle
  - test-kotest5/build.gradle
  - test-rest-assured/build.gradle
  - test-netty-leak/build.gradle.kts
  - test-type-pollution/build.gradle.kts
---

# Architecture

Micronaut Test is a **library**, not a service. Its artifacts are published to Maven Central under the group `io.micronaut.test` (`gradle.properties`) and end up on the *test* classpath of Micronaut applications. At run time it sits between a test framework (JUnit Jupiter, Spock or Kotest), which drives the lifecycle, and the Micronaut `ApplicationContext` from `micronaut-core`, which it starts, configures and injects into test instances.

## Context view

```mermaid
flowchart LR
    dev["Application developer<br/>writes @MicronautTest classes"]
    subgraph mt["micronaut-test (this repository)"]
        adapters["Framework adapters<br/>junit5 / spock / kotest5"]
        core["micronaut-test-core"]
    end
    junit["JUnit Jupiter / Platform"]
    spock["Spock Framework"]
    kotest["Kotest engine"]
    mncore["Micronaut core<br/>ApplicationContext, AOP, RefreshScope"]
    data["Micronaut Data tx<br/>TestExecutionListener beans"]
    db["Test databases<br/>DataSource / R2DBC ConnectionFactory"]
    ext["External server or executable<br/>micronaut.test.server.*"]

    dev -->|"annotates tests"| adapters
    junit -->|"calls extension callbacks"| adapters
    spock -->|"calls interceptors"| adapters
    kotest -->|"calls listeners"| adapters
    adapters --> core
    core -->|"builds, starts, injects"| mncore
    mncore -->|"discovers listener beans"| data
    core -->|"runs @Sql scripts"| db
    core -->|"proxies EmbeddedServer to"| ext
```

The developer's only touch point is usually one annotation (`@MicronautTest`) plus optional `@MockBean`, `@Property`, `@Sql` and `TestPropertyProvider`. Everything else is triggered by the test framework's own extension mechanism.

Transaction-per-test behaviour is **not** implemented in this repository. The core only writes the `micronaut.test.transactional`, `micronaut.test.rollback` and `micronaut.test.transaction-mode` properties into the context; a `TestExecutionListener` bean from another module (for example `io.micronaut.transaction.test.DefaultTestTransactionExecutionListener` from Micronaut Data, referenced in `test-kotest5/src/test/kotlin/io/micronaut/test/kotest5/TransactionalTest.kt`) reads them and opens/rolls back transactions.

## Container / module view

Each Gradle subproject is a separately published JAR (standardised names `micronaut-test-<dir minus "test-">` via `useStandardizedProjectNames` in `settings.gradle`), except the `test-suite-*` projects, which are integration test beds.

```mermaid
flowchart TD
    bom["micronaut-test-bom<br/>(test-bom)"]
    core["micronaut-test-core<br/>(test-core)"]
    junit5["micronaut-test-junit5<br/>(test-junit5)"]
    spock["micronaut-test-spock<br/>(test-spock)"]
    kotest5["micronaut-test-kotest5<br/>(test-kotest5)"]
    ra["micronaut-test-rest-assured<br/>(test-rest-assured)"]
    leak["micronaut-test-netty-leak<br/>(test-netty-leak)"]
    tp["micronaut-test-type-pollution<br/>(test-type-pollution)"]
    suites["test-suite-sql-r2dbc, test-suite-at-sql-jpa,<br/>test-suite-python (not published)"]

    junit5 -->|"api"| core
    spock -->|"api"| core
    kotest5 -->|"api"| core
    kotest5 -->|"implementation"| junit5
    ra -->|"api"| core
    suites -->|"testImplementation"| junit5
    bom -.->|"aligns versions of"| core
```

| Module | Directory | Role | Main entry points |
|---|---|---|---|
| `micronaut-test-core` | `test-core` | Framework-neutral lifecycle engine, annotations, SPI, `@Sql` support, external-server beans | `AbstractMicronautExtension`, `@MockBean`, `@Sql`, `TestExecutionListener`, `TestMethodInterceptor`, `TestPropertyProvider(Factory)` |
| `micronaut-test-junit5` | `test-junit5` | JUnit Jupiter extension and `@MicronautTest` | `MicronautJunit5Extension`, `MicronautTestResourceLocksProvider` |
| `micronaut-test-spock` | `test-spock` | Spock annotation-driven extension and `@MicronautTest` | `MicronautSpockExtension` |
| `micronaut-test-kotest5` | `test-kotest5` | Kotest listener/constructor extension and `@MicronautTest` | `MicronautKotest5Extension`, `MicronautKotest5Context` |
| `micronaut-test-rest-assured` | `test-rest-assured` | Factory for REST-assured `RequestSpecification` bound to the running server | `RequestSpecificationFactory` |
| `micronaut-test-netty-leak` | `test-netty-leak` | Netty `LeakPresenceDetector` integration for JUnit and Spock | `JupiterLeakPresenceExtension`, `SpockLeakPresenceExtension` |
| `micronaut-test-type-pollution` | `test-type-pollution` | ByteBuddy agent that detects JDK-8180450 type-check thrashing | `TypePollutionTransformer`, `ThresholdFocusListener` |
| `micronaut-test-bom` | `test-bom` | Maven BOM for the above | — |

Details: [test-core](components/test-core.md), [JUnit 5](components/junit5.md), [Spock and Kotest](components/spock-and-kotest.md), [auxiliary modules](components/auxiliary-modules.md).

## Key design decisions

### One abstract lifecycle, thin per-framework adapters

`AbstractMicronautExtension<C>` (`test-core/src/main/java/io/micronaut/test/extensions/AbstractMicronautExtension.java`) contains all of the real logic: building the `ApplicationContext` from `MicronautTestValue`, assembling test property sources, starting the `EmbeddedApplication`, applying method-level `@Property` overrides via `RefreshScope`, firing `TestExecutionListener`s, chaining `TestMethodInterceptor`s, and running `@Sql` phases. The type parameter `C` is the framework's own context object (`ExtensionContext`, `IMethodInvocation`, Kotest `Spec`). Adapters only translate lifecycle callbacks and implement two abstract hooks, `resolveTestProperties` and `alignMocks`. This is why behaviour is largely identical across frameworks and why a fix in the core reaches all of them.

### Each framework has its own `@MicronautTest`

There are three distinct annotations: `io.micronaut.test.extensions.junit5.annotation.MicronautTest`, `io.micronaut.test.extensions.spock.annotation.MicronautTest` and `io.micronaut.test.extensions.kotest5.annotation.MicronautTest`. Each is meta-annotated with the framework's registration mechanism (`@ExtendWith`, `@ExtensionAnnotation`) **and** with Micronaut's `@Factory` + `@Requires(condition = TestActiveCondition.class)`. Because the test class is a `@Factory`, the Micronaut annotation processor generates a bean definition for it, so the test itself is a bean and nested `@MockBean` factory methods become bean definitions. All three are mapped into the framework-neutral record-like `MicronautTestValue` before reaching the core.

### The test class must be a compiled bean

The core looks up `$<TestClass>$Definition` / `$<TestClass>Definition` (`isTestSuiteBeanPresent`). If the annotation processor did not run, the adapters throw with `MISCONFIGURED_MESSAGE`; if the definition exists but `@Requires` fails, the test is skipped with `DISABLED_MESSAGE`. This is a deliberate fail-fast for misconfigured builds/IDEs.

### Mocks scoped to the active test class

`TestActiveCondition` (`test-core/src/main/java/io/micronaut/test/condition/TestActiveCondition.java`) only enables beans declared inside (or inherited by) the test class named in the property `micronaut.test.active.spec.clazz`. This lets many test classes declare `@MockBean`s for the same type without leaking into each other's contexts. `@MockBean` is `@Refreshable("micronaut.test.spock.active.mocks")`, and the core fires a refresh event on that key before each test, so mocks are recreated per test.

### Optional integrations via `compileOnly` + `@Requires(classes=...)`

`test-core` compiles against `micronaut-http-server`, `micronaut-data-connection-jdbc`, `r2dbc-spi` and Reactor only as `compileOnly` (`test-core/build.gradle`). Beans using them (`TestExecutableEmbeddedServer`, `DelegatingDataSourceSqlHandler`, `ConnectionFactoryHandler`) are guarded by `@Requires(classes=...)` / `@Requires(beans=...)`, so the core stays usable without those libraries.

### JUnit parallelism: one lock per context

Since 5.2.0, the JUnit `@MicronautTest` declares `@ResourceLock(providers = MicronautTestResourceLocksProvider.class)`; every method of a class (and its `@Nested` classes) shares a lock named `micronaut.test.context:<outermost class>`. Different classes still run concurrently. Spock and Kotest have no equivalent and parallel execution is documented as unsupported there (`src/main/docs/guide/junit5/junit5ParallelExecution.adoc`).

### Self-dependency substitution in the build

The internal Micronaut module plugin automatically adds a dependency on Micronaut Test. `buildSrc/src/main/groovy/io.micronaut.build.internal.micronaut-test-module.gradle` substitutes every `io.micronaut.test:*` module with the local project to avoid testing against a published copy of itself.

## Directory layout

| Path | Contents |
|---|---|
| `test-core/`, `test-junit5/`, `test-spock/`, `test-kotest5/`, `test-rest-assured/`, `test-netty-leak/`, `test-type-pollution/` | Published modules (`src/main`) with their own test suites (`src/test`) |
| `test-bom/` | BOM definition (`io.micronaut.build.internal.bom`) |
| `test-suite-sql-r2dbc/`, `test-suite-at-sql-jpa/`, `test-suite-python/` | Integration tests for `@Sql` with R2DBC/MySQL, JPA/PostgreSQL (Testcontainers) and Python-authored tests |
| `test-suite-micronaut-data-jdbc/` | Present on disk but **not** included in `settings.gradle`, so it is not built |
| `buildSrc/` | Convention plugins `io.micronaut.build.internal.micronaut-test-module` and `...-test-suite` |
| `src/main/docs/guide/` | Asciidoc user guide (`toc.yml`) published to GitHub Pages |
| `config/` | Checkstyle, license header, Spotless config |
| `.github/workflows/` | CI, release, snapshot publishing, GraalVM native tests |
