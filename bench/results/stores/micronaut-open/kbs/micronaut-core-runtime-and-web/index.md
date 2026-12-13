---
title: Micronaut core runtime and web
summary: The Micronaut Framework core plus its HTTP and runtime modules - servlet containers, Reactor, compile-time serialization, validation, sessions and security - as libraries composed inside one host application.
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

This system is the Micronaut Framework core and six modules that extend its HTTP and runtime layer. All seven are JVM libraries with compile-time dependency injection and no runtime reflection; a host application assembles the ones it needs. The wiki follows the C4 model: context and container levels here, component level in the source knowledge bases.

```mermaid
flowchart LR
    user["Browser or API client"] --> app["Host Micronaut application"]
    subgraph sys["System"]
        core["micronaut-core"]
        servlet["micronaut-servlet"]
        reactor["micronaut-reactor"]
        serde["micronaut-serialization"]
        valid["micronaut-validation"]
        session["micronaut-session"]
        sec["micronaut-security"]
    end
    app --> sys
    servlet --> core
    reactor --> core
    serde --> core
    valid --> core
    session --> core
    sec --> core
    sec --> reactor
    sec --> serde
    sec --> valid
    sec --> session
    sys --> ext["Netty, containers, Reactor, format libraries, OIDC, LDAP"]
```

## Parts

| Part | Responsibility | Knowledge base |
|---|---|---|
| `micronaut-core` | DI, AOP, router, Netty HTTP server and client, management endpoints | [micronaut-core](../micronaut-core/index.md) |
| `micronaut-servlet` | HTTP server on Jetty, Tomcat, Undertow, JDK HttpServer, WAR and POJA | [micronaut-servlet](../micronaut-servlet/index.md) |
| `micronaut-reactor` | `Mono`/`Flux` converters, Reactor HTTP clients, context propagation | [micronaut-reactor](../micronaut-reactor/index.md) |
| `micronaut-serialization` | Compile-time JSON, CBOR, YAML, BSON, XML serdes and `ObjectMapper` | [micronaut-serialization](../micronaut-serialization/index.md) |
| `micronaut-validation` | Jakarta Bean Validation without reflection, HTTP 400 handler | [micronaut-validation](../micronaut-validation/index.md) |
| `micronaut-session` | HTTP sessions, `SessionStore`, session events | [micronaut-session](../micronaut-session/index.md) |
| `micronaut-security` | Authentication, authorization, JWT, OAuth 2.0/OIDC, CSRF, LDAP | [micronaut-security](../micronaut-security/index.md) |

## Pages

- [System context](system-context.md): C4 level 1 - actors, external systems and what crosses the boundary.
- [Containers](containers.md): C4 level 2 - the seven parts, a dependency diagram and a relationship table with confidence.
- [Integration contracts](integration.md): shared packages, SPIs, in-process events, endpoints, config keys, and the unmatched interfaces.
- [Cross-part flows](flows.md): compile time, servlet request, login, OAuth, session, validation 400, serialization, Reactor context.
- [Cross-cutting conventions](cross-cutting.md): compile-time design, `@Requires` activation, optional `compileOnly` dependencies, GraalVM, build conventions.
