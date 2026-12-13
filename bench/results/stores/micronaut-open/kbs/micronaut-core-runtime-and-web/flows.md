---
title: Cross-part flows
summary: End-to-end scenarios that cross Micronaut part boundaries - a request on the servlet runtime, secured login, session creation, validated call returning 400, serialization and compile-time setup.
order: 40
sources:
  - micronaut-core/flows.md
  - micronaut-servlet/flows.md
  - micronaut-security/flows.md
  - micronaut-session/flows.md
  - micronaut-validation/flows.md
  - micronaut-serialization/flows.md
  - micronaut-reactor/architecture.md
  - micronaut-security/components/optional-modules.md
---

# Cross-part flows

Each part documents its own sequence in its `flows.md`. This page stitches them together where they meet. Steps the sources do not show are marked as such.

## 1. Compile time: annotation processors cooperate

The host application compiles with several processors. Each one is a visitor on the language-neutral model of `micronaut-core` (`core-processor`).

```mermaid
sequenceDiagram
    participant dev as Application build
    participant core as inject-java and core-processor
    participant serde as serde-processor
    participant val as validation-processor
    participant sec as security-processor
    dev->>core: compile annotated sources
    core->>serde: visit types with Serdeable
    serde-->>core: generated Serde classes via Sourcegen
    core->>val: visit methods with jakarta.validation constraints
    val-->>core: RequiresValidation marks and introspection indexes
    core->>sec: map jakarta.annotation.security annotations
    sec-->>core: Micronaut Secured style metadata
    core-->>dev: BeanDefinitions, proxies, introspections
```

Sources: [core › Architecture](../micronaut-core/architecture.md), [serialization › Flows](../micronaut-serialization/flows.md), [validation › Flows](../micronaut-validation/flows.md), [security › Architecture](../micronaut-security/architecture.md). The order between the three processors is not described; only serde documents an internal ordering requirement (its own two visitors).

## 2. HTTP request on a servlet runtime with security and session

Core's default pipeline is Netty (`RoutingInBoundHandler`, see [core › Flows](../micronaut-core/flows.md)). With `micronaut-servlet` the container and `DefaultMicronautServlet` replace Netty and call the same router, so Micronaut filters such as `SecurityFilter` and `HttpSessionFilter` run in both cases. That the two filter implementations run unchanged under the servlet runtime is inferred from the servlet claim that it reuses `RouteExecutor` and Micronaut filters; neither security nor session documents servlet use.

```mermaid
sequenceDiagram
    participant c as Client
    participant cont as Servlet container
    participant h as ServletHttpHandler
    participant sf as SecurityFilter
    participant sess as HttpSessionFilter
    participant ctl as Controller
    c->>cont: HTTP request
    cont->>h: service via DefaultMicronautServlet
    h->>sf: Micronaut server filters via router
    sf->>sf: fetch Authentication then check SecurityRules
    sf->>sess: proceed when allowed
    sess->>ctl: bind Session argument and invoke
    ctl-->>h: result
    h-->>cont: headers and body
    cont-->>c: HTTP response
```

Relative order of `SecurityFilter` and `HttpSessionFilter` is not stated in the sources. What is stated: `security-session`'s fetcher runs before token fetching (`TokenAuthenticationFetcher.ORDER - 100`) ([security › Optional modules](../micronaut-security/components/optional-modules.md)).

## 3. Username/password login that returns a JWT

1. `POST /login` reaches `LoginController` in `micronaut-security`.
2. `Authenticator` asks the application-supplied `AuthenticationProvider` beans (the library ships only LDAP and OAuth-related ones). Blocking providers are scheduled on an executor; reactive ones use `micronaut-reactor` types.
3. On success `LoginHandler` returns tokens as JSON, cookies, or a session, and `LoginSuccessfulEvent` is published.
4. The request body is decoded and the token JSON encoded with the configured serde (`micronaut-serde-api` is a dependency of `security`).

Details: [security › Flows](../micronaut-security/flows.md). That step 4 uses `ObjectMapper` specifically is inferred from the `serde-api` dependency.

## 4. OAuth 2.0 / OIDC login that ends in a session

```mermaid
sequenceDiagram
    participant u as Browser
    participant app as security-oauth2 DefaultOauthController
    participant idp as OIDC provider
    participant ss as security-session and micronaut-session
    u->>app: GET /oauth/login/provider
    app-->>u: 302 to provider
    u->>idp: authenticate
    idp-->>u: 302 to /oauth/callback/provider
    u->>app: callback with code
    app->>idp: token request
    idp-->>app: tokens
    app->>ss: login handler stores Authentication in session
    ss-->>u: Set-Cookie SESSION
```

The state, nonce and PKCE are persisted in a cookie or the session ([security › Flows](../micronaut-security/flows.md)). Whether the final response uses a cookie or a session depends on the configured `LoginHandler`; the session branch relies on `security-session` and `micronaut-session` ([session › Flows](../micronaut-session/flows.md)).

## 5. Session creation and reuse

The first request without a cookie: `SessionArgumentBinder` creates a session via `SessionStore.newSession()` only if a controller parameter is a `Session` or uses `@SessionValue`; `HttpSessionFilter` saves it when `isNew()` and sets `Set-Cookie SESSION=...`. Later requests resolve the id, load the session via `findSession`, and re-encode the id. On expiry `InMemorySessionStore` publishes `SessionExpiredEvent`. Full diagram: [session › Flows](../micronaut-session/flows.md).

## 6. Validated controller call that becomes HTTP 400

```mermaid
sequenceDiagram
    participant c as Client
    participant srv as Core router and server
    participant ctl as Controller proxy
    participant vi as ValidatingInterceptor
    participant eh as ConstraintExceptionHandler
    c->>srv: request
    srv->>ctl: invoke with bound arguments
    ctl->>vi: intercept at InterceptPhase.VALIDATE
    vi-->>ctl: throws ConstraintViolationException
    ctl-->>srv: exception
    srv->>eh: error handling lookup
    eh-->>c: 400 Bad Request
```

Validation marks the class at compile time and applies AOP from `micronaut-core`; the exception handler is a bean in `micronaut-validation` that uses `ErrorResponseProcessor`. Which core component dispatches the exception to the handler is not shown in the validation pages; core documents `ErrorRoute` lookups in the router ([core › Flows](../micronaut-core/flows.md)). For `Publisher` return types validation goes through `ReactiveValidator`, which depends on `micronaut-reactor`/`micronaut-core-reactive`.

## 7. JSON body handling with serialization

`micronaut-serialization` supplies `ObjectMapper` (extends core's `JsonMapper`, `JacksonJsonMapper` is `@Primary`). Core's HTTP stack uses the registered `JsonMapper` for message bodies. The serde lookup precedence (declared bean, generated serde for the exact type, runtime serde from introspection) is in [serialization › Flows](../micronaut-serialization/flows.md). The statement that core's HTTP server picks the serde mapper instead of Jackson Databind is stated by the serialization source ("It replaces Jackson Databind as the `JsonMapper`") and not independently by core.

## 8. Reactor context across a client call

`micronaut-reactor` installs scheduler hooks (or Micrometer automatic propagation when `io.micrometer:context-propagation` is present) so core's `PropagatedContext` follows `Mono` and `Flux` across threads. `ReactorHttpClient` and related `Bridged*` classes delegate to the client that core's registry resolves. See [reactor › Architecture](../micronaut-reactor/architecture.md).
