---
title: Runtime flows
summary: Sequence diagrams for an authenticated inbound request, an outbound authorised WebClient call with cached client-credentials tokens, the username-aware token variant, and a SAR request.
order: 80
sources:
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/HmppsResourceServerConfiguration.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/AuthAwareTokenConverter.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/HmppsWebClientConfiguration.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/service/GlobalPrincipalOAuth2AuthorizedClientService.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/clienttracking/HmppsClientTrackingInterceptor.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/sar/HmppsSubjectAccessRequestController.kt
---

# Runtime flows

All of these flows run inside a host service that depends on the starter. The examples show the servlet stack. The reactive stack follows the same steps with `WebFilter`, `SecurityWebFilterChain` and `suspend` functions.

## 1. Authenticated inbound request

```mermaid
sequenceDiagram
  participant caller as Caller
  participant chain as hmppsSecurityFilterChain
  participant decoder as locallyCachedJwtDecoder
  participant auth as HMPPS Auth JWKS
  participant conv as AuthAwareTokenConverter
  participant track as HmppsClientTrackingInterceptor
  participant ctrl as Host controller
  caller->>chain: GET /resource with Bearer JWT
  chain->>chain: path in unauthorized paths? then permitAll
  chain->>decoder: decode and verify JWT
  decoder->>auth: GET jwk-set-uri (first time, then cached in jwks cache)
  decoder-->>chain: Jwt
  chain->>conv: convert(jwt)
  conv-->>chain: AuthAwareAuthenticationToken (clientId, userName, authSource, authorities)
  chain->>chain: check anyRequest role or authenticated
  chain->>track: preHandle
  track->>track: parse JWT, set clientId, username, userUuid on current Span
  track->>ctrl: continue
  ctrl->>ctrl: @PreAuthorize and HmppsAuthenticationHolder.principal
  ctrl-->>caller: response
```

Notes:
- The security filter runs before the MVC interceptor, so client tracking only sees requests that passed security.
- Tracking parses the token again without verification. Its only purpose is telemetry.

## 2. Outbound call with an authorised WebClient

```mermaid
sequenceDiagram
  participant svc as Host service code
  participant wc as authorisedWebClient
  participant nn as ServletRequestResponseNonNullFilterFunction
  participant oauth as ServletOAuth2AuthorizedClientExchangeFilterFunction
  participant mgr as authorizedClientManager
  participant store as GlobalPrincipalOAuth2AuthorizedClientService
  participant auth as HMPPS Auth token-uri
  participant api as Downstream API
  svc->>wc: get().uri(/api/offender/{prisonNumber})
  wc->>nn: ensure servlet request and response attributes
  nn->>oauth: next
  oauth->>mgr: authorize(registrationId)
  mgr->>store: load(registrationId, global-system-principal)
  alt token cached and valid
    store-->>mgr: OAuth2AuthorizedClient
  else no token or expired
    mgr->>auth: POST client_credentials (via proxyAwareHttpClient, 30s timeout)
    auth-->>mgr: access token
    mgr->>store: save under global-system-principal
  end
  oauth->>api: request with Bearer token (proxy aware)
  api-->>svc: response
```

The token is shared by every user and thread for each registration. That is the reason the global-principal store exists (see [Web clients](components/web-clients.md)).

## 3. Username-aware token request (servlet)

```mermaid
sequenceDiagram
  participant req as Incoming request thread
  participant bean as RequestScope WebClient bean
  participant fn as usernameAwareTokenRequestOAuth2AuthorizedClientManager
  participant auth as HMPPS Auth token-uri
  participant api as Downstream API
  req->>bean: first use in this request
  bean->>fn: build manager
  fn->>fn: read SecurityContextHolder authentication name
  fn->>fn: parametersCustomizer adds username
  bean->>auth: POST client_credentials plus username
  auth-->>bean: token carrying user_name
  bean->>api: call with user-context token
```

The username is captured when the manager is built, which is why the bean must be request-scoped. The reactive version reads the username from `ReactiveSecurityContextHolder` for each token request instead.

## 4. Subject access request

```mermaid
sequenceDiagram
  participant sar as SAR service
  participant ctrl as HmppsSubjectAccessRequestController
  participant impl as Host HmppsPrisonSubjectAccessRequestService
  sar->>ctrl: GET /subject-access-request?prn=A1234BC&fromDate=...&toDate=...
  ctrl->>ctrl: PreAuthorize SAR_DATA_ACCESS or additionalAccessRole
  alt prn and crn both blank
    ctrl-->>sar: 400 ErrorResponse
  else service type does not handle supplied id
    ctrl-->>sar: 209
  else handled
    ctrl->>impl: getPrisonContentFor(prn, fromDate, toDate)
    impl-->>ctrl: content or null
    ctrl-->>sar: 200 content or 204
  end
  sar->>ctrl: GET /subject-access-request/template (if enabled)
  ctrl-->>sar: mustache template text/plain
```

The caller's identity as "SAR service" is inferred from the README and the template controller KDoc. The SAR service itself is not part of this repository.
