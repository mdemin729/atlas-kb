---
title: Interfaces
summary: What micronaut-session publishes (Maven artifacts, session API, config keys, events) and what it consumes (Micronaut HTTP, Caffeine cache, websocket).
order: 20
provides:
  - kind: package
    name: "io.micronaut.session:micronaut-session"
    note: HTTP session support library for Micronaut
  - kind: package
    name: "io.micronaut.session:micronaut-session-bom"
    note: Bill of materials; artifact id inferred from the session-bom project
  - kind: topic
    name: "io.micronaut.session.event.SessionCreatedEvent"
    note: Micronaut application event
  - kind: topic
    name: "io.micronaut.session.event.SessionDeletedEvent"
    note: Micronaut application event
  - kind: topic
    name: "io.micronaut.session.event.SessionExpiredEvent"
    note: Micronaut application event
  - kind: topic
    name: "io.micronaut.session.event.SessionDestroyedEvent"
    note: Micronaut application event
consumes:
  - kind: package
    name: "io.micronaut:micronaut-http"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-caffeine"
  - kind: package
    name: "io.projectreactor:reactor-core"
    note: Declared via the mn.reactor catalog alias
  - kind: package
    name: "io.micronaut:micronaut-http-server"
    note: Optional, compileOnly
  - kind: package
    name: "io.micronaut:micronaut-http-server-netty"
    note: Optional, compileOnly
  - kind: package
    name: "io.micronaut:micronaut-websocket"
    note: Optional, compileOnly
  - kind: datastore
    name: "redis"
    note: Only via the separate micronaut-redis module, documented in the guide
---
# Interfaces

micronaut-session exposes no HTTP endpoints of its own. It is a library that plugs into a host application's HTTP server.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.session:micronaut-session` | Group from `projectGroup`. The artifact id comes from the guide's `dependency:micronaut-session[groupId=io.micronaut.session]` macro. | `gradle.properties`, `src/main/docs/guide/sessions/redisSessions.adoc` |
| package | `io.micronaut.session:micronaut-session-bom` | Built from the `session-bom` project. The exact artifact id is not read from the build file. | `settings.gradle` |
| other | `SessionStore<S>` SPI | Implement as a bean to replace storage | `session/src/main/java/io/micronaut/session/SessionStore.java` |
| other | `Session` | Attribute container (`MutableConvertibleValues<Object>`) | `session/src/main/java/io/micronaut/session/Session.java` |
| other | `HttpSessionIdResolver`, `HttpSessionIdEncoder`, `HttpSessionIdStrategy` | Extension points for how the id travels | `session/src/main/java/io/micronaut/session/http/HttpSessionIdStrategy.java` |
| other | `@SessionValue` | Binds a parameter or return value to a session attribute | `session/src/main/java/io/micronaut/session/annotation/SessionValue.java` |
| topic | `SessionCreatedEvent`, `SessionDeletedEvent`, `SessionExpiredEvent`, `SessionDestroyedEvent` | Application events published through `ApplicationEventPublisher` | `session/src/main/java/io/micronaut/session/InMemorySessionStore.java` |
| other | Config prefix `micronaut.session` | Keys are listed in [HTTP session filter](components/http-session-filter.md) | `session/src/main/java/io/micronaut/session/SessionSettings.java` |
| other | Request attribute `micronaut.SESSION` | Where the current session is stored on the request | `session/src/main/java/io/micronaut/session/http/HttpSessionFilter.java:64` |
| other | HTTP cookie `SESSION`, headers `Authorization-Info` and `X-Auth-Token` | Default carriers of the session id | `session/src/main/java/io/micronaut/session/http/HttpSessionConfiguration.java` |
| other | Access-log token `%u` | `LogElementBuilder` service | `session/src/main/resources/META-INF/services/io.micronaut.http.server.netty.handler.accesslog.element.LogElementBuilder` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-http` | `api` dependency | `session/build.gradle.kts` |
| package | `io.micronaut.cache:micronaut-cache-caffeine` | `implementation`, provides Caffeine for `InMemorySessionStore` | `session/build.gradle.kts` |
| package | `io.projectreactor:reactor-core` | `implementation` (`mn.reactor` alias) | `session/build.gradle.kts` |
| package | `io.micronaut:micronaut-http-server`, `micronaut-http-server-netty`, `micronaut-websocket` | `compileOnly`, optional at runtime | `session/build.gradle.kts` |
| other | Executor `TaskExecutors.SCHEDULED` | Used for prompt expiration | `session/src/main/java/io/micronaut/session/SessionConfiguration.java:117` |
| datastore | `redis` | Not accessed by this repository. The guide says Redis sessions come from Micronaut Redis (`redis-lettuce`) with `micronaut.session.http.redis.enabled`. | `src/main/docs/guide/sessions/redisSessions.adoc` |
| other | Config `micronaut.server.locale-resolution.session-attribute` | Activates `SessionLocaleResolver` | `session/src/main/java/io/micronaut/session/http/SessionLocaleResolver.java:36` |
