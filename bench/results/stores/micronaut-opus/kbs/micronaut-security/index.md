---
title: Micronaut Security
summary: Official Micronaut security library - authentication, authorization, JWT, OAuth 2.0/OpenID Connect client, sessions, CSRF and LDAP as modules plugged into Micronaut HTTP applications.
order: 0
sources:
  - README.md
  - AGENTS.md
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
---

# Micronaut Security

Micronaut Security (`micronaut-projects/micronaut-security`, version `5.5.4`, Maven group `io.micronaut.security`) is the official security solution for the Micronaut framework. It is a multi-module **library**: applications add one or more `micronaut-security-*` JARs and get an HTTP server filter that authenticates every request and evaluates authorization rules, plus optional login/logout endpoints, token handling and integrations with identity providers.

The core module provides the `SecurityFilter`, pluggable `AuthenticationFetcher`s, `SecurityRule`s (`@Secured`, intercept-URL map, IP patterns, sensitive endpoints), the `Authenticator` over application-supplied `AuthenticationProvider`s, built-in `/login`, `/logout`, `/oauth/access_token` and `/token_info` endpoints, bearer/cookie token reading, outbound token propagation, `@RunAs`, X.509 and data auditing. Add-on modules provide JWT signing and validation with JWKS (`micronaut-security-jwt`), an OAuth 2.0 / OpenID Connect client with authorization code, PKCE, client credentials and end session (`micronaut-security-oauth2`), session authentication, CSRF protection, LDAP authentication, Argon2 password encoding, Micronaut AOT optimizations, an OWASP HTML sanitizer, a `Reporting-Endpoints` header filter and an Oracle JDBC end-user security context provider.

Everything is assembled from Micronaut beans activated by `@Requires` conditions, so behaviour depends on which modules and configuration (`micronaut.security.*`) the host application has. The code is reactive (Project Reactor), reflection-free and tested for GraalVM native images and Micronaut AOT.

**Main technologies:** Java 25, Micronaut Framework 5 (core 5.2.x), Project Reactor, Micronaut Serde, Nimbus JOSE+JWT, JNDI for LDAP, Bouncy Castle, OWASP Java HTML Sanitizer, Gradle with Micronaut build plugins; tests in Spock, JUnit, Kotlin and GraalPy with Testcontainers (Keycloak, MySQL, Selenium).

## Context

```mermaid
flowchart LR
    client["Users and API clients"]
    subgraph host["Micronaut application using micronaut-security"]
        filter["SecurityFilter and rules"]
        endpoints["/login /logout /oauth/* /keys"]
        clientFilters["HTTP client filters"]
    end
    idp["OAuth 2.0 / OpenID provider"]
    jwks["JWKS endpoints"]
    ldap["LDAP directory"]
    downstream["Downstream services"]
    oracle["Oracle Database"]
    client --> filter
    client --> endpoints
    endpoints --> idp
    filter --> jwks
    filter --> idp
    endpoints --> ldap
    clientFilters --> downstream
    clientFilters --> idp
    host --> oracle
```

## Pages

- [Architecture](architecture.md) – C4-style view of micronaut-security - the published Gradle modules, how they depend on each other, the bean-driven extension design, and how the directory layout maps to them.
- [Interfaces](interfaces.md) – What micronaut-security provides (Maven artifacts, HTTP endpoints it mounts in host apps, events, SPIs) and consumes (libraries, OpenID/OAuth providers, JWKS, LDAP, Oracle DB, configuration).
- [Core module (micronaut-security)](components/security-core.md) – The security filter, security rules, Authenticator and authentication providers, built-in login/logout/refresh/introspection controllers, token readers and propagation, and @Secured/@RunAs.
- [JWT module (micronaut-security-jwt)](components/security-jwt.md) – How JWTs are generated, signed, encrypted, parsed and validated with Nimbus JOSE+JWT, how remote JWKS are fetched, cached and backed off, and the /keys endpoint.
- [OAuth 2.0 / OpenID Connect module](components/security-oauth2.md) – The OAuth 2.0 / OIDC client - per-provider login and callback routes, authorization code with state, nonce and PKCE, client credentials, end session, userinfo token validation, protected resource metadata and the .well-known proxy.
- [Session and CSRF modules](components/session-and-csrf.md) – Session-based authentication on Micronaut Session (login/logout handlers, session fetcher) and the CSRF filter with its token generator, repositories (cookie, session) and resolvers (header, form field).
- [Supporting modules](components/supporting-modules.md) – LDAP authentication, Argon2 password encoding, build-time AOT optimizations, jakarta.annotation mappers, OWASP HTML sanitizer, Reporting-Endpoints header, and the Oracle JDBC end-user security context provider.
- [Runtime flows](flows.md) – Sequence diagrams for securing a request with a bearer JWT, username/password login, OpenID Connect authorization-code login, refresh-token exchange, and outbound token propagation.
- [Configuration reference](configuration.md) – Map of micronaut.security.* configuration prefixes to the classes that bind them, with defaults that change behaviour (enablement, paths, cookie names, authentication mode).
- [Development](development.md) – How to build and test micronaut-security with Gradle and Java 25, which test suite covers what (AOT, GraalVM, Keycloak, LDAP, Python, Geb), and how CI and releases to Maven Central work.
- [Glossary](glossary.md) – Definitions of Micronaut Security terms such as AuthenticationFetcher, SecurityRule, authentication mode, RunAs, JWKS, PKCE, state, nonce, end session and token propagation.
