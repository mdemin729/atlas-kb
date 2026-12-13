---
title: Observation modules
summary: The micrometer-observation, -observation-http and -observation-datasource modules, which instrument @Observed methods, HTTP requests and JDBC calls through Micrometer's Observation API.
order: 40
sources:
  - micrometer-observation/build.gradle
  - micrometer-observation/src/main/java/io/micronaut/micrometer/observation/ObservationProperties.java
  - micrometer-observation-http/src/main/java/io/micronaut/micrometer/observation/http/server/ObservationServerFilter.java
  - micrometer-observation-datasource/src/main/java/io/micronaut/micrometer/observation/datasource/DataSourceBeanCreatedEventListener.java
  - micrometer-annotation/src/main/java/io/micronaut/micrometer/annotation/processing/ObservedAnnotationMapper.java
---

# Observation modules

These modules use `io.micrometer.observation.ObservationRegistry` (Micrometer Observation / Tracing) rather than the Meter API. They are packaged under `io.micronaut.micrometer.observation`.

## micrometer-observation

- `ObservedInterceptor` and `DefaultObservedFactory` implement `@Observed` around advice. `ObservedAnnotationMapper` (in `micrometer-annotation`) adds the `InterceptorBinding` at compile time.
- `ObservationHandlerGrouping` / `ObservationHandlerGroupingClass` group `ObservationHandler`s (for example tracing handlers).
- `ObservationPropagationContext` carries the current `Observation` in Micronaut's `PropagatedContext`; `ContextRegistryConfigurer` and `ObservedReactorPropagation` bridge it to Reactor context.
- `ObservationProperties` (`@ConfigurationProperties("micrometer.observations")`) has `commonKeyValue` (a map added to every observation).
- Dependencies: `api micrometer-annotation`, `implementation io.micrometer:micrometer-observation`, Reactor; `micrometer-tracing` is `compileOnly`.

## micrometer-observation-http

`ObservationServerFilter` (`@ServerFilter`) and `ObservationClientFilter` start an `Observation` on request (stored under request attribute `micrometer.observation`), add an `ObservationPropagationContext` to the mutable propagated context, and stop it in the `@ResponseFilter`, recording `EXCEPTION` attributes as errors. Conventions (`DefaultServerRequestObservationConvention`, `DefaultClientRequestObservationConvention`) can be replaced by supplying your own beans of the `*ObservationConvention` types.

Properties: `micrometer.observation.http.server.enabled` (default true), `micrometer.observation.http.server.path` / `.client.path` (default `/**`), and exclusions under `micrometer.observation.http` (`ObservationHttpExclusionsConfiguration`).

## micrometer-observation-datasource

`DataSourceBeanCreatedEventListener` is a `BeanCreatedEventListener<DataSource>` that, when `ObservationDataSourceConfig` is enabled (prefix `micrometer.observation.datasource`) and an `ObservationRegistry` exists, wraps each `DataSource` with `net.ttddyy.dsproxy.support.ProxyDataSourceBuilder` plus a `DataSourceObservationListener` from `net.ttddyy.observation:datasource-micrometer`. Options include proxying result sets and generated keys. Wrapping happens per bean creation, named after the bean identifier.
