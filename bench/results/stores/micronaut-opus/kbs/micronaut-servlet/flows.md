---
title: Runtime flows
summary: Sequence diagrams for embedded server startup, an HTTP request through a servlet container, the JDK HttpServer path, WebSocket handshake, POJA connection handling and graceful shutdown.
order: 80
sources:
  - servlet-core/src/main/java/io/micronaut/servlet/http/ServletHttpHandler.java
  - servlet-core/src/main/java/io/micronaut/servlet/http/server/AbstractServletServer.java
  - servlet-engine/src/main/java/io/micronaut/servlet/engine/DefaultMicronautServlet.java
  - servlet-engine/src/main/java/io/micronaut/servlet/engine/initializer/MicronautServletInitializer.java
  - http-server-jetty/src/main/java/io/micronaut/servlet/jetty/JettyFactory.java
  - http-server-jdk/src/main/java/io/micronaut/servlet/http/server/jdk/ServletApiHttpHandler.java
  - servlet-websocket/src/main/java/io/micronaut/servlet/websocket/JakartaWebSocketUpgrader.java
  - http-poja-apache/src/main/java/io/micronaut/http/poja/apache/ApacheServerlessApplication.java
---

# Runtime flows

## Embedded server startup (Jetty as example)

```mermaid
sequenceDiagram
    participant main as Micronaut.run
    participant ctx as ApplicationContext
    participant factory as JettyFactory
    participant srv as JettyServer
    participant jetty as Jetty Server
    participant init as MicronautServletInitializer
    participant servlet as DefaultMicronautServlet
    main->>ctx: start and resolve EmbeddedServer
    ctx->>factory: jettyServer(config, ssl, initializers, requestLog)
    factory->>jetty: new Server(QueuedThreadPool), ServletContextHandler, connectors
    factory->>jetty: addServletContainerInitializer(init)
    ctx->>srv: new JettyServer(server, connectors config)
    main->>srv: start()
    srv->>jetty: server.start()
    jetty->>init: onStartup(servletContext)
    init->>jetty: addServlet / addFilter / addListener for beans
    jetty->>servlet: init() with loadOnStartup 1
    servlet->>ctx: reuse context from APPLICATION_CONTEXT attribute
    srv->>ctx: publish ServerStartupEvent
```

Tomcat and Undertow follow the same shape with `TomcatFactory`/`UndertowFactory`. In a WAR, the container discovers `MicronautServletInitializer` through `META-INF/services`, which builds and starts the context itself and uses `ServletContextEmbeddedServer`.

## HTTP request through a servlet container

```mermaid
sequenceDiagram
    participant c as Client
    participant cont as Servlet container
    participant servlet as DefaultMicronautServlet
    participant h as DefaultServletHttpHandler
    participant lc as ServletRequestLifecycle
    participant app as Filters and controller
    c->>cont: HTTP request
    cont->>servlet: service(req, resp)
    servlet->>h: service(req, resp)
    h->>h: createExchange, activeRequests++, publish HttpRequestReceivedEvent
    alt async supported
        h->>cont: startAsync via executeAsync
        h->>lc: handleNormal(req)
        lc->>app: route match, filters, controller
        app-->>lc: HttpResponse
        lc-->>h: ByteBodyHttpResponse after ResponseLifecycle encoding
        h->>cont: write inline or stream through WriteListener
        h->>cont: AsyncContext.complete once
    else blocking
        h->>lc: handleNormal(req) and wait
        lc-->>h: ByteBodyHttpResponse
        h->>cont: blocking write
    end
    h->>h: publish HttpRequestTerminatedEvent, close exchange, activeRequests--
    cont-->>c: HTTP response
```

Errors during encoding become a bare `500`; an unparsable URI is answered `400` in `DefaultServletHttpHandler` before an exchange exists.

## JDK HttpServer request

```mermaid
sequenceDiagram
    participant c as Client
    participant jdk as com.sun.net.httpserver.HttpServer
    participant gate as JdkServerShutdownGate
    participant log as AccessLogFilter
    participant a as ServletApiHttpHandler
    participant h as DefaultServletHttpHandler
    c->>jdk: HTTP request
    jdk->>gate: doFilter
    alt shutting down
        gate-->>c: 503 Connection close
    else open
        gate->>log: chain
        log->>a: handle(HttpExchange)
        a->>a: wrap as HttpExchangeHttpServletRequest and Response, validate Host
        a->>h: service(request, response)
        h-->>a: response headers and body written through facade
        a->>jdk: sendResponseHeaders(-1, 0 or length), close exchange
    end
```

`AccessLogFilter` exists only when `micronaut.server.jdk.access-logger.enabled=true`.

## WebSocket handshake

```mermaid
sequenceDiagram
    participant c as Client
    participant h as ServletHttpHandler
    participant wlc as WebSocketUpgradeRequestLifecycle
    participant up as JakartaWebSocketUpgrader
    participant sc as ServerContainer
    c->>h: GET with Upgrade websocket
    h->>wlc: handle(req) synchronously
    wlc-->>h: filtered response and route match
    alt filter produced a response
        h-->>c: ordinary HTTP response such as 401
    else proceed
        h->>up: upgrade(exchange, req, routeMatch, handshakeResponse)
        up->>up: snapshot request, build ServerEndpointConfig
        up->>sc: upgradeHttpToWebSocket(req, resp, config, pathParams)
        sc-->>c: 101 Switching Protocols
        h->>h: requestFinished, publish HttpRequestTerminatedEvent
    end
```

## POJA connection

```mermaid
sequenceDiagram
    participant sup as inetd or socket activation
    participant app as ApacheServerlessApplication
    participant req as ApacheServletHttpRequest
    participant h as ServletHttpHandler
    sup->>app: start with inherited channel or stdin and stdout
    loop while keep-alive
        app->>req: parse request with HttpCore5 SessionInputBuffer
        alt parse error
            app-->>sup: 400 with Connection close
        else parsed
            app->>h: service(exchange)
            h-->>app: response committed
            app->>app: finish response, drain unread body within discard-timeout
        end
    end
    app->>app: stop application when input ends
```

## Graceful shutdown

When `micronaut.lifecycle.graceful-shutdown.enabled` is set, Micronaut's `GracefulShutdownManager` calls `AbstractServletServer.shutdownGracefully()`:

1. `stopAcceptingRequests()` — Jetty `AbstractConnector.shutdown()`, Tomcat `Connector.pause()`, Undertow `GracefulShutdownHandler.shutdown()`, JDK `JdkServerShutdownGate.close()`.
2. Wait for `ServletHttpHandler.awaitIdle()`, which completes when `activeRequests` reaches zero.
3. Then the normal `stop()` stops the native server, publishes `ServerShutdownEvent` and stops the context.
