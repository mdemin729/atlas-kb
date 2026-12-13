---
title: micronaut-test-junit5
summary: JUnit Jupiter integration - @MicronautTest, MicronautJunit5Extension callbacks, parameter resolution, @Nested handling, per-context resource lock for parallel runs, and GraalVM native test support.
order: 40
sources:
  - test-junit5/build.gradle
  - test-junit5/src/main/java/io/micronaut/test/extensions/junit5/MicronautJunit5Extension.java
  - test-junit5/src/main/java/io/micronaut/test/extensions/junit5/MicronautTestResourceLocksProvider.java
  - test-junit5/src/main/java/io/micronaut/test/extensions/junit5/annotation/MicronautTest.java
  - test-junit5/src/main/java/io/micronaut/test/extensions/junit5/graal/MicronautJUnit5Graal.java
  - src/main/docs/guide/junit5/junit5ParallelExecution.adoc
  - test-suite-python/build.gradle
---

# micronaut-test-junit5

Artifact `io.micronaut.test:micronaut-test-junit5`. It exposes `micronaut-test-core`, `micronaut-inject` and `junit-jupiter-api` as `api` dependencies (`test-junit5/build.gradle`), so adding it is enough to write Micronaut JUnit tests. It is also the module used by Python-authored tests (`test-suite-python`) and is an implementation dependency of the Kotest module.

## @MicronautTest (JUnit)

`io.micronaut.test.extensions.junit5.annotation.MicronautTest` (`test-junit5/src/main/java/io/micronaut/test/extensions/junit5/annotation/MicronautTest.java`) is meta-annotated with:

- `@ExtendWith(MicronautJunit5Extension.class)` — registers the extension;
- `@ResourceLock(providers = MicronautTestResourceLocksProvider.class)` — parallel-execution safety (requires JUnit 5.12+);
- `@Factory`, `@Inherited`, `@Requires(condition = TestActiveCondition.class)`, `@Executable` — makes the test class a Micronaut bean with executable methods.

| Member | Default | Effect |
|---|---|---|
| `application` | `void.class` | Main class for the builder |
| `environments` | `{}` (→ `test`) | Active environments |
| `packages` | `{}` | Extra packages to scan |
| `propertySources` | `{}` | e.g. `classpath:mytest.yml` |
| `rollback` | `true` | Written to `micronaut.test.rollback` |
| `transactional` | `true` | Written to `micronaut.test.transactional` (see core rules) |
| `rebuildContext` | `false` | New context before each test method |
| `contextBuilder` | `{}` | Custom `ApplicationContextBuilder` class |
| `transactionMode` | `SEPARATE_TRANSACTIONS` | Written to `micronaut.test.transaction-mode` |
| `startApplication` | `true` | Start `EmbeddedApplication` (e.g. HTTP server) |
| `resolveParameters` | `true` | Resolve test **method** parameters as beans (JUnit only) |
| `deduceEnvironment` | `true` | Environment deduction (`false` ≈ `MICRONAUT_ENV_DEDUCTION=false`) |

## MicronautJunit5Extension

`MicronautJunit5Extension extends AbstractMicronautExtension<ExtensionContext>` and implements `BeforeAllCallback`, `AfterAllCallback`, `BeforeEachCallback`, `AfterEachCallback`, `ExecutionCondition`, `BeforeTestExecutionCallback`, `AfterTestExecutionCallback`, `ParameterResolver`, `InvocationInterceptor`, `TestInstancePreDestroyCallback`, `TestWatcher`.

### Callback mapping

| JUnit callback | What happens |
|---|---|
| `evaluateExecutionCondition` | Class level: disables generated `Intercepted` subclasses (issue #640); enabled if annotated with `@MicronautTest` or `@Nested`. Instance level: enabled if the context contains the test bean; otherwise throws `TestInstantiationException(MISCONFIGURED_MESSAGE)` if no bean definition was generated, or disables with `DISABLED_MESSAGE` if `@Requires` failed |
| `beforeAll` | Validates `@Nested` classes, enforces `PER_CLASS` lifecycle for `TestPropertyProvider` tests, builds `MicronautTestValue`, calls core `beforeClass`, stores the `ApplicationContext` in the root store under the extension's namespace; for `PER_CLASS` injects the instance (via `InjectableBeanDefinition.inject` for proxied test classes); fires `beforeTestClass` |
| `beforeEach` | Injects enclosing `@Nested` instances, gathers method `@Property`s, core `beforeEach`, fires `beforeTestMethod` |
| `interceptBeforeEachMethod` / `interceptAfterEachMethod` | `beforeSetupTest`/`afterSetupTest` and `beforeCleanupTest`/`afterCleanupTest` around the interceptor chain for `@BeforeEach`/`@AfterEach` |
| `interceptTestMethod`, `interceptTestTemplateMethod`, `interceptTestFactoryMethod` | Run the test through `interceptTest` (TestMethodInterceptor chain) |
| `beforeTestExecution` / `afterTestExecution` | Fire listeners |
| `afterEach` | Core `afterEach` (restore properties) then `afterTestMethod` |
| `afterAll` | `afterTestClass`; stops the context unless this is a `@Nested` class |
| `preDestroyTestInstance` | `applicationContext.destroyBean(instance)` (runs `@PreDestroy`) |
| `testSuccessful` / `testFailed` / `testAborted` / `testDisabled` | Fire outcome listeners; no-op if no context was ever started; checked exceptions wrapped in `ExtensionConfigurationException` |

### Parameter resolution

`supportsParameter` returns `false` for method parameters when `resolveParameters = false` (useful with `@ParameterizedTest`). Otherwise it supports `ApplicationContext` parameters, parameters annotated `@Value` or `@Property`, and any type with a matching bean (respecting qualifier annotations via `Qualifiers.byAnnotation`). Argument metadata comes from the test's bean definition: the constructor arguments, or `getExecutableMethod` for methods — this is why `@Executable` is on the annotation. `@Value` supports evaluated expressions and placeholder resolution; unresolvable values throw `ParameterResolutionException`.

### @Nested classes

A `@Nested` class reuses the extension instance and context of its outermost enclosing class. Declaring `@MicronautTest` or `@Property` directly on a nested class throws `ExtensionConfigurationException` with `NESTED_CONFIGURATION_MESSAGE`, rather than silently ignoring it.

### Mock alignment

`alignMocks` walks the spec definition's injected fields and single-argument injected methods whose type has `@MockBean` metadata, finds the backing field (setter name or argument name, walking superclasses) and replaces the `InterceptedProxy` with its target.

## MicronautTestResourceLocksProvider

`MicronautTestResourceLocksProvider` (`@Internal`, since 5.2.0) returns, for every method and nested class, `Lock("micronaut.test.context:" + <outermost class name>)`. Escape hatches:

- `@Execution(ExecutionMode.CONCURRENT)` declared **directly** on the outermost class → no lock;
- system property `micronaut.test.parallel.methods=true` (`PARALLEL_METHODS_PROPERTY`) → no locks JVM-wide.

The rationale (from the class Javadoc and `src/main/docs/guide/junit5/junit5ParallelExecution.adoc`): a class owns one context, one set of singletons and mocks, so concurrent methods would race; but separate classes can safely run in parallel.

## GraalVM native tests

- `MicronautJUnit5Graal` is a GraalVM `@TargetClass` substitution that makes `AbstractMicronautExtension.isTestSuiteBeanPresent` return `true` in native images (the check already ran on the JVM).
- `src/main/resources/META-INF/native-image/io.micronaut.test/micronaut-test-junit5/` ships `native-image.properties`, `reflect-config.json`, `serialization-config.json`.
- The module's own build applies `io.micronaut.graalvm` and configures a `nativeTest` binary with `--initialize-at-run-time=io.micronaut.test.junit5.server.ExternalServerTest`.

## Build notes for this module

`test-junit5/build.gradle` excludes JUnit tags `parallel-fixture` and `lifecycle-fixture` from the normal run (those fixtures are executed by their own launcher in tests), sets `mockito.test.enabled=true`, and accepts `-PparallelMode` / `-PparallelClassesMode` to rerun the suite under JUnit parallel execution.
