---
title: Glossary
summary: Project-specific terms in micronaut-test - spec definition, active spec class, mock alignment, test property source, focus event, leak resource scope and more.
order: 90
sources:
  - test-core/src/main/java/io/micronaut/test/extensions/AbstractMicronautExtension.java
  - test-core/src/main/java/io/micronaut/test/condition/TestActiveCondition.java
  - test-junit5/src/main/java/io/micronaut/test/extensions/junit5/MicronautTestResourceLocksProvider.java
  - test-type-pollution/src/main/java/io/micronaut/test/typepollution/FocusListener.java
  - test-netty-leak/src/main/java/io/micronaut/test/leak/WithTransferableScope.java
---

# Glossary

| Term | Meaning |
|---|---|
| **Spec / spec class** | The test class. The name comes from Spock ("specification") and is used throughout the core, e.g. `specDefinition`, `ACTIVE_SPEC_CLAZZ`, even for JUnit and Kotest. |
| **Spec definition** (`specDefinition`) | The Micronaut `BeanDefinition` generated for the test class by the annotation processor. Its absence means the build is misconfigured (`MISCONFIGURED_MESSAGE`); its presence with no bean means `@Requires` failed (`DISABLED_MESSAGE`). |
| **Active spec class** | Value of `micronaut.test.active.spec.clazz`, the test class whose context this is. `TestActiveCondition` only enables `@MockBean`s and test beans belonging to it. |
| **`MicronautTestValue`** | Framework-neutral value object built from whichever `@MicronautTest` annotation was used; input to `AbstractMicronautExtension.beforeClass`. |
| **Test property source** | The `PropertySource` named `test-properties` (`TEST_PROPERTY_SOURCE`) holding `@Property` values, `TestPropertyProvider` output, factory output and the `micronaut.test.*` flags. Also forwarded as `-D` flags to an external executable server. |
| **Mock alignment** (`alignMocks`) | Replacing the refreshable AOP proxy injected for a `@MockBean` with the underlying mock (`InterceptedProxy.interceptedTarget()`), so mocking libraries can verify interactions on it. |
| **Active mocks refresh** | The `RefreshEvent` on key `micronaut.test.spock.active.mocks` fired before each test, which recreates all `@MockBean` instances. |
| **Rebuild context** | `@MicronautTest(rebuildContext = true)`: build a new `ApplicationContext` before each test method instead of refreshing. |
| **Transaction mode** | `TransactionMode.SEPARATE_TRANSACTIONS` (setup/cleanup in their own committed transactions) or `SINGLE_TRANSACTION` (setup shares the test transaction). Interpreted by a transaction `TestExecutionListener` outside this repo. |
| **Per-context lock** | The JUnit resource lock `micronaut.test.context:<outermost class>` from `MicronautTestResourceLocksProvider` that serialises everything sharing one context. |
| **External server test** | A test where `micronaut.test.server.url` or `micronaut.test.server.executable` swaps the embedded server for an existing or launched process. |
| **Leak presence detector / resource scope** | Netty 4.2.7+ `LeakPresenceDetector`; resources are tracked in a `ResourceScope` per test class and must be released before the scope closes. `WithTransferableScope` passes the scope to child threads via an `InheritableThreadLocal`. |
| **Type pollution / focus event** | JDK-8180450: repeatedly type-checking one concrete class against different interfaces thrashes `secondary_super_cache`. A *focus event* is a successful check against a different interface than the previous one; `ThresholdFocusListener` counts them. |
| **kotest5** | Historical module name; the module currently builds against Kotest 6. |
