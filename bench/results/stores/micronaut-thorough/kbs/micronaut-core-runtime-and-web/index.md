---
title: Micronaut core runtime and web
summary: The Micronaut Framework core plus the libraries that extend its HTTP and runtime layer (servlet containers, Reactor, serialization, validation, sessions and security), built as compile-time, reflection-free JVM libraries.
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

This system is the Micronaut Framework core and six libraries that extend its HTTP and runtime layer. An application developer adds these as dependencies to a JVM application. Dependency injection, AOP, serialization and validation are computed at compile time, and the runtime serves HTTP through Netty or a servlet container. The wiki follows the C4 model: [system context](system-context.md) is level 1, [containers](containers.md) is level 2, and the source knowledge bases are the component level.

```mermaid
flowchart LR
    dev["Application developer"] --> sys
    client["Browser or API client"] -->|"HTTP"| sys
    subgraph sys["Micronaut core runtime and web"]
        core["micronaut-core"]
        servlet["micronaut-servlet"]
        reactor["micronaut-reactor"]
        serde["micronaut-serialization"]
        validation["micronaut-validation"]
        session["micronaut-session"]
        security["micronaut-security"]
    end
    sys --> ext["Netty, Jetty, Tomcat, Undertow, Jackson, Reactor Core"]
    security --> idp["OIDC provider, JWKS, LDAP"]
```

## Parts

| Part | Responsibility | Knowledge base |
|---|---|---|
| `micronaut-core` | DI, AOP, context, routing, Netty HTTP server and client, management endpoints | [micronaut-core](../micronaut-core/index.md) |
| `micronaut-servlet` | HTTP server on Jetty, Tomcat, Undertow, JDK HttpServer, WAR, POJA | [micronaut-servlet](../micronaut-servlet/index.md) |
| `micronaut-reactor` | Reactor converters, Reactor HTTP clients, context propagation | [micronaut-reactor](../micronaut-reactor/index.md) |
| `micronaut-serialization` | Compile-time serializers for JSON, CBOR, YAML, BSON, XML | [micronaut-serialization](../micronaut-serialization/index.md) |
| `micronaut-validation` | Jakarta Bean Validation without reflection | [micronaut-validation](../micronaut-validation/index.md) |
| `micronaut-session` | HTTP sessions, stores and events | [micronaut-session](../micronaut-session/index.md) |
| `micronaut-security` | Authentication, authorization, JWT, OAuth 2.0/OIDC, CSRF, LDAP | [micronaut-security](../micronaut-security/index.md) |

## Pages

- [System context](system-context.md): the system as a whole, its users, external systems and what crosses the boundary.
- [Containers](containers.md): the seven parts, their grouping and a relationship table with confidence and evidence.
- [Integration](integration.md): shared packages, HTTP endpoints, events and extension points, ending with unmatched interfaces.
- [Flows](flows.md): build-time processing, a request through servlet, security, validation and session, OAuth login, a Reactor client call and the session lifecycle.
- [Data](data.md): who owns sessions, keys, generated serdes and other state, and how it propagates.
- [Cross-cutting conventions](cross-cutting.md): no-reflection design, classpath activation, configuration prefixes, observability and build conventions.
