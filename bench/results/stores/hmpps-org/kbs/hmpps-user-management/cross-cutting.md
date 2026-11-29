---
title: Cross-cutting concerns
summary: Conventions shared across HMPPS user management - HMPPS Auth JWTs and token propagation (user, service, system tokens), role-based authorisation, configuration from Kubernetes secrets, auditing, telemetry, health and Helm deployment.
order: 60
sources:
  - hmpps-manage-users/architecture.md
  - hmpps-manage-users/interfaces.md
  - hmpps-manage-users/authorisation.md
  - hmpps-manage-users-api/interfaces.md
  - hmpps-manage-users-api/components/upstream-adapters.md
  - hmpps-manage-users-api/development.md
  - hmpps-external-users-api/architecture.md
  - hmpps-external-users-api/components/access-control.md
  - nomis-user-roles-api/architecture.md
  - token-verification-api/architecture.md
  - token-verification-api/interfaces.md
  - hmpps-audit-api/architecture.md
  - hmpps-kotlin-lib/components/resource-server.md
  - hmpps-kotlin-lib/components/observability.md
  - hmpps-spring-boot-sqs/configuration.md
  - hmpps-spring-boot-sqs/components/telemetry.md
  - hmpps-typescript-lib/components/azure-telemetry.md
---

# Cross-cutting concerns

## Authentication: one token issuer

HMPPS Auth issues every JWT in the system. Each API is an OAuth2 resource server and validates bearer tokens against the HMPPS Auth JWKS:

| Part | How the resource server is set up | JWKS configuration |
|---|---|---|
| `hmpps-manage-users-api` | `hmpps-kotlin-spring-boot-starter` | `spring.security.oauth2.resourceserver.jwt.jwk-set-uri` |
| `nomis-user-roles-api` | `hmpps-kotlin-spring-boot-starter`, with no local `SecurityFilterChain` | `${api.base.url.oauth}/.well-known/jwks.json` |
| `hmpps-audit-api` | `hmpps-kotlin-spring-boot-starter` DSL | `${oauth.endpoint.url}/.well-known/jwks.json` |
| `hmpps-external-users-api` | Its own `ResourceServerConfiguration` + `AuthAwareTokenConverter` | `${api.base.url.oauth}/.well-known/jwks.json` |
| `token-verification-api` | Its own `ResourceServerConfiguration` + `AuthAwareTokenConverter` | `SPRING_SECURITY_OAUTH2_RESOURCESERVER_JWT_JWK_SET_URI` |

Sources: [hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md), [nomis-user-roles-api › Architecture](../nomis-user-roles-api/architecture.md), [hmpps-audit-api › Interfaces](../hmpps-audit-api/interfaces.md), [hmpps-external-users-api › Interfaces](../hmpps-external-users-api/interfaces.md), [token-verification-api › Architecture](../token-verification-api/architecture.md). In every case, roles are read from the JWT `authorities` claim. For the shared library implementation, see [hmpps-kotlin-lib › Resource server](../hmpps-kotlin-lib/components/resource-server.md).

A JWT stays cryptographically valid until it expires. Revocation is therefore a separate check: the UI calls `token-verification-api` on every request ([Flows › Sign-in](flows.md#1-sign-in-and-per-request-token-verification)).

## Token propagation along a request

| Hop | Token used | Why | Evidence |
|---|---|---|---|
| Browser → `hmpps-manage-users` | Session cookie holding `{token, username, authSource}` | Passport session in Redis | [hmpps-manage-users › Flows](../hmpps-manage-users/flows.md) |
| `hmpps-manage-users` → `hmpps-manage-users-api` | The administrator's own access token (`asUser`) | The API is the authority on permissions. The UI's own role guards only hide pages and redirect early | [hmpps-manage-users › Architecture](../hmpps-manage-users/architecture.md) |
| `hmpps-manage-users-api` → upstream, **user** client | The caller's token, copied from `UserContext` | Upstreams enforce the caller's own rights, for example group-manager limits in external-users and LSA scoping in NOMIS | [hmpps-manage-users-api › Upstream adapters](../hmpps-manage-users-api/components/upstream-adapters.md) |
| `hmpps-manage-users-api` → upstream, **service** client | Client-credentials token, cached | Lookups the caller may not be allowed to make, such as cross-source search and token creation in HMPPS Auth | same |
| `hmpps-manage-users-api` → `nomis-user-roles-api`, **system** client | Client credentials via `authorisedWebClient` from `hmpps-kotlin-lib` | Bulk-job listeners have no inbound request | same |

Because each upstream receives the administrator's token, data-level rules are applied where the data lives:

- `hmpps-external-users-api` applies `MaintainUserCheck` group overlap ([hmpps-external-users-api › Access control](../hmpps-external-users-api/components/access-control.md)).
- `nomis-user-roles-api` limits searches to users the LSA administers, unless the caller holds `ROLE_MAINTAIN_ACCESS_ROLES_ADMIN` ([nomis-user-roles-api › Architecture](../nomis-user-roles-api/architecture.md)).

Upstream 4xx responses are passed back unchanged by `hmpps-manage-users-api`, so a 403 from NOMIS reaches the UI as a 403.

## Authorisation by role

Roles come from HMPPS Auth and are checked at three layers:

1. the UI's `authRoleGuardMiddleware` ([hmpps-manage-users › Authorisation](../hmpps-manage-users/authorisation.md));
2. `@PreAuthorize` in `hmpps-manage-users-api`;
3. `@PreAuthorize` again in the upstream API.

The role names are mostly the same at each layer. Examples include `ROLE_MAINTAIN_ACCESS_ROLES[_ADMIN]`, `ROLE_CREATE_USER`, `ROLE_MAINTAIN_OAUTH_USERS`, `ROLE_AUTH_GROUP_MANAGER`, `ROLE_ROLES_ADMIN`, `ROLE_MAINTAIN_EMAIL_DOMAINS`, `ROLE_MANAGE_USER_ALLOW_LIST`, `ROLE_MANAGE_USER_BULK_JOBS` and `ROLE_CONTRACT_MANAGER_VIEW_GROUP` ([hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md), [hmpps-external-users-api › Interfaces](../hmpps-external-users-api/interfaces.md), [nomis-user-roles-api › Interfaces](../nomis-user-roles-api/interfaces.md)).

The platform services use their own roles:

- `ROLE_AUTH_TOKEN_VERIFICATION`, for HMPPS Auth writing tokens;
- `ROLE_AUDIT`, `ROLE_PRISONER_AUDIT` and `ROLE_QUERY_AUDIT__*`, for audit readers;
- `ROLE_AUDIT_API_QUEUE_ADMIN`, for queue admin.

## Auditing: two mechanisms

| Mechanism | Parts | What is recorded |
|---|---|---|
| Structured HMPPS audit events on SQS, stored by `hmpps-audit-api` | `hmpps-manage-users` (via `hmpps-audit-client`), `hmpps-manage-users-api` and `hmpps-external-users-api` (via `HmppsAuditService`) | UI page views, searches, downloads and bulk submissions. Bulk role assignments. `ADD_ROLE` for external users |
| Application Insights custom events only | `nomis-user-roles-api` (`NURA-*`), `hmpps-external-users-api` (for example `ExternalUserCreated`, `ExternalUserRoleAddSuccess`), `hmpps-manage-users-api` (for example `DPSUserCreateFailure`) | Every mutation in NOMIS and external users |

As a result, a role removal from an external user or a NOMIS account change reaches `hmpps-audit-api` only if the UI audits that action. Whether the UI audits every mutation is described in [hmpps-manage-users › API client and services](../hmpps-manage-users/components/api-client-and-services.md). See also [Integration › Audit queue](integration.md#audit-queue).

## Configuration

- **Kubernetes secrets.** Every deployable reads URLs, credentials and queue names from Kubernetes secrets that are mapped to environment variables. Examples: `sqs-hmpps-audit-secret`, `hmpps-auth-rds-instance-output`, `tva-elasticache-redis`, `rds-instance-output`, `hmpps-redis` ([hmpps-manage-users-api › Development](../hmpps-manage-users-api/development.md), [hmpps-external-users-api › Interfaces](../hmpps-external-users-api/interfaces.md)).
- **Queues.** The Kotlin services bind queues as `hmpps.sqs.queues.<id>` from `HMPPS_SQS_QUEUES_<ID>_QUEUE_NAME` / `_DLQ_NAME` ([hmpps-spring-boot-sqs › Configuration](../hmpps-spring-boot-sqs/configuration.md)). The Node UI uses `AUDIT_SQS_QUEUE_URL` / `AUDIT_SQS_REGION` / `AUDIT_SERVICE_NAME` instead.
- **Upstream URLs.** These are set per environment in Helm values. Examples: `MANAGE_USERS_API_URL`, `TOKEN_VERIFICATION_API_URL`, `HMPPS_AUTH_URL` (UI); `HMPPS_AUTH_ENDPOINT_URL`, `EXTERNAL_USERS_ENDPOINT_URL`, `NOMIS_ENDPOINT_URL`, `DELIUS_ENDPOINT_URL` (manage-users-api); `API_BASE_URL_OAUTH` / `OAUTH_ENDPOINT_URL` (others).
- **Feature switches.** These are environment variables, not a flag service. Examples: `TOKEN_VERIFICATION_ENABLED`, `MANAGE_USER_ALLOW_LIST_ENABLED`, `SWITCH_ACCOUNT_ENABLED`, `SAVE_TO_S3_BUCKET`, `AUDIT_CONSOLIDATION_ENABLED`, `hmpps-auth.sync-user`.

## Observability

- **Application Insights.** Every deployable sends telemetry to Azure Application Insights using `APPLICATIONINSIGHTS_CONNECTION_STRING`. The Java agent is documented for `nomis-user-roles-api`, `token-verification-api` and `hmpps-audit-api`. `hmpps-external-users-api` uses a `TelemetryClient` bean that does nothing unless the agent is attached. The UI uses `@ministryofjustice/hmpps-azure-telemetry` (OpenTelemetry v3) ([hmpps-typescript-lib › Azure telemetry](../hmpps-typescript-lib/components/azure-telemetry.md)).
- **Client tracking.** `hmpps-kotlin-lib` client tracking sets `clientId`, `username` and `userUuid` span attributes ([hmpps-kotlin-lib › Observability](../hmpps-kotlin-lib/components/observability.md)). `hmpps-external-users-api` tags spans the same way with its own filter.
- **SQS tracing.** `hmpps-spring-boot-sqs` propagates W3C `traceparent` through message attributes ([hmpps-spring-boot-sqs › Telemetry](../hmpps-spring-boot-sqs/components/telemetry.md)).
- **Health.** Spring Actuator (Kotlin) and `hmpps-monitoring` (UI) serve `/health`, `/health/ping` (`/ping` in the UI) and `/info`. The orchestrating parts aggregate the pings of their upstreams (see [Integration › Health pings](integration.md#health-pings-confirmed)).

## Deployment conventions

| Convention | Applies to | Evidence |
|---|---|---|
| Docker image on `ghcr.io/ministryofjustice/<repo>` | All six deployables | Each part's Interfaces page |
| Helm chart wrapping `generic-service` on the MoJ Cloud Platform (Kubernetes) | All six deployables | [hmpps-manage-users › Architecture](../hmpps-manage-users/architecture.md), [hmpps-manage-users-api › Development](../hmpps-manage-users-api/development.md), [token-verification-api › Architecture](../token-verification-api/architecture.md) |
| Environments dev, stage, preprod, prod | UI, manage-users-api, external-users-api, nomis-user-roles-api, token-verification-api | Each part's Development page |
| Environments dev, preprod, prod (no stage) | `hmpps-audit-api` | [hmpps-audit-api › Index](../hmpps-audit-api/index.md) |
| Product id `DPS017` (`DPS018` for audit) | Shown in `/info` | [Containers › Groups](containers.md#groups) |
| Swagger/OpenAPI on only in dev | Kotlin APIs | Each part's Interfaces page |
| CI/CD with GitHub Actions | All repositories | Each part's Development page |
| Libraries published to Maven Central (Kotlin) and npmjs.com (TypeScript) | `hmpps-kotlin-lib`, `hmpps-spring-boot-sqs`, `hmpps-typescript-lib` | [Containers](containers.md) |

The sources do not describe how releases of the separate repositories are coordinated. For example, they do not say how a role-catalogue change rolls out across `hmpps-manage-users-api`, `hmpps-external-users-api` and `nomis-user-roles-api`.
