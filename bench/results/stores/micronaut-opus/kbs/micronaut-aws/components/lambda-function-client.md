---
title: Lambda function client (function-client-aws-v2, function-client-aws)
summary: How @FunctionClient interfaces invoke deployed AWS Lambda functions through the Lambda Invoke API, configured per function under aws.lambda.functions, with SDK v2 and legacy SDK v1 variants.
order: 100
sources:
  - function-client-aws-v2/build.gradle.kts
  - function-client-aws-v2/src/main/java/io/micronaut/function/client/aws/v2/AwsLambdaFunctionExecutor.java
  - function-client-aws-v2/src/main/java/io/micronaut/function/client/aws/v2/AwsInvokeRequestDefinition.java
  - function-client-aws/build.gradle.kts
  - function-client-aws/src/main/java/io/micronaut/function/client/aws/AWSLambdaAsyncClientFactory.java
  - function-client-aws/src/main/java/io/micronaut/function/client/aws/AWSLambdaConfiguration.java
---

# Lambda function client

Micronaut's function-client support (`io.micronaut:micronaut-function-client`) lets an application declare an interface annotated with `@FunctionClient` and call remote functions as if they were local methods. These modules plug AWS Lambda in as the transport: each call becomes a Lambda `Invoke`.

| Module | SDK | Executor | Definition |
|---|---|---|---|
| `function-client-aws-v2` | AWS SDK v2 (`software.amazon.awssdk:lambda`, via `aws-sdk-v2`) | `AwsLambdaFunctionExecutor` | `AwsInvokeRequestDefinition` |
| `function-client-aws` | AWS SDK v1 (`com.amazonaws:aws-java-sdk-lambda`, via `aws-sdk-v1`) | `AWSLambdaFunctionExecutor` | `AWSInvokeRequestDefinition` |

New code should use the v2 module; the v1 module remains for SDK v1 users.

## Configuration

Each function is an `@EachProperty("aws.lambda.functions")` entry; the key is the logical function name used by `@FunctionClient`/`@Named`:

| Property | Maps to `InvokeRequest` |
|---|---|
| `aws.lambda.functions.<name>.function-name` | `functionName` (name or ARN of function, version or alias) |
| `aws.lambda.functions.<name>.qualifier` | `qualifier` (version or alias) |
| `aws.lambda.functions.<name>.client-context` | `clientContext` (base64, up to 3,583 bytes) |

The v1 module also has `AWSLambdaConfiguration` (`aws.lambda`), which binds an `AWSLambdaAsyncClientBuilder`; `AWSLambdaAsyncClientFactory` turns it into an `AWSLambdaAsync` bean.

## Invocation (v2)

`AwsLambdaFunctionExecutor` (`function-client-aws-v2/src/main/java/io/micronaut/function/client/aws/v2/AwsLambdaFunctionExecutor.java:55`) is both a `FunctionInvoker` and a `FunctionInvokerChooser`; it is chosen for any `AwsInvokeRequestDefinition`. It requires a `LambdaAsyncClient` bean (therefore an async SDK HTTP client) and also uses the sync `LambdaClient`.

1. The input is serialised with the application's `JsonMapper` into `SdkBytes` (null input → no payload).
2. An `InvokeRequest` is built from the definition.
3. If the declared return type is reactive (convertible to a `Publisher`), the async client is used, wrapped in `Mono`, subscribed on the `blocking` executor, and converted to the requested reactive type. Otherwise the sync client is called.
4. A status code `>= 300` raises `FunctionExecutionException` with the Lambda `functionError`. An empty payload decodes to `null`; otherwise the payload is read with `JsonMapper` into the declared type.

All errors are wrapped as `FunctionExecutionException("Error executing AWS Lambda [<name>]: ...")`.

## Testing

`function-client-aws-v2` tests use Testcontainers LocalStack (`testcontainers-localstack`) plus the IAM SDK to deploy and invoke functions (`function-client-aws-v2/build.gradle.kts`). Additional suites: `test-suite-function-client-aws`, `-groovy`, `-kotlin`.

## Related pages

- [AWS SDK integration](aws-sdk.md) — `LambdaClientFactory`, HTTP clients, credentials.
- [Flows](../flows.md#invoking-a-lambda-with-functionclient).
