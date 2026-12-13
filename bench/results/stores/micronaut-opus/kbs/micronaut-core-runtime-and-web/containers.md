---
title: Containers
summary: C4 level 2 — the seven library repositories as parts of one Micronaut application, grouped into foundation, transport, shared runtime and web-feature layers, with every dependency between them and its confidence.
order: 20
sources:
  - micronaut-core/architecture.md
  - micronaut-core/interfaces.md
  - micronaut-core/components/http-server.md
  - micronaut-servlet/architecture.md
  - micronaut-servlet/interfaces.md
  - micronaut-servlet/development.md
  - micronaut-reactor/architecture.md
  - micronaut-reactor/interfaces.md
  - micronaut-serialization/architecture.md
  - micronaut-serialization/interfaces.md
  - micronaut-validation/architecture.md
  - micronaut-validation/interfaces.md
  - micronaut-session/architecture.md
  - micronaut-session/interfaces.md
  - micronaut-security/architecture.md
  - micronaut-security/interfaces.md
  - micronaut-security/components/security-core.md
  - micronaut-security/components/session-and-csrf.md
  - micronaut-security/development.md
---

# Containers

In C4 terms each source repository is a "container". None of them is deployed on its own, though. All seven are library sets that end up as JARs on the classpath of **one** Micronaut application, and their beans live in that application's single `ApplicationContext`. The arrows below are build dependencies (Maven artifacts) plus the in-process contracts that go with them (beans, SPIs, filters, request attributes). They are not network calls.

## The parts

| Part | Maven group, version | Responsibility | Knowledge base |
|---|---|---|---|
| micronaut-core | `io.micronaut`, 5.3.0 | Compile-time DI and AOP, configuration, the transport-neutral HTTP model, router and `RequestLifecycle`, the Netty server and client, the JDK client, `JsonMapper` abstraction, management endpoints, Python beans, dev mode | [micronaut-core](../micronaut-core/index.md) |
| micronaut-servlet | `io.micronaut.servlet`, 6.2.3 | Alternative HTTP transports instead of Netty: embedded Jetty, Tomcat, Undertow, the JDK `HttpServer`, WAR deployment and POJA, all on one `ServletHttpHandler` pipeline | [micronaut-servlet](../micronaut-servlet/index.md) |
| micronaut-reactor | `io.micronaut.reactor`, 4.3.0 | `Publisher` to `Flux`/`Mono` converters, `PropagatedContext` propagation across Reactor threads, Reactor-typed HTTP/SSE/WebSocket clients | [micronaut-reactor](../micronaut-reactor/index.md) |
| micronaut-serialization | `io.micronaut.serde`, 3.2.6 | Reflection-free `ObjectMapper`/`JsonMapper` implementation with generated serdes; JSON, BSON, CBOR, YAML, XML, properties, Protobuf, Oracle JSON; Jakarta JSON-P/JSON-B providers | [micronaut-serialization](../micronaut-serialization/index.md) |
| micronaut-validation | `io.micronaut.validation`, 5.2.1 | Reflection-free Jakarta Bean Validation: compile-time processor, `ValidatingInterceptor`, bean-creation validation, HTTP 400 exception handler | [micronaut-validation](../micronaut-validation/index.md) |
| micronaut-session | `io.micronaut.session`, 5.2.0 | HTTP sessions: `HttpSessionFilter`, cookie/header ID strategies, `SessionStore` SPI with a Caffeine in-memory default, `@SessionValue` binding, session events | [micronaut-session](../micronaut-session/index.md) |
| micronaut-security | `io.micronaut.security`, 5.5.4 | `SecurityFilter`, security rules, authentication providers, login/logout/token endpoints, JWT/JWKS, OAuth 2.0/OIDC client, session authentication, CSRF, LDAP, password encoding | [micronaut-security](../micronaut-security/index.md) |

Versions come from each source's `gradle.properties`, as cited on its index page.

## Grouping

These groups are **logical layers drawn from the dependency direction**. The sources describe no deployment or team split: every part is released from its own `micronaut-projects` repository and consumed as a library.

- **Foundation.** `micronaut-core` sits below everything. Every other part depends on its artifacts, and none of them is a dependency of core except one optional `compileOnly` on micronaut-validation (see R14).
- **HTTP transport.** Netty (`micronaut-http-server-netty`, inside core) is the default server. `micronaut-servlet` replaces it. Each servlet runtime's configuration `@Replaces(HttpServerConfiguration.class)`, and only one runtime is expected per application ([micronaut-servlet › Architecture](../micronaut-servlet/architecture.md)).
- **Shared runtime services.** `micronaut-reactor`, `micronaut-serialization` and `micronaut-validation` are used by the web-feature parts and by applications.
- **Web features.** `micronaut-session` and `micronaut-security` add server filters, controllers and HTTP conventions to the host application. Security builds on session.

## Container diagram

```mermaid
flowchart TD
  subgraph web["Web features"]
    security["micronaut-security"]
    session["micronaut-session"]
  end
  subgraph shared["Shared runtime services"]
    reactor["micronaut-reactor"]
    serde["micronaut-serialization"]
    validation["micronaut-validation"]
  end
  subgraph transport["HTTP transport"]
    servlet["micronaut-servlet<br/>Jetty, Tomcat, Undertow, JDK, WAR, POJA"]
  end
  subgraph foundation["Foundation"]
    core["micronaut-core<br/>DI, AOP, router, RequestLifecycle,<br/>Netty server and client, json-core"]
  end

  security -->|"session store, session fetcher"| session
  security -->|"micronaut-reactor"| reactor
  security -->|"micronaut-serde-api"| serde
  security -->|"micronaut-validation"| validation
  security -->|"http, http-server, router, client, management"| core
  session -->|"http, optional http-server, netty, websocket"| core
  validation -->|"micronaut-reactor"| reactor
  validation -->|"inject, aop, optional http-server"| core
  serde -->|"context, json-core, jackson-core, http"| core
  servlet -->|"micronaut-reactor"| reactor
  servlet -->|"http-server, router, websocket"| core
  reactor -->|"core, inject, http-client, websocket"| core
  core -.->|"optional compileOnly"| validation
```

Dashed means `compileOnly` / optional at run time.

## Relationships

Confidence follows the rule in [Integration](integration.md#how-relationships-were-matched). "Confirmed" means the artifact name or contract matches on both sides, or one side names the other part unambiguously. "Inferred" means the names line up only by convention, or only one side mentions the relationship and does so loosely.

| # | Relationship | From | To | Mechanism | Confidence | Evidence |
|---|---|---|---|---|---|---|
| R1 | Uses conversion service, `PropagatedContext`, `ReactorPropagation`, bean annotations; registers a `TypeConverterRegistrar` | micronaut-reactor | micronaut-core | packages `micronaut-core`, `micronaut-inject` | confirmed | [micronaut-reactor › Interfaces](../micronaut-reactor/interfaces.md), [micronaut-core › Interfaces](../micronaut-core/interfaces.md) |
| R2 | Wraps the Micronaut HTTP, streaming, SSE, proxy and WebSocket clients in `Bridged*` adaptors | micronaut-reactor | micronaut-core | packages `micronaut-http-client`, `micronaut-websocket` (transitive) | confirmed | [micronaut-reactor › Reactor HTTP client module](../micronaut-reactor/components/reactor-http-client.md), [micronaut-core › HTTP client](../micronaut-core/components/http-client.md) |
| R3 | Runs Micronaut's `RequestLifecycle` / `RouteExecutor` on servlet, JDK and POJA transports; replaces `HttpServerConfiguration` | micronaut-servlet | micronaut-core | packages `micronaut-http-server`, `micronaut-router`; optional `micronaut-json-core`, `micronaut-discovery-core`, `micronaut-http-netty` | confirmed | [micronaut-servlet › Architecture](../micronaut-servlet/architecture.md), [micronaut-core › HTTP server](../micronaut-core/components/http-server.md) |
| R4 | WebSocket endpoints over Jakarta WebSocket; JSON in the servlet engine; compile-time processor | micronaut-servlet | micronaut-core | packages `micronaut-websocket`, `micronaut-jackson-core`, `micronaut-core-processor`, `micronaut-inject-java` (POJA test only) | confirmed | [micronaut-servlet › Interfaces](../micronaut-servlet/interfaces.md) |
| R5 | Runs the shared HTTP server TCK against every servlet runtime | micronaut-servlet | micronaut-core | test dependency `micronaut-http-server-tck` | confirmed (test only) | [micronaut-servlet › Development](../micronaut-servlet/development.md), [micronaut-core › HTTP server](../micronaut-core/components/http-server.md) |
| R6 | Reactive support in `servlet-core` and `servlet-engine` | micronaut-servlet | micronaut-reactor | package `micronaut-reactor` | confirmed | [micronaut-servlet › servlet-core](../micronaut-servlet/components/servlet-core.md) |
| R7 | Implements `JsonMapper` with `ObjectMapper` beans; `SerdeJsonMapperSupplier` answers core's `JsonMapperSupplier` lookup | micronaut-serialization | micronaut-core | packages `micronaut-json-core`, `micronaut-jackson-core`, `micronaut-context`; SPI `io.micronaut.json.JsonMapperSupplier` | confirmed | [micronaut-serialization › Interfaces](../micronaut-serialization/interfaces.md), [micronaut-serialization › Runtime flows](../micronaut-serialization/flows.md) |
| R8 | CBOR and YAML `MessageBodyHandler`s registered in the host HTTP layer; processor visitors; optional health serdes | micronaut-serialization | micronaut-core | packages `micronaut-http` (transitive), `micronaut-core-processor`, `micronaut-management` (optional) | confirmed | [micronaut-serialization › Interfaces](../micronaut-serialization/interfaces.md) |
| R9 | `DefaultValidator` implements `BeanDefinitionValidator`; `ValidatingInterceptor` is AOP advice; processor visitors and `AnnotationRemapper` | micronaut-validation | micronaut-core | packages `micronaut-inject`, `micronaut-aop`, `micronaut-core-reactive`, `micronaut-core-processor` | confirmed | [micronaut-validation › Interfaces](../micronaut-validation/interfaces.md) |
| R10 | `ConstraintExceptionHandler` maps `ConstraintViolationException` to 400 through `ErrorResponseProcessor` | micronaut-validation | micronaut-core | package `micronaut-http-server` (`compileOnly`); `ExceptionHandler` bean | confirmed | [micronaut-validation › Method validation and HTTP](../micronaut-validation/components/method-validation-and-http.md), [micronaut-core › HTTP server](../micronaut-core/components/http-server.md) |
| R11 | Publisher validation uses `Mono`/`Flux` | micronaut-validation | micronaut-reactor | package `micronaut-reactor` | confirmed | [micronaut-validation › Interfaces](../micronaut-validation/interfaces.md) |
| R12 | `HttpSessionFilter` (`@ServerFilter("/**")`), argument binders, locale resolver, WebSocket listener | micronaut-session | micronaut-core | packages `micronaut-http`; optional `micronaut-http-server`, `micronaut-websocket` | confirmed | [micronaut-session › Interfaces](../micronaut-session/interfaces.md) |
| R13 | Access-log token `u` via the Netty `LogElementBuilder` SPI; reads the channel attribute `RoutingInBoundHandler.ACCESS_LOG_REQUEST_ATTRIBUTE` | micronaut-session | micronaut-core | package `micronaut-http-server-netty` (optional) | confirmed (both sides) | [micronaut-session › Binding and integrations](../micronaut-session/components/binding-and-integrations.md), [micronaut-core › HTTP server](../micronaut-core/components/http-server.md) |
| R14 | Optional integration with validation; purpose not described in the core knowledge base | micronaut-core | micronaut-validation | `compileOnly io.micronaut.validation:micronaut-validation` | confirmed (one side) | [micronaut-core › Interfaces](../micronaut-core/interfaces.md) |
| R15 | `SecurityFilter` (`ServerFilterPhase.SECURITY`), controllers, route-aware rules, HTTP client filters, WebSocket state binder | micronaut-security | micronaut-core | packages `micronaut-http`, `micronaut-http-server`, `micronaut-router`, `micronaut-http-client-core`, `micronaut-websocket`, `micronaut-aop` | confirmed | [micronaut-security › Interfaces](../micronaut-security/interfaces.md), [micronaut-security › Core module](../micronaut-security/components/security-core.md) |
| R16 | `SensitiveEndpointRule` guards management endpoints flagged sensitive; core's `EndpointsFilter` defers to the `EndpointSensitivityHandler` that Micronaut Security provides | micronaut-security | micronaut-core | package `micronaut-management` (optional); `EndpointSensitivityHandler` bean | confirmed (both sides) | [micronaut-security › Core module](../micronaut-security/components/security-core.md), [micronaut-core › Management endpoints](../micronaut-core/components/management.md) |
| R17 | AOT module fetches OIDC metadata and JWKS at build time with the JDK client; oauth2 uses `NettyHttpBodyReleaser` | micronaut-security | micronaut-core | packages `micronaut-http-client-jdk`, `micronaut-http-netty` (`compileOnly`) | confirmed | [micronaut-security › Interfaces](../micronaut-security/interfaces.md) |
| R18 | Reactive implementation of every module | micronaut-security | micronaut-reactor | package `micronaut-reactor` | confirmed | [micronaut-security › Interfaces](../micronaut-security/interfaces.md) |
| R19 | Serialization of security types | micronaut-security | micronaut-serialization | package `micronaut-serde-api` | confirmed | [micronaut-security › Core module](../micronaut-security/components/security-core.md) |
| R20 | Bean validation of security configuration and inputs | micronaut-security | micronaut-validation | package `micronaut-validation` | confirmed | [micronaut-security › Interfaces](../micronaut-security/interfaces.md) |
| R21 | `security-session` stores `Authentication` in the `Session`; `SessionAuthenticationFetcher` reads the session `HttpSessionFilter` attached; CSRF and OAuth state/nonce/PKCE can live in the session | micronaut-security | micronaut-session | package `micronaut-session` (`api` in session module, `compileOnly` in oauth2 and csrf); request attribute `micronaut.SESSION`; `SessionStore` | confirmed | [micronaut-security › Session and CSRF](../micronaut-security/components/session-and-csrf.md), [micronaut-session › HTTP session filter](../micronaut-session/components/http-session-filter.md) |
| R22 | Servlet test suites use validation, session and security as shared test dependencies | micronaut-servlet | micronaut-validation, micronaut-session, micronaut-security | test classpath via `io.micronaut.build.internal.servlet.implementation` | confirmed (test only, one side) | [micronaut-servlet › Development](../micronaut-servlet/development.md) |
| R23 | Security test suites run on a Tomcat servlet runtime | micronaut-security | micronaut-servlet | test projects `test-suite-tomcat`, catalog `mnServlet`; exact artifacts not named | inferred (test only) | [micronaut-security › Development](../micronaut-security/development.md) |
| R24 | WebSocket handshakes on servlet runtimes go through the Micronaut filter chain first, "so security filters cannot be bypassed" | micronaut-servlet | micronaut-security | Micronaut server filter chain (no artifact dependency) | inferred | [micronaut-servlet › Architecture](../micronaut-servlet/architecture.md) |

### Counts

- 22 relationships are confirmed (R1–R22). R5 and R22 are test-only, and R14 and R22 are documented on one side only.
- 2 are inferred (R23, R24).

### Relationships that are *not* present

- **micronaut-session does not use micronaut-reactor.** It declares `io.projectreactor:reactor-core` directly as `implementation`, but no main source imports it ([micronaut-session › Interfaces](../micronaut-session/interfaces.md)).
- **micronaut-core does not depend on micronaut-reactor.** Core uses `io.projectreactor:reactor-core` internally in its HTTP, client and runtime modules ([micronaut-core › Interfaces](../micronaut-core/interfaces.md)). micronaut-reactor is an add-on on top of that.
- **micronaut-serialization, micronaut-validation, micronaut-session and micronaut-reactor have no dependency on micronaut-servlet**, and vice versa except for tests (R22). Whether session's Netty-only access-log element or core's Netty loopback host check have servlet-runtime equivalents is not determined from the sources.

For the contracts behind these arrows (which artifact, which SPI, which request attribute), see [Integration](integration.md). For how they combine during a request, see [Flows](flows.md).
