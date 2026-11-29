---
title: monitoring (@ministryofjustice/hmpps-monitoring)
summary: Express handlers for /health, /info and /ping, the HealthComponent contract, EndpointHealthComponent for probing downstream APIs, and the hmpps-monitoring migration script.
order: 70
sources:
  - packages/monitoring/package.json
  - packages/monitoring/src/main/index.ts
  - packages/monitoring/src/main/MonitoringMiddleware.ts
  - packages/monitoring/src/main/HealthCheck.ts
  - packages/monitoring/src/main/DeploymentInfo.ts
  - packages/monitoring/src/main/components/EndpointHealthComponent.ts
  - packages/monitoring/src/main/types/MonitoringOptions.ts
  - packages/monitoring/src/main/types/DeploymentInfoType.ts
  - packages/monitoring/src/main/types/HealthComponent.ts
  - packages/monitoring/src/main/types/EndpointHealthComponentOptions.ts
  - packages/monitoring/bin/migrate.sh
---

# monitoring (@ministryofjustice/hmpps-monitoring)

`@ministryofjustice/hmpps-monitoring` (version `2.2.0`) provides the standard HMPPS operational endpoints for an Express application. It reports overall health, aggregated from pluggable components, plus build/deployment information. It depends at runtime on `@ministryofjustice/hmpps-rest-client` `^2.1.0` and has `agentkeepalive` `4.x` as a peer dependency.

The library supplies **handlers only**. The consuming application mounts them on its own router, conventionally at `/health`, `/info` and `/ping`.

## Public surface

From `packages/monitoring/src/main/index.ts`:

| Export | Purpose |
|---|---|
| `monitoringMiddleware(options: MonitoringOptions)` | Returns a `MonitoringMiddleware` with `health`, `info` and `ping` handlers |
| `endpointHealthComponent(logger, name, options)` | Returns an `EndpointHealthComponent` that probes `${url}${healthPath}` |
| `HealthComponent`, `ComponentHealthResult` | Types for writing custom components, e.g. a Redis check |
| `EndpointHealthComponentOptions` | `url`, `healthPath`, `enabled?`, `timeout?`, `retries?`, `agentConfig?` |

`MonitoringOptions` is `{ applicationInfo: ApplicationInfo, healthComponents?: HealthComponent[] }`. `ApplicationInfo` has `buildNumber`, `applicationName`, `productId`, `branchName`, `gitRef` and optional `additionalFields`.

## Endpoint behaviour

| Handler | Response |
|---|---|
| `health` | Runs `HealthCheck.check()` and merges in the short deployment info. **HTTP 200** if the status is `UP`, **500** if any enabled component is `DOWN`. Body: `{ status, components?, build: { buildNumber, gitRef }, version, uptime }` |
| `info` | `{ git: { branch }, build: { artifact, version, name }, productId, uptime, ...additionalFields }` |
| `ping` | `{ status: 'UP' }`, always |

`HealthCheck.check()` (`HealthCheck.ts:8`) ignores components whose `isEnabled()` is false and runs the rest in parallel. It returns `components` keyed by component name, with the `name` field removed from each value. With no enabled components the result is just `{ status: 'UP' }`. `ComponentHealthResult.details` is shown to unauthenticated callers, and the type's documentation warns against putting sensitive data in it.

## EndpointHealthComponent

`EndpointHealthComponent` (`components/EndpointHealthComponent.ts:40`) wraps a private `RestClient` named `${name} health` that uses a no-op logger, so retries do not produce rest-client warnings. The defaults are:

| Option | Default |
|---|---|
| `timeout` | `{ response: 1500, deadline: 2000 }` ms. A number sets both values |
| `retries` | `2` |
| `enabled` | `true` |

`health()` sends `GET healthPath` with `raw: true`, so it can read the HTTP status, and with no auth.

- A custom `retryHandler` counts attempts and retries on the same error codes and status codes as rest-client (see [rest-client](rest-client.md#retry-policy)). It logs each attempt at `info`.
- A custom `errorHandler` converts the `SanitisedError` into a `DOWN` result. For an HTTP error, `details` holds `{ status, message, attempts }`. For a network error, `details` holds `{ code, error: errno, message, attempts }`.
- A response with status 2xx is reported as `UP`, and any other completed response as `DOWN`.

Typical wiring builds one component per entry in the service's `config.apis` (see `bin/migrate.sh`):

```ts
monitoringMiddleware({
  applicationInfo,
  healthComponents: Object.entries(config.apis).map(([name, options]) => endpointHealthComponent(logger, name, options)),
})
```

## Migration CLI: `hmpps-monitoring`

The package's `bin` entry `hmpps-monitoring` runs `bin/migrate.sh`, a one-off script for projects based on the HMPPS TypeScript template. It:

- deletes the old `server/data/healthCheck*.ts` and `server/services/healthCheck*.ts` files
- makes `productId` mandatory in `server/applicationInfo.ts`
- rewrites `integration_tests/e2e/health.cy.ts` (`retries: 2` becomes `attempts: 3`)
- writes a new `server/middleware/setUpHealthChecks.ts`
- runs `npm install @ministryofjustice/hmpps-monitoring`

It uses `sed -i ''`, the BSD/macOS form, so it is likely to fail on GNU sed.

## Related

- [Flows: health check](../flows.md#health-endpoint-aggregation)
