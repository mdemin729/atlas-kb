---
title: AWS SDK integration, common and CloudWatch logging
summary: How aws-sdk-v2 exposes AWS SDK v2 clients and HTTP clients as Micronaut beans, plus aws-common, aws-ua, aws-sdk-v1 and the CloudWatch Logs logback appender.
order: 30
sources:
  - aws-sdk-v2/build.gradle.kts
  - aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/service/AwsClientFactory.java
  - aws-common/src/main/java/io/micronaut/aws/AWSConfiguration.java
  - aws-cloudwatch-logging/src/main/java/io/micronaut/aws/cloudwatch/logging/CloudWatchLoggingAppender.java
  - aws-sdk-v1/src/main/java/io/micronaut/aws/sdk/v1/AWSClientConfiguration.java
---

# AWS SDK integration, common and CloudWatch logging

## aws-common and aws-ua

`aws-common` defines `AWSConfiguration.PREFIX = "aws"` (root of all `aws.*` properties) and EC2 instance metadata resolution in package `io.micronaut.discovery.cloud.aws` (`AmazonComputeInstanceMetadataResolver`, `AmazonEC2InstanceMetadata`, `EC2MetadataKeys`). `aws-ua` provides `UserAgentProvider`, whose value the SDK factories and the custom runtime send as user agent.

## aws-sdk-v2

Package `io.micronaut.aws.sdk.v2`:

- `CredentialsAndRegionFactory`, `EnvironmentAwsCredentialsProvider`, `EnvironmentAwsRegionProvider`: credentials and region taken from Micronaut properties (`aws.access-key-id`, `aws.secret-access-key`, `aws.region`, etc.) before falling back to the SDK default chain.
- `service.AwsClientFactory` and one factory per service in `service.<name>`: `s3`, `dynamodb`, `sqs`, `sns`, `ses`, `ssm`, `secretsmanager`, `servicediscovery`, `cloudwatchlogs`, `lambda`, `gatewaymanagement`. Sync and async clients become singleton beans; per-service settings live in `AWSServiceConfiguration`/`AWSServiceConfigurationProperties` (and `S3ConfigurationProperties`). Subclassing a factory and annotating the method `@Singleton` is the documented override route.
- `client.*`: HTTP client factories `apache`, `apache5`, `netty`, `crt`, `urlConnection`, each with a `*ClientConfiguration` bound to a property prefix (`apache-client`, `netty-client`, `crt-client`, `url-connection-client`). The matching SDK library must be on the classpath because all are `compileOnly` in `aws-sdk-v2/build.gradle.kts`.

The module applies the AWS SDK v2 BOM (`libs.boms.aws.java.sdk.v2`) as an `api` platform.

## aws-sdk-v1

Legacy: `EnvironmentAWSCredentialsProvider` and `AWSClientConfiguration` (`@ConfigurationProperties("client")`). Used by `function-client-aws`.

## aws-cloudwatch-logging

`CloudWatchLoggingAppender` (logback `AppenderBase<ILoggingEvent>`, marked `@Internal`) batches events from a `BlockingDeque` and calls `PutLogEvents`, creating the log group and stream by default (`createGroupAndStream`), with retry on `InvalidSequenceTokenException`. Defaults: queue size 128, max batch 128, publish period 100. It can chain an emergency appender (`AppenderAttachable`) and supports a logger-name blacklist to avoid logging loops. `CloudWatchJsonFormatter` and `CloudWatchLoggingClient` complete it. It is configured in `logback.xml`, not via Micronaut properties.

Related: [Lambda functions](lambda-functions.md), [Distributed configuration](distributed-configuration.md).
