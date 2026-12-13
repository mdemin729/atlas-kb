---
title: Runtime flows
summary: Sequence diagrams for application startup wiring of the composite registry, a measured HTTP request, a @Timed method call, a Prometheus scrape, and an observed HTTP request with tracing.
order: 70
sources:
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/micrometer/MeterRegistryFactory.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/aggregator/CompositeMeterRegistryConfigurer.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/datasource/DataSourcePoolMetricsBinderFactory.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/web/ServerMetricsFilter.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/micrometer/intercept/TimedInterceptor.java
  - micrometer-registry-prometheus/src/main/java/io/micronaut/configuration/metrics/micrometer/prometheus/management/PrometheusEndpoint.java
  - micrometer-observation-http/src/main/java/io/micronaut/micrometer/observation/http/server/ObservationServerFilter.java
  - micrometer-observation/src/main/java/io/micronaut/micrometer/observation/DefaultObservedFactory.java
---

# Runtime flows

All flows run inside the host Micronaut application; this library has no process of its own.

## 1. Startup: building the composite registry

```mermaid
sequenceDiagram
    participant ctx as Micronaut BeanContext
    participant reg as Registry module factory
    participant mrf as MeterRegistryFactory
    participant cfg as CompositeMeterRegistryConfigurer
    participant ds as DataSourcePoolMetricsBinderFactory
    ctx->>mrf: resolve primary CompositeMeterRegistry
    mrf->>ctx: request List of MeterRegistry
    ctx->>reg: create e.g. DatadogMeterRegistry from ExportConfigurationProperties
    reg-->>mrf: backend registries or empty list
    Note over mrf: empty list gets a SimpleMeterRegistry
    mrf->>ctx: request MeterRegistryConfigurer beans
    ctx->>cfg: create with all MeterBinder and MeterFilter beans
    loop each backend registry
        mrf->>mrf: composite.add(registry)
        mrf->>cfg: configure(composite) adds filters then binders
        mrf->>mrf: apply configurers matching registry type such as CommonTagsConfigurer
    end
    Note over ds: JDBC pool binders bound during this phase only queue work
    ctx->>ds: StartupEvent
    ds->>ctx: getBeansOfType MeterRegistry
    ds->>ds: run queued pool bindings
```

The composite becomes the `@Primary` `MeterRegistry`. Binders that are bean-creation listeners (executor, JCache, Netty) instrument their targets whenever those beans are created, fetching the registry through a `BeanProvider`. JDBC pool metrics and Netty event loop gauges defer their binding to `StartupEvent` so that registry creation, which may itself create HTTP clients and event loops, finishes first ([Binders](components/binders.md#deferred-binding-to-avoid-startup-deadlocks)).

## 2. HTTP server request measured by ServerMetricsFilter

```mermaid
sequenceDiagram
    participant client as HTTP client
    participant netty as Micronaut HTTP server
    participant f as ServerMetricsFilter
    participant ctl as Controller
    participant h as WebMetricsHelper
    participant mr as CompositeMeterRegistry
    client->>netty: GET /books/42
    netty->>f: onRequest stores START_ATTRIBUTE nanoTime
    netty->>ctl: route /books/{id}
    ctl-->>netty: response 200
    netty->>f: onResponse
    f->>h: new helper with path /books/{id}, method, start
    h->>mr: timer http.server.requests tags method status uri exception
    netty-->>client: 200
```

This filter is only present when `micrometer-observation-http` is absent (or its server filter is explicitly disabled). The `uri` tag uses the route template, keeping cardinality bounded.

## 3. @Timed method invocation

```mermaid
sequenceDiagram
    participant caller as Caller
    participant proxy as AOP proxy
    participant ti as TimedInterceptor
    participant bean as Target bean
    participant mr as CompositeMeterRegistry
    caller->>proxy: findBook(id)
    proxy->>ti: intercept(context)
    ti->>ti: read TimedSet and evaluate MetricOptions condition
    ti->>mr: Timer.start per Timed annotation
    ti->>bean: proceed
    alt synchronous result
        bean-->>ti: value or exception
        ti->>mr: stop samples in finally with exception tag
    else reactive or CompletionStage
        bean-->>ti: Publisher or CompletionStage
        ti-->>caller: wrapped result
        Note over ti,mr: samples stopped on success, error or completion
    end
```

The proxy exists only because `micrometer-annotation` mapped `@Timed` to an interceptor binding at compile time.

## 4. Prometheus scrape

```mermaid
sequenceDiagram
    participant prom as Prometheus server
    participant mgmt as Micronaut management
    participant ep as PrometheusEndpoint
    participant pr as PrometheusMeterRegistry
    prom->>mgmt: GET /prometheus
    mgmt->>ep: scrapeStream on BLOCKING executor
    ep->>ep: allocate buffer sized from last scrape
    ep->>pr: scrape(buffer)
    pr-->>ep: text exposition written
    ep-->>mgmt: InputStream over buffer
    mgmt-->>prom: 200 text/plain version 0.0.4
```

The endpoint reads the Prometheus registry directly, not the composite; because the Prometheus registry is a child of the composite, it sees every meter.

## 5. Observed HTTP request with tracing

```mermaid
sequenceDiagram
    participant client as HTTP client
    participant sf as ObservationServerFilter
    participant obsreg as ObservationRegistry
    participant th as Tracing handler group
    participant mh as Meter handler group
    participant ctl as Controller
    client->>sf: request
    sf->>sf: skip if path matches exclusions
    sf->>obsreg: start HTTP_SERVER_REQUESTS observation
    obsreg->>th: onStart first matching handler e.g. PropagatingReceiver
    obsreg->>mh: onStart TracingAwareMeterObservationHandler
    sf->>sf: store attribute micrometer.observation and add ObservationPropagationContext
    sf->>ctl: proceed with observation in scope
    ctl-->>sf: response
    sf->>obsreg: set response, record exception, stop
    obsreg->>th: onStop finishes span
    obsreg->>mh: onStop records http.server.requests timer
```

Tracing handlers are present only when the application provides `Tracer` and `Propagator` beans; without a tracer the meter group contains `DefaultMeterObservationHandler` alone.
