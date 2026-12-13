---
title: Distributed configuration, Secrets Manager, Parameter Store and Cloud Map
summary: How AWS Secrets Manager and SSM Parameter Store feed Micronaut property sources, and how AWS Cloud Map service discovery registration works.
order: 40
sources:
  - aws-distributed-configuration/src/main/java/io/micronaut/aws/distributedconfiguration/AwsDistributedConfigurationClient.java
  - aws-distributed-configuration/src/main/java/io/micronaut/aws/distributedconfiguration/AwsDistributedConfigurationProperties.java
  - aws-secretsmanager/src/main/java/io/micronaut/aws/secretsmanager/SecretsManagerConfigurationProperties.java
  - aws-secretsmanager/src/main/java/io/micronaut/aws/secretsmanager/imports/SecretsManagerPropertySourceImporter.java
  - aws-parameter-store/src/main/java/io/micronaut/discovery/aws/parameterstore/AWSParameterStoreConfigClient.java
  - aws-service-discovery/src/main/java/io/micronaut/discovery/aws/servicediscovery/AwsServiceDiscoveryConfiguration.java
---

# Distributed configuration, Secrets Manager, Parameter Store and Cloud Map

## aws-distributed-configuration

Shared base (marked `@Experimental`) under property prefix `aws.distributed-configuration` (`AwsDistributedConfigurationProperties`). Defaults: `prefix` `/config/`, `commonApplicationName` `application`, `delimiter` `/`, `searchCommonApplication` true, `searchActiveEnvironments` true, plus a `prefixes` list.

`AwsDistributedConfigurationClient` implements Micronaut's `ConfigurationClient`. `getPropertySources` builds resolution prefixes (common application name, application name, each active environment), asks a `KeyValueFetcher` for `keyValuesByPrefix(prefix)`, and merges the results into one `MapPropertySource`. The first prefix that defines a key wins (`!result.containsKey`). `adaptPropertyKey` lets subclasses rewrite keys by group name.

## aws-secretsmanager

Property prefix `aws.secretsmanager` (`enabled` default true, `secrets` list). `SecretsManagerConfigurationClient` extends the distributed client using `SecretsManagerKeyValueFetcher`/`SecretsKeyValueFetcher` (the group-name aware variant is `SecretsManagerGroupNameAwareKeyValueFetcher`). `imports.SecretsManagerPropertySourceImporter` (importer name `aws-secretsmanager`) supports the newer `micronaut.config.import` mechanism and creates property sources named `awssecretsmanager-<path>`. It also maps JSON secret fields `access-key-id`, `secret-access-key`, `secret-key`, `session-token`, `region` (and `aws.`-prefixed forms) to `aws.*` properties, and treats username/password secrets as access key id/secret.

## aws-parameter-store

`AWSParameterStoreConfigClient` is a `ConfigurationClient` active only in `Environment.AMAZON_EC2` with an `SsmAsyncClient` bean, config prefix `aws.client.system-manager.parameterstore` (`AWSParameterStoreConfiguration`). It queries SSM (`ParameterQuery`, `AWSParameterQueryProvider`) along a hierarchy `/config/application`, `/config/<app>`, per-environment variants, merged reactively with Reactor `Flux`. Legacy mode logs: use `micronaut.config.import=parameterstore:/...` instead; the importer is `imports.ParameterStorePropertySourceImporter`. The service id comes from `AwsServiceDiscoveryConfiguration.getAwsServiceId()` when present, else the application name.

## aws-service-discovery

Prefix `aws.service-discovery` (`AwsServiceDiscoveryConfiguration`). `client.AwsServiceDiscoveryClient` resolves instances from AWS Cloud Map (Service Discovery); `registration.AwsServiceDiscoveryRegistrationClient` registers the running instance (`EC2ServiceInstance`) and `ServiceRegistrationStatusTask` tracks registration status. The exact discovery query behaviour was not traced in detail.

Related: [AWS SDK and clients](aws-sdk-and-clients.md).
