---
title: Runtime flows
summary: Sequence diagrams for application startup via Micronaut.run and for an HTTP request travelling through the Netty server, router and filters.
order: 80
sources:
  - context/src/main/java/io/micronaut/runtime/Micronaut.java
  - http-server-netty/src/main/java/io/micronaut/http/server/netty/NettyHttpServer.java
  - http-server-netty/src/main/java/io/micronaut/http/server/netty/RoutingInBoundHandler.java
  - router/src/main/java/io/micronaut/web/router/DefaultRouter.java
---

# Runtime flows

## Application startup

```mermaid
sequenceDiagram
    participant main as Application main
    participant mn as Micronaut
    participant ctx as ApplicationContext
    participant env as Environment
    participant srv as NettyEmbeddedServer
    main->>mn: Micronaut.run(args)
    mn->>ctx: build and start
    ctx->>env: load property sources and active environments
    ctx->>ctx: load generated BeanDefinitionReferences
    ctx->>srv: create EmbeddedApplication beans
    mn->>srv: start()
    srv->>srv: bind listeners, build Netty pipeline
```

`Micronaut.run` builds the context (`context/.../Micronaut.java:644`), which discovers compile-time generated bean definitions through service loading rather than classpath scanning, then starts `EmbeddedApplication` beans.

## HTTP request

```mermaid
sequenceDiagram
    participant c as Client
    participant p as Netty pipeline
    participant h as RoutingInBoundHandler
    participant r as DefaultRouter
    participant f as Filters
    participant ctl as Controller method
    c->>p: HTTP request
    p->>h: decoded request
    h->>r: find route match
    r-->>h: RouteMatch
    h->>f: run server filters
    f->>ctl: invoke with bound arguments
    ctl-->>f: result
    f-->>h: response
    h-->>c: encoded response
```

If no route matches or a handler throws, `ErrorRoute`/`StatusRoute` lookups in the router select an error handler. Exact filter ordering is not described here; see `RouteOrders` and `ServerFilterRouteBuilder` in `router`.
