---
title: Micronaut AWS
summary: Java library set (io.micronaut.aws) integrating Micronaut with AWS - Lambda handlers, API Gateway/ALB proxy, custom runtime, SDK v2 beans, Secrets Manager/Parameter Store config, Alexa.
order: 0
sources:
  - README.md
  - settings.gradle.kts
  - gradle.properties
  - gradle/libs.versions.toml
---

# Micronaut AWS

micronaut-aws ("Provides integration between Micronaut and Amazon Web Services (AWS)", `gradle.properties`) is a library repository: it publishes about twenty Maven artifacts under group `io.micronaut.aws` (version 5.1.1 at this commit) that Micronaut applications add to run on and talk to AWS. Nothing here is deployed on its own; all code runs inside a user's application.

The largest area is **AWS Lambda**: base handler classes that bootstrap a Micronaut `ApplicationContext` for Lambda, adapters that run ordinary Micronaut controllers behind API Gateway (REST payload v1, HTTP API payload v2) and Application Load Balancers via the `micronaut-servlet` abstraction, a Java implementation of the Lambda Runtime API loop for custom runtimes and GraalVM native images, and Micronaut Serde support for the AWS Lambda event classes.

The second area is **AWS SDK integration**: credentials and region chains that read Micronaut configuration, automatic selection of the SDK v2 HTTP client (URLConnection, Apache 4/5, Netty, CRT), and injectable client beans for S3, DynamoDB, SES, SNS, SQS, SSM, Secrets Manager, Cloud Map, CloudWatch Logs, Lambda and the API Gateway Management API. On top of it sit distributed configuration from Secrets Manager and Parameter Store (via `micronaut.config.import`), Cloud Map service discovery, a CloudWatch Logs Logback appender and a `@FunctionClient` invoker for Lambda. A third area provides **Alexa** skill support, hosted either as a Lambda or as an HTTPS webhook.

Main technologies: Java 25, Micronaut 5.1, Gradle with Micronaut build plugins, AWS SDK for Java v2 (and v1 for legacy modules), `aws-lambda-java-core`/`-events`, Micronaut Serde and Servlet, Alexa Skills Kit SDK, Logback, Spock/JUnit 5 with Testcontainers LocalStack, GraalVM Native Build Tools.

```mermaid
flowchart LR
    app["Micronaut application<br/>(user code)"]
    subgraph mnaws["micronaut-aws artifacts"]
        lambda["Lambda handlers, API GW/ALB proxy,<br/>custom runtime"]
        sdk["SDK v2 client beans"]
        cfg["Config import, discovery,<br/>CloudWatch logging"]
        alexa["Alexa skills"]
    end
    awsLambda["AWS Lambda and API Gateway / ALB"]
    awsApis["AWS service APIs"]
    alexaSvc["Alexa service"]
    app -->|"depends on"| mnaws
    awsLambda -->|"invokes"| lambda
    sdk -->|"calls"| awsApis
    cfg -->|"reads / writes via SDK"| awsApis
    alexaSvc -->|"skill requests"| alexa
```

## Pages

- [Architecture](architecture.md) — C4-style structure of micronaut-aws: the published Gradle modules, how they depend on each other and on AWS, the design decisions behind them, and where each lives in the tree.
- [Interfaces](interfaces.md) — Everything crossing the boundary: the io.micronaut.aws Maven artifacts, the Alexa endpoint and config-import providers, and the AWS APIs, libraries and settings consumed.
- [Lambda handlers (function-aws)](components/lambda-handlers.md) — How MicronautRequestHandler and MicronautRequestStreamHandler bootstrap a context in Lambda, register the Lambda Context, fill MDC, publish AfterExecutionEvent, and serialize events.
- [API Gateway proxy (function-aws-api-proxy)](components/api-gateway-proxy.md) — How Micronaut controllers run behind API Gateway payload v1/v2 and ALB by adapting each event type to micronaut-servlet's ServletHttpHandler.
- [Custom runtime (function-aws-custom-runtime)](components/custom-runtime.md) — The Lambda Runtime API event loop: main() entry points, handler creation, request/response conversion, error reporting, X-Ray propagation; used for GraalVM native Lambdas.
- [AWS SDK integration](components/aws-sdk.md) — How SDK v2 clients become beans: credential and region chains, SDK HTTP client selection, per-service factories, endpoint overrides, User-Agent; plus SDK v1 and EC2 metadata.
- [Distributed configuration and discovery](components/distributed-configuration.md) — Loading properties from Secrets Manager and Parameter Store (config import and legacy clients), the /config/ naming and precedence, and Cloud Map discovery/registration.
- [Alexa support](components/alexa.md) — Assembling Alexa skills from beans and hosting them as a Lambda (AlexaFunction) or HTTPS webhook (SkillController with signature/timestamp verifiers).
- [CloudWatch logging](components/cloudwatch-logging.md) — How the Logback CloudWatchLoggingAppender batches events and ships them to CloudWatch Logs via a static bridge to the CloudWatchLogsClient bean.
- [Lambda function client](components/lambda-function-client.md) — How @FunctionClient interfaces invoke deployed Lambda functions through the Invoke API, configured under aws.lambda.functions.
- [Runtime flows](flows.md) — Sequence diagrams: HTTP request through API Gateway, custom-runtime event loop, Secrets Manager config import, @FunctionClient invocation.
- [Development](development.md) — Building and testing: Gradle convention plugins, Java 25/GraalVM, test-suite projects (TCK, native, per-HTTP-client, LocalStack), CI workflows, publishing.
- [Glossary](glossary.md) — AWS, Lambda, Micronaut and project-specific terms: payload v1/v2, custom runtime, Runtime API, CustomPojoSerializer, SerdeImport, config import, and more.
