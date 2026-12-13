---
title: Runtime flows
summary: Sequence diagrams for startup hook installation, PropagatedContext propagation across Reactor threads (schedule hook vs Micrometer), injecting a Reactor client, and declarative-client 404 handling.
order: 50
sources:
  - reactor/src/main/java/io/micronaut/reactor/instrument/ReactorInstrumentation.java
  - reactor/src/main/java/io/micronaut/reactor/instrument/ReactorAutomaticContextPropagation.java
  - reactor-http-client/src/main/java/io/micronaut/reactor/http/client/ReactorHttpClientFactory.java
  - reactor-http-client/src/main/java/io/micronaut/reactor/http/client/BridgedReactorHttpClient.java
  - reactor-http-client/src/main/java/io/micronaut/reactor/http/client/ReactorReactiveClientResultTransformer.java
  - tests/micrometer-propagation/src/test/groovy/io/micronaut/context/propagation/ThreadLocalPropagatedTraceInterceptorSpec.groovy
---

# Runtime flows

## 1. Application startup: choosing and installing instrumentation

Both instrumentation beans are `@Context`, so they are created eagerly when the `ApplicationContext` starts. Which one exists depends on the classpath.

```mermaid
sequenceDiagram
    participant ctx as ApplicationContext
    participant cfg as ReactorConfiguration
    participant auto as ReactorAutomaticContextPropagation
    participant inst as ReactorInstrumentation
    participant sched as Reactor Schedulers
    participant hooks as Reactor Hooks
    participant reg as Micrometer ContextRegistry
    ctx->>cfg: bind reactor.* properties
    alt context-propagation on classpath
        ctx->>auto: create (replaces ReactorInstrumentation)
        opt enableScheduleHookContextPropagation true (default false)
            auto->>sched: onScheduleHook(MICRONAUT_CONTEXT_PROPAGATION, wrapCurrent)
        end
        opt enableAutomaticContextPropagation true (default true)
            auto->>hooks: enableAutomaticContextPropagation()
            auto->>reg: registerThreadLocalAccessor(PropagatedContext accessor)
        end
    else no Micrometer
        ctx->>inst: create
        opt enableScheduleHookContextPropagation true (default true)
            inst->>sched: onScheduleHook(MICRONAUT_CONTEXT_PROPAGATION, wrapCurrent)
        end
    end
```

On shutdown, `@PreDestroy` resets the schedule hook and removes the thread-local accessor if they were installed. Details: [core module](components/reactor-core.md#context-propagation).

## 2. PropagatedContext crossing a thread boundary

Scenario from `ThreadLocalPropagatedTraceInterceptorSpec.groovy`: a method intercepted by a tracing interceptor returns `Mono.fromCallable(...).subscribeOn(Schedulers.boundedElastic())`, and code inside the callable reads the current trace from `PropagatedContext`.

```mermaid
sequenceDiagram
    participant caller as Caller thread
    participant mono as Mono pipeline
    participant worker as boundedElastic worker
    participant acc as PropagatedContext accessor
    caller->>mono: subscribe with PropagatedContext in ContextView
    mono->>worker: schedule subscription
    alt Micrometer automatic propagation
        worker->>acc: setValue(context from ContextView)
        acc->>acc: push ctx.propagate() scope
        worker->>worker: run callable, PropagatedContext.find() succeeds
        worker->>acc: restore()
        acc->>acc: pop and close scope
    else schedule hook
        Note over caller,worker: wrapCurrent captured the caller context at schedule time
        worker->>worker: run wrapped task inside captured context
    end
    worker-->>caller: emit result
```

The key difference: the schedule hook captures the context of the thread that **scheduled** the task, while automatic propagation restores it from the Reactor **subscriber context** (`ContextView` key `ReactorPropagation.PROPAGATED_CONTEXT_REACTOR_CONTEXT_VIEW_KEY`) at each operator boundary, which also covers thread switches not made by Reactor schedulers.

## 3. Injecting and calling a Reactor HTTP client

```mermaid
sequenceDiagram
    participant app as Application bean
    participant ctx as BeanContext
    participant fac as ReactorHttpClientFactory
    participant regy as StreamingHttpClientRegistry
    participant bridge as BridgedReactorStreamingHttpClient
    participant mn as Micronaut StreamingHttpClient
    app->>ctx: inject ReactorHttpClient
    ctx->>fac: streamingHttpClient(injectionPoint, loadBalancer, configuration, beanContext)
    fac->>regy: resolveStreamingHttpClient(...)
    regy-->>fac: StreamingHttpClient
    fac-->>ctx: new BridgedReactorStreamingHttpClient(client)
    ctx-->>app: bean satisfying ReactorHttpClient
    app->>bridge: retrieve(HttpRequest.GET(uri))
    bridge->>mn: retrieve(request)
    mn-->>bridge: Publisher of String
    bridge-->>app: Mono.from(publisher)
```

`ReactorHttpClient` has no factory of its own; the `ReactorStreamingHttpClient` bean satisfies it. SSE, proxy and WebSocket clients follow the same pattern with their own factory and registry.

## 4. Declarative client receiving 404

```mermaid
sequenceDiagram
    participant app as Application code
    participant decl as Declarative client proxy
    participant tr as ReactorReactiveClientResultTransformer
    participant srv as Remote server
    app->>decl: call method returning Mono of Book
    decl->>tr: transform(Mono result)
    tr-->>decl: Mono with onErrorResume
    app->>decl: subscribe
    decl->>srv: HTTP request
    srv-->>decl: 404 Not Found
    decl->>tr: HttpClientResponseException NOT_FOUND
    tr-->>app: Mono.empty() completes without value
```

Any other error is re-emitted unchanged. The same applies to `Flux` results.
