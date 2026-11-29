---
title: Interfaces
summary: Endpoints, SQS consumption, scheduled jobs, database and S3 usage, and upstream HMPPS API calls that cross the boundary of hmpps-offender-categorisation-api.
order: 20
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/controllers/RiskController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/controllers/SecurityController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/resource/PrisonerRiskCalculation.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/resource/PrsEligibility.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/listener/PrisonerEventListener.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/client
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/config/ResourceServerConfiguration.kt
  - helm_deploy/hmpps-offender-categorisation-api/values.yaml
  - helm_deploy/values-dev.yaml
  - build.gradle.kts
provides:
  - kind: http-endpoint
    name: "GET /subject-access-request"
    note: SAR content for a prisoner (prn query param); needs ROLE_SAR_DATA_ACCESS; provided by hmpps-kotlin starter
  - kind: http-endpoint
    name: "POST /security/review/{bookingId}"
    note: Submit or save a security review; ROLE_SYSTEM_USER
  - kind: http-endpoint
    name: "GET /risk/viper/{prisonerNumber}"
    note: VIPER score and above-threshold flag; ROLE_SYSTEM_USER
  - kind: http-endpoint
    name: "GET /prisoner-risk-calculation/poll-prisons"
    note: Recalculates risk profiles for all prisoners; called by CronJob; no JWT
  - kind: http-endpoint
    name: "GET /prs-eligibility/report"
  - kind: http-endpoint
    name: "GET /prs-eligibility/report-prison"
  - kind: http-endpoint
    name: "GET /released-prisoners-with-active-categorisations/report"
  - kind: http-endpoint
    name: "GET /released-prisoners-with-active-categorisations/update"
  - kind: datastore
    name: "prisoner_risk_profile"
    note: Table in the shared form-builder PostgreSQL database; created by this repo's V2_0 migration
consumes:
  - kind: topic
    name: "domaineventsqueue"
    note: HMPPS SQS queue (offender_categorisation_api_queue_for_domain_events); handles prisoner-offender-search.prisoner.released
  - kind: datastore
    name: "form-builder"
    note: PostgreSQL DB shared with the Offender Categorisation app (tables form, risk_change, security_referral, lite_category, next_review_change_history; risk_profiler.previous_profile)
  - kind: datastore
    name: "risk-profiler-s3-bucket"
    note: S3 bucket (S3_BUCKET_NAME), folder viper/, holds VIPER_2_* CSV files
  - kind: service
    name: "hmpps-auth"
    note: OAuth2 token endpoint and JWKS (HMPPS_AUTH_URL, HMPPS_AUTH_TOKEN_URL)
  - kind: service
    name: "prison-api"
    note: PUT /api/offender-assessments/category/{bookingId}/inactive?status=PENDING
  - kind: service
    name: "prisoner-search"
    note: GET /prisoner/{id}, POST /prisoner-search/prisoner-numbers, GET /prisoner-search/prison/{agencyId}
  - kind: service
    name: "prisoner-alerts-api"
    note: GET /prisoners/{prisonerNumber}/alerts
  - kind: service
    name: "incident-reporting-api"
    note: GET /incident-reports and /incident-reports/{id}/with-details
  - kind: service
    name: "manage-adjudications-api"
    note: GET /adjudications/by-booking-id/{bookingId}, GET /reported-adjudications/reports
  - kind: service
    name: "assess-risks-and-needs-api"
    note: GET /risks/crn/{crn}/summary
  - kind: service
    name: "manage-offences-api"
    note: GET /schedule/sds-early-release-exclusions
  - kind: service
    name: "probation-offender-search"
    note: POST /nomsNumbers
  - kind: service
    name: "prison-register-api"
    note: GET /prisons
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter"
---

# Interfaces

Service names below are the OAuth2 client registration ids in `src/main/resources/application.yml`; real hostnames come from per-environment Helm values (for example `helm_deploy/values-dev.yaml`). Whether the `-api` suffix matches each counterpart's repository name is not determined from this repository: the dev hostnames are `prisoner-search-dev.prison.service.justice.gov.uk`, `incident-reporting-api-dev...`, `alerts-api-dev...`, `probation-offender-search-dev...`, `assess-risks-and-needs-dev...`, `prison-register-dev...`.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /subject-access-request?prn=` | SAR content, built by `SubjectAccessRequestService` from `form`, `lite_category`, `risk_change`, `security_referral`, `next_review_change_history` and `risk_profiler.previous_profile`; returns 204 if the prisoner has no categorisation forms in range. Optional `fromDate`/`toDate`. Endpoint implemented by the starter library; template in `src/main/resources/templates/` | `services/SubjectAccessRequestService.kt`, `application.yml` (`hmpps.sar.template`) |
| http-endpoint | `POST /security/review/{bookingId}` | Body `SecurityReviewRequest` (`userId`, `submitted`, `securityReview`). Writes security section of latest `form`; if `submitted`, status becomes security-back. 404 if no form | `controllers/SecurityController.kt:31`, `services/FormService.kt:13` |
| http-endpoint | `GET /risk/viper/{prisonerNumber}` | `ViperResponse` (score, above-threshold when score > 2.0). 404 doc'd for no score | `controllers/RiskController.kt:29`, `services/risk/ViperService.kt` |
| http-endpoint | `GET /prisoner-risk-calculation/poll-prisons` | Triggers full risk poll; synchronous | `resource/PrisonerRiskCalculation.kt:17` |
| http-endpoint | `GET /prs-eligibility/report`, `/report-prison?agencyId=` | Investigation reports of PRS eligibility, logged not returned as data | `resource/PrsEligibility.kt` |
| http-endpoint | `GET /released-prisoners-with-active-categorisations/report`, `/update` | Detect (and with `update`, cancel) active categorisations of released prisoners | `resource/ReportReleasedPrisonersWithActiveCategorisationsResource.kt` |
| http-endpoint | `/health`, `/info`, `/swagger-ui/**`, `/v3/api-docs` | Actuator and OpenAPI, public | `ResourceServerConfiguration.kt` |
| datastore | `prisoner_risk_profile` | `offender_no` PK, `risk_profile` jsonb, `calculated_at` | `db/migration/common/V2_0__risk_profile.sql` |
| scheduled job | CronJobs `poll-prisoners-risk-profile` (`15 2 * * *`), `report-prs-eligibility-investigation` (`0 0 1 * *`), `report-released-prisoners-with-active-categorisations` (`0 6 1 * *`) | Run `curl` against the service's own endpoints | `helm_deploy/.../templates/`, `values.yaml` (`cron:`) |
| scheduled job | `CsvProcessorService.startViperScheduler` (`viper.period` = every 6 hours), `CsvHousekeepingService` (daily) | Load latest VIPER CSV; delete all but the 2 newest S3 files | `services/file/` |

Auth: `/security/**` and `/risk/**` require role `SYSTEM_USER` (`@PreAuthorize`); everything else not in the `permitAll` list requires a valid JWT validated against `${hmpps.auth.url}/.well-known/jwks.json`.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| topic | `domaineventsqueue` (SQS) | Listener for `prisoner-offender-search.prisoner.released`; other event types are logged and ignored. Queue/DLQ names injected from secret `domain-events-offender-categorisation-api-queue`/`-dlq` | `listener/PrisonerEventListener.kt:23`, `values.yaml` |
| datastore | PostgreSQL `form-builder` | Env `DB_SERVER`, `DB_NAME`, `DB_USER`, `DB_PASS` (secret `dps-rds-instance-output`). Schemas `public` and `risk_profiler` | `application.yml`, `model/entity/` |
| datastore | S3 bucket (`S3_BUCKET_NAME`, secret `risk-profiler-s3-bucket-output`) | Reads `viper/` prefix, files containing `VIPER_2_`; deletes old ones | `services/file/S3FileService.kt`, `application-s3.properties` |
| service | HMPPS Auth | Client credentials grant for all outbound calls; JWKS for inbound validation. Secrets `API_CLIENT_ADMIN_ID`/`API_CLIENT_ADMIN_SECRET` | `application.yml`, `values.yaml` |
| service | prison-api | `PUT /api/offender-assessments/category/{bookingId}/inactive?status=PENDING` after cancelling a categorisation (`PRISON_API_ENDPOINT_URL`) | `client/PrisonApiClient.kt` |
| service | prisoner-search | `GET /prisoner/{id}`, `POST /prisoner-search/prisoner-numbers`, `GET /prisoner-search/prison/{agencyId}?page&size` (`PRISONER_SEARCH_API_ENDPOINT_URL`, timeout `prisoner.search.timeout`) | `client/PrisonerSearchApiClient.kt` |
| service | prisoner-alerts-api | `GET /prisoners/{n}/alerts?alertCode=` (`PRISONER_ALERTS_API_ENDPOINT_URL`) | `client/PrisonerAlertsApiClient.kt` |
| service | incident-reporting-api | Assault incidents (types `ASSAULT_1`, `ASSAULT_5`) (`INCIDENT_API_ENDPOINT_URL`) | `client/IncidentApiClient.kt` |
| service | manage-adjudications-api | Adjudications by booking / reports (`MANAGE_ADJUDICATIONS_API_ENDPOINT_URL`) | `client/ManageAdjudicationsApiClient.kt` |
| service | assess-risks-and-needs-api | RoSH summary by CRN (`ASSESS_RISKS_AND_NEEDS_API_ENDPOINT_URL`) | `client/AssessRisksAndNeedsApiClient.kt` |
| service | manage-offences-api | SDS early-release exclusion schedule (`MANAGE_OFFENCES_API_ENDPOINT_URL`) | `client/ManageOffencesApiClient.kt` |
| service | probation-offender-search | `POST /nomsNumbers` (`PROBATION_SEARCH_API_ENDPOINT_URL`) | `client/ProbationSearchApiClient.kt` |
| service | prison-register-api | `GET /prisons` (`PRISON_REGISTER_API_URL`) | `client/PrisonRegisterApiClient.kt` |
| package | `hmpps-kotlin-spring-boot-starter` 3.1.0 | Provides SAR endpoint plumbing, `HealthPingCheck`, auth helpers | `build.gradle.kts` |
| package | `hmpps-sqs-spring-boot-starter` 7.4.0 | SQS listener container factory `hmppsQueueContainerFactoryProxy` | `build.gradle.kts` |

Other libraries (not listed in the machine-readable section): Spring Boot starters, Flyway, PostgreSQL driver, `aws.sdk.kotlin:s3`, opencsv, springdoc-openapi, hypersistence-utils.
