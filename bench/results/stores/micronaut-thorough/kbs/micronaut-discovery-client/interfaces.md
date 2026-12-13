---
title: Interfaces
summary: What micronaut-discovery-client publishes (Maven artifact, config import providers) and consumes (Consul, Eureka, Vault, Spring Cloud Config HTTP APIs, Micronaut core packages).
order: 15
sources:
  - gradle.properties
  - discovery-client/build.gradle
  - discovery-client/src/main/java/io/micronaut/discovery/consul/client/v1/ConsulOperations.java
  - discovery-client/src/main/java/io/micronaut/discovery/eureka/client/v2/EurekaOperations.java
  - discovery-client/src/main/java/io/micronaut/discovery/vault/config/v2/VaultConfigHttpClientV2.java
  - discovery-client/src/main/java/io/micronaut/discovery/spring/config/client/SpringCloudConfigClient.java
  - discovery-client/src/main/resources/META-INF/services/io.micronaut.context.env.PropertySourceImporter
provides:
  - kind: package
    name: "io.micronaut.discovery:micronaut-discovery-client"
    note: Maven artifact, version 5.2.0
  - kind: package
    name: "io.micronaut.discovery:micronaut-discovery-client-bom"
    note: BOM project discovery-client-bom (published coordinates assumed from standardized naming)
consumes:
  - kind: service
    name: "consul"
    note: HashiCorp Consul agent, HTTP API under /v1 (client id consul)
  - kind: service
    name: "eureka"
    note: Eureka server, REST under context path /eureka (client id eureka)
  - kind: service
    name: "vault"
    note: HashiCorp Vault at vault.client.uri, KV v1/v2
  - kind: service
    name: "spring-cloud-config-server"
    note: Spring Cloud Config Server at spring.cloud.config.uri
  - kind: package
    name: "io.micronaut:micronaut-discovery-core"
  - kind: package
    name: "io.micronaut:micronaut-http-client-core"
  - kind: package
    name: "io.micronaut:micronaut-json-core"
  - kind: package
    name: "io.micronaut.validation:micronaut-validation"
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
  - kind: package
    name: "io.micronaut:micronaut-retry"
---
# Interfaces

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.discovery:micronaut-discovery-client` | Library with `DiscoveryClient`/registration for Consul and Eureka and config clients; group `io.micronaut.discovery` | `gradle.properties`, `discovery-client/build.gradle` |
| package | `io.micronaut.discovery:micronaut-discovery-client-bom` | BOM module `discovery-client-bom` | `settings.gradle`, `discovery-client-bom/build.gradle` |
| other | `PropertySourceImporter` providers `consul`, `vault`, `springcloud` | Used via `micronaut.config.import` URIs such as `consul://host:port/path` | `discovery-client/src/main/resources/META-INF/services/io.micronaut.context.env.PropertySourceImporter` |
| other | Configuration prefixes `consul.client`, `eureka.client`, `vault.client`, `spring.cloud.config` | Application-facing settings | `ConsulConfiguration.java:53`, `EurekaConfiguration.java:53`, `VaultClientConfiguration.java:38`, `SpringCloudClientConfiguration.java:43` |
| other | Java API `ConsulOperations`, `ConsulClient`, `EurekaClient`, `EurekaOperations` | Injectable reactive clients | `consul/client/v1/`, `eureka/client/v2/` |

The library exposes no HTTP endpoints, topics or CLI commands.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `consul` | `PUT /v1/agent/service/register`, `PUT /v1/agent/service/deregister/{service}`, `PUT /v1/agent/check/pass/{checkId}` (also warn/fail), `GET /v1/health/service/{service}`, `GET /v1/kv/{key}`, `GET /v1/catalog/services`, `GET /v1/agent/self`, `GET /v1/status/leader` | `ConsulOperations.java`, `AbstractConsulClient.java:42` |
| service | `eureka` | `POST /eureka/apps/{appId}`, `DELETE /eureka/apps/{appId}/{instanceId}`, `GET /eureka/apps`, `GET /eureka/vips/{vipAddress}`, `PUT /eureka/apps/{appId}/{instanceId}` | `EurekaOperations.java`, `AbstractEurekaClient.java:55` |
| service | `vault` | `GET /v1/{backend}/{vaultKey}` (KV v1), `GET /v1/{backend}/data/{vaultKey}` (KV v2), header `X-Vault-Token` | `VaultConfigHttpClientV1.java:54`, `VaultConfigHttpClientV2.java:53` |
| service | `spring-cloud-config-server` | `GET /{applicationName}{/profiles}{/label}`; default `http://localhost:8888` | `SpringCloudConfigClient.java:50`, `SpringCloudClientConfiguration.java:51` |
| datastore | Consul KV store | Config under `config/` by default, watched with blocking queries | `WatchFactory.java`, `BlockedQueriesConsulClient.java:52` |
| package | `io.micronaut:micronaut-discovery-core` | `api` dependency | `discovery-client/build.gradle` |
| package | `io.micronaut:micronaut-http-client-core` | `api` dependency | `discovery-client/build.gradle` |
| package | `io.micronaut:micronaut-json-core` | `api` dependency | `discovery-client/build.gradle` |
| package | `io.micronaut.validation:micronaut-validation` | `api` dependency | `discovery-client/build.gradle` |
| package | `io.micronaut.reactor:micronaut-reactor` | `implementation` | `discovery-client/build.gradle` |
| package | `io.micronaut:micronaut-retry` | `implementation` | `discovery-client/build.gradle` |
| package | `io.micronaut:micronaut-management` | `compileOnly`, optional health indicators | `discovery-client/build.gradle` |
| other | Required configuration | `consul.client.host/port/acl-token`, `eureka.client.*`, `vault.client.uri`, `vault.client.token` style secrets, `spring.cloud.config.uri`, `micronaut.application.name` (names only) | `*Configuration.java` classes |

Maven coordinates of the Micronaut dependencies are inferred from the version-catalog aliases (`mn.micronaut.discovery.core` etc.); the exact artifact ids were not verified in a catalog file.
