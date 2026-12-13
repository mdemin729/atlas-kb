---
title: Micronaut core runtime and web
summary: The Micronaut Framework core (DI, AOP, Netty HTTP) plus the libraries that extend its HTTP and runtime layer — servlet runtimes, Reactor, serialization, validation, HTTP sessions and security.
order: 0
sources:
  - micronaut-core/index.md
  - micronaut-servlet/index.md
  - micronaut-reactor/index.md
  - micronaut-serialization/index.md
  - micronaut-validation/index.md
  - micronaut-session/index.md
  - micronaut-security/index.md
---

# Micronaut core runtime and web

This system is the Micronaut Framework core together with six library repositories that extend its HTTP and runtime layer. `micronaut-core` provides compile-time dependency injection and AOP, configuration, a transport-neutral HTTP request lifecycle, and the default Netty server and client. The other parts plug into that core inside **one application process**:

- `micronaut-servlet` swaps Netty for Jetty, Tomcat, Undertow, the JDK server, a WAR or an inetd-style process.
- `micronaut-reactor` adds Reactor types and context propagation.
- `micronaut-serialization` supplies the reflection-free `JsonMapper`.
- `micronaut-validation` enforces Jakarta Bean Validation and returns HTTP 400.
- `micronaut-session` adds HTTP sessions.
- `micronaut-security` adds authentication, authorization, JWT, OAuth 2.0/OIDC, CSRF and LDAP. In session mode it builds on micronaut-session.

None of the parts is a deployable service. Each one publishes Maven artifacts, and the contracts between them are artifacts, beans, SPIs, server filters and request attributes rather than network calls. The only network traffic is HTTP into the host application, plus security's calls to identity providers, JWKS endpoints, LDAP and Oracle.

This wiki follows the C4 model: these pages are the context and container levels, and each part's own knowledge base is the component level.

## System context

```mermaid
flowchart LR
  dev["Application developer"]
  clients["HTTP and WebSocket clients"]
  subgraph app["Micronaut application process"]
    security["micronaut-security"]
    session["micronaut-session"]
    validation["micronaut-validation"]
    serde["micronaut-serialization"]
    reactor["micronaut-reactor"]
    servlet["micronaut-servlet"]
    core["micronaut-core"]
  end
  idp["OAuth 2.0 / OIDC provider and JWKS"]
  ldap["LDAP directory"]
  oracle["Oracle Database"]
  downstream["Downstream HTTP services"]

  dev -->|"compiles with processors"| core
  clients -->|"HTTP via Netty or servlet runtime"| core
  clients -.->|"alternative transport"| servlet
  security --> session
  security --> core
  session --> core
  validation --> core
  serde --> core
  reactor --> core
  servlet --> core
  security -->|"discovery, tokens, userinfo, JWK Sets"| idp
  security -->|"bind and search"| ldap
  security -->|"end-user context"| oracle
  core -->|"HttpClient"| downstream
```

The full dependency picture, including the reactor, serialization and validation edges, is in [Containers](containers.md).

## Parts

| Part | Responsibility | Knowledge base |
|---|---|---|
| micronaut-core | Compile-time DI and AOP, configuration, HTTP model, router and `RequestLifecycle`, Netty server and client, JDK client, `JsonMapper` abstraction, management endpoints, Python beans, dev mode | [micronaut-core](../micronaut-core/index.md) |
| micronaut-servlet | Runs Micronaut HTTP on Jetty, Tomcat, Undertow, the JDK `HttpServer`, a WAR or POJA instead of Netty, through one `ServletHttpHandler` pipeline | [micronaut-servlet](../micronaut-servlet/index.md) |
| micronaut-reactor | `Flux`/`Mono` conversion, `PropagatedContext` across Reactor threads, Reactor-typed HTTP/SSE/WebSocket clients | [micronaut-reactor](../micronaut-reactor/index.md) |
| micronaut-serialization | Build-time-introspection serdes and `ObjectMapper` beans for JSON, BSON, CBOR, YAML, XML, properties, Protobuf; Jakarta JSON-P/JSON-B providers | [micronaut-serialization](../micronaut-serialization/index.md) |
| micronaut-validation | Reflection-free Jakarta Bean Validation: processor, `ValidatingInterceptor`, bean-creation validation, HTTP 400 handler | [micronaut-validation](../micronaut-validation/index.md) |
| micronaut-session | `HttpSessionFilter`, cookie/header session IDs, `SessionStore` SPI with Caffeine default, `@SessionValue`, session events | [micronaut-session](../micronaut-session/index.md) |
| micronaut-security | `SecurityFilter` and rules, authentication providers, login/logout/token endpoints, JWT/JWKS, OAuth 2.0/OIDC client, session auth, CSRF, LDAP, password encoding | [micronaut-security](../micronaut-security/index.md) |

## Pages

- [System context](system-context.md) — C4 level 1: who uses the libraries, which external systems they talk to (OIDC providers, JWKS, LDAP, Oracle, servlet containers) and what crosses the boundary.
- [Containers](containers.md) — C4 level 2: the seven repositories grouped into foundation, transport, shared runtime and web-feature layers, with every dependency between them (R1–R24) and its confidence.
- [Integration contracts](integration.md) — Shared Maven artifacts, in-process SPIs and beans, filters and request attributes, events, HTTP endpoints and conventions, plus the interfaces no part matches.
- [Cross-part flows](flows.md) — Sequence diagrams: a request on Netty or a servlet runtime, a secured, session-aware, validated JSON request, session login, an outbound Reactor client call with token propagation, and compile time.
- [Data ownership](data.md) — Who owns HTTP sessions, security tokens and cookies, request attributes, propagated context and caches, and how session data moves between session and security.
- [Cross-cutting concerns](cross-cutting.md) — Reflection-free metadata, `@Requires` activation, pipeline extension points, error statuses, locale, threading, configuration prefixes, version alignment and build conventions.
