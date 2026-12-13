---
title: AWS SDK integration (aws-sdk-v2, aws-sdk-v1, aws-common, aws-ua)
summary: How SDK v2 clients become Micronaut beans - credential/region chains, SDK HTTP client selection, per-service factories, endpoint overrides, User-Agent - plus SDK v1 and EC2 metadata.
order: 60
sources:
  - aws-sdk-v2/build.gradle.kts
  - aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/CredentialsAndRegionFactory.java
  - aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/EnvironmentAwsCredentialsProvider.java
  - aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/service/AwsClientFactory.java
  - aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/service/AWSServiceConfigurationProperties.java
  - aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/service/s3/S3ClientFactory.java
  - aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/client/urlConnection/UrlConnectionClientFactory.java
  - aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/client/apache/ApacheClientFactory.java
  - aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/client/apache5/Apache5ClientFactory.java
  - aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/client/netty/NettyClientFactory.java
  - aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/client/crt/AwsCrtClientFactory.java
  - aws-sdk-v1/src/main/java/io/micronaut/aws/sdk/v1/AWSClientConfiguration.java
  - aws-common/src/main/java/io/micronaut/aws/AWSConfiguration.java
  - aws-common/src/main/java/io/micronaut/discovery/cloud/aws/AmazonComputeInstanceMetadataResolver.java
  - aws-ua/build.gradle
  - buildSrc/src/main/groovy/io/micronaut/internal/aws/tasks/UserAgentProviderGeneratorTask.java
---

# AWS SDK integration

These four modules turn the AWS SDK into injectable Micronaut beans. Almost every other feature module (Secrets Manager, Parameter Store, service discovery, CloudWatch logging, the v2 function client) builds on `aws-sdk-v2`.

| Module | Responsibility |
|---|---|
| `aws-common` | `AWSConfiguration` (prefix `aws`), EC2 instance metadata resolver |
| `aws-ua` | `UserAgentProvider` interface + build-time generated `GeneratedUserAgentProvider` |
| `aws-sdk-v2` | Credentials/region chains, SDK HTTP client beans, service client factories |
| `aws-sdk-v1` | Legacy SDK v1 `ClientConfiguration` binding and credentials provider |

## Credentials and region (SDK v2)

`CredentialsAndRegionFactory` (`aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/CredentialsAndRegionFactory.java`, `@BootstrapContextCompatible`) produces:

- `AwsCredentialsProviderChain` = `EnvironmentAwsCredentialsProvider` → `DefaultCredentialsProvider`.
- `AwsRegionProviderChain` = `EnvironmentAwsRegionProvider` → `DefaultAwsRegionProviderChain`.

"Environment" here means the **Micronaut environment** (any property source), not OS variables. Properties read:

| Purpose | Property (alternate) |
|---|---|
| Access key | `aws.access-key-id` (`aws.access-key`) |
| Secret key | `aws.secret-key` (`aws.secret-access-key`) |
| Session token | `aws.session-token` — if present, `AwsSessionCredentials` are created |
| Region | `aws.region` |

If the keys are missing, `EnvironmentAwsCredentialsProvider` throws `SdkClientException` and the chain falls through to the SDK default chain (env vars, profile, container/instance roles, ...).

## SDK HTTP client selection

Service clients need an `SdkHttpClient` (sync) and optionally an `SdkAsyncHttpClient`. Which bean exists depends on what is on the classpath and two SDK system properties. All client libraries are `compileOnly` in `aws-sdk-v2/build.gradle.kts`, so the application decides.

| Factory | Bean | Activation | Config prefix |
|---|---|---|---|
| `UrlConnectionClientFactory` | `SdkHttpClient` | `missingBeans = SdkHttpClient` (fallback), or `software.amazon.awssdk.http.service.impl=...UrlConnectionSdkHttpService` | `aws.url-connection-client` |
| `ApacheClientFactory` | `SdkHttpClient` | Apache 4 client on classpath, unless the system property selects URLConnection; or property selects `ApacheSdkHttpService` | `aws.apache-client` |
| `Apache5ClientFactory` (5.1.0+) | `SdkHttpClient`, `Apache5HttpClient.Builder`, proxy config | `apache5-client` on classpath, unless URLConnection selected | `aws.apache-client` (same prefix as Apache 4 by design, so migration needs no config change) |
| `NettyClientFactory` | `SdkAsyncHttpClient` | Netty NIO client on classpath; or `software.amazon.awssdk.http.async.service.impl=...NettySdkAsyncHttpService` | `aws.netty-client` |
| `AwsCrtClientFactory` (5.1.0+) | both `SdkHttpClient` and `SdkAsyncHttpClient` | `AwsCrtHttpClient` and `AwsCrtAsyncHttpClient` classes present | `aws.crt-client` (proxy applied only if `proxy.host` set) |

The Javadoc of `Apache5ClientFactory` notes that exactly one sync SDK HTTP client implementation should be on the classpath. Each combination is exercised by a dedicated test project (`test-suite-groovy-aws-sdk-v2-http-client-apache4`, `-apache5`, `-crt`, `-netty`, `-urlconnection`).

## Service client factories

`AwsClientFactory<SB, AB, SC, AC>` (`aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/service/AwsClientFactory.java:44`) is the template. `syncBuilder(SdkHttpClient)` / `asyncBuilder(SdkAsyncHttpClient)`:

1. creates the SDK builder (`createSyncBuilder()` / `createAsyncBuilder()` in subclasses);
2. sets the HTTP client, `regionProvider.getRegion()` and the credentials chain;
3. appends `UserAgentProvider.userAgent()` as `SdkAdvancedClientOption.USER_AGENT_SUFFIX`;
4. applies `endpointOverride` from the `AWSServiceConfiguration` named after the service, if set.

Subclasses expose builder and client as `@Singleton` beans (`@Bean(preDestroy = "close")`); async variants carry `@Requires(beans = SdkAsyncHttpClient.class)`. Because the builder is itself a bean, applications can customise it with a `BeanCreatedEventListener<XxxClientBuilder>`.

| Package under `io.micronaut.aws.sdk.v2.service` | Factory | Clients |
|---|---|---|
| `s3` | `S3ClientFactory` | `S3Client`, `S3AsyncClient`; extra `S3ConfigurationProperties` (`aws.s3`, binds `S3Configuration.Builder`) |
| `dynamodb` | `DynamoDbClientFactory` | `DynamoDbClient`, `DynamoDbAsyncClient` |
| `ses` | `SesClientFactory` | SES |
| `sns` | `SnsClientFactory` | SNS |
| `sqs` | `SqsClientFactory` | `SqsClient`, `SqsAsyncClient` |
| `ssm` | `SsmClientFactory` | SSM (used by Parameter Store) |
| `secretsmanager` | `SecretsManagerClientFactory` | Secrets Manager |
| `servicediscovery` | `ServiceDiscoveryAsyncClientFactory` | Cloud Map |
| `cloudwatchlogs` | `CloudwatchLogsClientFactory` | CloudWatch Logs |
| `lambda` | `LambdaClientFactory` | Lambda |
| `gatewaymanagement` | `ApiGatewayManagementApiClientFactory` | API Gateway Management API (WebSocket callbacks) |

The SDK service modules are `compileOnly`, so a factory's beans can only load when the application declares the matching `software.amazon.awssdk:<service>` dependency.

### Endpoint override

`AWSServiceConfigurationProperties` is an `@EachProperty("aws.services")` bean named by the SDK service name, e.g.:

```yaml
aws:
  services:
    s3:
      endpoint-override: http://localhost:4566
```

This is how the test suites point clients at LocalStack/Testcontainers.

## User-Agent (aws-ua)

`aws-ua/build.gradle` registers `UserAgentProviderGeneratorTask` (in `buildSrc`), which uses JavaPoet to generate `io.micronaut.aws.ua.GeneratedUserAgentProvider` returning `micronaut/<micronautVersion>`. The class is `@Singleton` and `@Requires(property = "aws.ua.enabled", value = "true", defaultValue = "true")`. It is consumed by `AwsClientFactory` and by the custom runtime's Runtime API requests.

## SDK v1 (aws-sdk-v1)

`AWSClientConfiguration` (`@ConfigurationProperties("client")` under `AWSConfiguration`, i.e. `aws.client.*`) binds a `com.amazonaws.ClientConfiguration` via `@ConfigurationBuilder`. `EnvironmentAWSCredentialsProvider` reads credentials from the Micronaut environment. The module pins `jackson-core` to a non-vulnerable version via dependency constraints. Only `function-client-aws` depends on it.

## EC2 metadata (aws-common)

`AmazonComputeInstanceMetadataResolver` (`aws-common/src/main/java/io/micronaut/discovery/cloud/aws/AmazonComputeInstanceMetadataResolver.java:55`) is the `@Primary` `ComputeInstanceMetadataResolver` when the `ec2` environment is active, the `function` environment is **not**, `micronaut.application.ec2.metadata.enabled` is true (default) and `micronaut-discovery-core` is present (it is `compileOnly`). It reads the instance identity document and `meta-data/` paths from `http://169.254.169.254` (5 s connect/read timeouts): instance id, account, AZ, type, region, image id, hostnames, MAC, VPC/subnet, IPs, interface id. Results are cached after the first call. `file:` URLs are supported for tests.

## Related pages

- [Distributed configuration and discovery](distributed-configuration.md) — consumers of `SsmAsyncClient`, `SecretsManagerClient`, `ServiceDiscoveryAsyncClient`.
- [CloudWatch logging](cloudwatch-logging.md), [Lambda function client](lambda-function-client.md).
