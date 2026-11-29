---
title: Glossary
summary: Definitions of jwtId/jti, authJwtId, subject, active, phantom keys, ROLE_AUTH_TOKEN_VERIFICATION, HMPPS, DPS and other terms used in token-verification-api.
order: 60
sources:
  - README.md
  - src/main/kotlin/uk/gov/justice/digital/hmpps/tokenverification/data/TokenRepository.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/tokenverification/resource/TokenResource.kt
---

# Glossary

| Term | Meaning |
|---|---|
| HMPPS | His Majesty's Prison and Probation Service, the organisation that owns the service. |
| DPS | Digital Prison Services. The Helm `productId` is `DPS017`. The README links to a "DPS Runbook". |
| HMPPS Auth (`hmpps-auth`) | The OAuth2 authorisation server that issues the JWTs. It registers and revokes tokens with this API. |
| `jti` / `jwtId` | The JWT ID claim; the primary key of a `Token` record. |
| `authJwtId` | Id of the auth session that issued a token. All tokens from one login share it. For client credentials it equals the token's own `jwtId`. |
| `accessJwtId` | Query parameter of `POST /token/refresh`: the `jti` of the access token that a refresh token belongs to. |
| `subject` / `sub` | The username, or the client id when there is no user. |
| `active` | The only field of `TokenDto`. `true` means the token's `jti` is present in Redis, so it has not been revoked or expired. |
| Phantom key | `token:{id}:phantom`, a shadow copy that Spring Data Redis keeps for 5 minutes beyond the main hash, so it can clean up indexes when the main hash expires. |
| Keyspace notifications | Redis expiry events (`notify-keyspace-events`) that Spring needs for index cleanup. ElastiCache does not allow setting them at runtime. |
| `ROLE_AUTH_TOKEN_VERIFICATION` | The authority (from the JWT `authorities` claim) needed to register or revoke tokens by session. |
| ElastiCache / `tva-elasticache-redis` | The AWS managed Redis used in Cloud Platform environments, and its Kubernetes secret name. |
| Cloud Platform | The MoJ Kubernetes platform the Helm chart deploys to. |
