---
title: Architecture
summary: C4-style view of micronaut-security - the published Gradle modules, how they depend on each other, the bean-driven extension design, and how the directory layout maps to them.
order: 10
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - security/build.gradle.kts
  - security-jwt/build.gradle.kts
  - security-oauth2/build.gradle.kts
  - security-session/build.gradle.kts
  - security-csrf/build.gradle.kts
  - security-aot/build.gradle.kts
  - security/src/main/java/io/micronaut/security/filters/SecurityFilter.java
  - AGENTS.md
---

# Architecture

Micronaut Security is a **library**, not a service. Nothing in this repository runs on its own: every module is a JAR that a Micronaut application puts on its classpath. The modules contribute beans (filters, controllers, security rules, authentication providers, token validators) that the Micronaut bean context discovers at compile time and wires into the host application. The version documented here is `5.5.4` with Maven group `io.micronaut.security` (`gradle.properties`).

## Context view

```mermaid
flowchart LR
    user["End user / API client<br/>(browser, SPA, service)"]
    subgraph app["Host Micronaut application"]
        sec["micronaut-security modules<br/>(filters, rules, controllers)"]
        appcode["Application controllers<br/>and services"]
    end
    idp["OAuth 2.0 / OpenID Connect<br/>authorization server"]
    jwks["JWKS endpoint"]
    ldap["LDAP directory"]
    sessionstore["Micronaut Session store"]
    downstream["Downstream HTTP services"]
    oracle["Oracle Database<br/>(ojdbc end-user context)"]

    user -->|"HTTP requests with Basic, Bearer,<br/>cookie or session credentials"| sec
    sec -->|"allowed requests"| appcode
    sec -->|"discovery, token, userinfo,<br/>end-session requests"| idp
    sec -->|"fetch JSON Web Key Sets"| jwks
    sec -->|"bind and search"| ldap
    sec -->|"store Authentication in session"| sessionstore
    sec -->|"propagate token /<br/>client-credentials token"| downstream
    sec -->|"end user security context"| oracle
```

The library acts on three sides of the host application:

- **Inbound** – `SecurityFilter` (`security/src/main/java/io/micronaut/security/filters/SecurityFilter.java`) runs in the `ServerFilterPhase.SECURITY` phase of every HTTP request, resolves an `Authentication`, and evaluates `SecurityRule` beans.
- **Outbound** – HTTP client filters attach tokens to calls the application makes (`TokenPropagationHttpClientFilter`, `ClientCredentialsHttpClientFilter`).
- **Upstream identity systems** – OpenID providers, JWKS endpoints and LDAP servers are called to validate credentials.

## Container / module view

Each Gradle subproject in `settings.gradle` is published as `io.micronaut.security:micronaut-<project>` (`useStandardizedProjectNames = true`). The `test-suite*` projects are not published.

```mermaid
flowchart TD
    annotations["micronaut-security-annotations<br/>@Secured, @RunAs, @CreatedBy"]
    processor["micronaut-security-processor<br/>jakarta.annotation mappers"]
    core["micronaut-security<br/>filter, rules, authentication,<br/>endpoints, tokens"]
    jwt["micronaut-security-jwt<br/>Nimbus JWT, JWKS, /keys"]
    oauth2["micronaut-security-oauth2<br/>OAuth 2.0 / OIDC client"]
    session["micronaut-security-session"]
    csrf["micronaut-security-csrf"]
    ldap["micronaut-security-ldap"]
    aot["micronaut-security-aot"]
    html["micronaut-security-html-sanitizer"]
    ojdbc["micronaut-security-ojdbc-extensions"]
    password["micronaut-security-password"]
    argon["micronaut-security-password-argon2-bouncycastle"]
    reporting["micronaut-security-reporting"]
    bom["micronaut-security-bom"]

    processor --> annotations
    core --> annotations
    jwt --> core
    oauth2 --> core
    oauth2 -.->|"compileOnly"| jwt
    oauth2 -.->|"compileOnly"| session
    session --> core
    csrf --> core
    csrf -.->|"compileOnly"| session
    ldap --> core
    html --> core
    aot --> oauth2
    aot --> jwt
    ojdbc --> oauth2
    argon --> password
```

Solid arrows are `api`/`implementation` dependencies; dashed ones are `compileOnly` and become active only if the application adds the other module. `micronaut-security-password` and `micronaut-security-reporting` do not depend on the core module at all (`security-password/build.gradle.kts`, `security-reporting/build.gradle.kts`). `micronaut-security-password-tck` (a JUnit test kit for `PasswordEncoder` implementations) is published but intended for tests.

| Module | Responsibility | Page |
|---|---|---|
| `security` | `SecurityFilter`, security rules, `Authenticator`, login/logout/refresh/introspection controllers, token reading/propagation, Basic auth, X.509, `@RunAs`, data auditing | [Core module](components/security-core.md) |
| `security-annotations` | `@Secured`, `@RunAs`, `@CreatedBy`, `@UpdatedBy`, `SecuredEvaluationContextRegistrar` | [Core module](components/security-core.md) |
| `security-processor` | Compile-time mappers from `jakarta.annotation.security` (`@RolesAllowed`, `@PermitAll`, `@DenyAll`, `@RunAs`) to Micronaut annotations | [Supporting modules](components/supporting-modules.md) |
| `security-jwt` | JWT signing, encryption, parsing and validation (Nimbus JOSE+JWT), JWKS fetching/caching, `/keys` endpoint, signed refresh tokens | [JWT module](components/security-jwt.md) |
| `security-oauth2` | OAuth 2.0 / OpenID Connect client: authorization code (with state, nonce, PKCE), client credentials, end session, userinfo validation, protected resource metadata, `.well-known` proxy | [OAuth 2.0 module](components/security-oauth2.md) |
| `security-session` | Session-based login/logout handlers and `SessionAuthenticationFetcher` on top of Micronaut Session | [Session and CSRF](components/session-and-csrf.md) |
| `security-csrf` | `CsrfFilter`, CSRF token generation, repositories and resolvers | [Session and CSRF](components/session-and-csrf.md) |
| `security-ldap` | `LdapAuthenticationProvider` per `micronaut.security.ldap.<name>` | [Supporting modules](components/supporting-modules.md) |
| `security-aot` | Micronaut AOT code generators that bake OpenID metadata and JWKS into the build | [Supporting modules](components/supporting-modules.md) |
| `security-password`, `security-password-argon2-bouncycastle` | `PasswordEncoder` API and an Argon2id implementation on Bouncy Castle | [Supporting modules](components/supporting-modules.md) |
| `security-html-sanitizer` | OWASP Java HTML Sanitizer integration | [Supporting modules](components/supporting-modules.md) |
| `security-reporting` | `Reporting-Endpoints` response header filter | [Supporting modules](components/supporting-modules.md) |
| `security-ojdbc-extensions` | Oracle JDBC `EndUserSecurityContextProvider` fed from the current Micronaut `Authentication` | [Supporting modules](components/supporting-modules.md) |
| `security-bom` | Bill of materials for all modules | – |

## Key design decisions

### Everything is a bean, and replacement is by bean
Behaviour is assembled from collections of beans ordered by `Ordered`: `AuthenticationFetcher`, `SecurityRule`, `TokenReader`, `TokenValidator`, `AuthenticationProvider`, `LoginHandler`, `LogoutHandler`. The filter takes the **first** fetcher that yields an `Authentication` and the **first** rule that returns something other than `UNKNOWN` (`SecurityFilter.java:185-252`). Applications extend the library by adding beans or replacing them with `@Replaces`, rather than by configuring a fixed pipeline.

### Conditional activation through `@Requires`
Almost every bean carries `@Requires` on configuration properties, classes or other beans. For example `LoginController` exists only when a `LoginHandler` and an `Authenticator` bean exist, and `OauthController` only when `RefreshTokenPersistence` and `RefreshTokenValidator` beans exist (`security/src/main/java/io/micronaut/security/endpoints/OauthController.java:67-71`). The `micronaut.security.authentication` mode (`bearer`, `cookie`, `idtoken`, `session`; `AuthenticationMode.java`) selects which login/logout handlers are created. Many integrations (`micronaut-http-server`, `micronaut-http-client-core`, `micronaut-data-runtime`, `micronaut-management`, `micronaut-websocket`, `micronaut-session`) are `compileOnly` so that the library adapts to what the host application includes.

### Fail closed
Defaults reject: `micronaut.security.reject-not-found` defaults to `true` (`SecurityConfigurationProperties.java:59`); when no rule decides, requests are rejected with 401 (anonymous) or 403 (authenticated) unless the route is unknown and cannot be a static resource (`SecurityFilter.java:235-251`). A `@Secured` expression that evaluates to `null` rejects (`SecuredAnnotationRule.java:88-93`). Recent changes in this line (see `SecurityFilter` deprecations "since 5.5.2") tightened static-resource handling, JWKS clients (no redirect following) and OpenID mapper resolution.

### Reactive core, blocking providers off the event loop
APIs return Reactive Streams `Publisher`s and the implementation uses Project Reactor. Imperative `AuthenticationProvider`s that are `ExecutorAuthenticationProvider`s or annotated `@Blocking` are subscribed on a named executor, never on the Netty event loop (`Authenticator.java:132-146`). `SecurityFilter` re-binds the request's `PropagatedContext` around each fetcher and rule because asynchronous completions (for example a shared JWKS download) may resume on a thread bound to another request (`SecurityFilter.java:180-189`).

### No reflection, GraalVM- and AOT-friendly
All modules apply the `io.micronaut.errorprone.no-reflection` plugin (`buildSrc/src/main/groovy/io.micronaut.build.internal.security-module.gradle`); the only allowed exception is service loading in `SecurityContextHolder` (`security/build.gradle.kts:5-8`). `micronaut-security-aot` precomputes remote metadata at build time. Dedicated `test-suite-graal`, `test-suite-aot` and `test-suite-aot-authserver` projects cover native images and AOT.

### Binary compatibility is enforced
The Micronaut build plugins run binary compatibility checks against previous releases (enabled after `5.5.0` for the password and reporting modules, after `5.1.0` for html-sanitizer and ojdbc-extensions, disabled for `security-processor`). This is why deprecated constructors are kept alongside new `@Inject` constructors throughout the code base.

### Java 25 baseline
Micronaut Framework 5 requires Java 25 (`AGENTS.md`); CI builds only with Java 25 (`.github/workflows/gradle.yml`).

## Directory layout

| Path | Contents |
|---|---|
| `security*/src/main/java/io/micronaut/security/...` | Production code of each published module |
| `security*/src/test/{groovy,java,kotlin}` | Module unit and integration tests (Spock and JUnit) |
| `test-suite*/` | Cross-module integration suites: Groovy, Kotlin, Python (GraalPy), Keycloak (Testcontainers), LDAP, Tomcat/servlet, Geb browser tests, serde/Jackson variants, coverage aggregation |
| `test-suite-utils`, `test-suite-utils-security`, `test-suite-keycloak-docker` | Shared test helpers (for example the Keycloak Testcontainers wrapper) |
| `src/main/docs/guide` | AsciiDoc user guide (`toc.yml` lists pages) |
| `buildSrc/` | Convention plugins `io.micronaut.build.internal.security-module`, `security-base`, `security-tests`, `aot-module` |
| `gradle/libs.versions.toml` | Version catalog; additional Micronaut catalogs are imported in `settings.gradle` |
| `.github/workflows/` | CI (mostly synchronised from the Micronaut project template) |

See [Development](development.md) for build and test commands.
