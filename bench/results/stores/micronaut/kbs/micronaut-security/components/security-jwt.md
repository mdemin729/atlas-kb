---
title: security-jwt module
summary: JWT generation, signature and encryption validation with Nimbus JOSE, claims validators, JWKS client and static JWKS, and the /keys endpoint.
order: 30
sources:
  - security-jwt/build.gradle.kts
  - security-jwt/src/main/java/io/micronaut/security/token/jwt/endpoints/KeysController.java
  - security-jwt/src/main/java/io/micronaut/security/token/jwt/validator
  - security-jwt/src/main/java/io/micronaut/security/token/jwt/nimbus
  - security-jwt/src/main/java/io/micronaut/security/token/jwt/signature
---

# security-jwt module

Artifact `io.micronaut.security:micronaut-security-jwt`. It `api`-depends on `security` and `com.nimbusds` Nimbus JOSE+JWT (`libs.managed.nimbus.jose.jwt`); `micronaut-cache-core` is `compileOnly` (JWKS caching).

## Packages (`security-jwt/src/main/java/io/micronaut/security/token/jwt/`)

| Package | Role |
|---|---|
| `config` | `JwtConfigurationProperties` - prefix `micronaut.security.token.jwt` |
| `signature` | `SignatureConfiguration`, `ReactiveSignatureConfiguration`, `SignatureGeneratorConfiguration`; subpackages for secret, RSA, EC, and `jwks` (`JwksClientConfigurationProperties` at `...jwt.signatures.jwks-client`, `JwksSignatureConfigurationProperties` at `...jwt.signatures.jwks`, `StaticJwksSignatureConfigurationProperties` at `...jwt.signatures.jwks-static`) |
| `encryption` | JWE configuration |
| `generator` | `JwtTokenGenerator`, `SignedRefreshTokenGenerator` (`...jwt.generator.refresh-token`) |
| `validator` | Interfaces `JsonWebTokenValidator`, `ReactiveJsonWebTokenValidator`, `JsonWebTokenParser`, `JwtAuthenticationFactory`; claims validators `ExpirationJwtClaimsValidator`, `NotBeforeJwtClaimsValidator`, `IssuerJwtClaimsValidator`, `AudienceJwtClaimsValidator`, `SubjectNotNullJwtClaimsValidator`, `GenericJwtClaimsValidator` (`...jwt.claims-validators`) |
| `nimbus` | Nimbus implementations: `NimbusJsonWebTokenParser`, `NimbusJsonWebTokenValidator`, `NimbusReactiveJsonWebTokenValidator`, `ReactiveJwksSignature`, `NimbusAuthenticationMapper` |
| `endpoints` | `KeysController`, `JwkProvider` |
| `converters` | Converters for Nimbus `JWSAlgorithm`, `JWEAlgorithm`, `EncryptionMethod`, `KeyType` |

## Behaviour worth knowing

- Validation is split into **parse → signature validation → (optional decryption) → claims validators → authentication factory**. Reactive variants exist so remote JWKS fetching does not block.
- Several concurrent requests may wait on the same remote JWK Set; `SecurityFilter` re-binds each request's propagated context around fetchers because of this (comment in `SecurityFilter.doFilter`).
- `KeysController` (`@Controller("${micronaut.security.endpoints.keys.path:/keys}")`, `@Secured(IS_ANONYMOUS)`) aggregates all `JwkProvider` beans into a JWKS JSON document; with no providers it returns `{"keys":[]}`. Enabled unless `micronaut.security.endpoints.keys.enabled=false`.
- `JwtConfigurationProperties` and signature configurations are named beans (`@EachProperty`-style); multiple signatures can be configured. Exact bean naming not examined here.
- `security-aot` can pre-fetch JWKS at build time (`JwksFetcherCodeGenerator`), see [optional modules](optional-modules.md).
- `native-image.properties` under `META-INF/native-image/io.micronaut.security/token-jwt/` configures GraalVM.
