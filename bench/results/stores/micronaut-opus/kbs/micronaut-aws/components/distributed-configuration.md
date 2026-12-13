---
title: Distributed configuration and discovery
summary: Loading properties from Secrets Manager and Parameter Store (config import and legacy clients), the /config/ naming and precedence rules, and Cloud Map service discovery and registration.
order: 70
sources:
  - aws-distributed-configuration/src/main/java/io/micronaut/aws/distributedconfiguration/AwsDistributedConfigurationClient.java
  - aws-distributed-configuration/src/main/java/io/micronaut/aws/distributedconfiguration/AwsDistributedConfigurationProperties.java
  - aws-distributed-configuration/src/main/java/io/micronaut/aws/distributedconfiguration/imports/AwsConfigImportContextFactory.java
  - aws-secretsmanager/src/main/java/io/micronaut/aws/secretsmanager/SecretsManagerConfigurationClient.java
  - aws-secretsmanager/src/main/java/io/micronaut/aws/secretsmanager/SecretsManagerKeyValueFetcher.java
  - aws-secretsmanager/src/main/java/io/micronaut/aws/secretsmanager/SecretsManagerConfigurationProperties.java
  - aws-secretsmanager/src/main/java/io/micronaut/aws/secretsmanager/imports/SecretsManagerPropertySourceImporter.java
  - aws-parameter-store/src/main/java/io/micronaut/discovery/aws/parameterstore/AWSParameterStoreConfigClient.java
  - aws-parameter-store/src/main/java/io/micronaut/discovery/aws/parameterstore/AWSParameterStoreConfiguration.java
  - aws-parameter-store/src/main/java/io/micronaut/discovery/aws/parameterstore/DefaultParameterQueryProvider.java
  - aws-parameter-store/src/main/java/io/micronaut/discovery/aws/parameterstore/imports/ParameterStorePropertySourceImporter.java
  - aws-service-discovery/src/main/java/io/micronaut/discovery/aws/servicediscovery/client/AwsServiceDiscoveryClient.java
  - aws-service-discovery/src/main/java/io/micronaut/discovery/aws/servicediscovery/registration/AwsServiceDiscoveryRegistrationClient.java
---

# Distributed configuration and discovery

Four modules let an application pull configuration from AWS and find other services:

| Module | Provides |
|---|---|
| `aws-distributed-configuration` | Shared base: `AwsDistributedConfiguration` settings, `AwsDistributedConfigurationClient`, `KeyValueFetcher`, child-context factory for imports |
| `aws-secretsmanager` | Secrets Manager property sources (`SecretsManagerConfigurationClient`, `SecretsManagerPropertySourceImporter`) |
| `aws-parameter-store` | SSM Parameter Store property sources (`AWSParameterStoreConfigClient`, `ParameterStorePropertySourceImporter`) |
| `aws-service-discovery` | Route 53 auto naming / AWS Cloud Map `DiscoveryClient` and registration |

## Two loading mechanisms

Since 5.0 there are two ways to load AWS-hosted configuration.

### 1. Config import (recommended)

`micronaut.config.import` entries are handled by `PropertySourceImporter`s registered in `META-INF/services/io.micronaut.context.env.PropertySourceImporter` of each module:

| Provider id | Class | Example declaration |
|---|---|---|
| `parameterstore` | `ParameterStorePropertySourceImporter` | `micronaut.config.import=parameterstore:/config/myapp` |
| `aws-secretsmanager` | `SecretsManagerPropertySourceImporter` | `micronaut.config.import=aws-secretsmanager:///config/myapp` |

Both extend Micronaut's `RetryablePropertySourceImporter`. Declarations can be a connection string or a structured map. Supported options: credentials in the URI user-info (mapped to `aws.access-key-id` / `aws.secret-access-key`), query options `access-key-id`, `secret-access-key`, `secret-key`, `session-token`, `region` (each also with an `aws.` prefix), retry options (`retry-attempts`, `retry-count`, `retry-delay`, `retry-max-delay`, `retry-multiplier`, `retry-jitter`), plus Parameter Store's `root-hierarchy-path`, `use-secure-parameters`, `search-active-environments` and Secrets Manager's structured `secrets` list. Unknown query options raise `ConfigurationException`. Paths are normalised to start with `/` and lose a trailing `/`. An `optional` import swallows failures.

For each import, `AwsConfigImportContextFactory.build(...)` starts a **separate, minimal `ApplicationContext`**:

- only bean configurations from a whitelist of packages (`io.micronaut.aws.sdk.v2`, `io.micronaut.aws.ua`, `io.micronaut.discovery.aws.parameterstore`, `io.micronaut.aws.secretsmanager`, `io.micronaut.http.client`, `io.micronaut.json`, `io.micronaut.retry`, ...);
- events, eager beans, package deduction, bootstrap, default property sources and cloud deduction disabled;
- legacy clients disabled (`micronaut.config-client.enabled`, `aws.client.system-manager.parameterstore.enabled`, `aws.secretsmanager.enabled` set false), then the provider re-enables only its own flag;
- parent's active environments and `micronaut.application.name` copied in; Parameter Store adds the `ec2` environment so its EC2-only beans load.

The child context supplies the SDK client (`SsmAsyncClient` or `SecretsManagerClient`), is closed after loading, and the result becomes a property source named `route53-<path>` (Parameter Store; the prefix comes from `AwsServiceDiscoveryClientConfiguration.SERVICE_ID`) or `awssecretsmanager-<path>`, ordered at `EnvironmentPropertySource.POSITION + 300`.

### 2. Legacy bootstrap `ConfigurationClient`s (deprecated)

`AWSParameterStoreConfigClient` and `SecretsManagerConfigurationClient` are `@BootstrapContextCompatible` `ConfigurationClient` beans used by Micronaut's distributed-configuration bootstrap. Each logs a deprecation warning via `LegacyConfigClientDeprecationLogger` pointing to the import syntax.

## Secrets Manager naming and precedence

`AwsDistributedConfigurationClient.getPropertySources` (`aws-distributed-configuration/src/main/java/io/micronaut/aws/distributedconfiguration/AwsDistributedConfigurationClient.java:77`) generates prefixes from `aws.distributed-configuration.*`:

| Setting | Default |
|---|---|
| `prefix` / `prefixes` | `/config/` (a non-empty `prefixes` list replaces `prefix`) |
| `common-application-name` | `application` |
| `delimiter` | `/` |
| `search-active-environments` | `true` |
| `search-common-application` | `true` |

For application name `myapp` and active environment `prod`, the search order (first match wins per key) is:

1. `/config/myapp_prod/`
2. `/config/myapp/`
3. `/config/application_prod/`
4. `/config/application/`

`SecretsManagerKeyValueFetcher` calls `ListSecrets` with a NAME filter for each prefix (following `nextToken`), then `GetSecretValue` for each secret; the secret string (or Base64-decoded binary) must be a JSON object, whose entries become properties. SDK errors are logged as warnings and the prefix yields nothing. The result is one `MapPropertySource` named `awssecretsmanager`.

`aws.secretsmanager.secrets[*]` entries (`secret-name`, `prefix`) namespace the keys of a given secret: keys from a secret whose name ends with `secret-name` become `<prefix>.<key>`, which avoids collisions between secrets.

## Parameter Store naming and precedence

Settings under `aws.client.system-manager.parameterstore` (`AWSParameterStoreConfiguration`): `enabled` (default **false**), `root-hierarchy-path` (default `/config/`), `use-secure-parameters` (default false; decrypts `SecureString`), `search-active-environments` (default true). The legacy client also requires the `ec2` environment.

`DefaultParameterQueryProvider` builds queries; each path is queried both as a single parameter name and as a hierarchy (`GetParametersByPath`, paginated). Priorities (higher wins) relative to `EnvironmentPropertySource.POSITION + 100`:

| Path | Property source name | Priority |
|---|---|---|
| `/config/application` | `application` | base + 1 |
| `/config/<serviceId>` | `<serviceId>` | base + 2 |
| `/config/application_<env>` | `application[<env>]` | base + 50 + 2i |
| `/config/<serviceId>_<env>` | `<serviceId>[<env>]` | base + 51 + 2i |

`serviceId` is `aws.service-discovery.client.aws-service-id` when Cloud Map config exists, otherwise `micronaut.application.name`. Non-SDK errors are wrapped in `ConfigurationException`.

## Service discovery (Cloud Map / Route 53 auto naming)

All beans require the `ec2` environment and `aws.service-discovery.enabled=true` (default false).

| Class | Role |
|---|---|
| `AwsServiceDiscoveryConfiguration` (`aws.service-discovery`) | Feature toggle |
| `AwsServiceDiscoveryClientConfiguration` (`aws.service-discovery.client`) | `aws-service-id`, `namespace-id`; service id constant `route53` |
| `AwsServiceDiscoveryClient` | `DiscoveryClient`: `getInstances(serviceId)` → `ListInstances`, URI built as `http://` + the instance's `URI` attribute; `getServiceIds()` → `ListServices` filtered by namespace |
| `AwsServiceDiscoveryRegistrationConfiguration` (`aws.service-discovery.registration`) | Registration settings, `fail-fast` |
| `AwsServiceDiscoveryRegistrationClient` | `register`: `RegisterInstance` with `AWS_INSTANCE_PORT` and IPv4/IPv6 from EC2 metadata; polls the operation with `ServiceRegistrationStatusTask` (`GetOperation`); stops the embedded server on failure if fail-fast. `pulsate` updates custom health status and deregisters non-operational instances; `deregister` on shutdown |

The instance id comes from `ServiceInstance.getInstanceId()` or the `instanceId` metadata entry (EC2 metadata).

## Related pages

- [AWS SDK integration](aws-sdk.md) — where the SDK clients and credential chains come from.
- [Flows](../flows.md#configuration-import-from-secrets-manager) — import sequence.
