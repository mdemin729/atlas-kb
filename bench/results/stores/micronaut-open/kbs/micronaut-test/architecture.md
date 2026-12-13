---
title: Architecture
summary: Context, module structure and design decisions of Micronaut Test: a shared test-core plus thin per-framework adapters, with diagnostic and BOM modules.
order: 10
sources:
  - settings.gradle
  - test-core/build.gradle
  - test-junit5/build.gradle
  - test-kotest5/build.gradle
  - test-spock/build.gradle
  - test-rest-assured/build.gradle
  - test-core/src/main/java/io/micronaut/test/extensions/AbstractMicronautExtension.java
---

# Architecture

## Context

Micronaut Test is a library consumed only from the test classpath of Micronaut applications. It sits between a test runner (JUnit Platform, Spock, Kotest) and the Micronaut runtime (`ApplicationContext`, `EmbeddedServer`).

```mermaid
flowchart LR
    dev["Application test code"] -->|"@MicronautTest"| lib["Micronaut Test modules"]
    runner["JUnit 5 / Spock / Kotest"] -->|"extension callbacks"| lib
    lib -->|"builds and starts"| mn["Micronaut ApplicationContext"]
    lib -->|"optional"| srv["EmbeddedServer or external server"]
    lib -->|"@Sql scripts"| db["Test DataSource / R2DBC"]
    mn -->|"beans: listeners, interceptors"| lib
```

## Modules

```mermaid
flowchart TD
    core["test-core"]
    junit["test-junit5"]
    spock["test-spock"]
    kotest["test-kotest5"]
    rest["test-rest-assured"]
    leak["test-netty-leak"]
    pollution["test-type-pollution"]
    bom["test-bom"]
    junit -->|"api"| core
    spock -->|"api"| core
    kotest -->|"api"| core
    kotest -->|"implementation"| junit
    rest -->|"api"| core
    bom -.->|"constrains versions of"| core
```

| Module | Role | Page |
|---|---|---|
| `test-core` | Shared lifecycle, SPI, `@MockBean`, `@Sql`, external server beans | [test-core](components/test-core.md) |
| `test-junit5` | JUnit 5 extension and `@MicronautTest` | [junit5](components/junit5.md) |
| `test-spock`, `test-kotest5`, `test-rest-assured` | Other adapters and helper | [other frameworks](components/other-frameworks.md) |
| `test-netty-leak`, `test-type-pollution` | Standalone diagnostics | [diagnostics](components/diagnostics.md) |
| `test-bom` | Maven BOM (`io.micronaut.build.internal.bom`) | `test-bom/build.gradle` |
| `test-suite-*` | Integration suites, unpublished | [other frameworks](components/other-frameworks.md) |

## Design decisions

- **Template-method core.** `AbstractMicronautExtension<C>` implements everything runner-independent; adapters only supply runner hooks (`resolveTestProperties`, `alignMocks`, instance injection, annotation reading). This keeps behaviour identical across JUnit 5, Spock and Kotest.
- **The test class is a bean.** `@MicronautTest` is meta-annotated `@Factory`/`@Requires(condition = TestActiveCondition.class)` so the Micronaut annotation processor generates a definition for the test class; injection into tests is ordinary Micronaut injection. Consequence: the annotation processor must run on test sources.
- **Test-only beans via conditions.** `@MockBean` beans and test-class beans are activated by `TestActiveCondition` comparing against the property `micronaut.test.active.spec.clazz`, so mocks never leak between specs.
- **Extension via beans, not hooks.** Other Micronaut modules (e.g. Data transactions) plug in by publishing `TestExecutionListener` / `TestMethodInterceptor` beans, discovered after the context starts.
- **Optional integrations are `compileOnly`.** `test-core` compiles against HTTP server, Data JDBC, R2DBC and Reactor without forcing them on users.
- **Parallel safety.** One context per outermost test class, guarded by a JUnit resource lock (see [junit5](components/junit5.md)).
- **Native image.** JUnit 5 module ships GraalVM metadata; CI runs native tests.

## Directory layout

| Path | Content |
|---|---|
| `test-*/src/main` | Library sources (Java; Kotlin for kotest5) |
| `test-*/src/test` | Module tests |
| `test-core/src/testFixtures` | Fixtures shared by adapters' tests (not published) |
| `buildSrc/` | Convention plugins |
| `src/main/docs/guide` | Asciidoc user guide |
| `.github/workflows` | CI/release |
| `config/` | Checkstyle and license headers |
