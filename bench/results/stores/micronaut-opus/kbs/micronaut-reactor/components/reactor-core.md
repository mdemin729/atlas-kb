---
title: micronaut-reactor core module
summary: The reactor module - Publisher-to-Flux/Mono converters, Mono-to-RxJava3 Maybe converter, Reactor schedule hook and Micrometer automatic context propagation, and reactor.* config.
order: 30
sources:
  - reactor/build.gradle
  - reactor/src/main/java/io/micronaut/reactor/config/ReactorConfiguration.java
  - reactor/src/main/java/io/micronaut/reactor/convert/ReactorConverterRegistrar.java
  - reactor/src/main/java/io/micronaut/reactor/convert/ReactorToRxJava3ConverterRegistrar.java
  - reactor/src/main/java/io/micronaut/reactor/instrument/ReactorInstrumentation.java
  - reactor/src/main/java/io/micronaut/reactor/instrument/ReactorAutomaticContextPropagation.java
  - reactor/src/main/resources/META-INF/services/io.micronaut.core.convert.TypeConverterRegistrar
---

# micronaut-reactor core module

Gradle project `reactor`, published as `io.micronaut.reactor:micronaut-reactor`. It makes Reactor types first-class in a Micronaut application: the conversion service can produce `Flux`/`Mono`, and Micronaut's `PropagatedContext` survives thread hops inside Reactor pipelines.

The module has no public API intended for direct calls: every class except `ReactorConverterRegistrar` is annotated `@Internal`. Its value comes from what it registers.

## Contents

| Class | Kind | Activation | Responsibility |
|---|---|---|---|
| `io.micronaut.reactor.convert.ReactorConverterRegistrar` | `TypeConverterRegistrar` | Java `ServiceLoader` via `reactor/src/main/resources/META-INF/services/io.micronaut.core.convert.TypeConverterRegistrar` | Converters into Reactor types |
| `io.micronaut.reactor.convert.ReactorToRxJava3ConverterRegistrar` | `@Singleton` `TypeConverterRegistrar` | `@Requires(classes = {Maybe.class, Flowable.class})` | `Mono` → RxJava 3 `Maybe` |
| `io.micronaut.reactor.instrument.ReactorInstrumentation` | `@Context` bean | `@Requires(classes = {Schedulers.Factory.class, PropagatedContext.class})` | Installs `Schedulers.onScheduleHook` |
| `io.micronaut.reactor.instrument.ReactorAutomaticContextPropagation` | `@Context` bean, `@Replaces(ReactorInstrumentation.class)` | `@Requires(classes = {Schedulers.class, ContextRegistry.class, PropagatedContext.class})` | Reactor automatic context propagation through Micrometer |
| `io.micronaut.reactor.config.ReactorConfiguration` | `@ConfigurationProperties("reactor")` record | always | Two nullable boolean flags |

## Type conversion

`ReactorConverterRegistrar` (`reactor/src/main/java/io/micronaut/reactor/convert/ReactorConverterRegistrar.java:37`) adds four converters to the `MutableConversionService`:

| From | To | Conversion |
|---|---|---|
| `org.reactivestreams.Publisher` | `Flux` | `Flux.from(object)` |
| `Publisher` | `Mono` | `Mono.from(object)` (takes the first element) |
| `Object` | `Flux` | `Flux.just(object)` |
| `Object` | `Mono` | `Mono.just(object)` |

It carries `@TypeHint({Flux.class, Mono.class})` so GraalVM native images keep those classes reflectively accessible (the module uses the `micronaut-graal` annotation processor, `reactor/build.gradle`). Because it is loaded through `ServiceLoader` rather than as a bean, it is active as soon as the jar is on the classpath.

`ReactorToRxJava3ConverterRegistrar` (`ReactorToRxJava3ConverterRegistrar.java:39`) adds one converter, `Mono` → `Maybe`, implemented as `Flowable.fromPublisher(mono).firstElement()`. It is a bean, so it registers only when RxJava 3 is on the classpath. RxJava 2 is no longer supported (`src/main/docs/guide/breaks.adoc`).

## Context propagation

Micronaut stores request-scoped state (for example the current HTTP request, tracing data) in `io.micronaut.core.propagation.PropagatedContext`, which is thread-local. Reactor switches threads on `subscribeOn`/`publishOn`, so without help that context is lost. The module offers two mechanisms; exactly one instrumentation bean is active.

### Without Micrometer: `ReactorInstrumentation`

When `io.micrometer.context.ContextRegistry` is absent, `ReactorInstrumentation` is the active bean. In `@PostConstruct` it registers `Schedulers.onScheduleHook("MICRONAUT_CONTEXT_PROPAGATION", PropagatedContext::wrapCurrent)` (`ReactorInstrumentation.java:51`), so every task submitted to a Reactor scheduler captures the context of the scheduling thread and restores it on the worker. `@PreDestroy` calls `Schedulers.resetOnScheduleHook` with the same key. The hook is **on by default** here (`enableScheduleHookContextPropagation` defaults to `true`).

### With Micrometer: `ReactorAutomaticContextPropagation`

When `io.micrometer:context-propagation` is on the classpath, this bean replaces `ReactorInstrumentation`. In `@PostConstruct` (`ReactorAutomaticContextPropagation.java:58`):

1. If `enableScheduleHookContextPropagation` is true (default **false** here), it installs the same schedule hook as above.
2. If `enableAutomaticContextPropagation` is true (default **true**), it calls `Hooks.enableAutomaticContextPropagation()` and registers a `ThreadLocalAccessor<PropagatedContext>` with `ContextRegistry.getInstance()`.

The accessor's key is `ReactorPropagation.PROPAGATED_CONTEXT_REACTOR_CONTEXT_VIEW_KEY`, the same key Micronaut core uses to put a `PropagatedContext` into a Reactor `ContextView`. Reactor then restores the thread local from the subscriber context at operator boundaries:

- `getValue()` returns `PropagatedContext.find().orElse(null)`.
- `setValue(ctx)` calls `ctx.propagate()` and pushes the returned `Scope` onto a per-thread `ArrayDeque` (initial capacity 5).
- `setValue()` (no-arg, used for "clear") propagates `PropagatedContext.empty()`.
- `restore(...)` pops and closes the top scope and removes the thread local once the stack is empty.

The stack is needed because scopes can nest on one thread; closing them in LIFO order restores the previous context correctly. `@PreDestroy` removes the accessor (and the schedule hook if it was installed). It does not undo `Hooks.enableAutomaticContextPropagation()`.

See [Flows](flows.md) for a sequence diagram, and `tests/micrometer-propagation` / `tests/simple-propagation` for the tests of both modes.

## Configuration

| Property (prefix `reactor`) | Record component | Default with `ReactorInstrumentation` | Default with `ReactorAutomaticContextPropagation` |
|---|---|---|---|
| `reactor.enable-automatic-context-propagation` | `enableAutomaticContextPropagation` | not used | `true` |
| `reactor.enable-schedule-hook-context-propagation` | `enableScheduleHookContextPropagation` | `true` | `false` |

Property names are the kebab-case form Micronaut derives from the record components of `ReactorConfiguration` (`reactor/src/main/java/io/micronaut/reactor/config/ReactorConfiguration.java:31`). Note the differing defaults for the schedule hook: adding Micrometer to the classpath switches the default mechanism from the schedule hook to automatic propagation.

## Dependencies

From `reactor/build.gradle`:

- `api platform(io.projectreactor:reactor-bom)` and `api io.projectreactor:reactor-core`
- `compileOnly io.micrometer:context-propagation`, RxJava 3, `io.micronaut.tracing:micronaut-tracing-brave-http` (with `io.micronaut.reactor` excluded). No main source references Brave.
- `annotationProcessor micronaut-graal`
