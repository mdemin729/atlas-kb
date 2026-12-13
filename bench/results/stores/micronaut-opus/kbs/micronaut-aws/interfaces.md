---
title: Interfaces
summary: Everything crossing the micronaut-aws boundary - the io.micronaut.aws Maven artifacts, the Alexa endpoint and config-import providers it offers, and the AWS APIs, libraries and settings it consumes.
order: 20
sources:
  - settings.gradle.kts
  - gradle.properties
  - gradle/libs.versions.toml
  - function-aws-custom-runtime/src/main/java/io/micronaut/function/aws/runtime/AwsLambdaRuntimeApi.java
  - function-aws-custom-runtime/src/main/java/io/micronaut/function/aws/runtime/ReservedRuntimeEnvironmentVariables.java
  - aws-alexa-httpserver/src/main/java/io/micronaut/aws/alexa/httpserver/controllers/SkillController.java
  - aws-parameter-store/src/main/java/io/micronaut/discovery/aws/parameterstore/imports/ParameterStorePropertySourceImporter.java
  - aws-secretsmanager/src/main/java/io/micronaut/aws/secretsmanager/imports/SecretsManagerPropertySourceImporter.java
  - aws-common/src/main/java/io/micronaut/discovery/cloud/aws/AmazonMetadataConfiguration.java
provides:
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-bom"
    note: BOM aligning all micronaut-aws module versions
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-common"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-ua"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-sdk-v1"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-sdk-v2"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-distributed-configuration"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-secretsmanager"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-parameter-store"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-service-discovery"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-cloudwatch-logging"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-apigateway"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-lambda-events-serde"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-alexa"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-alexa-httpserver"
  - kind: package
    name: "io.micronaut.aws:micronaut-function-aws"
  - kind: package
    name: "io.micronaut.aws:micronaut-function-aws-alexa"
  - kind: package
    name: "io.micronaut.aws:micronaut-function-aws-api-proxy"
  - kind: package
    name: "io.micronaut.aws:micronaut-function-aws-api-proxy-test"
  - kind: package
    name: "io.micronaut.aws:micronaut-function-aws-custom-runtime"
  - kind: package
    name: "io.micronaut.aws:micronaut-function-aws-test"
  - kind: package
    name: "io.micronaut.aws:micronaut-function-client-aws"
  - kind: package
    name: "io.micronaut.aws:micronaut-function-client-aws-v2"
  - kind: http-endpoint
    name: "POST /alexa"
    note: Alexa skill webhook in apps using aws-alexa-httpserver; path configurable via alexa.endpoint.path
  - kind: other
    name: "parameterstore"
    note: micronaut.config.import provider id for AWS Parameter Store
  - kind: other
    name: "aws-secretsmanager"
    note: micronaut.config.import provider id for AWS Secrets Manager
consumes:
  - kind: package
    name: "io.micronaut:micronaut-function"
  - kind: package
    name: "io.micronaut:micronaut-function-client"
  - kind: package
    name: "io.micronaut:micronaut-http-server"
  - kind: package
    name: "io.micronaut:micronaut-http-client-core"
  - kind: package
    name: "io.micronaut:micronaut-json-core"
  - kind: package
    name: "io.micronaut:micronaut-jackson-databind"
  - kind: package
    name: "io.micronaut:micronaut-discovery-core"
  - kind: package
    name: "io.micronaut.servlet:micronaut-servlet-core"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-api"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jackson"
  - kind: package
    name: "io.micronaut.discovery:micronaut-discovery-client"
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
  - kind: package
    name: "io.micronaut.validation:micronaut-validation"
  - kind: package
    name: "io.micronaut.security:micronaut-security"
    note: compileOnly, optional authentication fetcher in function-aws-api-proxy
  - kind: package
    name: "io.micronaut.test:micronaut-test-junit5"
    note: used by function-aws-test
  - kind: package
    name: "io.projectreactor:reactor-core"
  - kind: package
    name: "com.amazonaws:aws-lambda-java-core"
  - kind: package
    name: "com.amazonaws:aws-lambda-java-events"
  - kind: package
    name: "com.amazonaws:aws-lambda-java-serialization"
  - kind: package
    name: "com.amazonaws:aws-java-sdk-core"
  - kind: package
    name: "com.amazonaws:aws-java-sdk-lambda"
  - kind: package
    name: "software.amazon.awssdk:bom"
  - kind: package
    name: "software.amazon.awssdk:ssm"
  - kind: package
    name: "software.amazon.awssdk:secretsmanager"
  - kind: package
    name: "software.amazon.awssdk:servicediscovery"
  - kind: package
    name: "software.amazon.awssdk:cloudwatchlogs"
  - kind: package
    name: "software.amazon.awssdk:lambda"
  - kind: package
    name: "com.amazon.alexa:ask-sdk-core"
  - kind: package
    name: "com.amazon.alexa:ask-sdk-lambda-support"
  - kind: package
    name: "ch.qos.logback:logback-classic"
  - kind: package
    name: "ch.qos.logback.contrib:logback-json-classic"
  - kind: http-endpoint
    name: "GET /2018-06-01/runtime/invocation/next"
    note: AWS Lambda Runtime API, polled by the custom runtime
  - kind: http-endpoint
    name: "POST /2018-06-01/runtime/invocation/{requestId}/response"
  - kind: http-endpoint
    name: "POST /2018-06-01/runtime/invocation/{requestId}/error"
  - kind: http-endpoint
    name: "POST /2018-06-01/runtime/init/error"
  - kind: service
    name: "169.254.169.254"
    note: EC2 instance metadata service, read by aws-common on EC2
  - kind: service
    name: "s3.amazonaws.com"
    note: Alexa signing certificate chain download (path prefix /echo.api/)
  - kind: service
    name: "AWS Secrets Manager"
  - kind: service
    name: "AWS Systems Manager Parameter Store"
  - kind: service
    name: "AWS Cloud Map"
    note: servicediscovery API, Route 53 auto naming
  - kind: service
    name: "Amazon CloudWatch Logs"
  - kind: service
    name: "AWS Lambda"
    note: Invoke API via @FunctionClient
  - kind: datastore
    name: "/config/"
    note: default root prefix for Parameter Store parameters and Secrets Manager secret names
---

# Interfaces

micronaut-aws is a library, so its "provided" surface is mostly the set of Maven artifacts and the public Java APIs inside them. At run time (inside a user's application) it calls AWS service APIs, the Lambda Runtime API and the EC2 metadata endpoint, and it exposes one HTTP endpoint (the Alexa skill controller) when that module is present.

## Provides

### Published artifacts

All artifacts are in group `io.micronaut.aws` (`gradle.properties`); the artifact id is `micronaut-` + the directory name (`useStandardizedProjectNames` in `settings.gradle.kts`). Modules whose names start with `test-suite` are not published.

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.aws:micronaut-aws-bom` | Bill of materials | `aws-bom/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-aws-common` | `AWSConfiguration` (`aws.*`), EC2 `ComputeInstanceMetadataResolver` | `aws-common/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-aws-ua` | `UserAgentProvider`, generated `GeneratedUserAgentProvider` | `aws-ua/build.gradle` |
| package | `io.micronaut.aws:micronaut-aws-sdk-v1` | SDK v1 `AWSClientConfiguration`, `EnvironmentAWSCredentialsProvider` | `aws-sdk-v1/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-aws-sdk-v2` | Credentials/region chains, HTTP client factories, service client factories | `aws-sdk-v2/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-aws-distributed-configuration` | Base `AwsDistributedConfigurationClient`, `KeyValueFetcher`, import child-context factory | `aws-distributed-configuration/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-aws-secretsmanager` | Secrets Manager config client and `aws-secretsmanager` importer | `aws-secretsmanager/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-aws-parameter-store` | Parameter Store config client and `parameterstore` importer | `aws-parameter-store/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-aws-service-discovery` | Route 53 / Cloud Map `DiscoveryClient` and registration | `aws-service-discovery/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-aws-cloudwatch-logging` | Logback `CloudWatchLoggingAppender`, `CloudWatchJsonFormatter` | `aws-cloudwatch-logging/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-aws-apigateway` | `StageResolver`, `AmazonApiGatewayUtils` | `aws-apigateway/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-aws-lambda-events-serde` | `@SerdeImport`s for Lambda events, `SerdeCustomPojoSerializer` | `aws-lambda-events-serde/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-aws-alexa` | Skill builders, SSML builder, locale resolution | `aws-alexa/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-aws-alexa-httpserver` | `SkillController`, request verifiers | `aws-alexa-httpserver/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-function-aws` | `MicronautRequestHandler`, `MicronautRequestStreamHandler`, `AfterExecutionEvent` | `function-aws/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-function-aws-alexa` | `AlexaFunction` Lambda handler | `function-aws-alexa/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-function-aws-api-proxy` | `ApiGatewayProxyRequestEventFunction`, `APIGatewayV2HTTPEventFunction`, `ApplicationLoadBalancerFunction` | `function-aws-api-proxy/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-function-aws-api-proxy-test` | Embedded test server that feeds real HTTP into the v2 handler | `function-aws-api-proxy-test/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-function-aws-custom-runtime` | `MicronautLambdaRuntime` and siblings with `main()` | `function-aws-custom-runtime/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-function-aws-test` | `@MicronautLambdaTest` JUnit 5 extension | `function-aws-test/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-function-client-aws` | `@FunctionClient` invoker on SDK v1 | `function-client-aws/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-function-client-aws-v2` | `@FunctionClient` invoker on SDK v2 | `function-client-aws-v2/build.gradle.kts` |

### Runtime interfaces offered inside a host application

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `POST /alexa` | Alexa skill request webhook; path from `alexa.endpoint.path` (default `/alexa`), disabled by `alexa.endpoint.enabled=false`. Verifies `Signature` / `SignatureCertChainUrl` headers and timestamp | `aws-alexa-httpserver/src/main/java/io/micronaut/aws/alexa/httpserver/controllers/SkillController.java` |
| other | `parameterstore` | Provider id for `micronaut.config.import=parameterstore:/path` | `aws-parameter-store/src/main/java/io/micronaut/discovery/aws/parameterstore/imports/ParameterStorePropertySourceImporter.java` (registered via `META-INF/services/io.micronaut.context.env.PropertySourceImporter`) |
| other | `aws-secretsmanager` | Provider id for `micronaut.config.import=aws-secretsmanager:///path` | `aws-secretsmanager/src/main/java/io/micronaut/aws/secretsmanager/imports/SecretsManagerPropertySourceImporter.java` |
| other | Lambda handler classes | `io.micronaut.function.aws.proxy.payload1.ApiGatewayProxyRequestEventFunction`, `io.micronaut.function.aws.proxy.payload2.APIGatewayV2HTTPEventFunction`, `io.micronaut.function.aws.proxy.alb.ApplicationLoadBalancerFunction`, `io.micronaut.function.aws.alexa.AlexaFunction` — configured as the Lambda handler | `function-aws-api-proxy/src/main/java/...`, `function-aws-alexa/src/main/java/...` |
| cli | `main()` entry points | `io.micronaut.function.aws.runtime.MicronautLambdaRuntime`, `APIGatewayV2HTTPEventMicronautLambdaRuntime`, `ApplicationLoadBalancerMicronautLambdaRuntime` — used as the `bootstrap` main class of a custom runtime | `function-aws-custom-runtime/src/main/java/io/micronaut/function/aws/runtime/` |
| other | `AfterExecutionEvent` | In-process Micronaut application event published after each handler invocation | `function-aws/src/main/java/io/micronaut/function/aws/event/AfterExecutionEvent.java` |
| other | SPI `com.amazonaws.services.lambda.runtime.CustomPojoSerializer` | `io.micronaut.aws.lambda.events.serde.SerdeCustomPojoSerializer` registered for the Lambda Java runtime | `aws-lambda-events-serde/src/main/resources/META-INF/services/com.amazonaws.services.lambda.runtime.CustomPojoSerializer` |
| other | MDC keys | `AWSRequestId`, `AWSFunctionName`, `AWSFunctionVersion`, `AWSFunctionArn`, `AWSFunctionMemoryLimit`, `AWSFunctionRemainingTime`, `AWS-XRAY-TRACE-ID` | `function-aws/src/main/java/io/micronaut/function/aws/DefaultDiagnosticInfoPopulator.java` |

## Consumes

### AWS and external endpoints

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /2018-06-01/runtime/invocation/next` | Long-poll for the next event, host from `AWS_LAMBDA_RUNTIME_API` | `function-aws-custom-runtime/src/main/java/io/micronaut/function/aws/runtime/AwsLambdaRuntimeApi.java` |
| http-endpoint | `POST /2018-06-01/runtime/invocation/{requestId}/response` | Handler result | same |
| http-endpoint | `POST /2018-06-01/runtime/invocation/{requestId}/error` | Invocation error (`AwsLambdaRuntimeApiError`) | same |
| http-endpoint | `POST /2018-06-01/runtime/init/error` | Initialisation error | same |
| service | `169.254.169.254` | EC2 instance identity document and `meta-data/`; URL overridable via `micronaut.application.ec2.metadata.*` | `aws-common/src/main/java/io/micronaut/discovery/cloud/aws/AmazonMetadataConfiguration.java`, `EC2MetadataKeys.java` |
| service | `s3.amazonaws.com` | Alexa signing cert chain URL must be `https://s3.amazonaws.com/echo.api/...`; cert SAN must be `echo-api.amazon.com` | `aws-alexa-httpserver/src/main/java/io/micronaut/aws/alexa/httpserver/verifiers/SkillRequestSignatureVerifier.java` |
| service | `AWS Secrets Manager` | `ListSecrets` (name filter) and `GetSecretValue` | `aws-secretsmanager/src/main/java/io/micronaut/aws/secretsmanager/SecretsManagerKeyValueFetcher.java` |
| service | `AWS Systems Manager Parameter Store` | `GetParameters`, `GetParametersByPath` via `SsmAsyncClient` | `aws-parameter-store/src/main/java/io/micronaut/discovery/aws/parameterstore/AWSParameterStoreConfigClient.java` |
| service | `AWS Cloud Map` | `ListInstances`, `ListServices`, `RegisterInstance`, `DeregisterInstance`, `GetOperation` | `aws-service-discovery/src/main/java/io/micronaut/discovery/aws/servicediscovery/` |
| service | `Amazon CloudWatch Logs` | `CreateLogGroup`, `CreateLogStream`, `DescribeLogStreams`, `PutLogEvents` | `aws-cloudwatch-logging/src/main/java/io/micronaut/aws/cloudwatch/logging/CloudWatchLoggingClient.java` |
| service | `AWS Lambda` | `Invoke` with function name / qualifier / client context | `function-client-aws-v2/src/main/java/io/micronaut/function/client/aws/v2/AwsLambdaFunctionExecutor.java` |
| other | Other SDK v2 services (optional) | S3, DynamoDB, SES, SNS, SQS, SSM, API Gateway Management API client beans are created only if the app adds the SDK module | `aws-sdk-v2/build.gradle.kts` (`compileOnly`) |
| datastore | `/config/` | Default root for Parameter Store paths (`aws.client.system-manager.parameterstore.root-hierarchy-path`) and Secrets Manager name prefixes (`aws.distributed-configuration.prefix`) | `AWSParameterStoreConfiguration.java`, `AwsDistributedConfigurationProperties.java` |

### Libraries

Runtime (`api`/`implementation`) dependencies, by module. Versions are in `gradle/libs.versions.toml`.

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-function` | Base executors for handlers | `function-aws/build.gradle.kts` |
| package | `com.amazonaws:aws-lambda-java-core` | `RequestHandler`, `Context` | `function-aws/build.gradle.kts` |
| package | `com.amazonaws:aws-lambda-java-events` | Event POJOs (API GW, ALB, SQS, ...) | `function-aws-api-proxy/build.gradle.kts`, `aws-lambda-events-serde/build.gradle.kts` |
| package | `com.amazonaws:aws-lambda-java-serialization` | Mixins reused by `@SerdeImport` | `aws-lambda-events-serde/build.gradle.kts` |
| package | `io.micronaut.servlet:micronaut-servlet-core` | `ServletHttpHandler` base for API GW/ALB | `function-aws-api-proxy/build.gradle.kts` |
| package | `io.micronaut:micronaut-http-server`, `io.micronaut:micronaut-http-client-core` | HTTP routing / client in proxy and custom runtime | `function-aws-api-proxy/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-api`, `io.micronaut.serde:micronaut-serde-jackson` | Serde for events and CloudWatch JSON | `aws-lambda-events-serde/build.gradle.kts`, `aws-cloudwatch-logging/build.gradle.kts` |
| package | `io.micronaut:micronaut-jackson-databind`, `io.micronaut:micronaut-json-core` | JSON mapping | several modules |
| package | `io.micronaut.discovery:micronaut-discovery-client`, `io.micronaut:micronaut-discovery-core` | `ConfigurationClient`, `DiscoveryClient` APIs | `aws-distributed-configuration/build.gradle.kts`, `aws-service-discovery/build.gradle.kts` |
| package | `io.micronaut.reactor:micronaut-reactor`, `io.projectreactor:reactor-core` | Reactive plumbing | `function-aws-api-proxy/build.gradle.kts`, `aws-parameter-store/build.gradle.kts` |
| package | `io.micronaut.validation:micronaut-validation` | Alexa configuration validation | `aws-alexa/build.gradle.kts` |
| package | `io.micronaut.security:micronaut-security` | compileOnly; enables `MicronautLambdaAuthenticationFetcher` | `function-aws-api-proxy/build.gradle.kts` |
| package | `io.micronaut:micronaut-function-client` | `@FunctionClient` infrastructure | `function-client-aws-v2/build.gradle.kts` |
| package | `io.micronaut.test:micronaut-test-junit5` | Base for `@MicronautLambdaTest` | `function-aws-test/build.gradle.kts` |
| package | `software.amazon.awssdk:bom` and `ssm`, `secretsmanager`, `servicediscovery`, `cloudwatchlogs`, `lambda` | AWS SDK v2 | `aws-sdk-v2/build.gradle.kts` and feature modules |
| package | `com.amazonaws:aws-java-sdk-core`, `com.amazonaws:aws-java-sdk-lambda` | AWS SDK v1 | `aws-sdk-v1/build.gradle.kts`, `function-client-aws/build.gradle.kts` |
| package | `com.amazon.alexa:ask-sdk-core`, `com.amazon.alexa:ask-sdk-lambda-support` | Alexa Skills Kit SDK | `aws-alexa/build.gradle.kts`, `function-aws-alexa/build.gradle.kts` |
| package | `ch.qos.logback:logback-classic`, `ch.qos.logback.contrib:logback-json-classic` | Appender base and JSON layout | `aws-cloudwatch-logging/build.gradle.kts` |

### Configuration and environment (names only)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| env var | `AWS_LAMBDA_RUNTIME_API` | Required by the custom runtime; it fails with `IllegalStateException` otherwise | `ReservedRuntimeEnvironmentVariables.java`, `AbstractMicronautLambdaRuntime.java` |
| env var | `_HANDLER` | Handler class (`Class::method`) instantiated via introspection when no handler is overridden | `AbstractMicronautLambdaRuntime.java` |
| env var / sysprop | `_X_AMZN_TRACE_ID`, `com.amazonaws.xray.traceHeader` | X-Ray trace id for MDC | `MicronautRequestHandler.java`, `XRayUtils.java` |
| property | `aws.access-key-id` / `aws.access-key`, `aws.secret-key` / `aws.secret-access-key`, `aws.session-token`, `aws.region` | Read before the SDK default chains | `aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/EnvironmentAwsCredentialsProvider.java`, `EnvironmentAwsRegionProvider.java` |
| property | `aws.services.<service>.endpoint-override` | Per-service endpoint override (e.g. LocalStack) | `AWSServiceConfigurationProperties.java` |
| property | `aws.url-connection-client.*`, `aws.apache-client.*`, `aws.netty-client.*`, `aws.crt-client.*`, `aws.s3.*` | SDK HTTP client and S3 builders | `aws-sdk-v2/src/main/java/io/micronaut/aws/sdk/v2/client/` |
| sysprop | `software.amazon.awssdk.http.service.impl`, `software.amazon.awssdk.http.async.service.impl` | Force a specific SDK HTTP implementation | `UrlConnectionClientFactory.java`, `NettyClientFactory.java` |
| property | `aws.ua.enabled` | Disable the generated User-Agent provider | `buildSrc/src/main/groovy/io/micronaut/internal/aws/tasks/UserAgentProviderGeneratorTask.java` |
| property | `aws.distributed-configuration.*`, `aws.secretsmanager.*`, `aws.client.system-manager.parameterstore.*` | Distributed config | see [Distributed configuration](components/distributed-configuration.md) |
| property | `aws.service-discovery.*` | Cloud Map client and registration | `AwsServiceDiscoveryConfiguration.java` |
| property | `aws.lambda.functions.<name>.function-name`, `.qualifier`, `.client-context` | `@FunctionClient` targets | `AwsInvokeRequestDefinition.java` |
| property | `alexa.skills.<name>.*`, `alexa.endpoint.*`, `alexa.locale-resolution.*` | Alexa | `aws-alexa/src/main/java/io/micronaut/aws/alexa/conf/AlexaSkillConfigurationProperties.java` |
| property | `micronaut.application.ec2.metadata.*` | EC2 metadata URL/enabled | `AmazonMetadataConfiguration.java` |
| sysprop | `com.amazon.ask.servlet.disableRequestSignatureCheck`, `com.amazon.speech.speechlet.servlet.timestampTolerance` | Alexa verification toggles | `AskHttpServerConstants.java` |
