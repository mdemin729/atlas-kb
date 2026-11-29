---
title: Runtime flows
summary: Sequence diagrams for the main runtime scenarios, covering a system-token API call through RestClient and AuthenticationClient, token verification, sending an audit event to SQS, health aggregation and telemetry start-up and shutdown.
order: 100
sources:
  - packages/rest-client/src/main/RestClient.ts
  - packages/auth-clients/src/main/AuthenticationClient.ts
  - packages/auth-clients/src/main/VerificationClient.ts
  - packages/auth-clients/src/main/tokenStores/RedisTokenStore.ts
  - packages/audit-client/src/main/AuditService.ts
  - packages/audit-client/src/main/AuditClient.ts
  - packages/monitoring/src/main/MonitoringMiddleware.ts
  - packages/monitoring/src/main/HealthCheck.ts
  - packages/monitoring/src/main/components/EndpointHealthComponent.ts
  - packages/azure-telemetry/src/main/TelemetryInitialiser.ts
  - packages/azure-telemetry/src/main/FilteringSpanProcessor.ts
  - packages/npm-script-allowlist/src/main/runner.ts
---

# Runtime flows

Every flow below runs inside a **consuming service** that has installed the relevant package. This repository supplies the code; URLs and credentials come from the service's configuration.

## Authenticated API call with a system token

A service subclass of `RestClient`, constructed with an `AuthenticationClient`, calls a downstream API as the system on behalf of a user.

```mermaid
sequenceDiagram
  participant svc as Service code
  participant api as ApiClient extends RestClient
  participant auth as AuthenticationClient
  participant store as RedisTokenStore
  participant redis as Redis
  participant hauth as HMPPS Auth
  participant down as Downstream API
  svc->>api: get with path and asSystem(username)
  api->>auth: getToken(username)
  auth->>store: getToken(username)
  store->>redis: GET systemToken:username
  alt token cached
    redis-->>store: token
    store-->>auth: token
  else not cached
    redis-->>store: null
    auth->>hauth: POST /oauth/token with Basic client credentials
    hauth-->>auth: access_token and expires_in
    auth->>store: setToken(username, token, expires_in minus 60)
    store->>redis: SET systemToken:username EX ttl
  end
  auth-->>api: token
  api->>down: GET url+path with Bearer token, keepalive agent, retries 2
  alt success
    down-->>api: 2xx body
    api-->>svc: response body
  else failure
    down-->>api: error
    api->>api: sanitiseError then errorHandler
    api-->>svc: throws SanitisedError by default
  end
```

1. `asSystem(username)` produces `{ tokenType: SYSTEM_TOKEN, user: { username } }`. `RestClient.resolveToken` then delegates to the injected `authenticationClient`.
2. `AuthenticationClient` itself extends `RestClient`, so the token request uses the same agent, retry and error-sanitising code. POSTs are not retried by default.
3. With `asUser(token)` the flow skips steps 2–3 and forwards the user's JWT unchanged.

## Verifying a user token

```mermaid
sequenceDiagram
  participant mw as Service auth middleware
  participant vc as VerificationClient
  participant tv as HMPPS Token Verification API
  mw->>vc: verifyToken(req)
  alt verification disabled
    vc-->>mw: true
  else req.verified already true
    vc-->>mw: true
  else
    vc->>tv: POST /token/verify with Bearer user token
    alt active true
      tv-->>vc: active true
      vc->>vc: set req.verified true
      vc-->>mw: true
    else inactive or call failed
      tv-->>vc: active false or error
      vc-->>mw: false
    end
  end
```

The custom `errorHandler` in `VerificationClient.ts:64` turns any HTTP or network failure into `{ active: false }`, so the result is "not verified" and no exception is thrown.

## Sending an audit event

```mermaid
sequenceDiagram
  participant route as Route handler
  participant asvc as AuditService
  participant ac as AuditClient
  participant sqs as AWS SQS audit queue
  route->>asvc: logPageView(PRISONER_PROFILE, details)
  asvc->>ac: sendMessage with what PAGE_VIEW_PRISONER_PROFILE
  alt auditing disabled
    ac-->>asvc: null
  else enabled
    ac->>ac: drop activityId if it looks like a signed session id
    ac->>ac: build SqsMessage with service and when
    ac->>sqs: SendMessageCommand with JSON body
    alt sent
      sqs-->>ac: MessageId
      ac-->>asvc: SendMessageCommandOutput
    else error
      sqs-->>ac: error
      ac-->>asvc: log if logOnError, throw if throwOnError
    end
  end
  asvc-->>route: resolved
```

The HMPPS Audit API, which consumes the queue, is outside this repository. The SQS client is created once per `AuditClient`. When env-proxy mode is on and the queue URL is not excluded by `NO_PROXY`, it gets an `HttpsProxyAgent`.

## Health endpoint aggregation

```mermaid
sequenceDiagram
  participant probe as Kubernetes or caller
  participant mm as MonitoringMiddleware.health
  participant hc as HealthCheck
  participant ehc as EndpointHealthComponent
  participant dep as Downstream API health path
  probe->>mm: GET /health
  mm->>hc: check()
  hc->>hc: filter components by isEnabled
  par each enabled component
    hc->>ehc: health()
    ehc->>dep: GET healthPath raw, timeout 1500/2000 ms
    alt 2xx
      dep-->>ehc: 2xx
      ehc-->>hc: name, status UP
    else retryable error, up to 2 retries
      dep-->>ehc: 5xx or network error
      ehc-->>hc: name, status DOWN, details with attempts
    end
  end
  hc-->>mm: status DOWN if any DOWN, else UP, plus components
  mm-->>probe: 200 or 500 JSON with build, version and uptime
```

A component that **throws** instead of returning a result rejects `Promise.all`. `health` passes the error to Express `next()`, so the service's error handler deals with it and the response is not a 500 health body.

## Telemetry initialisation and span export

```mermaid
sequenceDiagram
  participant entry as Service entry point
  participant ti as initialiseTelemetry builder
  participant otel as OpenTelemetry globals
  participant fsp as FilteringSpanProcessor
  participant csp as CompositeSpanProcessor
  participant az as Azure Monitor exporters
  entry->>ti: initialiseTelemetry(config)
  entry->>ti: addFilter, addModifier, startRecording
  ti->>otel: set tracer provider, context manager, propagator, logger provider
  ti->>otel: registerInstrumentations bunyan http express
  Note over entry,otel: express and http must be imported after this point
  otel->>fsp: onEnding(span)
  fsp->>fsp: run modifiers such as route renaming and obfuscation
  otel->>fsp: onEnd(span)
  alt any filter returns false
    fsp->>fsp: drop span
  else kept
    fsp->>csp: onEnd(span)
    csp->>az: BatchSpanProcessor export
  end
  entry->>ti: SIGTERM then flushTelemetry or handle.shutdown
  ti->>az: forceFlush within 10 s, afterFlush within 5 s, shutdown within 5 s
```

If there is no `connectionString`, `debug` is false and no `withProvider` options are set, `startRecording()` logs a message and returns `undefined`. Nothing is instrumented in that case.

## Allowlisted install (`npm run setup`)

```mermaid
sequenceDiagram
  participant dev as Developer or CI
  participant npm as npm ci with ignore-scripts
  participant run as hmpps-npm-script-run-allowlist
  participant reg as npm registry
  dev->>npm: npm run setup
  npm-->>dev: installed, no lifecycle scripts run
  dev->>run: second half of setup script
  run->>run: verifyEnvironment for .npmrc, Dockerfile and .dockerignore
  run->>run: read package-lock.json and .allowed-scripts.mjs
  alt missing or stale entries
    run->>reg: npm show name@version --json in batches of 10
    run-->>dev: print ACTION REQUIRED and exit 1
  else all configured
    run->>run: run preinstall install prepare postinstall for ALLOW packages
    run->>run: run local lifecycle scripts
    run-->>dev: FIN
  end
```
