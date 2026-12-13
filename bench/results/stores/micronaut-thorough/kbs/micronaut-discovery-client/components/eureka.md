---
title: Eureka integration
summary: Eureka v2 REST client, instance registration with heartbeats, discovery and health indicator under io.micronaut.discovery.eureka.
order: 30
sources:
  - discovery-client/src/main/java/io/micronaut/discovery/eureka/client/v2/EurekaOperations.java
  - discovery-client/src/main/java/io/micronaut/discovery/eureka/client/v2/AbstractEurekaClient.java
  - discovery-client/src/main/java/io/micronaut/discovery/eureka/EurekaConfiguration.java
  - discovery-client/src/main/java/io/micronaut/discovery/eureka/registration/EurekaAutoRegistration.java
---
# Eureka integration

Package `io.micronaut.discovery.eureka`, active when `eureka.client.*` properties exist (`RequiresEureka`/`RequiresEurekaCondition`).

## Client

`AbstractEurekaClient` is `@Client(id = "eureka", path = "${eureka.client.context-path:/eureka}")` and uses Jackson with `WRAP_ROOT_VALUE`/`UNWRAP_ROOT_VALUE` because Eureka wraps JSON in root elements. `getInstances(serviceId)` hyphenates the id, maps `InstanceInfo` to `EurekaServiceInstance`, and turns HTTP 404 into an empty list. `eureka.client.discovery.use-secure-port` controls whether the secure port is retained.

`EurekaOperations` endpoints (relative to the context path):

| Method | Path | Purpose |
|---|---|---|
| POST | `/apps/{appId}` | register instance |
| DELETE | `/apps/{appId}/{instanceId}` | deregister |
| GET | `/apps/{appId}`, `/apps/{appId}/{instanceId}`, `/apps`, `/vips/{vipAddress}` | query |
| PUT | `/apps/{appId}/{instanceId}` | heartbeat |
| PUT | `/apps/{appId}/{instanceId}/status?value=` | change status |
| PUT | `/apps/{appId}/{instanceId}/metadata?key=value` | update metadata |

## Registration

`EurekaAutoRegistration` requires an `EmbeddedServer` and `micronaut.application.name`. It extends `DiscoveryServiceAutoRegistration`; settings under `eureka.client.registration.*` (retry-count default 10, retry-delay 3s). `InstanceInfo`, `DataCenterInfo`, `AmazonInfo`, `LeaseInfo` model the Eureka payloads (excluded from spotless). `EurekaHealthIndicator` needs management on the classpath.
