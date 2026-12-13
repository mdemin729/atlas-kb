---
title: micronaut-test-core
summary: The framework-neutral engine - AbstractMicronautExtension lifecycle, @MockBean scoping, test properties, listener/interceptor SPI, @Sql script execution and external-server EmbeddedServer beans.
order: 30
sources:
  - test-core/build.gradle
  - test-core/src/main/java/io/micronaut/test/extensions/AbstractMicronautExtension.java
  - test-core/src/main/java/io/micronaut/test/condition/TestActiveCondition.java
  - test-core/src/main/java/io/micronaut/test/annotation/MockBean.java
  - test-core/src/main/java/io/micronaut/test/annotation/Sql.java
  - test-core/src/main/java/io/micronaut/test/annotation/TransactionMode.java
  - test-core/src/main/java/io/micronaut/test/context/TestExecutionListener.java
  - test-core/src/main/java/io/micronaut/test/context/TestContext.java
  - test-core/src/main/java/io/micronaut/test/support/TestPropertyProviderFactory.java
  - test-core/src/main/java/io/micronaut/test/support/sql/TestSqlAnnotationHandler.java
  - test-core/src/main/java/io/micronaut/test/support/sql/DataSourceSqlHandler.java
  - test-core/src/main/java/io/micronaut/test/support/sql/DelegatingDataSourceSqlHandler.java
  - test-core/src/main/java/io/micronaut/test/support/sql/ConnectionFactoryHandler.java
  - test-core/src/main/java/io/micronaut/test/support/sql/SqlScriptStatementSplitter.java
  - test-core/src/main/java/io/micronaut/test/support/server/TestEmbeddedServer.java
  - test-core/src/main/java/io/micronaut/test/support/server/TestExecutableEmbeddedServer.java
---

# micronaut-test-core

`test-core` (artifact `io.micronaut.test:micronaut-test-core`) holds everything that does not depend on a particular test framework. Its only `api` dependency is `micronaut-inject`; `micronaut-context` is `implementation`; HTTP server, Micronaut Data JDBC connection, R2DBC SPI and Reactor are `compileOnly` (`test-core/build.gradle`). The JAR explicitly excludes `io/micronaut/test/extensions/spock/*` and `io/micronaut/test/extensions/junit5/*` so that adapter packages can only come from their own modules.

## Packages

| Package | Public types | Purpose |
|---|---|---|
| `io.micronaut.test.annotation` | `MockBean`, `Sql` (+ `Sql.Phase`, `Sql.Sqls`), `TransactionMode`, `MicronautTestValue`, `AnnotationUtils` | User-facing annotations and the framework-neutral value object |
| `io.micronaut.test.condition` | `TestActiveCondition` | Bean condition that limits test beans and mocks to the active test class |
| `io.micronaut.test.context` | `TestContext`, `TestExecutionListener`, `TestMethodInterceptor`, `TestMethodInvocationContext` | Extension SPI for other modules (e.g. transactions) |
| `io.micronaut.test.extensions` | `AbstractMicronautExtension<C>` | Base class for all framework adapters |
| `io.micronaut.test.support` | `TestPropertyProvider`, `TestPropertyProviderFactory` | Dynamic test properties |
| `io.micronaut.test.support.server` | `TestEmbeddedServer`, `TestExecutableEmbeddedServer` | Point tests at an external server or a launched executable |
| `io.micronaut.test.support.sql` | `SqlHandler`, `DataSourceSqlHandler`, `DelegatingDataSourceSqlHandler`, `ConnectionFactoryHandler`, `TestSqlAnnotationHandler`, `SqlAnnotationHandlingException` | `@Sql` script execution (marked `@Experimental`) |

## AbstractMicronautExtension

`AbstractMicronautExtension<C>` implements both `TestExecutionListener` and `TestMethodInterceptor<Object>`; adapters call its `protected` lifecycle methods and the listener-style methods, and it fans them out to beans.

### beforeClass: building the context

`beforeClass(C, Class<?>, MicronautTestValue)` (`AbstractMicronautExtension.java:304`) does the following, only if the annotation value is non-null:

1. Uses a custom `ApplicationContextBuilder` if `contextBuilder` is set (first class only), else `ApplicationContext.builder()`.
2. Adds the test class's package to scan packages and a resource resolver that combines the default classpath loader with one relative to the test class.
3. Collects class-level `@Property` annotations (duplicate names throw `IllegalStateException`).
4. Seeds the test properties map with:
   - `micronaut.test.active.spec.clazz` = the test class (`TestActiveCondition.ACTIVE_SPEC_CLAZZ`)
   - `micronaut.test.rollback`, `micronaut.test.transaction-mode`
   - `Environment.DEDUCE_ENVIRONMENT_PROPERTY` from `deduceEnvironment`
5. Sets `mainClass` from `application`, environments (default `test`), extra `packages`.
6. If the test class implements `TestPropertyProvider`, calls the adapter's `resolveTestProperties`.
7. Registers a property source named `test-properties` (`TEST_PROPERTY_SOURCE`) and a `PropertySourcesLocator` that, at environment load time:
   - loads each `propertySources` entry (e.g. `classpath:mytest.yml`) with a loader matching its extension;
   - service-loads every `TestPropertyProviderFactory` and merges their properties (this is the hook used by Micronaut Test Resources, per the Javadoc of `TestPropertyProviderFactory`);
   - resolves `micronaut.test.transactional`: if `micronaut.test.transactional-default` is `false`, the value is `false` unless the test's `@MicronautTest` explicitly declares `transactional` (detected by loading the generated bean definition and checking declared annotation values); otherwise it takes the annotation's `transactional` value unless already set.
8. Calls `postProcessBuilder` (subclass hook), builds and starts the context, collecting `TestExecutionListener` and `TestMethodInterceptor` beans.
9. Looks up the test class's bean definition (`specDefinition`). If it is a `ProxyBeanDefinition` (the test class has AOP advice), appends an internal `MicronautIntercepted` interceptor that runs Micronaut around-interceptors around test methods.
10. Starts `EmbeddedApplication` if `startApplication` is true and such a bean exists; caches `RefreshScope`.

### beforeEach / afterEach: per-test properties and injection

`beforeEach` (`AbstractMicronautExtension.java:471`) applies method-level `@Property` values into the live test-properties map, saving old values. Then:

- `rebuildContext = true`: stop the embedded app and context, build a new context, restart.
- otherwise, if properties changed: `environment.refreshAndDiff()` and publish a `RefreshEvent` to `RefreshScope`, so `@Refreshable` beans and `@Requires`-guarded beans see the new values.
- always (when there is a test instance): refresh the `micronaut.test.spock.active.mocks` key, which recreates every `@MockBean`, then `applicationContext.inject(testInstance)` and call the adapter's `alignMocks`.

`afterEach` restores the saved values and refreshes again.

### Listener ordering

"before" callbacks fire listeners in bean order; "after"/outcome callbacks (`afterTestExecution`, `afterTestMethod`, `afterCleanupTest`, `afterTestClass`, `testSuccessful`, `testFailed`, `testAborted`, `testDisabled`) fire in **reverse** order, so listeners nest like try/finally (`fireListeners`, line 283).

`@Sql` phases are hooked into `beforeTestClass` (`BEFORE_ALL`), `beforeTestMethod` (`BEFORE_EACH`), `afterTestMethod` (`AFTER_EACH`) and `afterTestClass` (`AFTER_ALL`), always after the listeners for that callback.

### Interceptor chain

`interceptBeforeEach`, `interceptTest`, `interceptAfterEach` recurse through the `TestMethodInterceptor` list; each interceptor receives a `TestMethodInvocationContext` whose `proceed()` calls the rest of the chain and finally the real method. Transaction modules use this to wrap setup/test/cleanup methods.

## TestExecutionListener SPI

`TestExecutionListener` (`test-core/src/main/java/io/micronaut/test/context/TestExecutionListener.java`) has default no-op methods: `beforeTestClass`, `beforeSetupTest`, `afterSetupTest`, `beforeCleanupTest`, `afterCleanupTest`, `beforeTestMethod`, `beforeTestExecution`, `afterTestExecution`, `afterTestMethod`, `afterTestClass`, and since 5.2.0 the outcome callbacks `testDisabled`, `testSuccessful`, `testAborted`, `testFailed`. Implementations are ordinary beans in the test context. `TestContext` carries the context, test class, method, instance, exception, display name and `supportsTestMethodInterceptors` flag (false for Kotest spec/test-level contexts).

## @MockBean and TestActiveCondition

`@MockBean` is a meta-annotation combining `@Bean`, `@Requires(condition = TestActiveCondition.class)`, `@Refreshable(TestActiveCondition.ACTIVE_MOCKS)` and `@Around(proxyTargetMode = ALLOW)`; its `value`/`bean`/`named` alias `@Replaces`. So a `@MockBean` factory method on a test class produces a refreshable proxy that replaces the real bean.

`TestActiveCondition.matches` (`TestActiveCondition.java:42`):

- For `@MockBean` definitions: requires the active spec class property; matches if the declaring type is a supertype of the active class (and, for non-proxies, the definition class is generated under the active spec's `$<Simple>` prefix), equals it, or is an inner class of it. With no active spec it fails with "`@MockBean of type ... not within scope of parent test.`"
- For other definitions guarded by it (the test class itself, via `@MicronautTest`): match if the bean type equals the active spec, or the declaring/proxy target type is the active class.
- Non-bean components always match.

Adapters then "align" mocks: the injected field holds the refreshable proxy, so `alignMocks` replaces it with `InterceptedProxy.interceptedTarget()` (JUnit, Spock) so that mocking APIs see the raw mock.

## @Sql support

`@Sql` (repeatable via `Sql.Sqls`, `@Inherited`, `@Experimental`, type-level only) has `value`/`scripts`, `dataSourceName` (default `"default"`), `phase` (default `BEFORE_ALL`) and `resourceType` (default `javax.sql.DataSource`).

`TestSqlAnnotationHandler.handle` reads `@Sql.Sqls` from the spec bean definition, skips with a warning if the context is stopped, and for each annotation of the current phase:

1. resolves the resource bean `applicationContext.getBean(resourceType, Qualifiers.byName(dataSourceName))`;
2. resolves `SqlHandler<resourceType>` by type argument;
3. loads each script via `ResourceLoader` (missing scripts only log a warning) and passes the UTF-8 text to the handler.

| Handler | Activated when | Behaviour |
|---|---|---|
| `DataSourceSqlHandler` | `javax.sql.DataSource` on classpath | Splits script, adds statements to a JDBC batch, `executeBatch()`; `SQLException` wrapped in `SqlAnnotationHandlingException` |
| `DelegatingDataSourceSqlHandler` | Micronaut Data `DelegatingDataSource` also present; `@Replaces(DataSourceSqlHandler)` | Unwraps to the target data source first (avoids transaction-aware proxies) |
| `ConnectionFactoryHandler` | `io.r2dbc.spi.ConnectionFactory` present | Opens a connection, executes statements sequentially with Reactor, closes, `block()`s |

`SqlScriptStatementSplitter` (package-private) splits on statement terminators while respecting `--` and `/* */` comments, single/double-quoted strings and PostgreSQL-style `$tag$` dollar quoting; a script that starts with `BEGIN`/`DECLARE` and ends with `END` is treated as a single PL/SQL block.

## External server support

| Bean | Enabled by | Behaviour |
|---|---|---|
| `TestEmbeddedServer` | `micronaut.test.server.url` set and `micronaut.test.server.executable` absent | `@Primary @Order(-100)` `EmbeddedServer` that reports the configured URL; `isRunning()` = port in use and context running. Lets tests run against an already-running server. |
| `TestExecutableEmbeddedServer` | `micronaut.test.server.executable` set and an `HttpServerConfiguration` bean exists | On `start()`, launches the file (`java -jar` for `.jar`, otherwise the native executable) with `-Dmicronaut.environments=test -Dmicronaut.server.host=localhost -Dmicronaut.server.port=<port>` plus every property of the `test-properties` source as `-D` flags; polls `http://localhost:<port>` for up to 10 s; `stop()` destroys the process. Port: configured `micronaut.server.port`, random if `-1` or if unset in the `test` environment, else 8080. |

Because the core starts `EmbeddedApplication` in `beforeClass`, these beans replace the real Netty server transparently, and HTTP clients injected into tests target the external process.
