---
title: Interfaces
summary: What Micronaut Security publishes (Maven artifacts, HTTP endpoints, events) and consumes (OAuth2/OIDC providers, JWKS, LDAP, Oracle, Micronaut framework artifacts).
order: 20
sources:
  - settings.gradle
  - gradle.properties
  - security/src/main/java/io/micronaut/security/endpoints
  - security-jwt/src/main/java/io/micronaut/security/token/jwt/endpoints/KeysController.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/routes/OauthRouteBuilder.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/metadata/ProtectedResourceMetadataConfiguration.java
  - security/build.gradle.kts
  - security-jwt/build.gradle.kts
  - security-oauth2/build.gradle.kts
provides:
  - kind: package
    name: "io.micronaut.security:micronaut-security"
    note: Core filter, rules, authenticator, endpoints
  - kind: package
    name: "io.micronaut.security:micronaut-security-annotations"
  - kind: package
    name: "io.micronaut.security:micronaut-security-processor"
  - kind: package
    name: "io.micronaut.security:micronaut-security-jwt"
  - kind: package
    name: "io.micronaut.security:micronaut-security-oauth2"
  - kind: package
    name: "io.micronaut.security:micronaut-security-session"
  - kind: package
    name: "io.micronaut.security:micronaut-security-csrf"
  - kind: package
    name: "io.micronaut.security:micronaut-security-ldap"
  - kind: package
    name: "io.micronaut.security:micronaut-security-password"
  - kind: package
    name: "io.micronaut.security:micronaut-security-reporting"
  - kind: package
    name: "io.micronaut.security:micronaut-security-html-sanitizer"
  - kind: package
    name: "io.micronaut.security:micronaut-security-ojdbc-extensions"
  - kind: package
    name: "io.micronaut.security:micronaut-security-aot"
  - kind: package
    name: "io.micronaut.security:micronaut-security-bom"
  - kind: http-endpoint
    name: "POST /login"
    note: Username/password login; path configurable
  - kind: http-endpoint
    name: "POST /logout"
  - kind: http-endpoint
    name: "GET /logout"
  - kind: http-endpoint
    name: "POST /oauth/access_token"
    note: Refresh-token grant; needs RefreshTokenPersistence and RefreshTokenValidator beans
  - kind: http-endpoint
    name: "POST /token_info"
    note: Token introspection
  - kind: http-endpoint
    name: "GET /token_info"
  - kind: http-endpoint
    name: "GET /keys"
    note: JWKS document
  - kind: http-endpoint
    name: "GET /oauth/login/{provider}"
    note: Starts authorization-code flow for a configured provider
  - kind: http-endpoint
    name: "GET /oauth/callback/{provider}"
    note: Provider redirect target; POST form_post also accepted
  - kind: http-endpoint
    name: "GET /.well-known/oauth-protected-resource"
consumes:
  - kind: package
    name: "io.micronaut:micronaut-http-server"
  - kind: package
    name: "io.micronaut:micronaut-http-client"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-api"
  - kind: package
    name: "io.micronaut.validation:micronaut-validation"
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
  - kind: package
    name: "io.micronaut.session:micronaut-session"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-core"
  - kind: package
    name: "io.micronaut.data:micronaut-data-runtime"
  - kind: package
    name: "com.nimbusds:nimbus-jose-jwt"
  - kind: service
    name: "OpenID Connect provider /.well-known/openid-configuration"
    note: Per-client issuer configured at micronaut.security.oauth2.clients.<name>.openid.issuer
  - kind: service
    name: "Remote JWKS endpoint"
    note: Configured at micronaut.security.token.jwt.signatures.jwks.<name>.url
  - kind: service
    name: "LDAP server"
    note: Configured under micronaut.security.ldap.<name>.context.server
---

# Interfaces

Micronaut Security is a library family, so its "interfaces" are Maven artifacts, auto-registered HTTP routes (when the relevant bean conditions hold) and outbound calls the library makes on behalf of the host application. All Maven coordinates use group `io.micronaut.security` (`gradle.properties`); artifact ids follow `useStandardizedProjectNames = true` (`settings.gradle`), i.e. the project name prefixed with `micronaut-`. Exact artifact ids were derived from that convention, not read from a published POM.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.security:micronaut-security*` | 14 published modules, listed in the frontmatter, aligned by `micronaut-security-bom` | `settings.gradle`, `gradle.properties` |
| http-endpoint | `POST /login` | `LoginController`; path `micronaut.security.endpoints.login.path`; enabled by default, needs `LoginHandler` and `Authenticator` beans; body `UsernamePasswordCredentials` | `security/src/main/java/io/micronaut/security/endpoints/LoginController.java:63` |
| http-endpoint | `POST /logout`, `GET /logout` | `LogoutController`; needs a `LogoutHandler` bean | `.../endpoints/LogoutController.java:49` |
| http-endpoint | `POST /oauth/access_token` (also a `GET` handler) | Refresh-token grant; path `micronaut.security.endpoints.oauth.path`; requires `RefreshTokenPersistence` and `RefreshTokenValidator` beans | `.../endpoints/OauthController.java:71` |
| http-endpoint | `POST /token_info`, `GET /token_info` | Token introspection; path `micronaut.security.endpoints.introspection.path` | `.../endpoints/introspection/IntrospectionController.java:42` |
| http-endpoint | `GET /keys` | JWKS JSON from `JwkProvider` beans; anonymous | `security-jwt/.../endpoints/KeysController.java:47` |
| http-endpoint | `GET /oauth/login/{provider}`, `GET /oauth/callback/{provider}`, `POST /oauth/callback/{provider}` | Registered dynamically per OAuth client by `OauthRouteBuilder`; templates `/oauth/login{/provider}` and `/oauth/callback{/provider}` | `security-oauth2/.../configuration/OauthConfigurationProperties.java:41`, `security-oauth2/src/main/java/io/micronaut/security/oauth2/routes/OauthRouteBuilder.java:110` |
| http-endpoint | `GET /.well-known/oauth-protected-resource` (and `{path:.+}` suffix) | Protected resource metadata | `security-oauth2/.../metadata/ProtectedResourceMetadataController.java:40` |
| other | Application events | `LoginSuccessfulEvent`, `LoginFailedEvent`, `LogoutEvent`, `TokenValidatedEvent`, `AccessTokenGeneratedEvent`, `RefreshTokenGeneratedEvent` via `ApplicationEventPublisher` (in-process, not a message topic) | `security/src/main/java/io/micronaut/security/event`, `.../token/event` |
| other | Extension SPIs | `SecurityRule`, `AuthenticationFetcher`, `AuthenticationProvider`, `ReactiveAuthenticationProvider`, `TokenReader`, `LoginHandler`, `LogoutHandler`, `JwkProvider`, `PasswordEncoder` | respective packages |
| other | Annotations | `@Secured`, `@RunAs`, `@CreatedBy`, `@UpdatedBy` | `security-annotations/src/main/java/io/micronaut/security/annotation` |
| other | Response header | `Reporting-Endpoints` | `security-reporting/.../ReportingEndpointsFilter.java` |
| other | Service-loader SPI entries | Oracle `EndUserSecurityContextProvider`, AOT `AOTCodeGenerator`, `AnnotationMapper`, `TypeElementVisitor`, `TypeConverterRegistrar` | `security*/src/main/resources/META-INF/services` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-http-server`, `micronaut-http-client-core`, `micronaut-management`, `micronaut-websocket` | `compileOnly` in `security` | `security/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-api`, `io.micronaut.validation:micronaut-validation`, `io.micronaut.reactor:micronaut-reactor` | `api` / `implementation` in `security` | `security/build.gradle.kts` |
| package | `io.micronaut.data:micronaut-data-runtime` | `compileOnly`, for user auditing | `security/build.gradle.kts` |
| package | `com.nimbusds:nimbus-jose-jwt` | `api` in `security-jwt` (catalog alias `libs.managed.nimbus.jose.jwt`) | `security-jwt/build.gradle.kts` |
| package | `io.micronaut.cache:micronaut-cache-core` | `compileOnly` in `security-jwt` | `security-jwt/build.gradle.kts` |
| package | `io.micronaut.session:micronaut-session` | `compileOnly` in `security-oauth2` | `security-oauth2/build.gradle.kts` |
| service | OpenID Connect provider | `GET <issuer>/.well-known/openid-configuration`, then authorization, token, userinfo, end-session endpoints from the metadata | `security-oauth2/.../OauthClientConfigurationProperties.java:521` |
| service | OAuth 2.0 authorization server (token endpoint) | Client credentials grant, refresh and code exchange | `security-oauth2/.../client`, `.../endpoint/token` |
| service | Remote JWKS endpoint | Fetched by `ReactiveJwksSignature`; config `micronaut.security.token.jwt.signatures.jwks` | `security-jwt/.../signature/jwks/JwksSignatureConfigurationProperties.java:36` |
| service | LDAP server | JNDI context, config prefix `micronaut.security.ldap` | `security-ldap/.../configuration/LdapConfiguration.java:49` |
| datastore | Oracle database | Via `oracle.jdbc.spi.EndUserSecurityContextProvider` | `security-ojdbc-extensions/src/main/resources/META-INF/services` |
| other | Configuration | `micronaut.security.*` property tree (token, endpoints, oauth2, ldap, csrf, session, reporting ...); secrets such as OAuth `client-secret` and JWT signature `secret` are supplied by the host app | `SecurityConfigurationProperties.PREFIX` |
