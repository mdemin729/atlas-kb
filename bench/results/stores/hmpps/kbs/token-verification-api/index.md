---
title: token-verification-api
summary: HMPPS Spring Boot (Kotlin) API that records JWT ids issued by HMPPS Auth in Redis so clients can check whether a token is still active or has been revoked at logout.
order: 0
sources:
  - README.md
  - build.gradle.kts
  - src/main/kotlin/uk/gov/justice/digital/hmpps/tokenverification/resource/TokenResource.kt
---

# token-verification-api

`token-verification-api` is a small Spring Boot JSON API from the HMPPS Digital Studio. It controls verification of the OAuth2 access and refresh tokens that HMPPS Auth issues. JWTs are self-contained and stay cryptographically valid until they expire. This service adds a server-side allow-list so that a token can be revoked earlier, for example when the user logs out of auth.

HMPPS Auth registers each token's `jti` against the auth session (`authJwtId`) it came from. On logout, HMPPS Auth deletes every token for that session. Client applications call `POST /token/verify` and get back `{"active": true|false}`. All state lives in Redis (AWS ElastiCache in Cloud Platform) as Spring Data Redis hashes with a 24-hour TTL.

Main technologies: Kotlin on JDK 25, Spring Boot with the HMPPS Gradle plugin `uk.gov.justice.hmpps.gradle-spring-boot`, Spring Security OAuth2 resource server (JWKS from HMPPS Auth), Spring Data Redis, and springdoc-openapi. It is packaged as `ghcr.io/ministryofjustice/token-verification-api` and deployed with Helm (`generic-service`) to the dev, stage, preprod and prod environments.

```mermaid
flowchart LR
  hmppsAuth["HMPPS Auth"] -->|"register / revoke tokens"| tva["token-verification-api"]
  clients["HMPPS client apps"] -->|"POST /token/verify"| tva
  tva -->|"JWKS"| hmppsAuth
  tva --> redis[("Redis / ElastiCache")]
```

## Pages

- [Architecture](architecture.md): C4-style context and component views of token-verification-api, its Redis and HMPPS Auth dependencies, key design decisions and the package layout.
- [Interfaces](interfaces.md): Every HTTP endpoint token-verification-api provides and every service, data store, package and secret it consumes, with required roles and evidence.
- [Runtime flows](flows.md): Sequence diagrams for registering access and refresh tokens, verifying a token, revoking a session on logout, and self-revocation.
- [Data model](data-model.md): The Redis Token entity (jwtId, authJwtId, subject), its secondary-index keys, phantom keys, 24-hour TTL and the keyspace-notification caveat on ElastiCache.
- [Development and deployment](development.md): How to build, run locally with Redis and HMPPS Auth via docker-compose, test with embedded Redis, and how CI builds and deploys to dev/stage/preprod/prod.
- [Glossary](glossary.md): Definitions of jwtId/jti, authJwtId, subject, active, phantom keys, ROLE_AUTH_TOKEN_VERIFICATION, HMPPS, DPS and other terms used in token-verification-api.
