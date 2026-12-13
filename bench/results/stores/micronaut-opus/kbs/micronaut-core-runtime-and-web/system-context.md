---
title: System context
summary: C4 level 1 for the Micronaut core runtime and web libraries — who uses them, which external systems they talk to (OIDC providers, JWKS, LDAP, Oracle, servlet containers) and what crosses the boundary.
order: 10
sources:
  - micronaut-core/index.md
  - micronaut-core/architecture.md
  - micronaut-core/interfaces.md
  - micronaut-servlet/architecture.md
  - micronaut-servlet/interfaces.md
  - micronaut-reactor/architecture.md
  - micronaut-serialization/architecture.md
  - micronaut-validation/architecture.md
  - micronaut-session/architecture.md
  - micronaut-security/architecture.md
  - micronaut-security/interfaces.md
---

# System context

## What the system is

"Micronaut core runtime and web" is not a deployed service. It is a family of seven JVM library repositories that are linked together **inside one Micronaut application process**. `micronaut-core` supplies compile-time dependency injection, AOP, configuration and the default Netty HTTP server and client ([micronaut-core › Architecture](../micronaut-core/architecture.md)). The other six repositories plug into it to add alternative HTTP transports, Reactor support, serialization, validation, HTTP sessions and security.

Every source says the same thing about deployment: it publishes Maven artifacts and runs no process of its own ([micronaut-core › Interfaces](../micronaut-core/interfaces.md), [micronaut-servlet › Interfaces](../micronaut-servlet/interfaces.md), [micronaut-reactor › Architecture](../micronaut-reactor/architecture.md), [micronaut-serialization › Architecture](../micronaut-serialization/architecture.md), [micronaut-validation › Architecture](../micronaut-validation/architecture.md), [micronaut-session › Architecture](../micronaut-session/architecture.md), [micronaut-security › Architecture](../micronaut-security/architecture.md)). So the "system boundary" here is the boundary of a Micronaut application that uses these libraries. Network endpoints exist only because the libraries mount routes and filters in that application.

Two things cross the boundary:

- **Build time.** An application developer compiles code with the annotation processors of several parts. The processors write bean definitions, introspections, serdes and validation metadata into the application.
- **Run time.** HTTP clients call the application. The application calls identity providers, JWKS endpoints, LDAP directories, Oracle Database and downstream HTTP services.

## Context diagram

```mermaid
flowchart LR
  dev["Application developer"]
  build["Build tool<br/>Gradle / Maven / pyronaut"]
  clients["HTTP and WebSocket clients<br/>browsers, SPAs, services"]
  inetd["inetd / socket activation"]
  container["External servlet container<br/>WAR host"]
  subgraph sys["Micronaut application using core runtime and web libraries"]
    libs["micronaut-core, -servlet, -reactor,<br/>-serialization, -validation,<br/>-session, -security"]
  end
  idp["OAuth 2.0 / OpenID Connect provider"]
  jwks["JWKS endpoints"]
  ldap["LDAP directory"]
  oracle["Oracle Database"]
  downstream["Downstream HTTP services"]
  graalpy["GraalPy engine"]
  maven["Maven Central"]

  dev --> build
  build -->|"runs annotation processors"| libs
  clients -->|"HTTP/1.1, HTTP/2, HTTP/3, WebSocket"| libs
  inetd -->|"stdin/stdout or inherited socket"| libs
  container -->|"Servlet 6 API"| libs
  libs -->|"discovery, token, userinfo, end session"| idp
  libs -->|"GET JWK Set"| jwks
  libs -->|"JNDI bind and search"| ldap
  libs -->|"end-user security context"| oracle
  libs -->|"HttpClient calls with propagated tokens"| downstream
  libs -->|"embeds for Python beans"| graalpy
  maven -->|"artifacts"| build
```

## People

| Actor | Interaction | Source |
|---|---|---|
| Application developer | Writes annotated Java, Kotlin, Groovy or Python code, adds the libraries and their processors to the build, and configures `micronaut.*` properties | [micronaut-core › Architecture](../micronaut-core/architecture.md), [micronaut-validation › Architecture](../micronaut-validation/architecture.md), [micronaut-serialization › Architecture](../micronaut-serialization/architecture.md) |
| End user / API client | Sends HTTP requests with Basic, Bearer, cookie (`JWT`) or session (`SESSION` cookie, `Authorization-Info` / `X-Auth-Token` headers) credentials | [micronaut-security › Architecture](../micronaut-security/architecture.md), [micronaut-session › Interfaces](../micronaut-session/interfaces.md) |
| Operator | Reads management endpoints (`/health`, `/info`, `/loggers`, ...) that the application exposes | [micronaut-core › Interfaces](../micronaut-core/interfaces.md) |

## External systems

| External system | Used by | What flows | Source |
|---|---|---|---|
| OAuth 2.0 / OpenID Connect authorization server | micronaut-security (`micronaut-security-oauth2`) | `GET {issuer}/.well-known/openid-configuration`, browser redirects to the authorization endpoint, `POST` to the token endpoint, `GET /userinfo`, end-session redirects, `client_credentials` grants | [micronaut-security › Interfaces](../micronaut-security/interfaces.md) |
| JWKS endpoints | micronaut-security (`micronaut-security-jwt`) | `GET` of the JWK Set (no redirects), optionally cached in a Micronaut Cache named `jwks` | [micronaut-security › JWT module](../micronaut-security/components/security-jwt.md) |
| LDAP directory | micronaut-security (`micronaut-security-ldap`) | JNDI bind and search per `micronaut.security.ldap.<name>` | [micronaut-security › Supporting modules](../micronaut-security/components/supporting-modules.md) |
| Oracle Database | micronaut-security (`micronaut-security-ojdbc-extensions`) | `EndUserSecurityContext` (token, data roles, attributes) through the ojdbc `EndUserSecurityContextProvider` SPI | [micronaut-security › Interfaces](../micronaut-security/interfaces.md) |
| Downstream HTTP services | micronaut-core HTTP client, wrapped by micronaut-reactor and filtered by micronaut-security | Requests addressed through `micronaut.http.services.<id>` or a `DiscoveryClient`, carrying propagated or client-credentials tokens | [micronaut-core › HTTP client](../micronaut-core/components/http-client.md), [micronaut-reactor › Interfaces](../micronaut-reactor/interfaces.md), [micronaut-security › Runtime flows](../micronaut-security/flows.md) |
| Servlet containers (Jetty 12, Tomcat 11, Undertow 2.3, any Servlet 6 container) | micronaut-servlet | Embedded, or as the host of a WAR that boots Micronaut through `MicronautServletInitializer` | [micronaut-servlet › Architecture](../micronaut-servlet/architecture.md) |
| JDK `com.sun.net.httpserver` | micronaut-servlet (`micronaut-http-server-jdk`) | `HttpExchange` wrapped as Servlet API facades | [micronaut-servlet › Architecture](../micronaut-servlet/architecture.md) |
| inetd / socket activation | micronaut-servlet (POJA modules) | One HTTP/1.1 connection over stdin/stdout or an inherited channel | [micronaut-servlet › POJA runtime](../micronaut-servlet/components/poja.md) |
| GraalPy engine | micronaut-core (`context-python`) | Python beans run in pooled GraalPy contexts | [micronaut-core › Python support](../micronaut-core/components/python.md) |
| Alternative session stores (the guide names Micronaut Redis) | micronaut-session | Implement the `SessionStore` SPI; not part of this system | [micronaut-session › Architecture](../micronaut-session/architecture.md) |
| Jakarta JSON-P / JSON-B consumers | micronaut-serialization | Discover `MicronautJsonProvider` / `MicronautJsonbReflectionProvider` through `META-INF/services` | [micronaut-serialization › Architecture](../micronaut-serialization/architecture.md) |
| Maven Central | all parts | Every part publishes its artifacts and a BOM there | [micronaut-core › Development](../micronaut-core/development.md) |

Other Micronaut projects that are outside this system are named by the sources as optional collaborators: Micronaut Cache (session's Caffeine store, security's JWKS cache), Micronaut Data (security auditing), Micronaut AOT (security build-time metadata), Micronaut Hibernate Validator (a fully spec-compliant alternative to micronaut-validation) and Micronaut Sourcegen (code generation for core and serialization). See [Integration › Unmatched interfaces](integration.md#unmatched-interfaces).

## What crosses the boundary

| Direction | Mechanism | Examples |
|---|---|---|
| Inbound HTTP | Routes and filters mounted in the host application | Application `@Controller` routes; management endpoints from core (`GET /health`, `POST /refresh`, ...); security endpoints (`POST /login`, `POST /logout`, `GET /keys`, `GET /oauth/login/{provider}`, ...) — see [Integration](integration.md#http-endpoints-mounted-in-the-host-application) |
| Inbound HTTP conventions | Headers and cookies the libraries read and write | `SESSION` cookie and `Authorization-Info` / `X-Auth-Token` headers (session); `Authorization: Bearer`, `JWT`, `JWT_REFRESH_TOKEN`, `OAUTH2_STATE`, `OPENID_NONCE`, `OAUTH2_PKCE`, `__Host-csrfToken` cookies and `Reporting-Endpoints` header (security) |
| Outbound HTTP | Micronaut HTTP client | OIDC discovery, token and userinfo calls, JWKS fetches, downstream service calls |
| Outbound other | JNDI, JDBC SPI | LDAP bind/search, Oracle end-user security context |
| Build time | Annotation processors loaded through `ServiceLoader` | `inject-java`, `micronaut-serde-processor`, `micronaut-validation-processor`, `micronaut-security-processor`, `micronaut-servlet-processor` — see [Flows › Compile time](flows.md#5-compile-time-assembling-one-application-from-several-processors) |
| Configuration | Properties read from the environment | `micronaut.server.*`, `micronaut.session.*`, `micronaut.security.*`, `micronaut.serde.*`, `micronaut.validator.*`, `reactor.*`, `micronaut.servlet.*` — see [Cross-cutting concerns](cross-cutting.md#configuration-namespaces) |

Next level down: [Containers](containers.md).
