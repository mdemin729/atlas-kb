---
title: reactor module
summary: Core micronaut-reactor module - Reactor type converters, the reactor.* configuration, and the two context-propagation instrumentation beans.
order: 30
sources:
  - reactor/build.gradle
  - reactor/src/main/java/io/micronaut/reactor/instrument/ReactorInstrumentation.java
  - reactor/src/main/java/io/micronaut/reactor/instrument/ReactorAutomaticContextPropagation.java
  - reactor/src/main/java/io/micronaut/reactor/config/ReactorConfiguration.java
  - reactor/src/main/java/io/micronaut/reactor/convert/ReactorConverterRegistrar.java
  - reactor/src/main/java/io/micronaut/reactor/convert/ReactorToRxJava3ConverterRegistrar.java
---
# reactor module

Gradle project `reactor`, published as `io.micronaut.reactor:micronaut-reactor`. It exposes `io.projectreactor:reactor-core` as an `api` dependency and imports the Reactor BOM (`reactor/build.gradle`). Micrometer context-propagation, RxJava 3 and Micronaut Tracing (Brave) are `compileOnly`, so they are optional at runtime.

## Type converters

- `ReactorConverterRegistrar` (`reactor/src/main/java/io/micronaut/reactor/convert/ReactorConverterRegistrar.java`) is a `TypeConverterRegistrar` annotated `@TypeHint({Flux.class, Mono.class})`. It registers `Publisher→Flux`, `Publisher→Mono`, `Object→Flux` (`Flux.just`) and `Object→Mono` (`Mono.just`). It is a plain class, not a `@Singleton`. It is registered through the Java service loader in `reactor/src/main/resources/META-INF/services/io.micronaut.core.convert.TypeConverterRegistrar`.
- `ReactorToRxJava3ConverterRegistrar` is a `@Singleton` gated by `@Requires(classes = {Maybe, Flowable})`. It adds `Mono→Maybe`, using `Flowable.fromPublisher(..).firstElement()`.

## Configuration

`ReactorConfiguration` is a record bound to the prefix `reactor`. Both properties are nullable `Boolean`s:

| Property | Default with automatic propagation bean | Default with `ReactorInstrumentation` |
|---|---|---|
| `reactor.enable-automatic-context-propagation` | `true` | not used |
| `reactor.enable-schedule-hook-context-propagation` | `false` | `true` |

## Context propagation

Both beans are `@Context`, so they start eagerly. They hook Reactor in `@PostConstruct` and unhook in `@PreDestroy`.

- `ReactorInstrumentation` requires `Schedulers.Factory` and `PropagatedContext` on the classpath. It calls `Schedulers.onScheduleHook("MICRONAUT_CONTEXT_PROPAGATION", PropagatedContext::wrapCurrent)`. That captures the Micronaut `PropagatedContext` when a task is scheduled.
- `ReactorAutomaticContextPropagation` is `@Replaces(ReactorInstrumentation.class)` and requires `Schedulers`, `ContextRegistry` (Micrometer) and `PropagatedContext`. The schedule hook is off by default. When automatic propagation is on, it calls `Hooks.enableAutomaticContextPropagation()` and registers a `ThreadLocalAccessor<PropagatedContext>` in `ContextRegistry`. That accessor is keyed by `ReactorPropagation.PROPAGATED_CONTEXT_REACTOR_CONTEXT_VIEW_KEY`. Its `setValue` pushes a `PropagatedContext.Scope` onto a per-thread `ArrayDeque`, and `restore` pops and closes it.

In practice, add `io.micrometer:context-propagation` to the application to get the second, automatic mode (`src/main/docs/guide/contextPropagation.adoc`). Without it, only the schedule-hook mode is active.

The `tests/simple-propagation` and `tests/micrometer-propagation` projects exercise both modes with a tracing interceptor.
