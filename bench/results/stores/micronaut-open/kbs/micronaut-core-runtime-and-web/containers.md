---
title: Containers
summary: C4 level 2 view of the seven Micronaut repositories as parts of one system, grouped by layer, with a table of every dependency between them and how sure each one is.
order: 20
sources:
  - micronaut-core/architecture.md
  - micronaut-core/interfaces.md
  - micronaut-servlet/architecture.md
  - micronaut-servlet/interfaces.md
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
---

# Containers

All seven parts are libraries published to Maven. Their dependencies are build-time and classpath dependencies (Gradle `api`, `implementation`, `compileOnly`), not network calls. Versions at the time of the sources: core 5.3.0, servlet 6.2.3, reactor 4.3.0, serialization 3.2.6, validation 5.2.1, session 5.2.0, security 5.5.4.

## Parts and layers

| Layer | Part | Responsibility | Knowledge base |
|---|---|---|---|
| Foundation | `micronaut-core` | Compile-time DI and AOP, `ApplicationContext`, router, Netty HTTP server and client, management endpoints, websocket, annotation processors | [index](../micronaut-core/index.md) |
| HTTP runtime alternatives | `micronaut-servlet` | `EmbeddedServer` implementations on Jetty, Tomcat, Undertow, JDK `HttpServer`, WAR and POJA, built around `ServletHttpHandler` | [index](../micronaut-servlet/index.md) |
| Runtime integrations | `micronaut-reactor` | `Mono`/`Flux` converters, Reactor-typed HTTP clients, `PropagatedContext` propagation | [index](../micronaut-reactor/index.md) |
| Runtime integrations | `micronaut-serialization` | Compile-time serializers for JSON, CBOR, YAML, BSON, XML and more; `ObjectMapper` | [index](../micronaut-serialization/index.md) |
| Runtime integrations | `micronaut-validation` | Jakarta Bean Validation without reflection: `Validator`, `@Validated` interceptor, HTTP 400 handler | [index](../micronaut-validation/index.md) |
| Web features | `micronaut-session` | `HttpSessionFilter`, id strategies, `SessionStore`, in-memory Caffeine store, session events | [index](../micronaut-session/index.md) |
| Web features | `micronaut-security` | `SecurityFilter`, rules, JWT, OAuth 2.0/OIDC, CSRF, LDAP, session login | [index](../micronaut-security/index.md) |

## Container diagram

```mermaid
flowchart TD
    subgraph found["Foundation"]
        core["micronaut-core<br/>inject, aop, context, router,<br/>http-server, http-server-netty,<br/>http-client, websocket"]
    end
    subgraph alt["Alternative HTTP runtime"]
        servlet["micronaut-servlet<br/>servlet-core, Jetty, Tomcat,<br/>Undertow, JDK, POJA"]
    end
    subgraph integ["Runtime integrations"]
        reactor["micronaut-reactor"]
        serde["micronaut-serialization"]
        valid["micronaut-validation"]
    end
    subgraph web["Web features"]
        session["micronaut-session"]
        sec["micronaut-security"]
    end
    servlet -->|"http-server, router, websocket, core-processor"| core
    reactor -->|"http-client"| core
    serde -->|"context, inject-java, core-processor"| core
    valid -->|"inject, http-server, core-processor"| core
    session -->|"http, http-server, http-server-netty, websocket"| core
    sec -->|"http-server, http-client"| core
    servlet -->|"micronaut-reactor"| reactor
    valid -->|"micronaut-reactor"| reactor
    sec -->|"micronaut-reactor"| reactor
    sec -->|"serde-api"| serde
    sec -->|"micronaut-validation"| valid
    sec -->|"micronaut-session"| session
```

Reading the diagram: `micronaut-core` is the only part that depends on none of the others. `micronaut-security` is the most connected consumer; it depends on every other part except `micronaut-servlet`.

## Relationship table

"Confirmed" means the package name appears in the `provides` of one source and the `consumes` of the other (the matched list given for this wiki). "Inferred" means only one side names it, or the match is by module name in a body page.

| Relationship | From | To | Mechanism | Confidence | Evidence |
|---|---|---|---|---|---|
| Reactor client wraps core client | `micronaut-reactor` | `micronaut-core` | Gradle `api` on `io.micronaut:micronaut-http-client` | Confirmed | [reactor › Interfaces](../micronaut-reactor/interfaces.md), [core › Interfaces](../micronaut-core/interfaces.md) |
| Security uses Reactor | `micronaut-security` | `micronaut-reactor` | `io.micronaut.reactor:micronaut-reactor` | Confirmed | [security › Interfaces](../micronaut-security/interfaces.md) |
| Security uses Serde API | `micronaut-security` | `micronaut-serialization` | `io.micronaut.serde:micronaut-serde-api` | Confirmed | [security › Interfaces](../micronaut-security/interfaces.md) |
| Security uses Session | `micronaut-security` | `micronaut-session` | `io.micronaut.session:micronaut-session`, `compileOnly` in `security-oauth2`; `security-session` module | Confirmed | [security › Interfaces](../micronaut-security/interfaces.md), [security › Optional modules](../micronaut-security/components/optional-modules.md) |
| Security uses Validation | `micronaut-security` | `micronaut-validation` | `io.micronaut.validation:micronaut-validation` | Confirmed | [security › Interfaces](../micronaut-security/interfaces.md) |
| Security extends the HTTP server and client | `micronaut-security` | `micronaut-core` | `micronaut-http-server`, `micronaut-http-client` | Confirmed | [security › Interfaces](../micronaut-security/interfaces.md) |
| Serialization processor and runtime build on core | `micronaut-serialization` | `micronaut-core` | `micronaut-context`, `micronaut-core-processor`, `micronaut-inject-java` | Confirmed | [serialization › Interfaces](../micronaut-serialization/interfaces.md) |
| Serialization JSON base types | `micronaut-serialization` | `micronaut-core` | `micronaut-json-core`, `micronaut-jackson-core` (core lists a `json-core` and `jackson-core` module; they are not in core's `provides`) | Inferred | [core › Architecture](../micronaut-core/architecture.md), [serialization › Interfaces](../micronaut-serialization/interfaces.md) |
| Servlet implements the server contract of core | `micronaut-servlet` | `micronaut-core` | `micronaut-http-server`, `micronaut-router`, `micronaut-websocket`, `micronaut-core-processor` | Confirmed | [servlet › Interfaces](../micronaut-servlet/interfaces.md) |
| Servlet uses Reactor | `micronaut-servlet` | `micronaut-reactor` | `io.micronaut.reactor:micronaut-reactor` in `servlet-engine` | Confirmed | [servlet › Interfaces](../micronaut-servlet/interfaces.md) |
| Servlet JSON | `micronaut-servlet` | `micronaut-core` | `micronaut-jackson-core` | Inferred | [servlet › Interfaces](../micronaut-servlet/interfaces.md) |
| Session plugs into server | `micronaut-session` | `micronaut-core` | `micronaut-http` (`api`); `micronaut-http-server`, `-http-server-netty`, `micronaut-websocket` (`compileOnly`) | Confirmed | [session › Interfaces](../micronaut-session/interfaces.md) |
| Validation uses core inject and server | `micronaut-validation` | `micronaut-core` | `micronaut-inject` (`api`), `micronaut-core-processor`, `micronaut-http-server` (`compileOnly`) | Confirmed | [validation › Interfaces](../micronaut-validation/interfaces.md) |
| Validation reactive types | `micronaut-validation` | `micronaut-core` | `micronaut-core-reactive` (`api`; core has a `core-reactive` module not listed in its `provides`) | Inferred | [validation › Interfaces](../micronaut-validation/interfaces.md), [core › Architecture](../micronaut-core/architecture.md) |
| Validation uses Reactor | `micronaut-validation` | `micronaut-reactor` | `io.micronaut.reactor:micronaut-reactor`, `implementation` | Confirmed | [validation › Interfaces](../micronaut-validation/interfaces.md) |
| Security uses core management and websocket | `micronaut-security` | `micronaut-core` | `micronaut-management`, `micronaut-http-client-core`, `micronaut-websocket`, `compileOnly` (named in a body table, not the machine-readable list) | Inferred | [security › Interfaces](../micronaut-security/interfaces.md) |
| Serialization health serdes | `micronaut-serialization` | `micronaut-core` | `micronaut-management` (`compileOnly`) for `HealthStatus`; `micronaut-http` for `MediaType` and `MessageBodyHandler` | Inferred | [serialization › Interfaces](../micronaut-serialization/interfaces.md) |
| Core as host for serde | `micronaut-core` | `micronaut-serialization` | Core mentions micronaut-serde as a sibling that builds on it; core's own JSON support is `micronaut-jackson-databind` | Inferred | [core › Architecture](../micronaut-core/architecture.md) |
| Servlet and security both run inside the same HTTP pipeline | `micronaut-security` | `micronaut-servlet` | `SecurityFilter` is a Micronaut server filter; servlet runs Micronaut filters through the router. No package dependency | Inferred | [security › Architecture](../micronaut-security/architecture.md), [servlet › Flows](../micronaut-servlet/flows.md) |

## Grouping notes

- **By team or ownership:** all repositories are in the `micronaut-projects` organisation and share Micronaut build plugins, `useStandardizedProjectNames = true` and the same Gradle layout. A separate team structure is not determined from the sources.
- **By deployment:** nothing is deployed independently. A host application chooses one HTTP runtime (Netty from core, or one `micronaut-servlet` module) and adds the other parts as dependencies. See [Flows](flows.md).
