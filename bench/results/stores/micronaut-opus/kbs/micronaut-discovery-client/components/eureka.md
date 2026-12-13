---
title: Eureka
summary: Netflix Eureka integration - the REST client under /eureka, instance-info registration, heartbeat and status updates, service lookup, and the health indicator.
order: 40
sources:
  - discovery-client/src/main/java/io/micronaut/discovery/eureka/EurekaConfiguration.java
  - discovery-client/src/main/java/io/micronaut/discovery/eureka/client/v2/EurekaOperations.java
  - discovery-client/src/main/java/io/micronaut/discovery/eureka/client/v2/AbstractEurekaClient.java
  - discovery-client/src/main/java/io/micronaut/discovery/eureka/registration/EurekaAutoRegistration.java
  - discovery-client/src/main/java/io/micronaut/discovery/eureka/condition/RequiresEurekaCondition.java
  - discovery-client/src/main/java/io/micronaut/discovery/eureka/health/EurekaHealthIndicator.java
---

# Eureka

The `io.micronaut.discovery.eureka` packages register a Micronaut application with a Netflix Eureka server and resolve other services through it. Eureka support is discovery/registration only; there is no Eureka configuration loading.

## Activation and configuration

Eureka beans use `@RequiresEureka`, backed by `RequiresEurekaCondition` (`discovery-client/src/main/java/io/micronaut/discovery/eureka/condition/RequiresEurekaCondition.java`): properties under `eureka.client` must exist, and at least one of `eureka.client.discovery.enabled` / `eureka.client.registration.enabled` must be true (both default to true).

`EurekaConfiguration` (`discovery-client/src/main/java/io/micronaut/discovery/eureka/EurekaConfiguration.java`) extends `DiscoveryClientConfiguration`.

| Property | Default | Meaning |
|---|---|---|
| `eureka.client.host` / `port` | `localhost` / `8761` | Eureka server address |
| `eureka.client.default-zone`, `zones` | empty | Explicit server URLs (multi-zone) |
| `eureka.client.context-path` | `/eureka` | Base path of the REST API (`CONTEXT_PATH_PLACEHOLDER`) |
| `eureka.client.should-use-dns` | `false` | Experimental DNS TXT lookup of servers |
| `eureka.client.discovery.use-secure-port` | `false` | When false, instance `securePort` is forced to `-1` |
| `eureka.client.registration.appname`, `hostname`, `port`, `ip-addr`, `instance-id`, `prefer-ip-address` | derived | Instance identity (see below) |
| `eureka.client.registration.lease-info.*` | 30s renewal / 90s duration | `LeaseInfo` builder (`LeaseInfo.DEFAULT_*`) |
| `eureka.client.registration.retry-count` / `retry-delay` | `10` / `3s` | Retry for register/deregister |

`EurekaRegistrationConfiguration` requires `micronaut.application.name` and the `EmbeddedServer`. It derives defaults: `appname` ← application name, `hostname` ← embedded server host, `ip-addr` ← lookup of hostname, `port` ← server port. Unless an explicit `instance-id` is given (or `prefer-ip-address` is true), the instance id is `{host-or-ip}:{appName}:{port}`. An optional `DataCenterInfo` bean (e.g. `AmazonInfo`) is attached to the `InstanceInfo`.

## HTTP client

`AbstractEurekaClient` is `@Client(id = "eureka", path = "${eureka.client.context-path:/eureka}")` and implements `EurekaClient` (`EurekaOperations` + Micronaut `DiscoveryClient`). It enables Jackson root wrapping (`WRAP_ROOT_VALUE`, `UNWRAP_ROOT_VALUE`, `ACCEPT_SINGLE_VALUE_AS_ARRAY`) via `@JacksonFeatures`, matching Eureka's JSON envelope, and is `@Validated`.

| Method | HTTP call (default context path) |
|---|---|
| `register(appId, InstanceInfo)` | `POST /eureka/apps/{appId}` |
| `deregister(appId, instanceId)` | `DELETE /eureka/apps/{appId}/{instanceId}` |
| `getApplicationInfo(appId)` | `GET /eureka/apps/{appId}` |
| `getInstanceInfo(appId, instanceId)` | `GET /eureka/apps/{appId}/{instanceId}` |
| `getApplicationInfos()` / `getServiceIds()` | `GET /eureka/apps` |
| `getApplicationVips(vip)` | `GET /eureka/vips/{vipAddress}` |
| `heartbeat(appId, instanceId)` | `PUT /eureka/apps/{appId}/{instanceId}` |
| `updateStatus(appId, instanceId, status)` | `PUT /eureka/apps/{appId}/{instanceId}/status?value={status}` |
| `updateMetadata(appId, instanceId, key, value)` | `PUT /eureka/apps/{appId}/{instanceId}/metadata?{key}={value}` |

Models: `InstanceInfo`, `ApplicationInfo`, `LeaseInfo`, `DataCenterInfo`, `AmazonInfo`, `MyDataCenterInfo`, `DataCenterTypeInfoResolver` in `eureka/client/v2`. (`AmazonInfo`, `DataCenterInfo` and `LeaseInfo` are excluded from Spotless formatting in `discovery-client/build.gradle`, suggesting they derive from Netflix code.)

## Service discovery

`getInstances(serviceId)` hyphenates the id, calls `GET /apps/{appId}`, wraps each `InstanceInfo` in `EurekaServiceInstance`, and translates **404 into an empty list**. Server addresses for the client itself come from `EurekaServiceInstanceList` (a `DiscoveryServerInstanceList`, service id `eureka`).

## Auto registration

`EurekaAutoRegistration` (`discovery-client/src/main/java/io/micronaut/discovery/eureka/registration/EurekaAutoRegistration.java`) requires an `EurekaClient`, an `EmbeddedServer` and `micronaut.application.name`.

- **register:** sets the instance id from `ServiceInstanceIdGenerator` unless explicit, copies instance metadata into `InstanceInfo.metadata`, calls the `customizeInstanceInfo(InstanceInfo)` hook (no-op; override in a subclass), validates the app name, and `POST`s the instance.
- **pulsate:** when heartbeat is enabled and registered: on `UP` sends `PUT /apps/{app}/{id}`; a **404 triggers re-registration**. Whenever the health status changes from the last reported value, sends `updateStatus` with `UP` or `DOWN` (`translateState`).
- **deregister:** `DELETE /apps/{app}/{id}`, via `performDeregistration`.

## Health indicator

`EurekaHealthIndicator` (requires `micronaut-management`) calls `getServiceIds()` and reports `eureka` `UP` with detail `available-services`, or `DOWN` with the exception.
