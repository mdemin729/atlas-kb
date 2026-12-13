---
title: Interfaces
summary: What crosses the micronaut-core boundary — published io.micronaut Maven artifacts, built-in management and dev HTTP endpoints, launcher commands, and the libraries and configuration it consumes.
order: 20
provides:
  - kind: package
    name: "io.micronaut:micronaut-core"
  - kind: package
    name: "io.micronaut:micronaut-core-bom"
  - kind: package
    name: "io.micronaut:micronaut-core-reactive"
  - kind: package
    name: "io.micronaut:micronaut-core-processor"
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-inject-java"
  - kind: package
    name: "io.micronaut:micronaut-inject-kotlin"
  - kind: package
    name: "io.micronaut:micronaut-inject-groovy"
  - kind: package
    name: "io.micronaut:micronaut-inject-python"
    note: Experimental Pyronaut compiler for Python sources
  - kind: package
    name: "io.micronaut:micronaut-aop"
  - kind: package
    name: "io.micronaut:micronaut-context"
  - kind: package
    name: "io.micronaut:micronaut-context-propagation"
  - kind: package
    name: "io.micronaut:micronaut-context-python"
  - kind: package
    name: "io.micronaut:micronaut-context-python-netty"
  - kind: package
    name: "io.micronaut:micronaut-runtime"
  - kind: package
    name: "io.micronaut:micronaut-runtime-osx"
  - kind: package
    name: "io.micronaut:micronaut-retry"
  - kind: package
    name: "io.micronaut:micronaut-discovery-core"
  - kind: package
    name: "io.micronaut:micronaut-buffer-netty"
  - kind: package
    name: "io.micronaut:micronaut-http"
  - kind: package
    name: "io.micronaut:micronaut-http-netty"
  - kind: package
    name: "io.micronaut:micronaut-http-netty-http3"
  - kind: package
    name: "io.micronaut:micronaut-router"
  - kind: package
    name: "io.micronaut:micronaut-http-server"
  - kind: package
    name: "io.micronaut:micronaut-http-server-netty"
  - kind: package
    name: "io.micronaut:micronaut-http-client-core"
  - kind: package
    name: "io.micronaut:micronaut-http-client"
  - kind: package
    name: "io.micronaut:micronaut-http-client-jdk"
  - kind: package
    name: "io.micronaut:micronaut-http-validation"
  - kind: package
    name: "io.micronaut:micronaut-http-tck"
  - kind: package
    name: "io.micronaut:micronaut-http-server-tck"
  - kind: package
    name: "io.micronaut:micronaut-http-client-tck"
  - kind: package
    name: "io.micronaut:micronaut-websocket"
  - kind: package
    name: "io.micronaut:micronaut-json-core"
  - kind: package
    name: "io.micronaut:micronaut-jackson-core"
  - kind: package
    name: "io.micronaut:micronaut-jackson-databind"
  - kind: package
    name: "io.micronaut:micronaut-management"
  - kind: package
    name: "io.micronaut:micronaut-function"
  - kind: package
    name: "io.micronaut:micronaut-function-client"
  - kind: package
    name: "io.micronaut:micronaut-function-web"
  - kind: package
    name: "io.micronaut:micronaut-messaging"
  - kind: package
    name: "io.micronaut:micronaut-graal"
  - kind: package
    name: "io.micronaut:micronaut-dev"
  - kind: package
    name: "io.micronaut:micronaut-dev-livereload"
  - kind: package
    name: "io.micronaut:micronaut-dev-test-report"
  - kind: http-endpoint
    name: "GET /health"
    note: Aggregated health; GET /health/{selector} for liveness or readiness
  - kind: http-endpoint
    name: "GET /health/{selector}"
  - kind: http-endpoint
    name: "GET /info"
  - kind: http-endpoint
    name: "GET /beans"
  - kind: http-endpoint
    name: "GET /env"
  - kind: http-endpoint
    name: "GET /loggers"
  - kind: http-endpoint
    name: "POST /loggers/{name}"
  - kind: http-endpoint
    name: "GET /routes"
  - kind: http-endpoint
    name: "POST /refresh"
  - kind: http-endpoint
    name: "POST /stop"
  - kind: http-endpoint
    name: "GET /threaddump"
  - kind: http-endpoint
    name: "GET /pythonpool"
  - kind: http-endpoint
    name: "GET /dev"
  - kind: http-endpoint
    name: "POST /dev/reload"
consumes:
  - kind: package
    name: "org.jspecify:jspecify"
  - kind: package
    name: "jakarta.inject:jakarta.inject-api"
  - kind: package
    name: "jakarta.annotation:jakarta.annotation-api"
  - kind: package
    name: "org.reactivestreams:reactive-streams"
  - kind: package
    name: "io.projectreactor:reactor-core"
  - kind: package
    name: "io.netty:netty-buffer"
  - kind: package
    name: "io.netty:netty-handler"
  - kind: package
    name: "io.netty:netty-codec-http"
  - kind: package
    name: "io.netty:netty-codec-http2"
  - kind: package
    name: "io.netty:netty-codec-http3"
  - kind: package
    name: "io.netty:netty-codec-classes-quic"
  - kind: package
    name: "io.netty:netty-codec-native-quic"
  - kind: package
    name: "io.netty:netty-codec-haproxy"
  - kind: package
    name: "io.netty:netty-handler-proxy"
  - kind: package
    name: "io.netty:netty-resolver-dns"
  - kind: package
    name: "io.netty.contrib:netty-codec-multipart-core"
  - kind: package
    name: "tools.jackson.core:jackson-core"
  - kind: package
    name: "tools.jackson.core:jackson-databind"
  - kind: package
    name: "com.fasterxml.jackson.core:jackson-annotations"
  - kind: package
    name: "org.graalvm.python:python"
  - kind: package
    name: "org.graalvm.python:python-embedding"
  - kind: package
    name: "org.graalvm.polyglot:tools"
  - kind: package
    name: "com.github.javaparser:javaparser-symbol-solver-core"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-bytecode-writer"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator-java"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-annotations"
  - kind: package
    name: "com.google.devtools.ksp:symbol-processing-api"
  - kind: package
    name: "org.apache.groovy:groovy"
  - kind: package
    name: "io.methvin:directory-watcher"
  - kind: package
    name: "org.slf4j:slf4j-api"
---

# Interfaces

micronaut-core is a library monorepo. Its main "provided interface" is the set of Maven artifacts it publishes and their public Java APIs. It also provides a small number of HTTP endpoints, which exist only inside applications that include the relevant modules. It does not call any remote service of its own. What it "consumes" is libraries, plus configuration that the host application supplies.

## Provides

### Published artifacts

Every non-test subproject in `settings.gradle` is published as `io.micronaut:micronaut-<dir>` (`gradle.properties`: `projectGroupId=io.micronaut`; `settings.gradle`: `useStandardizedProjectNames = true`, with `test-` and `benchmarks` excluded). `core-bom` publishes the BOM that aligns them (`core-bom/build.gradle.kts`).

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-core` | Annotation metadata, conversion, `Argument`, `ExecutionFlow`, IO and service loading | `core/build.gradle.kts` |
| package | `io.micronaut:micronaut-core-bom` | BOM of core artifacts and `managed-*` third-party versions | `core-bom/build.gradle.kts`, `gradle/libs.versions.toml` |
| package | `io.micronaut:micronaut-core-reactive` | Reactive Streams helpers | `core-reactive/build.gradle.kts` |
| package | `io.micronaut:micronaut-core-processor` | Language-neutral AST and bytecode writers | `core-processor/AGENTS.md` |
| package | `io.micronaut:micronaut-inject` | `BeanContext`, `BeanDefinition`, qualifiers, environment | `inject/AGENTS.md` |
| package | `io.micronaut:micronaut-inject-java` / `-inject-kotlin` / `-inject-groovy` | Annotation processor (javac), KSP processor, Groovy AST transforms | `inject-java/`, `inject-kotlin/`, `inject-groovy/` |
| package | `io.micronaut:micronaut-inject-python` | Experimental Pyronaut compiler (`PyronautCompiler`) | `inject-python/src/main/java/io/micronaut/python/compiler/PyronautCompiler.java` |
| package | `io.micronaut:micronaut-aop`, `-context`, `-context-propagation`, `-runtime`, `-retry`, `-discovery-core` | DI runtime, scheduling, events, retry, service discovery abstractions | module build files |
| package | `io.micronaut:micronaut-context-python`, `-context-python-netty` | GraalPy runtime for Python beans; asyncio on Netty | `context-python/build.gradle.kts` |
| package | `io.micronaut:micronaut-http`, `-http-netty`, `-http-netty-http3`, `-buffer-netty`, `-router`, `-http-server`, `-http-server-netty`, `-websocket`, `-http-validation` | HTTP model, routing, Netty server | module build files |
| package | `io.micronaut:micronaut-http-client-core`, `-http-client`, `-http-client-jdk`, `-function-client` | HTTP client API, Netty and JDK implementations | module build files |
| package | `io.micronaut:micronaut-http-tck`, `-http-server-tck`, `-http-client-tck` | Test compatibility kits that other server and client implementations run | `settings.gradle` |
| package | `io.micronaut:micronaut-json-core`, `-jackson-core`, `-jackson-databind` | `JsonMapper` and the Jackson 3 binding | module build files |
| package | `io.micronaut:micronaut-management` | Management endpoints and health indicators | `management/build.gradle.kts` |
| package | `io.micronaut:micronaut-function`, `-function-web`, `-messaging`, `-graal`, `-runtime-osx` | Functions, messaging, GraalVM feature support, macOS FSEvents watcher | module build files |
| package | `io.micronaut:micronaut-dev`, `-dev-livereload`, `-dev-test-report` | Dev-mode launcher, LiveReload server, test report | `src/main/docs/guide/devMode.adoc` |

The Java public API is everything outside classes annotated `@Internal` or `@Experimental` (`README.md`, "Versioning"). Binary compatibility is checked with japicmp (`core/build.gradle.kts`, `binaryCompatibility { enabledAfter("5.2.0") }` in the Python modules).

### HTTP endpoints (inside applications)

Management endpoints are beans annotated `@Endpoint`. `@Read`, `@Write` and `@Delete` methods are turned into GET, POST and DELETE routes by `management/src/main/java/io/micronaut/management/endpoint/processors/*EndpointRouteBuilder.java`. The base path is `endpoints.all.path`, default `/` (`EndpointDefaultConfiguration.java:56`). `@Selector` parameters become path segments.

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /health`, `GET /health/{selector}` | Aggregated health indicators; selector is `liveness` or `readiness` | `management/.../health/HealthEndpoint.java:106-131` |
| http-endpoint | `GET /info` | Application info sources | `management/.../info/InfoEndpoint.java` |
| http-endpoint | `GET /beans` | Loaded bean definitions | `management/.../beans/BeansEndpoint.java` |
| http-endpoint | `GET /env`, `GET /env/{propertySourceName}` | Environment and property sources; disabled by default | `management/.../env/EnvironmentEndpoint.java:39-137` |
| http-endpoint | `GET /loggers`, `GET /loggers/{name}`, `POST /loggers/{name}` | Read or set log levels; write is separately sensitive | `management/.../loggers/LoggersEndpoint.java:82-111` |
| http-endpoint | `GET /routes` | Route table | `management/.../routes/RoutesEndpoint.java` |
| http-endpoint | `POST /refresh` | Refresh `@Refreshable` beans and the environment | `management/.../refresh/RefreshEndpoint.java:80` |
| http-endpoint | `POST /stop` | Stop the server; disabled by default | `management/.../stop/ServerStopEndpoint.java:31` |
| http-endpoint | `GET /threaddump` | Thread dump | `management/.../threads/ThreadDumpEndpoint.java` |
| http-endpoint | `GET /pythonpool` | GraalPy pool statistics; sensitive by default | `context-python/src/main/java/io/micronaut/context/python/PythonPoolEndpoint.java` |
| http-endpoint | `GET /dev`, `POST /dev/reload` | Dev-mode status and reload; only when dev mode is active; needs the access token, JSON and a same origin | `dev/src/main/java/io/micronaut/dev/management/DevEndpoint.java:93-125` |
| http-endpoint | `ws://localhost:35729/micronaut-dev/events?topic=<topic>` and LiveReload socket | LiveReload server on loopback, port `micronaut.dev.livereload.port` | `src/main/docs/guide/devMode/devModeLaunch.adoc` |

Application routes are declared by applications, not by this repository.

### Commands and entry points

| Kind | Name | Details | Evidence |
|---|---|---|---|
| cli | `io.micronaut.dev.MicronautDevMain` | Dev launcher: `java -cp ... io.micronaut.dev.MicronautDevMain --manifest dev.properties`; exit status `3` asks the caller to relaunch | `dev/src/main/java/io/micronaut/dev/MicronautDevMain.java` |
| cli | `PyronautCompiler` / `PythonBytecodeCompiler` `main` | Command-line entry points of the Python compiler | `inject-python/src/main/java/io/micronaut/python/compiler/` |
| other | `Micronaut.run(...)` | Application bootstrap API | `context/src/main/java/io/micronaut/runtime/Micronaut.java:644-670` |

The `pyronaut` command and the Gradle and Maven `mnDev` / `mn:dev` tasks are mentioned in the docs, but they are implemented in other repositories.

## Consumes

### Runtime libraries

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `org.jspecify:jspecify` | Nullability annotations (api of `core`) | `core/build.gradle.kts` |
| package | `jakarta.inject:jakarta.inject-api`, `jakarta.annotation:jakarta.annotation-api` | JSR-330 and lifecycle annotations | `inject/build.gradle.kts` |
| package | `org.reactivestreams:reactive-streams` | `Publisher` contracts | `core-reactive/build.gradle.kts` |
| package | `io.projectreactor:reactor-core` | Internal reactive implementation in the HTTP, client and runtime modules | `http/build.gradle.kts`, `runtime/build.gradle.kts` |
| package | `io.netty:netty-*` | `netty-buffer`, `netty-handler`, `netty-codec-http`, `netty-codec-http2`, `netty-codec-http3`, QUIC, `netty-codec-haproxy`, `netty-handler-proxy`, `netty-resolver-dns` | `http-netty/build.gradle.kts`, `http-netty-http3/build.gradle.kts`, `http-server-netty/build.gradle.kts`, `http-client/build.gradle.kts` |
| package | `io.netty.contrib:netty-codec-multipart-core` | Multipart decoding in the server | `http-server-netty/build.gradle.kts` |
| package | `tools.jackson.core:jackson-core`, `tools.jackson.core:jackson-databind`, `com.fasterxml.jackson.core:jackson-annotations` | Jackson 3 JSON binding | `jackson-core/build.gradle.kts`, `jackson-databind/build.gradle.kts` |
| package | `org.graalvm.python:python`, `org.graalvm.python:python-embedding`, `org.graalvm.polyglot:tools` | GraalPy runtime for Python support | `context-python/build.gradle.kts`, `inject-python/build.gradle.kts` |
| package | `io.micronaut.sourcegen:*` | Bytecode model and writers used by processors | `core-processor/build.gradle.kts`, `inject-python/build.gradle.kts` |
| package | `com.github.javaparser:javaparser-symbol-solver-core` | Javadoc and source parsing in the processor | `core-processor/build.gradle.kts` |
| package | `com.google.devtools.ksp:symbol-processing-api`, `org.apache.groovy:groovy` | Language front-ends for Kotlin and Groovy | `inject-kotlin/build.gradle.kts`, `inject-groovy/build.gradle.kts` |
| package | `io.methvin:directory-watcher` | macOS file watching | `runtime-osx/build.gradle.kts` |
| package | `org.slf4j:slf4j-api` | Logging API used throughout | e.g. `RequestLifecycle.java` imports |

Optional (`compileOnly`) integrations include Logback, Log4j, SnakeYAML, Kotlin coroutines, Caffeine, JCache, `io.micronaut.validation:micronaut-validation`, `io.micronaut.sql:micronaut-jdbc` (JDBC health indicator) and `com.aayushatharva.brotli4j:brotli4j`. They become active only when the application adds them.

### Configuration consumed

These are names only; the defaults are in the cited classes.

| Kind | Name | Details | Evidence |
|---|---|---|---|
| other | `micronaut.environments` / `MICRONAUT_ENVIRONMENTS` | Active environments | `inject/src/main/java/io/micronaut/context/env/Environment.java:115-120` |
| other | `micronaut.config.files` | Extra property source files; default base name `application` | `Environment.java:130,190` |
| other | `micronaut.application.*` | Application name and instance | `context/src/main/java/io/micronaut/runtime/ApplicationConfiguration.java` |
| other | `micronaut.server.*` (incl. `netty`, `cors`, `multipart`, `allowed-hosts-on-loopback`, `loopback-host-check`) | HTTP server | `http-server/src/main/java/io/micronaut/http/server/HttpServerConfiguration.java:75` |
| other | `micronaut.http.client.*`, `micronaut.http.services.<id>.*` | Default and per-service client configuration | `http-client-core/.../DefaultHttpClientConfiguration.java:45`, `ServiceHttpClientConfiguration.java:53` |
| other | `micronaut.executors.*` | Named executors | `context/.../scheduling/executor/ExecutorConfiguration.java` |
| other | `endpoints.all.*`, `endpoints.<id>.*` | Endpoint path, enabled, sensitive | `management/.../EndpointDefaultConfiguration.java` |
| other | `micronaut.python.*`, `micronaut.python.pool.*`, `graalpy.context.*` | Python integration | `context-python/.../PythonConfiguration.java`, `PythonPoolConfiguration.java`, `GraalPyContextConfiguration.java` |
| other | `micronaut.dev.*` | Dev manifest and system properties | `src/main/docs/guide/devMode/devModeLaunch.adoc` |

micronaut-core does not itself connect to any database, queue or named remote service. Declarative clients reach service IDs that the application configures through `micronaut.http.services.<id>` or a `DiscoveryClient` implementation from another Micronaut project.
