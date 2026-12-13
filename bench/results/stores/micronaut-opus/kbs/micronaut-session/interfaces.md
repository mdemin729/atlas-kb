---
title: Interfaces
summary: What micronaut-session publishes (Maven artifacts, Session/SessionStore SPI, session events, HTTP cookie/header contract, config) and what it consumes (Micronaut HTTP, Caffeine, optional server/WebSocket).
order: 20
sources:
  - settings.gradle
  - gradle.properties
  - session/build.gradle.kts
  - session-bom/build.gradle
  - session/src/main/java/io/micronaut/session
  - session/src/main/resources/META-INF/services/io.micronaut.http.server.netty.handler.accesslog.element.LogElementBuilder
provides:
  - kind: package
    name: "io.micronaut.session:micronaut-session"
    note: HTTP session support library for Micronaut HTTP servers
  - kind: package
    name: "io.micronaut.session:micronaut-session-bom"
    note: Maven BOM for the session module
  - kind: other
    name: "io.micronaut.session.SessionStore"
    note: Storage SPI that alternative session stores (e.g. Redis) implement
  - kind: other
    name: "io.micronaut.session.Session"
    note: Session abstraction implemented by store-specific session types
  - kind: other
    name: "io.micronaut.session.SessionIdGenerator"
    note: Replaceable session ID generation strategy
  - kind: other
    name: "io.micronaut.session.http.HttpSessionIdStrategy"
    note: SPI for transporting session IDs in requests and responses
  - kind: topic
    name: "io.micronaut.session.event.SessionCreatedEvent"
    note: In-process Micronaut ApplicationEvent
  - kind: topic
    name: "io.micronaut.session.event.SessionDeletedEvent"
    note: In-process Micronaut ApplicationEvent
  - kind: topic
    name: "io.micronaut.session.event.SessionExpiredEvent"
    note: In-process Micronaut ApplicationEvent
  - kind: topic
    name: "io.micronaut.session.event.SessionDestroyedEvent"
    note: In-process Micronaut ApplicationEvent, parent of deleted and expired
consumes:
  - kind: package
    name: "io.micronaut:micronaut-http"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-caffeine"
  - kind: package
    name: "com.github.ben-manes.caffeine:caffeine"
    note: Used directly, obtained transitively via micronaut-cache-caffeine
  - kind: package
    name: "io.micronaut:micronaut-http-server"
    note: compileOnly, optional at run time
  - kind: package
    name: "io.micronaut:micronaut-http-server-netty"
    note: compileOnly, optional; access-log element only
  - kind: package
    name: "io.micronaut:micronaut-websocket"
    note: compileOnly, optional; WebSocket session persistence
  - kind: package
    name: "io.projectreactor:reactor-core"
    note: Declared implementation dependency; not referenced by main sources
---

# Interfaces

`micronaut-session` is an in-process library. It exposes no network endpoints of its own; its "interfaces" are the Maven artifacts, Java SPIs and events it publishes, the HTTP-level conventions (cookie and headers) it imposes on requests handled by the host server, and the configuration keys it reads.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.session:micronaut-session` | The library. Group from `projectGroup`, name from standardized project names. | `gradle.properties`, `settings.gradle`, `session/build.gradle.kts` |
| package | `io.micronaut.session:micronaut-session-bom` | BOM. | `session-bom/build.gradle` |
| other (Java SPI) | `io.micronaut.session.SessionStore` | `newSession`, `findSession`, `deleteSession`, `save` (async). Default `InMemorySessionStore` is `@Primary`; other modules supply alternatives. | `session/src/main/java/io/micronaut/session/SessionStore.java` |
| other (Java API) | `io.micronaut.session.Session` | Session abstraction extending `MutableConvertibleValues<Object>`. | `session/src/main/java/io/micronaut/session/Session.java` |
| other (Java SPI) | `io.micronaut.session.SessionIdGenerator` | Default UUID generator `DefaultSessionIdGenerator`. | `session/src/main/java/io/micronaut/session/DefaultSessionIdGenerator.java` |
| other (Java SPI) | `io.micronaut.session.http.HttpSessionIdStrategy` (`HttpSessionIdResolver`, `HttpSessionIdEncoder`) | Pluggable ID transport; built-ins for cookie and headers. | `session/src/main/java/io/micronaut/session/http/HttpSessionIdStrategy.java` |
| other (Java API) | `io.micronaut.session.http.SessionForRequest` | `find` / `create` / `findOrCreate` session for an `HttpRequest`. | `session/src/main/java/io/micronaut/session/http/SessionForRequest.java` |
| other (Java API) | `io.micronaut.session.annotation.SessionValue` | Binds session attributes to parameters; stores return values. | `session/src/main/java/io/micronaut/session/annotation/SessionValue.java` |
| other (HTTP filter) | `HttpSessionFilter` on `/**` | Method-based `@ServerFilter`, phase `ServerFilterPhase.SESSION`. Applies to every route of the host app unless disabled or restricted by regex. | `session/src/main/java/io/micronaut/session/http/HttpSessionFilter.java` |
| other (request attribute) | `micronaut.SESSION` | Request attribute holding the current `Session`; other modules may read it directly. | `HttpSessionFilter.java:64` |
| topic (app event) | `io.micronaut.session.event.SessionCreatedEvent` | Published on first save of a session. | `session/src/main/java/io/micronaut/session/InMemorySessionStore.java:115` |
| topic (app event) | `io.micronaut.session.event.SessionDeletedEvent` | Published on explicit delete. | `InMemorySessionStore.java:180` |
| topic (app event) | `io.micronaut.session.event.SessionExpiredEvent` | Published on timeout or size eviction. | `InMemorySessionStore.java:179` |
| topic (app event) | `io.micronaut.session.event.SessionDestroyedEvent` | Published on replacement; parent of deleted/expired. | `InMemorySessionStore.java:178` |
| other (HTTP cookie) | `SESSION` | Default session cookie; Base64-encoded ID, `HttpOnly`, path `/`. | `session/src/main/java/io/micronaut/session/http/HttpSessionConfiguration.java:46`, `CookieHttpSessionStrategy.java` |
| other (HTTP headers) | `Authorization-Info`, `X-Auth-Token` | Default header names read for the ID; the first is written on responses. | `HttpSessionConfiguration.java:69`, `HeadersHttpSessionIdStrategy.java` |
| other (HTTP status) | 400 Bad Request | Returned when a session ID cannot be decoded. | `HttpSessionFilter.java:164` |
| other (access-log token) | `u` | Netty access-log element printing session ID or attribute. | `SessionLogElement.java`, `session/src/main/resources/META-INF/services/io.micronaut.http.server.netty.handler.accesslog.element.LogElementBuilder` |
| other (configuration) | `micronaut.session.*` | `max-inactive-interval`, `max-active-sessions`, `prompt-expiration`, `http.*`, `filter.*`. See [Configuration](configuration.md). | `SessionSettings.java`, `SessionConfiguration.java`, `HttpSessionConfiguration.java`, `HttpSessionFilterConfigurationProperties.java` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-http` | `api` dependency: requests, cookies, filters, binders. | `session/build.gradle.kts` |
| package | `io.micronaut.cache:micronaut-cache-caffeine` | Brings Caffeine for the in-memory store. | `session/build.gradle.kts` |
| package | `com.github.ben-manes.caffeine:caffeine` | `Cache`, `Expiry`, `RemovalListener`, `Scheduler` used directly. | `InMemorySessionStore.java:18` |
| package | `io.micronaut:micronaut-http-server` | `compileOnly`; binders require `HttpServerConfiguration`; `SessionLocaleResolver`, `InternalServerException`. | `session/build.gradle.kts`, `binder/*.java` |
| package | `io.micronaut:micronaut-http-server-netty` | `compileOnly`; access-log element types. | `SessionLogElement.java` |
| package | `io.micronaut:micronaut-websocket` | `compileOnly`; `WebSocketEvent` listener. | `SessionWebSocketEventListener.java` |
| package | `io.projectreactor:reactor-core` | Declared `implementation(mn.reactor)`; no main source imports it. | `session/build.gradle.kts` |
| other (bean) | executor named `scheduled` (`TaskExecutors.SCHEDULED`) | Optional; used for prompt expiration. | `SessionConfiguration.java:117` |
| other (configuration) | `micronaut.server.locale-resolution.session-attribute` | Enables `SessionLocaleResolver`. | `SessionLocaleResolver.java:36` |

No databases, queues, remote services or secrets are used by the library. Redis-backed sessions are provided by a separate Micronaut Redis module that implements `SessionStore` (`src/main/docs/guide/sessions/redisSessions.adoc`); this repository does not depend on it.
