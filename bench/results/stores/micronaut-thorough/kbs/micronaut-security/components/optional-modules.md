---
title: Optional modules
summary: Purpose and behaviour of security-session, security-csrf, security-ldap, security-password (Argon2id), security-reporting, security-html-sanitizer, security-ojdbc-extensions and security-aot, with key classes and config prefixes.
order: 50
sources:
  - security-session/src/main/java/io/micronaut/security/session
  - security-csrf/src/main/java/io/micronaut/security/csrf
  - security-ldap/src/main/java/io/micronaut/security/ldap
  - security-password/src/main/java/io/micronaut/security/password
  - security-password-argon2-bouncycastle/src/main/java/io/micronaut/security/password/argon2/bouncycastle
  - security-password-tck/src/main/java/io/micronaut/security/password/tck
  - security-reporting/src/main/java/io/micronaut/security/reporting
  - security-html-sanitizer/src/main/java/io/micronaut/security/html
  - security-ojdbc-extensions/src/main/java/io/micronaut/security/ojdbc/extensions
  - security-aot/src/main/java/io/micronaut/security/aot
---

# Optional modules

Each is a separate artifact `io.micronaut.security:micronaut-<module>`; add the jar to activate it.

| Module | Key classes | Config prefix | Notes |
|---|---|---|---|
| `security-session` | `SessionAuthenticationFetcher`, `SessionLoginHandler`, `SessionLogoutHandler`, `SessionPopulator`, `HttpSessionSessionIdResolver` | `micronaut.security.session` | Fetcher order is `TokenAuthenticationFetcher.ORDER - 100` (`security-session/src/main/java/io/micronaut/security/session/SessionAuthenticationFetcher.java:44`), so sessions are checked before tokens. Needs `micronaut-session`. |
| `security-csrf` | `CsrfFilter`, `RepositoryCsrfTokenValidator`, `CsrfHmacTokenGenerator`, repositories, resolvers | `micronaut.security.csrf` | [Details](#security-csrf) |
| `security-ldap` | `LdapAuthenticationProvider`, `LdapAuthenticationProviderFactory`, `ContextBuilder`, `LdapSearchService`, `LdapGroupProcessor` | `micronaut.security.ldap.<name>` | [Details](#security-ldap) |
| `security-password` (+ `-argon2-bouncycastle`, `-tck`) | `PasswordEncoder`, `Argon2PasswordEncoder`, `Argon2PhcString` | `micronaut.security.password.argon2` | [Details](#security-password) |
| `security-reporting` | `ReportingEndpointsFilter`, `ReportingEndpoint`, `ReportingEndpointProvider` | `micronaut.security.reporting-endpoints`, `micronaut.security.reporting.filter` | [Details](#security-reporting) |
| `security-html-sanitizer` | `OwaspHtmlSanitizer`, `HtmlSanitizerPolicy` | `micronaut.security.html-sanitizer` | Wraps OWASP Java HTML Sanitizer (dependency not verified in build file). Not examined in detail. |
| `security-ojdbc-extensions` | `MicronautEndUserSecurityContextProvider`, `DatabaseAccessTokenFetcher`, `DataRolesFetcher`, `AttributesFetcher` | Oracle JDBC provider parameters, not Micronaut properties | [Details](#security-ojdbc-extensions) |
| `security-aot` | `JwksFetcherCodeGenerator`, `OpenIdProviderMetadataFetcherCodeGenerator` | n/a | Micronaut AOT code generators registered in `META-INF/services/io.micronaut.aot.core.AOTCodeGenerator`; pre-fetch JWKS and OIDC metadata at build time (consumed through `DefaultJwkSetFetcher.OPTIMIZATIONS` and `DefaultOpenIdProviderMetadataFetcher.OPTIMIZATIONS`). Not examined in detail. |

## security-csrf

Protects state-changing form submissions with HMAC-bound tokens validated against a stored copy (cookie or session). Config prefix `micronaut.security.csrf` (`CsrfConfigurationProperties`).

```mermaid
flowchart TD
    req["Request"] --> f["CsrfFilter<br/>order SECURITY + 100"]
    f --> chk{"URI regex, method,<br/>content type match?"}
    chk -->|"no"| pass["proceed"]
    chk -->|"yes"| res["CsrfTokenResolvers<br/>header X-CSRF-TOKEN and form field csrfToken"]
    res --> val["RepositoryCsrfTokenValidator"]
    val --> repo["first CsrfTokenRepository that holds a token<br/>session, then cookie"]
    repo --> cmp["constant-time compare,<br/>then recompute HMAC"]
    cmp -->|"valid"| pass
    cmp -->|"invalid"| rej["AuthorizationException handler<br/>401 or 403"]
```

- **Filter** (`security-csrf/src/main/java/io/micronaut/security/csrf/filter/CsrfFilter.java`): an `@Internal` `@ServerFilter` with a regex pattern (`micronaut.security.csrf.filter.regex-pattern`, default `^.*$`), enabled by default (`...filter.enabled`) and only if a `CsrfTokenValidator` bean exists. It runs 100 after `SecurityFilter`. A request is checked only if the method is in `...filter.methods` (default POST, PUT, DELETE, PATCH) and its content type is in `...filter.content-types` (default `application/x-www-form-urlencoded`, `multipart/form-data`). A request with **no** content type is checked; a JSON request is not, by default. Rejection goes through the core `AuthorizationException` handler.
- **Resolvers**: `HttpHeaderCsrfTokenResolver` (header `X-CSRF-TOKEN`, order -100, tries the configured and lower-cased name) and `FieldCsrfTokenResolver` (form field `csrfToken`, parsed from the body with `FilterBodyParser`, so it is a `FutureCsrfTokenResolver`). Each can be turned off under `micronaut.security.csrf.token-resolvers.http-header.enabled` / `.field.enabled`. With any future resolver present, imperative ones are adapted and all are evaluated, and the request passes if **any** resolved token validates; with none, resolvers run in order and the first token found is the one validated.
- **Failure handling**: a resolver that throws or returns a failed future counts as invalid (request rejected, never a 500), for example an invalid percent escape in the body. Only the exception type is logged, never the body. A `ContentLengthExceededException` and `Error`s are rethrown so the client gets 413.
- **Token format** (`DefaultCsrfTokenGenerator`): `hmac "." randomValue`, where `randomValue` is `random-value-size` (default 16) bytes of `SecureRandom` encoded as URL-safe Base64, and the HMAC-SHA256 covers the session id (from `SessionIdResolver`, empty when none), the authenticated principal's `Authentication.getName()` (empty when anonymous) and the random value, each length-prefixed. The secret is `micronaut.security.csrf.signature-key`. **With no key the HMAC part is the empty string**, so tokens look like `.random` and the validation reduces to comparing the supplied token with the stored one. Binding to the user means a token issued to one user fails for another.
- **Validation** (`security-csrf/src/main/java/io/micronaut/security/csrf/validator/RepositoryCsrfTokenValidator.java`): repositories are consulted in `Ordered` order and the **first one that holds a token for the request is authoritative**; the supplied token must equal it (`MessageDigest.isEqual`) and the HMAC must recompute. Later repositories are not consulted, so a cookie planted by an attacker cannot override the token in the session.
- **Repositories**: `SessionCsrfTokenRepository` (order -100, session attribute `csrfToken`, enabled by `micronaut.security.csrf.repositories.session.enabled`, needs `micronaut-session`) and `CookieCsrfTokenRepository` (order 0, cookie `__Host-csrfToken`, enabled by `micronaut.security.csrf.repository.cookie.enabled`; note `repository` singular here and `repositories` plural for the session one, as in the source). The `@Primary` `CompositeCsrfTokenRepository` returns the first token of any repository.
- **Issuing tokens**: `CsrfLoginCookieProvider` is a `LoginCookieProvider`, so the cookie login handler adds a CSRF cookie (Secure, HttpOnly, SameSite Strict, path `/`, max age equal to the default access token expiration unless `session-cookie` is true) bound to the logging-in user. `CsrfSessionPopulator` stores a token in the session at session login.

## security-ldap

Authenticates username/password against one or more LDAP directories through JNDI. Config is per named entry `micronaut.security.ldap.<name>` (`LdapConfiguration`, `@EachProperty(primary = "default")`); a single global `micronaut.security.ldap.enabled` is not a configuration name. `LdapAuthenticationProviderFactory` creates one `LdapAuthenticationProvider` per enabled configuration (`LdapEnabledCondition`).

Authentication sequence (`security-ldap/src/main/java/io/micronaut/security/ldap/LdapAuthenticationProvider.java`):

1. A null or empty password is rejected with `CREDENTIALS_DO_NOT_MATCH` without contacting the server, because an empty-password simple bind is an anonymous bind that some directories accept (RFC 4513 section 5.1.2).
2. Bind as the manager (`context.manager-dn` / `manager-password`) through `ContextBuilder`; a naming failure here is an `UNKNOWN` failure.
3. Search for the user with `search.base`, `search.filter` (default `(uid={0})`), `search.subtree` (default true), optional `search.attributes`, via `LdapSearchService.searchFirst`.
4. Bind again with the found DN and the supplied password (not pooled); a `javax.naming.AuthenticationException` maps to `CREDENTIALS_DO_NOT_MATCH`, other naming errors to `UNKNOWN`.
5. If `groups.enabled` (default **false**), search groups with `groups.filter` (default `uniquemember={0}`, argument is the user DN or the value of `groups.filter-attribute`) and read each group's `groups.attribute` (default `cn`). `DefaultLdapGroupProcessor` collects the names (plus any subclass hook `getAdditionalGroups`).
6. `ContextAuthenticationMapper` (default `DefaultContextAuthenticationMapper`: username and groups become `Authentication` name and roles) builds the response.

Non-obvious behaviour:

- **Unknown users are indistinguishable from wrong passwords** (CWE-204): the failure reason is always `CREDENTIALS_DO_NOT_MATCH`, and a bind against a decoy DN (`search.decoy-dn`, otherwise a random `cn=<uuid>` under the search base) is attempted so the client-side cost is similar. Only client-side cost is equalised; configure a real decoy account if directory-side timing matters. A decoy failure other than invalid credentials logs a warning (`rejectUnknownUser`, marked `@Experimental`).
- `LdapAuthenticationProvider` is an `ExecutorAuthenticationProvider` that keeps the default `getExecutorName()` (`blocking`), so the core `Authenticator` subscribes it on the `blocking` executor and never on the event loop. It also receives the `io` executor in its constructor and builds a Reactor `Scheduler` from it, but nothing in the class uses that scheduler.
- `DefaultContextBuilder` always sets factory, URL, `simple` authentication, principal and credentials itself; the same keys, and the pool flag, in `context.properties` are ignored with a one-time warning. Other properties are bound flat (`@MapFormat`, keys like `java.naming.security.protocol` stay one key) and scalars are converted to strings because the JDK reads them as strings.
- Pooling is opt-in (`context.pooled`, default false) and applies only to the manager context. The JDK pool is JVM-wide and unbounded by default, so `context.pool.max-size` (default 20), `pref-size` (5), `idle-timeout` (5 min) are applied as system properties before the first pooled connection (existing system properties are kept for unset values), and `connect-timeout` (default 10 s, must be positive) bounds the wait for a pooled connection. The JDK reads these once, so later changes do nothing.
- GraalVM `reflect-config.json` is shipped.

## security-password

`PasswordEncoder` (`@Experimental`, since 5.5.0) is `encode(String)` and `matches(String raw, String encoded)`; both arguments are `@NotBlank`, so a validated implementation throws `ConstraintViolationException` for blanks, and `matches` returns false (never throws) for unparsable encodings. `security-password-tck` provides `PasswordEncoderTest`, a JUnit contract test that any implementation can run (salted output, no raw password in output, blank rejection, thread safety, and so on).

- `Argon2PasswordEncoder` is `@EachBean(Argon2HashFunction.class)`: it contains the policy and PHC handling, and delegates hashing to a named `Argon2HashFunction`. The `security-password-argon2-bouncycastle` jar supplies `BouncyCastleArgon2HashFunction` (named `bouncycastle`, Argon2id, version 0x13). Without a hash-function bean there is no encoder.
- **Output format**: PHC string `$argon2id$v=19$m=<kib>,t=<iterations>,p=<lanes>$<salt>$<hash>` (`Argon2PhcString`). Parsing is strict: only Argon2id v19, parameters in `m,t,p` order without leading zeros, canonical unpadded Base64, no `keyid`/`data`.
- **Config** (`micronaut.security.password.argon2`, validated at startup, an invalid value stops the application): `memory` 19456 KiB, `iterations` 2, `parallelism` 1 (1 to 255), `salt-length` 16 (8 to 48), `hash-length` 32 (12 to 64), `max-memory` 262144, `max-iterations` 10. `@ValidArgon2Costs` requires `memory` between 8 x parallelism and `max-memory` and `iterations` at most `max-iterations`.
- **Verification limits**: `matches` returns false, with a warning, for an encoded password whose memory or iterations exceed `max-memory`/`max-iterations`, so a stored or attacker-supplied hash cannot force huge work; it also rejects memory below 8 x parallelism. The comparison is `MessageDigest.isEqual`. Passwords with unpaired surrogates are rejected on both paths (`encode` throws `IllegalArgumentException`) because UTF-8 replacement would make different passwords hash alike.
- Hash length on verification is taken from the stored hash, so encodings produced with different `hash-length` still verify.

## security-reporting

Adds a `Reporting-Endpoints` response header (Reporting API, Structured Fields dictionary).

- `ReportingEndpoint` beans come from configuration: `@EachProperty("micronaut.security.reporting-endpoints")` gives one per name, for example `micronaut.security.reporting-endpoints.csp.url=/csp/report` creates endpoint `csp` (`ReportingEndpointConfiguration`). `ReportingEndpointProvider` beans return a per-request endpoint (or `null`).
- `ReportingEndpointsFilter` (`@ServerFilter` response filter, pattern `micronaut.security.reporting.filter.pattern`, default `/**`, `...filter.enabled` default true) exists only when at least one `ReportingEndpoint` or `ReportingEndpointProvider` bean exists (`ReportingEndpointsFilterCondition`). It does nothing if the response already carries `Reporting-Endpoints`, so application code wins. Otherwise it merges static endpoints and provider results, drops nulls, and omits the header if the list is empty.
- `ReportingEndpoints` serialises as `name="url", name2="url2"`, sorted by name then URL for deterministic output; URLs may be relative.

## security-ojdbc-extensions

Experimental bridge that lets Oracle JDBC use the current Micronaut `Authentication` as an Oracle Database *end user security context* (OAuth 2.0 based end-user context). Depends on `security-oauth2` (for `ClientCredentialsClient`), `ojdbc11`, the Oracle provider-common library and `micronaut-http-client`.

- `MicronautEndUserSecurityContextProvider` is an `AbstractResourceProvider` named `micronaut` / `end-user-security-context`, registered through `META-INF/services/oracle.jdbc.spi.EndUserSecurityContextProvider` and instantiated by Oracle's `ServiceLoader` (so it uses the public no-arg constructor, not Micronaut DI). Configuration arrives as Oracle provider parameters, not Micronaut properties: required `tokenUrl`, `clientId`, `clientSecret` (secret flagged as sensitive), optional `scope`, `dataRoles`, `endUserContextAttributes`, `rolePrefix` (default `ORACLE_DATA_ROLE_`) and `attributeNames` (default `ORACLE_CONTEXT_ATTRIBUTES`).
- Resolution per connection (`getEndUserSecurityContext`): read `SecurityContextHolder`; with no `Authentication` it returns `null` (no end-user context). Otherwise it fetches a database access token with the OAuth 2.0 client credentials grant (`ClientCredentialsClientDatabaseAccessTokenFetcher` blocks on `ClientCredentialsClient.requestToken`, caching a client and `HttpClient` per token URL; failures become `DatabaseAccessTokenFetcherException`), then builds the context with the request's token when the security context has one (`createWithToken`) or the user name otherwise (`createWithName`).
- **Data roles** (`DefaultDataRolesFetcher`): the union of the comma-separated `dataRoles` parameter and the authentication's roles that start with `rolePrefix`, prefix removed and trimmed; `null` when empty, in which case no roles are set.
- **Attributes** (`DefaultAttributesFetcher`): JSON from the fixed `endUserContextAttributes` parameter merged with authentication attributes named in `attributeNames`. Each value must be a JSON object of context-name to attribute values (strings, `Map`s and Oracle JSON values are accepted), values are copied so the `Authentication` is never mutated, and later sources overwrite keys of earlier ones. Invalid types raise `IllegalArgumentException`.
- Attribute values are logged only at TRACE, since they may be personal data; DEBUG logs names only.

## Related

[Core module](security-core.md) for `LoginCookieProvider`, `SessionPopulator`, `AuthenticationProvider` and the filter order; [security-oauth2](security-oauth2.md) for the client credentials client; [security-jwt](security-jwt.md) for JWKS handling.
