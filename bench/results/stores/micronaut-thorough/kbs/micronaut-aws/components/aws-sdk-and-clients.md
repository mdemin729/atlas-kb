---
title: AWS SDK integration, common and CloudWatch logging
summary: How aws-sdk-v2 exposes AWS SDK v2 clients and HTTP clients as Micronaut beans (credentials chain, factory template, HTTP client selection, aws.services.* overrides), plus aws-common, aws-ua, aws-sdk-v1 and the CloudWatch appender.
order: 30
sources:
  - aws-sdk-v2
  - aws-common/src/main/java/io/micronaut/aws/AWSConfiguration.java
  - aws-cloudwatch-logging/src/main/java/io/micronaut/aws/cloudwatch/logging/CloudWatchLoggingAppender.java
  - aws-sdk-v1/src/main/java/io/micronaut/aws/sdk/v1/AWSClientConfiguration.java
---

# AWS SDK integration, common and CloudWatch logging

## aws-common and aws-ua

`aws-common` defines `AWSConfiguration.PREFIX = "aws"` (root of all `aws.*` properties) and EC2 instance metadata resolution in package `io.micronaut.discovery.cloud.aws` (`AmazonComputeInstanceMetadataResolver`, `AmazonEC2InstanceMetadata`, `EC2MetadataKeys`). `AWSConfiguration` is the base class of the SDK v2 configuration classes. `aws-ua` provides `UserAgentProvider`, whose value the SDK factories and the custom runtime send as user agent.

## aws-sdk-v2

Everything is in `io.micronaut.aws.sdk.v2`. `aws-sdk-v2/build.gradle.kts` applies the SDK v2 BOM as an `api` platform and declares every HTTP client library and every service client as `compileOnly`; applications add the ones they use.

```mermaid
flowchart TD
    env["Micronaut Environment (aws.* properties)"] --> carf["CredentialsAndRegionFactory"]
    carf --> cred["AwsCredentialsProviderChain"]
    carf --> reg["AwsRegionProviderChain"]
    http["SdkHttpClient / SdkAsyncHttpClient beans (client.* factories)"] --> acf
    cred --> acf["AwsClientFactory subclass, e.g. S3ClientFactory"]
    reg --> acf
    ua["UserAgentProvider (optional)"] --> acf
    svc["AWSServiceConfiguration aws.services.NAME (optional)"] --> acf
    acf --> builder["Sync / async client builder bean"]
    builder --> client["Sync / async client bean, closed on shutdown"]
```

### Credentials and region

`CredentialsAndRegionFactory` (`aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/CredentialsAndRegionFactory.java`, `@BootstrapContextCompatible`) creates two singletons:

- `AwsCredentialsProviderChain.of(EnvironmentAwsCredentialsProvider, DefaultCredentialsProvider)` (closed on shutdown).
- `AwsRegionProviderChain(EnvironmentAwsRegionProvider, DefaultAwsRegionProviderChain)`.

The Micronaut-property providers go first, the SDK default chains second:

| Provider | Properties read |
|---|---|
| `EnvironmentAwsCredentialsProvider` | access key: `aws.access-key-id`, else `aws.access-key`; secret: `aws.secret-key`, else `aws.secret-access-key`; optional `aws.session-token` (then `AwsSessionCredentials`, otherwise `AwsBasicCredentials`) |
| `EnvironmentAwsRegionProvider` | `aws.region` (returns `null` if unset, so the chain falls through) |

If the access or secret key is blank, `resolveCredentials()` throws `SdkClientException`; the chain then moves to the default provider.

### `AwsClientFactory` template

`service.AwsClientFactory<SB, AB, SC, AC>` is the base of all per-service factories. It holds the credentials chain, region chain, an optional `UserAgentProvider` and an optional `AWSServiceConfiguration`, and offers four overridable methods:

- `syncBuilder(SdkHttpClient)` / `asyncBuilder(SdkAsyncHttpClient)`: create the builder through the abstract `createSyncBuilder()` / `createAsyncBuilder()`, then set HTTP client, region and credentials, add the user agent as `SdkAdvancedClientOption.USER_AGENT_SUFFIX`, and apply `endpointOverride` if the service configuration has one.
- `syncClient(builder)` / `asyncClient(builder)`: `builder.build()`.

The base methods carry no bean annotations. Each subclass overrides all four and adds `@Singleton` (clients also `@Bean(preDestroy = "close")`), which is the documented way to customise: subclass the factory, override a method, annotate it `@Singleton`. Async builders and clients are additionally `@Requires(beans = SdkAsyncHttpClient.class)`, so async clients exist only when an async HTTP client bean (Netty or CRT) is present, whereas the sync ones always need an `SdkHttpClient`.

Package-level `@Requires(classes = {...Client.class, ...AsyncClient.class})` in each service's `package-info.java` (for example `aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/service/s3/package-info.java`) activates a service package only when that SDK service is on the classpath.

Service factories (package `service.<name>`): `s3`, `dynamodb`, `sqs`, `sns`, `ses`, `ssm`, `secretsmanager`, `servicediscovery` (class `ServiceDiscoveryAsyncClientFactory`, its four methods are additionally `@Requires(missingBeans = ...)` so user-defined clients win), `cloudwatchlogs`, `lambda` (`LambdaClientFactory`, package-private, since 4.7.0) and `gatewaymanagement` (`ApiGatewayManagementApiClientFactory`).

### Per-service configuration

- `AWSServiceConfigurationProperties` is an `@EachProperty("aws.services")`: `aws.services.<name>.endpoint-override` sets a `URI`. Each factory injects it with `@Nullable @Named(<Client>.SERVICE_NAME)`, so the `<name>` must equal the SDK's `SERVICE_NAME` constant (for example `s3`, `dynamodb`). This is the main hook for LocalStack or other custom endpoints.
- `S3ConfigurationProperties` (`@ConfigurationProperties("s3")`, extends `AWSConfiguration`) wraps `S3Configuration.Builder` through `@ConfigurationBuilder`; `S3ClientFactory` passes `configuration.getBuilder().build()` as `serviceConfiguration` to both builders. S3 is the only factory with its own typed settings.

### HTTP client factories

Package `client.<impl>`, each with a `*ClientConfiguration` exposing the SDK builder via `@ConfigurationBuilder` (and a nested proxy builder under `proxy`):

| Package | Produces | Config prefix | Activation |
|---|---|---|---|
| `urlConnection` | `SdkHttpClient` | `url-connection-client` | `@Requires(missingBeans = SdkHttpClient.class)` fallback, or when system property `software.amazon.awssdk.http.service.impl` equals the URL connection service class |
| `apache` | `SdkHttpClient` | `apache-client` | unless that system property selects URL connection; a second bean method for when it selects Apache explicitly |
| `apache5` (since 5.1.0, `@Internal`) | `SdkHttpClient` via `Apache5HttpClient.Builder` and `ProxyConfiguration` beans | `apache-client` (same prefix as `apache`, as declared in `Apache5ClientConfiguration.PREFIX`) | unless the system property selects URL connection |
| `netty` | `SdkAsyncHttpClient` | `netty-client` | `nettyClient` has no `@Requires` on the method (the package-level condition was not read); a second method matches system property `software.amazon.awssdk.http.async.service.impl` set to the Netty service class. Proxy applied only if `proxy.host` is set |
| `crt` (since 5.1.0, `@Internal`) | sync `SdkHttpClient` and async `SdkAsyncHttpClient` | `crt-client` | `@Requires(classes = {AwsCrtHttpClient, AwsCrtAsyncHttpClient})` |

Because the AWS SDK rejects multiple sync HTTP client implementations on the classpath, exactly one of apache, apache5, URL connection or CRT should be present (the `apache5` Javadoc states this); the URL connection factory only fills the gap when no `SdkHttpClient` bean exists. Test suites `test-suite-groovy-aws-sdk-v2-http-client-*` run one suite per implementation.

## aws-sdk-v1

Legacy: `EnvironmentAWSCredentialsProvider` and `AWSClientConfiguration` (`@ConfigurationProperties("client")`). Used by `function-client-aws`.

## aws-cloudwatch-logging

`CloudWatchLoggingAppender` (logback `AppenderBase<ILoggingEvent>`, marked `@Internal`) batches events from a `BlockingDeque` and calls `PutLogEvents`, creating the log group and stream by default (`createGroupAndStream`), with retry on `InvalidSequenceTokenException`. Defaults: queue size 128, max batch 128, publish period 100. It can chain an emergency appender (`AppenderAttachable`) and supports a logger-name blacklist to avoid logging loops. `CloudWatchJsonFormatter` and `CloudWatchLoggingClient` complete it. It is configured in `logback.xml`, not via Micronaut properties.

Related: [Lambda functions](lambda-functions.md), [Distributed configuration](distributed-configuration.md).
