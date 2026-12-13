---
title: System context
summary: C4 level 1 view of the Micronaut core runtime and web system, who uses it, which external systems and libraries sit around it, and what crosses its boundary.
order: 10
sources:
  - micronaut-core/index.md
  - micronaut-core/architecture.md
  - micronaut-servlet/architecture.md
  - micronaut-security/architecture.md
  - micronaut-session/architecture.md
  - micronaut-serialization/architecture.md
  - micronaut-validation/architecture.md
  - micronaut-reactor/architecture.md
---

# System context

The system is a set of seven Gradle library repositories. Together they form the HTTP and runtime layer of the Micronaut Framework: `micronaut-core` supplies dependency injection, AOP, routing and the Netty HTTP server and client. The other six extend it with a servlet-based server, Reactor integration, compile-time serialization, Bean Validation, HTTP sessions and security. None of the seven is a deployable service. Each publishes Maven artifacts that an application developer adds to a Micronaut application. See [Containers](containers.md) for the parts.

## Context diagram

```mermaid
flowchart LR
    dev["Application developer"]
    enduser["Browser or API client"]
    subgraph sys["Micronaut core runtime and web"]
        core["micronaut-core"]
        servlet["micronaut-servlet"]
        reactor["micronaut-reactor"]
        serde["micronaut-serialization"]
        validation["micronaut-validation"]
        session["micronaut-session"]
        security["micronaut-security"]
    end
    netty["Netty, Reactor Core, Jackson 3"]
    containers["Jetty, Tomcat, Undertow, JDK HttpServer, external servlet container"]
    idp["OAuth 2.0 / OIDC provider, remote JWKS endpoint"]
    ldap["LDAP server"]
    stores["Redis via micronaut-redis, Oracle database"]
    maven["Maven Central"]
    dev -->|"adds artifacts, annotates code"| sys
    sys -->|"published to"| maven
    enduser -->|"HTTP requests, cookies, Bearer tokens"| sys
    core --> netty
    servlet --> containers
    security --> idp
    security --> ldap
    session -.->|"alternative SessionStore"| stores
```

## People

| Actor | Interaction | Evidence |
|---|---|---|
| Application developer | Adds the `io.micronaut*` artifacts, puts annotation processors (`micronaut-inject-java`, `micronaut-serde-processor`, `micronaut-validation-processor`, `micronaut-security-processor`) on the processor path and annotates code (`@Serdeable`, `@Validated`, `@Secured`) | [core › Architecture](../micronaut-core/architecture.md), [serialization › Architecture](../micronaut-serialization/architecture.md), [validation › Architecture](../micronaut-validation/architecture.md) |
| End user / API client | Sends HTTP requests to the host application, carrying a `SESSION` cookie, `Authorization` bearer token or OAuth redirects | [session › Architecture](../micronaut-session/architecture.md), [security › Flows](../micronaut-security/flows.md) |
| Contributors | Build and release each repository separately | each `development.md` |

## External systems and libraries

| External | Used by | Nature | Source |
|---|---|---|---|
| Netty (`netty-codec-http`, `netty-codec-http2`, `netty-handler`), `reactor-core`, `jackson-databind` (Jackson 3) | `micronaut-core` | Libraries | [core › Interfaces](../micronaut-core/interfaces.md) |
| Jetty, Tomcat, Undertow, JDK `HttpServer`, `jakarta.servlet-api`, Apache HttpCore 5 | `micronaut-servlet` | Container libraries | [servlet › Interfaces](../micronaut-servlet/interfaces.md) |
| External servlet container (WAR deployment) | `micronaut-servlet` | Host runtime | [servlet › Architecture](../micronaut-servlet/architecture.md) |
| OAuth 2.0 / OpenID Connect provider (`/.well-known/openid-configuration`), remote JWKS endpoint | `micronaut-security` | Outbound HTTP | [security › Interfaces](../micronaut-security/interfaces.md) |
| LDAP server | `micronaut-security` (`security-ldap`) | JNDI | [security › Interfaces](../micronaut-security/interfaces.md) |
| Oracle database | `micronaut-security` (`security-ojdbc-extensions`), `micronaut-serialization` (`serde-oracle-jdbc-json`) | JDBC driver extension | [security › Interfaces](../micronaut-security/interfaces.md), [serialization › Interfaces](../micronaut-serialization/interfaces.md) |
| Redis | `micronaut-session` | Not accessed by this system; supplied by the separate `micronaut-redis` module | [session › Interfaces](../micronaut-session/interfaces.md) |
| Caffeine via `micronaut-cache-caffeine`, `micronaut-cache-core`, `micronaut-data-runtime` | session, security | Other Micronaut projects outside the system | [session › Interfaces](../micronaut-session/interfaces.md), [security › Interfaces](../micronaut-security/interfaces.md) |
| Micronaut Sourcegen | `micronaut-core` (`core-processor`), `micronaut-serialization` | Code generation library | [core › Interfaces](../micronaut-core/interfaces.md), [serialization › Interfaces](../micronaut-serialization/interfaces.md) |
| Micrometer `context-propagation`, `micronaut-rxjava3` | `micronaut-reactor` | Optional (`compileOnly`) | [reactor › Interfaces](../micronaut-reactor/interfaces.md) |

## What crosses the boundary

- **Inbound HTTP** to the host application. The system itself defines only a few routes: management endpoints from `micronaut-core` (`/health`, `/beans`, `/routes`, `/env`, `/info`, `/loggers`, `/threaddump`, `/refresh`, `/stop`) and security endpoints (`/login`, `/logout`, `/keys`, `/token_info`, `/oauth/...`). Details in [Integration](integration.md).
- **Outbound HTTP/LDAP** from `micronaut-security` to identity providers, JWKS endpoints and directories.
- **Build-time artifacts**: Maven packages and BOMs. Compile-time processors run inside the developer's `javac` and generate bean definitions, serdes and validation markers.
- **In-process events**: `SessionCreatedEvent`, `LoginSuccessfulEvent` and the like, published through `ApplicationEventPublisher`. They are not messages on a broker.

The system has no database or message broker of its own. See [Data](data.md).
