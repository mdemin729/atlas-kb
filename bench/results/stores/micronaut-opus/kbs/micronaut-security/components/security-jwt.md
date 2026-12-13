---
title: JWT module (micronaut-security-jwt)
summary: How JWTs are generated, signed, encrypted, parsed and validated with Nimbus JOSE+JWT, how remote JWKS are fetched, cached and backed off, and the /keys endpoint.
order: 40
sources:
  - security-jwt/build.gradle.kts
  - security-jwt/src/main/java/io/micronaut/security/token/jwt
  - security-jwt/src/main/java/io/micronaut/security/token/jwt/endpoints/KeysController.java
  - security-jwt/src/main/java/io/micronaut/security/token/jwt/signature/jwks/HttpClientJwksClient.java
  - security-jwt/src/main/java/io/micronaut/security/token/jwt/signature/jwks/DefaultJwkSetFetcher.java
  - security-jwt/src/main/java/io/micronaut/security/token/jwt/signature/jwks/CacheableJwkSetFetcher.java
---

# JWT module (micronaut-security-jwt)

`micronaut-security-jwt` (`security-jwt/`) plugs JSON Web Tokens into the token abstractions of the [core module](security-core.md). It exposes `com.nimbusds:nimbus-jose-jwt` as an `api` dependency, uses Reactor internally, and optionally integrates with Micronaut Cache (`compileOnly micronaut-cache-core`) and the HTTP client (`compileOnly micronaut-http-client-core`). Everything lives under `io.micronaut.security.token.jwt`. Configuration root: `micronaut.security.token.jwt` (`security-jwt/src/main/java/io/micronaut/security/token/jwt/config/JwtConfigurationProperties.java`).

## Package map

| Package | Contents |
|---|---|
| `config` | `JwtConfigurationProperties` (`micronaut.security.token.jwt.enabled`) |
| `signature`, `signature.secret`, `signature.rsa`, `signature.ec` | `SignatureConfiguration` (verify) and `SignatureGeneratorConfiguration` (sign) for HMAC secrets, RSA and EC keys |
| `signature.jwks` | Remote and static JWKS: `JwksSignature*`, `StaticJwksSignature*`, `JwksClient`, `HttpClientJwksClient`, `ResourceRetrieverJwksClient`, `DefaultJwkSetFetcher`, `CacheableJwkSetFetcher`, `ReactorCacheJwkSetFetcher`, `JwkValidator` |
| `encryption.*` | JWE configuration for secret, RSA and EC keys |
| `generator`, `generator.claims` | `JwtTokenGenerator`, `JWTClaimsSetGenerator`, `SignedRefreshTokenGenerator` |
| `validator` | Validator/parser contracts, claims validators, `DefaultJwtAuthenticationFactory`, `JsonWebTokenIdSessionIdResolver` |
| `nimbus` | Nimbus-based implementations: `NimbusReactiveJsonWebTokenValidator`, `NimbusJsonWebTokenValidator`, `NimbusJsonWebTokenParser`, signature validators, `NimbusAuthenticationMapper` |
| `endpoints` | `KeysController`, `JwkProvider` |
| `converters` | Type converters for `JWSAlgorithm`, `JWEAlgorithm`, `EncryptionMethod`, `KeyType` |

## Validation pipeline

`ReactiveJsonWebTokenValidator<T, R>` extends the core `TokenValidator<R>` and is implemented by `NimbusReactiveJsonWebTokenValidator` (`security-jwt/src/main/java/io/micronaut/security/token/jwt/nimbus/NimbusReactiveJsonWebTokenValidator.java`). As stated in the interface contract (`security-jwt/src/main/java/io/micronaut/security/token/jwt/validator/ReactiveJsonWebTokenValidator.java`), validation:

1. **Parses** the token; encrypted tokens (JWE) are decrypted with the configured `EncryptionConfiguration` beans (`NimbusJsonWebTokenParser`, `NimbusJsonWebTokenEncryption`).
2. **Verifies the signature** against every `SignatureConfiguration` / `ReactiveSignatureConfiguration` bean, including JWKS-backed ones (`NimbusReactiveJsonWebTokenSignatureValidator`).
3. **Validates claims** with all `JwtClaimsValidator` beans: `ExpirationJwtClaimsValidator`, `NotBeforeJwtClaimsValidator`, `IssuerJwtClaimsValidator`, `AudienceJwtClaimsValidator`, `SubjectNotNullJwtClaimsValidator` (configured under `micronaut.security.token.jwt.claims-validators`).
4. Maps the claims to an `Authentication` through `JwtAuthenticationFactory` (`DefaultJwtAuthenticationFactory`, using the core `RolesFinder` and configured roles/name claims).

Because `TokenAuthenticationFetcher` stops at the first validator that accepts a token, JWT validation runs before slower validators such as the OpenID userinfo validator in the OAuth 2.0 module.

## JWKS fetching

A `JwksSignatureConfiguration` (`micronaut.security.token.jwt.signatures.jwks.<name>.url`) or OpenID provider metadata (`jwks_uri`) points at a remote JSON Web Key Set.

```mermaid
flowchart LR
    sig["JWKSetJwksSignature /<br/>ReactiveJwksSignature"]
    fetcher["JwkSetFetcher<br/>(Default / Cacheable / ReactorCache)"]
    aot["AOT optimizations<br/>(DefaultJwkSetFetcher.Optimizations)"]
    client["JwksClient<br/>HttpClientJwksClient or<br/>ResourceRetrieverJwksClient"]
    remote["Remote JWKS URL"]
    sig --> fetcher
    fetcher -->|"build-time JWK Set if present"| aot
    fetcher -->|"otherwise"| client
    client -->|"GET, no redirects"| remote
```

Important behaviour:

- **Client selection** – `HttpClientJwksClient` uses a named service client when `micronaut.http.services.<name>.*` matches the JWKS configuration name, otherwise a default client. Neither follows redirects (`NoRedirectHttpClientConfiguration`), and relative URLs resolve against the service's load balancer (`HttpClientJwksClient.java:47-138`). It is disabled with `micronaut.security.token.jwt.signatures.jwks-client.http-client.enabled=false`, in which case `ResourceRetrieverJwksClient` (Nimbus resource retriever) is the alternative.
- **Error handling** – load failures are logged and turned into an empty result; a read timeout after the token was already verified is downgraded to a debug log (`JwksClientReactorContext`).
- **Deduplication and back-off** – `DefaultJwkSetFetcher` keeps in-flight requests per (provider, url) so concurrent requests share one download, and remembers failures for a configurable `failure-backoff`; an optional `retrieval-timeout` bounds each fetch (`micronaut.security.token.jwt.signatures.jwks-client.*`).
- **Caching** – when Micronaut Cache is present and a cache named `jwks` is configured (`JwksCacheConfigurationExistsCondition`), `CacheableJwkSetFetcher` becomes `@Primary` and caches by provider and url; `clearCache` invalidates the whole cache. `ReactorCacheJwkSetFetcher` is the Reactor-based alternative.
- **Key rotation** – signature verification can refresh the JWK Set when no key matches the token's `kid`; the details are in `JWKSetJwksSignature`/`ReactiveJwksSignature` (not traced line by line here).
- **AOT** – `micronaut-security-aot` can embed the JWK Set at build time; `DefaultJwkSetFetcher.fetch` checks `OPTIMIZATIONS` first.

`StaticJwksSignature` (`micronaut.security.token.jwt.signatures.jwks-static.<name>.path`) loads a JWKS from a resource instead of the network.

## Generation

- `JwtTokenGenerator` signs (and optionally encrypts) a `JWTClaimsSet` produced by `JWTClaimsSetGenerator` from an `Authentication` (subject, roles, issuer, `jti` via `JtiGenerator`, audience via `ClaimsAudienceProvider`, expiration from `micronaut.security.token.generator.access-token.expiration`). The signing key comes from a `SignatureGeneratorConfiguration` bean, e.g. an HMAC secret at `micronaut.security.token.jwt.signatures.secret.<name>.secret` (`security-jwt/src/main/java/io/micronaut/security/token/jwt/signature/secret/SecretSignatureConfiguration.java`, an `@EachProperty`; the guide conventionally uses the name `generator`).
- `SignedRefreshTokenGenerator` (`micronaut.security.token.jwt.generator.refresh-token.*`) creates and validates signed opaque refresh tokens; it is both the `RefreshTokenGenerator` and the `RefreshTokenValidator` consumed by the core `/oauth/access_token` endpoint. Persisting refresh tokens remains the application's job (`RefreshTokenPersistence`).

## The /keys endpoint

`KeysController` (`security-jwt/src/main/java/io/micronaut/security/token/jwt/endpoints/KeysController.java`) serves `GET /keys` (path `micronaut.security.endpoints.keys.path`, enabled unless `...keys.enabled=false`) anonymously. It exists only if at least one `JwkProvider` bean and a `JsonMapper` exist. It collects the public JWKs from every `JwkProvider` and returns `{"keys":[...]}` (an empty set when there are none). Other services point their JWKS configuration at this endpoint to validate tokens issued by an application using this module.

## Collaborators

- Core: `TokenValidator`, `TokenGenerator`, `RefreshTokenValidator`, `RolesFinder`, `ClaimsGenerator`.
- [OAuth 2.0 module](security-oauth2.md): validates OpenID ID tokens with the same Nimbus machinery (`JwksUriSignatureFactory`, `OpenIdProviderJwksSignatureConfiguration`).
- [Supporting modules](supporting-modules.md): `security-aot` generates JWKS optimizations.
