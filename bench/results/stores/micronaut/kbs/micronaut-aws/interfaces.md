---
title: Interfaces
summary: Maven artifacts, HTTP endpoint and Lambda entry points that micronaut-aws provides, and the AWS services, Micronaut modules and config it consumes.
order: 20
provides:
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-common"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-sdk-v2"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-sdk-v1"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-cloudwatch-logging"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-distributed-configuration"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-secretsmanager"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-parameter-store"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-service-discovery"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-alexa"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-alexa-httpserver"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-apigateway"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-lambda-events-serde"
  - kind: package
    name: "io.micronaut.aws:micronaut-function-aws"
  - kind: package
    name: "io.micronaut.aws:micronaut-function-aws-api-proxy"
  - kind: package
    name: "io.micronaut.aws:micronaut-function-aws-api-proxy-test"
  - kind: package
    name: "io.micronaut.aws:micronaut-function-aws-custom-runtime"
  - kind: package
    name: "io.micronaut.aws:micronaut-function-aws-alexa"
  - kind: package
    name: "io.micronaut.aws:micronaut-function-client-aws"
  - kind: package
    name: "io.micronaut.aws:micronaut-function-client-aws-v2"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-bom"
  - kind: http-endpoint
    name: "POST /alexa"
    note: Alexa skill webhook, path configurable via alexa controller properties
consumes:
  - kind: service
    name: "AWS Lambda Runtime API"
    note: Via AWS_LAMBDA_RUNTIME_API, /2018-06-01/runtime/invocation/next
  - kind: service
    name: "AWS Lambda"
    note: Invoke API through SDK for @FunctionClient
  - kind: service
    name: "AWS Secrets Manager"
  - kind: service
    name: "AWS Systems Manager Parameter Store"
  - kind: service
    name: "AWS Cloud Map"
  - kind: service
    name: "Amazon CloudWatch Logs"
  - kind: service
    name: "Amazon S3"
  - kind: service
    name: "Amazon DynamoDB"
  - kind: service
    name: "Amazon SQS"
  - kind: service
    name: "Amazon SNS"
  - kind: service
    name: "Amazon SES"
  - kind: service
    name: "Amazon API Gateway Management API"
  - kind: package
    name: "io.micronaut:micronaut-http-server"
  - kind: package
    name: "io.micronaut.servlet:micronaut-servlet-core"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-api"
  - kind: package
    name: "com.amazonaws:aws-lambda-java-events"
  - kind: package
    name: "software.amazon.awssdk:bom"
  - kind: package
    name: "com.amazon.alexa:ask-sdk"
---

# Interfaces

Coordinates: group `io.micronaut.aws` (`gradle.properties`); artifact ids follow `micronaut-<gradle module>`. The exact Maven artifact ids were inferred from the standardized-naming setting and the `projects.micronautAwsCommon` accessors, not read from a published POM. The consumed coordinates `io.micronaut:micronaut-http-server`, `io.micronaut.serde:micronaut-serde-api`, `com.amazonaws:aws-lambda-java-events`, `software.amazon.awssdk:bom` and `com.amazon.alexa:ask-sdk` are likewise inferred from the version-catalog aliases and imports.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `micronaut-aws-common`, `micronaut-aws-ua` | `aws.*` config prefix, EC2 metadata | `aws-common/src/main/java/io/micronaut/aws/AWSConfiguration.java` |
| package | `micronaut-aws-sdk-v2` | SDK v2 client and HTTP-client bean factories | `aws-sdk-v2/build.gradle.kts` |
| package | `micronaut-aws-sdk-v1` | Legacy credentials and config | `aws-sdk-v1/src/main/java/io/micronaut/aws/sdk/v1/AWSClientConfiguration.java` |
| package | `micronaut-aws-cloudwatch-logging` | Logback appender | `aws-cloudwatch-logging/src/main/java/io/micronaut/aws/cloudwatch/logging/CloudWatchLoggingAppender.java` |
| package | `micronaut-aws-distributed-configuration`, `-secretsmanager`, `-parameter-store`, `-service-discovery` | Config sources and Cloud Map discovery | `settings.gradle.kts` |
| package | `micronaut-aws-alexa`, `-alexa-httpserver`, `micronaut-function-aws-alexa` | Alexa skill support | `settings.gradle.kts` |
| package | `micronaut-function-aws`, `-api-proxy`, `-api-proxy-test`, `-custom-runtime`, `micronaut-function-client-aws`, `-v2` | Lambda handlers, proxy, runtime, function client | `settings.gradle.kts` |
| package | `micronaut-aws-lambda-events-serde` | Serde for Lambda events | `aws-lambda-events-serde/build.gradle.kts` |
| package | `micronaut-aws-bom` | BOM | `aws-bom/build.gradle.kts` |
| http-endpoint | `POST /alexa` | `SkillController`, enabled unless `...enabled=false` | `aws-alexa-httpserver/src/main/java/io/micronaut/aws/alexa/httpserver/controllers/SkillController.java` |
| other | Lambda handler classes | `ApiGatewayProxyRequestEventFunction`, `APIGatewayV2HTTPEventFunction`, `ApplicationLoadBalancerFunction`, `AlexaFunction`, `MicronautLambdaRuntime` (set as the Lambda handler or runtime main class) | `function-aws-api-proxy/src/main/java/io/micronaut/function/aws/proxy/payload1/ApiGatewayProxyRequestEventFunction.java` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | AWS Lambda Runtime API | `AWS_LAMBDA_RUNTIME_API` host; `/2018-06-01/runtime/invocation/next`, `.../response`, `.../error`, `/2018-06-01/runtime/init/error` | `function-aws-custom-runtime/src/main/java/io/micronaut/function/aws/runtime/AwsLambdaRuntimeApi.java` |
| service | AWS Lambda | `InvokeRequest` | `function-client-aws-v2/src/main/java/io/micronaut/function/client/aws/v2/AwsLambdaFunctionExecutor.java` |
| service | AWS Secrets Manager | secrets read at config time | `aws-secretsmanager/src/main/java/io/micronaut/aws/secretsmanager/imports/SecretsManagerPropertySourceImporter.java` |
| service | AWS Systems Manager Parameter Store | `SsmAsyncClient` | `aws-parameter-store/src/main/java/io/micronaut/discovery/aws/parameterstore/AWSParameterStoreConfigClient.java` |
| service | AWS Cloud Map | registration and discovery | `aws-service-discovery/src/main/java/io/micronaut/discovery/aws/servicediscovery/AwsServiceDiscoveryConfiguration.java` |
| service | Amazon CloudWatch Logs | `PutLogEvents`, `CreateLogGroup` | `aws-cloudwatch-logging/src/main/java/io/micronaut/aws/cloudwatch/logging/CloudWatchLoggingAppender.java` |
| service | S3, DynamoDB, SQS, SNS, SES, API Gateway Management | client factories only | `aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/service/` |
| package | `micronaut-servlet-core`, `micronaut-http-server`, `micronaut-http-client-core`, reactor, security (compileOnly) | proxy base | `function-aws-api-proxy/build.gradle.kts` |
| package | `micronaut-serde-api`, `aws-lambda-java-events`, `aws-lambda-java-serialization` | events serde | `aws-lambda-events-serde/build.gradle.kts` |
| package | AWS SDK v2 BOM | api platform | `aws-sdk-v2/build.gradle.kts` |
| package | Alexa Skills Kit SDK (`com.amazon.ask`) | skills | `function-aws-alexa/src/main/java/io/micronaut/function/aws/alexa/AlexaFunction.java` |
| other | Config: `aws.access-key-id`, `aws.secret-access-key`, `aws.session-token`, `aws.region`, `aws.secretsmanager.*`, `aws.distributed-configuration.*`, `aws.service-discovery.*`, `aws.client.system-manager.parameterstore.*`, `alexa.*` | names only | `aws-secretsmanager/.../SecretsManagerConfigurationProperties.java` |
| other | Env vars: `AWS_LAMBDA_RUNTIME_API`, `_HANDLER`, `_X_AMZN_TRACE_ID` | Lambda environment | `function-aws-custom-runtime/.../ReservedRuntimeEnvironmentVariables.java` |
