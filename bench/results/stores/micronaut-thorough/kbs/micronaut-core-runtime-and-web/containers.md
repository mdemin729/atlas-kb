---
title: Containers
summary: C4 level 2 view of the seven repositories in the Micronaut core runtime and web system, their grouping, and a table of every relationship with confidence and evidence.
order: 20
sources:
  - micronaut-core/architecture.md
  - micronaut-servlet/architecture.md
  - micronaut-reactor/architecture.md
  - micronaut-serialization/architecture.md
  - micronaut-validation/architecture.md
  - micronaut-session/architecture.md
  - micronaut-security/architecture.md
  - micronaut-core/interfaces.md
  - micronaut-security/interfaces.md
---

# Containers

Each source knowledge base is one repository and one release unit with its own version. All are libraries; none runs on its own. They sit in three layers: the platform, the HTTP server alternatives and runtime integrations, and the application-facing features.

| Part | Version | Responsibility | Knowledge base |
|---|---|---|---|
| `micronaut-core` | 5.3.0 | Compile-time DI and AOP, context, routing, Netty HTTP server and client, WebSocket, management endpoints | [micronaut-core](../micronaut-core/index.md) |
| `micronaut-servlet` | 6.2.3 | HTTP server on the Servlet API: Jetty, Tomcat, Undertow, JDK HttpServer, WAR, Jakarta WebSocket, POJA | [micronaut-servlet](../micronaut-servlet/index.md) |
| `micronaut-reactor` | 4.3.0 | Reactor `Mono`/`Flux` converters, Reactor HTTP clients, `PropagatedContext` hooks | [micronaut-reactor](../micronaut-reactor/index.md) |
| `micronaut-serialization` | 3.2.6 | Compile-time generated serializers for JSON, CBOR, YAML, BSON, XML and others | [micronaut-serialization](../micronaut-serialization/index.md) |
| `micronaut-validation` | 5.2.1 | Jakarta Bean Validation by compile-time marking and AOP | [micronaut-validation](../micronaut-validation/index.md) |
| `micronaut-session` | 5.2.0 | Server-side HTTP sessions, `SessionStore`, session events | [micronaut-session](../micronaut-session/index.md) |
| `micronaut-security` | 5.5.4 | Authentication, authorization, JWT, OAuth 2.0/OIDC, CSRF, LDAP, session login | [micronaut-security](../micronaut-security/index.md) |

## Grouping

- **Platform**: `micronaut-core`. Every other part depends on it.
- **Server and runtime integration**: `micronaut-servlet` (a second server implementation next to core's Netty server) and `micronaut-reactor`.
- **Data handling**: `micronaut-serialization` and `micronaut-validation`, both compile-time processors with a small runtime.
- **Web features**: `micronaut-session` and `micronaut-security`. Security sits on top of all the others.

No grouping by team or deployment is evident from the sources; every repository follows the same Micronaut build conventions (see [Cross-cutting](cross-cutting.md)).

## Container diagram

```mermaid
flowchart TD
    subgraph platform["Platform"]
        core["micronaut-core"]
    end
    subgraph runtime["Server and runtime integration"]
        servlet["micronaut-servlet"]
        reactor["micronaut-reactor"]
    end
    subgraph data["Data handling"]
        serde["micronaut-serialization"]
        validation["micronaut-validation"]
    end
    subgraph web["Web features"]
        session["micronaut-session"]
        security["micronaut-security"]
    end
    reactor -->|"micronaut-http-client"| core
    servlet -->|"http-server, router, websocket, core-processor"| core
    servlet -->|"micronaut-reactor"| reactor
    serde -->|"context, inject-java, core-processor"| core
    validation -->|"inject, http-server, core-processor"| core
    validation -->|"micronaut-reactor"| reactor
    session -->|"http, http-server, http-server-netty, websocket"| core
    security -->|"http-server, http-client"| core
    security -->|"micronaut-serde-api"| serde
    security -->|"micronaut-validation"| validation
    security -->|"micronaut-reactor"| reactor
    security -->|"micronaut-session"| session
```

## Relationships

| Relationship | From | To | Mechanism | Confidence | Evidence |
|---|---|---|---|---|---|
| Reactor HTTP clients wrap the core client | micronaut-reactor | micronaut-core | Maven `api` dependency on `io.micronaut:micronaut-http-client` | confirmed | [reactor › Interfaces](../micronaut-reactor/interfaces.md), [core › Interfaces](../micronaut-core/interfaces.md) |
| Reactor hooks into `PropagatedContext` and client registries | micronaut-reactor | micronaut-core | Java extension points `PropagatedContext`, `StreamingHttpClientRegistry`, `SseClientRegistry` | confirmed (reactor names them; core has a `context-propagation` module) | [reactor › Interfaces](../micronaut-reactor/interfaces.md), [core › Architecture](../micronaut-core/architecture.md) |
| Servlet server implements core's server contract | micronaut-servlet | micronaut-core | Dependencies on `micronaut-http-server`, `micronaut-router`; `EmbeddedServer`, `RouteExecutor` | confirmed | [servlet › Interfaces](../micronaut-servlet/interfaces.md) |
| Servlet WebSocket support | micronaut-servlet | micronaut-core | `io.micronaut:micronaut-websocket` | confirmed | [servlet › Interfaces](../micronaut-servlet/interfaces.md) |
| Servlet annotation processor | micronaut-servlet | micronaut-core | `io.micronaut:micronaut-core-processor` | confirmed | [servlet › Interfaces](../micronaut-servlet/interfaces.md) |
| Servlet uses Reactor | micronaut-servlet | micronaut-reactor | `io.micronaut.reactor:micronaut-reactor` (`servlet-engine`) | confirmed | [servlet › Interfaces](../micronaut-servlet/interfaces.md), [reactor › Interfaces](../micronaut-reactor/interfaces.md) |
| Serde annotation processing | micronaut-serialization | micronaut-core | `micronaut-inject-java`, `micronaut-core-processor` | confirmed | [serialization › Interfaces](../micronaut-serialization/interfaces.md) |
| Serde runtime context | micronaut-serialization | micronaut-core | `micronaut-context` (`serde-api`) | confirmed | [serialization › Interfaces](../micronaut-serialization/interfaces.md) |
| Serde implements `JsonMapper` | micronaut-serialization | micronaut-core | `micronaut-json-core`, `micronaut-jackson-core`, `micronaut-http` (`MessageBodyHandler`); core lists `json-core` and `jackson-core` as modules but its provides list omits them | inferred | [serialization › Architecture](../micronaut-serialization/architecture.md), [core › Architecture](../micronaut-core/architecture.md) |
| Validation runtime and processor | micronaut-validation | micronaut-core | `micronaut-inject` (`api`), `micronaut-core-processor` (`compileOnly`) | confirmed | [validation › Interfaces](../micronaut-validation/interfaces.md) |
| Validation HTTP 400 handler | micronaut-validation | micronaut-core | `micronaut-http-server` (`compileOnly`) for `ConstraintExceptionHandler` | confirmed | [validation › Interfaces](../micronaut-validation/interfaces.md) |
| Validation reactive return values | micronaut-validation | micronaut-reactor | `micronaut-reactor` (`implementation`) | confirmed | [validation › Interfaces](../micronaut-validation/interfaces.md), [reactor › Interfaces](../micronaut-reactor/interfaces.md) |
| Session filter on the server | micronaut-session | micronaut-core | `micronaut-http` (`api`), `-http-server`, `-http-server-netty`, `-websocket` (`compileOnly`) | confirmed | [session › Interfaces](../micronaut-session/interfaces.md) |
| Security filter and clients | micronaut-security | micronaut-core | `micronaut-http-server`, `micronaut-http-client` | confirmed | [security › Interfaces](../micronaut-security/interfaces.md) |
| Security JSON | micronaut-security | micronaut-serialization | `micronaut-serde-api` | confirmed | [security › Interfaces](../micronaut-security/interfaces.md), [serialization › Interfaces](../micronaut-serialization/interfaces.md) |
| Security constraints | micronaut-security | micronaut-validation | `micronaut-validation` | confirmed | [security › Interfaces](../micronaut-security/interfaces.md) |
| Security reactive pipeline | micronaut-security | micronaut-reactor | `micronaut-reactor` | confirmed | [security › Interfaces](../micronaut-security/interfaces.md) |
| OAuth 2.0 and session login | micronaut-security | micronaut-session | `micronaut-session` (`compileOnly` in `security-oauth2`); `security-session` module | confirmed | [security › Interfaces](../micronaut-security/interfaces.md), [security › Architecture](../micronaut-security/architecture.md) |
| Session store events used by security | micronaut-security | micronaut-session | Not documented on either side | not determined | none |
| Session behaviour under the servlet server | micronaut-session | micronaut-servlet | Session depends on `http-server-netty` as `compileOnly`; whether sessions work under `micronaut-servlet` is not documented | not determined | [session › Interfaces](../micronaut-session/interfaces.md) |

The matching of names per artifact is in [Integration](integration.md); the runtime view is in [Flows](flows.md).
