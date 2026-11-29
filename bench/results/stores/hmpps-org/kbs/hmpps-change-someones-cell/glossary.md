---
title: Glossary
summary: Domain and project terms used in the cell move service such as C-SWAP, reception move, CSRA, P-Nomis, system client token and location key.
order: 60
sources:
  - server/controllers/cellMove/confirmCellMove.ts
  - server/services/prisonerCellAllocationService.ts
  - docs/cell-move-architecture-and-replatform.md
---

# Glossary

| Term | Meaning |
|---|---|
| Cell move | Moving a prisoner to another residential cell, recording a reason code and free-text comment. |
| C-SWAP | Pseudo-cell id (`CSWAP = 'C-SWAP'`) meaning "move out to the cell swap location to free the cell"; no reason or comment is asked (`confirmCellMove.ts:13`). |
| Reception move | Moving a prisoner into the prison's reception (`RECP`) location; has its own router and risk page. |
| Reception roll | Prisoners at `RECP`, `COURT` or `TAP` as defined by locations-inside-prison. |
| Location key | Locations-inside-prison identifier such as `MDI-1-1-001`; used as the destination in move calls. |
| CSRA | Cell sharing risk assessment; shown on risk pages. Colours/categories come from prison-api data. |
| P-Nomis / NOMIS | Legacy prison case system; a record open there yields HTTP 423 on a move. |
| System client token | Client-credentials token minted with the user's username; used for all downstream calls. |
| `ROLE_CELL_MOVE` | Role needed to use the whole app. |
| DPS | Digital Prison Services; this app is one of its front ends. |
| whereabouts-api | Former orchestrator of cell moves, replaced by `hmpps-change-someones-cell-api`; described in the historical `docs/cell-move-architecture-and-replatform.md`. |
| MAPA-nnn | Jira ticket prefix appearing in commits and comments. |
