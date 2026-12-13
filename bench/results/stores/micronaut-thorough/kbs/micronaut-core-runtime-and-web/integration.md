---
title: Integration
summary: Contracts between the seven Micronaut parts, covering shared Maven packages, HTTP endpoints, in-process events and extension SPIs, with provider, consumers, confidence and the list of unmatched interfaces.
order: 30
sources:
  - micronaut-core/interfaces.md
  - micronaut-servlet/interfaces.md
  - micronaut-reactor/interfaces.md
  - micronaut-serialization/interfaces.md
  - micronaut-validation/interfaces.md
  - micronaut-session/interfaces.md
  - micronaut-security/interfaces.md
---

# Integration

The parts talk to each other through Maven dependencies and Micronaut extension points. No part uses a message broker, a shared database or a service-to-service HTTP call. Matches below come from the `provides` and `consumes` lists of each `interfaces.md`. "Confirmed" means both sides document it.

## Shared packages (Maven)

| Package | Provider | Consumers | Confidence | Notes |
|---|---|---|---|---|
| `io.micronaut:micronaut-http-client` | micronaut-core | micronaut-reactor, micronaut-security | confirmed | Reactor `api` dependency of `reactor-http-client`; security uses it for OAuth and JWKS calls |
| `io.micronaut:micronaut-http-server` | micronaut-core | micronaut-servlet, micronaut-session, micronaut-validation, micronaut-security | confirmed | Servlet `api`; session, validation `compileOnly`; security `compileOnly` |
| `io.micronaut:micronaut-http-server-netty` | micronaut-core | micronaut-session | confirmed | `compileOnly`, optional |
| `io.micronaut:micronaut-http` | micronaut-core | micronaut-session (`api`), micronaut-serialization (`MediaType`, `MessageBodyHandler`) | confirmed | Serialization side named in its Interfaces table only |
| `io.micronaut:micronaut-router` | micronaut-core | micronaut-servlet | confirmed | |
| `io.micronaut:micronaut-websocket` | micronaut-core | micronaut-servlet, micronaut-session | confirmed | Session's is `compileOnly` |
| `io.micronaut:micronaut-core-processor` | micronaut-core | micronaut-servlet, micronaut-serialization, micronaut-validation | confirmed | Compile-time engine used by each annotation processor |
| `io.micronaut:micronaut-inject-java` | micronaut-core | micronaut-serialization | confirmed | Annotation processing |
| `io.micronaut:micronaut-inject` | micronaut-core | micronaut-validation | confirmed | `api`: introspection, AOP, visitor SPI |
| `io.micronaut:micronaut-context` | micronaut-core | micronaut-serialization | confirmed | |
| `io.micronaut.reactor:micronaut-reactor` | micronaut-reactor | micronaut-servlet, micronaut-validation, micronaut-security | confirmed | |
| `io.micronaut.serde:micronaut-serde-api` | micronaut-serialization | micronaut-security | confirmed | |
| `io.micronaut.validation:micronaut-validation` | micronaut-validation | micronaut-security | confirmed | |
| `io.micronaut.session:micronaut-session` | micronaut-session | micronaut-security | confirmed | `compileOnly` in `security-oauth2` |
| `io.micronaut:micronaut-json-core`, `io.micronaut:micronaut-jackson-core` | micronaut-core modules (`json-core`, `jackson-core`), not in core's provides list | micronaut-serialization (both), micronaut-servlet (`jackson-core`) | inferred | Module names in [core › Architecture](../micronaut-core/architecture.md) line up with the consumed names |
| `io.micronaut:micronaut-jackson-databind` | micronaut-core | none documented; serialization substitutes it with `serde-jackson` in its tests | inferred | See [serialization › Architecture](../micronaut-serialization/architecture.md) |
| `io.micronaut:micronaut-core-reactive` | micronaut-core module `core-reactive` | micronaut-validation | inferred | Not in core's provides list |

BOMs (`micronaut-core-bom`, `micronaut-servlet-bom`, `micronaut-reactor-bom`, `micronaut-serde-bom`, `micronaut-validation-bom`, `micronaut-session-bom`, `micronaut-security-bom`) align versions inside each repository; no part is documented as consuming another's BOM.

## Extension points between parts

| Contract | Provider side | Consumer / implementer | Confidence | Source |
|---|---|---|---|---|
| `EmbeddedServer`, `Router`, `RouteExecutor`, `MessageBodyHandlerRegistry` | core | `ServletHttpHandler` and the `*Server` beans of servlet | confirmed | [servlet › Architecture](../micronaut-servlet/architecture.md) |
| `JsonMapper` | core `json-core` | serialization's `io.micronaut.serde.ObjectMapper` extends it; `JacksonJsonMapper` is `@Primary` | confirmed (serialization side states it; core side not read) | [serialization › Interfaces](../micronaut-serialization/interfaces.md) |
| `PropagatedContext`, `StreamingHttpClientRegistry`, `SseClientRegistry` | core | reactor | confirmed | [reactor › Interfaces](../micronaut-reactor/interfaces.md) |
| `TypeElementVisitor`, annotation mappers | core-processor | serde-processor, validation-processor, security-processor | confirmed | each processor page |
| `@Validated` AOP, `Validator` | validation | applications and `security` | confirmed (security consumes the package) | [validation › Interfaces](../micronaut-validation/interfaces.md) |
| `SessionStore<S>`, `HttpSessionIdResolver`, `HttpSessionIdEncoder` | session | host stores such as `micronaut-redis` (outside the system) | not determined for in-system consumers | [session › Interfaces](../micronaut-session/interfaces.md) |
| `HttpLocaleResolver` bean (optional) | core | validation message locale | inferred | [validation › Interfaces](../micronaut-validation/interfaces.md) |
| `ErrorResponseProcessor` bean | core HTTP server | validation `ConstraintExceptionHandler` | inferred | [validation › Interfaces](../micronaut-validation/interfaces.md) |
| `SessionIdResolver`, `SessionPopulator`, `LoginCookieProvider` | security core | `security-csrf` | confirmed (inside security) | [security › Architecture](../micronaut-security/architecture.md) |

## HTTP endpoints

| Endpoint | Provider | Consumers | Notes |
|---|---|---|---|
| `GET /health`, `/beans`, `/routes`, `/env`, `/info`, `/loggers`, `/threaddump`; `POST /refresh`, `/stop` | micronaut-core `management` | none inside the system | Exposed by the host application. Verbs and paths not individually verified. `stop` is disabled by default |
| `POST /login`, `POST` and `GET /logout`, `POST /oauth/access_token`, `POST` and `GET /token_info` | micronaut-security | none inside the system | Paths configurable under `micronaut.security.endpoints.*` |
| `GET /keys` | micronaut-security (`security-jwt`) | external JWT consumers | JWKS document |
| `GET /oauth/login/{provider}`, `GET` and `POST /oauth/callback/{provider}` | micronaut-security (`security-oauth2`) | browsers and OAuth providers | Registered per client |
| `GET /.well-known/oauth-protected-resource` | micronaut-security | external | |

The HTTP routes served by `micronaut-servlet` are those of the host application. The servlet module defines none.

## In-process events

| Event | Publisher | Known consumers | Notes |
|---|---|---|---|
| `SessionCreatedEvent`, `SessionDeletedEvent`, `SessionExpiredEvent`, `SessionDestroyedEvent` | micronaut-session (`InMemorySessionStore`) | none in the system | Published through `ApplicationEventPublisher`. The source lists them as "topics" but they are Micronaut application events |
| `LoginSuccessfulEvent`, `LoginFailedEvent`, `LogoutEvent`, `TokenValidatedEvent`, `AccessTokenGeneratedEvent`, `RefreshTokenGeneratedEvent` | micronaut-security | none in the system | Same mechanism |
| `HttpRequestReceivedEvent`, `HttpRequestTerminatedEvent`, `ServerStartupEvent` | core, published by servlet's handler | not determined | See [servlet › Flows](../micronaut-servlet/flows.md) |

## Unmatched interfaces

**Consumed, no provider in the system (external):**

- `micronaut-core`: Netty artifacts, `reactor-core`, `reactive-streams`, Jackson 3 (`jackson-core`, `jackson-databind`), `jakarta.inject-api`, `jakarta.annotation-api`, `snakeyaml`, `javaparser-symbol-solver-core`, GraalPy artifacts, Sourcegen bytecode writer.
- `micronaut-reactor`: `reactor-core`, `reactor-bom`, `io.micrometer:context-propagation`, `micronaut-rxjava3`.
- `micronaut-servlet`: `jakarta.servlet-api`, `httpcore5`, `tomcat-embed-core`, `undertow-servlet`, Jetty libraries.
- `micronaut-serialization`: Jackson annotations and CBOR, Parsson, Jakarta JSON-P and JSON-B APIs, BSON, SnakeYAML Engine, Oracle JDBC driver, Sourcegen artifacts.
- `micronaut-validation`: `jakarta.validation-api`.
- `micronaut-session`: `micronaut-cache-caffeine`, `reactor-core`, datastore `redis` (via `micronaut-redis`, not accessed by this code).
- `micronaut-security`: `nimbus-jose-jwt`, `micronaut-cache-core`, `micronaut-data-runtime`, an OpenID Connect provider, a remote JWKS endpoint and an LDAP server.

**Provided, no consumer in the system:**

- `micronaut-core`: all management endpoints, `micronaut-function-client`, `micronaut-http-client-jdk`, `micronaut-inject-kotlin`, `micronaut-jackson-databind`, `micronaut-runtime`.
- `micronaut-reactor`: `micronaut-reactor-http-client`.
- `micronaut-servlet`: every artifact (`micronaut-servlet-*`, `micronaut-http-server-{jetty,tomcat,undertow,jdk}`, `micronaut-http-poja-*`). Applications consume them.
- `micronaut-serialization`: every `micronaut-serde-*` artifact except `micronaut-serde-api`.
- `micronaut-validation`: `micronaut-validation-processor`.
- `micronaut-session`: `micronaut-session-bom` and the four session events.
- `micronaut-security`: every artifact except as consumed by applications, and all its HTTP endpoints.

Nothing in the sources shows `micronaut-servlet` consumed by session, security or validation, and none of the parts consume `micronaut-serialization` other than `micronaut-security`. How `micronaut-session` and `micronaut-security` behave under the servlet server is not determined from the sources.
