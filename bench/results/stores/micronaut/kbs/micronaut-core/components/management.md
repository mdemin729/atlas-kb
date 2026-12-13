---
title: Management endpoints and health
summary: The management module's built-in HTTP endpoints (health, info, env, beans, routes, loggers, refresh, threaddump, stop), health indicators and the @Endpoint annotation model.
order: 60
sources:
  - management/src/main/java/io/micronaut/management/endpoint/health/HealthEndpoint.java
  - management/src/main/java/io/micronaut/management/endpoint/annotation/Endpoint.java
  - management/src/main/java/io/micronaut/management/endpoint/EndpointConfiguration.java
  - context-python/src/main/java/io/micronaut/context/python/PythonPoolEndpoint.java
---

# Management endpoints and health

The `management` module defines `@Endpoint` plus the operation annotations `@Read`, `@Write`, `@Delete`, `@Selector`, `@Sensitive` (`management/.../endpoint/annotation/`). Route builders (`ReadEndpointRouteBuilder`, `WriteEndpointRouteBuilder`, `DeleteEndpointRouteBuilder`) turn them into HTTP routes. Configuration prefix is `endpoints` (`EndpointConfiguration.PREFIX`), with defaults under `endpoints.all`; each endpoint is toggled by `endpoints.<id>.enabled` / `.sensitive`. The URL path prefix is not determined from the files read.

## Built-in endpoints

| Id | Class | Notes |
|---|---|---|
| `health` | `HealthEndpoint` | Aggregates `HealthIndicator`s; detail level via `HealthLevelOfDetail`/`DetailsVisibility` |
| `info` | `InfoEndpoint` | Aggregates `InfoSource`s |
| `env` | `EnvironmentEndpoint` | Filtered view of the environment (`EnvironmentEndpointFilter`) |
| `beans` | `BeansEndpoint` | Lists bean definitions |
| `routes` | `RoutesEndpoint` | Lists routes |
| `loggers` | `LoggersEndpoint` | Read/change log levels through `ManagedLoggingSystem` |
| `refresh` | `RefreshEndpoint` | Refreshes configuration |
| `threaddump` | `ThreadDumpEndpoint` | Thread info |
| `stop` | `ServerStopEndpoint` | `defaultEnabled = false` |
| `pythonpool` | `PythonPoolEndpoint` (in `context-python`) | Python pool statistics; sensitive by default |

## Health indicators

`diskSpace` (`DiskSpaceIndicator`), `jdbc` (`JdbcIndicator`), `deadlockedThreads`, `gracefulShutdown`, `service` (`ServiceReadyHealthIndicator`) and a discovery-client indicator configured by `endpoints.health.discovery-client`. They live under `management/src/main/java/io/micronaut/management/health/indicator/`.
