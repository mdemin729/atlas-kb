---
title: WebSocket module and annotation processor
summary: How servlet-websocket maps Micronaut @ServerWebSocket onto container Jakarta WebSocket via upgradeHttpToWebSocket, and what servlet-processor generates at compile time.
order: 50
sources:
  - servlet-websocket/src/main/java/io/micronaut/servlet/websocket/JakartaWebSocketUpgrader.java
  - servlet-websocket/build.gradle
  - servlet-processor/build.gradle.kts
  - src/main/docs/guide/websocket.adoc
  - src/main/docs/guide/servletAnnotation.adoc
---

# WebSocket module and annotation processor

## servlet-websocket

Artifact `micronaut-servlet-websocket`; config prefix `micronaut.servlet.websocket` (`ServletWebSocketConfiguration`, with a nested `compression` section). It makes `@ServerWebSocket` / `@ClientWebSocket` beans, `WebSocketSession` and `WebSocketBroadcaster` work on Jetty, Tomcat and Undertow the same as on Netty.

Dependencies (`servlet-websocket/build.gradle`): `api` on `servlet-engine` and `micronaut-websocket`; the Jakarta WebSocket API and each container's WebSocket implementation are `compileOnly`. Users must add the container artifact themselves (runtime): `org.eclipse.jetty.ee10.websocket:jetty-ee10-websocket-jakarta-server`, `org.apache.tomcat.embed:tomcat-embed-websocket`, or `io.undertow:undertow-websockets-jsr` (`src/main/docs/guide/websocket.adoc`).

### Upgrade design

`JakartaWebSocketUpgrader` (`@Requires(classes = {ServerContainer, ServerWebSocket})`, enabled unless `micronaut.servlet.websocket.enabled=false`) implements the core SPI `ServletWebSocketUpgrader`. No endpoint is registered with the container; for each matched upgrade request it builds a `ServerEndpointConfig` and calls `ServerContainer#upgradeHttpToWebSocket` (Jakarta WebSocket 2.1, supported by all three containers). Because the container's own upgrade filter never matches, it cannot bypass the Micronaut filter chain. The core handler decides to upgrade through `WebSocketUpgradeRequestLifecycle` (`servlet-core`).

Per-container bootstrap beans are guarded by `@Requires(classes=...)`: `jetty/JettyWebSocketInitializer`, `tomcat/TomcatWebSocketInitializer`, `undertow/UndertowWebSocketDeploymentCustomizer`. Instantiating Jakarta encoders/decoders/configurators reflectively is opt-in via `micronaut-reflection` (`reflection/MicronautReflectionBeanDefinitions`).

Other types: `ServletWebSocketSession`, `ServletWebSocketSessionRegistry`, `ServletWebSocketBroadcaster`, `MicronautServerEndpoint`/`MicronautClientEndpoint`, `MicronautWebSocketContainer`.

## servlet-processor

Artifact `micronaut-servlet-processor`, used as `annotationProcessor`. Package `io.micronaut.servlet.annotation.processor`. It contains annotation mappers that translate Jakarta annotations to Micronaut ones at compile time:

- `WebServletMapper`, `WebFilterMapper`, `WebListenerMapper` — `@WebServlet`/`@WebFilter`/`@WebListener` become beans (`ServletAnnotationVisitor`).
- `JakartaServerEndpointMapper`, `JakartaOnOpenMapper`, `JakartaOnMessageMapper`, `JakartaOnCloseMapper`, `JakartaOnErrorMapper`, `JakartaPathParamMapper`, `JakartaWebSocketVisitor` — Jakarta WebSocket annotations map to Micronaut WebSocket annotations.

It `implementation`-depends on `micronaut-core-processor`. `servlet-engine` and the test modules use it as an annotation processor.
