---
title: Architecture
summary: Context, module map and design decisions of the micronaut-aws Gradle multi-project (Lambda runtimes, AWS SDK factories, config sources, Alexa) and how directories map to modules.
order: 10
sources:
  - settings.gradle.kts
  - gradle.properties
  - aws-sdk-v2/build.gradle.kts
  - function-aws-api-proxy/build.gradle.kts
  - aws-bom/build.gradle.kts
---

# Architecture

`micronaut-aws` (Gradle root project `aws-parent`, group `io.micronaut.aws`, version `5.1.1`, see `gradle.properties`) is a collection of independently published Micronaut modules that integrate Micronaut applications with AWS. It is a library repository: nothing here is deployed as a service. Consumers add the modules as dependencies of their own Micronaut applications or Lambda functions.

## Context view

```mermaid
flowchart LR
    dev["Micronaut application / Lambda function author"]
    subgraph repo["micronaut-aws modules"]
        mods["Lambda runtimes, SDK factories, config sources, Alexa"]
    end
    dev -->|"adds Maven dependencies"| mods
    mods -->|"Lambda Runtime API, Invoke"| lambda["AWS Lambda"]
    mods -->|"SDK v2 clients"| aws["AWS services: S3, DynamoDB, SQS, SNS, SES, SSM, Secrets Manager, CloudWatch Logs, Cloud Map, API Gateway Management"]
    mods -->|"EC2 instance metadata"| ec2["EC2 metadata endpoint"]
    alexa["Alexa service"] -->|"POST skill requests"| mods
    gw["API Gateway / ALB"] -->|"proxy events"| mods
    mods -->|"extends"| core["Micronaut core, serde, servlet, security"]
```

External actors: API Gateway (REST payload v1, HTTP API payload v2) and Application Load Balancer deliver events to Lambda functions built from `function-aws-api-proxy`; Alexa posts to the `SkillController` of `aws-alexa-httpserver` or invokes `function-aws-alexa` as a Lambda; the AWS APIs are reached through AWS SDK v2 (v1 for a small legacy module).

## Module map

```mermaid
flowchart TD
    common["aws-common"]
    ua["aws-ua"]
    sdk2["aws-sdk-v2"]
    sdk1["aws-sdk-v1"]
    fn["function-aws"]
    proxy["function-aws-api-proxy"]
    proxytest["function-aws-api-proxy-test"]
    rt["function-aws-custom-runtime"]
    fnalexa["function-aws-alexa"]
    fc2["function-client-aws-v2"]
    fc1["function-client-aws"]
    dc["aws-distributed-configuration"]
    sm["aws-secretsmanager"]
    ps["aws-parameter-store"]
    sd["aws-service-discovery"]
    cw["aws-cloudwatch-logging"]
    alexa["aws-alexa"]
    alexahttp["aws-alexa-httpserver"]
    events["aws-lambda-events-serde"]
    sdk2 --> common
    sdk2 --> ua
    sdk1 --> common
    proxy --> fn
    proxytest --> proxy
    rt --> fn
    fnalexa --> alexa
    fc2 --> sdk2
    sm --> dc
    ps --> sd
    events --> fn
    alexahttp --> alexa
```

Edges are drawn from the `projects.*` dependencies seen in the build files that were read (`aws-sdk-v2`, `function-aws-api-proxy`, `aws-lambda-events-serde`); the other edges are inferred from package imports and are not exhaustively verified.

| Module | Role | Page |
|---|---|---|
| `aws-common` | `aws.*` configuration prefix (`AWSConfiguration`), EC2 metadata resolution | [SDK and clients](components/aws-sdk-and-clients.md) |
| `aws-ua` | `UserAgentProvider` used to tag SDK and runtime calls | [SDK and clients](components/aws-sdk-and-clients.md) |
| `aws-sdk-v2` | Micronaut bean factories for AWS SDK v2 clients and HTTP clients (credentials chain, `AwsClientFactory`, `aws.services.*` endpoint overrides) | [SDK and clients](components/aws-sdk-and-clients.md) |
| `aws-sdk-v1` | Legacy credentials provider and `client.*` configuration | [SDK and clients](components/aws-sdk-and-clients.md) |
| `aws-cloudwatch-logging` | Logback appender writing to CloudWatch Logs | [SDK and clients](components/aws-sdk-and-clients.md) |
| `aws-apigateway` | Stage resolution helpers for API Gateway | [Lambda functions](components/lambda-functions.md) |
| `function-aws`, `function-aws-api-proxy`, `function-aws-api-proxy-test`, `function-aws-custom-runtime` | Lambda handlers (`AfterExecutionEvent`, MDC), servlet-based HTTP proxy for API Gateway v1/v2 and ALB, custom runtime Runtime API loop | [Lambda functions](components/lambda-functions.md) |
| `function-client-aws`, `function-client-aws-v2` | `@FunctionClient` invoker for Lambda | [Lambda functions](components/lambda-functions.md) |
| `aws-lambda-events-serde` | `@SerdeImport` registrations for `aws-lambda-java-events` types plus a `CustomPojoSerializer` SPI implementation (depends on `function-aws`) | [Events serde](components/lambda-events-serde.md) |
| `aws-distributed-configuration`, `aws-secretsmanager`, `aws-parameter-store`, `aws-service-discovery` | Configuration sources and service registry | [Distributed configuration](components/distributed-configuration.md) |
| `aws-alexa`, `aws-alexa-httpserver`, `function-aws-alexa` | Alexa skills: skill assembly and locale/SSML helpers, `POST /alexa` controller with request verification, Lambda stream handler | [Alexa](components/alexa.md) |
| `aws-bom` | Maven BOM for all modules | [Development](development.md) |
| `test-suite*` | Integration/compat test projects (not published) | [Development](development.md) |

## Key design decisions

- **One artifact per capability.** Every integration is a separate module so applications depend only on what they use. Published artifact names follow `micronaut-<module>` (`useStandardizedProjectNames` in `settings.gradle.kts`; the Gradle accessor `projects.micronautAwsCommon` confirms the naming).
- **AWS SDK as `compileOnly`.** `aws-sdk-v2/build.gradle.kts` declares every service client and HTTP client library as `compileOnly`; the user adds the ones they need and the matching factory activates through `@Requires`. This keeps the dependency footprint and GraalVM native image small.
- **Pluggable SDK HTTP client.** Separate factory packages exist for URL connection, Apache (4 and 5), Netty and AWS CRT clients, selected by which library is on the classpath.
- **HTTP on Lambda reuses the servlet layer.** `function-aws-api-proxy` builds on `micronaut-servlet` (`ServletHttpHandler`) so controllers run unchanged behind API Gateway or ALB; there is no embedded network server.
- **Custom runtime without a runtime dependency on a server.** `AbstractMicronautLambdaRuntime` implements the Lambda Runtime API loop itself with Micronaut's HTTP client and carries `@TypeHint` metadata for GraalVM native images.
- **Configuration import.** Secrets Manager and Parameter Store provide `micronaut.config.import` importers; the older bootstrap-context `ConfigurationClient` implementations remain but log a deprecation warning (`LegacyConfigClientDeprecationLogger`).
- **Build conventions** come from the shared Micronaut build plugins (`io.micronaut.build.internal.aws-module`, `io.micronaut.build.shared.settings`); Java 25 is the CI JDK.

## Directory layout

Top-level directories are Gradle subprojects (one per row above). Other locations: `src/main/docs/guide` (AsciiDoc user guide), `buildSrc` (convention plugin `aws-module`), `.github/workflows` (CI), `.agents`/`.clinerules` (AI-assistant guidance for contributors, not runtime code).

See also: [Interfaces](interfaces.md), [Flows](flows.md), [Development](development.md).
