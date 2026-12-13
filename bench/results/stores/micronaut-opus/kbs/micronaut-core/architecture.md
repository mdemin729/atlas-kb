---
title: Architecture
summary: C4-style view of micronaut-core — compile-time bean generation, the runtime bean context, the HTTP stack, the Python and dev-mode subsystems, and how Gradle modules map to them.
order: 10
sources:
  - settings.gradle
  - README.md
  - core-processor/AGENTS.md
  - inject/AGENTS.md
  - core/build.gradle.kts
  - context/build.gradle.kts
  - runtime/build.gradle.kts
  - http-server-netty/build.gradle.kts
  - http-client/build.gradle.kts
  - context-python/build.gradle.kts
  - inject-python/build.gradle.kts
  - buildSrc/src/main/groovy
---

# Architecture

## What the system is

`micronaut-core` is the source of the Micronaut Framework's core libraries: a JVM framework for dependency injection (DI), aspect-oriented programming (AOP), configuration, and HTTP servers and clients. It is a **library monorepo**: it ships no service of its own. It publishes about 50 Maven artifacts under the group `io.micronaut` (`gradle.properties`: `projectGroupId=io.micronaut`, `projectVersion=5.3.0`). Applications put these artifacts on their compile and runtime classpaths.

The main design idea (`README.md`) is that **framework infrastructure is computed at compile time**. Annotation processors produce bean definitions, executable-method dispatchers, bean introspections and AOP proxies as bytecode. The runtime loads these generated classes through service descriptors. It avoids reflection, runtime proxies and runtime bytecode generation. This gives fast startup, a small memory footprint and GraalVM native-image friendliness.

## Context view

```mermaid
flowchart LR
  dev["Application developer<br/>Java / Kotlin / Groovy / Python sources"]
  buildTool["Build tool<br/>Gradle / Maven / pyronaut"]
  subgraph mn["micronaut-core artifacts"]
    proc["Compile-time processors<br/>inject-java, inject-kotlin,<br/>inject-groovy, inject-python"]
    rt["Runtime libraries<br/>core, inject, context, aop,<br/>http-*, management, ..."]
  end
  app["Micronaut application (JVM or native image)"]
  clients["HTTP clients / browsers"]
  upstream["Remote HTTP services"]
  graalpy["GraalPy engine"]
  mvn["Maven Central"]

  dev --> buildTool
  buildTool -->|"runs annotation processors"| proc
  proc -->|"generated bean definitions"| app
  rt -->|"linked into"| app
  clients -->|"HTTP/1.1, HTTP/2, HTTP/3, WebSocket"| app
  app -->|"@Client / HttpClient"| upstream
  app -->|"embeds for Python beans"| graalpy
  mn -->|"published to"| mvn
```

There are two kinds of user. Application developers write annotated code and compile it with Micronaut's processors. The applications they build then serve HTTP clients. Sibling Micronaut projects (micronaut-data, micronaut-serde, micronaut-validation, micronaut-security and others, referenced through BOMs in `gradle/libs.versions.toml`) build on these artifacts. Build plugins outside this repository start the dev-mode launcher (`./gradlew mnDev`, `mvn mn:dev`, `pyronaut dev`, from `src/main/docs/guide/devMode.adoc`).

## Container / module view

Each Gradle subproject in `settings.gradle` becomes an artifact named `micronaut-<dir>`, because `useStandardizedProjectNames = true`. The groups below are logical. The arrows show the main `api` dependencies declared in each `build.gradle.kts`.

```mermaid
flowchart TD
  subgraph compile["Compile time"]
    coreProc["core-processor<br/>AST + bytecode writers"]
    injJava["inject-java"]
    injKotlin["inject-kotlin (KSP)"]
    injGroovy["inject-groovy"]
    injPy["inject-python (Pyronaut)"]
  end
  subgraph runtime["DI runtime"]
    core["core<br/>annotations, conversion, Argument"]
    inject["inject<br/>BeanContext, BeanDefinition"]
    aop["aop"]
    context["context<br/>scheduling, events, Micronaut.run"]
  end
  subgraph web["HTTP stack"]
    http["http"]
    router["router"]
    server["http-server"]
    serverNetty["http-server-netty"]
    clientCore["http-client-core"]
    client["http-client (Netty)"]
  end
  mgmt["management"]
  py["context-python"]
  devm["dev"]

  injJava --> coreProc
  injKotlin --> coreProc
  injGroovy --> coreProc
  injPy --> injJava
  coreProc --> inject
  inject --> core
  aop --> inject
  context --> aop
  router --> http
  server --> router
  serverNetty --> server
  client --> clientCore
  client --> context
  mgmt --> router
  py --> context
  devm --> context
```

| Group | Modules | Responsibility | Page |
|---|---|---|---|
| Foundation | `core`, `core-reactive`, `buffer-netty`, `reflection` | Annotation metadata API, type conversion, `Argument`, `ExecutionFlow`, IO and service loading, reactive helpers | [DI runtime](components/di-runtime.md) |
| DI runtime | `inject`, `aop`, `context`, `context-propagation`, `runtime`, `retry`, `discovery-core` | Bean contexts, bean definitions, qualifiers, interceptors, environment and configuration, scheduling, events, `Micronaut.run` | [DI runtime](components/di-runtime.md) |
| Compile time | `core-processor`, `inject-java`, `inject-kotlin`, `inject-groovy`, `graal`, `module-info` | Language-neutral AST, writers that emit bean definitions, proxies and introspections | [Annotation processing](components/annotation-processing.md) |
| HTTP | `http`, `http-netty`, `http-netty-http3`, `router`, `http-server`, `http-server-netty`, `websocket`, `http-validation` | HTTP model, routing, request lifecycle, Netty server, HTTP/2 and HTTP/3, WebSocket | [HTTP server](components/http-server.md) |
| HTTP client | `http-client-core`, `http-client`, `http-client-jdk`, `function-client` | Declarative `@Client`, low-level clients, Netty and JDK implementations, load balancing | [HTTP client](components/http-client.md) |
| JSON | `json-core`, `jackson-core`, `jackson-databind` | `JsonMapper` abstraction and its Jackson 3 (`tools.jackson`) implementation | [HTTP server](components/http-server.md) |
| Operations | `management` | Built-in management endpoints (`/health`, `/info`, ...) and health indicators | [Management](components/management.md) |
| Python | `inject-python`, `context-python`, `context-python-netty` | Python sources compiled to beans; GraalPy runtime, pools, asyncio on Netty | [Python support](components/python.md) |
| Dev mode | `dev`, `dev-livereload`, `dev-test-report`, `dev-tck`, `runtime-osx` | Reloading launcher, embedded compilers, LiveReload, continuous testing | [Dev mode](components/dev-mode.md) |
| Functions / messaging | `function`, `function-web`, `messaging` | Serverless function abstractions and message-driven application support | not covered in depth |
| Distribution | `core-bom` | Maven BOM (`micronaut-core-bom`) aligning core artifacts and managed third-party versions | [Interfaces](interfaces.md) |
| Tests | `test-suite*`, `*-tck`, `inject-*-test`, `test-utils`, `benchmarks` | Cross-language suites, HTTP server/client TCKs, GraalVM native tests, JMH | [Development](development.md) |

## Key design decisions

### Compile-time metadata instead of runtime reflection

Writers in `core-processor` (`BeanDefinitionWriter`, `AopProxyWriter`, `BeanIntrospectionWriter`, `ExecutableMethodsDefinitionWriter`) build `io.micronaut.sourcegen` models. These models are emitted as bytecode through ASM (`core-processor/AGENTS.md`). The runtime finds generated `BeanDefinitionReference` classes through service files under `META-INF/micronaut/` (`core/src/main/java/io/micronaut/core/io/service/MicronautMetaServiceLoaderUtils.java:66`). Because of this, **generated classes are effectively public API**: interfaces in `inject` must keep working with definitions that older processors compiled (`inject/AGENTS.md`, "Change Guidance").

### Reflection is policed by the build

Each library applies the `noReflection { allowIn(...) }` block from `buildSrc/src/main/groovy/io.micronaut.build.internal.convention-no-reflection.gradle`, an Error Prone based check. Every class that uses reflection, class loading or `ServiceLoader` must be explicitly allow-listed, with the category of use (for example `core/build.gradle.kts:61-109`). New runtime paths are therefore reflection-free unless they say otherwise.

### Soft loading and conditional beans

`BeanContext` first reads lightweight references. It checks conditions (`@Requires`), qualifiers and indexes before it loads a full `BeanDefinition`. Optional integrations (Reactor, Jackson, management, Netty HTTP/3, GraalPy) are declared as `compileOnly` and activated by `@Requires(classes = ...)`. One example is `PythonPoolEndpoint`, which requires `Endpoint.class`. This keeps applications small and startup fast.

### Non-blocking HTTP built on `ExecutionFlow`

The server request path (`http-server/src/main/java/io/micronaut/http/server/RequestLifecycle.java`) is written against `io.micronaut.core.execution.ExecutionFlow`. It checks `tryCompleteValue()` so that a synchronous result skips the reactive machinery entirely. Netty is the default transport for both server and client. A JDK `java.net.http` client is an alternative (`http-client-jdk`).

### Secure-by-default local serving (5.3.0)

The two most recent commits add a host check on loopback listeners (`LoopbackHostCheck`, `NettyLoopbackHostCheck`) and origin checks on endpoints and loopback servers. When the server is bound to a loopback address, requests whose `Host` is not local get a 421 response. The dev endpoint and LiveReload also reject cross-site origins (`src/main/docs/guide/devMode/devModeLaunch.adoc`).

### Python as a first-class source language (experimental)

From 5.2.0, Python sources are parsed at build time into Micronaut AST elements (`inject-python`). Java stubs and bean definitions are generated for them, and they run in an embedded GraalPy context (`context-python`). This reuses the same bean model and writers as Java. See [Python support](components/python.md).

## Directory layout

| Path | Contents |
|---|---|
| `<module>/src/main/java` | Module sources; packages are mostly `io.micronaut.<area>` |
| `<module>/build.gradle.kts` | Module dependencies and its `noReflection` allow list |
| `buildSrc/` | Convention plugins: `convention-library`, `convention-core-library`, `convention-no-reflection`, `convention-nullaway`, `convention-python`, `convention-quality` |
| `gradle/libs.versions.toml` | Version catalog; `managed-*` entries end up in the BOM |
| `src/main/docs/guide/` | Asciidoc user guide (`toc.yml` lists the sections) |
| `test-suite*/` | Integration suites per language, logging setup and GraalVM native image |
| `.github/workflows/` | CI (see [Development](development.md)) |
| `core-processor/AGENTS.md`, `inject/AGENTS.md`, `reflection/AGENTS.md` | Detailed maintainer maps of the generated-code model |
