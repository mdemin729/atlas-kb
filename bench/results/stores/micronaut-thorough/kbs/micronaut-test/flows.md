---
title: Runtime flows
summary: Sequence diagrams for how a @MicronautTest class is started, run per method (properties, mocks, interceptors, @Sql) and torn down under JUnit 5.
order: 60
sources:
  - test-core/src/main/java/io/micronaut/test/extensions/AbstractMicronautExtension.java
  - test-junit5/src/main/java/io/micronaut/test/extensions/junit5/MicronautJunit5Extension.java
  - test-core/src/main/java/io/micronaut/test/support/sql/TestSqlAnnotationHandler.java
---

# Runtime flows

## Class startup

```mermaid
sequenceDiagram
    participant junit as JUnit Platform
    participant ext as MicronautJunit5Extension
    participant base as AbstractMicronautExtension
    participant ctx as ApplicationContext
    participant sql as TestSqlAnnotationHandler

    junit->>ext: beforeAll(extensionContext)
    ext->>ext: validate nested class and lifecycle
    ext->>base: beforeClass(context, testClass, MicronautTestValue)
    base->>base: collect @Property, TestPropertyProvider, propertySources
    base->>ctx: builder.build() and start()
    ctx-->>base: TestExecutionListener and TestMethodInterceptor beans
    base->>ctx: start EmbeddedApplication if startApplication
    ext->>ctx: inject test instance when PER_CLASS
    ext->>base: beforeTestClass(testContext)
    base->>sql: handle BEFORE_ALL
```

The test class itself is a bean: `@MicronautTest` is a `@Factory`/`@Requires(TestActiveCondition)` annotation, and the annotation processor generates a bean definition for the class. If that definition is missing the extension reports a misconfigured build (`MISCONFIGURED_MESSAGE`).

## Per test method

```mermaid
sequenceDiagram
    participant junit as JUnit Platform
    participant ext as MicronautJunit5Extension
    participant base as AbstractMicronautExtension
    participant ctx as ApplicationContext
    participant sql as TestSqlAnnotationHandler

    junit->>ext: beforeEach
    ext->>base: beforeEach(context, instance, method, @Property list)
    alt method has @Property values
        base->>ctx: refreshAndDiff and RefreshEvent
    else rebuildContext is true
        base->>ctx: stop and rebuild context
    end
    base->>ctx: inject(testInstance)
    base->>base: alignMocks
    ext->>base: beforeTestMethod
    base->>sql: handle BEFORE_EACH
    junit->>ext: interceptTestMethod
    ext->>base: interceptTest chain of TestMethodInterceptor beans
    base-->>junit: invocation.proceed result
    junit->>ext: afterEach
    base->>sql: handle AFTER_EACH
    base->>base: restore old property values
```

Interceptors are chained recursively (each gets a `TestMethodInvocationContext` whose `proceed()` calls the next). Transaction support (rollback) comes from interceptors/listeners supplied by other Micronaut modules, which read the `micronaut.test.rollback`, `micronaut.test.transactional` and `micronaut.test.transaction-mode` properties set here.

## Teardown

`afterAll` triggers `afterTestClass` (listeners in reverse order, then `@Sql` `AFTER_ALL`) and `afterClass`, which stops the `EmbeddedApplication` and the `ApplicationContext` and clears references.
