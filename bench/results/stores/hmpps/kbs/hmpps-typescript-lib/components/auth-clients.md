---
title: auth-clients (@ministryofjustice/hmpps-auth-clients)
summary: AuthenticationClient (client-credentials tokens from HMPPS Auth /oauth/token with caching), VerificationClient (/token/verify) and Redis/in-memory token stores.
order: 40
sources:
  - packages/auth-clients/package.json
  - packages/auth-clients/README.md
  - packages/auth-clients/src/main/index.ts
  - packages/auth-clients/src/main/AuthenticationClient.ts
  - packages/auth-clients/src/main/VerificationClient.ts
  - packages/auth-clients/src/main/tokenStores/RedisTokenStore.ts
  - packages/auth-clients/src/main/tokenStores/InMemoryTokenStore.ts
  - packages/auth-clients/src/main/types/AuthConfig.ts
  - packages/auth-clients/src/main/types/VerifyConfig.ts
  - packages/auth-clients/src/main/types/AuthenticatedRequest.ts
  - packages/auth-clients/src/main/types/RedisClient.ts
---

# auth-clients (@ministryofjustice/hmpps-auth-clients)

`@ministryofjustice/hmpps-auth-clients` (version `3.1.0`) wraps two HMPPS authentication APIs on top of [rest-client](rest-client.md):

- **HMPPS Auth**: obtains OAuth2 `client_credentials` (system) tokens, optionally for a named user.
- **HMPPS Token Verification API**: checks whether a user's JWT is still active.

Its only runtime dependency is `@ministryofjustice/hmpps-rest-client` (`^1.2.1 || ^2.0.0`). `redis` is only a devDependency. The package uses the `RedisClientType` type (`types/RedisClient.ts`), and the consuming service must create and pass in a `redis` client.

## Public surface

From `packages/auth-clients/src/main/index.ts`:

| Export | Kind | Purpose |
|---|---|---|
| `AuthenticationClient` | class (extends `RestClient`) | `getToken(username?)` returns a cached or new system token |
| `VerificationClient` | class (extends `RestClient`) | `verifyToken(request)` returns `true`/`false` |
| `RedisTokenStore` | class | `TokenStore` backed by Redis, key prefix default `systemToken` |
| `InMemoryTokenStore` | class | `TokenStore` backed by a `Map`, for local dev/tests and the default store |
| `AuthConfig` | type | `ApiConfig` + `systemClientId`, `systemClientSecret` |
| `VerifyConfig` | type | `ApiConfig` + `enabled` |
| `TokenStore` | type | `setToken(key, token, durationSeconds)`, `getToken(key)` |
| `AuthenticatedRequest` | type | Express `Request` + `verified?` + `user: { username, token, authSource }` |

## AuthenticationClient

`AuthenticationClient` (`AuthenticationClient.ts:27`) is constructed as `new AuthenticationClient(config: AuthConfig, logger, tokenStore = new InMemoryTokenStore())` and registers itself with `RestClient` under the name `'HMPPS Auth API'`.

`getToken(username?)`:

1. The cache key is `username`, or `'%ANONYMOUS%'` when there is no username.
2. If `tokenStore.getToken(key)` returns a value, that value is returned.
3. Otherwise it sends `POST /oauth/token` to `config.url` with `Authorization: Basic base64(systemClientId:systemClientSecret)` and the form body `grant_type=client_credentials[&username=...]`.
4. It stores `access_token` with TTL `expires_in - 60` seconds, so the cached token expires a minute before the real one, and returns it.

The class structurally satisfies rest-client's `AuthenticationClient` interface, so an instance can be passed as the fourth constructor argument of any `RestClient` to enable `asSystem()` calls.

The client logs the grant request at `info`, including the username, but never the secret.

## VerificationClient

`VerificationClient` (`VerificationClient.ts:28`) is constructed as `new VerificationClient(config: VerifyConfig, logger)` and is named `'HMPPS Token Verification API'`.

`verifyToken(request: AuthenticatedRequest)`:

- If `config.enabled` is false, it returns `true` without making a call (verification switched off).
- If `request.verified` is already set, it returns `true`, so verification happens at most once per request object.
- Otherwise it sends `POST /token/verify` with no body and the user's token as bearer (`asUser(user.token)`). A custom `errorHandler` logs the error and returns `{ active: false }`, so network or HTTP failures **fail closed** (`false`) and do not throw.
- If `active` is true, it sets `request.verified = true` and returns `true`.

## Token stores

| Store | Storage | Expiry | Notes |
|---|---|---|---|
| `InMemoryTokenStore` | `Map<string, {token, expiry}>` | Checked on read | Per process; tokens are not shared between replicas |
| `RedisTokenStore(client, prefix = 'systemToken')` | Redis `SET key value EX ttl` | Redis TTL | Keys are `${prefix}:${key}`, e.g. `systemToken:A_USER_GEN` or `systemToken:%ANONYMOUS%`. Calls `client.connect()` lazily if `!client.isOpen` |

The README describes using a second `RedisTokenStore` with a different prefix (e.g. for Curious API tokens) when a service has more than one client ID.

## Documentation caveats

The package README shows imports such as `hmpps-auth-clients/dist/AuthenticationClient` with default exports. The build is a single rolled-up bundle (`dist/index.cjs.js`, `dist/index.esm.js`), so the reliable import is a named import from `@ministryofjustice/hmpps-auth-clients`. The README's `verifyToken` example also omits fields that `AuthenticatedRequest` requires.

## Related

- [Flows: system token call](../flows.md#authenticated-api-call-with-a-system-token)
- [Interfaces](../interfaces.md) lists the HMPPS Auth endpoints consumed.
