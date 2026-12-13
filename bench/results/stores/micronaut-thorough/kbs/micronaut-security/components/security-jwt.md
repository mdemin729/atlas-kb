---
title: security-jwt module
summary: JWT generation, parse/signature/claims validation with Nimbus JOSE (reactive and imperative), signature configurations, remote and static JWKS with caching and failure back-off, refresh tokens, and the /keys endpoint.
order: 30
sources:
  - security-jwt/build.gradle.kts
  - security-jwt/src/main/java/io/micronaut/security/token/jwt/endpoints
  - security-jwt/src/main/java/io/micronaut/security/token/jwt/validator
  - security-jwt/src/main/java/io/micronaut/security/token/jwt/nimbus
  - security-jwt/src/main/java/io/micronaut/security/token/jwt/signature
  - security-jwt/src/main/java/io/micronaut/security/token/jwt/generator
  - security-jwt/src/main/java/io/micronaut/security/token/jwt/config
---

# security-jwt module

Artifact `io.micronaut.security:micronaut-security-jwt`. It `api`-depends on `security` and on Nimbus JOSE+JWT (`libs.managed.nimbus.jose.jwt`); `micronaut-cache-core` is `compileOnly` (JWKS caching). Config prefix: `micronaut.security.token.jwt` (`JwtConfigurationProperties.PREFIX`). Other modules detect it with `@Requires(configuration = "io.micronaut.security.token.jwt")`.

## Packages (`security-jwt/src/main/java/io/micronaut/security/token/jwt/`)

| Package | Role |
|---|---|
| `config` | `JwtConfigurationProperties` |
| `signature` | `SignatureConfiguration`, `ReactiveSignatureConfiguration`, `SignatureGeneratorConfiguration`; subpackages `secret`, `rsa`, `ec` (each a `@EachProperty` configuration plus an `@EachBean` factory/implementation) and `jwks` |
| `encryption` | JWE configurations (`secret`, `rsa`, `ec`) |
| `generator` | `JwtTokenGenerator`, `SignedRefreshTokenGenerator`, `claims/JWTClaimsSetGenerator` |
| `validator` | Interfaces `JsonWebTokenValidator`, `ReactiveJsonWebTokenValidator` (extends core `TokenValidator`), `JsonWebTokenParser`, `JwtAuthenticationFactory`; claims validators and `DefaultJwtAuthenticationFactory` |
| `nimbus` | Nimbus implementations: `NimbusJsonWebTokenParser`, `NimbusJsonWebTokenValidator`, `NimbusReactiveJsonWebTokenValidator`, signature validators, `ReactiveJwksSignature`, `NimbusAuthenticationMapper` |
| `endpoints` | `KeysController`, `JwkProvider` |
| `converters` | Converters for Nimbus `JWSAlgorithm`, `JWEAlgorithm`, `EncryptionMethod`, `KeyType` |

## Validating an incoming token

```mermaid
flowchart LR
    tok["token string<br/>from TokenAuthenticationFetcher"] --> parse["JsonWebTokenParser<br/>(Nimbus parse)"]
    parse --> sig{"Plain or signed?"}
    sig -->|"PlainJWT"| plain["accepted only if no<br/>signature configurations exist"]
    sig -->|"SignedJWT"| sv["ReactiveJsonWebTokenSignatureValidator<br/>over all signature configurations"]
    plain --> claims["all GenericJwtClaimsValidator beans"]
    sv --> claims
    claims --> fac["JwtAuthenticationFactory<br/>DefaultJwtAuthenticationFactory"]
    fac --> auth["Authentication"]
```

- `NimbusReactiveJsonWebTokenValidator` (`security-jwt/src/main/java/io/micronaut/security/token/jwt/nimbus/NimbusReactiveJsonWebTokenValidator.java`) is the `TokenValidator` that `TokenAuthenticationFetcher` consults. It is enabled by `micronaut.security.token.jwt.nimbus.reactive-validator` (default true). The imperative `NimbusJsonWebTokenValidator` implements only `JsonWebTokenValidator`, is enabled by `...nimbus.validator` (default true) and is not itself a `TokenValidator`.
- An unparseable token yields an empty result (not an error), so the next validator can try. A `PlainJWT` is accepted only when there are no signature configurations at all (`AbstractJsonWebTokenValidator.validateSignature`); once any signature configuration is defined, unsigned tokens are rejected.
- Claims validation requires **all** validators to pass (`allMatch`). Defaults from `JwtClaimsValidatorConfigurationProperties` (`...jwt.claims-validators`): `expiration` on, `subject-not-null` on, `not-before` off, plus `nonce` and `openid-id-token` flags (both default true). `IssuerJwtClaimsValidator` and `AudienceJwtClaimsValidator` also exist; their activation conditions were not examined. `ExpirationJwtClaimsValidator` treats a token with no `exp` as valid.
- Setting `...nimbus.reactive-validator-execute-on-blocking=true` subscribes the validation on the `blocking` executor (default false).
- `DefaultJwtAuthenticationFactory` turns the claims set into an `Authentication` using the core `TokenConfiguration` (name key, roles claim) and `RolesFinder`.
- Several concurrent requests may wait on the same remote JWK Set; this is why `SecurityFilter` re-binds each request's propagated context around fetchers ([core module](security-core.md)).

## Signature configurations

Named beans, so several can coexist: `...signatures.secret.<name>`, `...signatures.rsa.<name>`, `...signatures.ec.<name>`, `...signatures.jwks.<name>` (remote), `...signatures.jwks-static.<name>`. Generator variants (`RSASignatureGeneratorFactory`, `ECSignatureGeneratorFactory`) are `@EachBean` factories whose bean named `generator` is injected into `JwtTokenGenerator` (`@Named("generator")`). Each `JwksSignatureConfiguration` can be bound to an `issuer` and a `key-type` (default `RSA`):

- `ReactiveJwksSignature` (`@EachBean(JwksSignatureConfiguration)`) first checks the issuer binding: a token whose `iss` does not match the bound issuer (`IssuerUtils.equivalent`) or has no `iss` is **not verified** by that key set, even if the signature would validate. Only keys of the configured type are used. A URL or issuer that cannot be resolved yet (for example an OpenID `jwks_uri` whose discovery failed) yields `false` rather than an error.
- `StaticJwksSignature` (needs a `ResourceResolver`) loads a JWKS from a configured resource instead of a URL.

## Remote JWKS fetching

`JwkSetFetcher<JWKSet>` has three implementations selected by conditions:

| Bean | When | Behaviour |
|---|---|---|
| `DefaultJwkSetFetcher` | always (base) | Fetches through a `JwksClient`, parses with Nimbus. Concurrent callers for the same provider and URL share one in-flight retrieval, deliberately not cancelled when callers cancel. A failed, empty, unparsable or timed-out retrieval returns empty and starts a **failure back-off** (`...jwks-client.failure-backoff`, default 10 s); within it no new request is sent. `...jwks-client.retrieval-timeout` defaults to 30 s (zero or negative disables it). |
| `CacheableJwkSetFetcher` | `micronaut-cache` present and a cache named `jwks` configured (`JwksCacheConfigurationExistsCondition`), `@Primary` | `@Cacheable` fetch; `clearCache` invalidates the whole `jwks` cache. |
| `ReactorCacheJwkSetFetcher` | no `CacheableJwkSetFetcher`; deprecated for removal since 4.11.0 | Reactor `cacheInvalidateIf`; entries expire after the configuration's `cache-expiration` (default 60 s) and empty sets are never kept. |

`DefaultJwkSetFetcher.OPTIMIZATIONS` lets `security-aot` supply pre-fetched key sets by URL, consulted before any HTTP call. `JwksClient` implementations are `HttpClientJwksClient` (when an `HttpClientRegistry` exists and `...jwks-client.http-client.enabled` is not false) and `ResourceRetrieverJwksClient` (its selection condition was not examined). Where JWE decryption sits in the validation chain (`NimbusJsonWebTokenEncryption`) was not examined either.

## Token generation

`JwtTokenGenerator` builds claims with the core `ClaimsGenerator`, signs them with the `generator` signature configuration (a `PlainJWT` if there is none) and encrypts with the `generator` encryption configuration if present. A Nimbus failure is logged and yields `Optional.empty()`, which callers such as `TokenCookieLoginHandler` turn into a `server_error` response.

`SignedRefreshTokenGenerator` (enabled when a `RefreshTokenConfiguration` bean exists, prefix `...jwt.generator.refresh-token`) implements both `RefreshTokenGenerator` and `RefreshTokenValidator`: the refresh token is a JWS (default `HS256`, secret optionally Base64) whose payload is a random UUID. It stores no state; validating only checks the HMAC and returns the payload. Persisting refresh tokens is the application's `RefreshTokenPersistence`. The token value is never logged.

## `/keys` endpoint

`KeysController` (`@Controller("${micronaut.security.endpoints.keys.path:/keys}")`, `@Secured(IS_ANONYMOUS)`) exists only when at least one `JwkProvider` bean and a `JsonMapper` exist and `micronaut.security.endpoints.keys.enabled` is not false. It merges all providers' keys into a `JWKSet` and serialises it. When no keys result, or serialisation fails, it returns `{"keys":[]}` (the explicit branch exists because the mapper may drop empty lists).

## Other

- `security-aot` can pre-fetch JWKS at build time (`JwksFetcherCodeGenerator`), see [optional modules](optional-modules.md).
- `security-jwt/src/main/resources/META-INF/native-image/io.micronaut.security/token-jwt/native-image.properties` configures GraalVM.
- Used by [security-oauth2](security-oauth2.md) to verify OpenID ID tokens against the provider's JWKS.
