---
title: Flows
summary: End-to-end scenarios across the Micronaut parts, covering a request through the servlet server with security, validation and sessions, a compile-time build, an OAuth login and a reactive client call.
order: 40
sources:
  - micronaut-servlet/flows.md
  - micronaut-security/flows.md
  - micronaut-session/flows.md
  - micronaut-validation/flows.md
  - micronaut-serialization/flows.md
  - micronaut-reactor/architecture.md
  - micronaut-security/architecture.md
---

# Flows

Each flow follows what the part pages document; where a hand-off between parts is not documented, the text says so.

## 1. Build time: annotation processors cooperate

```mermaid
sequenceDiagram
    participant dev as Developer build
    participant inj as inject-java and core-processor
    participant sp as serde-processor
    participant vp as validation-processor
    participant sec as security-processor
    dev->>inj: javac with annotation processors
    inj->>sp: TypeElementVisitor for Serdeable types
    sp-->>dev: generated serializers and deserializers via Sourcegen
    inj->>vp: TypeElementVisitor for jakarta.validation constraints
    vp-->>dev: RequiresValidation markers and introspection indexes
    inj->>sec: AnnotationMapper for jakarta.annotation.security
    sec-->>dev: Micronaut security annotations
```

Every processor plugs into the `core-processor` visitor model supplied by `micronaut-core` ([core › Architecture](../micronaut-core/architecture.md)). Serde generation must run after `SerdeAnnotationVisitor` ([serialization › Flows](../micronaut-serialization/flows.md)). Validation only marks elements, and the AOP application is done by core ([validation › Flows](../micronaut-validation/flows.md)). Security's processor maps Jakarta annotations (`@RolesAllowed`, `@PermitAll`, `@DenyAll`) to Micronaut's ([security › Architecture](../micronaut-security/architecture.md)).

## 2. Request through the servlet server

```mermaid
sequenceDiagram
    participant c as Client
    participant ct as Jetty or Tomcat or Undertow
    participant sv as DefaultMicronautServlet
    participant h as ServletHttpHandler
    participant sf as SecurityFilter
    participant s as HttpSessionFilter
    participant v as ValidatingInterceptor
    participant m as ObjectMapper
    c->>ct: HTTP request
    ct->>sv: service
    sv->>h: service
    h->>sf: Micronaut filters via RouteExecutor
    sf-->>h: allowed or 401 or 403
    h->>s: session filter if present
    h->>v: controller call with constrained parameters
    v-->>h: proceed or ConstraintViolationException
    h->>m: serialize response body
    h-->>c: response
```

The servlet part of this sequence ([servlet › Flows](../micronaut-servlet/flows.md)) hands routing to core's `RouteExecutor`, so Micronaut HTTP filters run inside it. `SecurityFilter` is the single enforcement point of `micronaut-security` ([security › Flows](../micronaut-security/flows.md)). Its position relative to `HttpSessionFilter` is not documented. The session module declares `http-server-netty` as an optional dependency, so its support under the servlet server is not determined from the sources. Validation maps `ConstraintViolationException` to HTTP 400 through `ConstraintExceptionHandler`, which needs `micronaut-http-server`. The same sequence works under core's Netty server with `ServletHttpHandler` replaced by the Netty pipeline ([core › HTTP stack](../micronaut-core/components/http-stack.md)).

## 3. Authorization of a request

1. `SecurityFilter` runs each `AuthenticationFetcher` bean in order and takes the first `Authentication`. The token fetcher validates a bearer token, using `security-jwt` when present. A session fetcher exists in `security-session`.
2. It asks each `SecurityRule` in order. `ALLOWED` proceeds, and `REJECTED` gives 401 when unauthenticated and 403 when authenticated.
3. With no decision, it fails closed unless `micronaut.security.reject-not-found` is false and the path is not a static resource.

Detail: [security › Flows](../micronaut-security/flows.md).

## 4. OAuth 2.0 / OIDC login that ends in a session

```mermaid
sequenceDiagram
    participant u as Browser
    participant app as DefaultOauthController
    participant idp as OIDC provider
    participant ses as micronaut-session
    u->>app: GET /oauth/login/provider
    app-->>u: 302 to provider with state, nonce, PKCE
    u->>idp: authenticate
    idp-->>u: 302 to /oauth/callback/provider
    u->>app: GET /oauth/callback/provider
    app->>idp: token request with code
    idp-->>app: tokens
    app->>ses: store login in session when session login is configured
    app-->>u: redirect with cookie
```

State, nonce and PKCE are held in a cookie or the session ([security › Flows](../micronaut-security/flows.md)). The `micronaut-session` dependency of `security-oauth2` is `compileOnly`, so the session path is active only when the session module is on the classpath ([security › Interfaces](../micronaut-security/interfaces.md)). The session cookie `SESSION` is written by `HttpSessionFilter` ([session › Flows](../micronaut-session/flows.md)). Exactly which security class calls the `SessionStore` was not read.

## 5. Reactor-typed HTTP client call

A host application injects `ReactorHttpClient`. The `Bridged*` classes in `micronaut-reactor-http-client` delegate to the client that `micronaut-http-client` from core resolves, and they are `@Secondary` so they do not replace the default beans ([reactor › Architecture](../micronaut-reactor/architecture.md)). With `io.micrometer:context-propagation` on the classpath the Micronaut `PropagatedContext` is carried across Reactor threads. Otherwise a scheduler hook does it. `micronaut-security` uses `micronaut-http-client` and `micronaut-reactor` for token and JWKS requests, and `ReactiveJwksSignature` fetches remote keys ([security › Interfaces](../micronaut-security/interfaces.md)).

## 6. Session lifecycle

First request: no cookie, `SessionArgumentBinder` creates a session when a controller takes a `Session` parameter, and the filter saves it and sets `Set-Cookie: SESSION=...`. Later requests resolve the id, load it from the `SessionStore`, and save only if new or modified. Expiry publishes `SessionExpiredEvent`. See [session › Flows](../micronaut-session/flows.md) and [Data](data.md).
