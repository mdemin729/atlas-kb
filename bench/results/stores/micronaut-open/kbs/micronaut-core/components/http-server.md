---
title: HTTP server and router
summary: How http, router, http-server and http-server-netty implement routing, filters and the Netty-based embedded server including HTTP/2, HTTP/3, PROXY protocol and loopback/origin checks.
order: 40
sources:
  - settings.gradle
  - http-server-netty/build.gradle.kts
  - http-server-netty/src/main/java/io/micronaut/http/server/netty/NettyHttpServer.java
  - http-server-netty/src/main/java/io/micronaut/http/server/netty/RoutingInBoundHandler.java
  - http-server-netty/src/main/java/io/micronaut/http/server/netty/NettyLoopbackHostCheck.java
  - router/src/main/java/io/micronaut/web/router/DefaultRouter.java
---

# HTTP server and router

## Modules

| Module | Responsibility |
|---|---|
| `http` | Core HTTP abstractions: `HttpRequest`, `HttpResponse`, `HttpStatus`, annotations such as `@Controller`, `@Get`, filters |
| `router` | `io.micronaut.web.router`: `Router`, `DefaultRouter`, `RouteBuilder`, `UriRoute`, `StatusRoute`, `ErrorRoute`, `FilterRoute`, `RouteMatch` |
| `http-server` | Server-side contracts and `HttpServerConfiguration` (prefix `micronaut.server`) |
| `http-netty`, `http-netty-http3` | Netty channel utilities (`EventLoopGroupConfiguration`, `ChannelPipelineListener`), HTTP/3 (QUIC) support |
| `http-server-netty` | `NettyHttpServer`, `NettyEmbeddedServer`, `RoutingInBoundHandler`, pipeline builder, compression, access log, multipart |
| `websocket` | WebSocket annotations and contracts, implemented by the Netty server and client |
| `http-validation` | Hooks for request validation (the validator itself comes from micronaut-validation) |

## Request handling

Route definitions are produced at compile time from controller annotations and collected by `RouteBuilder`s (`AnnotatedMethodRouteBuilder`, `ServerFilterRouteBuilder`) into a `RouteTable` that `DefaultRouter` queries. `HttpPipelineBuilder` configures the Netty pipeline per protocol (HTTP/1.1, HTTP/2, HTTP/3 via `Http3RequestStreamLifecycleHandler`, optional `AltSvcRequestHandler`, `HttpToHttpsRedirectHandler`). `RoutingInBoundHandler` receives requests, runs filters, binds arguments (`NettyRequestArgumentSatisfier`), invokes the route and writes the response. See [flows](../flows.md).

## Notable behaviours (recent commits)

- Servers bound to a loopback address answer only local hosts (`NettyLoopbackHostCheck`) and requests from other origins are rejected on endpoints and loopback servers (commits `a4e3e6e9c8`, `fe9795b6a2`).
- Configuration (`NettyHttpServerConfiguration`) includes PROXY protocol (v1/v2) support for listeners derived from `micronaut.server.port` and `micronaut.server.ssl.port`.
- Optional features (`compileOnly`): HTTP/3, Brotli (`brotli4j`), Jackson, WebSocket.
- Tests run Netty with leak detection `paranoid`.

## Pluggability

`NettyServerCustomizer` lets other modules (e.g. `context-python-netty`'s `NettyPythonEventLoopServerCustomizer`) alter the server bootstrap. Conformance is checked by `http-server-tck`, executed from `test-suite-http-server-tck-netty`, `test-suite-http2-server-tck-netty` and `test-suite-http-server-tck-jdk`.
