---
title: test-junit5 module
summary: JUnit 5 adapter: @MicronautTest annotation, MicronautJunit5Extension callbacks, parameter resolution, and the per-context resource lock for parallel execution.
order: 30
sources:
  - test-junit5/build.gradle
  - test-junit5/src/main/java/io/micronaut/test/extensions/junit5/MicronautJunit5Extension.java
  - test-junit5/src/main/java/io/micronaut/test/extensions/junit5/annotation/MicronautTest.java
  - test-junit5/src/main/java/io/micronaut/test/extensions/junit5/MicronautTestResourceLocksProvider.java
---

# test-junit5 module

Published as `io.micronaut.test:micronaut-test-junit5`. Depends (`api`) on [test-core](test-core.md), `micronaut-inject` and `junit-jupiter-api`.

## `@MicronautTest`

`io.micronaut.test.extensions.junit5.annotation.MicronautTest` is a composed annotation: `@ExtendWith(MicronautJunit5Extension.class)`, `@ResourceLock(providers = MicronautTestResourceLocksProvider.class)`, `@Factory`, `@Inherited`, `@Requires(condition = TestActiveCondition.class)`, `@Executable`. Attributes:

| Attribute | Default | Meaning |
|---|---|---|
| `application` | `void.class` | Main class of the application. |
| `environments` | `{}` (becomes `test`) | Active environments. |
| `packages` | `{}` | Extra packages to scan. |
| `propertySources` | `{}` | e.g. `classpath:mytest.yml`. |
| `rollback` | `true` | Roll back data changes between tests. |
| `transactional` | `true` | Wrap tests in a transaction. |
| `transactionMode` | `SEPARATE_TRANSACTIONS` | See `TransactionMode`. |
| `rebuildContext` | `false` | Rebuild context before each method. |
| `contextBuilder` | `{}` | Custom `ApplicationContextBuilder`. |
| `startApplication` | `true` | Start `EmbeddedApplication` (set false to skip the server). |
| `resolveParameters` | `true` | Resolve test method parameters as beans (disable for `@ParameterizedTest`). |
| `deduceEnvironment` | `true` | Same as `MICRONAUT_ENV_DEDUCTION`. |

## `MicronautJunit5Extension`

Extends `AbstractMicronautExtension<ExtensionContext>` and implements `BeforeAll/AfterAll/BeforeEach/AfterEach/BeforeTestExecution/AfterTestExecution` callbacks, `ExecutionCondition`, `ParameterResolver`, `InvocationInterceptor`, `TestInstancePreDestroyCallback` and `TestWatcher`.

- `beforeAll` validates `@Nested` classes (they share the enclosing class's context, so `@MicronautTest` configuration on them is rejected with a configuration exception), requires `PER_CLASS` lifecycle for `TestPropertyProvider` tests, builds a `MicronautTestValue` from the annotation, calls `beforeClass`, stores the `ApplicationContext` in the extension store, and for `PER_CLASS` lifecycle injects the test instance (using the `InjectableBeanDefinition` path for AOP-proxied test classes).
- `interceptBeforeEachMethod`, `interceptTestMethod`, `interceptTestTemplateMethod`, `interceptTestFactoryMethod` wrap invocations in `TestMethodInvocationContext` and route them through the core interceptor chain; `@BeforeEach` methods additionally fire `beforeSetupTest`/`afterSetupTest`.
- `ExecutionCondition` disables a test whose class has no bean definition (see `DISABLED_MESSAGE` in core).
- Native image: `META-INF/native-image/io.micronaut.test/micronaut-test-junit5/` holds `native-image.properties`, `reflect-config.json`, `serialization-config.json`; `graal/MicronautJUnit5Graal.java` is a GraalVM feature.

## Parallel execution lock

`MicronautTestResourceLocksProvider` (since 5.2.0, `@Internal`) implements JUnit's `ResourceLocksProvider`. One `@MicronautTest` class owns one context and one set of singleton beans (including mocks), and `@Nested` classes reuse the outermost instance, so concurrent methods would race. The provider gives every method and nested container a lock keyed `micronaut.test.context:<outermost class>`: different test classes still run in parallel, one context stays single-threaded. Opt-outs: `@Execution(CONCURRENT)` on the class, or JVM property `micronaut.test.parallel.methods=true`.

## Build notes

`test-junit5/build.gradle` applies `io.micronaut.graalvm` for `nativeTest`, runs JUnit Platform with tags `parallel-fixture` and `lifecycle-fixture` excluded (those fixtures are launched by their own tests), and supports `-PparallelMode=concurrent -PparallelClassesMode=concurrent` to run the module's own suite in parallel.
