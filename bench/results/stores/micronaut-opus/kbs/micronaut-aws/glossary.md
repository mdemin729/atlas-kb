---
title: Glossary
summary: Definitions of AWS, Lambda, Micronaut and project-specific terms used in micronaut-aws - payload v1/v2, custom runtime, Runtime API, CustomPojoSerializer, SerdeImport, config import, bootstrap context, and more.
order: 130
sources:
  - function-aws/src/main/java/io/micronaut/function/aws/MicronautLambdaContext.java
  - function-aws-custom-runtime/src/main/java/io/micronaut/function/aws/runtime/AwsLambdaRuntimeApi.java
  - aws-lambda-events-serde/src/main/java/io/micronaut/aws/lambda/events/serde/SerdeCustomPojoSerializer.java
  - aws-distributed-configuration/src/main/java/io/micronaut/aws/distributedconfiguration/imports/AwsConfigImportContextFactory.java
---

# Glossary

| Term | Meaning in this repository |
|---|---|
| **`lambda` environment** | Micronaut environment name `MicronautLambdaContext.ENVIRONMENT_LAMBDA`, activated (with `function`) by `LambdaApplicationContextBuilder`. Use `@Requires(env = "lambda")` for Lambda-only beans |
| **`ec2` environment** | Micronaut's `Environment.AMAZON_EC2`; required by Parameter Store (legacy client), service discovery and the EC2 metadata resolver |
| **Handler** | The class AWS Lambda instantiates and calls (`RequestHandler` or `RequestStreamHandler`). In this repo: `MicronautRequestHandler` subclasses, `MicronautRequestStreamHandler`, the API Gateway/ALB `*Function` classes, `AlexaFunction` |
| **Payload v1 / v2** | API Gateway Lambda proxy formats. v1 = REST API `APIGatewayProxyRequestEvent` (package `...proxy.payload1`); v2 = HTTP API `APIGatewayV2HTTPEvent` (package `...proxy.payload2`) |
| **ALB** | Application Load Balancer; Lambda targets receive `ApplicationLoadBalancerRequestEvent` (package `...proxy.alb`) |
| **Managed runtime** | AWS-provided Java runtime that loads the handler class in a JVM |
| **Custom runtime** | A `provided` Lambda runtime where your own executable (`bootstrap`) polls the Runtime API; implemented by `AbstractMicronautLambdaRuntime`, typically for GraalVM native images |
| **Runtime API** | Lambda's HTTP API at `AWS_LAMBDA_RUNTIME_API` with `/2018-06-01/runtime/invocation/next`, `.../{requestId}/response`, `.../{requestId}/error`, `/2018-06-01/runtime/init/error` |
| **Cold start** | First invocation in a new execution environment; the context is built in the handler constructor with eager singletons to front-load this cost |
| **`AfterExecutionEvent`** | Application event fired after each handler execution (success or failure); listeners must be synchronous |
| **MDC** | SLF4J Mapped Diagnostic Context, populated per invocation with `AWSRequestId`, `AWSFunctionName`, ..., `AWS-XRAY-TRACE-ID` |
| **X-Ray trace id** | Read from `_X_AMZN_TRACE_ID` or system property `com.amazonaws.xray.traceHeader`; the custom runtime sets the latter from `Lambda-Runtime-Trace-Id` |
| **`CustomPojoSerializer`** | Lambda Java runtime SPI for (de)serialising handler input/output; implemented by `JsonMapperCustomPojoSerializer` and `SerdeCustomPojoSerializer` |
| **`@SerdeImport`** | Micronaut Serde annotation that generates serializers for third-party classes (here: `aws-lambda-java-events` POJOs) without reflection |
| **`ServletHttpHandler` / `ServletExchange`** | Abstractions from `micronaut-servlet` that adapt a native request/response pair to Micronaut's HTTP pipeline; reused for Lambda events |
| **`BinaryTypeConfiguration`** | `micronaut-function` setting deciding which response content types are Base64-encoded in proxy responses |
| **SDK HTTP client** | AWS SDK v2's pluggable transport: `SdkHttpClient` (URLConnection, Apache 4, Apache 5, CRT) and `SdkAsyncHttpClient` (Netty, CRT) |
| **Endpoint override** | `aws.services.<service>.endpoint-override` URI applied to an SDK client builder, e.g. for LocalStack |
| **User-Agent provider** | `UserAgentProvider` bean; the generated one returns `micronaut/<version>` and is appended to SDK and Runtime API requests |
| **Distributed configuration** | Loading configuration properties from a remote store (Secrets Manager, Parameter Store) |
| **Config import** | Micronaut 5 mechanism `micronaut.config.import=<provider>:<path>`; providers here are `parameterstore` and `aws-secretsmanager` |
| **Bootstrap context / `ConfigurationClient`** | Pre-5.0 Micronaut mechanism for distributed config; the AWS clients still exist but log deprecation warnings |
| **Import child context** | Minimal, short-lived `ApplicationContext` created by `AwsConfigImportContextFactory` to obtain SDK clients during config import |
| **Common application name** | `application` by default; shared config path searched in addition to the app-specific one (`/config/application/`) |
| **Cloud Map / Route 53 auto naming** | AWS service registry used by `aws-service-discovery`; internal service id constant `route53` |
| **Emergency appender** | Logback appender attached to `CloudWatchLoggingAppender` that receives events when sending to CloudWatch fails |
| **Skill** | An Alexa skill; `AlexaSkill`/`Skill` beans built from handler/interceptor beans per `alexa.skills.<name>` |
| **SSML** | Speech Synthesis Markup Language; `io.micronaut.aws.alexa.ssml.Ssml` builds it |
| **Flash briefing** | Alexa news-feed skill type; `FlashBriefingItem` models an item |
| **TCK** | Micronaut HTTP server Technology Compatibility Kit, run against each Lambda HTTP adapter |
| **BOM** | Bill of materials (`micronaut-aws-bom`) aligning module versions |
