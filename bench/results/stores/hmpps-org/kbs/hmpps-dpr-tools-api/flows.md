---
title: Validation and save flow
summary: Sequence of PUT /definitions, from lenient syntax validation through save, mapping check and rollback, plus the issue response format.
order: 20
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/digitalprisonreportingtoolsapi/controller/DefinitionController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/digitalprisonreportingtoolsapi/service/DefinitionService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/digitalprisonreportingtoolsapi/serialization/SerialisationService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/digitalprisonreportingtoolsapi/controller/DPDIssue.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/digitalprisonreportingtoolsapi/config/ToolsApiExceptionHandler.kt
---

# Validation and save flow

## PUT /definitions

```mermaid
sequenceDiagram
  participant c as Client
  participant ctl as DefinitionController
  participant ser as SerialisationService
  participant svc as DefinitionService
  participant repo as CrudProductDefinitionRepository
  participant map as ReportDefinitionMapper (lib)
  c->>ctl: PUT /definitions raw JSON body
  ctl->>ser: deserializeProductDefinition(body, issues)
  alt syntax or schema issues
    ser-->>ctl: null definition plus list of DPDIssue
    ctl-->>c: 400 with List of DPDIssue
  else decoded
    ser-->>ctl: ProductDefinition
    ctl->>svc: saveAndValidate(definition, executionContext, body)
    svc->>repo: save(definition, originalBody)
    loop each report
      svc->>repo: getSingleReportProductDefinition(id, reportId)
      svc->>map: mapReport(def, executionContext)
    end
    alt mapping throws
      svc->>repo: deleteById(id)
      svc-->>c: InvalidDefinitionException, 400 ErrorResponse
    else ok
      ctl-->>c: 200 with empty issue list
    end
  end
```

## Walkthrough

1. The controller takes the body as a raw `String`, not a bound object. This lets `SerialisationService` report precise JSON paths.
2. `deserializeProductDefinition` decodes with the `dprDefinitionKotlinx` `Json` bean. On each failure it records a `DPDIssue(path, issueType, extraHint)`, replaces the offending node with a type default (`defaultJson`), and decodes again. Issue types are `MISSING_FIELD`, `INVALID_FIELD_VALUE`, `TRAILING_COMMA`, `GENERAL_SYNTAX_ERROR` and `UNKNOWN_ISSUE`. Enum failures include the permitted values in `extraHint`. Collection stops at 50 issues (`addIssue`).
3. If any issue exists the definition is `null` and the response is `400` with the issue list. Otherwise the controller builds an `ExecutionContext` from the request, using `ManageUsersClient` and `dpr.lib.hasProbationDatasources`, and calls the service.
4. The service saves first and then checks. A semantic failure, such as a bad dataset reference, deletes the definition and surfaces as `400` with `ErrorResponse` and `userMessage` "Validation failure: ...".

## Other endpoints

- `GET /definitions/original/{definitionId}` returns the stored original JSON text. A missing id raises `DefinitionNotFoundException` and a `404`. Note that the in-memory repository returns `null` rather than throwing.
- `DELETE /definitions/{definitionId}` removes the definition. Behaviour for an unknown id is not specified in code.
