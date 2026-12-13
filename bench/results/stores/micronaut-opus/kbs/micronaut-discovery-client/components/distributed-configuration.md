---
title: Distributed configuration
summary: How remote config is loaded from Consul KV, HashiCorp Vault and Spring Cloud Config Server - micronaut.config.import URIs (consul://, vault://, springcloud://), the importer child context, and the deprecated bootstrap ConfigurationClient path.
order: 50
sources:
  - discovery-client/src/main/resources/META-INF/services/io.micronaut.context.env.PropertySourceImporter
  - discovery-client/src/main/java/io/micronaut/discovery/imports
  - discovery-client/src/main/java/io/micronaut/discovery/consul/imports
  - discovery-client/src/main/java/io/micronaut/discovery/vault
  - discovery-client/src/main/java/io/micronaut/discovery/spring
  - discovery-client/src/main/java/io/micronaut/discovery/consul/config/ConsulConfigurationClient.java
  - discovery-client/src/main/java/io/micronaut/discovery/client/config/DistributedPropertySourceLocator.java
  - src/main/docs/guide/distributedConfigurationConsulConsulImportUriReference.adoc
  - src/main/docs/guide/breaks.adoc
---

# Distributed configuration

The library loads application configuration from three remote providers. There are two mechanisms; the importer path is preferred since 5.x and the bootstrap path is deprecated (it logs a one-time warning per client via `LegacyConfigurationClientDeprecationLogger`).

| Provider | Importer (preferred) | Legacy `ConfigurationClient` | HTTP client |
|---|---|---|---|
| Consul KV | `ConsulPropertySourceImporter` (`consul://`) | `ConsulConfigurationClient` | `ConsulClient` (see [Consul](consul.md)) |
| HashiCorp Vault | `VaultPropertySourceImporter` (`vault://`) | `VaultConfigurationClient` | `VaultConfigHttpClientV1` / `V2` |
| Spring Cloud Config Server | `SpringCloudPropertySourceImporter` (`springcloud://`) | `SpringCloudConfigurationClient` | `SpringCloudConfigClient` |

The README also lists Oracle Cloud Vault; there is **no Oracle Cloud code in this repository** (that support is not determined from this repository and presumably lives elsewhere).

## Importer path: `micronaut.config.import`

### Registration and URI format
The three importers are registered with Java's `ServiceLoader` in `discovery-client/src/main/resources/META-INF/services/io.micronaut.context.env.PropertySourceImporter`. They extend `RetryablePropertySourceImporter` from Micronaut core (`io.micronaut.discovery.config`), which parses the import, applies retry policy (`retry-attempts`/`retry-count`, `retry-delay`, `retry-max-delay`, `retry-multiplier`, `retry-jitter`) and handles `optional`.

Each importer accepts either a connection-string URI or a structured map (`newImportDeclaration(ConvertibleValues, ...)`):

| Provider | URI form | Default port | Map keys (required in bold) |
|---|---|---|---|
| `consul` | `consul://[aclToken@]host[:port]/path?opts` | 8500 | **host**, **path**, port, format, dc, watch, acl-token, fail-fast, read-timeout, connect-timeout, optional |
| `vault` | `vault://[token@]host[:port]/secretPath?opts` | 8200 | **uri**/url, **path**, token, kv-version, secret-engine-name, path-prefix, fail-fast, timeouts, optional |
| `springcloud` | `springcloud://[user:pass@]host[:port]/{application}/{profiles}?opts` | 8888 | **uri**/url, **application**, **profiles**, label, username, password, fail-fast, timeouts, optional |

Examples from the guide (`src/main/docs/guide/breaks.adoc`): `consul://localhost:8500/config/application`, `vault://localhost:8200/application`, `springcloud://configserver:9000/hello-world/default`.

Vault and Spring Cloud URIs are always turned into `http://host:port` (`buildUri`); HTTPS is only reachable through the map form's `uri`.

### Option binding
`RemoteConfigImportOptionBinder` (`discovery-client/src/main/java/io/micronaut/discovery/imports/RemoteConfigImportOptionBinder.java`) maps URI query parameters to the provider's normal configuration properties and rejects unknown parameters with `ConfigurationException`.

| Provider | Query option → property |
|---|---|
| all | `retry-attempts`, `retry-count` (alias), `retry-delay`, `read-timeout`, `connect-timeout` (common) |
| consul | `format` → `consul.client.config.format`, `dc` → `consul.client.config.datacenter`, `acl-token` → `consul.client.acl-token`, `fail-fast` → `consul.client.config.fail-fast`, `watch` |
| vault | `token` → `vault.client.token`, `kv-version`, `secret-engine-name`, `path-prefix`, `fail-fast` → `vault.client.*` |
| springcloud | `label`, `username`, `password`, `fail-fast` → `spring.cloud.config.*` |

URI user-info is bound as the Consul ACL token, the Vault token, or Spring Cloud username/password.

### Importer child context
`RemoteConfigImporterContextFactory` (`discovery-client/src/main/java/io/micronaut/discovery/imports/RemoteConfigImporterContextFactory.java`) starts a minimal `ApplicationContext` per distinct property set (cached by the importer and closed in `closeRetryableImporter`):

- only bean definitions from packages such as `io.micronaut.discovery.consul|vault|spring`, `io.micronaut.http.client`, `io.micronaut.json`, `io.micronaut.jackson`, `io.micronaut.retry` are loaded;
- events, eager init, package deduction, cloud deduction, bootstrap and default property sources are disabled;
- `micronaut.config-client.enabled`, Consul registration/discovery/config, `spring.cloud.config.enabled` and `vault.client.config.enabled` are forced off, then the relevant provider is switched back on when its host/URI is present.

This lets importers reuse the same declarative HTTP clients as the rest of the library without starting the application or registering it.

### Provider loading
- **Consul** (`ConsulImportSupport`): one blocking `readValues(path, dc)` call. Formats: `native` (each key under `path/` becomes a property, Base64-decoded), `json` / `yaml` / `yml` / `properties` (first value parsed by the matching `PropertySourceLoader`), `file` (each key parsed by its extension). Unknown formats throw.
- **Vault** (`VaultImportSupport`): reads `{path-prefix}/{path}` from `secret-engine-name` with the token. With `optional`, a 404 (or a deserialisation error for an array body) yields an empty source; otherwise errors become `ConfigurationException`.
- **Spring Cloud** (`SpringCloudImportSupport`): calls `/{application}/{profiles}[/{label}]`, with Basic auth when username and password are set; merges the returned property sources in reverse order so the first (highest-precedence) one wins. Optional imports swallow 404.

All importers return one `PropertySource` at order `EnvironmentPropertySource.POSITION + 100`, named by the canonical import location (Consul with `watch=true` uses the raw path as the name).

### Consul `watch=true`
When set, the Consul importer adds to the imported map `consul.client.watch.enabled=true`, the Consul host/port, `consul.client.watch.imported-format`, and (for `native` only) `consul.client.watch.imported-paths={path}`. This activates the KV watcher in the main context, which then watches exactly that path (see [Consul](consul.md#kv-watcher)).

## Legacy path: bootstrap `ConfigurationClient`

Enabled with `micronaut.config-client.enabled=true` (`ConfigurationClient.ENABLED`, from Micronaut core). `DistributedPropertySourceLocator` (`discovery-client/src/main/java/io/micronaut/discovery/client/config/DistributedPropertySourceLocator.java`) is a `BootstrapPropertySourceLocator` that collects all property sources from the `ConfigurationClient` bean and blocks up to `micronaut.config-client.read-timeout` (default `10s`), raising `ConfigurationException` on timeout.

### Consul (`ConsulConfigurationClient`)
Reads `{config.path}/application` and `{config.path}/{serviceId}` (default path `config/`, from core's `ConfigDiscoveryConfiguration.DEFAULT_PATH`) with `recurse`, then maps keys by `consul.client.config.format`:
- `NATIVE`: `config/application/foo.bar` → property `foo.bar`; `config/application,dev/...` → source for environment `dev`.
- `JSON`/`YAML`/`PROPERTIES`: each key directly under the path (e.g. `config/application,dev`) is a whole document.
- `FILE`: keys with file extensions (`application.yml`, `myapp-dev.json`) are parsed with the matching loader.
Only names matching `^(application|{serviceId})(\[env])?$` are accepted. Base priority is `SystemPropertiesPropertySource.POSITION + 100`, with environment-specific sources +50. 404 is ignored; other errors fail.

### Vault (`VaultConfigurationClient`)
Builds keys `application`, `{app}`, `application/{env}`, `{app}/{env}` (prefixed by `path-prefix`) with ascending priority, reads each via the selected client, and drops empty results. 404 is ignored unless `vault.client.fail-fast=true`.

### Spring Cloud (`SpringCloudConfigurationClient`)
Requires `micronaut.application.name` (or `spring.cloud.config.name`); profiles = active environments joined with `,` or `default`. Response property sources are reversed and given increasing priority. 404 is ignored unless `spring.cloud.config.fail-fast=true`.

## Vault and Spring Cloud HTTP clients

| Client | Endpoint | Selected by |
|---|---|---|
| `VaultConfigHttpClientV1` | `GET {vault.client.uri}/v1/{backend}/{vaultKey}` | `vault.client.kv-version=V1` |
| `VaultConfigHttpClientV2` | `GET {vault.client.uri}/v1/{backend}/data/{vaultKey}` | `vault.client.kv-version=V2` |
| `SpringCloudConfigClient` | `GET {spring.cloud.config.uri}/{applicationName}/{profiles}[/{label}]` | `spring.cloud.config.enabled=true` |

Vault sends the token in `X-Vault-Token`. Selection uses package-level `@Requires(property = "vault.client.kv-version", value = ...)` with no default value, so although `VaultClientConfiguration` defaults `kvVersion` to `V2` in Java, a client bean only exists when `kv-version` is actually set as a property — check this before relying on the default. `VaultClientConfiguration`'s Java default URI is the literal `http://locahost:8200` (sic); always configure `vault.client.uri`.

| Property | Default |
|---|---|
| `vault.client.uri` | `http://locahost:8200` (sic) |
| `vault.client.token` | none (secret) |
| `vault.client.kv-version` | `V2` in Java |
| `vault.client.secret-engine-name` | `secret` |
| `vault.client.path-prefix` | empty |
| `vault.client.fail-fast` | `false` |
| `vault.client.config.enabled`, `retry-count`, `retry-delay` | core defaults, 3, 1s |
| `spring.cloud.config.enabled` | `false` |
| `spring.cloud.config.uri` | `http://localhost:8888` |
| `spring.cloud.config.name`, `label`, `username`, `password`, `fail-fast` | none / none / none / none / false |
| `spring.cloud.config.retry-count`, `retry-delay` | 3, 1s |
