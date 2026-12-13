---
title: Auxiliary modules (REST-assured, Netty leak, type pollution)
summary: The smaller published tools - REST-assured RequestSpecification factory, Netty LeakPresenceDetector extensions for JUnit/Spock, and the ByteBuddy type-pollution agent for JDK-8180450.
order: 60
sources:
  - test-rest-assured/build.gradle
  - test-rest-assured/src/main/java/io/micronaut/test/rest/assured/RequestSpecificationFactory.java
  - test-netty-leak/build.gradle.kts
  - test-netty-leak/src/main/java/io/micronaut/test/leak/JupiterLeakPresenceExtension.java
  - test-netty-leak/src/main/java/io/micronaut/test/leak/SpockLeakPresenceExtension.java
  - test-netty-leak/src/main/java/io/micronaut/test/leak/WithTransferableScope.java
  - test-netty-leak/src/main/resources/META-INF/services/org.junit.jupiter.api.extension.Extension
  - test-type-pollution/build.gradle.kts
  - test-type-pollution/src/main/java/io/micronaut/test/typepollution/TypePollutionTransformer.java
  - test-type-pollution/src/main/java/io/micronaut/test/typepollution/FocusListener.java
  - test-type-pollution/src/main/java/io/micronaut/test/typepollution/ThresholdFocusListener.java
  - src/main/docs/guide/nettyLeak.adoc
  - src/main/docs/guide/typePollution.adoc
---

# Auxiliary modules (REST-assured, Netty leak, type pollution)

These three modules are independent of the `@MicronautTest` lifecycle except REST-assured, which contributes a bean to the test context.

## micronaut-test-rest-assured

Artifact `io.micronaut.test:micronaut-test-rest-assured`; `api` on `micronaut-test-core`, `micronaut-inject`, the REST-assured BOM and `io.rest-assured:rest-assured` (excluding `org.codehaus.groovy:groovy`, replaced by Micronaut's managed Groovy as `implementation`) (`test-rest-assured/build.gradle`).

`RequestSpecificationFactory` (`test-rest-assured/src/main/java/io/micronaut/test/rest/assured/RequestSpecificationFactory.java`) is a `@Factory` active when an `EmbeddedServer` bean exists. It produces `@Prototype` `io.restassured.specification.RequestSpecification` beans:

| Factory method | Condition | Result |
|---|---|---|
| `requestSpecification(EmbeddedServer)` | `micronaut.test.server.url` **not** set | `RestAssured.given().port(embeddedServer.getPort())` |
| `requestSpecificationWithURL(String)` | `micronaut.test.server.url` set | `RestAssured.given().baseUri(url)` |

Tests simply inject `RequestSpecification spec` (field or JUnit method parameter).

## micronaut-test-netty-leak

Artifact `io.micronaut.test:micronaut-test-netty-leak`; `implementation` on `netty-common`, with JUnit Jupiter API and Spock as `compileOnly` so either framework can be used (`test-netty-leak/build.gradle.kts`). Requires Netty 4.2.7+ (`src/main/docs/guide/nettyLeak.adoc`). Binary compatibility checks are enabled after 4.10.0.

### How it works

- `WithTransferableScope<T> extends io.netty.util.LeakPresenceDetector<T>` stores the current `ResourceScope` in an `InheritableThreadLocal`, so event-loop threads created by a test inherit the test's scope. `init()` sets the system property `io.netty.customResourceLeakDetector` to its own class name, making Netty use it. Allocating a tracked resource with no scope throws `OutOfMemoryError("Resource created outside test?")` (Netty treats OOM specially).
- `JupiterLeakPresenceExtension` (`BeforeAll`/`BeforeEach`/`AfterEach`/`AfterAll`): creates a `ResourceScope` per test class in the global store, re-binds it into the thread-local before each method (walking up parent contexts), restores the previous scope after, and at `afterAll` waits up to 5 s for open resources before closing the scope (which reports leaks). Detection is per class, not per method, because some tests legitimately hold buffers across methods.
- `SpockLeakPresenceExtension` is an `IGlobalExtension`: a shared-initializer interceptor creates the scope; a cleanup-spec interceptor closes it with the same grace period.

### Activation

| Framework | Mechanism |
|---|---|
| JUnit | `@ExtendWith(JupiterLeakPresenceExtension.class)`, or service-loaded via `test-netty-leak/src/main/resources/META-INF/services/org.junit.jupiter.api.extension.Extension` when `junit.jupiter.extensions.autodetection.enabled=true` |
| Spock | Automatic, via `META-INF/services/org.spockframework.runtime.extension.IGlobalExtension` |

## micronaut-test-type-pollution

Artifact `io.micronaut.test:micronaut-test-type-pollution`; `implementation` on `net.bytebuddy:byte-buddy` (`test-type-pollution/build.gradle.kts`). It adapts RedHat's type-pollution agent to detect the HotSpot `secondary_super_cache` thrashing bug (JDK-8180450, fixed in OpenJDK 23) from tests (`src/main/docs/guide/typePollution.adoc`).

| Type | Role |
|---|---|
| `TypePollutionTransformer` | ByteBuddy `AgentBuilder.Transformer`. `install(Instrumentation)` retransforms all classes except bootstrap/extension loader classes, `net.bytebuddy.*`, `com.sun*` and its own package, skipping class loaders that cannot see `HookBootstrap` |
| `VisitorWrapperImpl`, `HookBootstrap`, `ConcreteCounter`, `ClassSwitch` | Bytecode rewriting of type checks and the runtime that tracks the last interface each concrete class was checked against (not read in detail here) |
| `FocusListener` | Static `setFocusListener(...)`; `onFocus(concreteType, interfaceType)` called on each "focus event" (a successful check against a different interface than last time) |
| `ThresholdFocusListener` | Counts focus events per concrete type with de-duplicated stack traces; `checkThresholds(threshold)` prints a report and returns `false` if any type reached the threshold, and throws if no events were received at all (hooks not installed) |

Covered checks per the guide: `instanceof`, casts, `Class.cast`, `Class.isAssignableFrom`, `Class.isInstance`, `Method.invoke`, `Constructor.newInstance`, `Field.set`. The agent conflicts with other agents such as JaCoCo; the module's own tests disable JaCoCo and pass `-XX:+EnableDynamicAgentLoading`, and the guide recommends a separate module/source set. Typical use: `TypePollutionTransformer.install(ByteBuddyAgent.install())` in `@BeforeAll`, install a `ThresholdFocusListener` per test, assert `checkThresholds` in `@AfterEach`.
