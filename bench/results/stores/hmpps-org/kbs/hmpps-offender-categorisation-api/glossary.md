---
title: Glossary
summary: Domain terms used in the categorisation API: categorisation, booking id, NOMS number, VIPER, PRS, RoSH, SDS, SAR, risk change.
order: 70
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/model
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/services/prs/PrisonerPrsEligibilityCalculator.kt
---

# Glossary

| Term | Meaning in this repository |
|---|---|
| Categorisation / recategorisation | Process of assigning a security category (A, B, C, D, J, R...) to a prisoner; stored as a `form` row with `cat_type` (initial or review) |
| Booking id | NOMIS identifier of a prison stay; key for `form` and for prison-api calls |
| Offender / prisoner number (`offender_no`, NOMS number, PRN) | Prisoner identifier, e.g. `A1234BC`; the SAR `prn` parameter |
| Lite category | Simplified categorisation record (`lite_category`) |
| Security referral / security review | Step where the security team inputs into a categorisation (`/security/review`) |
| Risk change | Row in `risk_change` flagging a material change in a prisoner's risk profile for categories C, D, J |
| Risk profile | JSON: escape-risk alerts, escape-list alerts, serious organised crime flag, violence flag |
| VIPER | Violence risk score loaded from `VIPER_2_*` CSV in S3; above 2.0 counts as high |
| PRS | Programme for early release eligibility being investigated (`PrsIneligibilityReason`); exact expansion not stated in the repository |
| SDS | Standard Determinate Sentence; offences excluded from early release come from manage-offences-api |
| RoSH | Risk of Serious Harm, from assess-risks-and-needs |
| CRN | Probation case reference number |
| SAR | Subject Access Request, served at `/subject-access-request` |
| Domain event | HMPPS SNS/SQS event, here `prisoner-offender-search.prisoner.released` |
