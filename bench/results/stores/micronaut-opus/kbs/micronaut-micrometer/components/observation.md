---
title: Observation modules and annotation processing
summary: How micrometer-observation, micrometer-observation-http, micrometer-observation-datasource and micrometer-annotation wire the Micrometer Observation API, @Observed, HTTP filters, JDBC proxying and tracing handlers.
order: 60
sources:
  - micrometer-annotation/src/main/java/io/micronaut/micrometer/annotation/processing/TimedSetAnnotationMapper.java
  - micrometer-annotation/src/main/java/io/micronaut/micrometer/annotation/processing/CountedAnnotationMapper.java
  - micrometer-annotation/src/main/java/io/micronaut/micrometer/annotation/processing/ObservedAnnotationMapper.java
  - micrometer-annotation/src/main/resources/META-INF/services/io.micronaut.inject.annotation.AnnotationMapper
  - micrometer-observation/build.gradle
  - micrometer-observation/src/main/java/io/micronaut/micrometer/observation/DefaultObservedFactory.java
  - micrometer-observation/src/main/java/io/micronaut/micrometer/observation/ObservationHandlerGrouping.java
  - micrometer-observation/src/main/java/io/micronaut/micrometer/observation/ObservationProperties.java
  - micrometer-observation/src/main/java/io/micronaut/micrometer/observation/ObservationPropagationContext.java
  - micrometer-observation/src/main/java/io/micronaut/micrometer/observation/ContextRegistryConfigurer.java
  - micrometer-observation/src/main/java/io/micronaut/micrometer/observation/interceptor/ObservedInterceptor.java
  - micrometer-observation/src/main/java/io/micronaut/micrometer/observation/utils/ObservedReactorPropagation.java
  - micrometer-observation-http/src/main/java/io/micronaut/micrometer/observation/http/server/ObservationServerFilter.java
  - micrometer-observation-http/src/main/java/io/micronaut/micrometer/observation/http/client/ObservationClientFilter.java
  - micrometer-observation-http/src/main/java/io/micronaut/micrometer/observation/http/ObservationHttpExclusionsConfiguration.java
  - micrometer-observation-http/src/main/java/io/micronaut/micrometer/observation/http/server/instrumentation/DefaultServerRequestObservationConvention.java
  - micrometer-observation-datasource/src/main/java/io/micronaut/micrometer/observation/datasource/DataSourceBeanCreatedEventListener.java
  - micrometer-observation-datasource/src/main/java/io/micronaut/micrometer/observation/datasource/ObservationDataSourceConfig.java
  - micrometer-observation-datasource/src/main/java/io/micronaut/micrometer/observation/datasource/ObservationDataSourceFactory.java
  - micrometer-observation-datasource/src/main/java/io/micronaut/micrometer/observation/datasource/ProxyDataSourceResolver.java
---

# Observation modules and annotation processing

The Micrometer Observation API instruments code once and lets handlers turn each observation into metrics, traces, or both. Four modules integrate it with Micronaut. They live under the `io.micronaut.micrometer.*` packages, unlike the older `io.micronaut.configuration.metrics.*` packages in core.

```mermaid
flowchart TD
    ann["micrometer-annotation<br/>TimedSet / Counted / Observed mappers"]
    obs["micrometer-observation<br/>DefaultObservedFactory, ObservedInterceptor"]
    http["micrometer-observation-http<br/>ObservationServerFilter, ObservationClientFilter"]
    ds["micrometer-observation-datasource<br/>DataSourceBeanCreatedEventListener"]
    reg["ObservationRegistry bean"]
    meter["DefaultMeterObservationHandler<br/>(needs MeterRegistry)"]
    trace["Tracing handlers<br/>(need Tracer / Propagator from the app)"]
    dsm["net.ttddyy datasource-micrometer"]

    ann -->|"compile-time interceptor binding"| obs
    obs -->|"creates"| reg
    http -->|"start / stop observations"| reg
    ds -->|"DataSourceObservationListener"| reg
    ds -->|"proxy + handlers"| dsm
    reg -->|"grouped handlers"| meter
    reg -->|"grouped handlers"| trace
```

## micrometer-annotation

Artifact `micronaut-micrometer-annotation`; dependencies `micronaut-aop` (api) and `micronaut-core-processor` (compileOnly). It contains three `TypedAnnotationMapper`s registered in `micrometer-annotation/src/main/resources/META-INF/services/io.micronaut.inject.annotation.AnnotationMapper`:

| Mapper | Annotation | Adds |
|---|---|---|
| `TimedSetAnnotationMapper` | `io.micrometer.core.annotation.Timed` | `@InterceptorBinding(value = Timed.class, kind = AROUND)` |
| `CountedAnnotationMapper` | `io.micrometer.core.annotation.Counted` | `@InterceptorBinding(value = Counted.class, kind = AROUND)` |
| `ObservedAnnotationMapper` | `io.micrometer.observation.annotation.Observed` | `@InterceptorBinding(value = Observed.class, kind = AROUND)` |

Micrometer's annotations are not Micronaut AOP annotations, so these mappers run inside the Micronaut compile-time processing (the documentation test suites exercise it from Java, Groovy, Kotlin and Python; see `test-suite-python/build.gradle`) and make annotated beans get AOP proxies. **Applications must add this artifact to their annotation-processor configuration**; `micrometer-observation` also exposes it as an `api` dependency.

## micrometer-observation

Artifact `micronaut-micrometer-observation`. Depends on `io.micrometer:micrometer-observation`, Reactor and `micronaut-core-reactive`; `io.micrometer:micrometer-tracing` is `compileOnly`, so tracing support activates only if the application brings it.

### DefaultObservedFactory

`DefaultObservedFactory` (`micrometer-observation/src/main/java/io/micronaut/micrometer/observation/DefaultObservedFactory.java`) creates:

| Bean | Condition | Notes |
|---|---|---|
| `ObservationRegistry` | always | Built with `ObservationRegistry.create()`; applies every `ObservationHandler`, `ObservationPredicate`, `ObservationFilter`, `GlobalObservationConvention` bean |
| `DefaultTracingObservationHandler` | `Tracer` bean | order `LOWEST_PRECEDENCE - 1000` |
| `PropagatingSenderTracingObservationHandler` | `Tracer` + `Propagator` beans | order `2000` |
| `PropagatingReceiverTracingObservationHandler` | `Tracer` + `Propagator` beans | order `1000` |
| `DefaultMeterObservationHandler` | `MeterRegistry` bean and **no** `Tracer` | turns observations into timers / long task timers |
| `TracingAwareMeterObservationHandler` | `MeterRegistry` + `Tracer` | adds exemplar/trace awareness to meter handler |
| `ObservationFilter` `commonKeyValuesFilter` | always | adds `micrometer.observations.common-key-value.*` as low-cardinality key values (no-op if empty) |

### Handler grouping

`ObservationHandlerGrouping` groups handlers by category (`MeterObservationHandler` and `TracingObservationHandler`, each registered only if the class is on the classpath). Each non-empty group is registered as one `FirstMatchingCompositeObservationHandler`, so **only the first matching handler in each category handles a given observation** (hence the explicit `@Order` values above: receiver before sender before default tracing). Handlers in no category are registered individually.

### @Observed interceptor

`ObservedInterceptor` (`micrometer-observation/src/main/java/io/micronaut/micrometer/observation/interceptor/ObservedInterceptor.java`) is `@InterceptorBean(Observed.class)`, active when an `ObservationRegistry` bean exists. For each call it creates an observation named `@Observed.name` (default `method.observed`), contextual name `@Observed.contextualName` or `ClassName#method`, low-cardinality key values `class`, `method` and `lowCardinalityKeyValues`. It then:

- **synchronous** — runs the call inside `observation.scoped(...)` and stops it;
- **CompletionStage** — stops (and records errors) in `whenComplete`;
- **Publisher** — stops on the first `onNext`, on error, or on completion, guarded by an `AtomicBoolean` so it stops once.

Exceptions thrown synchronously are recorded with `observation.error(e)` before stopping.

### Context propagation

- `ObservationPropagationContext` is a Micronaut `ThreadPropagatedContextElement` that opens an `Observation.Scope` when the propagated context is applied to a thread and closes it afterwards. The HTTP filters add it to the `MutablePropagatedContext`, so the current observation follows the request across Micronaut's thread hops and Reactor operators.
- `ContextRegistryConfigurer` (a `@Context` bean) removes Micrometer's `ObservationThreadLocalAccessor` from the global `ContextRegistry` because Micronaut's propagated context replaces it.
- `ObservedReactorPropagation.currentObservation(ContextView)` (experimental) reads the observation from a Reactor context.

## micrometer-observation-http

Artifact `micronaut-micrometer-observation-http`; `micronaut-http-server-netty` is `compileOnly`.

| Filter | Annotation | Enable property (default true) | Observation |
|---|---|---|---|
| `ObservationServerFilter` | `@ServerFilter("${micrometer.observation.http.server.path:/**}")` | `micrometer.observation.http.server.enabled` | `ServerHttpObservationDocumentation.HTTP_SERVER_REQUESTS`, default name `http.server.requests` |
| `ObservationClientFilter` | `@ClientFilter("${micrometer.observation.http.client.path:/**}")` | `micrometer.observation.http.client.enabled` | `ClientHttpObservationDocumentation.HTTP_CLIENT_EXCHANGES`, default name `http.client.requests` |

Both filters: skip paths matching any regex in `micrometer.observation.http.exclusions` (`ObservationHttpExclusionsConfiguration`, full-match `Pattern`s); on request, start the observation, store it in request attribute `micrometer.observation`, and push an `ObservationPropagationContext`; on response, record any `HttpAttributes.EXCEPTION` on the response, attach the response to the context and stop.

Applications can supply a `ServerRequestObservationConvention` / `ClientRequestObservationConvention` bean to override naming and key values. The default server convention (`DefaultServerRequestObservationConvention`) produces low-cardinality `exception`, `method`, `status`, `uri` (route template, or `REDIRECTION` / `NOT_FOUND` / `UNKNOWN`) and high-cardinality `http.url`, with contextual name `http <method> <route>`.

Adding this module disables core's `ServerMetricsFilter` / `ClientMetricsFilter` unless the observation filters are explicitly disabled (see [Binders](binders.md#interaction-with-observation-http)).

## micrometer-observation-datasource

Artifact `micronaut-micrometer-observation-datasource`; exposes `net.ttddyy.observation:datasource-micrometer` as `api`; `micronaut-jdbc-hikari` is `compileOnly`. **Disabled by default**: everything requires `micrometer.observation.datasource.enabled=true` and an `ObservationRegistry` bean.

- `ObservationDataSourceConfig` (`@ConfigurationProperties("micrometer.observation.datasource")`) holds `enabled`, `proxy-result-set` (default true), `proxy-generated-keys` (default true), and a `@ConfigurationBuilder("listener")` over `DataSourceObservationListener` so its setters (e.g. which query parameters to include) are configurable.
- `DataSourceBeanCreatedEventListener` intercepts every `DataSource` bean creation and returns a `net.ttddyy.dsproxy` `ProxyDataSource` named after the bean, with the observation listener as both query and method listener. Its order is `HIGHEST_PRECEDENCE + 1` because micronaut-tracing registers a `HIGHEST_PRECEDENCE` DataSource listener.
- `ObservationDataSourceFactory` (requires a `Tracer` bean) registers `QueryTracingObservationHandler`, `ConnectionTracingObservationHandler`, `ResultSetTracingObservationHandler` and, when Hikari is present, `HikariJdbcObservationFilter`.
- `ProxyDataSourceResolver` implements micronaut-jdbc's `DataSourceResolver` to unwrap the proxy, so code that needs the real pool (for example pool metadata used by [JDBC pool metrics](binders.md#deferred-binding-to-avoid-startup-deadlocks)) still sees it.

An end-to-end test lives in `test-suite/test-observation-datasource`.
