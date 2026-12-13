---
title: Runtime flows
summary: Sequence diagrams for server startup, a request through ServletHttpHandler, WebSocket upgrade, graceful shutdown, and POJA request handling.
order: 70
sources:
  - servlet-core/src/main/java/io/micronaut/servlet/http/ServletHttpHandler.java
  - servlet-core/src/main/java/io/micronaut/servlet/http/server/AbstractServletServer.java
  - servlet-engine/src/main/java/io/micronaut/servlet/engine/DefaultMicronautServlet.java
  - servlet-websocket/src/main/java/io/micronaut/servlet/websocket/JakartaWebSocketUpgrader.java
  - http-poja-common/src/main/java/io/micronaut/http/poja/PojaHttpServerlessApplication.java
---

# Runtime flows

## Request through an embedded container

```mermaid
sequenceDiagram
    participant client as HTTP client
    participant container as Container (Jetty/Tomcat/Undertow)
    participant servlet as DefaultMicronautServlet
    participant handler as ServletHttpHandler
    participant router as Router and RouteExecutor
    client->>container: HTTP request
    container->>servlet: service(req, resp) after servlet filters
    servlet->>handler: service(req, resp)
    handler->>handler: createExchange, count activeRequests, publish HttpRequestReceivedEvent
    handler->>router: execute matched route (Micronaut filters, binders)
    router-->>handler: ByteBodyHttpResponse
    handler->>container: copy headers, write body (blocking or WriteListener)
    handler->>handler: publish HttpRequestTerminatedEvent, decrement activeRequests
    container-->>client: HTTP response
```

Servlet filters run before the servlet, hence before Micronaut filters. Body writing choice (inline vs listener) is described in [servlet-core](components/servlet-core.md). If a `ServletWebSocketUpgrader` bean exists and the request is an upgrade, the handler uses `WebSocketUpgradeRequestLifecycle` instead of normal routing.

## Server startup

`*Server` beans extend `AbstractServletServer`, an `EmbeddedServer`: the context starts, the server's `startServer()` runs (e.g. `Tomcat.start()`), `ServerStartupEvent` is published (`DiscoveryServerStartedEventPublisher` in core handles discovery registration). In WAR mode, the container instead loads `MicronautServletInitializer` and `DefaultMicronautServlet.init()` builds or reuses the `ApplicationContext` stored under attribute `io.micronaut.servlet.APPLICATION_CONTEXT`.

## WebSocket upgrade

```mermaid
sequenceDiagram
    participant client as Client
    participant handler as ServletHttpHandler
    participant upgrader as JakartaWebSocketUpgrader
    participant container as ServerContainer
    client->>handler: GET with Upgrade websocket
    handler->>handler: route match and Micronaut filters
    handler->>upgrader: upgrade(exchange, route match)
    upgrader->>upgrader: build ServerEndpointConfig, check origin config
    upgrader->>container: upgradeHttpToWebSocket(req, resp, config, pathParams)
    container-->>client: 101 Switching Protocols
```

## Graceful shutdown

```mermaid
sequenceDiagram
    participant mgr as GracefulShutdownManager
    participant server as AbstractServletServer
    participant handler as ServletHttpHandler
    mgr->>server: shutdownGracefully()
    server->>server: stopAcceptingRequests (container specific)
    server->>handler: awaitIdle()
    handler-->>server: future completes when activeRequests is 0
    server-->>mgr: stage completes, server then stops
```

Only active when `micronaut.lifecycle.graceful-shutdown.enabled` is set. `reportActiveTasks()` exposes the active request count.

## POJA

`PojaHttpServerlessApplication.start()` opens the inherited channel or stdin/stdout, then `runIndefinitely` loops: parse request (Apache HttpCore), dispatch via the core handler, write response, discard any unread body, repeat until `NoPojaRequestException` signals end of input. See [poja](components/poja.md).
