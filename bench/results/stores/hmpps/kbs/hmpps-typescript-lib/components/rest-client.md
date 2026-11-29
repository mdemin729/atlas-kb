---
title: rest-client (@ministryofjustice/hmpps-rest-client)
summary: Superagent-based RestClient base class with keepalive agents, retries, bearer-token resolution (asUser/asSystem), error sanitising and proxy support.
order: 30
sources:
  - packages/rest-client/package.json
  - packages/rest-client/src/main/index.ts
  - packages/rest-client/src/main/RestClient.ts
  - packages/rest-client/src/main/proxySupport.ts
  - packages/rest-client/src/main/helpers/sanitiseError.ts
  - packages/rest-client/src/main/helpers/asUser.ts
  - packages/rest-client/src/main/helpers/asSystem.ts
  - packages/rest-client/src/main/types/ApiConfig.ts
  - packages/rest-client/src/main/types/AuthOptions.ts
  - packages/rest-client/src/main/types/Request.ts
  - packages/rest-client/src/main/types/Errors.ts
  - packages/rest-client/src/main/types/AuthenticationClient.ts
---

# rest-client (@ministryofjustice/hmpps-rest-client)

`@ministryofjustice/hmpps-rest-client` (version `2.3.0` in `packages/rest-client/package.json`) is the base HTTP client used by HMPPS Node.js services to call downstream APIs. Inside this repository it is also the foundation of [auth-clients](auth-clients.md) and of the `EndpointHealthComponent` in [monitoring](monitoring.md).

Runtime dependencies are only `superagent` and `agentkeepalive`. `bunyan`, `express` and `http` appear only as types.

## Public surface

Everything is re-exported from `packages/rest-client/src/main/index.ts`:

| Export | Kind | Purpose |
|---|---|---|
| `RestClient` | class | Base class; services subclass it per API (`get`, `post`, `put`, `patch`, `delete`, `stream`, `makeRestClientCall`) |
| `asUser(token)` | function | Builds `AuthOptions` with `TokenType.USER_TOKEN`, so the caller's own JWT is forwarded |
| `asSystem(username?)` | function | Builds `AuthOptions` with `TokenType.SYSTEM_TOKEN`. With a username the system token is tied to that user; without one it is anonymous |
| `ApiConfig` | type | `{ url, timeout: { response, deadline }, agent }` |
| `AgentConfig` | class | Keepalive agent options, default `timeout` 8000 ms (`types/ApiConfig.ts:3`) |
| `AgentOptions` | type | `AgentConfig \| HttpOptions \| HttpsOptions` from `agentkeepalive` |
| `AuthOptions` | type | `{ tokenType, user: Partial<User> }` |
| `SanitisedError` | class | Error that is safe to log: `text`, `responseStatus`, `code`, `errno`, `headers`, `data` |
| `AuthenticationClient` | type | `{ getToken(username?) => Promise<string> }`, the interface the rest client needs in order to get system tokens |

## Construction

```ts
new RestClient(name, config: ApiConfig, logger: Logger | Console, authenticationClient?)
```

- `name` is used only in log messages (`Error calling ${name}, path: ...`).
- The constructor calls the protected `createAgent(config)` once (`RestClient.ts:46`). It creates an `HttpsAgent` if `config.url` starts with `https`, and an `HttpAgent` otherwise, and passes `proxyEnv` from `getProxyEnv`. Subclasses can override `createAgent` to supply their own agent.
- `authenticationClient` is optional. It is needed only for `asSystem()` calls. The structural `AuthenticationClient` interface is what lets `@ministryofjustice/hmpps-auth-clients`'s `AuthenticationClient` be plugged in without the rest client depending on it.

## Request methods

| Method | Default retries | Body handling | Notes |
|---|---|---|---|
| `get(request, auth?)` | `retries = 2`, retry handler on | — | `query`, `headers`, `responseType`, `raw`, `timeout`, `errorHandler`, `retryHandler` |
| `delete(request, auth?)` | `retries = 2`, retry handler on | — | Same options as `get` |
| `post` / `put` / `patch` | Always `.retry(2, handler(retry))`, with `retry = false` by default, so in effect **no retries** unless the caller sets `retry: true` | `data` is sent as JSON, or `multipartData` + `files` is sent as a form | `files` values are `{ buffer, originalname }`. Single quotes are stripped from filenames |
| `stream(request, auth?)` | 2, built-in handler | — | Resolves to a `Readable` containing the whole response body. On error it calls `errorLogger` (default `logError`) and rejects with `SanitisedError` |
| `makeRestClientCall(auth, call)` | n/a | n/a | Escape hatch: calls `call({ superagent, token, agent })` |

`raw: true` returns the full superagent `Response` instead of `response.body`.

`RequestWithBody` (`types/Request.ts:42`) is a union type, so JSON `data` and multipart `multipartData`/`files` cannot be combined at compile time.

### Retry policy

The default `handleRetry` (`RestClient.ts:114`) retries when:

- the response status is one of `408, 413, 429, 500, 502, 503, 504, 521, 522, 524`, or
- the error code is one of `ETIMEDOUT, ECONNRESET, EADDRINUSE, ECONNREFUSED, EPIPE, ENOTFOUND, ENETUNREACH, EAI_AGAIN`, or
- the request timed out with `ECONNABORTED`, or the error is `crossDomain`.

`retryHandler` can be replaced per request. It is a factory `(retry?) => (err, res) => boolean`, and [monitoring](monitoring.md) uses that to count attempts.

### Error handling

Any thrown superagent error is passed through `sanitiseError` (`helpers/sanitiseError.ts`). That function copies `message`, `stack`, `code`, `errno` and, when a response exists, `text`, `status`, `headers` and `body`. It deliberately drops the request, including the `Authorization` header. The default `handleError` logs at `warn` level and rethrows. A per-request `errorHandler` can return a fallback value instead: [`VerificationClient`](auth-clients.md) returns `{ active: false }`, and `EndpointHealthComponent` returns a `DOWN` result.

## Token resolution

`resolveToken` (`RestClient.ts:440`) turns the optional second argument into a bearer token:

```mermaid
flowchart TD
  start["authOptions argument"] --> isNone{"undefined?"}
  isNone -->|"yes"| noAuth["No Authorization header"]
  isNone -->|"no"| isString{"string?"}
  isString -->|"yes"| rawJwt["Use string as bearer token"]
  isString -->|"no"| isSystem{"tokenType SYSTEM_TOKEN?"}
  isSystem -->|"yes"| hasClient{"authenticationClient given?"}
  hasClient -->|"no"| errClient["throw No authentication client provided for system tokens"]
  hasClient -->|"yes"| getTok["authenticationClient.getToken(user.username)"]
  isSystem -->|"no"| hasUserTok{"user.token set?"}
  hasUserTok -->|"no"| errUser["throw No user token provided for user-token call"]
  hasUserTok -->|"yes"| userTok["Use user.token"]
```

Token resolution happens before the `try` block, so its errors are **not** sanitised or routed to `errorHandler`. They reject the call directly.

## Proxy support

`getProxyEnv` (`proxySupport.ts:21`) returns `HTTP_PROXY`/`HTTPS_PROXY`/`NO_PROXY` (upper- or lower-case) when Node's env-proxy mode is on: `NODE_USE_ENV_PROXY` is `1`/`true`, or `--use-env-proxy` is in `NODE_OPTIONS` or `process.execArgv`. Otherwise it uses `config.agent.proxyEnv` if present. The value is passed to the keepalive agent as `proxyEnv`. [audit-client](audit-client.md) uses the same detection logic but has to build its own proxy agent for the AWS SDK.

## Collaborators

- Subclassed by `AuthenticationClient` and `VerificationClient` in [auth-clients](auth-clients.md).
- Instantiated by `EndpointHealthComponent` in [monitoring](monitoring.md) with a silent logger.
- See [Flows](../flows.md#authenticated-api-call-with-a-system-token) for a full system-token call.
