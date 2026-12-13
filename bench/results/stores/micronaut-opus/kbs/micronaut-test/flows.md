---
title: Runtime flows
summary: Sequence diagrams for a JUnit @MicronautTest class lifecycle, per-test @Property/@MockBean refresh, the @Sql script flow, and testing against an external executable server.
order: 70
sources:
  - test-core/src/main/java/io/micronaut/test/extensions/AbstractMicronautExtension.java
  - test-junit5/src/main/java/io/micronaut/test/extensions/junit5/MicronautJunit5Extension.java
  - test-core/src/main/java/io/micronaut/test/support/sql/TestSqlAnnotationHandler.java
  - test-core/src/main/java/io/micronaut/test/support/server/TestExecutableEmbeddedServer.java
  - test-core/src/main/java/io/micronaut/test/condition/TestActiveCondition.java
---

# Runtime flows

All flows below use JUnit as the driver; the Spock and Kotest adapters call the same core methods from their own hooks (see [Spock and Kotest adapters](components/spock-and-kotest.md)).

## 1. Class lifecycle of a JUnit @MicronautTest

```mermaid
sequenceDiagram
    participant junit as JUnit Jupiter
    participant ext as MicronautJunit5Extension
    participant core as AbstractMicronautExtension
    participant ctx as ApplicationContext
    participant lst as TestExecutionListener beans

    junit->>ext: evaluateExecutionCondition (class)
    ext-->>junit: enabled if @MicronautTest or @Nested
    junit->>ext: beforeAll
    ext->>core: beforeClass(testClass, MicronautTestValue)
    core->>ctx: builder with test-properties source, build, start
    core->>ctx: getBeansOfType TestExecutionListener and TestMethodInterceptor
    core->>ctx: findBeanDefinition(testClass)
    core->>ctx: start EmbeddedApplication if startApplication
    ext->>lst: beforeTestClass, then @Sql BEFORE_ALL
    junit->>ext: evaluateExecutionCondition (instance)
    alt test bean missing and no generated definition
        ext-->>junit: TestInstantiationException MISCONFIGURED_MESSAGE
    end
    loop each test method
        junit->>ext: beforeEach
        ext->>core: beforeEach - properties, refresh mocks, inject instance
        ext->>lst: beforeTestMethod, then @Sql BEFORE_EACH
        junit->>ext: interceptTestMethod
        ext->>core: interceptTest through TestMethodInterceptor chain
        junit->>ext: afterEach
        ext->>core: afterEach - restore properties
        ext->>lst: afterTestMethod in reverse, then @Sql AFTER_EACH
        junit->>ext: testSuccessful or testFailed
    end
    junit->>ext: afterAll
    ext->>lst: afterTestClass in reverse, then @Sql AFTER_ALL
    ext->>core: afterClass - stop embedded app and context
```

Walkthrough:

- The context is built **once per class** (unless `rebuildContext = true`). With the default `PER_METHOD` lifecycle a new test instance is created per method and injected in `beforeEach`; with `PER_CLASS` it is injected once in `beforeAll`.
- Listener beans are how other modules hook in. A transaction listener from Micronaut Data reads `micronaut.test.transactional`/`rollback`/`transaction-mode` (written by the core) and uses the interceptor chain to wrap setup, test and cleanup methods.
- `@Nested` classes skip `afterClass`, so the enclosing class's context survives until the outermost `afterAll`.

## 2. Method-level @Property and @MockBean refresh

```mermaid
sequenceDiagram
    participant core as AbstractMicronautExtension
    participant env as Environment
    participant rs as RefreshScope
    participant cond as TestActiveCondition
    participant inst as Test instance

    core->>core: put method @Property values into test properties, remember old values
    alt rebuildContext is true
        core->>core: stop context, build and start a new one
    else properties changed
        core->>env: refreshAndDiff
        core->>rs: onRefreshEvent(diff)
    end
    core->>rs: onRefreshEvent micronaut.test.spock.active.mocks changed
    rs->>cond: re-evaluate @MockBean beans for active spec class
    core->>inst: applicationContext.inject(testInstance)
    core->>inst: alignMocks - replace proxy with intercepted target
    Note over core,env: afterEach restores old values and refreshes again
```

Because `@MockBean` beans are `@Refreshable` on the `micronaut.test.spock.active.mocks` key, every test gets fresh mock instances while the context itself is reused. `TestActiveCondition` keeps mocks declared on other test classes out of this context by comparing against `micronaut.test.active.spec.clazz`.

## 3. @Sql script execution

```mermaid
sequenceDiagram
    participant core as AbstractMicronautExtension
    participant h as TestSqlAnnotationHandler
    participant ctx as ApplicationContext
    participant rl as ResourceLoader
    participant sh as SqlHandler
    participant db as DataSource or ConnectionFactory

    core->>h: handle(specDefinition, ctx, phase)
    h->>h: read @Sql.Sqls from bean definition
    alt context not running
        h-->>core: log warning and skip
    end
    loop each @Sql with matching phase
        h->>ctx: getBean(resourceType, byName dataSourceName)
        h->>ctx: getBean(SqlHandler, byTypeArguments resourceType)
        loop each script
            h->>rl: getResource(script)
            h->>sh: handle(resource, script text)
            sh->>db: split statements and execute batch or reactive stream
        end
    end
```

The handler bean is chosen by type argument: `DataSourceSqlHandler` (or `DelegatingDataSourceSqlHandler` when Micronaut Data JDBC is present, which unwraps the transaction-aware proxy) for `javax.sql.DataSource`, `ConnectionFactoryHandler` for `io.r2dbc.spi.ConnectionFactory`. A custom `SqlHandler<T>` bean plus `@Sql(resourceType = T.class)` extends this to other resource types.

## 4. Testing a packaged executable or native image

```mermaid
sequenceDiagram
    participant core as AbstractMicronautExtension
    participant srv as TestExecutableEmbeddedServer
    participant proc as Child process
    participant test as Test code

    core->>srv: EmbeddedApplication.start (srv is @Primary EmbeddedServer)
    srv->>srv: choose port - configured, random in test env, or 8080
    srv->>proc: start java -jar app.jar or native binary with -D test properties
    loop until HTTP answers or 10 s elapsed
        srv->>proc: GET http://localhost:port
    end
    srv-->>core: running
    test->>proc: HTTP calls via injected client using srv URL
    core->>srv: afterClass stop
    srv->>proc: destroy
```

Enabled by setting `micronaut.test.server.executable` (requires an `HttpServerConfiguration` bean, i.e. an HTTP server module on the classpath). Setting `micronaut.test.server.url` instead activates `TestEmbeddedServer`, which starts nothing and simply reports the given URL.
