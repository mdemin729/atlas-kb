---
title: Integration contracts
summary: Contracts between the seven Micronaut parts - shared packages, SPIs, in-process session and security events, HTTP endpoints, config prefixes - with provider, consumers, and a list of unmatched interfaces.
order: 30
sources:
  - micronaut-core/interfaces.md
  - micronaut-servlet/interfaces.md
  - micronaut-reactor/interfaces.md
  - micronaut-serialization/interfaces.md
  - micronaut-validation/interfaces.md
  - micronaut-session/interfaces.md
  - micronaut-security/interfaces.md
  - micronaut-session/flows.md
  - micronaut-security/components/optional-modules.md
---

# Integration contracts

The parts share no database, queue or network API between themselves. Their contracts are Maven packages, Micronaut SPIs (beans and service-loader files), in-process application events and configuration keys. Confidence labels follow [Containers](containers.md).

## Shared packages (provider to consumers)

| Package | Provider | Consumers | Confidence | Notes |
|---|---|---|---|---|
| `io.micronaut:micronaut-http-server` | `micronaut-core` | `micronaut-servlet`, `micronaut-session`, `micronaut-validation`, `micronaut-security` | Confirmed | The server contract (router, `RouteExecutor`, `EmbeddedServer`). Servlet implements it; the others are `compileOnly` or `api` consumers. |
| `io.micronaut:micronaut-http-server-netty` | `micronaut-core` | `micronaut-session` | Confirmed | `compileOnly`; session registers an access-log `LogElementBuilder` for Netty. |
| `io.micronaut:micronaut-http` | `micronaut-core` | `micronaut-session` | Confirmed | `api` dependency. |
| `io.micronaut:micronaut-http-client` | `micronaut-core` | `micronaut-reactor`, `micronaut-security` | Confirmed | `micronaut-reactor-http-client` wraps the registry-resolved client. |
| `io.micronaut:micronaut-router` | `micronaut-core` | `micronaut-servlet` | Confirmed | Routing used by `ServletHttpHandler`. |
| `io.micronaut:micronaut-websocket` | `micronaut-core` | `micronaut-servlet`, `micronaut-session` | Confirmed | Servlet bridges it to Jakarta WebSocket; session saves sessions on WebSocket events. |
| `io.micronaut:micronaut-inject` | `micronaut-core` | `micronaut-validation` | Confirmed | `BeanIntrospection`, AOP, visitor SPI. |
| `io.micronaut:micronaut-context` | `micronaut-core` | `micronaut-serialization` | Confirmed | Bean context for `serde-api`. |
| `io.micronaut:micronaut-core-processor` | `micronaut-core` | `micronaut-serialization`, `micronaut-servlet`, `micronaut-validation` | Confirmed | Compile-time visitor API used by the three annotation processors. |
| `io.micronaut:micronaut-inject-java` | `micronaut-core` | `micronaut-serialization` | Confirmed | Annotation processing. |
| `io.micronaut.reactor:micronaut-reactor` | `micronaut-reactor` | `micronaut-servlet`, `micronaut-validation`, `micronaut-security` | Confirmed | Servlet in `servlet-engine`, validation as `implementation`. |
| `io.micronaut.serde:micronaut-serde-api` | `micronaut-serialization` | `micronaut-security` | Confirmed | `api`/`implementation` in `security`. |
| `io.micronaut.validation:micronaut-validation` | `micronaut-validation` | `micronaut-security` | Confirmed | |
| `io.micronaut.session:micronaut-session` | `micronaut-session` | `micronaut-security` | Confirmed | `compileOnly` in `security-oauth2`; `security-session` needs it. |
| `io.micronaut:micronaut-jackson-core`, `micronaut-json-core`, `micronaut-core-reactive`, `micronaut-management`, `micronaut-http-client-core` | `micronaut-core` (modules exist, not in its `provides`) | `micronaut-servlet`, `micronaut-serialization`, `micronaut-validation`, `micronaut-security` | Inferred | Core's [architecture](../micronaut-core/architecture.md) lists the modules; its `provides` frontmatter does not. |

## Extension points (SPIs)

| SPI | Defined by | Implemented or used by | Confidence | Evidence |
|---|---|---|---|---|
| `EmbeddedServer` | `micronaut-core` | `micronaut-servlet` beans `JettyServer`, `TomcatServer`, `UndertowServer`, `HttpServerEmbeddedServer` | Confirmed | [servlet › Interfaces](../micronaut-servlet/interfaces.md) |
| `ServletWebSocketUpgrader` | `micronaut-servlet` (`servlet-core`) | `servlet-websocket` (`JakartaWebSocketUpgrader`) | Confirmed (same repo) | [servlet › Flows](../micronaut-servlet/flows.md) |
| `PropagatedContext`, `StreamingHttpClientRegistry`, `SseClientRegistry` | `micronaut-core` | `micronaut-reactor` implements or wraps them | Confirmed (reactor names them) | [reactor › Interfaces](../micronaut-reactor/interfaces.md) |
| `TypeElementVisitor`, annotation mappers (service loader) | `micronaut-core` (`core-processor`) | `serde-processor`, `validation-processor`, `security-processor`, `servlet-processor` | Confirmed for serialization and validation; security and servlet are Inferred from their processor descriptions | [serialization › Interfaces](../micronaut-serialization/interfaces.md), [validation › Interfaces](../micronaut-validation/interfaces.md), [security › Architecture](../micronaut-security/architecture.md) |
| `io.micronaut.json.JsonMapper` | `micronaut-core` (`json-core`) | `micronaut-serialization` `ObjectMapper` extends it, `JacksonJsonMapper` is `@Primary` | Inferred (core `provides` does not list `json-core`) | [serialization › Interfaces](../micronaut-serialization/interfaces.md) |
| `MessageBodyHandler`, `MediaType` | `micronaut-core` (`http`) | YAML and CBOR modules of serialization | Inferred | [serialization › Interfaces](../micronaut-serialization/interfaces.md) |
| `SessionStore<S>` | `micronaut-session` | In-memory default (`@Primary`); Redis store from `micronaut-redis` (outside this system) | Confirmed for in-memory | [session › Interfaces](../micronaut-session/interfaces.md) |
| `Session` and request attribute `micronaut.SESSION` | `micronaut-session` | `security-session` (`SessionAuthenticationFetcher`, `SessionLoginHandler`, `HttpSessionSessionIdResolver`) | Inferred: the security page names the integration; session's pages do not name security | [security › Optional modules](../micronaut-security/components/optional-modules.md) |
| `ConstraintExceptionHandler` and `ErrorResponseProcessor` | `micronaut-validation` uses core's `ErrorResponseProcessor` | HTTP 400 mapping in the core server | Inferred | [validation › Interfaces](../micronaut-validation/interfaces.md) |
| `SecurityRule`, `AuthenticationFetcher`, `AuthenticationProvider`, `TokenReader`, `LoginHandler`, `LogoutHandler` | `micronaut-security` | Host application and security add-ons | Confirmed (security pages) | [security › Interfaces](../micronaut-security/interfaces.md) |

## Events

These are in-process `ApplicationEventPublisher` events, not message-broker topics, even though the machine-readable lists use kind `topic`.

| Event | Publisher | Known consumers in this system | Evidence |
|---|---|---|---|
| `io.micronaut.session.event.SessionCreatedEvent`, `SessionDeletedEvent`, `SessionExpiredEvent`, `SessionDestroyedEvent` | `micronaut-session` (`InMemorySessionStore`) | None named in the sources | [session › Interfaces](../micronaut-session/interfaces.md) |
| `LoginSuccessfulEvent`, `LoginFailedEvent`, `LogoutEvent`, `TokenValidatedEvent`, `AccessTokenGeneratedEvent`, `RefreshTokenGeneratedEvent` | `micronaut-security` | None named | [security › Interfaces](../micronaut-security/interfaces.md) |
| `HttpRequestReceivedEvent`, `HttpRequestTerminatedEvent`, `ServerStartupEvent` | `micronaut-servlet` (`ServletHttpHandler`, `AbstractServletServer`) | None named (core's discovery publisher reacts to `ServerStartupEvent`) | [servlet › Flows](../micronaut-servlet/flows.md) |

## HTTP endpoints

All are registered inside the host application when bean conditions hold; there is no standalone service.

| Endpoint | Provider | Notes |
|---|---|---|
| `GET /health`, `GET /info` and other management endpoints (`env`, `beans`, `routes`, `loggers`, `refresh`, `threaddump`, `stop`) | `micronaut-core` (`micronaut-management`) | Path prefix not determined; see [core › Interfaces](../micronaut-core/interfaces.md) |
| `POST /login`, `POST /logout`, `GET /logout`, `POST /oauth/access_token`, `POST /token_info`, `GET /token_info` | `micronaut-security` | Paths configurable under `micronaut.security.endpoints.*` |
| `GET /keys` | `micronaut-security` (`security-jwt`) | JWKS document |
| `GET /oauth/login/{provider}`, `GET /oauth/callback/{provider}` (also POST) | `micronaut-security` (`security-oauth2`) | Registered dynamically per client |
| `GET /.well-known/oauth-protected-resource` | `micronaut-security` (`security-oauth2`) | |

Controller routes of the host application are served by core's Netty server or by a `micronaut-servlet` runtime; neither defines application routes.

## Configuration contracts

| Prefix or key | Owner | Read by |
|---|---|---|
| `micronaut.server.*` (`max-request-size`, `ssl.*`, `http-version`), `micronaut.lifecycle.graceful-shutdown.enabled` | `micronaut-core` | `micronaut-servlet` ([servlet › Interfaces](../micronaut-servlet/interfaces.md)) |
| `micronaut.server.locale-resolution.session-attribute` | `micronaut-core` | `micronaut-session` activates `SessionLocaleResolver` |
| `reactor.*` | `micronaut-reactor` | Reactor module only |
| `micronaut.serde.*`, `micronaut.serialization.*` and format prefixes | `micronaut-serialization` | Format modules |
| `micronaut.validator.enabled` | `micronaut-validation` | Validation package-level `@Requires` |
| `micronaut.session.*` (`http.cookie`, `http.header`) | `micronaut-session` | Strategies and filter |
| `micronaut.security.*` | `micronaut-security` | All security modules |
| `micronaut.servlet.*`, `micronaut.server.{jetty,tomcat,undertow,jdk}`, `poja.apache` | `micronaut-servlet` | Servlet modules |

## Unmatched interfaces

**Consumed here, provided by no source in this system** (external libraries and services):

| Consumer | Interface |
|---|---|
| `micronaut-core` | `io.netty:netty-codec-http`, `io.projectreactor:reactor-core`, `jakarta.inject:jakarta.inject-api`, `jakarta.annotation:jakarta.annotation-api`, `tools.jackson.core:jackson-databind`, `org.yaml:snakeyaml`, `org.graalvm.python:python`, `micronaut-sourcegen-bytecode-writer` |
| `micronaut-reactor` | `io.projectreactor:reactor-core`, `reactor-bom`, `io.micrometer:context-propagation`, `io.micronaut.rxjava3:micronaut-rxjava3` |
| `micronaut-serialization` | Jackson annotations and CBOR, `snakeyaml-engine`, `jakarta.json`, `jakarta.json.bind`, `parsson`, `org.mongodb:bson`, `ojdbc`, `micronaut-sourcegen-*` |
| `micronaut-servlet` | `jakarta.servlet:jakarta.servlet-api`, `httpcore5`, `tomcat-embed-core`, `undertow-servlet`, Jetty libraries; `micronaut-jackson-core` (inferred core module) |
| `micronaut-session` | `io.micronaut.cache:micronaut-cache-caffeine`, `io.projectreactor:reactor-core`, datastore `redis` (only through `micronaut-redis`) |
| `micronaut-validation` | `jakarta.validation:jakarta.validation-api`, `micronaut-core-reactive` (inferred core module) |
| `micronaut-security` | `com.nimbusds:nimbus-jose-jwt`, `micronaut-cache-core`, `micronaut-data-runtime`, services: LDAP server, OpenID Connect provider, remote JWKS endpoint |

**Provided here, consumed by no other source** (they are for host applications): the management endpoints `GET /health` and `GET /info`; `micronaut-function-web`, `micronaut-http-client-jdk`, `micronaut-inject-kotlin`, `micronaut-jackson-databind` from core; `micronaut-reactor-http-client`; all `micronaut-security-*` artifacts except those named above and all security HTTP endpoints; the remaining `micronaut-serde-*` format modules and `serde-processor`; all `micronaut-servlet` artifacts; the four session events and `micronaut-session-bom`; `micronaut-validation-processor`.

**Not matched by name but plausible:** security's `security-session` module and `micronaut-session` (named only on the security side beyond the package match); the Redis datastore, which the session guide attributes to a module outside this system.
