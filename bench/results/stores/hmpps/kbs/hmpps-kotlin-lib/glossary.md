---
title: Glossary
summary: HMPPS domain terms and library-specific names (HMPPS Auth, SAR, PRN/CRN, NOMIS, nDelius, AuthSource, global-system-principal, DPS product id) used across this codebase.
order: 100
sources:
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/AuthAwareTokenConverter.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/service/GlobalPrincipalOAuth2AuthorizedClientService.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/sar/HmppsSubjectAccessRequestController.kt
  - README.md
---

# Glossary

| Term | Meaning in this repository |
|---|---|
| **HMPPS** | His Majesty's Prison and Probation Service. It is the owner of the services that use this library (Ministry of Justice). |
| **hmpps-template-kotlin** | The GitHub template that new HMPPS Kotlin services are created from. This library captures patterns that grew up in services made from it, and the template already includes the starter. |
| **HMPPS Auth** | The central OAuth2 authorisation server. It issues the JWTs that the resource server validates and the client-credentials tokens that the web clients use. The test app's client provider id is `hmpps-auth`. |
| **AuthAwareAuthenticationToken** | The library's `JwtAuthenticationToken` subclass. It carries `clientId`, `userName` and `authSource`, and its principal is `userName ?: clientId`. |
| **AuthSource** | Enum of where a user authenticated: `NONE`, `NOMIS`, `DELIUS`, `AUTH`. Only authorisation-code tokens have a value other than `NONE`. |
| **NOMIS** | The prison case-management system. Its identifiers are prison numbers. |
| **nDelius / Delius** | The probation case-management system. Its identifiers are case reference numbers. |
| **PRN** | Prison Reference Number (NOMIS prison number), query parameter `prn`. |
| **CRN** | Case Reference Number (nDelius), query parameter `crn`. |
| **SAR** | Subject Access Request, a person's legal right to a copy of their data. The `/subject-access-request` endpoint serves this data to the central SAR service. |
| **SAR_DATA_ACCESS** | The role required to call the SAR endpoints. |
| **209 response** | The SAR convention for "this service does not recognise that type of identifier". |
| **SAR template** | A Mustache template, served from `/subject-access-request/template`, that the SAR service uses to render a service's data into the report PDF. |
| **global-system-principal** | The fixed principal name that `GlobalPrincipalOAuth2AuthorizedClientService` uses to cache one client-credentials token per registration. |
| **Username-aware token** | A client-credentials token request that includes a `username` parameter, so the downstream service receives the end user in the token. |
| **Client tracking** | Adding `clientId`/`username`/`userUuid` from the JWT to App Insights telemetry through OpenTelemetry span attributes. |
| **product-id** | The service's product identifier, exposed in `/info` as `productId`. The test app uses `DPS000`. "DPS" (Digital Prison Services) is inferred from the value and is not defined in the repository. |
| **Health ping** | The HMPPS convention that every service exposes `/health/ping` for cheap liveness checks by its callers. |
