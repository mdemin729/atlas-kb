---
title: Remote configuration (imports, Vault, Spring Cloud Config)
summary: How distributed configuration is loaded - micronaut.config.import PropertySourceImporters for consul, vault and springcloud, the legacy ConfigurationClient path, and Vault KV v1/v2 clients.
order: 40
sources:
  - discovery-client/src/main/resources/META-INF/services/io.micronaut.context.env.PropertySourceImporter
  - discovery-client/src/main/java/io/micronaut/discovery/imports/RemoteConfigImporterContextFactory.java
  - discovery-client/src/main/java/io/micronaut/discovery/consul/imports/ConsulPropertySourceImporter.java
  - discovery-client/src/main/java/io/micronaut/discovery/vault/config/VaultClientConfiguration.java
  - discovery-client/src/main/java/io/micronaut/discovery/spring/config/client/SpringCloudConfigClient.java
---
# Remote configuration

## Import mechanism (preferred)

Three `PropertySourceImporter` implementations are registered via `discovery-client/src/main/resources/META-INF/services/io.micronaut.context.env.PropertySourceImporter`:

| Provider | Class | Backend |
|---|---|---|
| `consul` | `ConsulPropertySourceImporter` | Consul KV |
| `vault` | `VaultPropertySourceImporter` | Vault |
| `springcloud` | `SpringCloudPropertySourceImporter` | Spring Cloud Config Server |

They extend `RetryablePropertySourceImporter` (from micronaut-core). Imports can be a connection string (`consul://...`, with options such as `watch`, optional flag) or a map of values (Consul requires `host` and `path`; `port` defaults to 8500; also `format`, `dc`, `acl-token`, `fail-fast`, `watch`, `optional`). Resulting property sources are positioned at `EnvironmentPropertySource.POSITION + 100`.

`RemoteConfigImporterContextFactory` builds an isolated `ApplicationContext` (bootstrap, events and eager beans off, default property sources off, only whitelisted packages such as `io.micronaut.discovery.consul|vault|spring`, `io.micronaut.http`, `io.micronaut.retry`). It turns on the matching provider (`consul.client.config.enabled`, `vault.client.config.enabled`, `spring.cloud.config.enabled`) based on host/port/uri keys. `RemoteConfigImportOptionBinder` binds URI options; `RemoteConfigImportMetadata` carries Consul watch metadata.

With `watch=true` the importer adds `consul.client.watch.enabled`, `consul.client.watch.imported-paths` and imported format so [Consul watch](consul.md) tracks the same keys.

## Legacy bootstrap path

`DistributedPropertySourceLocator` (`client/config`) is active when `micronaut.config-client.enabled=true` and delegates to `ConsulConfigurationClient`, `VaultConfigurationClient`, `SpringCloudConfigurationClient`. `LegacyConfigurationClientDeprecationLogger` logs a deprecation warning.

## Vault

`VaultClientConfiguration` (prefix `vault.client`, uri property `vault.client.uri`; a default of `http://locahost:8200` [sic] is in the source). KV version selected by `vault.client.kv-version` (`V1` or `V2`):

- V1: `GET /v1/{backend}/{vaultKey}` (`VaultConfigHttpClientV1`)
- V2: `GET /v1/{backend}/data/{vaultKey}` (`VaultConfigHttpClientV2`)

Both send header `X-Vault-Token` and use `@Retryable` driven by `vault.client.config` retry-count (default 3) and retry-delay (1s). The README also lists Oracle Cloud Vault; no dedicated code for it was found in this module (not determined).

## Spring Cloud Config

`SpringCloudClientConfiguration` (prefix `spring.cloud.config`, default uri `http://localhost:8888`, requires `spring.cloud.config.enabled`). `SpringCloudConfigClient` calls `GET /{applicationName}{/profiles}{/label}` and parses `ConfigServerResponse` / `ConfigServerPropertySource`.
