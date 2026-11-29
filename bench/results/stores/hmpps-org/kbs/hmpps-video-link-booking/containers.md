---
title: Containers
summary: The three deployable parts (booking UI, booking API, schedule UI), what each owns, and a table of every relationship between them and to external services with confidence.
order: 20
sources:
  - hmpps-book-a-video-link-api/architecture.md
  - hmpps-book-a-video-link-api/interfaces.md
  - hmpps-book-a-video-link-ui/architecture.md
  - hmpps-book-a-video-link-ui/interfaces.md
  - hmpps-video-conference-schedule-ui/architecture.md
  - hmpps-video-conference-schedule-ui/interfaces.md
---

# Containers

## Parts

| Part | Tech | Responsibility | Owns | Knowledge base |
|---|---|---|---|---|
| `hmpps-book-a-video-link-ui` | Express 5, Nunjucks, GOV.UK Frontend | Court, probation and admin web front end for booking and managing video links | No domain data; only session state in Redis | [index](../hmpps-book-a-video-link-ui/index.md) |
| `hmpps-book-a-video-link-api` | Kotlin, Spring Boot | Booking back end: bookings, availability, courts, probation teams, prisons, room admin, schedules, CSV extracts, domain events, emails | PostgreSQL database (Flyway) | [index](../hmpps-book-a-video-link-api/index.md) |
| `hmpps-video-conference-schedule-ui` | Express, Nunjucks | Prison staff view of daily video-conference schedule, movement slips, room availability, aggregating several APIs | No domain data; session state in Redis | [index](../hmpps-video-conference-schedule-ui/index.md) |

The API is the only part with persistent domain state, and the only part that publishes events. Both UIs are stateless aggregators. All three are separately deployed images on ghcr.io (Helm charts per repository). The API also has five Kubernetes CronJobs that call its own `/job-admin/run/<JOB_TYPE>` ([flows](flows.md#scheduled-jobs)). Team or domain grouping beyond "video link booking" is not determined from the sources.

## Diagram

```mermaid
flowchart LR
  subgraph users["Users"]
    cu["Court and probation users, admins"]
    ps["Prison staff"]
  end
  subgraph sys["HMPPS video link booking"]
    bookUi["hmpps-book-a-video-link-ui"]
    schedUi["hmpps-video-conference-schedule-ui"]
    api["hmpps-book-a-video-link-api"]
    db[("PostgreSQL")]
  end
  subgraph ext["External HMPPS services"]
    auth["HMPPS Auth"]
    mua["Manage Users API"]
    pos["Prisoner Search APIs"]
    aa["Activities and Appointments API"]
    lip["Locations Inside Prison API"]
    ov["Official Visits API"]
  end
  cu --> bookUi
  ps --> schedUi
  bookUi -->|"REST, system token"| api
  schedUi -->|"REST, system token"| api
  api --> db
  bookUi --> auth
  bookUi --> mua
  bookUi --> pos
  schedUi --> auth
  schedUi --> mua
  schedUi --> pos
  schedUi --> aa
  schedUi --> ov
  schedUi --> lip
  api --> aa
  api --> lip
  api --> ov
  api --> mua
  api --> pos
```

## Relationships

| Relationship | From | To | Mechanism | Confidence | Evidence |
|---|---|---|---|---|---|
| Booking, availability, courts, probation teams, prisons, room admin, schedule POSTs, CSV, reference codes (36 endpoints) | book-a-video-link-ui | book-a-video-link-api | HTTP/JSON, `BOOK_A_VIDEO_LINK_API_URL` | confirmed | UI [interfaces](../hmpps-book-a-video-link-ui/interfaces.md) lists the paths; API [interfaces](../hmpps-book-a-video-link-api/interfaces.md) provides them |
| `GET /schedule/{agencyType}/{agencyCode}` | book-a-video-link-ui | book-a-video-link-api | HTTP | inferred | Template path on the UI side; API provides `GET /schedule/court/{courtCode}` and `/schedule/probation/{probationTeamCode}` |
| `GET /prisons/{prisonCode}`, `GET /courts`, `GET /probation-teams`, `GET /schedule/prison/{prisonCode}`, `POST /video-events/prison/{prisonCode}/list-by-location` | video-conference-schedule-ui | book-a-video-link-api | HTTP, `BOOK_A_VIDEO_LINK_API_URL` | confirmed | Schedule UI [interfaces](../hmpps-video-conference-schedule-ui/interfaces.md) and API interfaces (path variable named `{prisonId}` on the UI side) |
| Create/cancel appointments, search appointments | book-a-video-link-api | Activities and Appointments API | HTTP, client credentials | confirmed (one side) | API [interfaces](../hmpps-book-a-video-link-api/interfaces.md); provider not in scope |
| Appointment search, categories | video-conference-schedule-ui | Activities and Appointments API | HTTP, `Caseload-Id` header | confirmed (one side) | Schedule UI interfaces |
| Own events synced to appointments | book-a-video-link-api | book-a-video-link-api | SNS `domainevents` to SQS `bvls` | confirmed | API [events](../hmpps-book-a-video-link-api/interfaces.md) |
| Prisoner lookups | both UIs, api | Prisoner (Offender) Search API | HTTP | confirmed (one side) | each `interfaces.md` |
| User and group lookups | both UIs, api | Manage Users API | HTTP | confirmed (one side) | each `interfaces.md` |
| Sign-in, tokens, JWT validation | all three | HMPPS Auth | OAuth2 | confirmed (one side) | each `interfaces.md` |
| Video official visits | schedule UI, api | Official Visits API | HTTP `POST /official-visit/prison/{prisonCode}/find-by-criteria` | confirmed (one side) | both `interfaces.md` |
| Room data | schedule UI, api | Locations Inside Prison API | HTTP | confirmed (one side) | both `interfaces.md` |
| Prison and caseload data | schedule UI | Prison API, Prison Register API | HTTP | confirmed (one side) | schedule UI interfaces |
| Emails | api | GOV.UK Notify | `notifications-java-client` | confirmed (one side) | API interfaces |
| Audit | both UIs | HMPPS audit SQS queue | `@ministryofjustice/hmpps-audit-client` | confirmed (one side) | UI interfaces |

"confirmed (one side)" means the call is documented by the consumer and the provider is external to this system, so it is unambiguous by name but not cross-checked. The two UIs have no direct relationship with each other; the schedule UI shows the same bookings through the API.
