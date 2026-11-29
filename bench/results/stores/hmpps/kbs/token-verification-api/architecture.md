---
title: Architecture
summary: C4-style context and component views of token-verification-api, its Redis and HMPPS Auth dependencies, key design decisions and the package layout.
order: 10
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/tokenverification/TokenVerificationApplication.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/tokenverification/config/ResourceServerConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/tokenverification/resource/TokenResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/tokenverification/service/TokenService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/tokenverification/data/TokenRepository.kt
  - helm_deploy/token-verification-api/values.yaml
  - docker-compose.yml
---

# Architecture

`token-verification-api` is one Spring Boot (Kotlin) service. It keeps a Redis-backed allow-list of JWT ids (`jti`) that HMPPS Auth has issued. HMPPS Auth registers each access or refresh token as it issues it. On logout, HMPPS Auth revokes every token belonging to the auth session. Client applications then ask whether a token is still `active`. A JWT can be cryptographically valid and unexpired but still revoked, and this service is how revocation is enforced.

## Context view

```mermaid
flowchart LR
  subgraph callers["Callers"]
    hmppsAuth["HMPPS Auth<br/>(hmpps-auth)"]
    clients["HMPPS client apps<br/>(e.g. whereabouts)"]
  end
  tva["token-verification-api<br/>Spring Boot, Kotlin"]
  redis[("tva-elasticache-redis<br/>AWS ElastiCache Redis")]
  jwks["HMPPS Auth JWKS<br/>/auth/.well-known/jwks.json"]
  appInsights["Azure Application Insights"]

  hmppsAuth -->|"POST /token, POST /token/refresh, DELETE /token"| tva
  clients -->|"POST /token/verify, DELETE /token/self"| tva
  tva -->|"hashes, index sets"| redis
  tva -->|"fetch signing keys"| jwks
  tva -->|"telemetry via Java agent"| appInsights
```

- **HMPPS Auth** writes and deletes token records. It needs the role `ROLE_AUTH_TOKEN_VERIFICATION` (`TokenResource.kt:65`). In `docker-compose.yml` the `hmpps-auth` image runs with the `token-verification` profile and `TOKENVERIFICATION_ENDPOINT_URL` pointing at this service.
- **Client applications** call `/token/verify` with any valid HMPPS Auth bearer token. The README's smoke test goes through "whereabouts". The repository does not say which other clients call the service.
- **Redis** is the only data store. In Kubernetes the connection comes from the `tva-elasticache-redis` secret (`helm_deploy/token-verification-api/values.yaml`).
- **JWKS**: each environment sets `SPRING_SECURITY_OAUTH2_RESOURCESERVER_JWT_JWK_SET_URI` to HMPPS Auth's JWKS URL (`helm_deploy/values-*.yaml`). The `dev` Spring profile uses the bundled `local-public-key.pub` instead.

## Component view

```mermaid
flowchart TD
  subgraph app["token-verification-api (single deployable)"]
    security["ResourceServerConfiguration<br/>+ AuthAwareTokenConverter"]
    resource["TokenResource<br/>/token"]
    service["TokenService"]
    repo["TokenRepository<br/>Spring Data Redis"]
    errors["TokenVerificationExceptionHandler"]
    health["HealthInfo, ProductIdInfoContributor"]
    openapi["OpenApiConfiguration"]
  end
  decoder["JwtDecoder (Spring auto-config)"]
  redis[("Redis")]

  security --> resource
  resource --> service
  service --> decoder
  service --> repo
  repo --> redis
  resource -.->|"exceptions"| errors
```

| Component | File | Responsibility |
|---|---|---|
| `ResourceServerConfiguration` | `config/ResourceServerConfiguration.kt` | Stateless security chain with CSRF disabled. Health, info and Swagger paths are open. Every other request needs a valid JWT. Turns on `@PreAuthorize`. |
| `AuthAwareTokenConverter` | `config/ResourceServerConfiguration.kt:45` | Merges the standard scope authorities with the JWT's `authorities` claim, so HMPPS Auth roles such as `ROLE_AUTH_TOKEN_VERIFICATION` work in `hasRole(...)`. |
| `TokenResource` | `resource/TokenResource.kt` | REST controller for `/token`. Turns spaces in `authJwtId` and `accessJwtId` back into `+`. |
| `TokenService` | `service/TokenService.kt` | Decodes and validates the JWT, pulls out `jti` and `sub`, and saves, looks up or deletes records. |
| `TokenRepository` / `Token` | `data/TokenRepository.kt` | Redis hash `token` with a 1-day TTL. `authJwtId` and `subject` are indexed. |
| `TokenVerificationExceptionHandler` | `config/TokenVerificationExceptionHandler.kt` | Maps `ValidationException` and `BadJwtException` to a 400 `ErrorResponse`. |
| `HealthInfo` / `ProductIdInfoContributor` | `health/` | Add `version` to `/health` and `productId` to `/info`. |
| `OpenApiConfiguration` | `config/OpenApiConfiguration.kt` | OpenAPI metadata and server URLs for prod, preprod, dev and local. |
| `AppConfig` | `TokenVerificationApplication.kt:18` | Turns on Redis repositories with keyspace events at startup. |
| `VersionOutputter` | `config/VersionOutputter.kt` | Logs the build version on `ApplicationReadyEvent`. |

## Key design decisions

- **Allow-list, not a deny-list.** A token is `active` only if its `jti` exists in Redis (`TokenService.kt:19`). A token that was never registered, or whose record has expired, verifies as `active: false`. This means HMPPS Auth must register every token it issues.
- **Session-level revocation.** Every record carries the `authJwtId` of the auth session that owns it. A refresh token inherits the `authJwtId` of the access token it was issued against (`TokenService.kt:32`). One `DELETE /token?authJwtId=...` therefore removes every access and refresh token from that session. If the access token is not in Redis, the refresh token is silently not stored.
- **Validate the JWT before touching Redis.** Every write and verify goes through `JwtDecoder.decode`. That checks the signature against the configured JWKS or public key, and the expiry. A missing `jti` or `sub` gives a `ValidationException`, which becomes a 400. Expired or forged tokens never reach Redis.
- **Fixed 24-hour TTL.** `@RedisHash(timeToLive = 86400)` expires every record a day after it was written, whatever the token's own `exp` (`TokenRepository.kt:15`).
- **ElastiCache constraint on keyspace events.** Spring Data Redis needs keyspace notifications to clean up secondary indexes when a record expires. AWS ElastiCache does not allow `CONFIG SET`, so `keyspaceNotificationsConfigParameter` defaults to empty. The `local-redis` profile sets it to `Ex` for a standalone Redis (`TokenVerificationApplication.kt:16-22`, `application-local-redis.yml`).
- **Internal endpoints hidden from docs.** Only `POST /token/verify` appears in the OpenAPI spec. The write, revoke and self-revoke endpoints are marked `@Hidden`. Swagger is off by default and switched on in `dev` and in the dev Helm values.
- **Space-to-plus fix.** `authJwtId` values can be base64 strings containing `+`. When these arrive unencoded in a query string they decode as spaces, so the controller puts the `+` back (`TokenResource.kt:95`).

## Directory layout

| Path | Contents |
|---|---|
| `src/main/kotlin/uk/gov/justice/digital/hmpps/tokenverification/` | `TokenVerificationApplication.kt` (entry point, `AppConfig`) |
| `.../config/` | Security, OpenAPI, exception handler, version logging |
| `.../resource/` | `TokenResource` controller and `TokenDto` |
| `.../service/` | `TokenService` business logic |
| `.../data/` | `Token` entity and `TokenRepository` |
| `.../health/` | Actuator health and info contributors |
| `src/main/resources/` | `application.yml`, `application-dev.yml`, `application-local-redis.yml`, `local-public-key.pub`, `logback-spring.xml` |
| `src/test/` | Unit and integration tests; embedded Redis on port 6380 |
| `helm_deploy/` | Helm chart wrapping `generic-service` and `generic-prometheus-alerts`, with per-environment values |
| `.github/workflows/` | CI/CD and security scans |

See [Flows](flows.md) for runtime sequences and [Data model](data-model.md) for the Redis key layout.
