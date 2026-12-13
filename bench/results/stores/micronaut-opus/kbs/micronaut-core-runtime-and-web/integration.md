---
title: Integration contracts
summary: Every contract between the parts — shared Maven artifacts, in-process SPIs and beans, server filters and request attributes, events, HTTP endpoints and conventions — plus the interfaces no part matches.
order: 30
sources:
  - micronaut-core/interfaces.md
  - micronaut-core/components/http-server.md
  - micronaut-core/components/management.md
  - micronaut-servlet/interfaces.md
  - micronaut-servlet/architecture.md
  - micronaut-servlet/development.md
  - micronaut-reactor/interfaces.md
  - micronaut-serialization/interfaces.md
  - micronaut-serialization/flows.md
  - micronaut-validation/interfaces.md
  - micronaut-validation/components/method-validation-and-http.md
  - micronaut-session/interfaces.md
  - micronaut-session/components/http-session-filter.md
  - micronaut-session/components/binding-and-integrations.md
  - micronaut-security/interfaces.md
  - micronaut-security/components/security-core.md
  - micronaut-security/components/session-and-csrf.md
---

# Integration contracts

All the contracts in this system are **in-process**: Maven artifacts on one classpath, beans and SPIs in one `ApplicationContext`, and request attributes on one `HttpRequest`. None of the parts calls another over the network. The only network interfaces are the HTTP routes that parts mount in the host application, and the outbound calls security makes to identity systems.

## How relationships were matched

1. The `provides` and `consumes` lists in every source's `interfaces.md` frontmatter were joined on identical kind and name. This produced 42 package matches (listed in the [Shared libraries](#shared-libraries-maven-artifacts) table).
2. The body text of the interface and component pages was then searched for contracts that names alone do not show: SPIs, request attributes, filter phases, beans that one part supplies and another looks up.
3. **Confirmed** means both sides document the contract, or one side names the other part's artifact or type unambiguously. **Inferred** means the names line up only by convention, or only one side mentions it loosely. The relationship IDs (R1–R24) refer to the table in [Containers](containers.md#relationships).

## Shared libraries (Maven artifacts)

Every consumer below declares the artifact in its own build. "Optional" means `compileOnly`, so the integration switches on only when the host application adds the artifact.

### Provided by micronaut-core (`io.micronaut:*`)

| Artifact | Consumers (scope) | Used for | Confidence |
|---|---|---|---|
| `micronaut-core` | reactor | `MutableConversionService`, `TypeConverterRegistrar`, `PropagatedContext`, `ReactorPropagation` | confirmed |
| `micronaut-inject` | reactor (transitive), validation (`api`) | Bean annotations, `BeanIntrospection`, `ExecutableMethod`, `BeanDefinitionValidator` | confirmed |
| `micronaut-aop` | validation (transitive), security (`api` of annotations) | `MethodInterceptor`, `@Around` for `ValidatingInterceptor`, `@Secured`, `@RunAs` | confirmed |
| `micronaut-context` | serialization | DI container, `@ConfigurationProperties` | confirmed |
| `micronaut-core-reactive` | validation (`api`) | `Publishers` helpers | confirmed |
| `micronaut-core-processor` | servlet, serialization, validation (all `compileOnly` in processors) | Compile-time AST APIs for their visitors | confirmed |
| `micronaut-inject-java` | servlet (`api` of `micronaut-http-poja-test` only) | Test support | confirmed |
| `micronaut-http` | serialization (transitive), session (`api`), security (`api` of reporting, html-sanitizer) | `MediaType`, `MessageBodyHandler`, cookies, filter API | confirmed |
| `micronaut-router` | servlet, security (`api` of session module) | Route matching | confirmed |
| `micronaut-http-server` | servlet (`api`), session (optional), validation (optional), security (optional) | `RequestLifecycle`, `ExceptionHandler`, `ErrorResponseProcessor`, `HttpServerConfiguration`, `HttpLocaleResolver` | confirmed |
| `micronaut-http-server-netty` | session (optional) | Access-log element types | confirmed |
| `micronaut-http-netty` | servlet (optional), security (optional in oauth2) | Recognise Netty client streamed responses; `NettyHttpBodyReleaser` | confirmed (security lists it only in body text) |
| `micronaut-http-client` | reactor (`api` of reactor-http-client) | Clients and client registries that the Reactor bridges wrap | confirmed |
| `micronaut-http-client-core` | security (optional; `implementation` in ojdbc-extensions) | JWKS client, OAuth clients, token propagation filters | confirmed |
| `micronaut-http-client-jdk` | security (`micronaut-security-aot`) | Build-time fetch of OIDC metadata and JWKS | confirmed |
| `micronaut-websocket` | reactor (transitive), servlet (`api` of servlet-websocket), session (optional), security (optional) | `WebSocketClient`, `@ServerWebSocket`, `WebSocketEvent` | confirmed |
| `micronaut-json-core` | serialization (`api`), servlet (optional) | `JsonMapper`, `JsonNode`, `JsonStreamConfig` | confirmed |
| `micronaut-jackson-core` | serialization, servlet (`servlet-engine`) | Jackson 3 streaming bridge | confirmed |
| `micronaut-management` | serialization (optional), security (optional) | Health serdes; sensitive-endpoint rule | confirmed |
| `micronaut-discovery-core` | servlet (optional) | Service discovery abstractions | confirmed |
| `micronaut-http-server-tck` | servlet (test suites) | Shared HTTP server compatibility tests | confirmed (test only) |

Sources: [micronaut-core › Interfaces](../micronaut-core/interfaces.md), [micronaut-reactor › Interfaces](../micronaut-reactor/interfaces.md), [micronaut-servlet › Interfaces](../micronaut-servlet/interfaces.md), [micronaut-serialization › Interfaces](../micronaut-serialization/interfaces.md), [micronaut-validation › Interfaces](../micronaut-validation/interfaces.md), [micronaut-session › Interfaces](../micronaut-session/interfaces.md), [micronaut-security › Interfaces](../micronaut-security/interfaces.md), [micronaut-servlet › Development](../micronaut-servlet/development.md).

micronaut-core consumes one artifact from this system: `io.micronaut.validation:micronaut-validation`, as an optional `compileOnly` integration ([micronaut-core › Interfaces](../micronaut-core/interfaces.md)). It is not in core's frontmatter, so the name join missed it.

### Provided by the other parts

| Artifact | Provider | Consumers | Used for | Confidence |
|---|---|---|---|---|
| `io.micronaut.reactor:micronaut-reactor` | micronaut-reactor | servlet (`servlet-core`, `servlet-engine`), validation (`implementation`), security (all modules) | `Flux`/`Mono` conversion, Reactor hooks for `PropagatedContext` | confirmed |
| `io.micronaut.serde:micronaut-serde-api` | micronaut-serialization | security (core module) | Serialization of security types | confirmed |
| `io.micronaut.validation:micronaut-validation` | micronaut-validation | security (core module, password module), core (optional) | Bean validation | confirmed |
| `io.micronaut.session:micronaut-session` | micronaut-session | security (`api` of `micronaut-security-session`; `compileOnly` in oauth2 and csrf) | Session store and request session | confirmed |

## In-process contracts (SPIs, beans, filters)

These contracts are what the artifact dependencies are actually for. Each row names the type that one part defines and another implements or reads.

| Contract | Defined by | Implemented / used by | What happens | Confidence | Evidence |
|---|---|---|---|---|---|
| `io.micronaut.json.JsonMapper` bean | core (`json-core`) | serialization: `ObjectMapper` beans per format; `JacksonJsonMapper` is `@Primary` | Micronaut HTTP body handling and application code get serialization's mapper instead of Jackson Databind | confirmed | [micronaut-serialization › Architecture](../micronaut-serialization/architecture.md) |
| `io.micronaut.json.JsonMapperSupplier` (ServiceLoader) | core | serialization: `SerdeJsonMapperSupplier` returns `ObjectMapper.getDefault()` | Non-DI lookups of `JsonMapper` resolve to serialization | confirmed | [micronaut-serialization › Runtime flows](../micronaut-serialization/flows.md) |
| `MessageBodyHandler` for `application/cbor`, `application/yaml`, `application/x-yaml` | core (`http`) | serialization (`CborMessageHandler`, `YamlMessageHandler`) | Extra request/response media types in the host server | confirmed | [micronaut-serialization › Interfaces](../micronaut-serialization/interfaces.md) |
| `TypeConverterRegistrar` (ServiceLoader) | core | reactor: `ReactorConverterRegistrar` | Conversion service turns any `Publisher` into `Flux`/`Mono` | confirmed | [micronaut-reactor › Interfaces](../micronaut-reactor/interfaces.md) |
| `ReactiveClientResultTransformer` | core (`http-client`) | reactor: `ReactorReactiveClientResultTransformer` | Declarative clients returning `Mono`/`Flux` complete empty on 404 | confirmed | [micronaut-reactor › Interfaces](../micronaut-reactor/interfaces.md) |
| Client registries (`StreamingHttpClientRegistry`, `SseClientRegistry`, `ProxyHttpClientRegistry`, `WebSocketClientRegistry`) | core | reactor `Reactor*ClientFactory` beans | Reactor clients are always bridges over a resolved Micronaut client | confirmed | [micronaut-reactor › Architecture](../micronaut-reactor/architecture.md) |
| `PropagatedContext` | core (`micronaut-core`, `context-propagation`) | reactor (schedule hook or Micrometer accessor); security (`SecurityFilter` re-binds it around fetchers and rules) | Request-scoped context survives Reactor thread switches | confirmed | [micronaut-reactor › Runtime flows](../micronaut-reactor/flows.md), [micronaut-security › Architecture](../micronaut-security/architecture.md) |
| `BeanDefinitionValidator` | core (`inject`) | validation: `DefaultValidator` | Constrained beans, injection points and `@ConfigurationProperties` are validated on creation | confirmed | [micronaut-validation › Method validation and HTTP](../micronaut-validation/components/method-validation-and-http.md) |
| `AnnotatedElementValidator` (ServiceLoader) | core (`inject`) | validation: `DefaultAnnotatedElementValidator` | Compiler checks annotation values | confirmed | [micronaut-validation › Interfaces](../micronaut-validation/interfaces.md) |
| `TypeElementVisitor`, `AnnotationMapper`, `AnnotationRemapper`, `AnnotationTransformer` (ServiceLoader) | core (`core-processor`, `inject`) | serialization, validation, servlet (`servlet-processor`), security (`security-processor`) | Each part's processor runs inside the application's Micronaut compiler | confirmed | [Flows › Compile time](flows.md#5-compile-time-assembling-one-application-from-several-processors) |
| `ExceptionHandler<ConstraintViolationException, HttpResponse<?>>` | core (`http-server`) | validation: `ConstraintExceptionHandler` | `RequestLifecycle` error handling turns violations into 400 via `ErrorResponseProcessor` | confirmed | [micronaut-validation › Method validation and HTTP](../micronaut-validation/components/method-validation-and-http.md), [micronaut-core › HTTP server](../micronaut-core/components/http-server.md) |
| `HttpLocaleResolver` / `HttpAbstractLocaleResolver` | core (`http-server`) | session (`SessionLocaleResolver`), security (`LocaleClaimHttpLocaleResolver`), validation (`HttpInterpolatorLocaleResolver` consumes it) | Request locale from session attribute or token claim; violation messages in that locale | confirmed | [Cross-cutting › Locale](cross-cutting.md#request-locale) |
| Server filters at `ServerFilterPhase.SESSION` and `ServerFilterPhase.SECURITY` | core (`http`, filter API) | session (`HttpSessionFilter`), security (`SecurityFilter`); also `CsrfFilter` (phase not stated) | Filters run by `RequestLifecycle` on every transport | confirmed (names); relative order **not determined** from the sources | [micronaut-session › HTTP session filter](../micronaut-session/components/http-session-filter.md), [micronaut-security › Core module](../micronaut-security/components/security-core.md) |
| Request attribute `micronaut.SESSION` and `SessionForRequest` | session | security (`SessionAuthenticationFetcher`, `SessionLoginHandler`, `SessionCsrfTokenRepository`, OAuth `Session*Persistence`) | Security reads and writes the session that the session filter attached | confirmed | [micronaut-session › Interfaces](../micronaut-session/interfaces.md), [micronaut-security › Session and CSRF](../micronaut-security/components/session-and-csrf.md) |
| `SessionStore` | session | security (`SessionLogoutHandler` deletes from it) | Session lifecycle shared by both parts | confirmed | [micronaut-security › Session and CSRF](../micronaut-security/components/session-and-csrf.md) |
| `SessionIdResolver` | security (core module) | security's own session module (`HttpSessionSessionIdResolver`) returning the micronaut-session ID | Security code can identify the HTTP session | confirmed | [micronaut-security › Core module](../micronaut-security/components/security-core.md) |
| `EndpointSensitivityHandler` | core (`management`) | security (provides one) | Sensitive management endpoints are authorized by security instead of a blanket 401 | confirmed | [micronaut-core › Management endpoints](../micronaut-core/components/management.md) |
| `LogElementBuilder` (Netty access log) and channel attribute `RoutingInBoundHandler.ACCESS_LOG_REQUEST_ATTRIBUTE` | core (`http-server-netty`) | session (`SessionLogElementBuilder`, token `u`) | Session ID in Netty access logs | confirmed | [micronaut-core › HTTP server](../micronaut-core/components/http-server.md), [micronaut-session › Binding and integrations](../micronaut-session/components/binding-and-integrations.md) |
| `HttpServerConfiguration` replacement and `EmbeddedServer` | core (`http-server`) | servlet runtimes (`@Replaces(HttpServerConfiguration.class)`; `JettyServer`, `TomcatServer`, `UndertowServer`, JDK server) | One transport per application | confirmed | [micronaut-servlet › Architecture](../micronaut-servlet/architecture.md) |
| `RequestLifecycle` / `ResponseLifecycle` | core (`http-server`) | servlet (`ServletRequestLifecycle`), core Netty (`NettyRequestLifecycle`) | Same routing, filter, error and body semantics on every transport | confirmed | [micronaut-servlet › Architecture](../micronaut-servlet/architecture.md), [micronaut-core › HTTP server](../micronaut-core/components/http-server.md) |

## Events

All events are in-process Micronaut `ApplicationEvent`s, published through `ApplicationEventPublisher`. None of them is a message-broker topic.

| Event | Publisher | Known consumers in this system | Evidence |
|---|---|---|---|
| `io.micronaut.session.event.SessionCreatedEvent`, `SessionDeletedEvent`, `SessionExpiredEvent`, `SessionDestroyedEvent` | session (`InMemorySessionStore`) | None documented. Application listeners only | [micronaut-session › Session core and store](../micronaut-session/components/session-core.md) |
| `LoginSuccessfulEvent`, `LoginFailedEvent`, `LogoutEvent`, `TokenValidatedEvent`, `AccessTokenGeneratedEvent`, `RefreshTokenGeneratedEvent` | security | None documented outside security. Application listeners only | [micronaut-security › Interfaces](../micronaut-security/interfaces.md) |
| `HttpRequestReceivedEvent`, `HttpRequestTerminatedEvent` | core Netty server (`RoutingInBoundHandler`), servlet (`ServletHttpHandler`) | Not determined from the sources | [micronaut-core › HTTP server](../micronaut-core/components/http-server.md), [micronaut-servlet › Runtime flows](../micronaut-servlet/flows.md) |
| `ServerStartupEvent`, `ServerShutdownEvent` | servlet runtimes | Not determined | [micronaut-servlet › Runtime flows](../micronaut-servlet/flows.md) |
| `WebSocketEvent` (`WebSocketMessageProcessedEvent`, `WebSocketSessionClosedEvent`) | core WebSocket implementation (inferred from the type's package; the publisher is not described in core's knowledge base) | session (`SessionWebSocketEventListener` saves modified sessions) | [micronaut-session › Binding and integrations](../micronaut-session/components/binding-and-integrations.md) |

## HTTP endpoints mounted in the host application

No part runs a server of its own, so these routes appear only in applications that include the module. Paths are defaults and most can be configured.

| Endpoint | Provided by | Notes | Evidence |
|---|---|---|---|
| `GET /health`, `GET /health/{selector}`, `GET /info`, `GET /beans`, `GET /env`, `GET /loggers`, `POST /loggers/{name}`, `GET /routes`, `POST /refresh`, `POST /stop`, `GET /threaddump` | core (`micronaut-management`) | Sensitive by default; with security present, authorization goes through `SensitiveEndpointRule` (R16) | [micronaut-core › Management endpoints](../micronaut-core/components/management.md) |
| `GET /pythonpool` | core (`context-python`) | Sensitive by default | [micronaut-core › Interfaces](../micronaut-core/interfaces.md) |
| `GET /dev`, `POST /dev/reload` | core (`micronaut-dev`) | Dev mode only; access token and same origin | [micronaut-core › Dev mode](../micronaut-core/components/dev-mode.md) |
| `POST /login`, `POST /logout`, `POST /oauth/access_token`, `POST /token_info` | security (core module) | Each exists only when its handler beans exist | [micronaut-security › Core module](../micronaut-security/components/security-core.md) |
| `GET /keys` | security (`micronaut-security-jwt`) | JWKS of the app's `JwkProvider` beans | [micronaut-security › JWT module](../micronaut-security/components/security-jwt.md) |
| `GET /oauth/login/{provider}`, `GET`/`POST /oauth/callback/{provider}`, `GET /oauth/logout`, `GET /.well-known/oauth-protected-resource`, optional proxies `GET /.well-known/openid-configuration` and `GET /.well-known/oauth-authorization-server` | security (`micronaut-security-oauth2`) | Registered per configured OAuth client | [micronaut-security › OAuth 2.0 / OpenID Connect module](../micronaut-security/components/security-oauth2.md) |

No part in this system calls any of these endpoints. Their consumers are browsers, operators and other services outside the system.

## HTTP conventions shared through the host application

| Convention | Owner | Other parts that touch it | Evidence |
|---|---|---|---|
| `SESSION` cookie (Base64 ID, `HttpOnly`); `Authorization-Info` / `X-Auth-Token` headers | session | security in `session` mode relies on them through the session filter | [micronaut-session › HTTP session filter](../micronaut-session/components/http-session-filter.md) |
| `Authorization: Bearer`, cookies `JWT`, `JWT_REFRESH_TOKEN`, `OAUTH2_STATE`, `OPENID_NONCE`, `OAUTH2_PKCE`, `__Host-csrfToken`; header `X-CSRF-TOKEN`; form field `csrfToken`; `Reporting-Endpoints` | security | — | [micronaut-security › Interfaces](../micronaut-security/interfaces.md) |
| 400 for an undecodable session ID; 400 for constraint violations; 401/403 for security rejection; 421 for a non-local `Host` on loopback; 403 for `@SameOrigin` violations | session; validation; security; core | All come back through the same `RequestLifecycle` error path | [Cross-cutting › Error responses](cross-cutting.md#error-responses) |

## Shared data stores

No part owns a database, queue or cache server. The one piece of data that two parts share is the **HTTP session**. micronaut-session owns its storage; micronaut-security writes `Authentication`, CSRF tokens and OAuth state/nonce/PKCE into it. See [Data](data.md).

## Unmatched interfaces

### Consumed by a part, provided by no part in this system

| Consumer | Interface | Notes |
|---|---|---|
| micronaut-core | `io.netty:*` codecs and handlers, `io.netty.contrib:netty-codec-multipart-core`, `tools.jackson.core:jackson-core`/`jackson-databind`, `com.fasterxml.jackson.core:jackson-annotations`, `org.reactivestreams:reactive-streams`, `io.projectreactor:reactor-core`, `jakarta.inject-api`, `jakarta.annotation-api`, `org.jspecify:jspecify`, `org.slf4j:slf4j-api`, GraalPy (`org.graalvm.python:*`, `org.graalvm.polyglot:tools`), `javaparser-symbol-solver-core`, KSP, Groovy, `io.methvin:directory-watcher`, `io.micronaut.sourcegen:*` | Third-party libraries; Micronaut Sourcegen is a separate Micronaut project outside this system |
| micronaut-reactor | `io.projectreactor:reactor-core`, `reactor-bom`, `io.micrometer:context-propagation` (optional), `io.reactivex.rxjava3:rxjava` (optional), `io.micronaut.tracing:micronaut-tracing-brave-http` (`compileOnly`, unused) | External |
| micronaut-servlet | Jetty, Tomcat, Undertow, Jakarta Servlet/WebSocket APIs, Logback access, `httpcore5`, `io.micronaut:micronaut-reflection` | `micronaut-reflection` has the `io.micronaut` group, and core's architecture lists a `reflection` module. But core's `interfaces.md` does not list it as a published artifact, so the match is **inferred** only |
| micronaut-serialization | `jackson-annotations`, `jackson-dataformat-cbor`, Jakarta JSON-P/JSON-B APIs, Parsson, `org.mongodb:bson`, `snakeyaml-engine`, Woodstox, `ojdbc8`, `io.micronaut.sourcegen:*` | External |
| micronaut-validation | `jakarta.validation:jakarta.validation-api` | External; security consumes the same API |
| micronaut-session | `io.micronaut.cache:micronaut-cache-caffeine`, `com.github.ben-manes.caffeine:caffeine`, `io.projectreactor:reactor-core` (declared, unused) | Micronaut Cache is outside this system |
| micronaut-security | `com.nimbusds:nimbus-jose-jwt`, OWASP HTML sanitizer, Bouncy Castle, `ojdbc-provider-common`, `jakarta.validation-api`, `io.micronaut.cache:micronaut-cache-core` (optional), `io.micronaut.data:micronaut-data-runtime` (optional), Micronaut AOT core API, `jackson-databind` (`compileOnly`) | External libraries and other Micronaut projects |
| micronaut-security | `GET {issuer}/.well-known/openid-configuration`, `GET {issuer}/.well-known/oauth-authorization-server`, `GET /userinfo`, authorization, token and end-session endpoints, JWKS URLs | Provided by external identity providers. Security's own `/.well-known/*` proxy routes forward to them |
| micronaut-security | LDAP directory; Oracle Database | External systems |

### Provided by a part, consumed by no other part in this system

| Provider | Interface | Notes |
|---|---|---|
| micronaut-core | Management, Python pool and dev endpoints (`GET /health` ... `POST /dev/reload`) | Consumed by operators and tools outside the system |
| micronaut-core | `micronaut-http-tck`, `micronaut-http-client-tck`, `micronaut-http-validation`, `micronaut-buffer-netty`, `micronaut-http-netty-http3`, `micronaut-function-web`, `micronaut-graal`, `micronaut-inject-kotlin`, `micronaut-context-python-netty`, `micronaut-dev*`, `micronaut-runtime-osx` | Only `micronaut-http-server-tck` is known to be used by servlet. reactor and servlet also use `micronaut-graal` as an annotation processor, according to their body text (not in their frontmatter) |
| micronaut-reactor | `io.micronaut.reactor:micronaut-reactor-http-client` | For applications |
| micronaut-servlet | All `io.micronaut.servlet:*` runtime artifacts; SPIs `ServletHttpHandler`, `ServletWebSocketUpgrader`, `SSLSessionProvider` | For applications. security's Tomcat test suite is the only inferred internal user (R23) |
| micronaut-serialization | Format modules (`micronaut-serde-jackson`, `-jsonp`, `-jsonb`, `-bson`, `-jackson-cbor`, `-yaml`, `-stax-xml`, `-woodstox-xml`, `-properties`, `-protobuf`, `-oracle-jdbc-json`), `micronaut-serde-processor`, `micronaut-serde-tck-tests`; SPIs `jakarta.json.spi.JsonProvider`, `jakarta.json.bind.spi.JsonbProvider` | security depends only on `micronaut-serde-api`. Which format module a security application uses is the application's choice; security has a `test-suite-serde` and a Jackson Databind variant ([micronaut-security › Development](../micronaut-security/development.md)) |
| micronaut-validation | `io.micronaut.validation:micronaut-validation-processor` | For application builds |
| micronaut-session | `SessionStore`, `Session`, `SessionIdGenerator`, `HttpSessionIdStrategy` SPIs; the four `Session*Event`s | security uses `Session`, `SessionStore` and the request attribute (see above) but implements none of the SPIs. Alternative stores such as Micronaut Redis are outside the system |
| micronaut-security | All `micronaut-security-*` artifacts and its HTTP endpoints | For applications |
