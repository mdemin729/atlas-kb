---
title: azure-telemetry (@ministryofjustice/hmpps-azure-telemetry)
summary: OpenTelemetry v3 setup exporting traces and Bunyan logs to Azure Application Insights; builder with span filters/modifiers, provider hooks, user-metadata middleware and bounded shutdown.
order: 60
sources:
  - packages/azure-telemetry/package.json
  - packages/azure-telemetry/README.md
  - packages/azure-telemetry/CHANGELOG.md
  - packages/azure-telemetry/src/main/index.ts
  - packages/azure-telemetry/src/main/TelemetryInitialiser.ts
  - packages/azure-telemetry/src/main/FilteringSpanProcessor.ts
  - packages/azure-telemetry/src/main/CompositeSpanProcessor.ts
  - packages/azure-telemetry/src/main/client.ts
  - packages/azure-telemetry/src/main/config.ts
  - packages/azure-telemetry/src/main/toAzureLogRecord.ts
  - packages/azure-telemetry/src/main/populateOperationNameLogHook.ts
  - packages/azure-telemetry/src/main/middleware/addUserMetadataToTelemetry.ts
  - packages/azure-telemetry/src/main/processors/filterSpanWhereClient.ts
  - packages/azure-telemetry/src/main/processors/filterSpanWherePath.ts
  - packages/azure-telemetry/src/main/processors/modifySpanNameWithHttpRoute.ts
  - packages/azure-telemetry/src/main/processors/modifySpanWithObfuscation.ts
---

# azure-telemetry (@ministryofjustice/hmpps-azure-telemetry)

`@ministryofjustice/hmpps-azure-telemetry` (version `2.0.0`, released as `latest` in the most recent commit) sets up OpenTelemetry for an Express/Bunyan service and exports traces and logs to **Azure Application Insights** through `@azure/monitor-opentelemetry-exporter`. All OpenTelemetry and Azure packages are **peer dependencies** pinned to exact versions (`package.json`, `peerDependencies`), e.g. `@opentelemetry/core` `3.1.0` and `@azure/monitor-opentelemetry-exporter` `1.0.0-beta.32`. The consuming service installs them, so only one copy of the OpenTelemetry API exists in the process.

The module must be imported **before** `express`, `http` or `bunyan` are loaded. OpenTelemetry instruments these modules by patching them at load time.

## Public surface

From `packages/azure-telemetry/src/main/index.ts`:

| Export | Purpose |
|---|---|
| `initialiseTelemetry(config)` | Returns a `TelemetryBuilder` |
| `flushTelemetry()` | Shuts down the active handle, or falls back to the global providers |
| `defaultInstrumentations` | Bunyan (log sending on, `populateOperationNameLogHook`), HTTP, and Express with middleware/router/request-handler layers ignored |
| `trace` | Re-export of `@opentelemetry/api` `trace` |
| `populateOperationNameLogHook` | Bunyan log hook that sets `ai.operation.name` (`AI_OPERATION_NAME`) to `METHOD route` |
| `telemetry` | `setSpanAttributes`, `withSpan`, `withSpanSync`, `trackEvent`, plus `processors` |
| `telemetry.processors` | `filterSpanWhereClient`, `filterSpanWherePath`, `enrichSpanNameWithHttpRoute`, `enrichSpanWithObfuscation` |
| `telemetryMiddleware.addUserMetadataToTelemetry(options?)` | Express middleware that adds user attributes to the active span |
| `SpanKind` | Re-export from `@opentelemetry/api` |
| Types | `TelemetryBuilder`, `TelemetryProviderOptions`, `TelemetryHandle`, `SpanInfo`, `ModifiableSpan`, `SpanFilterFn`, `SpanModifierFn`, `TelemetryConfig`, `ObfuscationRule`, `ObfuscatorConfig`, `Instrumentation` |

> **Naming discrepancy.** In `index.ts:55` the two modifiers are exposed as `telemetry.processors.enrichSpanNameWithHttpRoute` and `telemetry.processors.enrichSpanWithObfuscation`. The README and JSDoc call them `telemetry.processors.modifySpanNameWithHttpRoute()` (and in places `telemetry.helpers.*`), and those names do not exist on the exported object. Use the `enrich*` names, or the function names `modifySpanNameWithHttpRoute`/`modifySpanWithObfuscation` that the source files define (they are not exported directly).

`TelemetryConfig` is `{ serviceName, serviceVersion?, connectionString?, debug? }`. Services usually pass `APPLICATIONINSIGHTS_CONNECTION_STRING` and `BUILD_NUMBER`. These variable names come from the README examples; the library reads no environment variables itself.

## Builder and start-up

```mermaid
flowchart TD
  init["initialiseTelemetry(config)<br/>setConfig"] --> builder["TelemetryBuilder"]
  builder -->|"addFilter / addModifier"| lists["filters[] / modifiers[]"]
  builder -->|"setInstrumentations"| instr["instrumentations"]
  builder -->|"withProvider"| opts["TelemetryProviderOptions"]
  builder --> start{"startRecording:<br/>connectionString or debug or provider options?"}
  start -->|"no"| none["log and return undefined"]
  start -->|"yes"| startT["startTelemetry"]
  startT --> tp["TracerProvider<br/>FilteringSpanProcessor wrapping CompositeSpanProcessor"]
  startT --> lp["LoggerProvider<br/>BatchLogRecordProcessor"]
  startT --> glob["set global tracer, context manager,<br/>propagator, logger provider"]
  startT --> reg["registerInstrumentations"]
```

`startTelemetry` (`TelemetryInitialiser.ts:121`):

- Builds a resource with `service.name` and `service.version` (`'unknown'` if no version is given).
- With `connectionString`, adds a `BatchSpanProcessor(AzureMonitorTraceExporter)` and a `BatchLogRecordProcessor` around an adapter for `AzureMonitorLogExporter`.
- With `debug`, also adds console span and log exporters.
- Passes export processors through `options.wrapExportProcessor`, if given. `extraSpanProcessors` are added afterwards and are not wrapped.
- Builds one `TracerProvider` whose only processor is `FilteringSpanProcessor(CompositeSpanProcessor(all))`, so filters and modifiers run once per span for every exporter. Before 1.2.0, modifiers ran twice when both Azure and debug exporters were on (`CHANGELOG.md`).
- Registers globals manually: `trace.setGlobalTracerProvider`, `AsyncLocalStorageContextManager` (or `options.contextManager`), and a W3C trace-context + baggage propagator (or `options.propagator`). This replaces `NodeTracerProvider.register()`, which OpenTelemetry v3 removed.

### Filters and modifiers

`FilteringSpanProcessor` (`FilteringSpanProcessor.ts:15`) runs **modifiers in `onEnding`**, while the span is still writable, and **filters in `onEnd`**. If any filter returns `false`, the span is not forwarded to any exporter. Filters see a `SpanInfo` (`name`, `kind`, `attributes`, `durationMs`, `status`). Modifiers get a `ModifiableSpan` with `updateName` and `setAttribute`. Filters drop individual spans, not whole traces.

| Built-in | Type | Behaviour |
|---|---|---|
| `filterSpanWhereClient()` | filter | Drops `SpanKind.CLIENT` spans (outgoing calls / AppDependencies). Context is still propagated |
| `filterSpanWherePath(paths, includeFilteredPathsWithErrors = true)` | filter | Matches `url.path` or `http.target` exactly, or by prefix for entries ending `*`. Matching spans are kept only if their status is `ERROR` and the flag is true |
| `modifySpanNameWithHttpRoute()` | modifier | Renames a span to `${http.request.method \|\| http.method} ${http.route}` |
| `modifySpanWithObfuscation({ key, rules })` | modifier | Replaces an attribute value, or regex matches within it, with the first 16 hex characters of HMAC-SHA256 under `key`. The hash is deterministic, so values can still be correlated |

### Log adaptation

The Azure exporter ships its own OpenTelemetry v2 types. `toAzureLogRecord` (`toAzureLogRecord.ts:79`) copies v3 log record fields explicitly, because v3 exposes them through getters that object spread would lose. It stringifies values that cannot be represented in v2 types and caches converted resources in a `WeakMap`.

## Custom spans and events (`client.ts`)

- `withSpan(name, fn)` / `withSpanSync(name, fn)` start a span on the tracer named after `serviceName`, set its status to `OK` or `ERROR`, and always end it.
- `trackEvent(name, attrs)` emits a log record with `microsoft.custom_event.name`, which Application Insights shows in the `customEvents` table.
- `setSpanAttributes(attrs)` writes to the active span if there is one.

## User metadata middleware

`addUserMetadataToTelemetry` (`middleware/addUserMetadataToTelemetry.ts:62`) reads `res.locals.user` and sets `userId`, `userUuid` and, only when `authSource === 'nomis'`, `activeCaseLoadId`. An optional `getAttributes(req, res)` adds or overrides attributes. `undefined` and `''` values are dropped. The middleware always calls `next()`.

## Shutdown

`startRecording()` returns a `TelemetryHandle`:

- `forceFlush()` flushes traces and logs (bounded to 10 s), then runs `afterFlush` (bounded to 5 s).
- `shutdown()` flushes, then shuts down both providers (bounded to 5 s). It memoises one promise, so repeated SIGTERM/SIGINT handlers share it.

`settle()` (`TelemetryInitialiser.ts:198`) uses `Promise.allSettled` with a timeout, so each stage is attempted even if an earlier one failed. The total is capped at about 20 s, so telemetry shutdown cannot use up a pod's whole termination grace period. `flushTelemetry()` uses the active handle when there is one.

## Related

- [Flows: telemetry start-up and span export](../flows.md#telemetry-initialisation-and-span-export)
- [Interfaces](../interfaces.md) for the pinned peer dependencies.
