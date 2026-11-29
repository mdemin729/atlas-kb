---
title: Cross-cutting concerns
summary: Authentication and roles, system-token calls, sessions, audit, telemetry, feature toggles and deployment conventions shared by the booking UI, booking API and schedule UI.
order: 60
sources:
  - hmpps-book-a-video-link-api/architecture.md
  - hmpps-book-a-video-link-api/interfaces.md
  - hmpps-book-a-video-link-ui/architecture.md
  - hmpps-book-a-video-link-ui/interfaces.md
  - hmpps-video-conference-schedule-ui/architecture.md
  - hmpps-video-conference-schedule-ui/interfaces.md
---

# Cross-cutting concerns

## Authentication and authorisation

| Part | Mechanism | Roles |
|---|---|---|
| book-a-video-link-ui | OAuth2 authorization-code sign-in against HMPPS Auth; optional Token Verification API | `ROLE_VIDEO_LINK_COURT_USER`, `ROLE_BVLS_PROBATION`, `ROLE_BVLS_ADMIN`; user type derived via Manage Users API (groups `VIDEO_LINK_COURT_USER`, `VIDEO_LINK_PROBATION_USER`) |
| video-conference-schedule-ui | Same sign-in flow; Token Verification when enabled | `ROLE_PRISON` |
| book-a-video-link-api | JWT validation (JWKS from HMPPS Auth); `@PreAuthorize` per endpoint | `BOOK_A_VIDEO_LINK_ADMIN`, `BVLS_ACCESS__RW`, `BVLS_ACCESS__RO`, `BVLS_ACCESS__R`, `ROLE_PRISONER_SCHEDULES__RO` |

The UI roles and the API roles are different sets. How the UIs' system client is granted the API roles is not determined from these sources.

Both UIs call downstream APIs with a client-credentials token that includes the username, cached per username in Redis (booking UI: TTL = expiry − 60s); the user's own token is used only for `GET /users/me`. The API uses one system client (`SYSTEM_CLIENT_ID`/`SYSTEM_CLIENT_SECRET`) for all its outbound calls.

## Sessions and state

Both UIs use Redis for sessions in deployed environments and memory otherwise. The booking UI keeps per-tab journey state keyed by `journeyId` (max 20 per session).

## Audit and observability

- Both UIs send page-view audit events to the HMPPS audit SQS queue (`AUDIT_SQS_QUEUE_URL`).
- Application Insights telemetry in all three (`APPLICATIONINSIGHTS_CONNECTION_STRING`).
- UIs expose `/health`, `/ping`, `/info`, aggregating the health of configured APIs; the API exposes actuator `/health` and `/info`.
- The API supports subject access requests (`SubjectAccessRequestService`) from `BookingHistory`.

## Configuration and deployment

- Each repository has its own Helm chart under `helm_deploy/` with per-environment values and secrets named in `values.yaml`; images are published to `ghcr.io/ministryofjustice/<repo>`.
- Downstream URLs come from environment variables (`BOOK_A_VIDEO_LINK_API_URL`, `MANAGE_USERS_API_URL`, `API_BASE_URL_*` on the API).
- Feature toggles by environment: both UIs use `config.featureToggles` (grey release, probation-only/court-only prisons in the booking UI; room-availability variant and official visits in the schedule UI); the API reads `feature.probation.only.prisons` and `feature.court.only.prisons`.
- Ingress blocks `/job-admin/`, `/utility/` and `/queue-admin/retry-all-dlqs` on the API.
- Stack: Express/Nunjucks/GOV.UK Frontend/Playwright with WireMock for UIs; Kotlin/Spring Boot, Flyway, Testcontainers for the API. See each `development.md` for detail.
