---
title: WebSocket and annotation processing
summary: servlet-websocket (Micronaut and Jakarta WebSocket endpoints on Jetty, Tomcat, Undertow via upgradeHttpToWebSocket) and servlet-processor (compile-time mapping of @WebServlet, @WebFilter, @ServerEndpoint).
order: 70
sources:
  - servlet-websocket/build.gradle
  - servlet-websocket/src/main/java/io/micronaut/servlet/websocket/JakartaWebSocketUpgrader.java
  - servlet-websocket/src/main/java/io/micronaut/servlet/websocket/ServletWebSocketConfiguration.java
  - servlet-core/src/main/java/io/micronaut/servlet/http/websocket/ServletWebSocketUpgrader.java
  - servlet-core/src/main/java/io/micronaut/servlet/http/ServletHttpHandler.java
  - servlet-processor/build.gradle.kts
  - servlet-processor/src/main/java/io/micronaut/servlet/annotation/processor/JakartaWebSocketVisitor.java
  - servlet-processor/src/main/java/io/micronaut/servlet/annotation/processor/WebServletMapper.java
  - src/main/docs/guide/websocket.adoc
---

# WebSocket and annotation processing

## servlet-websocket

Artifact `io.micronaut.servlet:micronaut-servlet-websocket` (new in 6.2.0; binary compatibility checks disabled in `servlet-websocket/build.gradle`). It makes Micronaut's WebSocket model (`@ServerWebSocket`, `@ClientWebSocket`, `WebSocketSession`, `WebSocketBroadcaster`) and Jakarta `@ServerEndpoint`/`@ClientEndpoint` classes work on **Jetty, Tomcat and Undertow** and in WAR deployments on Jakarta WebSocket 2.1+ containers. It is **not available** on the JDK HttpServer runtime or POJA (no upgrade API / single stream), per `src/main/docs/guide/websocket.adoc`.

Dependencies: `api` on `micronaut-servlet-engine` and `io.micronaut:micronaut-websocket`. The Jakarta WebSocket API and each container's WebSocket implementation are `compileOnly`: the application must add the one matching its container at runtime:

| Container | Runtime artifact the application adds |
|---|---|
| Jetty | `org.eclipse.jetty.ee10.websocket:jetty-ee10-websocket-jakarta-server` |
| Tomcat | `org.apache.tomcat.embed:tomcat-embed-websocket` |
| Undertow | `io.undertow:undertow-websockets-jsr` |

The build comment explains why the API is not exported: Tomcat bundles a newer API copy and a second copy on the classpath can make `WsSession` fail with `NoSuchMethodError`.

### Main classes

| Class | Role |
|---|---|
| `JakartaWebSocketUpgrader` | Implements the core SPI `ServletWebSocketUpgrader`. Builds a per-connection `ServerEndpointConfig` for `MicronautServerEndpoint` and calls `ServerContainer.upgradeHttpToWebSocket`. |
| `JettyWebSocketInitializer`, `TomcatWebSocketInitializer`, `UndertowWebSocketDeploymentCustomizer` | Install the container's WebSocket support when its classes are present and the runtime is enabled. |
| `WebSocketContainerHolder` | Exposes the `ServerContainer` via a servlet context attribute (`SERVER_CONTAINER_ATTRIBUTE`). |
| `MicronautServerEndpoint`, `MicronautEndpointConfigurator`, `WebSocketUpgradeContext`, `WebSocketHandshakeRequest` | Endpoint adapter, handshake checks (CORS origin, subprotocols, compression, configurator) and a snapshot of the handshake request. |
| `ServletWebSocketSession`, `ServletWebSocketSessionRegistry`, `ServletWebSocketBroadcaster` | Micronaut session/broadcaster on top of the container `Session`. |
| `MicronautWebSocketContainer`, `MicronautClientEndpoint`, `MicronautClientConfigurator` | `jakarta.websocket.WebSocketContainer` bean for client connections. |
| `JakartaEndpoint`, `JakartaEndpointComponents`, `JakartaCodecs`, `ReflectiveBeanDefinitions`, `reflection.MicronautReflectionBeanDefinitions` | Jakarta decoders, encoders and configurators; reflective creation only when `io.micronaut:micronaut-reflection` is present. |

### Upgrade path

The core `ServletHttpHandler` detects an upgrade request and runs `WebSocketUpgradeRequestLifecycle` synchronously on the dispatching thread (containers require the protocol switch during the original dispatch). The Micronaut filter chain, including security, runs on the handshake; if a filter produced a response it is written as ordinary HTTP. Otherwise `JakartaWebSocketUpgrader.upgrade` is called. No endpoint is ever registered with the container, so the container's own upgrade filter cannot bypass Micronaut filters. Missing `ServerContainer` or a Jakarta WebSocket 2.0 container (`AbstractMethodError`) yields `501 Not Implemented`, warned once. After the switch the HTTP request is counted as finished for graceful shutdown. See [Flows](../flows.md#websocket-handshake).

### Configuration (`micronaut.servlet.websocket`)

| Property | Default |
|---|---|
| `enabled` | `true` |
| `max-text-message-size` | `65536` |
| `max-binary-message-size` | `65536` |
| `idle-timeout` | unset (falls back to `micronaut.server.idle-timeout`) |
| `async-send-timeout` | unset |
| `max-pending-sends` | `64` (after which `WebSocketSession#isWritable()` is false) |
| `connect-timeout` | `30s` (client `@OnOpen`) |
| `compression.*` | nested `@ConfigurationProperties("compression")` class in `ServletWebSocketConfiguration` (`servlet-websocket/src/main/java/io/micronaut/servlet/websocket/ServletWebSocketConfiguration.java:190`) |

Documented differences from Netty (guide): `maxPayloadLength` bounds a whole message; session id is the container's; outbound writes are queued one at a time; handshake request values are snapshotted; CORS origins are enforced on the handshake.

## servlet-processor

Artifact `io.micronaut.servlet:micronaut-servlet-processor`, used as an `annotationProcessor`. Registered via `META-INF/services/io.micronaut.inject.annotation.AnnotationMapper` and `META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor`.

| Class | Maps / does |
|---|---|
| `WebServletMapper` | `@WebServlet` → `@Singleton` (+ `@Named(name)` when given) |
| `WebFilterMapper` | `@WebFilter` → bean |
| `WebListenerMapper` | `@WebListener` → bean |
| `ServletAnnotationVisitor` | Visitor for servlet annotations |
| `JakartaServerEndpointMapper` | `@ServerEndpoint` → `@ServerWebSocket` |
| `JakartaOnOpenMapper`, `JakartaOnMessageMapper`, `JakartaOnCloseMapper`, `JakartaOnErrorMapper`, `JakartaPathParamMapper` | Jakarta lifecycle annotations and `@PathParam` → Micronaut equivalents |
| `JakartaWebSocketVisitor` | Compile-time validation (message handler present, one handler per category, no partial messages, instantiable decoders/encoders/configurators), generates introspections, defaults endpoint scope to `@Prototype` |

The mappers refer to the Jakarta WebSocket and Micronaut WebSocket annotations by name only, so the processor itself only needs `jakarta.servlet-api` and `micronaut-core-processor` (`servlet-processor/build.gradle.kts`).
