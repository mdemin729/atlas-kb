---
title: Glossary
summary: Domain terms used in hmpps-tier - CRN, tier, protect and change levels, RoSH, MAPPA, ARP, CSRP, DC-SRP, provisional, ARNS.
order: 70
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppstier/service/calculation/TierCalculator.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppstier/service/calculation/ProvisionalStatusCalculator.kt
  - README.md
---

# Glossary

| Term | Meaning |
|---|---|
| CRN | Case Reference Number identifying a person in Delius |
| Tier | Classification of a person on probation. V3: single A–G; V2: protect A–D plus change 0–3 (e.g. `A1`, with `S` suffix when unsupervised) |
| Provisional | V3 flag: result may change because predictors are static or RoSH is missing |
| Delius | National probation case management system; accessed via `tier-to-delius` |
| ARNS | Assess Risks and Needs API, source of OASys assessments and predictors |
| OASys | Offender Assessment System |
| RoSH | Risk of Serious Harm (registration: low/medium/high/very high) |
| MAPPA | Multi-Agency Public Protection Arrangements (level M1–M3, category) |
| RSR | Risk of Serious Recidivism score (V2 input) |
| ARP / CSRP | OGRS4 all reoffending predictor / combined serious reoffending predictor |
| DC-SRP | Direct contact sexual reoffending predictor |
| Static / dynamic predictor | Whether a predictor score is based on static factors only or includes dynamic assessment |
| Lifer / IPP | Life sentence / Imprisonment for Public Protection registrations |
| Domain event | HMPPS event with `eventType`, `personReference` and `additionalInformation`, carried over SNS/SQS |
| Recalculation source | `FullRecalculation`, `LimitedRecalculation`, `OnDemandRecalculation`, `DomainEventRecalculation` |
| Flipt | Feature-flag service; flags `tier-v3-calculation`, `tier-v3-events` |
