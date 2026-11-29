---
title: Tier calculation
summary: How hmpps-tier derives the V3 A-G tier (predictor table, registrations, provisional status) and the legacy V2 protect/change levels from Delius and OASys inputs.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppstier/service/calculation/TierCalculator.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppstier/service/calculation/ProvisionalStatusCalculator.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppstier/service/calculation/ReoffendingPredictorTable.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppstier/service/calculation/ProtectLevelCalculator.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppstier/service/TierCalculationService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppstier/service/api/DeliusApiService.kt
---

# Tier calculation

Code lives in `src/main/kotlin/uk/gov/justice/digital/hmpps/hmppstier/service/calculation/` and is orchestrated by `service/TierCalculationService.kt`.

## Inputs

- `DeliusInputs` (from `DeliusApiService.getTierToDelius`): gender, RSR, registrations (RoSH, MAPPA level/category, lifer/IPP, domestic abuse, stalking, child protection, complexity factors, unsupervised flag `TWO_THIRDS_CODE`), `latestReleaseDate`, `hasActiveEvent`, latest date of a Sentencing Act 2026 excluded offence, latest child sexual exploitation sentence date. Registration code `HREG` is ignored.
- `OASysInputs` (from `AssessmentApiService.getOASysTierInputs`): ARNS predictors (OGRS4: all reoffending predictor ARP, combined serious reoffending predictor CSRP, direct-contact sexual reoffending predictor DC-SRP) and `everCommittedSexualOffence`. Null if ARNS returns no predictors.
- `AssessmentForTier` (ARNS tier-assessment sections): used only for the legacy V2 levels.

## V3 single-axis tier (`TierCalculator`)

`Tier` enum order: `NOT_SUPERVISED, MISSING, G, F, E, D, C, B, A` (A highest).

1. No active event → `NOT_SUPERVISED`. No OASys predictors → `MISSING`.
2. Otherwise the tier is the **maximum** of these steps (`CalculationStep`; a null step counts as `G`):

| Step | Rule |
|---|---|
| `REOFFENDING` | Lookup of ARP × CSRP in `ReoffendingPredictorTable` (CSRP thresholds 6.9/3/1/0.5/0, ARP thresholds 90/75/50/25/15/0) |
| `SEXUAL_REOFFENDING` | DC-SRP band: very high A, high B, medium C or D by score cut-offs, low E |
| `MAPPA_ROSH` | With MAPPA category: RoSH very high A, high C, medium D, low/none E. Without MAPPA: very high C, high D |
| `LIFER_IPP` | Lifer/IPP registration and release within 1y → B, 4y → C, 5y → D |
| `DOMESTIC_ABUSE` | E |
| `STALKING`, `CHILD_PROTECTION` | F |
| `SEXUAL_OFFENCES` | Ever committed sexual offence (ARNS) → E |
| `RAPE_INDECENT_ASSAULT_AND_OTHER_OFFENCES`, `CHILD_SEXUAL_EXPLOITATION` | Stepped by age of date: within 4y C, within 5y D, else E |

3. `provisional` from `ProvisionalStatusCalculator`: true if ARP/CSRP are static and no other step reaches the maximum the static predictor could yield, or if RoSH is missing and no strong enough other step gives A (MAPPA present) or C (no MAPPA). Rules are documented in the source KDoc.

## V2 two-axis levels (deprecated)

`ProtectLevelCalculator` sums points (RSR, RoSH, MAPPA, complexity ×2, additional factors for women), subtracts the lower of RSR and RoSH points, and maps ≥150 → A, 20–149 → B, 10–19 → C, else D. `ChangeLevelCalculator` (with `MandateForChange`) yields 0–3 from needs/severities (SAN vs legacy assessment aware). Both are still computed for backward compatibility.

## Persistence and change detection

`TierCalculationService.calculateTier` builds a `TierCalculationEntity` whose JSON `data` contains tier, provisional, change, protect, `calculationVersion` ("3" when flag `tier-v3-calculation` is on, else "2" and tier/provisional are dropped), and all inputs. `TierUpdater.updateTier` saves it, upserts `tier_summary`, and returns whether tier, provisional, protect, change or unsupervised differ from the previous calculation; that flag controls `tier.calculation.changed` publishing. Errors are swallowed after telemetry (`TIER_CALCULATION_FAILED`), except unknown errors are rethrown; `CrnNotFoundException` deletes the CRN's data; `DataIntegrityViolationException` (duplicate) is ignored.
