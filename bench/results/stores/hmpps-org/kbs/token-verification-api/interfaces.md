---
title: Interfaces
summary: Every HTTP endpoint token-verification-api provides and every service, data store, package and secret it consumes, with required roles and evidence.
order: 20
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/tokenverification/resource/TokenResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/tokenverification/config/ResourceServerConfiguration.kt
  - src/main/resources/application.yml
  - helm_deploy/token-verification-api/values.yaml
  - helm_deploy/values-dev.yaml
  - helm_deploy/values-stage.yaml
  - helm_deploy/values-preprod.yaml
  - helm_deploy/values-prod.yaml
  - docker-compose.yml
  - build.gradle.kts
  - Dockerfile
provides:
  - kind: http-endpoint
    name: "POST /token/verify"
    note: Returns {active} for a JWT (body or caller's bearer token); any authenticated caller
  - kind: http-endpoint
    name: "POST /token"
    note: Register an access token under authJwtId; ROLE_AUTH_TOKEN_VERIFICATION
  - kind: http-endpoint
    name: "POST /token/refresh"
    note: Register a refresh token linked to accessJwtId; ROLE_AUTH_TOKEN_VERIFICATION
  - kind: http-endpoint
    name: "DELETE /token"
    note: Revoke all tokens for an authJwtId session; ROLE_AUTH_TOKEN_VERIFICATION
  - kind: http-endpoint
    name: "DELETE /token/self"
    note: Revoke the caller's own bearer token
  - kind: http-endpoint
    name: "GET /health"
  - kind: http-endpoint
    name: "GET /health/ping"
  - kind: http-endpoint
    name: "GET /info"
  - kind: http-endpoint
    name: "GET /v3/api-docs"
    note: Only when springdoc is enabled (dev)
  - kind: service
    name: "token-verification-api"
    note: Kubernetes service and ingress hosts token-verification-api[-env].prison.service.justice.gov.uk
  - kind: service
    name: "ghcr.io/ministryofjustice/token-verification-api"
    note: Container image
  - kind: datastore
    name: "tva-elasticache-redis"
    note: ElastiCache Redis holding token records
consumes:
  - kind: service
    name: "hmpps-auth"
    note: JWT issuer; JWKS used to validate tokens
  - kind: http-endpoint
    name: "GET /auth/.well-known/jwks.json"
    note: HMPPS Auth JWK set
  - kind: datastore
    name: "tva-elasticache-redis"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-data-redis"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-security"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-oauth2-resource-server"
  - kind: package
    name: "org.springdoc:springdoc-openapi-starter-webmvc-ui"
  - kind: package
    name: "com.fasterxml.jackson.module:jackson-module-kotlin"
  - kind: package
    name: "com.google.guava:guava"
  - kind: package
    name: "uk.gov.justice.hmpps.gradle-spring-boot"
    note: HMPPS Gradle plugin supplying Spring Boot web, actuator and App Insights setup
---

# Interfaces

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `POST /token/verify` | Body is a raw JWT string (optional). If there is no body, the caller's own `Authorization: Bearer` token is verified. Returns `200 {"active": true\|false}`, or `400 ErrorResponse` when the JWT is invalid, expired, or has no `jti`/`sub`. Any authenticated caller can use it. This is the only endpoint in the OpenAPI spec. | `resource/TokenResource.kt:56` |
| http-endpoint | `POST /token?authJwtId={id}` | Body is the access-token JWT. Saves a `Token(jti, authJwtId, sub)`. Needs `ROLE_AUTH_TOKEN_VERIFICATION`. `@Hidden`. | `resource/TokenResource.kt:64-69` |
| http-endpoint | `POST /token/refresh?accessJwtId={id}` | Body is the refresh-token JWT. Saves it under the `authJwtId` of the existing access token. Does nothing if that access token is unknown. Needs `ROLE_AUTH_TOKEN_VERIFICATION`. `@Hidden`. | `resource/TokenResource.kt:71-79` |
| http-endpoint | `DELETE /token?authJwtId={id}` | Deletes every token indexed under the auth session. Needs `ROLE_AUTH_TOKEN_VERIFICATION`. `@Hidden`. | `resource/TokenResource.kt:81-86` |
| http-endpoint | `DELETE /token/self` | Deletes the record for the `jti` of the caller's bearer token. Any authenticated caller. `@Hidden`. | `resource/TokenResource.kt:88-93` |
| http-endpoint | `GET /health`, `/health/ping`, `/health/liveness`, `/health/readiness` | Spring Actuator at base path `/`, with probes enabled. `HealthInfo` adds `version`. Unauthenticated. | `src/main/resources/application.yml:32-45`, `health/HealthInfo.kt` |
| http-endpoint | `GET /info` | Build info plus `productId` (Helm `productId: DPS017`). Unauthenticated. | `health/ProductIdInfoContributor.kt` |
| http-endpoint | `GET /v3/api-docs`, `/swagger-ui/index.html` | OpenAPI and Swagger UI. Off by default; on in the `dev` profile and the dev Helm values. | `application.yml:50-56`, `application-dev.yml`, `helm_deploy/values-dev.yaml` |
| service | `token-verification-api` | Ingress hosts `token-verification-api-dev`, `-stage`, `-preprod` and `token-verification-api.prison.service.justice.gov.uk`. Ingress is allow-listed to the `moj_cloud_platform` and `digital_staff_and_mojo` groups. | `helm_deploy/values-*.yaml`, `helm_deploy/token-verification-api/values.yaml` |
| service | `ghcr.io/ministryofjustice/token-verification-api` | Docker image built on `hmpps-eclipse-temurin:25-jre-jammy` with the App Insights agent. | `Dockerfile`, `.github/workflows/pipeline.yml` |
| datastore | `tva-elasticache-redis` | Owns the `token:*` keyspace (see [Data model](data-model.md)). | `helm_deploy/token-verification-api/values.yaml:30` |

### Authorization model

- All `/token*` paths need a bearer JWT that validates against the configured key source (`ResourceServerConfiguration.kt:38-40`).
- Roles come from the JWT `authorities` claim as well as scopes (`AuthAwareTokenConverter`). `hasRole('AUTH_TOKEN_VERIFICATION')` matches the authority `ROLE_AUTH_TOKEN_VERIFICATION`.
- A missing or invalid bearer token gets `401`. The wrong role gets `403` (`src/test/.../resource/TokenResourceTest.kt`).

### Error body

`ErrorResponse { status, errorCode?, userMessage?, developerMessage?, moreInfo? }` (`config/TokenVerificationExceptionHandler.kt:46`). `userMessage` starts with `Validation failure: ` or `Bad JWT: `.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-auth` | Issues the JWTs. It also calls the write and revoke endpoints; docker-compose runs it with profile `token-verification` and `TOKENVERIFICATION_ENDPOINT_URL`. | `docker-compose.yml:28-40` |
| http-endpoint | `GET /auth/.well-known/jwks.json` | JWKS used by Spring's `JwtDecoder`. Cluster URLs are `http://hmpps-auth.hmpps-auth-{dev,preprod,prod}.svc.cluster.local/auth/.well-known/jwks.json`. Stage uses `https://sign-in-stage.hmpps.service.justice.gov.uk/auth/.well-known/jwks.json`. | `helm_deploy/values-*.yaml` |
| datastore | `tva-elasticache-redis` | ElastiCache Redis over TLS (`SPRING_DATA_REDIS_SSL_ENABLED=true`). | `helm_deploy/token-verification-api/values.yaml` |
| other | Azure Application Insights | Java agent (`-javaagent:agent.jar`), configured by `applicationinsights.json` / `applicationinsights.dev.json`. | `Dockerfile`, `applicationinsights.json` |
| package | `org.springframework.boot:spring-boot-starter-data-redis` | Redis repositories | `build.gradle.kts:19` |
| package | `org.springframework.boot:spring-boot-starter-security` | Security filter chain | `build.gradle.kts:20` |
| package | `org.springframework.boot:spring-boot-starter-oauth2-resource-server` | JWT decoding and validation | `build.gradle.kts:21` |
| package | `org.springdoc:springdoc-openapi-starter-webmvc-ui` | OpenAPI and Swagger UI (`swagger-ui` pinned to 5.34.1) | `build.gradle.kts:22-26` |
| package | `com.fasterxml.jackson.module:jackson-module-kotlin` | JSON | `build.gradle.kts:28` |
| package | `com.google.guava:guava` | Declared dependency; no direct use in `src/main` was found | `build.gradle.kts:29` |
| package | `uk.gov.justice.hmpps.gradle-spring-boot` | HMPPS Gradle plugin 11.1.2 | `build.gradle.kts:2` |

### Configuration and secrets (names only)

| Name | Source | Purpose |
|---|---|---|
| `SPRING_DATA_REDIS_HOST` | secret `tva-elasticache-redis` key `primary_endpoint_address` | Redis host |
| `SPRING_DATA_REDIS_PASSWORD` | secret `tva-elasticache-redis` key `auth_token` | Redis auth |
| `SPRING_DATA_REDIS_SSL_ENABLED` | Helm values | TLS to Redis |
| `APPLICATIONINSIGHTS_CONNECTION_STRING` | secret `token-verification-api-application-insights` | Telemetry |
| `APPLICATIONINSIGHTS_CONFIGURATION_FILE` | Helm values | Selects the App Insights config file |
| `SPRING_SECURITY_OAUTH2_RESOURCESERVER_JWT_JWK_SET_URI` | Helm values per environment | JWKS location |
| `spring.security.oauth2.resourceserver.jwt.public-key-location` | `application-dev.yml` | Local public key instead of JWKS |
| `application.keyspace-notifications` | `application-local-redis.yml` | Redis `notify-keyspace-events` value (empty by default) |
| `product-id` | Helm `productId` | Shown in `/info` |
| `SPRING_PROFILES_ACTIVE` | Helm (`logstash`), compose (`local-redis`) | Profile selection |
