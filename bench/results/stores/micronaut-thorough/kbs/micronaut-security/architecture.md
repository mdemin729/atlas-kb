---
title: Architecture
summary: Module structure of Micronaut Security (core, JWT, OAuth 2.0/OIDC, session, CSRF, LDAP and others), how requests flow through them, key design decisions, and how directories map to modules.
order: 10
sources:
  - settings.gradle
  - gradle.properties
  - AGENTS.md
  - security/src/main/java/io/micronaut/security/filters/SecurityFilter.java
  - security/build.gradle.kts
  - security-jwt/build.gradle.kts
  - security-oauth2/build.gradle.kts
---

# Architecture

Micronaut Security is a multi-module Gradle build (`rootProject.name = 'security-parent'` in `settings.gradle`) that publishes a family of libraries under the Maven group `io.micronaut.security` (`gradle.properties`, version `5.5.4`). It is not a deployable service: applications built with Micronaut add these libraries as dependencies and they contribute beans, HTTP filters, controllers and configuration.

## Context view

```mermaid
flowchart LR
    user["Browser / API client"]
    app["Micronaut application<br/>(uses micronaut-security-* jars)"]
    idp["OAuth 2.0 / OpenID Connect provider<br/>(Keycloak, Okta, GitHub ...)"]
    jwks["Remote JWKS endpoint"]
    ldapSrv["LDAP server"]
    oracle["Oracle database<br/>(ojdbc extension)"]
    downstream["Downstream HTTP services"]
    user -->|"HTTP requests, cookies, Bearer tokens"| app
    app -->|"authorization code, token, userinfo, end session"| idp
    app -->|"fetch signing keys"| jwks
    app -->|"bind and search"| ldapSrv
    app -->|"end-user security context"| oracle
    app -->|"propagate token / client credentials"| downstream
```

The framework dependencies (Micronaut core, HTTP server/client, Serde, Reactor, Validation, Session, Cache, Data) are resolved from Micronaut version catalogs imported in `settings.gradle` (`importMicronautCatalog(...)`).

## Module view

```mermaid
flowchart TD
    annotations["security-annotations<br/>@Secured, @RunAs, @CreatedBy"]
    processor["security-processor<br/>Jakarta annotation mappers"]
    core["security<br/>filter, rules, authenticator, endpoints"]
    jwt["security-jwt<br/>Nimbus JOSE JWT, JWKS, /keys"]
    oauth2["security-oauth2<br/>OAuth 2.0 and OIDC client"]
    session["security-session"]
    csrf["security-csrf"]
    ldap["security-ldap"]
    password["security-password<br/>+ argon2-bouncycastle, tck"]
    reporting["security-reporting"]
    sanitizer["security-html-sanitizer"]
    ojdbc["security-ojdbc-extensions"]
    aot["security-aot"]
    bom["security-bom"]
    core --> annotations
    jwt --> core
    oauth2 --> core
    session --> core
    csrf --> core
    ldap --> core
    reporting --> core
    oauth2 -.->|"compileOnly"| jwt
    oauth2 -.->|"compileOnly"| session
    processor -.->|"annotation processor for"| core
    aot -.->|"build-time JWKS / OIDC metadata"| jwt
    bom -.->|"aligns versions of"| core
```

Not every edge above is verified from build files; the `api(projects...)` edges for `security`→`security-annotations`, `security-jwt`→`security`, and `security-oauth2`→`security` plus `compileOnly` on `security-jwt` are verified in the respective `build.gradle.kts` files. `security-ojdbc-extensions` depends on `security-oauth2` (`implementation`, `security-ojdbc-extensions/build.gradle.kts`) and uses its client credentials client. Source-level dependencies of `security-csrf` on core types (`SessionIdResolver`, `SessionPopulator`, `LoginCookieProvider`) and of `security-ldap` on `ExecutorAuthenticationProvider` are visible in the code; the build files of `security-session`, `security-csrf`, `security-ldap`, `security-reporting` and `security-aot` were not read ("not determined from the repository").

| Module | Responsibility | Page |
|---|---|---|
| `security-annotations` | `@Secured`, `@RunAs`, `@CreatedBy`, `@UpdatedBy` | [core](components/security-core.md) |
| `security-processor` | Maps `jakarta.annotation.security` annotations (`@RolesAllowed`, `@PermitAll`, `@DenyAll`, `@RunAs`) to Micronaut's | [core](components/security-core.md) |
| `security` | Security filter and rule order, fetchers, token validators, authenticator, login/logout/refresh/introspection endpoints, `RunAs`, events | [core](components/security-core.md) |
| `security-jwt` | JWT generation and validation, JWKS fetching and caching, refresh tokens, `/keys` | [jwt](components/security-jwt.md) |
| `security-oauth2` | OAuth 2.0 / OIDC login routes, state/nonce/PKCE, ID token validation, end session, client credentials, UserInfo validator, well-known proxy, protected resource metadata | [oauth2](components/security-oauth2.md) |
| `security-session`, `security-html-sanitizer`, `security-aot` | Session login/fetcher, HTML sanitizing, AOT code generators (summarised, not examined in detail) | [optional modules](components/optional-modules.md) |
| `security-csrf` | HMAC CSRF tokens, session/cookie repositories, `CsrfFilter` | [optional modules](components/optional-modules.md#security-csrf) |
| `security-ldap` | LDAP authentication provider per named configuration | [optional modules](components/optional-modules.md#security-ldap) |
| `security-password`, `security-password-argon2-bouncycastle`, `security-password-tck` | `PasswordEncoder` with Argon2id PHC strings, BouncyCastle hash function, contract tests | [optional modules](components/optional-modules.md#security-password) |
| `security-reporting` | `Reporting-Endpoints` response header | [optional modules](components/optional-modules.md#security-reporting) |
| `security-ojdbc-extensions` | Oracle JDBC end-user security context from the current `Authentication` | [optional modules](components/optional-modules.md#security-ojdbc-extensions) |
| `security-bom` | Bill of materials | [development](development.md) |
| `test-suite*` | Integration, native-image, AOT, Keycloak, Python tests (not published) | [development](development.md) |

## Key design decisions

- **One servlet-agnostic filter plus pluggable strategies.** `SecurityFilter` (`security/src/main/java/io/micronaut/security/filters/SecurityFilter.java`) is the single enforcement point. It collects every `AuthenticationFetcher` bean, takes the first that yields an `Authentication`, then asks each `SecurityRule` bean in order. Everything else (token, session, X.509, basic auth, custom headers) plugs in as a bean.
- **Fail closed.** If no rule decides and the request matches no route, the filter rejects unless `micronaut.security.reject-not-found` is false *and* a `StaticResourceMatcher` says it is not a static resource (`SecurityFilter.checkRules`).
- **Feature modules are opt-in by classpath.** Beans use `@Requires(classes=...)`, `@Requires(beans=...)` and `@Requires(property=...)`, so adding a module jar activates it.
- **Reactive core, imperative friendly.** `Authenticator` supports both `ReactiveAuthenticationProvider` and blocking `AuthenticationProvider`, scheduling blocking ones on an executor (`security/.../authentication/Authenticator.java`).
- **GraalVM / AOT first.** `noReflection` is configured in `security/build.gradle.kts`; `security-aot` generates build-time JWKS and OIDC metadata fetchers; dedicated `test-suite-graal` and `test-suite-aot*` projects exist.
- **Binary compatibility.** Public APIs are preserved; old constructors are deprecated rather than changed (`@Deprecated(forRemoval = true)` on `SecurityFilter` constructors). Non-public APIs get `@Internal` (`AGENTS.md`).
- **Java 25 baseline** (`AGENTS.md`, CI matrix `java: ['25']`).

## Directory layout

| Path | Contents |
|---|---|
| `security*/` | One Gradle module per published artifact; Java under `src/main/java/io/micronaut/security/...` |
| `security-bom/` | BOM project |
| `test-suite*/` | Non-published test projects (Groovy, Kotlin, Java, Python) |
| `src/main/docs/guide/` | AsciiDoc user guide, `toc.yml` |
| `buildSrc/` | Convention plugins such as `io.micronaut.build.internal.security-module`, `io.micronaut.build.internal.aot-module` |
| `.github/workflows/` | CI, release, snapshot, GraalVM, Sonar (many synced from `micronaut-project-template`) |
| `.agents/`, `.clinerules/`, `AGENTS.md` | Contributor/agent guidance |
