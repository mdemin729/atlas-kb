---
title: Runtime flows
summary: Sequence diagrams for the key scenarios — compiling a bean and starting an application, serving an HTTP request through Netty, calling a declarative @Client, a dev-mode reload, and invoking a Python bean.
order: 25
sources:
  - core-processor/AGENTS.md
  - inject/src/main/java/io/micronaut/context/DefaultBeanContext.java
  - context/src/main/java/io/micronaut/runtime/Micronaut.java
  - http-server/src/main/java/io/micronaut/http/server/RequestLifecycle.java
  - http-server-netty/src/main/java/io/micronaut/http/server/netty/RoutingInBoundHandler.java
  - http-client-core/src/main/java/io/micronaut/http/client/DefaultLoadBalancerResolver.java
  - src/main/docs/guide/devMode/devModeReload.adoc
  - context-python/src/main/java/io/micronaut/context/python/PythonContextRuntime.java
---

# Runtime flows

## 1. From annotated class to running application

```mermaid
sequenceDiagram
  participant javac as javac with inject-java
  participant cp as core-processor writers
  participant jar as Application classes
  participant mn as Micronaut.run
  participant ctx as DefaultApplicationContext
  participant srv as EmbeddedApplication

  javac->>cp: ClassElement for a bean class
  cp->>jar: write Foo Definition, Exec and proxy bytecode
  cp->>jar: add entry under META-INF/micronaut
  mn->>ctx: build and start
  ctx->>ctx: start Environment and load property sources
  ctx->>jar: read BeanDefinitionReference service entries
  ctx->>ctx: filter by Requires conditions without loading user classes
  ctx->>ctx: run startup ExecutableMethodProcessors
  ctx->>ctx: create eager Context beans
  ctx->>ctx: publish StartupEvent
  mn->>ctx: findBean EmbeddedApplication
  mn->>srv: start, for example NettyHttpServer
```

Walkthrough:

- At compile time, the language processor hands elements to `core-processor`. Its writers emit bytecode and register service entries (`core-processor/AGENTS.md`, "Generated Output").
- At run time, `Micronaut.run` (`context/.../runtime/Micronaut.java:644-670`) starts the context (line 135), then the `EmbeddedApplication` (line 146).
- `DefaultBeanContext.start` (`inject/.../DefaultBeanContext.java:574-628`) reads the references, then `initializeContext` runs the startup processors and the eager and parallel beans (line 3400).

See [DI runtime](components/di-runtime.md) and [Annotation processing](components/annotation-processing.md).

## 2. HTTP request through the Netty server

```mermaid
sequenceDiagram
  participant c as HTTP client
  participant n as Netty pipeline
  participant h as RoutingInBoundHandler
  participant l as NettyRequestLifecycle
  participant r as Router
  participant e as RouteExecutor
  participant b as Controller bean

  c->>n: request bytes
  n->>n: NettyLoopbackHostCheck, 421 if host not allowed on loopback
  n->>h: accept HttpRequest
  h->>h: publish HttpRequestReceivedEvent
  h->>l: normalFlow
  l->>r: findPreMatchingFilters and run them
  l->>r: matchRoute, may wait for body conditions
  l->>r: findFilters for the matched route and run them
  l->>e: fulfillArguments then callRoute
  e->>b: invoke ExecutableMethod, on event loop or executor
  b-->>e: value, Publisher or CompletableFuture
  e-->>l: HttpResponse
  alt error thrown
    l->>l: error route, ExceptionHandler bean, or default error response
  end
  l-->>h: ExecutionFlow of HttpResponse
  h->>n: encode response body
  n-->>c: response
```

Walkthrough:

- `RequestLifecycle.normalFlow` (`http-server/.../RequestLifecycle.java:197`) checks the loopback host and the multipart gate.
- `runServerFilters` (line 611) then runs pre-matching filters, matches the route, and runs the route filters before producing the response. Errors go through `onErrorNoFilter`.
- Synchronous results short-circuit through `ExecutionFlow.tryCompleteValue()`.

See [HTTP server](components/http-server.md).

## 3. Declarative client call

```mermaid
sequenceDiagram
  participant app as Application bean
  participant px as Client introduction proxy
  participant adv as HttpClientIntroductionAdvice
  participant lb as DefaultLoadBalancerResolver
  participant dc as DiscoveryClient
  participant nc as DefaultHttpClient
  participant up as Remote service

  app->>px: call interface method
  px->>adv: intercept MethodInvocationContext
  adv->>lb: resolve client id
  alt id is a service ID without static list
    lb->>dc: getInstances for the service ID
    dc-->>lb: ServiceInstance list
  end
  lb-->>adv: LoadBalancer
  adv->>nc: exchange request built from annotations
  nc->>up: HTTP over pooled connection
  up-->>nc: response
  nc-->>adv: HttpResponse
  adv-->>app: converted return value
```

The resolver rules are in `DefaultLoadBalancerResolver.java:65-72` and `:160-192`. See [HTTP client](components/http-client.md).

## 4. Dev-mode change

```mermaid
sequenceDiagram
  participant fs as File watcher
  participant dm as MicronautDevMain
  participant comp as Embedded compiler
  participant old as Generation N context
  participant nw as Generation N+1 context

  fs->>dm: batch of changed files
  dm->>dm: hold incoming HTTP requests
  dm->>comp: compile changed and dependent sources to staging
  alt compile fails
    comp-->>dm: diagnostics, output unchanged
  else only method bodies changed
    dm->>old: redefine classes through the javaagent
  else only Python module bodies changed
    dm->>old: InPlaceResourceReloader patches GraalPy contexts
  else structure changed
    dm->>old: publish ClassChangeEvent, drain requests, stop
    dm->>nw: new class loader generation, run main
    nw->>nw: adopt retained singletons
    nw->>nw: publish ReloadCompletedEvent
  end
  dm->>dm: release held requests
```

Source: `src/main/docs/guide/devMode/devModeReload.adoc`. See [Dev mode](components/dev-mode.md).

## 5. Calling a Python bean from Java

```mermaid
sequenceDiagram
  participant caller as Java bean
  participant stub as Generated Java bridge class
  participant rt as PythonContextRuntime
  participant pool as PythonPool
  participant gp as GraalPy Context

  caller->>stub: invoke method
  stub->>rt: static bridge call
  rt->>pool: borrow a context, or use the primary one
  pool-->>rt: Context
  rt->>gp: call the Python function
  gp-->>rt: polyglot Value
  rt->>rt: PythonConversion to the Java return type
  rt->>pool: return the context
  rt-->>stub: Java value
  stub-->>caller: result
```

The flow is based on the Javadoc of `PythonContextRuntime` (`PythonContextRuntime.java:49-56`) and `PythonPool` (`PythonPool.java:62-70`). The exact borrow and return calls were not traced through the generated bridge code. See [Python support](components/python.md).
