---
title: Binding and integrations
summary: Controller argument binders for Session, Optional<Session> and @SessionValue, plus the WebSocket persistence listener, session-based locale resolver and Netty access-log element.
order: 50
sources:
  - session/src/main/java/io/micronaut/session/binder
  - session/src/main/java/io/micronaut/session/annotation/SessionValue.java
  - session/src/main/java/io/micronaut/session/websocket/SessionWebSocketEventListener.java
  - session/src/main/java/io/micronaut/session/http/SessionLocaleResolver.java
  - session/src/main/java/io/micronaut/session/http/SessionLogElement.java
  - session/src/main/java/io/micronaut/session/http/SessionLogElementBuilder.java
  - session/src/main/resources/META-INF/services/io.micronaut.http.server.netty.handler.accesslog.element.LogElementBuilder
  - docs-examples/example-java/src/test/java/io/micronaut/docs/session/ShoppingController.java
---

# Binding and integrations

These components let application code consume sessions and connect sessions to other Micronaut subsystems. All of them read the session that [HttpSessionFilter](http-session-filter.md) placed in the request attribute `micronaut.SESSION`.

## @SessionValue

`io.micronaut.session.annotation.SessionValue` (`SessionValue.java`) is a `@Bindable` annotation usable on **parameters** and **methods**:

- On a parameter: bind the session attribute named `value()` (or the parameter name when empty), with `defaultValue()` support from `@Bindable`.
- On a controller method: store the response body in the session under `value()` (required on methods). This is handled by the filter's response phase, not by a binder.

Example from the guide (`docs-examples/example-java/src/test/java/io/micronaut/docs/session/ShoppingController.java`):

```java
@Get("/cart")
@SessionValue("cart")
Cart viewCart(@SessionValue @Nullable Cart cart) { ... }   // returned Cart saved as "cart"

@Post("/cart/{name}")
Cart addItem(Session session, String name) { ... }          // non-null Session: created if absent

@Post("/cart/clear")
void clearCart(@Nullable Session session) { ... }           // nullable: no session created
```

## Argument binders

All four binders are `@Singleton` and `@Requires(classes = HttpServerConfiguration.class)`, so they exist only when the HTTP server is on the classpath.

| Binder | Binds | Filter did not run | Session present | No session |
|---|---|---|---|---|
| `SessionArgumentBinder` | `Session` | `EMPTY` | the session | non-nullable: **creates** one via `sessionStore.newSession()` and stores it in `micronaut.SESSION`; nullable: `EMPTY` |
| `OptionalSessionArgumentBinder` | `Optional<Session>` | `UNSATISFIED` | `Optional.of(session)` | `EMPTY` |
| `SessionValueArgumentBinder` | `@SessionValue` parameter of any type | `UNSATISFIED` | `session.get(name, context)` (converted) | `EMPTY` |
| `OptionalSessionValueArgumentBinder` | `@SessionValue Optional<T>` | `UNSATISFIED` | `Optional` of the converted attribute | `EMPTY` |

Because the filter's response phase saves any session that `isNew()`, binding a non-nullable `Session` is enough to start a session and have its ID sent to the client.

## WebSocket persistence

`SessionWebSocketEventListener` (`session/src/main/java/io/micronaut/session/websocket/SessionWebSocketEventListener.java`) is an internal `ApplicationEventListener<WebSocketEvent>`, active when `WebSocketEvent` is on the classpath and a `SessionStore` bean exists.

On `WebSocketMessageProcessedEvent` and `WebSocketSessionClosedEvent` it checks whether the WebSocket session's attributes object *is* a `Session` and `isModified()`; if so, it calls `sessionStore.save(session)` asynchronously and logs errors. How the HTTP session becomes the WebSocket session's attribute container is decided by Micronaut's WebSocket implementation and is not determined from this repository (see the test `session/src/test/groovy/io/micronaut/session/http/WebSocketSessionSpec.groovy`).

## Session-based locale resolution

`SessionLocaleResolver` (`session/src/main/java/io/micronaut/session/http/SessionLocaleResolver.java`) extends `HttpAbstractLocaleResolver` and is enabled only when `micronaut.server.locale-resolution.session-attribute` is set (the prefix comes from `HttpServerConfiguration.HttpLocaleResolutionConfigurationProperties.PREFIX`). It returns `session.get(<attribute>, Locale.class)` for the current request's session.

## Netty access-log element

`SessionLogElementBuilder` is registered through `session/src/main/resources/META-INF/services/io.micronaut.http.server.netty.handler.accesslog.element.LogElementBuilder`. It handles the access-log token `u` (`SessionLogElement.SESSION`) and produces a `SessionLogElement`:

- without a parameter it prints the session ID;
- with a parameter it prints that session attribute's `toString()`;
- it prints the access log's unknown-value marker when there is no request or no session.

It reads the `NettyHttpRequest` from the channel attribute and is evaluated on the response-headers event. The token `u` is also the conventional "remote user" token in access-log formats; how the Netty access logger resolves precedence between builders is decided in micronaut-core and not determined here.
