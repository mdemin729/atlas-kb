---
title: Optional modules
summary: Purpose and key classes of security-session, security-csrf, security-ldap, security-password, security-reporting, security-html-sanitizer, security-ojdbc-extensions and security-aot.
order: 50
sources:
  - security-session/src/main/java/io/micronaut/security/session
  - security-csrf/src/main/java/io/micronaut/security/csrf
  - security-ldap/src/main/java/io/micronaut/security/ldap
  - security-password/src/main/java/io/micronaut/security/password
  - security-reporting/src/main/java/io/micronaut/security/reporting
  - security-html-sanitizer/src/main/java/io/micronaut/security/html
  - security-ojdbc-extensions/src/main/java/io/micronaut/security/ojdbc/extensions
  - security-aot/src/main/java/io/micronaut/security/aot
---

# Optional modules

Each is a separate artifact `io.micronaut.security:micronaut-<module>`; add the jar to activate it.

| Module | Key classes | Config prefix | Notes |
|---|---|---|---|
| `security-session` | `SessionAuthenticationFetcher`, `SessionLoginHandler`, `SessionLogoutHandler`, `SessionPopulator`, `HttpSessionSessionIdResolver` | `micronaut.security.session` | Fetcher order is `TokenAuthenticationFetcher.ORDER - 100`, so sessions are checked before tokens. Needs `micronaut-session`. |
| `security-csrf` | `CsrfFilter` (internal `@ServerFilter`, regex-based), `CsrfTokenValidator`/`RepositoryCsrfTokenValidator`, `CookieCsrfTokenRepository`, `SessionCsrfTokenRepository`, `CsrfHmacTokenGenerator`, resolvers `HttpHeaderCsrfTokenResolver`, `FieldCsrfTokenResolver` | `micronaut.security.csrf`, `.filter` | Filter defaults: regex `^.*$`, enabled by default; only configured HTTP methods and content types are checked. A resolver failure counts as invalid (request rejected, not 500). |
| `security-ldap` | `LdapAuthenticationProvider`, `LdapAuthenticationProviderFactory`, `ContextBuilder`, `LdapSearchService`, `LdapGroupProcessor`, `ContextAuthenticationMapper` | `micronaut.security.ldap` (`.context`, `.context.pool`, `.search`, `.groups`) | One provider per named configuration; uses JNDI. GraalVM `reflect-config.json` is shipped. |
| `security-password` (+ `-argon2-bouncycastle`, `-tck`) | `PasswordEncoder`, `Argon2PasswordEncoder`, `Argon2PhcString` | `micronaut.security.password.argon2` | `-tck` is a technology compatibility kit for encoder implementations; BouncyCastle variant supplies the Argon2 hash function (`Argon2HashFunction`). |
| `security-reporting` | `ReportingEndpointsFilter`, `ReportingEndpoint`, `ReportingEndpointProvider` | `micronaut.security.reporting-endpoints`, `micronaut.security.reporting.filter` | Adds the `Reporting-Endpoints` response header unless the application already set it. |
| `security-html-sanitizer` | `OwaspHtmlSanitizer`, `HtmlSanitizerPolicy` | `micronaut.security.html-sanitizer` | Wraps OWASP Java HTML Sanitizer (dependency not verified in build file). |
| `security-ojdbc-extensions` | `MicronautEndUserSecurityContextProvider`, `DatabaseAccessTokenFetcher`, `DataRolesFetcher` | not determined | Registered via `META-INF/services/oracle.jdbc.spi.EndUserSecurityContextProvider`; passes the end user's roles (prefix `ORACLE_DATA_ROLE_`) to Oracle. |
| `security-aot` | `JwksFetcherCodeGenerator`, `OpenIdProviderMetadataFetcherCodeGenerator` | n/a | Micronaut AOT code generators registered in `META-INF/services/io.micronaut.aot.core.AOTCodeGenerator`; pre-fetch JWKS and OIDC metadata at build time. |
