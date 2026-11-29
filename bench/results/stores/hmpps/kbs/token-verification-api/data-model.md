---
title: Data model
summary: The Redis Token entity (jwtId, authJwtId, subject), its secondary-index keys, phantom keys, 24-hour TTL and the keyspace-notification caveat on ElastiCache.
order: 40
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/tokenverification/data/TokenRepository.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/tokenverification/TokenVerificationApplication.kt
  - src/main/resources/application-local-redis.yml
  - README.md
---

# Data model

The service stores one entity, `Token`, through Spring Data Redis repositories (`data/TokenRepository.kt`). There is no relational database and there are no migrations.

## Token entity

```mermaid
erDiagram
  AUTH_SESSION ||--o{ TOKEN : "authJwtId"
  SUBJECT ||--o{ TOKEN : "subject"
  TOKEN {
    string jwtId PK "jti of access or refresh token"
    string authJwtId "indexed, owning auth session"
    string subject "indexed, username or client id"
  }
```

| Field | Meaning |
|---|---|
| `jwtId` (`@Id`) | The `jti` claim of an individual access or refresh token. |
| `authJwtId` (`@Indexed`) | The auth session the token was granted from. For client credentials, where there is no session, it is the token's own `jwtId` (README). The caller supplies it. |
| `subject` (`@Indexed`) | The JWT `sub`: a username, or a client id for client credentials. |

`AUTH_SESSION` and `SUBJECT` are not stored as entities. They exist only as Redis index sets.

## Redis keys

`@RedisHash(value = "token", timeToLive = 86400)`. Saving `jwtId=J, authJwtId=A, subject=U` creates these keys:

| Key | Type | Contents |
|---|---|---|
| `token:J` | hash | `_class`, `jwtId`, `authJwtId`, `subject`; expires after 24 h |
| `token:J:idx` | set | `token:authJwtId:A`, `token:subject:U` (back-references, used for cleanup) |
| `token:J:phantom` | hash | Copy of `token:J` that expires 5 minutes later, so Spring can still read the record when the expiry event fires |
| `token:authJwtId:A` | set | All `jwtId`s for session A, used by `findByAuthJwtId` |
| `token:subject:U` | set | All `jwtId`s for subject U, used by `findBySubject` (only tests call it) |
| `token` | set | All ids, maintained by Spring Data Redis |

## Repository methods

| Method | Used by |
|---|---|
| `findById`, `save`, `delete`, `deleteById` (from `CrudRepository`) | `TokenService` |
| `findByAuthJwtId(authJwtId)` | `TokenService.revokeTokens` |
| `findBySubject(subject)` | Only `TokenRepositoryTest`; nothing in production code calls it |

## Expiry and keyspace notifications

Spring Data Redis removes the index-set entries of an expired hash only when it receives keyspace expiry events. `AppConfig` turns on `EnableKeyspaceEvents.ON_STARTUP`. It sets `keyspaceNotificationsConfigParameter` from `application.keyspace-notifications`, which defaults to empty, because AWS ElastiCache does not allow `CONFIG SET` (`TokenVerificationApplication.kt:16-23`).

- With the `local-redis` profile the value is `Ex`, and the application configures standalone Redis itself.
- On ElastiCache, `notify-keyspace-events` must be configured on the cluster. The repository does not show whether it is. If it is not, `token:authJwtId:*` and `token:subject:*` sets may keep ids whose hashes have expired. That is harmless for verification, because `findById` misses the hash.

The 24-hour TTL is fixed. It does not follow the JWT's own `exp`.
