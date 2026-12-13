---
title: OpenTelemetry instrumentation modules
summary: HTTP server/client filters, gRPC interceptors, JDBC DataSource wrapping, R2DBC ConnectionFactory replacement and Oracle UCP pool metrics - how each module hooks into Micronaut and when it activates.
order: 40
sources:
  - tracing-opentelemetry-http/src/main/java/io/micronaut/tracing/opentelemetry/instrument/http/server/OpenTelemetryServerFilter.java
  - tracing-opentelemetry-http/src/main/java/io/micronaut/tracing/opentelemetry/instrument/http/client/OpenTelemetryClientFilter.java
  - tracing-opentelemetry-http/src/main/java/io/micronaut/tracing/opentelemetry/instrument/http/server/MicronautHttpServerTelemetryFactory.java
  - tracing-opentelemetry-http/src/main/java/io/micronaut/tracing/opentelemetry/instrument/http/client/MicronautHttpClientTelemetryFactory.java
  - tracing-opentelemetry-grpc/src/main/java/io/micronaut/tracing/opentelemetry/instrument/grpc/GrpcServerTracingInterceptorFactory.java
  - tracing-opentelemetry-jdbc/src/main/java/io/micronaut/tracing/opentelemetry/instrument/jdbc/DataSourceBeanCreatedEventListener.java
  - tracing-opentelemetry-r2dbc/src/main/java/io/micronaut/tracing/opentelemetry/instrument/r2dbc/R2dbcConnectionFactoryFactory.java
  - tracing-opentelemetry-ucp/src/main/java/io/micronaut/tracing/opentelemetry/instrument/ucp/ManagedUniversalConnectionPoolMetricsBinder.java
---

# OpenTelemetry instrumentation modules

Each module on this page depends on `tracing-opentelemetry` ([OpenTelemetry core](opentelemetry-core.md)) and injects its `OpenTelemetry` bean. Kafka has its own page: [Kafka instrumentation](opentelemetry-kafka.md).

| Module | Hook into Micronaut | Upstream library used | Switch |
|---|---|---|---|
| `tracing-opentelemetry-http` | `HttpServerFilter` + `HttpClientFilter` | `opentelemetry-instrumentation-api` (HTTP semconv) | `otel.exclusions`, `tracing.http.server.path`, `tracing.http.client.path` |
| `tracing-opentelemetry-grpc` | `ServerInterceptor` / `ClientInterceptor` beans | `io.opentelemetry.instrumentation:opentelemetry-grpc-1.6` | needs `GrpcTelemetry` on classpath and an `OpenTelemetry` bean |
| `tracing-opentelemetry-jdbc` | `BeanCreatedEventListener<DataSource>` | `io.opentelemetry.instrumentation:opentelemetry-jdbc` | `otel.instrumentation.jdbc.enabled` |
| `tracing-opentelemetry-r2dbc` | replaces `ConnectionFactory` beans | `io.opentelemetry.instrumentation:opentelemetry-r2dbc-1.0` | `otel.instrumentation.r2dbc.enabled` |
| `tracing-opentelemetry-ucp` | `@Context` binder + bean listener for `UniversalConnectionPool` | `io.opentelemetry.instrumentation:opentelemetry-oracle-ucp-11.2` | `otel.instrumentation.ucp.enabled` |

## HTTP server and client (`tracing-opentelemetry-http`)

### Instrumenters

Two `@Prototype` factories build `Instrumenter` objects from the upstream HTTP semantic-convention helpers:

| Bean name | Instrumentation name | Factory | Built with |
|---|---|---|---|
| `micronautHttpServerTelemetryInstrumenter` | `io.micronaut.http.server` | `MicronautHttpServerTelemetryFactory` | `HttpSpanNameExtractor`, `HttpSpanStatusExtractor`, `HttpServerMetrics`, `HttpServerRoute` context customizer, `buildServerInstrumenter(HttpRequestGetter)` (extracts propagation headers) |
| `micronautHttpClientTelemetryInstrumenter` | `io.micronaut.http.client` | `MicronautHttpClientTelemetryFactory` | `HttpSpanNameExtractor`, `HttpSpanStatusExtractor`, `HttpClientMetrics`, `HttpClientServicePeerAttributesExtractor`, `buildClientInstrumenter(HttpRequestSetter)` (injects propagation headers) |

Extra attribute extractors can be contributed as beans qualified with `@MicronautHttpServerTelemetryFactory.Server` or the client equivalent `@Client`. The factories collect every qualified `AttributesExtractor` bean. The built-in extractors capture the request/response headers listed in `otel.http.server.request-headers` / `response-headers` and `otel.http.client.request-headers` / `response-headers` (`OpenTelemetryHttpServerConfig`, `OpenTelemetryHttpClientConfig`).

### `OpenTelemetryServerFilter`

`tracing-opentelemetry-http/src/main/java/io/micronaut/tracing/opentelemetry/instrument/http/server/OpenTelemetryServerFilter.java`

- The filter is mapped to `${tracing.http.server.path:/**}` and ordered at `ServerFilterPhase.TRACING`. It is active only when a `Tracer` bean exists.
- Paths matching any `otel.exclusions` regex are skipped.
- A request attribute (`...-applied`) makes sure the filter runs only once per request. The exception is an error re-dispatch: after an error the filter sets `...-continue`, which lets the error route be traced too.
- The filter starts a server span from the incoming headers and adds `OpenTelemetryPropagationContext` to `PropagatedContext`. It writes that into the Reactor context, so controllers and downstream clients see the span.
- The span is closed in one of three ways:
  - **Error.** If the response carries an `HttpAttributes.EXCEPTION`, or the status is 400 or above, the span gets `StatusCode.ERROR`, records the exception if there is one, and ends.
  - **Success.** Otherwise the span ends normally.
  - **Reactive error.** A reactive `doOnError` also ends the span with an error.

### `OpenTelemetryClientFilter`

`tracing-opentelemetry-http/src/main/java/io/micronaut/tracing/opentelemetry/instrument/http/client/OpenTelemetryClientFilter.java`

- The filter is mapped to `${tracing.http.client.path:/**}` and honours `otel.exclusions`.
- It starts a client span as a child of `Context.current()`, and the instrumenter injects trace headers into the outgoing `MutableHttpRequest`. If the instrumenter returns `null`, the request proceeds untraced ("fail open").
- If the request came from a declarative `@Client` method annotated `@ContinueSpan`, the filter reads the `MethodInvocationContext` from `HttpAttributes.INVOCATION_CONTEXT` and tags `@SpanTag` arguments on the client span.
- On error it records the exception and sets `ERROR`. It also tries to recover the `HttpResponse` from an `HttpResponseProvider` exception so that status attributes are filled.

## gRPC (`tracing-opentelemetry-grpc`)

`GrpcServerTracingInterceptorFactory` produces a `io.grpc.ServerInterceptor` (`GrpcTelemetry.create(openTelemetry).createServerInterceptor()`). `GrpcClientTracingInterceptorFactory` produces a `io.grpc.ClientInterceptor`. Both are plain singleton beans. Micronaut gRPC (`micronaut-grpc-server-runtime` / `micronaut-grpc-client-runtime`, `compileOnly` here) registers interceptor beans with servers and channels. That wiring lives in Micronaut gRPC, not in this repository. The package requires `GrpcTelemetry` on the classpath and an `OpenTelemetry` bean (`instrument/grpc/package-info.java`).

## JDBC (`tracing-opentelemetry-jdbc`)

- `JdbcTelemetryConfiguration` (`otel.instrumentation.jdbc.*`) holds a `JdbcTelemetryBuilder` exposed through `@ConfigurationBuilder(prefixes = "set")`, so any `setXxx` option of the upstream builder can be set as configuration. It also has a convenience property, `statement-sanitization-enabled`, which calls `setQuerySanitizationEnabled`.
- `DataSourceBeanCreatedEventListener` wraps **every** `javax.sql.DataSource` bean with `JdbcTelemetry.wrap(...)` when the bean is created. It runs at order `HIGHEST_PRECEDENCE + 100`.
- The package requires `micronaut-jdbc`'s `DataSourceResolver` on the classpath and `otel.instrumentation.jdbc.enabled` not equal to `false`.

## R2DBC (`tracing-opentelemetry-r2dbc`)

`R2dbcConnectionFactoryFactory` creates one `ConnectionFactory` per `ConnectionFactoryOptions` bean (`@EachBean`, eagerly with `@Context`). It `@Replaces` the factory method in `io.micronaut.r2dbc.R2dbcConnectionFactoryBean` and returns `R2dbcTelemetry.wrapConnectionFactory(ConnectionFactories.get(options), options)`. Options of the upstream `R2dbcTelemetryBuilder` can be set under `otel.instrumentation.r2dbc.*`. The module has binary-compatibility checks disabled (`tracing-opentelemetry-r2dbc/build.gradle`).

## Oracle UCP (`tracing-opentelemetry-ucp`)

This module produces **metrics**, not spans. It registers Oracle UCP pools with `OracleUcpTelemetry.registerMetrics`, and it was added in 8.0.0.

```mermaid
flowchart LR
    binder["ManagedUniversalConnectionPoolMetricsBinder<br/>(@Context, startup)"] -->|"DataSource to PoolDataSource<br/>to pool by name"| reg["UniversalConnectionPoolMetricsRegistry<br/>(ref-counted)"]
    listener["UniversalConnectionPoolBeanEventListener<br/>(bean created / destroyed)"] --> reg
    reg -->|"registerMetrics / unregisterMetrics"| ucp["OracleUcpTelemetry"]
```

- `ManagedUniversalConnectionPoolMetricsBinder` runs at startup. It resolves each `DataSource` bean through `DataSourceResolver`, unwraps it to `oracle.ucp.jdbc.PoolDataSource`, looks the pool up by name in `UniversalConnectionPoolManager` and registers it. Failures raise `ConfigurationException`.
- `UniversalConnectionPoolBeanEventListener` covers pools that exist directly as `UniversalConnectionPool` beans.
- `UniversalConnectionPoolMetricsRegistry` keeps an identity map with reference counts, so a pool reached through both paths is registered once and unregistered only when the last reference is released.
- The package requires `OracleUcpConfiguration` (from `micronaut-jdbc-ucp`) on the classpath.
