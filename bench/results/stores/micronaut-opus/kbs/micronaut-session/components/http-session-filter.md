---
title: HTTP session filter
summary: How HttpSessionFilter loads, saves and encodes sessions, and how the cookie and header ID strategies resolve and write session IDs (Base64, prefix, cookie flags, 400 on bad IDs).
order: 40
sources:
  - session/src/main/java/io/micronaut/session/http/HttpSessionFilter.java
  - session/src/main/java/io/micronaut/session/http/CookieHttpSessionStrategy.java
  - session/src/main/java/io/micronaut/session/http/CookieHttpSessionIdGenerator.java
  - session/src/main/java/io/micronaut/session/http/HeadersHttpSessionIdStrategy.java
  - session/src/main/java/io/micronaut/session/http/HttpSessionConfiguration.java
  - session/src/main/java/io/micronaut/session/http/HttpSessionFilterConfigurationProperties.java
  - session/src/main/java/io/micronaut/session/http/SessionForRequest.java
---

# HTTP session filter

`io.micronaut.session.http` connects sessions to HTTP requests. Its centre is `HttpSessionFilter`; around it are the ID strategies and the request helper `SessionForRequest`.

## HttpSessionFilter

Declared in `session/src/main/java/io/micronaut/session/http/HttpSessionFilter.java`:

- `@ServerFilter("/**")`, method-based (a `@RequestFilter` method and a `@ResponseFilter` method). In 5.x it no longer implements `HttpServerFilter` (`src/main/docs/guide/breaks.adoc`).
- Order: `ORDER = ServerFilterPhase.SESSION.order()`.
- Enabled unless `micronaut.session.filter.enabled=false` (`@Requires(... notEquals = "false", defaultValue = "true")`).
- Collaborators: `SessionStore<Session>`, all `HttpSessionIdResolver[]`, all `HttpSessionIdEncoder[]`, `HttpSessionFilterConfiguration`.

### Request attributes it uses

| Attribute key | Value | Meaning |
|---|---|---|
| `io.micronaut.session.http.HttpSessionFilter` (class name) | `true` | The filter ran for this request. Binders return unsatisfied/empty if it is missing. |
| `micronaut.SESSION` (`HttpSessionFilter.SESSION_ATTRIBUTE`) | `Session` | The current session, loaded or newly created. |

### Request phase (`filterRequest`, line 117)

1. If `micronaut.session.filter.regex-pattern` is set to something other than the default `^.*$` and `request.getPath()` does not match it, the request passes through untouched (and the response phase is skipped too, because the marker attribute is not set).
2. Sets the marker attribute.
3. Asks each resolver in turn; the first non-empty list wins and its **first** ID is used (line 170).
4. If an ID was found, `sessionStore.findSession(id)` is awaited and a found session is put in `micronaut.SESSION`.
5. An `IllegalArgumentException` raised while resolving (e.g. a cookie value that is not valid Base64) becomes `HttpStatusException(BAD_REQUEST)` — the client gets **400** (`session/src/test/java/io/micronaut/session/MalformedSessionCookieValueTest.java`).

The request phase never creates a session.

### Response phase (`filterResponse`, line 133)

1. Skips unless the marker attribute is present.
2. If the route is method-based, the target method is annotated `@SessionValue`, and the response has a body, the annotation value is the attribute name to store the body under. An empty name throws `InternalServerException("@SessionValue on a return type must specify an attribute name")`.
3. If a session is in `micronaut.SESSION`:
   - stores the body under that attribute (if any);
   - if `isNew() || isModified()`, calls `sessionStore.save(session)` and then encodes the ID with every encoder.
4. Else, if a `@SessionValue` attribute applies, creates a session via `sessionStore.newSession()`, stores the body, saves and encodes.
5. Otherwise, encodes the ID of the existing (unchanged) session, if any, without saving.

## ID strategies

`HttpSessionIdStrategy` combines `HttpSessionIdResolver` (`List<String> resolveIds(HttpRequest)`) and `HttpSessionIdEncoder` (`encodeId(request, response, session)`). Both built-ins are `@Singleton` beans active unless their toggle property is literally `false`, so **both are active by default**.

| Strategy | Toggle property | Resolves from | Encodes to |
|---|---|---|---|
| `CookieHttpSessionStrategy` | `micronaut.session.http.cookie` | Every cookie whose name equals `cookie-name` (case-insensitive, default `SESSION`) | `Set-Cookie` with that name |
| `HeadersHttpSessionIdStrategy` | `micronaut.session.http.header` | The first header in `header-names` that has values (default `Authorization-Info`, then `X-Auth-Token`); returns all its values | The first header name only, raw session ID |

The order in which the filter consults the two resolvers is determined by the bean array injection order, which is not pinned by any `@Order` in this repository.

### Cookie strategy details

`CookieHttpSessionIdGenerator` (also guarded by `micronaut.session.http.cookie`) converts between cookie value and ID:

- **Writing** (`cookieValueFromSession`): `prefix + id`, then Base64-encoded when `base64-encode` is true (default).
- **Reading** (`sessionIdFromCookie`): Base64-decodes when enabled, then attempts to strip the prefix. The condition at `CookieHttpSessionIdGenerator.java:80` strips only when the decoded value is *shorter* than the prefix, which looks inverted; with a configured `prefix` the decoded ID will normally still contain it. Treat `prefix` as unreliable unless you verify it against your version.

Cookie attributes set by `CookieHttpSessionStrategy.encodeId` (line 90):

| Attribute | Value |
|---|---|
| value | encoded ID; empty with `Max-Age=0` if the session is expired |
| `Max-Age` | `Integer.MAX_VALUE` if `remember-me`; else `cookie-max-age` if set; else session cookie |
| `HttpOnly` | always `true` |
| `Secure` | `cookie-secure` if set, otherwise `request.isSecure()` |
| `Path` | `cookie-path` (default `/`) |
| `Domain` | `cookie-domain` / `domain-name` if set |
| `SameSite` | `cookie-same-site` if set |

### Header strategy details

Construction fails with `ConfigurationException("At least one header name is required")` if `header-names` is empty. An expired session is encoded as an empty header value.

## SessionForRequest

Static helpers (`SessionForRequest.java`) for code that has an `HttpRequest` but cannot use argument binding (filters, security handlers, other modules):

| Method | Behaviour |
|---|---|
| `find(request)` | `Optional<Session>` from `micronaut.SESSION` |
| `create(sessionStore, request)` | `sessionStore.newSession()`, stored in `micronaut.SESSION` |
| `findOrCreate(request, sessionStore)` | `find` or `create` |

A session created this way is saved and encoded by the response phase because it is new — provided the filter ran for the request.

## Configuration classes

`HttpSessionConfiguration` is `@ConfigurationProperties("http")` nested in `SessionConfiguration`, giving the prefix `micronaut.session.http`; it also implements Micronaut's `CookieConfiguration`. `HttpSessionFilterConfigurationProperties` (internal) binds `micronaut.session.filter`. Full property list: [Configuration](../configuration.md).
