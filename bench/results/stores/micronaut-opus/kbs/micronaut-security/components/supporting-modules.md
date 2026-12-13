---
title: Supporting modules
summary: LDAP authentication, Argon2 password encoding, build-time AOT optimizations, jakarta.annotation mappers, OWASP HTML sanitizer, Reporting-Endpoints header, and the Oracle JDBC end-user security context provider.
order: 70
sources:
  - security-ldap/src/main/java/io/micronaut/security/ldap
  - security-password/src/main/java/io/micronaut/security/password
  - security-password-argon2-bouncycastle/src/main/java/io/micronaut/security/password/argon2/bouncycastle/BouncyCastleArgon2HashFunction.java
  - security-aot/src/main/java/io/micronaut/security/aot
  - security-processor/src/main/java/io/micronaut/security/processor
  - security-html-sanitizer/src/main/java/io/micronaut/security/html
  - security-reporting/src/main/java/io/micronaut/security/reporting
  - security-ojdbc-extensions/src/main/java/io/micronaut/security/ojdbc/extensions
---

# Supporting modules

These modules are smaller, optional additions. Each section names the module, what it contributes, and how it is activated.

## micronaut-security-ldap

Authenticates username/password credentials against one or more LDAP directories via JNDI (`javax.naming`).

- **Configuration**: one `LdapConfiguration` per `micronaut.security.ldap.<name>` (`@EachProperty`, primary name `default`) with `context` (server URL, manager DN/password, connection `pool`), `search` (base, filter, attributes) and `groups` (enable, base, filter, attribute) blocks (`security-ldap/src/main/java/io/micronaut/security/ldap/configuration/LdapConfiguration.java`). `LdapConfigurationCondition` ignores single-valued keys such as `micronaut.security.ldap.enabled`, so they do not create a bogus configuration (since 5.5.2).
- **Provider**: `LdapAuthenticationProviderFactory` creates an `LdapAuthenticationProvider` per configuration. It is an `ExecutorAuthenticationProvider` running on the `io` executor, so `Authenticator` never runs it on the event loop.
- **Algorithm** (`LdapAuthenticationProvider.java:89-184`): reject null/empty passwords without contacting the server (an empty password would be an unauthenticated bind per RFC 4513); bind as manager; search for the user; bind as the found DN with the supplied password; optionally search groups through `LdapGroupProcessor`; map attributes and groups to an `AuthenticationResponse` with `ContextAuthenticationMapper`. Unknown users get a response indistinguishable from a wrong password (CWE-204). `NamingException`s map to `CREDENTIALS_DO_NOT_MATCH` or `UNKNOWN`.
- **Extension points**: `ContextBuilder`, `LdapSearchService`, `LdapGroupProcessor`, `ContextAuthenticationMapper`.
- Tests use the UnboundID in-memory LDAP SDK (`com.unboundid:unboundid-ldapsdk`) and `test-suite-ldap`.

## micronaut-security-password and micronaut-security-password-argon2-bouncycastle

- `PasswordEncoder` (`security-password/.../PasswordEncoder.java`, `@Experimental`, since 5.5.0) defines `encode(rawPassword)` and `matches(rawPassword, encodedPassword)`. The contract: salted one-way hashes, no truncation or normalisation of the password, blank inputs rejected through `@NotBlank`, unparsable encodings return `false`, thread-safe.
- `Argon2PasswordEncoder` is created for each `Argon2HashFunction` bean (`@EachBean`). It produces PHC strings with the prefix `$argon2id$v=19$` (`Argon2PhcString`). Costs are configured under `micronaut.security.password.argon2` and validated by `@ValidArgon2Costs`.
- `micronaut-security-password-argon2-bouncycastle` provides `BouncyCastleArgon2HashFunction` on `org.bouncycastle:bcprov-jdk18on`. Without such a module no `PasswordEncoder` bean exists.
- `micronaut-security-password-tck` publishes `PasswordEncoderTest`, a JUnit test kit that verifies any implementation against the contract.

These modules do not depend on `micronaut-security`; applications call `PasswordEncoder` from their own `AuthenticationProvider`.

## micronaut-security-aot

Micronaut AOT code generators (registered in `META-INF/services/io.micronaut.aot.core.AOTCodeGenerator`) that run during the application's AOT build:

| Module id | Class | Effect |
|---|---|---|
| `micronaut.security.openid-configuration` | `OpenIdProviderMetadataFetcherCodeGenerator` | Fetches each OpenID provider's discovery document at build time and generates suppliers consumed by `DefaultOpenIdProviderMetadataFetcher.Optimizations` |
| `micronaut.security.jwks` | `JwksFetcherCodeGenerator` | Fetches JWK Sets for `JwksSignatureConfiguration` URLs and OpenID `jwks_uri`s, generating suppliers consumed by `DefaultJwkSetFetcher.Optimizations` |

The application then starts without calling the provider for metadata or keys. URLs that cannot be resolved at build time are skipped (`JwksFetcherCodeGenerator.java:93-105`). Generated code uses JavaPoet. Coverage: `test-suite-aot`, `test-suite-aot-authserver`.

## micronaut-security-processor

Annotation-processor-time `AnnotationMapper`s (`META-INF/services/io.micronaut.inject.annotation.AnnotationMapper`) so that Jakarta security annotations work without reflection:

| Mapper | Maps |
|---|---|
| `JakartaRolesAllowedAnnotationMapper` | `@RolesAllowed` → `@Secured(roles)` |
| `JakartaPermitAllAnnotationMapper` | `@PermitAll` → `@Secured(isAnonymous())` |
| `JakartaDenyAllAnnotationMapper` | `@DenyAll` → `@Secured(denyAll())` |
| `JakartaRunAsAnnotationMapper` | `@RunAs` (Jakarta) → Micronaut `@RunAs` |

Add it to the application's annotation processor path. Binary compatibility checks are disabled for this module.

## micronaut-security-annotations

Holds `@Secured`, `@RunAs`, `@CreatedBy`, `@UpdatedBy` and `SecuredEvaluationContextRegistrar` (a `TypeElementVisitor` registered via `META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor`, which wires `SecuredEvaluationContext` into `@Secured` expressions). It depends only on `micronaut-aop`, so libraries can annotate code without pulling in the whole security runtime.

## micronaut-security-html-sanitizer

`OwaspHtmlSanitizer` implements Micronaut's `io.micronaut.http.util.HtmlSanitizer` with a `PolicyFactory` from the OWASP Java HTML Sanitizer (`com.googlecode.owasp-java-html-sanitizer:owasp-java-html-sanitizer`). `OwaspHtmlSanitizerFactory` builds the policy from `micronaut.security.html-sanitizer.*` (`HtmlSanitizerConfigurationProperties`, `HtmlSanitizerPolicy`). `null` input sanitizes to `""`.

## micronaut-security-reporting

`ReportingEndpointsFilter` adds a `Reporting-Endpoints` header (W3C Reporting API) to responses matching `micronaut.security.reporting.filter.pattern` (default all). Entries come from static `ReportingEndpoint` beans – one per `micronaut.security.reporting-endpoints.<name>` (`ReportingEndpointConfiguration`) – and request-specific `ReportingEndpointProvider` beans. The filter exists only when at least one such bean exists, and never overwrites a header the application already set (`ReportingEndpointsFilter.java:62-74`). This module depends only on `micronaut-http` and validation.

## micronaut-security-ojdbc-extensions (experimental)

`MicronautEndUserSecurityContextProvider` implements Oracle JDBC's `oracle.jdbc.spi.EndUserSecurityContextProvider` and is registered through `META-INF/services/oracle.jdbc.spi.EndUserSecurityContextProvider` under the provider name `micronaut` / `end-user-security-context`. When the Oracle driver asks for an end-user context it:

1. Reads the current `Authentication` and token from `SecurityContextHolder`; returns `null` when there is no authentication.
2. Obtains a **database access token** with the OAuth 2.0 client credentials flow (`ClientCredentialsClientDatabaseAccessTokenFetcher`) from the provider parameters `tokenUrl`, `clientId`, `clientSecret` and optional `scope`.
3. Builds an `EndUserSecurityContext` with the user's token (or name), **data roles** derived from roles with the prefix `ORACLE_DATA_ROLE_` (parameter `rolePrefix`, or explicit `dataRoles`), and END USER CONTEXT attributes from the authentication attribute `ORACLE_CONTEXT_ATTRIBUTES` (parameter `attributeNames`, or `endUserContextAttributes` JSON).

Because the driver instantiates it via `ServiceLoader`, it works outside the bean context and relies on the static `SecurityContextHolder` (`MicronautEndUserSecurityContextProvider.java:148-194`). It depends on `ojdbc11`, `ojdbc-provider-common` and the OAuth 2.0 module.
