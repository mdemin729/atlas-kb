---
title: Diagnostic modules (netty-leak, type-pollution)
summary: test-netty-leak (JUnit/Spock extensions detecting Netty buffer leaks per test class) and test-type-pollution (ByteBuddy agent counting JDK type-check pollution).
order: 50
sources:
  - test-netty-leak/build.gradle.kts
  - test-netty-leak/src/main/java/io/micronaut/test/leak/JupiterLeakPresenceExtension.java
  - test-netty-leak/src/main/resources/META-INF/services/org.junit.jupiter.api.extension.Extension
  - test-netty-leak/src/main/resources/META-INF/services/org.spockframework.runtime.extension.IGlobalExtension
  - test-type-pollution/build.gradle.kts
  - test-type-pollution/src/main/java/io/micronaut/test/typepollution/TypePollutionTransformer.java
  - test-type-pollution/src/main/java/io/micronaut/test/typepollution/HookBootstrap.java
---

# Diagnostic modules

Both modules are independent of `test-core`; they are test-quality tools for Micronaut's own and users' builds.

## test-netty-leak

`io.micronaut.test:micronaut-test-netty-leak`. Classes in `io.micronaut.test.leak`:

- `JupiterLeakPresenceExtension` (JUnit 5) and `SpockLeakPresenceExtension` (Spock global extension), each registered through `META-INF/services` (`org.junit.jupiter.api.extension.Extension`, `org.spockframework.runtime.extension.IGlobalExtension`) so they apply automatically when on the classpath.
- They use Netty's `io.netty.util.LeakPresenceDetector`. A `ResourceScope` is created in `@BeforeAll`, bound to an `InheritableThreadLocal` (`WithTransferableScope.SCOPE`) on every `@BeforeEach`, and closed with a grace period in `@AfterAll`. Detection is per class, not per method, because parameterized tests retain buffers across methods. The Jupiter class notes it mirrors a class in Netty's own test suite.
- `compileOnly` JUnit/Spock; `implementation` `netty-common`. Binary compatibility is checked after 4.10.0. `LeakyTest`/`LeakySpec` fixtures are excluded from normal runs and driven by `LeakPresenceExtensionTest`.

## test-type-pollution

`io.micronaut.test:micronaut-test-type-pollution`. A ByteBuddy-based Java agent component (`TypePollutionTransformer implements AgentBuilder.Transformer`) that instruments type checks (`checkcast`, `instanceof`, `Class.isAssignableFrom/isInstance`) and reflection calls, routing them through `HookBootstrap` (invokedynamic bootstrap methods) into `ConcreteCounter`, which tracks, per concrete class, how many interface types it is checked against. `ThresholdFocusListener`/`FocusListener` report hot spots; `ClassSwitch` is a method-handle dispatcher on the receiver class. Redefinition uses `RETRANSFORMATION`, skipping bootstrap/extension class loaders and ByteBuddy itself. Tests need `-XX:+EnableDynamicAgentLoading` and Jacoco is disabled for them. Exact reporting/entry point usage: not determined from the sources read here; see `src/main/docs/guide/typePollution.adoc`.
