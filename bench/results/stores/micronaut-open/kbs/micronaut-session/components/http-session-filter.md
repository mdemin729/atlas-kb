---
title: HTTP session filter and id strategies
summary: How HttpSessionFilter resolves sessions from cookies or headers, binds them to controllers, and encodes the id on the response; includes the configuration keys.
order: 20
sources:
  - session/src/main/java/io/micronaut/session/http/HttpSessionFilter.java
  - session/src/main/java/io/micronaut/session/http/CookieHttpSessionStrategy.java
  - session/src/main/java/io/micronaut/session/http/HeadersHttpSessionIdStrategy.java
  - session/src/main/java/io/micronaut/session/http/HttpSessionConfiguration.java
  - session/src/main/java/io/micronaut/session/binder/SessionArgumentBinder.java
---
# HTTP session filter and id strategies

## `HttpSessionFilter`

`session/src/main/java/io/micronaut/session/http/HttpSessionFilter.java` is a `@ServerFilter("/**")` bean. It runs at `ServerFilterPhase.SESSION`. It is enabled unless `micronaut.session.filter.enabled=false`.

- **Request side (`@RequestFilter`).** If the path matches `micronaut.session.filter.regex-pattern` (default `^.*$`, which means no check), it sets a request attribute named after the filter class. It then asks each `HttpSessionIdResolver` in order and takes the first id of the first non-empty result. It loads that session with `SessionStore.findSession` and stores it under `micronaut.SESSION`. An `IllegalArgumentException` while resolving becomes `400 Bad Request`.
- **Response side (`@ResponseFilter`).** It runs only if the request side ran. If the route method carries `@SessionValue("name")` and the response has a body, the body is put into the session under that name. A blank name throws `InternalServerException`. If the session is new or modified, it is saved and every `HttpSessionIdEncoder` writes the id. If no session exists and `@SessionValue` is present, a new session is created. Otherwise the id is re-encoded for an existing session.

## Id strategies

| Class | Enabled by | Behaviour |
|---|---|---|
| `CookieHttpSessionStrategy` | `micronaut.session.http.cookie` not `false` | Reads cookies whose name matches `cookieName` (default `SESSION`) case-insensitively. Writes an `httpOnly` cookie. Secure defaults to `request.isSecure()`. An expired session gets `maxAge(0)`. `rememberMe` sets max age to `Integer.MAX_VALUE`. |
| `HeadersHttpSessionIdStrategy` | `micronaut.session.http.header` not `false` | Reads the first non-empty header from `headerNames` (default `Authorization-Info`, `X-Auth-Token`). Writes the raw id to `headerNames[0]`. Empty `headerNames` throws `ConfigurationException`. |

`CookieHttpSessionIdGenerator` Base64-encodes the cookie value by default (`base64-encode: true`) and can add a `prefix`. Decoding has a quirk: `sessionIdFromCookie` strips the prefix only when `len < prefix.length()` (`CookieHttpSessionIdGenerator.java:80`). This looks like an upstream bug, but it was not verified by a test here.

## Controller integration

- `SessionArgumentBinder` binds a `Session` parameter. It returns empty if the filter did not run. It reuses the session from the request attribute. Otherwise it creates a new session unless the parameter is nullable. `OptionalSessionArgumentBinder` handles `Optional<Session>`.
- `SessionValueArgumentBinder` and `OptionalSessionValueArgumentBinder` bind `@SessionValue` parameters from session attributes.
- `SessionForRequest` has the static helpers `create`, `find` and `findOrCreate`.
- `SessionLocaleResolver` reads a `Locale` from a session attribute. It is active only when `micronaut.server.locale-resolution.session-attribute` is set (via `HttpServerConfiguration.HttpLocaleResolutionConfigurationProperties.PREFIX`).
- `SessionLogElementBuilder` provides the `%u` Netty access-log token. It prints the session id, or the named session attribute. It is registered in `META-INF/services/io.micronaut.http.server.netty.handler.accesslog.element.LogElementBuilder`.

## Configuration keys

| Key | Default |
|---|---|
| `micronaut.session.max-inactive-interval` | 30 minutes |
| `micronaut.session.max-active-sessions` | unset |
| `micronaut.session.prompt-expiration` | `false` |
| `micronaut.session.filter.enabled` / `.regex-pattern` | `true` / `^.*$` |
| `micronaut.session.http.cookie-name` | `SESSION` |
| `micronaut.session.http.cookie-path` | `/` |
| `micronaut.session.http.cookie-max-age`, `cookie-secure`, `cookie-same-site`, `cookie-domain` / `domain-name` | unset |
| `micronaut.session.http.remember-me` | `false` |
| `micronaut.session.http.base64-encode` | `true` |
| `micronaut.session.http.prefix`, `header-names` | see above |

`HttpSessionConfiguration` has `@ConfigurationProperties("http")` and extends `SessionConfiguration`, which uses the `micronaut.session` prefix. The resulting keys are therefore under `micronaut.session.http`.
