---
title: Configuration
summary: Every micronaut.session.* property (timeouts, max sessions, prompt expiration, filter toggle and path regex, cookie and header strategy settings) with defaults and the class that binds it.
order: 60
sources:
  - session/src/main/java/io/micronaut/session/SessionSettings.java
  - session/src/main/java/io/micronaut/session/SessionConfiguration.java
  - session/src/main/java/io/micronaut/session/http/HttpSessionConfiguration.java
  - session/src/main/java/io/micronaut/session/http/HttpSessionFilterConfigurationProperties.java
  - session/src/main/java/io/micronaut/session/http/SessionLocaleResolver.java
---

# Configuration

All properties use Micronaut's kebab-case binding. The prefixes are defined in `session/src/main/java/io/micronaut/session/SessionSettings.java`.

## Core session settings — `micronaut.session`

Bound by `SessionConfiguration` (`session/src/main/java/io/micronaut/session/SessionConfiguration.java`).

| Property | Type | Default | Effect |
|---|---|---|---|
| `micronaut.session.max-inactive-interval` | `Duration` | `30m` | Inactivity timeout given to each new session; sliding expiry in the in-memory store. Null is ignored. |
| `micronaut.session.max-active-sessions` | `Integer` | unset (unbounded) | Caffeine `maximumSize`; evicted sessions fire `SessionExpiredEvent`. |
| `micronaut.session.prompt-expiration` | `boolean` | `false` | Use the `scheduled` executor as Caffeine scheduler so expired sessions are removed and events fire promptly. |

The executor is injected (`@Named(TaskExecutors.SCHEDULED)`), not configured here.

## HTTP settings — `micronaut.session.http`

Bound by `HttpSessionConfiguration` (extends `SessionConfiguration`, nested `@ConfigurationProperties("http")`). Because it extends the base class, `HttpSessionConfiguration` is also a `SessionConfiguration`; `InMemorySessionStore` injects `SessionConfiguration`, and how Micronaut resolves that injection point between the two beans is not determined from this repository. Setting the core properties under `micronaut.session` is the documented form.

| Property | Type | Default | Effect |
|---|---|---|---|
| `micronaut.session.http.cookie` | toggle | enabled | `false` disables `CookieHttpSessionStrategy` and `CookieHttpSessionIdGenerator`. |
| `micronaut.session.http.header` | toggle | enabled | `false` disables `HeadersHttpSessionIdStrategy`. |
| `micronaut.session.http.cookie-name` | `String` | `SESSION` | Cookie name (matched case-insensitively on read). |
| `micronaut.session.http.cookie-path` | `String` | `/` | Cookie `Path`. |
| `micronaut.session.http.cookie-domain` / `domain-name` | `String` | unset | Cookie `Domain` (both setters write the same field). |
| `micronaut.session.http.cookie-max-age` | `TemporalAmount` | unset | Cookie `Max-Age` when not remember-me. |
| `micronaut.session.http.cookie-secure` | `Boolean` | unset → `request.isSecure()` | Cookie `Secure`. |
| `micronaut.session.http.cookie-same-site` | `SameSite` | unset | Cookie `SameSite`. |
| `micronaut.session.http.remember-me` | `boolean` | `false` | Cookie `Max-Age = Integer.MAX_VALUE`. |
| `micronaut.session.http.base64-encode` | `boolean` | `true` | Base64-encode cookie values (and decode on read). |
| `micronaut.session.http.prefix` | `String` | unset | Prefix added to the ID before encoding; see the caveat in [HTTP session filter](components/http-session-filter.md#cookie-strategy-details). |
| `micronaut.session.http.header-names` | `String[]` | `Authorization-Info`, `X-Auth-Token` | Headers searched in order; the first is used for writing. Must be non-empty. |

`HttpOnly` is always set on the session cookie and is not configurable (`isCookieHttpOnly()` returns empty but `encodeId` forces `httpOnly(true)`).

## Filter settings — `micronaut.session.filter`

Bound by the internal `HttpSessionFilterConfigurationProperties`.

| Property | Type | Default | Effect |
|---|---|---|---|
| `micronaut.session.filter.enabled` | `boolean` | `true` | `false` removes `HttpSessionFilter`; binders then return empty/unsatisfied. |
| `micronaut.session.filter.regex-pattern` | `String` | `^.*$` | Only request paths matching the regex get session handling. The default skips matching entirely. |

## Related settings from other modules

| Property | Owner | Effect here |
|---|---|---|
| `micronaut.server.locale-resolution.session-attribute` | micronaut-http-server | Enables `SessionLocaleResolver` reading a `Locale` from that session attribute. |
| `micronaut.session.http.redis.enabled` | Micronaut Redis module (per `src/main/docs/guide/sessions/redisSessions.adoc`) | Switches to Redis-backed sessions; not read by code in this repository. |

## Example

```yaml
micronaut:
  session:
    max-inactive-interval: 1h
    http:
      cookie: false        # header-only sessions
      header-names: [X-Auth-Token]
    filter:
      regex-pattern: ^/app/.*$
```
