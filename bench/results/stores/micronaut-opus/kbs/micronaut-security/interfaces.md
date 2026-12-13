---
title: Interfaces
summary: What micronaut-security provides (Maven artifacts, HTTP endpoints it mounts in host apps, events, SPIs) and consumes (libraries, OpenID/OAuth providers, JWKS, LDAP, Oracle DB, configuration).
order: 20
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - security/build.gradle.kts
  - security-jwt/build.gradle.kts
  - security-oauth2/build.gradle.kts
  - security-session/build.gradle.kts
  - security-csrf/build.gradle.kts
  - security-ldap/build.gradle.kts
  - security-aot/build.gradle.kts
  - security-ojdbc-extensions/build.gradle.kts
  - security-html-sanitizer/build.gradle.kts
  - security-password-argon2-bouncycastle/build.gradle.kts
  - security/src/main/java/io/micronaut/security/endpoints
  - security-jwt/src/main/java/io/micronaut/security/token/jwt/endpoints/KeysController.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/routes/OauthRouteBuilder.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/proxy/WellKnownProxyFilter.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/metadata/ProtectedResourceMetadataController.java
provides:
  - kind: package
    name: "io.micronaut.security:micronaut-security"
    note: Core filter, rules, authentication, endpoints, token abstractions
  - kind: package
    name: "io.micronaut.security:micronaut-security-annotations"
  - kind: package
    name: "io.micronaut.security:micronaut-security-processor"
    note: Annotation processor mapping jakarta.annotation.security annotations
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
    name: "io.micronaut.security:micronaut-security-aot"
  - kind: package
    name: "io.micronaut.security:micronaut-security-html-sanitizer"
  - kind: package
    name: "io.micronaut.security:micronaut-security-reporting"
  - kind: package
    name: "io.micronaut.security:micronaut-security-password"
  - kind: package
    name: "io.micronaut.security:micronaut-security-password-argon2-bouncycastle"
  - kind: package
    name: "io.micronaut.security:micronaut-security-password-tck"
  - kind: package
    name: "io.micronaut.security:micronaut-security-ojdbc-extensions"
  - kind: package
    name: "io.micronaut.security:micronaut-security-bom"
  - kind: http-endpoint
    name: "POST /login"
    note: Mounted in the host app; username/password login, configurable path
  - kind: http-endpoint
    name: "POST /logout"
    note: Mounted in the host app; GET also when get-allowed
  - kind: http-endpoint
    name: "POST /oauth/access_token"
    note: Refresh token grant; only if the app provides RefreshTokenPersistence
  - kind: http-endpoint
    name: "POST /token_info"
    note: Token introspection, authenticated callers only
  - kind: http-endpoint
    name: "GET /keys"
    note: JSON Web Key Set of the app's JwkProvider beans
  - kind: http-endpoint
    name: "GET /oauth/login/{provider}"
    note: Starts OAuth 2.0 / OIDC authorization code flow
  - kind: http-endpoint
    name: "GET /oauth/callback/{provider}"
    note: Authorization code callback; POST form_post also registered
  - kind: http-endpoint
    name: "GET /oauth/logout"
    note: OIDC end-session redirect
  - kind: http-endpoint
    name: "GET /.well-known/oauth-protected-resource"
    note: RFC 9728 metadata when a ProtectedResourceMetadataProvider exists
  - kind: http-endpoint
    name: "GET /.well-known/openid-configuration"
    note: Optional proxy to the configured issuer
  - kind: http-endpoint
    name: "GET /.well-known/oauth-authorization-server"
    note: Optional proxy to the configured issuer
consumes:
  - kind: package
    name: "io.micronaut:micronaut-aop"
  - kind: package
    name: "io.micronaut:micronaut-http"
  - kind: package
    name: "io.micronaut:micronaut-http-server"
    note: compileOnly, provided by the host app
  - kind: package
    name: "io.micronaut:micronaut-http-client-core"
    note: compileOnly in core/jwt/oauth2
  - kind: package
    name: "io.micronaut:micronaut-http-client-jdk"
    note: used by micronaut-security-aot
  - kind: package
    name: "io.micronaut:micronaut-router"
  - kind: package
    name: "io.micronaut:micronaut-websocket"
    note: optional
  - kind: package
    name: "io.micronaut:micronaut-management"
    note: optional
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-api"
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
  - kind: package
    name: "io.micronaut.validation:micronaut-validation"
  - kind: package
    name: "jakarta.validation:jakarta.validation-api"
  - kind: package
    name: "io.micronaut.session:micronaut-session"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-core"
    note: optional, enables the jwks cache
  - kind: package
    name: "io.micronaut.data:micronaut-data-runtime"
    note: optional, enables user auditing
  - kind: package
    name: "com.nimbusds:nimbus-jose-jwt"
  - kind: package
    name: "com.googlecode.owasp-java-html-sanitizer:owasp-java-html-sanitizer"
  - kind: package
    name: "org.bouncycastle:bcprov-jdk18on"
  - kind: package
    name: "com.oracle.database.jdbc:ojdbc-provider-common"
  - kind: http-endpoint
    name: "GET /.well-known/openid-configuration"
    note: OpenID discovery document fetched from each configured issuer
  - kind: http-endpoint
    name: "GET /.well-known/oauth-authorization-server"
    note: Fetched from the issuer only when proxying is enabled
  - kind: http-endpoint
    name: "GET /userinfo"
    note: Default userinfo path used to validate access tokens
  - kind: other
    name: "LDAP directory"
    note: JNDI bind and search per micronaut.security.ldap.<name>
  - kind: datastore
    name: "Oracle Database"
    note: End-user security context via ojdbc EndUserSecurityContextProvider
---

# Interfaces

Micronaut Security is a library: its "provided" HTTP endpoints are mounted **inside the host Micronaut application** that adds the module, under paths that are configurable (defaults shown). Nothing here is deployed as a standalone service.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.security:micronaut-security` | Core: `SecurityFilter`, rules, `Authenticator`, login/logout/refresh/introspection controllers, token reading/propagation, Basic auth, X.509, `@RunAs`, auditing | `settings.gradle`, `gradle.properties` (`projectGroup=io.micronaut.security`), `security/build.gradle.kts` |
| package | `io.micronaut.security:micronaut-security-annotations` | `@Secured`, `@RunAs`, `@CreatedBy`, `@UpdatedBy` | `security-annotations/build.gradle.kts` |
| package | `io.micronaut.security:micronaut-security-processor` | Annotation mappers for `jakarta.annotation.security.*` | `security-processor/src/main/resources/META-INF/services/io.micronaut.inject.annotation.AnnotationMapper` |
| package | `io.micronaut.security:micronaut-security-jwt` | JWT generation/validation, JWKS, `/keys` | `security-jwt/build.gradle.kts` |
| package | `io.micronaut.security:micronaut-security-oauth2` | OAuth 2.0 / OIDC client | `security-oauth2/build.gradle.kts` |
| package | `io.micronaut.security:micronaut-security-session` | Session authentication | `security-session/build.gradle.kts` |
| package | `io.micronaut.security:micronaut-security-csrf` | CSRF filter and tokens | `security-csrf/build.gradle.kts` |
| package | `io.micronaut.security:micronaut-security-ldap` | LDAP authentication provider | `security-ldap/build.gradle.kts` |
| package | `io.micronaut.security:micronaut-security-aot` | AOT code generators (`micronaut.security.jwks`, `micronaut.security.openid-configuration`) | `security-aot/src/main/resources/META-INF/services/io.micronaut.aot.core.AOTCodeGenerator` |
| package | `io.micronaut.security:micronaut-security-html-sanitizer` | `OwaspHtmlSanitizer` implementing `io.micronaut.http.util.HtmlSanitizer` | `security-html-sanitizer/src/main/java/io/micronaut/security/html/OwaspHtmlSanitizer.java` |
| package | `io.micronaut.security:micronaut-security-reporting` | `Reporting-Endpoints` response header filter | `security-reporting/src/main/java/io/micronaut/security/reporting/ReportingEndpointsFilter.java` |
| package | `io.micronaut.security:micronaut-security-password` | `PasswordEncoder` API, Argon2 encoder | `security-password/src/main/java/io/micronaut/security/password/PasswordEncoder.java` |
| package | `io.micronaut.security:micronaut-security-password-argon2-bouncycastle` | Bouncy Castle `Argon2HashFunction` | `security-password-argon2-bouncycastle/build.gradle.kts` |
| package | `io.micronaut.security:micronaut-security-password-tck` | JUnit TCK for `PasswordEncoder` implementations | `security-password-tck/src/main/java/io/micronaut/security/password/tck/PasswordEncoderTest.java` |
| package | `io.micronaut.security:micronaut-security-ojdbc-extensions` | Oracle JDBC end-user security context provider (experimental) | `security-ojdbc-extensions/build.gradle.kts` |
| package | `io.micronaut.security:micronaut-security-bom` | BOM for all modules | `security-bom/build.gradle` |
| http-endpoint | `POST /login` | Form or JSON `username`/`password`; response depends on `micronaut.security.authentication`; path `micronaut.security.endpoints.login.path` | `security/src/main/java/io/micronaut/security/endpoints/LoginController.java:63` |
| http-endpoint | `POST /logout` (and `GET /logout` if `get-allowed`) | Invokes the active `LogoutHandler`, publishes `LogoutEvent` | `security/src/main/java/io/micronaut/security/endpoints/LogoutController.java:49` |
| http-endpoint | `POST /oauth/access_token` (and `GET` if `get-allowed`) | RFC 6749 refresh: `grant_type=refresh_token`, `refresh_token` or cookie `JWT_REFRESH_TOKEN`; 400 JSON error bodies | `security/src/main/java/io/micronaut/security/endpoints/OauthController.java:71` |
| http-endpoint | `POST /token_info`, `GET /token_info` | Token introspection (form `token`) / echo of current authentication; requires authentication | `security/src/main/java/io/micronaut/security/endpoints/introspection/IntrospectionController.java:42` |
| http-endpoint | `GET /keys` | JWKS `{"keys":[...]}` from `JwkProvider` beans; anonymous | `security-jwt/src/main/java/io/micronaut/security/token/jwt/endpoints/KeysController.java:47` |
| http-endpoint | `GET /oauth/login/{provider}` (+ `/oauth/login` for default provider) | Redirect to provider authorization endpoint | `security-oauth2/src/main/java/io/micronaut/security/oauth2/routes/OauthRouteBuilder.java:89-100` |
| http-endpoint | `GET`/`POST /oauth/callback/{provider}` (+ `/oauth/callback`) | Authorization code callback; POST accepts form | `security-oauth2/src/main/java/io/micronaut/security/oauth2/routes/OauthRouteBuilder.java:102-122` |
| http-endpoint | `GET /oauth/logout` | OIDC end-session redirect | `security-oauth2/src/main/java/io/micronaut/security/oauth2/routes/OauthRouteBuilder.java:124-132` |
| http-endpoint | `GET /.well-known/oauth-protected-resource`, `GET /.well-known/oauth-protected-resource{path}` | RFC 9728 protected resource metadata | `security-oauth2/src/main/java/io/micronaut/security/oauth2/metadata/ProtectedResourceMetadataController.java` |
| http-endpoint | `GET /.well-known/openid-configuration`, `GET /.well-known/oauth-authorization-server` | Optional sanitising proxy to the configured issuer | `security-oauth2/src/main/java/io/micronaut/security/oauth2/proxy/WellKnownProxyFilter.java:61` |
| other (in-process events) | `LoginSuccessfulEvent`, `LoginFailedEvent`, `LogoutEvent`, `TokenValidatedEvent`, `AccessTokenGeneratedEvent`, `RefreshTokenGeneratedEvent` | Micronaut `ApplicationEventPublisher` events, not message-broker topics | `security/src/main/java/io/micronaut/security/event/`, `security/src/main/java/io/micronaut/security/token/event/` |
| other (SPI) | `AuthenticationProvider`, `ReactiveAuthenticationProvider`, `AuthenticationFetcher`, `SecurityRule`, `TokenValidator`, `TokenReader`, `TokenGenerator`, `LoginHandler`, `LogoutHandler`, `RefreshTokenPersistence`, `OpenIdAuthenticationMapper`, `OauthAuthenticationMapper`, `JwkProvider`, `PasswordEncoder` | Bean contracts applications implement | see [Core](components/security-core.md), [JWT](components/security-jwt.md), [OAuth 2.0](components/security-oauth2.md) |
| other (Java SPI) | `oracle.jdbc.spi.EndUserSecurityContextProvider` → `MicronautEndUserSecurityContextProvider` | Loaded by the Oracle JDBC driver via `ServiceLoader` | `security-ojdbc-extensions/src/main/resources/META-INF/services/oracle.jdbc.spi.EndUserSecurityContextProvider` |
| other (HTTP header) | `Reporting-Endpoints`, `Set-Cookie` `JWT` / `JWT_REFRESH_TOKEN` / `OAUTH2_STATE` / `OPENID_NONCE` / `OAUTH2_PKCE` / `__Host-csrfToken` | Headers and cookies written into host-app responses | `ReportingEndpointsFilter.java`, `TokenCookieConfigurationProperties.java`, `CsrfConfigurationProperties.java` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-aop` | API of the annotations module | `security-annotations/build.gradle.kts` |
| package | `io.micronaut:micronaut-http` | API of reporting and html-sanitizer | `security-reporting/build.gradle.kts`, `security-html-sanitizer/build.gradle.kts` |
| package | `io.micronaut:micronaut-http-server` | `compileOnly`; supplied by the host app | `security/build.gradle.kts` |
| package | `io.micronaut:micronaut-http-client-core` | `compileOnly` (JWKS, OAuth clients, propagation); `implementation` in ojdbc-extensions | `security-jwt/build.gradle.kts`, `security-ojdbc-extensions/build.gradle.kts` |
| package | `io.micronaut:micronaut-http-client-jdk` | AOT module fetches metadata at build time | `security-aot/build.gradle.kts` |
| package | `io.micronaut:micronaut-http-netty` | `compileOnly` in oauth2 (`NettyHttpBodyReleaser`) | `security-oauth2/build.gradle.kts` |
| package | `io.micronaut:micronaut-router` | API of session module | `security-session/build.gradle.kts` |
| package | `io.micronaut:micronaut-websocket`, `io.micronaut:micronaut-management` | Optional integrations | `security/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-api` | Serialization of security types | `security/build.gradle.kts` |
| package | `io.micronaut.reactor:micronaut-reactor` | Reactive implementation | all module build files |
| package | `io.micronaut.validation:micronaut-validation`, `jakarta.validation:jakarta.validation-api` | Bean validation | `security/build.gradle.kts`, `security-password/build.gradle.kts` |
| package | `io.micronaut.session:micronaut-session` | Session store; `api` in session, `compileOnly` in oauth2 | `security-session/build.gradle.kts` |
| package | `io.micronaut.cache:micronaut-cache-core` | Optional JWKS cache named `jwks` | `security-jwt/build.gradle.kts` |
| package | `io.micronaut.data:micronaut-data-runtime` | Optional `@CreatedBy`/`@UpdatedBy` auditing | `security/build.gradle.kts` |
| package | `com.fasterxml.jackson.core:jackson-databind` | `compileOnly` (catalog alias `mn.jackson.databind`) | `security/build.gradle.kts`, `security-oauth2/build.gradle.kts` |
| package | `com.nimbusds:nimbus-jose-jwt` | JOSE/JWT library, version 10.10 | `gradle/libs.versions.toml:2,46` |
| package | `com.googlecode.owasp-java-html-sanitizer:owasp-java-html-sanitizer` | HTML policies | `gradle/libs.versions.toml:47` |
| package | `org.bouncycastle:bcprov-jdk18on` | Argon2 implementation | `gradle/libs.versions.toml:52` |
| package | `ojdbc11` (catalog `mnSql.ojdbc11`), `com.oracle.database.jdbc:ojdbc-provider-common` | Oracle JDBC driver and provider SPI | `security-ojdbc-extensions/build.gradle.kts`, `gradle/libs.versions.toml:51` |
| package | Micronaut AOT core API (`io.micronaut.aot.core.*`, version 2.0.1 via `micronautBuild.aot`) and JavaPoet | Code generation; exact artifact coordinates come from the build plugin, not determined from the repository files | `security-aot/build.gradle.kts`, `security-aot/src/main/java/io/micronaut/security/aot/JwksFetcherCodeGenerator.java` |
| http-endpoint | `GET {issuer}/.well-known/openid-configuration` | OIDC discovery per `micronaut.security.oauth2.clients.<name>.openid.issuer` (path configurable via `configuration-path`) | `security-oauth2/src/main/java/io/micronaut/security/oauth2/client/DefaultOpenIdProviderMetadataFetcher.java:86-93` |
| http-endpoint | `GET {issuer}/.well-known/oauth-authorization-server` | Only when proxying is enabled | `security-oauth2/src/main/java/io/micronaut/security/oauth2/proxy/WellKnownProxyFilter.java` |
| http-endpoint | Authorization endpoint (browser redirect), `POST` token endpoint, end-session endpoint | Taken from discovery or explicit client configuration | `DefaultOpenIdClient.java`, `security-oauth2/src/main/java/io/micronaut/security/oauth2/endpoint/token/request/DefaultTokenEndpointClient.java:121` |
| http-endpoint | `GET /userinfo` (default path) with bearer token | Remote access-token validation | `security-oauth2/src/main/java/io/micronaut/security/oauth2/endpoint/userinfo/UserInfoClientTokenValidator.java:163` |
| http-endpoint | JWKS URL (`jwks_uri` or `micronaut.security.token.jwt.signatures.jwks.<name>.url`) | `GET`, no redirects, optional named service client `micronaut.http.services.<name>` | `security-jwt/src/main/java/io/micronaut/security/token/jwt/signature/jwks/HttpClientJwksClient.java` |
| http-endpoint | OAuth 2.0 token endpoint for `client_credentials` | Used by `ClientCredentialsHttpClientFilter` and the ojdbc token fetcher (`tokenUrl` parameter) | `ClientCredentialsHttpClientFilter.java`, `ClientCredentialsClientDatabaseAccessTokenFetcher.java` |
| other | LDAP directory | JNDI bind/search, `micronaut.security.ldap.<name>.context.server` | `security-ldap/src/main/java/io/micronaut/security/ldap/LdapAuthenticationProvider.java` |
| datastore | Oracle Database | Receives `EndUserSecurityContext` (token, data roles, attributes) | `security-ojdbc-extensions/.../MicronautEndUserSecurityContextProvider.java` |
| datastore | Micronaut Session store | Holds `Authentication`, CSRF token, optionally OAuth state/nonce/PKCE | `security-session/.../SessionLoginHandler.java` |
| other (config/secrets) | `micronaut.security.oauth2.clients.<name>.client-id` / `client-secret`, `micronaut.security.token.jwt.signatures.secret.<name>.secret`, `micronaut.security.token.jwt.generator.refresh-token.secret`, LDAP manager credentials | Names only; supplied by the host app | [Configuration](configuration.md) |
