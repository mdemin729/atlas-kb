---
title: HMPPS Launchpad Auth
summary: Spring Boot (Kotlin) OAuth2/OIDC authorization-code provider that signs users in through Azure AD and issues RS256 tokens enriched with Prison API data.
order: 0
sources:
  - README.md
  - build.gradle.kts
---

# HMPPS Launchpad Auth

`hmpps-launchpad-auth` is the authentication and authorization server for the HMPPS Launchpad programme. Registered client applications send prisoners to `/v1/oauth2/authorize`; the service authenticates them against Azure AD, records consent for the requested scopes, and later exchanges an authorization code (or refresh token) at `/v1/oauth2/token` for an `id_token`, `access_token` and `refresh_token`.

Token claims (name, booking, establishment) come from Prison API, called with a client-credentials token from HMPPS Auth. Clients verify tokens using the public key published at `/.well-known/jwks.json`. Users' approved clients can be listed and revoked through a small scope-protected API.

It is a single Spring Boot 3-style service in Kotlin (JVM 25), using Spring Data JPA with PostgreSQL and Flyway, WebClient, jjwt and Nimbus JOSE, Ehcache, and Thymeleaf for the consent page. It deploys to Cloud Platform Kubernetes via Helm with two purge CronJobs.

```mermaid
flowchart LR
    clientApp["Client applications"] --> svc["hmpps-launchpad-auth"]
    svc --> db[("PostgreSQL")]
    svc --> azure["Azure AD"]
    svc --> hmppsAuth["HMPPS Auth"]
    svc --> prisonApi["Prison API"]
```

## Pages

- [Architecture](architecture.md): context, packages, design decisions and directory layout.
- [Interfaces](interfaces.md): endpoints provided and external services, database and secrets consumed.
- [Runtime flows](flows.md): login, token exchange/refresh, revocation and purge sequences.
- [Data model](data-model.md): tables, migrations, retention and the token cache.
- [Development and deployment](development.md): build, run, profiles, CI/CD and Helm.
