---
title: Architecture
summary: C4-style structure of micronaut-aws - the published Gradle modules, how they depend on each other and on AWS, the design decisions behind them, and where each lives in the tree.
order: 10
sources:
  - settings.gradle.kts
  - gradle.properties
  - gradle/libs.versions.toml
  - buildSrc/src/main/groovy/io.micronaut.build.internal.aws-module.gradle
  - aws-sdk-v2/build.gradle.kts
  - function-aws/build.gradle.kts
  - function-aws-api-proxy/build.gradle.kts
  - function-aws-custom-runtime/build.gradle.kts
  - aws-distributed-configuration/src/main/java/io/micronaut/aws/distributedconfiguration/imports/AwsConfigImportContextFactory.java
---

# Architecture

micronaut-aws is a **multi-module library**, not a deployable service. It is a set of Maven artifacts (group `io.micronaut.aws`, version `5.1.1` per `gradle.properties`) that Micronaut applications add to their build to run on AWS Lambda, call AWS services through the AWS SDK, load configuration from AWS stores, register in AWS Cloud Map, ship logs to CloudWatch and implement Alexa skills. Nothing in this repository runs by itself; every runtime path executes inside a user's application.

## Context view

```mermaid
flowchart LR
    dev["Application developer<br/>(Micronaut app)"]
    subgraph lib["micronaut-aws modules (in the app classpath)"]
        mnaws["Micronaut AWS integration"]
    end
    lambda["AWS Lambda<br/>(managed runtime or Runtime API)"]
    apigw["API Gateway REST / HTTP API<br/>and Application Load Balancer"]
    awsapis["AWS service APIs<br/>S3, DynamoDB, SES, SNS, SQS, SSM,<br/>Secrets Manager, Cloud Map, CloudWatch Logs, Lambda"]
    imds["EC2 instance metadata<br/>169.254.169.254"]
    alexa["Alexa Skills Kit service"]
    mncore["Micronaut core, servlet, serde,<br/>discovery-client, security"]

    dev -->|"depends on artifacts"| mnaws
    apigw -->|"proxy events"| lambda
    lambda -->|"invokes handler"| mnaws
    mnaws -->|"SDK v2 / v1 calls"| awsapis
    mnaws -->|"reads metadata"| imds
    alexa -->|"skill requests (Lambda or HTTPS POST)"| mnaws
    mnaws -->|"builds on"| mncore
```

The users are developers of Micronaut applications. The external systems are AWS itself (Lambda, API Gateway, ALB, the service APIs, EC2 metadata) and the Alexa Skills Kit. Internally the library builds on other Micronaut projects whose version catalogs are imported in `settings.gradle.kts` (`micronaut-servlet`, `micronaut-serde`, `micronaut-discovery-client`, `micronaut-security`, `micronaut-reactor`, `micronaut-validation`, and others).

## Container / component view

Each box below is a published Gradle module (artifact id = `micronaut-` + directory name, because `useStandardizedProjectNames` is enabled in `settings.gradle.kts`).

```mermaid
flowchart TD
    subgraph lambdaRt["Lambda runtime adapters"]
        fa["function-aws<br/>MicronautRequestHandler"]
        proxy["function-aws-api-proxy<br/>API GW v1/v2 + ALB"]
        crt["function-aws-custom-runtime<br/>Runtime API loop"]
        serde["aws-lambda-events-serde"]
        alexafn["function-aws-alexa"]
    end
    subgraph sdk["AWS SDK integration"]
        common["aws-common<br/>AWSConfiguration, EC2 metadata"]
        ua["aws-ua<br/>UserAgentProvider"]
        sdk2["aws-sdk-v2<br/>client factories"]
        sdk1["aws-sdk-v1"]
    end
    subgraph cfg["Configuration and discovery"]
        dist["aws-distributed-configuration"]
        sm["aws-secretsmanager"]
        ps["aws-parameter-store"]
        sd["aws-service-discovery"]
    end
    subgraph other["Other features"]
        cw["aws-cloudwatch-logging"]
        fc2["function-client-aws-v2"]
        fc1["function-client-aws"]
        alexa["aws-alexa"]
        alexahttp["aws-alexa-httpserver"]
        apigw["aws-apigateway"]
    end
    proxy --> fa
    serde --> fa
    alexafn --> fa
    alexafn --> alexa
    alexahttp --> alexa
    crt -.->|"compileOnly"| proxy
    crt --> ua
    sdk2 --> common
    sdk2 --> ua
    sdk1 --> common
    dist --> common
    sm --> sdk2
    sm --> dist
    ps --> sdk2
    ps --> sd
    ps --> dist
    sd --> sdk2
    cw --> sdk2
    fc2 --> sdk2
    fc1 --> sdk1
    apigw -.->|"compileOnly"| proxy
```

| Group | Modules | Role | Component page |
|---|---|---|---|
| Lambda handlers | `function-aws`, `function-aws-test`, `aws-lambda-events-serde` | Base `RequestHandler`/`RequestStreamHandler` classes, Lambda environment, serializer SPI, JUnit extension | [Lambda handlers](components/lambda-handlers.md) |
| HTTP on Lambda | `function-aws-api-proxy`, `function-aws-api-proxy-test`, `aws-apigateway` | Runs Micronaut controllers behind API Gateway (payload v1/v2) and ALB | [API Gateway proxy](components/api-gateway-proxy.md) |
| Custom runtime | `function-aws-custom-runtime` | `main()` entry points polling the Lambda Runtime API; used for GraalVM native images | [Custom runtime](components/custom-runtime.md) |
| SDK | `aws-sdk-v2`, `aws-sdk-v1`, `aws-common`, `aws-ua` | Credentials/region chains, HTTP client selection, service client beans | [AWS SDK integration](components/aws-sdk.md) |
| Config and discovery | `aws-distributed-configuration`, `aws-secretsmanager`, `aws-parameter-store`, `aws-service-discovery` | Property sources from Secrets Manager / Parameter Store; Route 53 / Cloud Map discovery | [Distributed configuration and discovery](components/distributed-configuration.md) |
| Logging | `aws-cloudwatch-logging` | Logback appender pushing to CloudWatch Logs | [CloudWatch logging](components/cloudwatch-logging.md) |
| Invoking Lambdas | `function-client-aws-v2`, `function-client-aws` | `@FunctionClient` invoker backed by the Lambda API | [Lambda function client](components/lambda-function-client.md) |
| Alexa | `aws-alexa`, `aws-alexa-httpserver`, `function-aws-alexa` | Skill builders, SSML, verification, Lambda and HTTP hosting | [Alexa](components/alexa.md) |
| BOM | `aws-bom` | `micronaut-aws-bom` aligning all module versions | [Development](development.md) |

## Key design decisions

### Bean-driven, conditional activation
Almost every feature is a Micronaut bean guarded by `@Requires` (class presence, property, environment or bean). Examples: service-client factories in `aws-sdk-v2` compile against AWS SDK service modules as `compileOnly` (`aws-sdk-v2/build.gradle.kts`) so a client bean exists only when the application adds, say, `software.amazon.awssdk:s3`. EC2-only features require `Environment.AMAZON_EC2` (`AWSParameterStoreConfigClient`, `AwsServiceDiscoveryClient`). The consequence: adding a dependency switches a feature on, and many features are inert by default (Parameter Store and service discovery default to `enabled=false`).

### Lambda cold start shapes the handler design
`LambdaApplicationContextBuilder` (`function-aws/src/main/java/io/micronaut/function/aws/LambdaApplicationContextBuilder.java`) activates the `function` and `lambda` environments and eagerly initialises configuration and singletons, so work happens during Lambda init rather than on the first request. Handlers build one `ApplicationContext` in the constructor and reuse it across invocations; `MicronautRequestStreamHandler.close()` intentionally does not close the context.

### HTTP on Lambda reuses the servlet abstraction
Instead of a bespoke HTTP stack, `function-aws-api-proxy` implements `micronaut-servlet`'s `ServletHttpHandler`/`ServletExchange` for API Gateway and ALB event types. Controllers, filters, binders and error handling work as on a normal server, and the same TCK suite (`test-suite-http-server-tck-*`) is run against each event format.

### Avoiding reflection for GraalVM and serialization
`aws-lambda-events-serde` provides `@SerdeImport` declarations for the `com.amazonaws:aws-lambda-java-events` classes, plus a `CustomPojoSerializer` SPI implementation so the Lambda runtime deserialises with Micronaut Serde instead of Jackson reflection. `AbstractMicronautLambdaRuntime` carries `@TypeHint`s for event classes used in native images.

### Child contexts for config import (5.0+)
The newer `micronaut.config.import` path (`ParameterStorePropertySourceImporter`, `SecretsManagerPropertySourceImporter`) builds an isolated, short-lived `ApplicationContext` via `AwsConfigImportContextFactory` restricted to a whitelist of packages, loads properties, and closes it. The legacy bootstrap `ConfigurationClient` beans still exist but log a deprecation warning.

### Consistent User-Agent
`aws-ua` generates `GeneratedUserAgentProvider` at build time (`micronaut/<micronaut version>`); SDK v2 clients append it as a user-agent suffix and the custom runtime sends it to the Runtime API.

## Directory layout

| Path | What it contains |
|---|---|
| `aws-*/`, `function-*/` | Published library modules (`src/main/java`, tests in `src/test/groovy` or `src/test/java`) |
| `aws-bom/` | Bill of materials |
| `test-suite*/` | Non-published integration test projects: Java/Groovy/Kotlin suites, GraalVM native tests, HTTP server TCK per event format, one suite per SDK HTTP client implementation |
| `buildSrc/` | Convention plugins (`io.micronaut.build.internal.aws-*`) and `UserAgentProviderGeneratorTask` |
| `src/main/docs/guide/` | Asciidoc user guide sources (`toc.yml`) |
| `gradle/libs.versions.toml` | Version catalog (Micronaut, AWS SDK v1/v2, Lambda libraries, Alexa SDK) |
| `.github/workflows/` | CI, snapshot publishing, release, GraalVM jobs |

See [Development](development.md) for build details and [Interfaces](interfaces.md) for everything that crosses the repository boundary.
