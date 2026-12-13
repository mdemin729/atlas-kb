---
title: test-core module
summary: Framework-neutral core of Micronaut Test: AbstractMicronautExtension lifecycle, listener/interceptor SPI, @MockBean, @Sql handling, external-server beans and TestPropertyProvider.
order: 20
sources:
  - test-core/build.gradle
  - test-core/src/main/java/io/micronaut/test/extensions/AbstractMicronautExtension.java
  - test-core/src/main/java/io/micronaut/test/condition/TestActiveCondition.java
  - test-core/src/main/java/io/micronaut/test/annotation/MockBean.java
  - test-core/src/main/java/io/micronaut/test/annotation/Sql.java
  - test-core/src/main/java/io/micronaut/test/support/server/TestEmbeddedServer.java
  - test-core/src/main/java/io/micronaut/test/support/server/TestExecutableEmbeddedServer.java
  - test-core/src/main/java/io/micronaut/test/support/sql/TestSqlAnnotationHandler.java
---

# test-core module

Published as `io.micronaut.test:micronaut-test-core` (Gradle project `:test-core`, accessed as `projects.micronautTestCore`). Every framework adapter ([JUnit 5](junit5.md), [Spock, Kotest 5, REST Assured](other-frameworks.md)) depends on it via `api`. It owns all behaviour that does not depend on a particular test runner.

## Responsibilities

- Build, start and stop the Micronaut `ApplicationContext` for a test class.
- Translate `@MicronautTest` attribute values (carried in `MicronautTestValue`) into the context builder configuration.
- Fan out lifecycle events to `TestExecutionListener` beans and wrap test/setup/cleanup methods with `TestMethodInterceptor` beans.
- Scope `@MockBean` beans to the active test only.
- Execute `@Sql` scripts at the right phase.
- Provide stand-in `EmbeddedServer` beans for testing against a server that is already running.

## `AbstractMicronautExtension<C>`

`test-core/src/main/java/io/micronaut/test/extensions/AbstractMicronautExtension.java` is the template class; `C` is the runner's context type (e.g. JUnit's `ExtensionContext`). It implements `TestExecutionListener` and `TestMethodInterceptor<Object>` itself and delegates to listeners/interceptors found as beans in the started context.

Key steps in `beforeClass(...)`:

1. Optionally instantiate a custom `ApplicationContextBuilder` (`contextBuilder`).
2. Add the test class's package and `packages()` to scanning; default environment is `test` when none given.
3. Collect repeatable `@Property` annotations from the class (duplicate names throw `IllegalStateException`).
4. Fill `testProperties` with internal keys: `micronaut.test.rollback`, `micronaut.test.transaction-mode`, `micronaut.test.transactional`, `TestActiveCondition.ACTIVE_SPEC_CLAZZ`, and the environment-deduction flag. They are exposed as a `PropertySource` named `test-properties`.
5. If the class implements `TestPropertyProvider`, call the abstract `resolveTestProperties`. Any `TestPropertyProviderFactory` registered through `SoftServiceLoader` is also consulted, receiving the merged environment properties.
6. A custom `PropertySourcesLocator` loads `propertySources()` entries (e.g. `classpath:mytest.yml`) with the environment's `PropertySourceLoader`s.
7. Build and start the context, collect `TestExecutionListener` and `TestMethodInterceptor` beans, look up the test class's own bean definition (`specDefinition`), and start `EmbeddedApplication` when `startApplication()` is true.

If the test class definition is a `ProxyBeanDefinition` (the test class has AOP advice), a private `MicronautIntercepted` interceptor is appended so that Micronaut `@Around` interceptors apply to test methods.

`beforeEach(...)` applies method-level `@Property` values and refreshes the environment (`refreshAndDiff` + `RefreshEvent` on `RefreshScope`), or rebuilds the whole context when `rebuildContext()` is true. It then injects the test instance and calls the abstract `alignMocks`. `afterEach` restores previous property values. `afterClass` stops the embedded application and context.

Listener ordering: "before" events fire in registration order, "after" events in reverse (`fireListeners(..., reverse)`).

Failure messages worth knowing: `MISCONFIGURED_MESSAGE` appears when no bean definition exists for the test class, i.e. the annotation processor (`micronaut-inject-java`, `kaptTest`, ...) is missing on the test path; `isTestSuiteBeanPresent` checks for the generated `$<Class>Definition`.

## Annotations and SPI

| Type | Purpose |
|---|---|
| `@MockBean` (`io.micronaut.test.annotation`) | Defines a mock bean; meta-annotated `@Bean`, `@Replaces` aliases (`value`/`bean`/`named`), `@Refreshable(ACTIVE_MOCKS)`, `@Requires(condition = TestActiveCondition.class)`, `@Around`. |
| `@Sql` / `Sql.Phase` | Repeatable class-level annotation: `value`/`scripts`, `dataSourceName` (default `default`), `phase` (`BEFORE_ALL`, `BEFORE_EACH`, `AFTER_ALL`, `AFTER_EACH`), `resourceType` (default `DataSource`). Marked `@Experimental`, since 4.1.0. |
| `TransactionMode` | `SEPARATE_TRANSACTIONS` (default) or `SINGLE_TRANSACTION`. |
| `TestExecutionListener` | Lifecycle callbacks (class, setup, method, execution, cleanup, success/fail/abort/disabled). |
| `TestMethodInterceptor` | `interceptBeforeEach`, `interceptTest`, `interceptAfterEach` around-style hooks. Used by e.g. Micronaut Data to add transactions. |
| `TestPropertyProvider` | Test class implements `getProperties()` to supply properties dynamically (JUnit 5 requires `PER_CLASS` lifecycle). |
| `TestPropertyProviderFactory` | Service-loaded factory that contributes properties for any test class. |

## `TestActiveCondition`

Mock beans and nested test-class beans must exist only while their spec runs. The condition reads `micronaut.test.active.spec.clazz` from the context and matches `@MockBean` beans only when their declaring type is the active spec (or its inner classes / generated `$Spec` definitions). A `@MockBean` evaluated with no active spec fails with "not within scope of parent test".

## `@Sql` handling

`TestSqlAnnotationHandler.handle(specDefinition, context, phase)` reads the `Sql.Sqls` container annotation, resolves each script through `ResourceLoader`, looks up the resource bean by `Qualifiers.byName(dataSourceName)` and a `SqlHandler<T>` bean by type argument, then runs the script text. `DataSourceSqlHandler`, `DelegatingDataSourceSqlHandler` and `ConnectionFactoryHandler` (R2DBC) are the handlers; `SqlScriptStatementSplitter` splits scripts into statements. Scripts not found are logged as warnings, not errors. The extension calls the handler from `beforeTestClass`, `beforeTestMethod`, `afterTestMethod`, `afterTestClass`.

## External servers

| Bean | Enabled by property | Behaviour |
|---|---|---|
| `TestEmbeddedServer` | `micronaut.test.server.url` (and not the executable property) | `@Primary`, `@Order(-100)` `EmbeddedServer` that just reports the configured URL; no server is started. |
| `TestExecutableEmbeddedServer` | `micronaut.test.server.executable` (needs `HttpServerConfiguration`) | Launches an external executable JAR or native binary on a free port (`findAvailableTcpPort`) and exposes it as the `EmbeddedServer`. |

## Dependencies

`api(mn.micronaut.inject)`, `implementation(mn.micronaut.context)`; `compileOnly` for `micronaut-http-server`, JUnit Jupiter API, Micronaut Data JDBC connection, R2DBC SPI and Reactor so SQL/server features only activate when those libraries are present. The jar excludes `io/micronaut/test/extensions/spock/*` and `.../junit5/*`. Test fixtures are produced but publication is currently skipped (`test-core/build.gradle`).
