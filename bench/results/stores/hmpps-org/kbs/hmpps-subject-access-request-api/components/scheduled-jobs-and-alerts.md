---
title: Scheduled jobs and alerts
summary: All @Scheduled jobs in the SAR API (archiving, name-cache refresh, template health, overdue/backlog/timeout alerts), their cadence, locking and Slack/Sentry/App Insights alert routes.
order: 50
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/subjectaccessrequestapi/timed
  - src/main/kotlin/uk/gov/justice/digital/hmpps/subjectaccessrequestapi/services/SlackNotificationService.kt
  - src/main/resources/application.yml
---

# Scheduled jobs and alerts

Everything under `timed/` runs inside the single API process. With four replicas (`replicaCount: 4`), jobs rely on ShedLock (`@SchedulerLock`, table `shedlock`) to run once cluster-wide. Each job catches its own exceptions, because an escaped exception would stop the schedule.

## Job inventory

| Job (class) | Cadence (config key) | Lock | What it does |
|---|---|---|---|
| `ArchiveExpiredRequests` | fixed delay 1 h (`application.archive-requests.frequency`), random initial delay | `archiveExpiredRequests`, 5 min max | Purge Document API files for SARs older than 7 days, then archive rows |
| `DeleteArchivedRequests` | fixed rate 1 h (`application.delete-archives`) | `deleteArchivedRequests` | Delete archive rows older than 365 days |
| `UpdatePrisonUserNameData` | 24 h (`application.user-details-refresh.frequency`) | none | Cache NOMIS user last names from `nomis-user-roles-api` |
| `UpdateExternalUserNameData`, `UpdateProbationUserNameData` | 24 h | none (not inspected individually) | Same for `external-users-api` and `sar-and-delius-api` |
| `UpdatePrisonNameData` | 24 h (`application.prison-refresh`) | none (not inspected individually) | Cache prison names from `prison-register` |
| `UpdateLocationNameData` | 1 week (`application.location-refresh`) | none (not inspected individually) | Cache locations and NOMIS mappings |
| `UpdateTemplateVersionHealthStatus` | 5 min (`application.template-version-health`); conditional on `enabled` | `updateTemplateVersionHealth`, 3 min | Compare live template hash to registered versions |
| `TemplateVersionHealthAlert` | 5 min; conditional on `application.alerts.template-health.enabled` | `templateVersionHealthAlert` | Slack alert for services UNHEALTHY more than 10 min and not notified in last 120 min |
| `ReportsOverdueAlert.execute` | 60 min | `reportsOverdueAlert` | Pending requests between the first-alert (3 h) and overdue (12 h) thresholds |
| `ReportsOverdueAlert.executeTwelveHourAlert` | 120 min | `reportsTwelveHourOverdueAlert` | Pending requests older than 12 h |
| `ReportsTimedOutAlert` | 30 min | `reportsTimedOutAlert` | Sets Pending requests older than 48 h to `Errored`, alerts |
| `BacklogThresholdAlert` | 120 min | `backlogThresholdAlert` | Slack alert if Pending count exceeds 100 |

The user, prison and location refresh jobs are not locked, so each replica runs them independently; they are idempotent upserts (`userDetailsRepository.save`).

## Alert channels

- **Slack** (`SlackNotificationService`, `SlackApiClient`; token `SAR_SLACK_BOT_AUTH_TOKEN`). Methods: document API failure, backlog, overdue, template health, new template version, suspend/unsuspend, timed out, renderer service call failed, diagnostic. Team-specific alerts go to `service_configuration.team_slack_channel_id`; others to `TEMPLATE_ALERT_SLACK_CHANNEL_IDS` or `DEV_HELP_SLACK_CHANNEL_ID`. Each category can be switched off with `slack.bot.team-notifications-enabled.*`. The service-call-failed alert has a cooldown (`SLACK_SERVICE_CALL_FAILED_NOTIFICATION_COOLDOWN`, default 15m) implemented in `RendererServiceCallFailedAlertLimiter`.
- **Sentry**: job failures in the cache and template health jobs call `Sentry.captureException`; alert rules are configured in Sentry (README).
- **Application Insights**: custom events (`SubjectAccessRequestServiceCallFailed`, `templateVersionHealthStatusUpdated`, `DocumentStorageClientError` and others) via `TelemetryClient`; the admin summary builds a per-request portal query link (`constructAppInsightsEventsUrl`).
- **GOV.UK Notify** emails (not scheduled): new template version, suspend, unsuspend.

## Thresholds

Configured under `application.alerts` in `src/main/resources/application.yml`: overdue threshold 12 h, first alert 3 h, backlog threshold 100, report timeout 48 h. `AlertsConfiguration` exposes these to `SubjectAccessRequestService` and `GET /api/subjectAccessRequests/summary`. The same overdue threshold determines the "Overdue" label in the admin summary.
