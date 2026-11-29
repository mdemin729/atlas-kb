---
title: Data model
summary: PostgreSQL tables (client, sso_request, user_approved_client), JSONB columns, Flyway migrations per profile, and the in-memory HMPPS Auth token cache.
order: 40
sources:
  - src/main/resources/db/migration/default/V001__create_table.sql
  - src/main/resources/db/migration/default/V002__create_ssorequest_table.sql
  - src/main/resources/db/migration/default/V003__create_user_approved_client_table.sql
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppslaunchpadauth/model/Client.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppslaunchpadauth/config/CacheConfig.kt
---

# Data model

```mermaid
erDiagram
    client {
        uuid id PK
        varchar secret "BCrypt hash"
        jsonb scopes
        jsonb authorized_grant_types
        jsonb registered_redirect_uris
        boolean enabled
        boolean auto_approve
        varchar name
        varchar logo_uri
        varchar description
        boolean sandbox
    }
    sso_request {
        uuid id PK
        uuid authorization_code "unique index"
        uuid nonce
        timestamp created_date
        varchar user_id
        jsonb client "SsoClient snapshot"
    }
    user_approved_client {
        uuid id PK
        varchar user_id
        uuid client_id
        jsonb scopes
        timestamp created_date
        timestamp last_modified_date
    }
    client ||--o{ user_approved_client : "approved by users"
    client ||--o{ sso_request : "embedded as JSON"
```

- `client` — registered OAuth clients (`model/Client.kt`). `scopes`, `authorized_grant_types` and `registered_redirect_uris` are JSON sets. `sandbox` was added in V007 (default profile) / V008 (dev).
- `sso_request` — one row per in-flight login. The `client` JSONB is a snapshot (`SsoClient`: client id, state, nonce, scopes, redirect URI), so the redirect URI and state are read from the request, not the `client` table. No foreign key to `client` is declared.
- `user_approved_client` — consent records keyed by (`user_id`, `client_id`); V005–V007 add a unique constraint on that pair and a non-unique index on `last_modified_date` used by the inactive-user purge. Written with a native upsert (`UserApprovedClientRepository.upsertUserApprovedClient`). `user_id` is the prisoner/user number derived from the Azure `preferred_username`.

## Migrations

Flyway runs at startup (`spring.flyway.enabled: true`, `baseline-on-migrate`). The location is `classpath:db/migration/default` (V001–V007) unless the `dev` profile overrides it to `db/migration/dev` (V001–V008), which additionally inserts a Launchpad homepage client (`V002__insert_launchpad_homepage_client.sql`). Hibernate `ddl-auto` is `none`. `init-for-dev-only.sql` is for the local docker-compose database.

## Retention

- `sso_request`: deleted after exchange, on decline, or by the 10-minute purge.
- `user_approved_client`: deleted on revoke or when all of a user's approvals have `last_modified_date` older than 7 years.

## Cache

`CacheConfig` builds an Ehcache (JCache) cache `HMPPS_AUTH_ACCESS_TOKEN_CACHE` with heap size 1 and TTL 3540 s, holding the HMPPS Auth bearer token (`HmppsAuthClient.getBearerToken`). `HmppsAuthTokenCacheEventListener` observes create/expire/evict/remove events. The cache is per-instance (4 replicas by default).
