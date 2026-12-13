---
title: Architecture
summary: C4-style view of micronaut-tracing - the two tracing stacks (OpenTelemetry and legacy OpenTracing/Brave/Jaeger), module dependency graph, design decisions and directory layout.
order: 10
sources:
  - settings.gradle
  - gradle/libs.versions.toml
  - tracing-opentelemetry/build.gradle
  - tracing-opentracing/build.gradle
  - tracing-brave/build.gradle
  - tracing-jaeger/build.gradle
  - tracing-zipkin-http-client/build.gradle
  - tracing-opentelemetry-zipkin-exporter/build.gradle
  - tracing-bom/build.gradle
---

# Architecture

## What kind of system this is

`micronaut-tracing` is a **multi-module Java library** (Gradle build, root project `tracing-parent`, see `settings.gradle`). It is not a service: nothing here runs on its own. Each module is published to Maven Central under the group `io.micronaut.tracing` (`gradle.properties`) and is pulled into a Micronaut application as a dependency. When the application starts, Micronaut's dependency-injection container finds the module's beans and conditionally activates them. They create tracers, register HTTP filters, wrap JDBC/R2DBC/Kafka clients and export spans.

The repository holds two independent tracing stacks:

- **OpenTelemetry stack** (current, actively developed): `tracing-opentelemetry` plus instrumentation modules for HTTP, gRPC, JDBC, R2DBC, Kafka and Oracle UCP, and a Zipkin exporter.
- **OpenTracing stack** (legacy): `tracing-opentracing` with the Jaeger (`tracing-jaeger`) and Brave/Zipkin (`tracing-brave`, `tracing-brave-http`) back ends.

Both stacks share the annotations in `tracing-annotation` (`@NewSpan`, `@ContinueSpan`, `@SpanTag`) and the Zipkin HTTP sender in `tracing-zipkin-http-client`.

## Context view

```mermaid
flowchart LR
    dev["Application developer"]
    subgraph app["Micronaut application (JVM)"]
        mt["micronaut-tracing modules"]
        mn["Micronaut core / http / kafka / grpc / data / sql / r2dbc"]
    end
    otelsdk["OpenTelemetry Java SDK + autoconfigure"]
    zipkin["Zipkin server<br/>POST /api/v2/spans"]
    otlp["OTLP / other exporters<br/>(configured via otel.* properties)"]
    jaeger["Jaeger agent / collector"]
    aws["AWS SDK v2 clients / X-Ray"]
    peers["Other services<br/>(trace context in HTTP, gRPC, Kafka headers)"]

    dev -->|"adds dependency, annotates methods,<br/>sets configuration"| app
    mt -->|"hooks into filters, AOP,<br/>bean-created events"| mn
    mt -->|"builds SDK"| otelsdk
    otelsdk -->|"exports spans"| otlp
    mt -->|"HTTP sender"| zipkin
    mt -->|"jaeger-thrift"| jaeger
    mt -->|"execution interceptor, X-Ray ID generator"| aws
    app <-->|"propagated trace headers"| peers
```

Exporters other than Zipkin (OTLP, GCP and so on) are not implemented in this repository. They come from the OpenTelemetry SDK autoconfiguration, which `DefaultOpenTelemetryFactory` feeds with the application's `otel.*` properties (`tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/DefaultOpenTelemetryFactory.java`).

## Module (container) view

```mermaid
flowchart TD
    ann["tracing-annotation<br/>NewSpan, ContinueSpan, SpanTag"]
    core["tracing-core<br/>TracingExclusionsConfiguration"]
    zhc["tracing-zipkin-http-client<br/>HttpClientSender"]

    subgraph otel["OpenTelemetry stack"]
        otann["tracing-opentelemetry-annotation<br/>WithSpan / SpanAttribute mapping"]
        ot["tracing-opentelemetry<br/>SDK factory, interceptors"]
        othttp["tracing-opentelemetry-http"]
        otgrpc["tracing-opentelemetry-grpc"]
        otjdbc["tracing-opentelemetry-jdbc"]
        otr2["tracing-opentelemetry-r2dbc"]
        otucp["tracing-opentelemetry-ucp"]
        otkafka["tracing-opentelemetry-kafka"]
        otzip["tracing-opentelemetry-zipkin-exporter"]
    end

    subgraph legacy["OpenTracing stack (legacy)"]
        otr["tracing-opentracing"]
        jae["tracing-jaeger"]
        brave["tracing-brave"]
        bravehttp["tracing-brave-http"]
    end

    otann --> ann
    ot --> ann
    ot --> otann
    othttp --> ot
    otgrpc --> ot
    otjdbc --> ot
    otr2 --> ot
    otucp --> ot
    otkafka --> ot
    otzip --> ot
    otzip --> zhc
    core --> ann
    otr --> core
    jae --> otr
    brave --> otr
    brave --> zhc
    bravehttp --> brave
```

Edges are `api` dependencies taken from each module's `build.gradle`. `tracing-bom` (not drawn) is a Maven BOM that lists every published module except `kotlin-tests` (`tracing-bom/build.gradle`).

| Module | Artifact | Role | Page |
|---|---|---|---|
| `tracing-annotation` | `micronaut-tracing-annotation` | Shared AOP binding annotations | [OpenTelemetry core](components/opentelemetry-core.md) |
| `tracing-core` | `micronaut-tracing-core` | `tracing.exclusions` config for OpenTracing filters | [OpenTracing stack](components/opentracing-stack.md) |
| `tracing-zipkin-http-client` | `micronaut-tracing-zipkin-http-client` | Zipkin `Sender` built on the Micronaut `HttpClient` | [OpenTracing stack](components/opentracing-stack.md) |
| `tracing-opentelemetry` | `micronaut-tracing-opentelemetry` | `OpenTelemetry` bean, `Tracer`, `@NewSpan`/`@ContinueSpan` interceptors, X-Ray, Logback appender | [OpenTelemetry core](components/opentelemetry-core.md) |
| `tracing-opentelemetry-annotation` | `micronaut-tracing-opentelemetry-annotation` | Compile-time mapping of `@WithSpan`/`@SpanAttribute` | [OpenTelemetry core](components/opentelemetry-core.md) |
| `tracing-opentelemetry-http` | `micronaut-tracing-opentelemetry-http` | Server and client HTTP filters | [OpenTelemetry instrumentation](components/opentelemetry-instrumentation.md) |
| `tracing-opentelemetry-grpc` | `micronaut-tracing-opentelemetry-grpc` | gRPC client/server interceptors | [OpenTelemetry instrumentation](components/opentelemetry-instrumentation.md) |
| `tracing-opentelemetry-jdbc` | `micronaut-tracing-opentelemetry-jdbc` | Wraps `DataSource` beans | [OpenTelemetry instrumentation](components/opentelemetry-instrumentation.md) |
| `tracing-opentelemetry-r2dbc` | `micronaut-tracing-opentelemetry-r2dbc` | Replaces R2DBC `ConnectionFactory` beans | [OpenTelemetry instrumentation](components/opentelemetry-instrumentation.md) |
| `tracing-opentelemetry-ucp` | `micronaut-tracing-opentelemetry-ucp` | Oracle UCP pool metrics | [OpenTelemetry instrumentation](components/opentelemetry-instrumentation.md) |
| `tracing-opentelemetry-kafka` | `micronaut-tracing-opentelemetry-kafka` | Kafka producer/consumer tracing | [Kafka instrumentation](components/opentelemetry-kafka.md) |
| `tracing-opentelemetry-zipkin-exporter` | `micronaut-tracing-opentelemetry-zipkin-exporter` | `BatchSpanProcessor` + `ZipkinSpanExporter` over `HttpClientSender` | [OpenTelemetry core](components/opentelemetry-core.md) |
| `tracing-opentracing` | `micronaut-tracing-opentracing` | OpenTracing filters and interceptors, no-op default tracer | [OpenTracing stack](components/opentracing-stack.md) |
| `tracing-jaeger` | `micronaut-tracing-jaeger` | Jaeger tracer | [OpenTracing stack](components/opentracing-stack.md) |
| `tracing-brave` | `micronaut-tracing-brave` | Brave `Tracing` + `BraveTracer` | [OpenTracing stack](components/opentracing-stack.md) |
| `tracing-brave-http` | `micronaut-tracing-brave-http` | Brave HTTP filters replacing the OpenTracing ones | [OpenTracing stack](components/opentracing-stack.md) |
| `tracing-bom` | `micronaut-tracing-bom` | BOM | [Development](development.md) |

The artifact names follow from `useStandardizedProjectNames = true` in `settings.gradle`. The projects are referenced internally as `projects.micronautTracingXxx`, which gives `micronaut-tracing-xxx`.

## Key design decisions

### Activation by classpath and configuration, not code

Every feature is a Micronaut bean guarded by `@Requires`. You opt in by adding a module to the classpath. You opt out with a property such as `micronaut.otel.enabled=false`, `otel.instrumentation.jdbc.enabled=false` or `otel.instrumentation.kafka.wrapper=false`. Package-level `@Requires` in `package-info.java` files switch off whole packages, for example `tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/package-info.java:22`. The legacy back ends work the other way round: Jaeger and Brave stay off until `tracing.jaeger.enabled=true` or `tracing.zipkin.enabled=true` is set (`tracing-jaeger/src/main/java/io/micronaut/tracing/jaeger/package-info.java:24`, `tracing-brave/src/main/java/io/micronaut/tracing/brave/BraveTracerConfiguration.java:43`). See [Configuration](configuration.md).

### Delegate semantics to upstream instrumentation libraries

The OpenTelemetry modules build `Instrumenter` objects from `opentelemetry-instrumentation-api` and plug in Micronaut-specific getters (`MicronautHttpServerAttributesGetter`, `HttpRequestGetter` and so on). They reuse the upstream JDBC, R2DBC, gRPC, UCP, AWS SDK and Kafka-common instrumentation instead of writing their own. Semantic conventions, span names and metrics therefore match the OpenTelemetry Java agent.

### Context propagation through Micronaut `PropagatedContext`

Micronaut is reactive, so a thread-local "current span" is not enough on its own. Each stack defines a `ThreadPropagatedContextElement`: `OpenTelemetryPropagationContext`, `OpenTracingPropagationContext` or `BravePropagationContext`. Filters and interceptors add it to `PropagatedContext` and write it into the Reactor context with `ReactorPropagation.addPropagatedContext`. Micronaut can then restore the trace context on whichever thread continues the work. See [Flows](flows.md).

### Do not fight an existing global SDK

`DefaultOpenTelemetryFactory` returns `GlobalOpenTelemetry.get()` if a non-noop global instance already exists, for example when the OpenTelemetry Java agent is attached. It only registers its own SDK as global when `otel.register.global=true`. Exporters default to `none`, so adding the library sends nothing anywhere until you configure an exporter.

### Legacy stack is kept, but frozen

The OpenTracing APIs are end-of-life upstream, and `HttpClientSender` is `@Deprecated(since = "7.0.0")`. The Jaeger module pins patched versions of transitive `libthrift`, `httpclient5`, `gson` and `okio` to clear vulnerability advisories (`tracing-jaeger/build.gradle`). No new features were found in the legacy modules.

## Directory layout

| Path | What it contains |
|---|---|
| `tracing-*/src/main/java/io/micronaut/tracing/...` | Production code, one Gradle module per directory |
| `tracing-*/src/main/resources/META-INF/services/` | `AnnotationMapper` / `AnnotationTransformer` service registrations (only `tracing-opentelemetry-annotation`) |
| `tracing-*/src/main/resources/META-INF/native-image/` | GraalVM native-image properties (`tracing-brave`, `tracing-brave-http`, `tracing-zipkin-http-client`) |
| `tracing-*/src/test/` | Spock/JUnit tests for each module |
| `test-suite-java`, `test-suite-kotlin`, `test-suite-groovy`, `test-suite-python` | Documentation snippets compiled and tested in four languages |
| `tests/kotlin-tests` | Kotlin coroutine tests |
| `src/main/docs/guide/` | Asciidoc user guide (`toc.yml`) |
| `buildSrc/` | Convention plugins `io.micronaut.build.internal.tracing-*` |
| `gradle/libs.versions.toml` | Version catalog (OpenTelemetry, Brave, Zipkin, Jaeger, gRPC and so on) |
| `config/` | Checkstyle, Spotless license header, accepted API changes |
| `.github/workflows/` | CI, release and publishing pipelines |
