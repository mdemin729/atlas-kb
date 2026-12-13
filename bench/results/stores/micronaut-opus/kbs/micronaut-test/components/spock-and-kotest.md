---
title: Spock and Kotest adapters
summary: How micronaut-test-spock (MicronautSpockExtension) and micronaut-test-kotest5 (MicronautKotest5Extension / MicronautKotest5Context) map their framework lifecycles and mocks onto the core.
order: 50
sources:
  - test-spock/build.gradle
  - test-spock/src/main/java/io/micronaut/test/extensions/spock/MicronautSpockExtension.java
  - test-spock/src/main/java/io/micronaut/test/extensions/spock/annotation/MicronautTest.java
  - test-kotest5/build.gradle
  - test-kotest5/src/main/kotlin/io/micronaut/test/extensions/kotest5/MicronautKotest5Extension.kt
  - test-kotest5/src/main/kotlin/io/micronaut/test/extensions/kotest5/MicronautKotest5Context.kt
  - test-kotest5/src/main/kotlin/io/micronaut/test/extensions/kotest5/annotation/MicronautTest.kt
  - src/main/docs/guide/breaks.adoc
  - src/main/docs/guide/kotest/settingUpKoTest.adoc
---

# Spock and Kotest adapters

Both adapters extend `AbstractMicronautExtension` (see [test-core](test-core.md)) and carry their own `@MicronautTest` annotation with the same members as the JUnit one, minus `resolveParameters` (always passed as `false`). Neither declares a JUnit resource lock; parallel execution is documented as unsupported for them (`src/main/docs/guide/junit5/junit5ParallelExecution.adoc`).

## micronaut-test-spock

Artifact `io.micronaut.test:micronaut-test-spock`; `api` dependencies on `micronaut-test-core`, `micronaut-inject`, the Spock BOM and `spock-core` (excluding `groovy-all`) (`test-spock/build.gradle`).

### Registration

`io.micronaut.test.extensions.spock.annotation.MicronautTest` is meta-annotated `@ExtensionAnnotation(MicronautSpockExtension.class)`, `@Factory`, `@Inherited`, `@Requires(condition = TestActiveCondition.class)`. Spock instantiates `MicronautSpockExtension<T>` (an `IAnnotationDrivenExtension`) per spec. Applying the annotation to a feature, fixture or field throws `InvalidSpecException`.

### Lifecycle mapping (`visitSpecAnnotation`)

| Spock interceptor | Behaviour |
|---|---|
| Setup-spec | Once per spec (skipped if `specDefinition` already set): build `MicronautTestValue`, core `beforeClass` using the shared instance for `TestPropertyProvider`. No spec bean: throw `InvalidSpecException(MISCONFIGURED_MESSAGE)` if no generated definition, else mark all features skipped. Inject `@Shared @Inject` fields into the shared instance. Fire `beforeTestClass` |
| Feature / iteration interceptor | Parameterised features use iteration interceptors. Fires `beforeTestMethod`, runs through `interceptTest`, `afterTestMethod` in `finally` |
| Feature-method interceptor | `beforeTestExecution` / `afterTestExecution` (with exception on failure) |
| Setup | Core `beforeEach` with the feature method's `@Property`s; attach all tracked mocks to the current `Specification` (`MockUtil.attachMock`); `beforeSetupTest` → `interceptBeforeEach` → `afterSetupTest` |
| Cleanup | Detach mocks, clear per-test mocks, core `afterEach`, `beforeCleanupTest` → `interceptAfterEach` → `afterCleanupTest` |
| Cleanup-spec | Runs the spec's own cleanup, then `afterTestClass`, `afterClass`, clears singleton mocks; failures are collected and re-thrown with later ones as suppressed exceptions |

### Spock mocks

Spock mocks must be attached to a running `Specification` to record interactions. `startApplicationContext` registers a `BeanCreatedEventListener` that recognises Spock mocks (`MockUtil.isMock`) as beans are created and puts them in `singletonMocks` or `creatableMocks`; setup/cleanup attach and detach them. `alignMocks` replaces `InterceptedProxy` field values with the underlying mock when the target is a Spock mock.

## micronaut-test-kotest5

Artifact `io.micronaut.test:micronaut-test-kotest5`. Despite the name, it builds against Kotest 6 (`managed-kotest = "6.2.5"`, runner `io.kotest:kotest-runner-junit6-jvm` in `gradle/libs.versions.toml`). `api`: `micronaut-test-core`, `micronaut-context`, the Kotest BOM and runner; `implementation`: `micronaut-inject`, `micronaut-test-junit5`, `kotlin-stdlib-jdk8`, `kotlin-reflect` (`test-kotest5/build.gradle`).

### Registration

The Kotest `@MicronautTest` (`test-kotest5/src/main/kotlin/io/micronaut/test/extensions/kotest5/annotation/MicronautTest.kt`) is meta-annotated `@ExtendWith(MicronautJunit5Extension::class)`, `@Factory`, `@Inherited`, `@Requires(condition = TestActiveCondition::class)`; the `@ExtendWith` is why the module depends on `micronaut-test-junit5`. Specs run on the Kotest engine, though, so the actual integration is the singleton object `MicronautKotest5Extension`, which users register in a Kotest project config (`override val extensions = listOf(MicronautKotest5Extension)`, see `src/main/docs/guide/breaks.adoc`).

### MicronautKotest5Extension

An `object` implementing Kotest `TestListener`, `ConstructorExtension` and `TestCaseExtension`. It keeps `contexts: MutableMap<String, MutableList<MicronautKotest5Context>>`, keyed by spec class name; a list is needed because isolation modes create several spec instances per class.

- `instantiate(KClass)` — if the class carries `@MicronautTest`, creates a `MicronautKotest5Context`. If the primary constructor has parameters, the context is started immediately and the spec instance is **obtained from the application context as a bean** (constructor injection); otherwise returns `null` so Kotest instantiates it normally.
- `beforeSpec` / `afterSpec` — delegate to the context; `afterSpec` also removes the context from the map (avoids retaining contexts, tested by `NoContextsRetentionTest.kt`).
- `beforeTest` / `afterTest`, `beforeInvocation` / `afterInvocation`, `beforeContainer` / `afterContainer` — delegate.
- `intercept(testCase, execute)` — returns `TestResult.Ignored` when the spec is a Micronaut test whose bean is absent (`@Requires` failed); otherwise runs through the context's interceptor chain.
- `Spec.getMock(obj)` — helper to unwrap an `InterceptedProxy` mock (Kotest's `alignMocks` is a no-op, so users unwrap explicitly).

### MicronautKotest5Context

`MicronautKotest5Context extends AbstractMicronautExtension<Spec>`:

- `beforeSpecClass` — for non-constructor specs, `beforeClass` + `applicationContext.inject(spec)`; then `beforeTestClass`.
- `beforeTest` — finds the spec member function named like the test to read `@Property` annotations, calls core `beforeEach`, fires `beforeTestMethod`.
- `interceptTestCase` — runs the suspend `execute` inside `runBlocking(currentContext)`; if a Micronaut `PropagatedContext` is active it adds a `CoroutinePropagatedContext` `ThreadContextElement` so the propagated context (e.g. a test transaction) follows the coroutine across threads.
- `TestContext`s for spec- and test-level callbacks set `supportsTestMethodInterceptors = false`; only the interception context sets it to `true`. Only `TestResult.Error` is mapped to a test exception.
