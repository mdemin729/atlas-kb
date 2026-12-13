---
title: Interfaces
summary: Everything crossing the repository boundary - the published Maven artifacts and config-import URI schemes, and the Consul, Eureka, Vault and Spring Cloud Config HTTP endpoints, packages and configuration it consumes.
order: 15
sources:
  - gradle.properties
  - discovery-client/build.gradle
  - discovery-client-bom/build.gradle
  - discovery-client/src/main/resources/META-INF/services/io.micronaut.context.env.PropertySourceImporter
  - discovery-client/src/main/java/io/micronaut/discovery/consul/client/v1/ConsulOperations.java
  - discovery-client/src/main/java/io/micronaut/discovery/consul/client/v1/blockingqueries/BlockedQueriesConsulClient.java
  - discovery-client/src/main/java/io/micronaut/discovery/eureka/client/v2/EurekaOperations.java
  - discovery-client/src/main/java/io/micronaut/discovery/eureka/client/v2/AbstractEurekaClient.java
  - discovery-client/src/main/java/io/micronaut/discovery/vault/config/v1/VaultConfigHttpClientV1.java
  - discovery-client/src/main/java/io/micronaut/discovery/vault/config/v2/VaultConfigHttpClientV2.java
  - discovery-client/src/main/java/io/micronaut/discovery/spring/config/client/SpringCloudConfigClient.java
provides:
  - kind: package
    name: "io.micronaut.discovery:micronaut-discovery-client"
    note: The library - Consul/Eureka discovery and registration, Consul/Vault/Spring Cloud distributed config
  - kind: package
    name: "io.micronaut.discovery:micronaut-discovery-client-bom"
    note: BOM aligning the module version
  - kind: other
    name: "consul://"
    note: micronaut.config.import scheme handled by ConsulPropertySourceImporter
  - kind: other
    name: "vault://"
    note: micronaut.config.import scheme handled by VaultPropertySourceImporter
  - kind: other
    name: "springcloud://"
    note: micronaut.config.import scheme handled by SpringCloudPropertySourceImporter
consumes:
  - kind: package
    name: "io.micronaut:micronaut-discovery-core"
  - kind: package
    name: "io.micronaut:micronaut-json-core"
  - kind: package
    name: "io.micronaut:micronaut-http-client-core"
  - kind: package
    name: "io.micronaut.validation:micronaut-validation"
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
  - kind: package
    name: "io.micronaut:micronaut-retry"
  - kind: package
    name: "io.micronaut:micronaut-jackson-databind"
    note: compileOnly; needed at run time for Eureka JSON root wrapping
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jackson"
    note: compileOnly; alternative serializer chosen by the application
  - kind: package
    name: "io.micronaut:micronaut-management"
    note: compileOnly; enables Consul/Eureka health indicators when present
  - kind: service
    name: "consul"
    note: Consul agent HTTP API, client id consul, default localhost:8500
  - kind: service
    name: "eureka"
    note: Eureka server, client id eureka, default localhost:8761 path /eureka
  - kind: service
    name: "vault"
    note: HashiCorp Vault at vault.client.uri, default port 8200
  - kind: service
    name: "springcloudconfig"
    note: Spring Cloud Config Server at spring.cloud.config.uri, default localhost:8888
  - kind: http-endpoint
    name: "PUT /v1/kv/{key}"
  - kind: http-endpoint
    name: "GET /v1/kv/{key}"
    note: recurse, dc, raw, separator; also blocking query with index and wait
  - kind: http-endpoint
    name: "PUT /v1/agent/check/pass/{checkId}"
  - kind: http-endpoint
    name: "PUT /v1/agent/check/warn/{checkId}"
  - kind: http-endpoint
    name: "PUT /v1/agent/check/fail/{checkId}"
  - kind: http-endpoint
    name: "GET /v1/status/leader"
  - kind: http-endpoint
    name: "PUT /v1/catalog/register"
  - kind: http-endpoint
    name: "PUT /v1/catalog/deregister"
  - kind: http-endpoint
    name: "PUT /v1/agent/service/register"
  - kind: http-endpoint
    name: "PUT /v1/agent/service/deregister/{service}"
  - kind: http-endpoint
    name: "GET /v1/agent/services"
  - kind: http-endpoint
    name: "GET /v1/agent/members"
  - kind: http-endpoint
    name: "GET /v1/agent/self"
  - kind: http-endpoint
    name: "GET /v1/health/service/{service}"
  - kind: http-endpoint
    name: "GET /v1/catalog/nodes"
  - kind: http-endpoint
    name: "GET /v1/catalog/services"
  - kind: http-endpoint
    name: "POST /eureka/apps/{appId}"
  - kind: http-endpoint
    name: "DELETE /eureka/apps/{appId}/{instanceId}"
  - kind: http-endpoint
    name: "GET /eureka/apps/{appId}"
  - kind: http-endpoint
    name: "GET /eureka/apps/{appId}/{instanceId}"
  - kind: http-endpoint
    name: "GET /eureka/apps"
  - kind: http-endpoint
    name: "GET /eureka/vips/{vipAddress}"
  - kind: http-endpoint
    name: "PUT /eureka/apps/{appId}/{instanceId}"
    note: heartbeat
  - kind: http-endpoint
    name: "PUT /eureka/apps/{appId}/{instanceId}/status"
  - kind: http-endpoint
    name: "PUT /eureka/apps/{appId}/{instanceId}/metadata"
  - kind: http-endpoint
    name: "GET /v1/{backend}/{vaultKey}"
    note: Vault KV v1 read
  - kind: http-endpoint
    name: "GET /v1/{backend}/data/{vaultKey}"
    note: Vault KV v2 read
  - kind: http-endpoint
    name: "GET /{applicationName}/{profiles}"
    note: Spring Cloud Config Server
  - kind: http-endpoint
    name: "GET /{applicationName}/{profiles}/{label}"
    note: Spring Cloud Config Server, labelled
---

# Interfaces

This repository is a library, so it exposes no network endpoints of its own. What it provides are Maven artifacts, Java APIs, and handlers for config-import URI schemes. Everything it consumes is outbound HTTP to discovery and configuration servers. The applications that use the library register themselves in Consul or Eureka under their own `micronaut.application.name`. Those names belong to the applications and are not defined here.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.discovery:micronaut-discovery-client` | The library module, published to Maven Central | `gradle.properties` (`projectGroup`), `settings.gradle` (`useStandardizedProjectNames`), `README.md` badge |
| package | `io.micronaut.discovery:micronaut-discovery-client-bom` | BOM | `discovery-client-bom/build.gradle` |
| other | `consul://` | `micronaut.config.import` scheme: `consul://[token@]host[:port]/path?format,dc,watch,acl-token,fail-fast,retry-*,read-timeout,connect-timeout` | `discovery-client/src/main/resources/META-INF/services/io.micronaut.context.env.PropertySourceImporter`, `consul/imports/ConsulPropertySourceImporter.java` |
| other | `vault://` | `vault://[token@]host[:port]/secretPath?token,kv-version,secret-engine-name,path-prefix,fail-fast,…` | `vault/imports/VaultPropertySourceImporter.java` |
| other | `springcloud://` | `springcloud://[user:pass@]host[:port]/{application}/{profiles}?label,username,password,fail-fast,…` | `spring/imports/SpringCloudPropertySourceImporter.java` |
| Java API | `io.micronaut.discovery.consul.client.v1.ConsulClient` / `ConsulOperations` | Injectable reactive Consul client, also usable directly by applications | `discovery-client/src/main/java/io/micronaut/discovery/consul/client/v1/ConsulOperations.java` |
| Java API | `io.micronaut.discovery.eureka.client.v2.EurekaClient` / `EurekaOperations` | Injectable reactive Eureka client | `discovery-client/src/main/java/io/micronaut/discovery/eureka/client/v2/EurekaOperations.java` |
| Java API | `DiscoveryClient` implementations for service ids | Back Micronaut `@Client(id=…)` resolution via Consul or Eureka | `AbstractConsulClient.java`, `AbstractEurekaClient.java` |
| Java API | `ConfigurationClient` beans (deprecated) | `ConsulConfigurationClient`, `VaultConfigurationClient`, `SpringCloudConfigurationClient` | `consul/config/`, `vault/config/`, `spring/config/` |
| Java API | Extension hooks | `EurekaAutoRegistration.customizeInstanceInfo(InstanceInfo)`, overridable `VaultConfigurationClient.buildVaultKeys` | `eureka/registration/EurekaAutoRegistration.java` |
| health indicator | `consul`, `eureka` | Entries in the Micronaut `/health` endpoint when `micronaut-management` is present | `consul/health/ConsulHealthIndicator.java`, `eureka/health/EurekaHealthIndicator.java` |
| event | `RefreshEvent` (in-process) | Published by the Consul KV watcher when values change | `consul/watch/PropertiesChangeHandler.java` |

## Consumes

### Runtime packages

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-discovery-core` | `api`: discovery, registration and config-client SPIs, `RetryablePropertySourceImporter` | `discovery-client/build.gradle` |
| package | `io.micronaut:micronaut-json-core` | `api` | same |
| package | `io.micronaut:micronaut-http-client-core` | `api`: declarative `@Client` | same |
| package | `io.micronaut.validation:micronaut-validation` | `api`: `@Validated` Eureka client | same |
| package | `io.micronaut.reactor:micronaut-reactor` | `implementation`: Flux/Mono | same |
| package | `io.micronaut:micronaut-retry` | `implementation`: `@Retryable` | same |
| package | `io.micronaut:micronaut-jackson-databind` | `compileOnly`. The application supplies it. Eureka uses `@JacksonFeatures` | same, `AbstractEurekaClient.java` |
| package | `io.micronaut.serde:micronaut-serde-jackson` | `compileOnly`. Alternative serializer | same |
| package | `io.micronaut:micronaut-management` | `compileOnly`. Health indicators are active only when it is present | same |

### External services

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `consul` | Consul agent, `@Client(id = "consul", path = "/v1")`. Default `localhost:8500`. Header `X-Consul-Token` | `AbstractConsulClient.java`, `ConsulConfiguration.java`, `ConsulAclTokenFilter.java` |
| service | `eureka` | Eureka server, `@Client(id = "eureka", path = "${eureka.client.context-path:/eureka}")`. Default port 8761 | `AbstractEurekaClient.java`, `EurekaConfiguration.java` |
| service | `vault` | `@Client("${vault.client.uri}")`. Header `X-Vault-Token`. Importer timeouts go under `micronaut.http.services.vault.*` | `VaultConfigHttpClientV1/V2.java`, `VaultPropertySourceImporter.java` |
| service | `springcloudconfig` | `@Client("${spring.cloud.config.uri:http://localhost:8888}")`, optional Basic auth. Importer timeouts go under `micronaut.http.services.springcloudconfig.*` | `SpringCloudConfigClient.java`, `SpringCloudPropertySourceImporter.java` |
| other | DNS TXT records | `txt.{region}.{host}` and `txt.{zone}`, used only when `should-use-dns=true` | `client/EndpointUtil.java`, `client/DnsResolver.java` |

### Consul HTTP API (`/v1`)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `PUT /v1/kv/{key}` | `putValue` | `ConsulOperations.java` |
| http-endpoint | `GET /v1/kv/{key}` | `readValues` (`recurse`, `dc`, `raw`, `separator`). Blocking query with `index` and `wait` in `BlockedQueriesConsulClient` | `ConsulOperations.java`, `BlockedQueriesConsulClient.java` |
| http-endpoint | `PUT /v1/agent/check/pass/{checkId}` | TTL heartbeat for `UP` | `ConsulOperations.java` |
| http-endpoint | `PUT /v1/agent/check/warn/{checkId}` | Not used internally | same |
| http-endpoint | `PUT /v1/agent/check/fail/{checkId}` | TTL heartbeat for other statuses | same |
| http-endpoint | `GET /v1/status/leader` | Health indicator | same |
| http-endpoint | `PUT /v1/catalog/register`, `PUT /v1/catalog/deregister` | Catalog API. Exposed but not used by auto registration | same |
| http-endpoint | `PUT /v1/agent/service/register` | Auto registration | same |
| http-endpoint | `PUT /v1/agent/service/deregister/{service}` | Deregistration | same |
| http-endpoint | `GET /v1/agent/services`, `GET /v1/agent/members`, `GET /v1/agent/self` | Agent info | same |
| http-endpoint | `GET /v1/health/service/{service}` | Service discovery (`passing`, `tag`, `dc`) | same |
| http-endpoint | `GET /v1/catalog/nodes` | Optional `dc` | same |
| http-endpoint | `GET /v1/catalog/services` | `getServiceIds()` | same |

### Eureka REST API (default context path `/eureka`)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `POST /eureka/apps/{appId}` | Register an `InstanceInfo` (retry count 10, delay 3s) | `EurekaOperations.java` |
| http-endpoint | `DELETE /eureka/apps/{appId}/{instanceId}` | Deregister | same |
| http-endpoint | `GET /eureka/apps/{appId}` | Discovery. A 404 returns an empty list | same, `AbstractEurekaClient.java` |
| http-endpoint | `GET /eureka/apps/{appId}/{instanceId}` | Instance info | same |
| http-endpoint | `GET /eureka/apps` | All apps / service ids / health | `AbstractEurekaClient.java` |
| http-endpoint | `GET /eureka/vips/{vipAddress}` | Apps by VIP | same |
| http-endpoint | `PUT /eureka/apps/{appId}/{instanceId}` | Heartbeat | `EurekaOperations.java` |
| http-endpoint | `PUT /eureka/apps/{appId}/{instanceId}/status` | `?value=UP\|DOWN` | same |
| http-endpoint | `PUT /eureka/apps/{appId}/{instanceId}/metadata` | `?{key}={value}` | same |

### Vault and Spring Cloud Config

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /v1/{backend}/{vaultKey}` | Vault KV v1 (`kv-version=V1`) | `VaultConfigHttpClientV1.java` |
| http-endpoint | `GET /v1/{backend}/data/{vaultKey}` | Vault KV v2 (`kv-version=V2`) | `VaultConfigHttpClientV2.java` |
| http-endpoint | `GET /{applicationName}/{profiles}` | Spring Cloud Config. Variant with an `Authorization` header | `SpringCloudConfigClient.java` |
| http-endpoint | `GET /{applicationName}/{profiles}/{label}` | Labelled variant | same |

### Required configuration and secrets (names only)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| config | `consul.client.*` | `host`, `port`, `acl-token` (secret), `registration.*`, `discovery.*`, `config.*`, `watch.enabled`, `blocking-queries.*` | `ConsulConfiguration.java`, `WatchConfiguration.java`, `BlockingQueriesConfiguration.java` |
| config | `eureka.client.*` | `host`, `port`, `context-path`, `registration.*`, `discovery.*` | `EurekaConfiguration.java` |
| config | `vault.client.*` | `uri`, `token` (secret), `kv-version`, `secret-engine-name`, `path-prefix`, `fail-fast`, `config.*` | `VaultClientConfiguration.java` |
| config | `spring.cloud.config.*` | `enabled`, `uri`, `name`, `label`, `username`, `password` (secret), `fail-fast` | `SpringCloudClientConfiguration.java` |
| config | `micronaut.config.import` | Import URIs handled by this library | importer classes |
| config | `micronaut.config-client.enabled`, `micronaut.config-client.read-timeout` | Turn on the legacy bootstrap path (read timeout default 10s) | `DistributedPropertySourceLocator.java` |
| config | `micronaut.application.name` | Service id used for registration and config paths. Required for Eureka registration | `DiscoveryClientConfiguration.java`, `EurekaAutoRegistration.java` |
