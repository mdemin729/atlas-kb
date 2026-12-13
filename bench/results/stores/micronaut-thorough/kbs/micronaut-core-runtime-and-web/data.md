---
title: Data
summary: Which Micronaut part owns which runtime state (sessions, serialized types, keys, validation metadata), the absence of shared datastores, and how state moves between parts.
order: 50
sources:
  - micronaut-session/interfaces.md
  - micronaut-session/architecture.md
  - micronaut-session/flows.md
  - micronaut-security/interfaces.md
  - micronaut-security/architecture.md
  - micronaut-serialization/architecture.md
  - micronaut-validation/architecture.md
---

# Data

None of the seven parts owns a database, queue or file store. State is in-process, with two optional external stores supplied from outside the system.

## Ownership

| Data | Owner | Where it lives | Notes |
|---|---|---|---|
| HTTP session attributes | micronaut-session | `InMemorySessionStore` (Caffeine via `micronaut-cache-caffeine`) by default; `SessionStore<S>` is replaceable | The Redis store comes from `micronaut-redis`, outside the system ([session › Interfaces](../micronaut-session/interfaces.md)) |
| Current session on a request | micronaut-session | Request attribute `micronaut.SESSION` | Read by binders, `SessionLocaleResolver`, `SessionLogElement` ([session › Architecture](../micronaut-session/architecture.md)) |
| Session id | micronaut-session | Cookie `SESSION`, or headers `Authorization-Info` and `X-Auth-Token` | |
| Authentication | micronaut-security | `SecurityContext`, set by `SecurityFilter` per request | [security › Flows](../micronaut-security/flows.md) |
| OAuth state, nonce, PKCE | micronaut-security (`security-oauth2`) | Cookie or session | |
| Signing keys | micronaut-security (`security-jwt`) | Configured secrets, or remote JWKS fetched and cached; exposed at `GET /keys` | Cache from `micronaut-cache-core` (`compileOnly`) |
| Refresh tokens | micronaut-security | Application-supplied `RefreshTokenPersistence` bean | The library provides no store ([security › Interfaces](../micronaut-security/interfaces.md)) |
| User credentials and directory data | external | Application `AuthenticationProvider`, LDAP server | |
| Serializers and deserializers | micronaut-serialization | Generated classes at compile time; `DefaultSerdeRegistry` at run time | [serialization › Flows](../micronaut-serialization/flows.md) |
| Constraint metadata | micronaut-validation | `RequiresValidation` markers and `@Introspected` indexes at compile time | [validation › Flows](../micronaut-validation/flows.md) |
| Active request count | micronaut-servlet | `ServletHttpHandler.activeRequests`, for graceful shutdown | [servlet › Flows](../micronaut-servlet/flows.md) |

## How state propagates

- **Request attribute hand-off.** `HttpSessionFilter` stores the session under `micronaut.SESSION`. Consumers in the session module read it there. Whether `micronaut-security` reads sessions through the same attribute is not determined.
- **Events.** Session lifecycle and login events are published in-process through `ApplicationEventPublisher`. No consumer inside the system is documented ([Integration](integration.md)).
- **Reactor threads.** `micronaut-reactor` carries Micronaut's `PropagatedContext` across Reactor operators ([reactor › Architecture](../micronaut-reactor/architecture.md)).
- **Compile time to run time.** Generated serdes, bean definitions and validation markers are produced by the processors and consumed by the runtime modules of the same repository.

## Oracle JDBC

Two optional modules touch Oracle drivers. `security-ojdbc-extensions` supplies an end-user security context from the current `Authentication` through `oracle.jdbc.spi.EndUserSecurityContextProvider`. `serde-oracle-jdbc-json` is a serialization format module. Whether the two are used together is not documented.
