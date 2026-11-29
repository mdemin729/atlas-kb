---
title: Architecture
summary: Structure of the hmpps-user-preferences Spring Boot service - context, layers, design decisions and directory layout.
order: 10
sources:
  - build.gradle.kts
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsuserpreferences/controller/PreferencesController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsuserpreferences/service/PreferencesService.kt
  - src/main/resources/application.yml
---
# Architecture

## Context

A single Kotlin / Spring Boot REST service. Other HMPPS services (for example the "Prepare a Case for Sentence" consumer, per the Pact test) call it with an HMPPS Auth JWT to store and read per-user preference lists.

```mermaid
flowchart LR
  client["HMPPS client services (e.g. Prepare a Case)"]
  subgraph svc["hmpps-user-preferences"]
    ctrl["PreferencesController"]
    service["PreferencesService"]
    repo["PreferenceRepository (JPA)"]
    tel["TelemetryService"]
  end
  auth["HMPPS Auth (JWKS / issuer)"]
  pg[("PostgreSQL schema hmppsuserpreferences")]
  ai["Azure Application Insights"]
  client -->|"HTTPS + Bearer JWT"| ctrl
  ctrl --> service
  service --> repo
  service --> tel
  repo --> pg
  tel --> ai
  svc -->|"validates JWT signature"| auth
```

## Components

| Part | File | Role |
|---|---|---|
| Controller | `src/main/kotlin/.../controller/PreferencesController.kt` | Three routes under `/users/{userId}/preferences`; defines `PreferencesDTO(items: List<String>)` |
| Service | `.../service/PreferencesService.kt` | Replace-all semantics for a (user, name) pair; transactional |
| Telemetry | `.../service/TelemetryService.kt`, `TelemetryEventType.kt` | Emits custom event `UserPreferencesUpdated` with old and new values |
| Persistence | `.../jpa/entity/Preference.kt`, `.../jpa/repository/PreferenceRepository.kt` | Table `preference`; Flyway migration `V1_0__create_preferences_table.sql` |
| Security | `.../config/ResourceServerConfiguration.kt` | Stateless OAuth2 resource server, roles read from the `authorities` claim |
| Health | `.../health/HealthPingCheck.kt` | `hmppsAuth` component pinging HMPPS Auth |

## Design decisions

- **Replace semantics**: a preference is a list of strings. `PUT` deletes all existing rows for (user, name) and inserts the new items in one transaction (`PreferencesService.putPreferences`). There is no per-item update and order is not stored explicitly (ids are identity-generated).
- **Generic key/value store**: the preference `name` is free text; only `courts` has special handling (the delete endpoint, "for test usage only").
- **No per-user authorisation**: any authenticated token can read/write any `userId`; the code checks authentication only (`anyRequest().authenticated()`). No role checks are present.
- **Unsecured profile**: `UnsecuredResourceServerConfiguration` (profile `unsecured`) disables auth; used by Pact provider verification.
- **Schema validation**: `spring.jpa.hibernate.ddl-auto: validate`; schema is owned by Flyway.
- Preferences must not hold security permissions or personal data (README).

## Directory layout

| Path | Contents |
|---|---|
| `src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsuserpreferences` | Application code (`config`, `controller`, `service`, `jpa`, `health`) |
| `src/main/resources` | `application*.yml`, Flyway migrations in `db/migration`, local init SQL in `db/local` |
| `src/test` | Unit, integration (WireMock HMPPS Auth) and Pact tests |
| `helm_deploy` | Helm chart values per environment |
| `.github/workflows` | CI/CD and security scans |
