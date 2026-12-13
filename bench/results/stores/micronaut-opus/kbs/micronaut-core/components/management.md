---
title: Management endpoints (management)
summary: How @Endpoint beans become HTTP routes, the built-in endpoints (health, info, beans, env, loggers, routes, refresh, stop, threaddump), sensitivity and same-origin rules, and the provided health indicators.
order: 70
sources:
  - management/build.gradle.kts
  - management/src/main/java/io/micronaut/management/endpoint/annotation/Endpoint.java
  - management/src/main/java/io/micronaut/management/endpoint/EndpointsFilter.java
  - management/src/main/java/io/micronaut/management/endpoint/EndpointDefaultConfiguration.java
  - management/src/main/java/io/micronaut/management/endpoint/processors
  - management/src/main/java/io/micronaut/management/endpoint/health/HealthEndpoint.java
  - http/src/main/java/io/micronaut/http/annotation/SameOrigin.java
---

# Management endpoints (management)

`micronaut-management` adds operational HTTP endpoints to an application that has an HTTP server. It depends on `router` and `discovery-core` (`management/build.gradle.kts`). It integrates optionally with `micronaut-jdbc`, Logback/Log4j, `http-client-core` and Jackson, all declared as `compileOnly`.

## How an endpoint becomes a route

```mermaid
flowchart LR
  bean["Class annotated @Endpoint(id)"]
  cond["EndpointEnabledCondition<br/>endpoints.ID.enabled"]
  rb["Read / Write / DeleteEndpointRouteBuilder<br/>(BeanDefinitionProcessor of Endpoint)"]
  route["GET / POST / DELETE route at<br/>endpoints.all.path + ID + selectors"]
  filter["EndpointsFilter<br/>401 when sensitive"]
  so["@SameOrigin check<br/>403 for other origins"]

  bean --> cond --> rb --> route
  route --> filter
  route --> so
```

- `@Endpoint` (`management/.../annotation/Endpoint.java:44-108`) is a `@Singleton` stereotype. Its key members:
  - It is a `@ConfigurationReader` with base prefix `endpoints`, so `endpoints.<id>.*` configures it.
  - It is conditional on `EndpointEnabledCondition`.
  - It is `@Indexed` for fast lookup.
  - Since 5.3.0 it carries `@SameOrigin`.
- Defaults: `defaultEnabled = true`, `defaultSensitive = true`. Settings fall back to `endpoints.all.*`.
- `AbstractEndpointRouteBuilder` and its subclasses `ReadEndpointRouteBuilder`, `WriteEndpointRouteBuilder` and `DeleteEndpointRouteBuilder` (`management/.../endpoint/processors/`) register a route for every `@Read`, `@Write` or `@Delete` method. `@Selector` parameters become path segments. `@Write(consumes = ...)` controls the accepted content types.
- The base path is `endpoints.all.path`, default `/` (`EndpointDefaultConfiguration.java:56`). There is also an optional `endpoints.all.context.path`.

## Security model

- **Sensitivity.** When no `EndpointSensitivityHandler` bean exists (Micronaut Security provides one), `EndpointsFilter` answers **401** to any request routed to a sensitive endpoint method (`EndpointsFilter.java:45-85`). Set `endpoints.<id>.sensitive=false` to expose an endpoint.
- **Same origin (5.3.0).** `@SameOrigin` (`http/src/main/java/io/micronaut/http/annotation/SameOrigin.java`) makes the server answer **403** when the request carries an `Origin` header that names neither the request's own host and port nor an origin allowed by CORS. GET and HEAD are not checked, because browsers send no `Origin` header on navigations, so those routes must not change state. The check is off when `micronaut.server.cors.origin-check` is `none`.

## Built-in endpoints

| Id | Class | Methods | Default enabled / sensitive |
|---|---|---|---|
| `health` | `HealthEndpoint` | `GET /health`, `GET /health/{liveness or readiness}` | enabled; sensitivity from `HealthEndpoint.DEFAULT_SENSITIVE` |
| `info` | `InfoEndpoint` | `GET /info` | defaults |
| `beans` | `BeansEndpoint` | `GET /beans` | defaults |
| `env` | `EnvironmentEndpoint` | `GET /env`, `GET /env/{propertySourceName}` | **disabled** by default |
| `loggers` | `LoggersEndpoint` | `GET /loggers`, `GET /loggers/{name}`, `POST /loggers/{name}` | from `LoggersEndpoint` constants; the write is `@Sensitive(property = "write-sensitive")` |
| `routes` | `RoutesEndpoint` | `GET /routes` | defaults |
| `refresh` | `RefreshEndpoint` | `POST /refresh` (optional `force`) | defaults |
| `stop` | `ServerStopEndpoint` | `POST /stop` | **disabled** by default |
| `threaddump` | `ThreadDumpEndpoint` | `GET /threaddump` | defaults |

Two more endpoints live in other modules of this repository:

- `pythonpool` (`context-python`, `PythonPoolEndpoint`) reports GraalPy pool statistics. It is enabled and sensitive.
- `dev` (`dev`, `DevEndpoint`) is present only in dev mode. It serves `GET /dev` and `POST /dev/reload`. See [Dev mode](dev-mode.md).

## Health indicators

`HealthEndpoint` aggregates `HealthIndicator` beans. It keeps separate sets for liveness and readiness (`HealthEndpoint.java:121-131`). The level of detail depends on the authenticated `Principal`.

| Indicator | Package |
|---|---|
| `DiskSpaceIndicator` | `health.indicator.diskspace` |
| `JdbcIndicator` (needs `micronaut-jdbc` DataSources) | `health.indicator.jdbc` |
| `DiscoveryClientHealthIndicator` | `health.indicator.discovery` |
| `ServiceHttpClientHealthIndicator` | `health.indicator.client` |
| `ServiceReadyHealthIndicator` | `health.indicator.service` |
| `DeadlockedThreadsHealthIndicator` | `health.indicator.threads` |
| `GracefulShutdownHealthIndicator` | `health.indicator` |

The guide also describes a health monitor task and health logging (section `healthMonitoringTask` in `src/main/docs/guide/toc.yml`).
