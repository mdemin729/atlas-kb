---
title: Data ownership
summary: Which part owns which runtime data — HTTP sessions, security tokens and cookies, request attributes, propagated context, caches — and how that data moves between parts inside one application.
order: 50
sources:
  - micronaut-session/interfaces.md
  - micronaut-session/components/session-core.md
  - micronaut-session/components/http-session-filter.md
  - micronaut-security/interfaces.md
  - micronaut-security/components/security-core.md
  - micronaut-security/components/session-and-csrf.md
  - micronaut-security/components/security-jwt.md
  - micronaut-reactor/flows.md
  - micronaut-serialization/architecture.md
  - micronaut-validation/architecture.md
---

# Data ownership

None of the parts owns a database, message broker or cache server. Every source says so explicitly. micronaut-security does pass an end-user context to an Oracle Database, but that database belongs to the application ([Integration › Shared data stores](integration.md#shared-data-stores)). The data that matters at system level is **in-process state**: sessions, credentials carried in cookies and headers, request attributes and context propagated across threads. This page records who owns each item and which other parts read or write it.

## Ownership map

```mermaid
flowchart LR
  subgraph sessionPart["micronaut-session"]
    store["SessionStore<br/>InMemorySessionStore on Caffeine"]
    attr["Request attribute micronaut.SESSION"]
  end
  subgraph securityPart["micronaut-security"]
    authn["Authentication in security context"]
    tokens["JWT, refresh, OAuth state, nonce, PKCE, CSRF tokens"]
    jwksCache["JWKS cache named jwks"]
  end
  subgraph corePart["micronaut-core"]
    pctx["PropagatedContext"]
    req["HttpRequest attributes"]
  end
  reactorPart["micronaut-reactor hooks"]
  external["External stores<br/>Micronaut Redis, Oracle Database"]

  attr -->|"stored on"| req
  authn -->|"session mode: saved into"| store
  tokens -->|"session repositories: saved into"| store
  store -.->|"alternative SessionStore beans"| external
  authn -->|"ojdbc end-user context"| external
  reactorPart -->|"carries across threads"| pctx
  pctx -->|"holds current request"| req
```

## Data items

| Data | Owner (defines storage and lifecycle) | Other parts that read or write it | Where it lives | Evidence |
|---|---|---|---|---|
| HTTP session (`Session`, attributes) | micronaut-session | security writes `Authentication` (key `SecurityFilter.AUTHENTICATION`), the CSRF token (`csrfToken`), and optionally OAuth state, nonce and PKCE; application controllers via `Session` / `@SessionValue` | `InMemorySessionStore` (Caffeine, sliding `max-inactive-interval`, optional `max-active-sessions`), or any other `SessionStore` bean | [micronaut-session › Session core and store](../micronaut-session/components/session-core.md), [micronaut-security › Session and CSRF](../micronaut-security/components/session-and-csrf.md) |
| Session ID on the wire | micronaut-session | — | `SESSION` cookie (Base64) and `Authorization-Info` / `X-Auth-Token` headers; both strategies are active by default | [micronaut-session › HTTP session filter](../micronaut-session/components/http-session-filter.md) |
| Current session for a request | micronaut-session | security (`SessionAuthenticationFetcher`, handlers, CSRF repository), session's own binders | Request attribute `micronaut.SESSION`; helper `SessionForRequest` | [micronaut-session › Interfaces](../micronaut-session/interfaces.md) |
| `Authentication` of the current request | micronaut-security | Application code via `SecurityService`, binders or `SecurityContextHolder`; token propagation reads the validated token | Request security context; in `session` mode also the session; in `cookie` mode the `JWT` cookie | [micronaut-security › Core module](../micronaut-security/components/security-core.md) |
| Access and refresh tokens | micronaut-security | Applications must supply `RefreshTokenPersistence` to enable refresh. The library ships no implementation | JSON body (`bearer`), cookies `JWT` / `JWT_REFRESH_TOKEN` (`cookie`), ID token cookie (`idtoken`) | [micronaut-security › Core module](../micronaut-security/components/security-core.md) |
| OAuth 2.0 state, OIDC nonce, PKCE verifier | micronaut-security (`micronaut-security-oauth2`) | micronaut-session when the session persistence variants are used | Cookies `OAUTH2_STATE`, `OPENID_NONCE`, `OAUTH2_PKCE`, or the session | [micronaut-security › Session and CSRF](../micronaut-security/components/session-and-csrf.md), [micronaut-security › Interfaces](../micronaut-security/interfaces.md) |
| CSRF token | micronaut-security (`micronaut-security-csrf`) | micronaut-session (`SessionCsrfTokenRepository`, order -100) | Cookie `__Host-csrfToken` (order 0) or session attribute `csrfToken` | [micronaut-security › Session and CSRF](../micronaut-security/components/session-and-csrf.md) |
| Remote JWK Sets | micronaut-security (`micronaut-security-jwt`) | Micronaut Cache (outside the system) when a cache named `jwks` exists; AOT-generated code can bake JWKS into the build | In-memory fetcher state, Micronaut Cache, or generated classes | [micronaut-security › JWT module](../micronaut-security/components/security-jwt.md) |
| `PropagatedContext` (MDC, tracing, request) | micronaut-core | micronaut-reactor installs Reactor hooks that carry it; security re-binds it around each fetcher and rule | Thread-local, plus Reactor `ContextView` key `ReactorPropagation.PROPAGATED_CONTEXT_REACTOR_CONTEXT_VIEW_KEY` | [micronaut-core › Glossary](../micronaut-core/glossary.md), [micronaut-reactor › Runtime flows](../micronaut-reactor/flows.md), [micronaut-security › Architecture](../micronaut-security/architecture.md) |
| End-user security context for Oracle | micronaut-security (`micronaut-security-ojdbc-extensions`) | Oracle JDBC driver (external) via `EndUserSecurityContextProvider` | Oracle Database session | [micronaut-security › Supporting modules](../micronaut-security/components/supporting-modules.md) |
| Serde lookup cache | micronaut-serialization | — | `ConcurrentHashMap` per `TypeKey` in `DefaultSerdeRegistry` | [micronaut-serialization › Architecture](../micronaut-serialization/architecture.md) |
| Constraint and group-sequence caches | micronaut-validation | — | Capped `CopyOnWriteMap`s in `DefaultValidator` | [micronaut-validation › Architecture](../micronaut-validation/architecture.md) |

## How session data propagates

1. **Load.** On every request, `HttpSessionFilter` resolves the ID and calls `SessionStore.findSession` asynchronously. It puts the result in `micronaut.SESSION`.
2. **Use.** Security's `SessionAuthenticationFetcher` reads the stored `Authentication`. Controllers bind `Session` or `@SessionValue`, and binding a non-nullable `Session` creates one.
3. **Save.** The filter's response phase calls `SessionStore.save` for new or modified sessions and writes the ID with every encoder. WebSocket messages and close events also trigger a save of modified sessions (`SessionWebSocketEventListener`).
4. **Expire or delete.** Caffeine removal causes become `SessionExpiredEvent` / `SessionDeletedEvent` (both subtypes of `SessionDestroyedEvent`). Security logout deletes through the store.

Sources: [micronaut-session › HTTP session filter](../micronaut-session/components/http-session-filter.md), [micronaut-session › Binding and integrations](../micronaut-session/components/binding-and-integrations.md), [micronaut-security › Session and CSRF](../micronaut-security/components/session-and-csrf.md).

The in-memory store is local to one JVM. Sessions are shared across application instances only if a distributed `SessionStore` (the guide names Micronaut Redis) replaces it. That store lives outside this system ([micronaut-session › Architecture](../micronaut-session/architecture.md)).
