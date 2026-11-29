---
title: Test support (starter-test)
summary: JwtAuthorisationHelper (in-memory RSA key, primary JwtDecoder, token and header builders) and @WithMockAuthUser for tests in host services; covers the decoder conflict and the hmpps.test.jwt-helper-enabled switch.
order: 70
sources:
  - hmpps-kotlin-spring-boot-test-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/test/kotlin/auth/JwtAuthorisationHelper.kt
  - hmpps-kotlin-spring-boot-test-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/test/kotlin/auth/WithMockAuthUser.kt
  - hmpps-kotlin-spring-boot-test-autoconfigure/src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports
  - hmpps-kotlin-spring-boot-starter-test/build.gradle.kts
  - readme-contents/TestHelpers.md
  - README.md
---

# Test support (starter-test)

Host services add `testImplementation("uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter-test:<version>")`. This brings in `hmpps-kotlin-spring-boot-test-autoconfigure`, `spring-boot-starter-test` and `jjwt-impl`/`jjwt-jackson` 0.13.0 (`hmpps-kotlin-spring-boot-starter-test/build.gradle.kts`).

## `JwtAuthorisationHelper`

`hmpps-kotlin-spring-boot-test-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/test/kotlin/auth/JwtAuthorisationHelper.kt:31`, registered through the test module's `AutoConfiguration.imports`.

- On construction it generates a 2048-bit RSA key pair in memory.
- It exposes a `@Primary` `JwtDecoder` (servlet) or `ReactiveJwtDecoder` (reactive) that trusts only that public key. Integration tests therefore need no HMPPS Auth wiremock for JWKS.
- It is enabled unless `hmpps.test.jwt-helper-enabled=false`.

| Method | Purpose |
|---|---|
| `createJwtAccessToken(clientId = "test-client-id", username, scope, roles, expiryTime = 2h, jwtId, authSource = "none", grantType = "client_credentials", userUuid)` | Returns a signed RS256 JWT. Claims: `sub` (username or clientId), `client_id`, `auth_source`, `grant_type`, plus `user_name`, `user_uuid`, `scope`, `authorities` when provided. Each role gets the prefix `ROLE_` exactly once. `@JvmOverloads` makes it usable from Java. |
| `setAuthorisationHeader(clientId, username, scope, roles, authSource: AuthSource)` | Returns `(HttpHeaders) -> Unit` that sets `Authorization: Bearer <token>`, for `WebTestClient.headers(...)` |

The claims match what `AuthAwareTokenConverter` reads (see [Resource server](resource-server.md)), so tokens built here produce a real `AuthAwareAuthenticationToken` in the application under test.

### Decoder conflicts

Because the helper declares a `@Primary` decoder, a host test configuration that defines its own `JwtDecoder` can end up validating tokens with the wrong key and get 401s. The README recommends deleting local decoders, or setting:

```yaml
hmpps:
  test:
    jwt-helper-enabled: false
```

## `@WithMockAuthUser`

`WithMockAuthUser.kt` is an alternative to Spring's `@WithMockUser`. It puts an `AuthAwareAuthenticationToken` into the security context, which `HmppsAuthenticationHolder` requires.

| Attribute | Default | Notes |
|---|---|---|
| `value` / `username` | `"user"` / `""` | `username` wins if it is set. If both are empty, the token is client-only. |
| `roles` | `["USER"]` | The `ROLE_` prefix is added when missing |
| `authorities` | `[]` | Used verbatim. Combining it with non-default `roles` throws `IllegalStateException`. |
| `authSource` | `AuthSource.NONE` | |
| `clientId` | `"test-client-id"` | Used as `sub` when there is no username |

`WithMockUserSecurityContextFactory` builds the `Jwt` from a token minted by a fresh `JwtAuthorisationHelper()`. It therefore works in plain unit tests without a Spring context.
