---
title: Management, discovery and functions
summary: How @Endpoint beans become routes, enablement and sensitivity (401 filter, SameOrigin), health aggregation, the endpoint list, discovery-core SPIs, auto-registration, heartbeat, functions.
order: 50
sources:
  - management
  - discovery-core
  - function-client/src/main/java/io/micronaut/function/client
  - function-web/src/main/java/io/micronaut/function/web/AnnotatedFunctionRouteBuilder.java
---

# Management, discovery and functions

## Endpoints (`management`)

### From `@Endpoint` to a route

`@Endpoint` (`management/.../endpoint/annotation/Endpoint.java`) is a meta-annotated singleton: `@Singleton`, `@ConfigurationReader(basePrefix = "endpoints")`, `@Requires(condition = EndpointEnabledCondition.class)`, `@Indexed(Endpoint.class)` and `@SameOrigin`. Its members: `id`/`value`, `prefix` (default `endpoints`), `defaultEnabled` (default true), `defaultSensitive` (default true), `defaultConfigurationId` (default `all`). Operations are methods annotated `@Read` (a GET route), `@Write` or `@Delete`, each with its own route builder; an argument annotated `@Selector` becomes a path variable.

```mermaid
flowchart LR
    ep["@Endpoint bean"] --> cond["EndpointEnabledCondition"]
    ep --> rb["Read / Write / DeleteEndpointRouteBuilder<br/>(BeanDefinitionProcessor)"]
    rb --> routes["UriRoute: base path + id + selectors"]
    routes --> router["DefaultRouter"]
    router --> filter["EndpointsFilter (401 when sensitive)"]
    filter --> origin["CorsFilter origin check (@SameOrigin)"]
```

- **Enablement**: `EndpointEnabledCondition` reads `endpoints.<id>.enabled`; if absent `endpoints.<defaultConfigurationId>.enabled` (default `endpoints.all.enabled`); if absent `defaultEnabled`.
- **Routing**: `AbstractEndpointRouteBuilder` (extends `DefaultRouteBuilder`, implements `BeanDefinitionProcessor<Endpoint>`) walks the executable methods of each endpoint bean and calls `registerRoute` for those with its supported annotation. The path is `EndpointDefaultConfiguration.getPath()` (`endpoints.all.path`, default `/`) + the endpoint id, or the hyphenated bean name if the id is not `[\w-]+`, or `EndpointConfiguration.getPath()` if that endpoint configures one; with `endpoints.all.context.path` set the path is that context path plus the path, hyphenated, otherwise the `UriNamingStrategy` resolves it, and `endpoints.all.port` exposes the routes on that port. `ReadEndpointRouteBuilder` registers a GET route and also an implicit HEAD route (flagged with `markImplicitHead`, so filters scoped to GET apply to it).
- **Sensitivity**: `EndpointSensitivityProcessor` records, per endpoint method, whether it is sensitive (resolved from the endpoint's configuration and `defaultSensitive`; the lookup order was not read). `EndpointsFilter` (`@ServerFilter` match-all with `appendContextPath = false`, order `ServerFilterPhase.SECURITY.order()`) answers `401` for a request routed to a sensitive endpoint method. It is only active `@Requires(missingBeans = EndpointSensitivityHandler.class)`: another module (such as a security integration) supplies an `EndpointSensitivityHandler` bean to take over. A handler-function route is resolved back to the endpoint method it implements.
- **Cross-origin protection (5.3.0)**: the `@SameOrigin` stereotype on `@Endpoint` makes the server answer `403` to a request with a foreign `Origin` header under the default `micronaut.server.cors.origin-check` (see [HTTP server](http-server.md)).

### Endpoints shipped

| Endpoint id | Class | Notes |
|---|---|---|
| `health` | `HealthEndpoint` | `defaultSensitive = false`. `GET /health` aggregates all `HealthIndicator` beans; with the `@Selector HealthCheckType` argument, `LIVENESS` aggregates only the indicators qualified `@Liveness` and any other value aggregates all indicators that are not liveness ones. `details-visible` (`DetailsVisibility`): `AUTHENTICATED` by default shows details only when a `Principal` is present, `ANONYMOUS` always shows them; level of detail is `STATUS` or `STATUS_DESCRIPTION_DETAILS` (`HealthLevelOfDetail`). `service-ready-indicator-enabled` defaults to true; a `StatusConfiguration` can be injected (its use was not read). |
| `beans` | `BeansEndpoint` | Bean definitions (`BeanDefinitionDataCollector`). |
| `routes` | `RoutesEndpoint` | Routes of the router (`RouteDataCollector`). |
| `env` | `EnvironmentEndpoint` | Environment/property view; `EnvironmentEndpointFilter` and `EnvironmentFilterSpecification` mask values. |
| `info` | `InfoEndpoint` | `InfoAggregator` over `InfoSource`s: `BuildInfoSource`, `GitInfoSource`, `PropertiesInfoSource`, `ConfigurationInfoSource`. |
| `loggers` | `LoggersEndpoint` | Runtime log level changes through `LoggersManager`/`ManagedLoggingSystem` (the `LoggingSystem` implementations for Logback and Log4j are in `context`). |
| `refresh` | `RefreshEndpoint` | Refreshes `@Refreshable` beans. |
| `threaddump` | `ThreadDumpEndpoint` | |
| `stop` | `ServerStopEndpoint` | `defaultEnabled = false`; `@Write(consumes = {})`; replies "Server shutdown started", then stops the application context on a new thread after 500 ms. |

Other modules contribute endpoints the same way, for example `pythonpool` from `context-python` (sensitive by default, only if `management` is present).

### Health aggregation

`DefaultHealthAggregator` (`@Singleton`, active when `HealthEndpoint` is a bean) merges indicator results: the overall status is the most severe `HealthStatus` found (`UNKNOWN` if none), and each indicator's result is nested in `details` under its name. Its `aggregateAsync` combines the indicators' `getResultAsync()` stages without a publisher, and any subclass falls back to the publisher-based methods so overrides keep working; the first failing indicator fails the aggregation. Indicators shipped: `DiskSpaceIndicator`, `DeadlockedThreadsHealthIndicator`, `JdbcIndicator`, `DiscoveryClientHealthIndicator`, `ServiceReadyHealthIndicator`, `GracefulShutdownHealthIndicator`, `ServiceHttpClientHealthIndicator` (`HealthIndicatorStages` adapts publisher and stage results).

`HealthMonitorTask` updates `CurrentHealthStatus` in the background: it exists only with an `EmbeddedServer` bean, a `micronaut.application.name`, and `micronaut.health.monitor.enabled` (default true); every `micronaut.health.monitor.interval` (default 1 m, initial delay 1 m) it collects all indicators and sets the status to the first result that is `DOWN` or non-operational, otherwise `UP`.

## Discovery SPIs (`discovery-core`)

`discovery-core` has interfaces and composites, not a registry; concrete clients (Consul, Eureka, ...) live in other repositories.

| Type | Role |
|---|---|
| `DiscoveryClient`, `AsyncDiscoveryClient` | Look up `ServiceInstance`s and service ids |
| `CompositeDiscoveryClient`, `DefaultCompositeDiscoveryClient` | `@Primary` composite over all `DiscoveryClient` beans: hyphenates the service id, concatenates the results of the clients in order, the first failing client fails the result; with one client it delegates directly |
| `ServiceInstance`, `DefaultServiceInstance`, `ServiceInstanceList`, `StaticServiceInstanceList`, `EmbeddedServerInstance` | Instances and static lists used by [client load balancing](http-client-core.md); `http-server-netty` provides `NettyEmbeddedServerInstance` and `NettyServiceDiscovery` |
| `config.ConfigurationClient`, `DefaultCompositeConfigurationClient` | Distributed configuration: `@Primary`, `@BootstrapContextCompatible` composite that merges the `PropertySource` publishers of all clients; `RetryablePropertySourceImporter` for config imports |
| `registration.AutoRegistration` | Abstract listener of `AbstractServiceInstanceEvent`: `ServiceReadyEvent` registers (if `RegistrationConfiguration.isEnabled()`), `ServiceStoppedEvent` deregisters (if `isDeregister()`), `HeartbeatEvent` calls `pulsate`; `validateApplicationName` enforces `^[a-zA-Z][\w\d-]*[a-zA-Z\d]$` |
| `io.micronaut.health.HeartbeatTask`, `HeartbeatEvent`, `CurrentHealthStatus` | With `@HeartbeatEnabled`, remembers each `ServiceInstance` from `ServiceReadyEvent` and every `micronaut.heartbeat.interval` (default 15 s, initial delay 5 s) publishes a `HeartbeatEvent` with the current health status |
| `cloud` | `ComputeInstanceMetadata`/`ComputeInstanceMetadataResolver`; only the DigitalOcean implementation is in this module |

## Functions

- `function`: function annotations and executors for serverless-style code.
- `function-web`: `AnnotatedFunctionRouteBuilder` exposes functions as HTTP routes.
- `function-client`: `@FunctionClient` with `FunctionClientAdvice`, `HttpFunctionExecutor`, `FunctionDiscoveryClient` and `LocalFunctionDefinitionProvider`.

These three modules were not re-read for this page.
