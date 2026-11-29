---
title: Risk profiling, VIPER and PRS eligibility
summary: How prisoner risk profiles are computed nightly, how VIPER scores are loaded from S3, and how PRS eligibility is evaluated.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/services/risk/PrisonerRiskPoller.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/services/risk/PrisonerRiskCalculator.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/services/risk/ViperService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/services/file/CsvProcessorService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/repository/file/ViperRepository.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/services/prs/PrisonerPrsEligibilityCalculator.kt
---

# Risk profiling, VIPER and PRS eligibility

## Risk profile polling

`PrisonerRiskPoller.pollPrisonersRisk()` (triggered by `GET /prisoner-risk-calculation/poll-prisons`, nightly at 02:15 by CronJob):

1. Gets all prison ids from prison-register (`GET /prisons`).
2. For each prison pages through prisoner-search in chunks of 100.
3. For each prisoner calls `PrisonerRiskCalculator.calculateRisk`, stores the JSON in `prisoner_risk_profile` (insert or update, with `calculated_at`). Errors per prisoner are logged and skipped.
4. Before overwriting, `compareRiskProfiles` raises a `risk_change` row (status `NEW`, old and new profile) if escape-risk alerts or escape-list alerts changed, or violence / serious-organised-crime flags went false→true, **and** the prisoner's category is C, D or J. An existing `NEW` row for the prisoner is updated rather than duplicated.

The `risk_change` table is read by the legacy categorisation app (not determined from this repository how it surfaces them).

### Calculation rules (`PrisonerRiskCalculator`)

| Output field | Rule |
|---|---|
| Escape-risk alerts | active, unexpired prisoner alerts with the escape-risk code |
| Escape-list alerts | active alerts with escape list or heightened escape list code |
| Serious organised crime | any active alert with code `OCGM` |
| Violence | VIPER score above threshold **and** at least 5 assault incidents in total **and** at least one assault in the last 6 months answering yes to sexual assault / concussion / serious injury / hospital questions |

The VIPER threshold is `ViperService.VIPER_THRESHOLD = 2.0`.

## VIPER score import

- `CsvProcessorService.startViperScheduler` runs per `viper.period` (`0 0 */6 * * *`).
- `S3FileService.getLatestViper2File` lists `s3.path.viper` (`${s3.bucket.name}/viper`), picks the most recently modified object whose key contains `VIPER_2_`, and downloads it.
- `ViperRepository.doProcess` parses CSV rows (first row skipped) into an in-memory map keyed by NOMIS id; invalid, duplicate or score-less rows are counted and logged. The stored score is `exp(csvValue)`.
- `CsvHousekeepingService` runs daily and deletes all but the two newest files.
- Consequence: scores are per-instance memory, lost on restart until the next scheduled run; the `S3Health` indicator watches S3. `localstack/setup/s3/VIPER_2_2024_10_29.csv` seeds local runs.

## PRS eligibility reporting

`PrisonerPrsEligibilityCalculator` returns a list of `PrsIneligibilityReason`s (empty means eligible): category not C or R, release date not between 1 and 12 months away, incentive level not standard/enhanced, active escape alert, SDS-excluded offence schedule parts (sexual, domestic abuse, national security, terrorism, murder T3, violent), RoSH high/very high, adjudications, or no RoSH available while otherwise eligible. Used by `PrsEligibilityService` via the `/prs-eligibility/*` endpoints for investigation only; results are reported, not persisted (`PrsEligibilityService` was not read in detail).
