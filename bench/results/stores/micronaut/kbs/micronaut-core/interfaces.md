---
title: Interfaces
summary: Maven artifacts, management endpoints and annotation processors micronaut-core provides, and the libraries, config and services it consumes.
order: 15
provides:
  - kind: package
    name: "io.micronaut:micronaut-core"
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-inject-java"
    note: Annotation processor
  - kind: package
    name: "io.micronaut:micronaut-inject-groovy"
  - kind: package
    name: "io.micronaut:micronaut-inject-kotlin"
  - kind: package
    name: "io.micronaut:micronaut-aop"
  - kind: package
    name: "io.micronaut:micronaut-context"
  - kind: package
    name: "io.micronaut:micronaut-core-processor"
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
    name: "io.micronaut:micronaut-management"
  - kind: package
    name: "io.micronaut:micronaut-retry"
  - kind: package
    name: "io.micronaut:micronaut-discovery-core"
  - kind: package
    name: "io.micronaut:micronaut-websocket"
  - kind: package
    name: "io.micronaut:micronaut-function-web"
  - kind: package
    name: "io.micronaut:micronaut-jackson-databind"
  - kind: package
    name: "io.micronaut:micronaut-context-python"
  - kind: package
    name: "io.micronaut:micronaut-core-bom"
  - kind: http-endpoint
    name: "GET /health"
    note: Management endpoint id health; actual path prefix not determined
  - kind: http-endpoint
    name: "GET /info"
    note: Management endpoint id info; path prefix not determined
consumes:
  - kind: package
    name: "io.netty:netty-codec-http"
  - kind: package
    name: "io.projectreactor:reactor-core"
  - kind: package
    name: "jakarta.inject:jakarta.inject-api"
  - kind: package
    name: "jakarta.annotation:jakarta.annotation-api"
  - kind: package
    name: "tools.jackson.core:jackson-databind"
  - kind: package
    name: "org.graalvm.python:python"
  - kind: package
    name: "org.yaml:snakeyaml"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-bytecode-writer"
---

# Interfaces

micronaut-core is a library collection: its boundary is published Maven artifacts, annotation processors, annotations and the management endpoints it registers in host applications. Artifact ids follow `micronaut-<directory>` (`useStandardizedProjectNames` in `settings.gradle`); the group id `io.micronaut` is inferred, not read from a publishing block, so confirm against Maven Central.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-core`, `-inject`, `-aop`, `-context` | DI container, AOP, bootstrap (`Micronaut.run`) | `settings.gradle`, `inject/build.gradle.kts` |
| package | `io.micronaut:micronaut-inject-java` / `-groovy` / `-kotlin` / `-core-processor` | Annotation processors (Java registers 5 processors) | `inject-java/src/main/resources/META-INF/services/javax.annotation.processing.Processor` |
| package | `io.micronaut:micronaut-http`, `-router`, `-http-server`, `-http-server-netty` | Server stack | `http-server-netty/build.gradle.kts` |
| package | `io.micronaut:micronaut-http-client`, `-http-client-core`, `-http-client-jdk` | Client stack | `http-client/build.gradle.kts` |
| package | `io.micronaut:micronaut-management`, `-retry`, `-discovery-core`, `-websocket`, `-function-web`, `-jackson-databind` | Operations and integrations | `settings.gradle` |
| package | `io.micronaut:micronaut-context-python` | GraalPy integration | `context-python/` |
| package | `io.micronaut:micronaut-core-bom` | Bill of materials | `core-bom/build.gradle.kts` |
| http-endpoint | management endpoints `health`, `info`, `env`, `beans`, `routes`, `loggers`, `refresh`, `threaddump`, `stop` (off by default), `pythonpool` | Registered inside host applications, not a standalone service; paths depend on configuration | `management/src/main/java/io/micronaut/management/endpoint/` |
| other | `javax.annotation.processing.Processor` services | Compile-time hook | `inject-java/src/main/resources/META-INF/services/` |
| other | Configuration prefixes `micronaut.server`, `endpoints` | Host-app configuration surface | `NettyHttpServerConfiguration.java`, `EndpointConfiguration.java:36` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.netty:netty-codec-http` (plus haproxy codec, native transports) | HTTP server/client transport | `http-server-netty/build.gradle.kts:29-30` |
| package | `io.projectreactor:reactor-core` | Reactive streams in server | `http-server-netty/build.gradle.kts:31` |
| package | `jakarta.inject:jakarta.inject-api`, `jakarta.annotation:jakarta.annotation-api` | JSR-330 annotations | `inject/build.gradle.kts:15-16` |
| package | `tools.jackson.core:jackson-databind` | Jackson 3 JSON (optional) | `gradle/libs.versions.toml` |
| package | `org.yaml:snakeyaml` | YAML config, optional | `inject/build.gradle.kts:19` |
| package | `org.graalvm.python:python` | GraalPy for Python support | `gradle/libs.versions.toml:128` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-bytecode-writer` | Bytecode generation for processors | `core-processor/build.gradle.kts:12` |
| service | `micronaut-projects/micronaut-docs` (GitHub Pages) | Docs deployment target in CI | `.github/workflows/gradle.yml` |
| service | SonarCloud | Static analysis in CI (`SONAR_TOKEN`) | `.github/workflows/gradle.yml` |

No database, queue or topic is used by the library code itself. HTTP endpoint entries under `provides` are listed with the generic management ids; `GET /health` and `GET /info` assume the conventional root prefix and are not verified in the sources.
