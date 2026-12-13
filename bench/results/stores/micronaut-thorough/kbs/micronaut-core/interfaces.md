---
title: Interfaces
summary: Maven artifacts and management endpoints micronaut-core provides, and the third-party libraries it consumes (Netty, Reactor, Jackson, jakarta.inject, GraalPy).
order: 70
sources:
  - settings.gradle
  - gradle.properties
  - core-bom/build.gradle.kts
  - gradle/libs.versions.toml
  - inject/build.gradle.kts
  - http-server-netty/build.gradle.kts
  - http-client/build.gradle.kts
  - context-python/build.gradle.kts
  - core-processor/build.gradle.kts
  - management/src/main/java/io/micronaut/management/endpoint
provides:
  - kind: package
    name: "io.micronaut:micronaut-core-bom"
    note: BOM pinning Micronaut core modules and managed third-party versions
  - kind: package
    name: "io.micronaut:micronaut-core"
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-inject-java"
    note: Annotation processor
  - kind: package
    name: "io.micronaut:micronaut-inject-kotlin"
  - kind: package
    name: "io.micronaut:micronaut-inject-groovy"
  - kind: package
    name: "io.micronaut:micronaut-core-processor"
  - kind: package
    name: "io.micronaut:micronaut-aop"
  - kind: package
    name: "io.micronaut:micronaut-context"
  - kind: package
    name: "io.micronaut:micronaut-http"
  - kind: package
    name: "io.micronaut:micronaut-router"
  - kind: package
    name: "io.micronaut:micronaut-http-server"
  - kind: package
    name: "io.micronaut:micronaut-http-server-netty"
  - kind: package
    name: "io.micronaut:micronaut-http-client"
  - kind: package
    name: "io.micronaut:micronaut-http-client-core"
  - kind: package
    name: "io.micronaut:micronaut-http-client-jdk"
  - kind: package
    name: "io.micronaut:micronaut-websocket"
  - kind: package
    name: "io.micronaut:micronaut-management"
  - kind: package
    name: "io.micronaut:micronaut-discovery-core"
  - kind: package
    name: "io.micronaut:micronaut-retry"
  - kind: package
    name: "io.micronaut:micronaut-runtime"
  - kind: package
    name: "io.micronaut:micronaut-jackson-databind"
  - kind: package
    name: "io.micronaut:micronaut-function-client"
  - kind: package
    name: "io.micronaut:micronaut-context-python"
    note: Experimental
  - kind: http-endpoint
    name: "GET /health"
    note: Management endpoint id health; base path configurable
  - kind: http-endpoint
    name: "GET /beans"
  - kind: http-endpoint
    name: "GET /routes"
  - kind: http-endpoint
    name: "GET /env"
  - kind: http-endpoint
    name: "GET /info"
  - kind: http-endpoint
    name: "GET /loggers"
  - kind: http-endpoint
    name: "POST /refresh"
  - kind: http-endpoint
    name: "GET /threaddump"
  - kind: http-endpoint
    name: "POST /stop"
    note: Disabled by default
consumes:
  - kind: package
    name: "jakarta.inject:jakarta.inject-api"
  - kind: package
    name: "jakarta.annotation:jakarta.annotation-api"
  - kind: package
    name: "io.netty:netty-codec-http"
  - kind: package
    name: "io.netty:netty-codec-http2"
  - kind: package
    name: "io.netty:netty-handler"
  - kind: package
    name: "io.netty:netty-handler-proxy"
  - kind: package
    name: "io.netty:netty-codec-haproxy"
  - kind: package
    name: "io.netty.contrib:netty-codec-multipart-core"
  - kind: package
    name: "io.projectreactor:reactor-core"
  - kind: package
    name: "org.reactivestreams:reactive-streams"
  - kind: package
    name: "tools.jackson.core:jackson-databind"
  - kind: package
    name: "tools.jackson.core:jackson-core"
  - kind: package
    name: "org.yaml:snakeyaml"
    note: Optional, for YAML configuration
  - kind: package
    name: "com.github.javaparser:javaparser-symbol-solver-core"
  - kind: package
    name: "org.graalvm.python:python"
  - kind: package
    name: "org.graalvm.python:python-embedding"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-bytecode-writer"
    note: Used by core-processor; module coordinates inferred from the catalog alias
---

# Interfaces

micronaut-core is a library monorepo. Its "interfaces" are published Maven artifacts (group `io.micronaut`, `projectGroupId` in `gradle.properties`, artifact ids `micronaut-<module>` via standardized project names in `settings.gradle`), the management HTTP endpoints it defines for applications, and the third-party libraries it builds on. It runs no standalone service, database or message broker.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-core-bom` | BOM (`propertyName = "core"`) listing all published modules except `benchmarks` and `inject-test-utils` | `core-bom/build.gradle.kts` |
| package | `io.micronaut:micronaut-core`, `-inject`, `-aop`, `-context`, `-core-processor` | Foundation, DI, AOP, application context, compile-time engine | `settings.gradle`, `inject/build.gradle.kts` |
| package | `io.micronaut:micronaut-inject-java`, `-inject-kotlin`, `-inject-groovy` | Per-language annotation processors / compiler plugins | `inject-java/src/main/resources/META-INF/services/javax.annotation.processing.Processor` |
| package | `io.micronaut:micronaut-http`, `-router`, `-http-server`, `-http-server-netty`, `-http-client-core`, `-http-client`, `-http-client-jdk`, `-websocket` | HTTP model, routing, server and clients | `http-server-netty/build.gradle.kts`, `http-client/build.gradle.kts` |
| package | `io.micronaut:micronaut-management`, `-discovery-core`, `-retry`, `-runtime`, `-jackson-databind`, `-function-client` | Platform features | `settings.gradle` |
| package | `io.micronaut:micronaut-context-python` | Experimental GraalPy integration | `context-python/build.gradle.kts` |
| http-endpoint | `GET /health`, `/beans`, `/routes`, `/env`, `/info`, `/loggers`, `/threaddump`; `POST /refresh`, `/stop` | Exposed by the *application* when `management` is on the classpath; ids come from `@Endpoint`. HTTP verbs/paths follow `@Read`/`@Write` usage and were not individually verified. `stop` has `defaultEnabled = false` | `management/src/main/java/io/micronaut/management/endpoint/*/*Endpoint.java` |
| http-endpoint | Python pool endpoint | `PythonPoolEndpoint` (id not verified) | `context-python/src/main/java/io/micronaut/context/python/PythonPoolEndpoint.java` |

Binary compatibility: classes marked `@Experimental` or `@Internal` are outside the public API (`README.md`).

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `jakarta.inject:jakarta.inject-api`, `jakarta.annotation:jakarta.annotation-api` | `api` dependencies of `inject` | `inject/build.gradle.kts` |
| package | `io.netty:netty-codec-http`, `netty-codec-http2`, `netty-handler`, `netty-handler-proxy`, `netty-codec-haproxy`, `io.netty.contrib:netty-codec-multipart-core` | HTTP server and client transport | `http-server-netty/build.gradle.kts`, `http-client/build.gradle.kts`, `gradle/libs.versions.toml` |
| package | `io.projectreactor:reactor-core`, `org.reactivestreams:reactive-streams` | Reactive types | `gradle/libs.versions.toml` |
| package | `tools.jackson.core:jackson-databind`, `jackson-core` | Jackson 3 JSON (BOM accepts removal of Jackson 2 add-ons) | `core-bom/build.gradle.kts`, `gradle/libs.versions.toml` |
| package | `org.yaml:snakeyaml` | Optional YAML configuration | `inject/build.gradle.kts` |
| package | `com.github.javaparser:javaparser-symbol-solver-core` | Source parsing in `core-processor` | `core-processor/build.gradle.kts` |
| package | `org.graalvm.python:python`, `python-embedding` | GraalPy runtime | `context-python/build.gradle.kts` |
| package | micronaut-sourcegen bytecode writer and ASM | Bytecode generation (catalog `boms-micronaut-sourcegen`, version 2.1.0) | `core-processor/build.gradle.kts`, `settings.gradle` |
| other | Maven Central, Gradle Plugin Portal, `io.micronaut.build.shared.settings` plugin 8.2.5 | Build-time only | `settings.gradle` |
| other | Develocity at `ge.micronaut.io`, SonarCloud | CI/build services (not runtime) | `README.md` |

Runtime configuration keys are not secrets-bearing in this repo; server settings live under `micronaut.server.netty.*` (see [HTTP stack](components/http-stack.md)).
