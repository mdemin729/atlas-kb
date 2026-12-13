---
title: Micronaut Security
summary: Official Micronaut security library family (authentication, authorization, JWT, OAuth 2.0/OIDC, sessions, CSRF, LDAP) published as io.micronaut.security artifacts, version 5.5.4.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
  - AGENTS.md
---

# Micronaut Security

Micronaut Security is the official security solution for the Micronaut Framework. It is a multi-module Gradle build that publishes libraries under Maven group `io.micronaut.security` (version 5.5.4, Java 25 baseline). Host applications add the modules they need, and the libraries contribute an HTTP server filter, security rules, authentication providers and a few endpoints through Micronaut's bean conditions.

The core `security` module implements the request pipeline: `SecurityFilter` fetches an `Authentication` (token, session, X.509), then evaluates `SecurityRule`s (`@Secured`, intercept-url-map, IP patterns, sensitive endpoints). Add-on modules provide JWT handling (Nimbus JOSE, JWKS), OAuth 2.0 / OpenID Connect login and client credentials, session login, CSRF protection, LDAP authentication, password encoding (Argon2), Reporting-Endpoints headers, HTML sanitizing, Oracle end-user context and AOT/GraalVM support.

The repository also contains many non-published `test-suite*` projects, and the AsciiDoc user guide under `src/main/docs/guide`.

Main technologies: Java 25, Gradle (Kotlin/Groovy DSL, shared Micronaut build plugins), Micronaut 5, Reactor, Nimbus JOSE+JWT, Micronaut Serde, GraalVM native image, Testcontainers/Keycloak.

```mermaid
flowchart LR
    client["Browser / API client"] --> app["Micronaut app with micronaut-security-* modules"]
    app --> idp["OAuth 2.0 / OIDC provider"]
    app --> jwks["JWKS endpoint"]
    app --> ldap["LDAP server"]
```

## Pages

- [Architecture](architecture.md) - Module structure, design decisions and directory layout.
- [Interfaces](interfaces.md) - Published artifacts and endpoints; consumed services and libraries.
- [Core module](components/security-core.md) - SecurityFilter pipeline and rule order, fetchers, token validators, Authenticator strategies, login/logout/refresh endpoints, RunAs, annotations, processor.
- [security-jwt](components/security-jwt.md) - JWT parse/signature/claims validation, signature configurations, JWKS fetching with cache and failure back-off, refresh tokens, `/keys`.
- [security-oauth2](components/security-oauth2.md) - OAuth 2.0 / OIDC clients, dynamic login/callback routes, state/nonce/PKCE, ID token validation, end session, client credentials, UserInfo validator, well-known proxy, protected resource metadata.
- [Optional modules](components/optional-modules.md) - Session, CSRF (HMAC tokens, repositories), LDAP (decoy bind, pooling), Argon2id password encoding, Reporting-Endpoints, Oracle end-user context, sanitizer, AOT.
- [Runtime flows](flows.md) - Request authorization, login, OAuth code flow sequences.
- [Development](development.md) - Build, test suites, CI, conventions.
- [Glossary](glossary.md) - Project-specific terms.
