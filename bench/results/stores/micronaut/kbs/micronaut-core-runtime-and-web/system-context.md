---
title: System context
summary: C4 level 1 view of the Micronaut core runtime and web system - who uses it, which external libraries and services sit around it, and what crosses its boundary.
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

The system is a set of seven Gradle-built JVM **libraries** around the Micronaut Framework core. None of them is a deployable service. A host application adds the artifacts it needs, and they contribute beans, filters, annotation processors and, in a few cases, HTTP routes inside that application. The system boundary is therefore "the Micronaut application's classpath", not a network perimeter. See [Containers](containers.md) for the parts.

## Context diagram

```mermaid
flowchart LR
    dev["Application developer"]
    user["Browser or API client"]
    subgraph sys["Micronaut core runtime and web"]
        core["micronaut-core"]
        servlet["micronaut-servlet"]
        reactor["micronaut-reactor"]
        serde["micronaut-serialization"]
        valid["micronaut-validation"]
        session["micronaut-session"]
        sec["micronaut-security"]
    end
    netty["Netty 4.2"]
    containers["Jetty, Tomcat, Undertow, JDK HttpServer, WAR container"]
    fmt["Format libraries: Jackson, Parsson, SnakeYAML Engine, BSON"]
    idp["OAuth 2.0 / OIDC provider and JWKS endpoint"]
    ldap["LDAP server"]
    redis["Redis via micronaut-redis"]
    sibling["Other Micronaut modules: cache, data, sourcegen, rxjava3"]
    dev -->|"adds artifacts, annotation processors"| sys
    user -->|"HTTP, cookies, Bearer tokens"| sys
    core --> netty
    servlet --> containers
    serde --> fmt
    sec --> idp
    sec --> ldap
    session -.->|"alternative store"| redis
    sys --> sibling
```

## People and roles

| Actor | Interaction | Evidence |
|---|---|---|
| Application developer | Adds the artifacts as dependencies and puts the annotation processors (`micronaut-inject-java`, `micronaut-serde-processor`, `micronaut-validation-processor`, `micronaut-security-processor`, `micronaut-servlet-processor`) on the compile path | [core › Architecture](../micronaut-core/architecture.md), [serialization › Architecture](../micronaut-serialization/architecture.md), [validation › Architecture](../micronaut-validation/architecture.md) |
| End user or API client | Sends HTTP requests to the host application. These pass through the server (Netty from core, or a servlet runtime), then security, session and validation behaviour | [servlet › Architecture](../micronaut-servlet/architecture.md), [security › Architecture](../micronaut-security/architecture.md) |

## External systems and what crosses the boundary

| External system | Direction | What crosses | Part involved |
|---|---|---|---|
| Netty 4.2 | system uses it | HTTP transport for the default server and client | `micronaut-core` ([Interfaces](../micronaut-core/interfaces.md)) |
| Jetty, Tomcat, Undertow, JDK `HttpServer`, external WAR container | system is hosted by it | Servlet requests and responses | `micronaut-servlet` ([Architecture](../micronaut-servlet/architecture.md)) |
| Process stdin/stdout or inherited socket | system is hosted by it | HTTP over a pipe (POJA) | `micronaut-servlet` ([Architecture](../micronaut-servlet/architecture.md)) |
| Project Reactor, Micrometer context-propagation, RxJava 3 | system uses them | `Mono`/`Flux`, propagated context | `micronaut-reactor` ([Interfaces](../micronaut-reactor/interfaces.md)) |
| Jackson, Jakarta JSON-P/B, Parsson, SnakeYAML Engine, BSON, Oracle JDBC | system uses them | Format backends | `micronaut-serialization` ([Interfaces](../micronaut-serialization/interfaces.md)) |
| OAuth 2.0 / OIDC provider | system calls it | Discovery document, authorization, token, userinfo, end-session | `micronaut-security` ([Interfaces](../micronaut-security/interfaces.md)) |
| Remote JWKS endpoint | system calls it | Signing keys | `micronaut-security` |
| LDAP server | system calls it | Bind and search via JNDI | `micronaut-security` |
| Oracle database | system integrates | End-user security context via an `oracle.jdbc.spi` service | `micronaut-security` (`security-ojdbc-extensions`) |
| Redis | not accessed here | Session store supplied by the separate `micronaut-redis` module | `micronaut-session` ([Interfaces](../micronaut-session/interfaces.md)) |
| `micronaut-cache`, `micronaut-data`, `micronaut-sourcegen`, `micronaut-rxjava3` | system uses them | Caffeine for the in-memory session store, JWT caching, user auditing, serde code generation, `Mono` to `Maybe` converter | session, security, serialization, reactor |
| Maven Central, GitHub Pages, SonarCloud | CI only | Publishing, docs, analysis | all parts |

## What the system does not contain

- No database, queue or topic of its own. The only "topics" are in-process application events published by `micronaut-session` and `micronaut-security`; see [Integration](integration.md).
- No standalone server process. The exception is the POJA runtime in `micronaut-servlet`, which still runs inside the host application's JVM.
