---
title: Custom runtime (function-aws-custom-runtime)
summary: The Lambda Runtime API loop in AbstractMicronautLambdaRuntime - main() entry points, handler creation, request/response conversion, error reporting - used for GraalVM native Lambdas.
order: 50
sources:
  - function-aws-custom-runtime/src/main/java/io/micronaut/function/aws/runtime/AbstractMicronautLambdaRuntime.java
  - function-aws-custom-runtime/src/main/java/io/micronaut/function/aws/runtime/AwsLambdaRuntimeApi.java
  - function-aws-custom-runtime/src/main/java/io/micronaut/function/aws/runtime/MicronautLambdaRuntime.java
  - function-aws-custom-runtime/src/main/java/io/micronaut/function/aws/runtime/ReservedRuntimeEnvironmentVariables.java
  - function-aws-custom-runtime/src/main/java/io/micronaut/function/aws/runtime/LambdaRuntimeInvocationResponseHeaders.java
  - function-aws-custom-runtime/src/main/java/io/micronaut/function/aws/runtime/RuntimeContext.java
  - function-aws-custom-runtime/build.gradle.kts
---

# Custom runtime (function-aws-custom-runtime)

AWS Lambda's managed Java runtime loads a handler class into a JVM. A **custom runtime** (`provided.*` runtimes) instead starts an executable (`bootstrap`) that must itself poll the [Lambda Runtime API](https://docs.aws.amazon.com/lambda/latest/dg/runtimes-api.html). This module implements that loop in Java so a Micronaut application — typically compiled to a GraalVM native image — can run on a custom runtime.

Dependencies (`function-aws-custom-runtime/build.gradle.kts`): `api` on `aws-lambda-java-events` and `aws-ua`; `compileOnly` on `function-aws-api-proxy` (the app supplies it when it uses the HTTP-oriented runtimes); `annotationProcessor` `micronaut-graal` for native hints.

## Entry points

| Class | Type parameters (request, response, handler request, handler response) | Handler it creates |
|---|---|---|
| `MicronautLambdaRuntime` | `APIGatewayProxyRequestEvent`, `APIGatewayProxyResponseEvent` ×2 | `ApiGatewayProxyRequestEventFunction` |
| `APIGatewayV2HTTPEventMicronautLambdaRuntime` | `APIGatewayV2HTTPEvent`, `APIGatewayV2HTTPResponse` ×2 | `APIGatewayV2HTTPEventFunction` |
| `ApplicationLoadBalancerMicronautLambdaRuntime` | `ApplicationLoadBalancerRequestEvent`, `ApplicationLoadBalancerResponseEvent` ×2 | `ApplicationLoadBalancerFunction` |
| `AbstractRequestStreamHandlerMicronautLambdaRuntime<RequestType, ResponseType>` | handler types fixed to `InputStream`, `OutputStream` | Abstract base for runtimes driving a `RequestStreamHandler` (overrides `validateHandler`) |

The handler's context is built by `createApplicationContextBuilderWithArgs(args)`: environment `lambda` plus a `CommandLinePropertySource` from the process arguments.

Each concrete class has `public static void main(String[] args)` that calls `new X().run(args)` (`MicronautLambdaRuntime.java:40`). Users extend `AbstractMicronautLambdaRuntime` directly to drive their own `RequestHandler`.

## How the loop works

`run(args)` reads `AWS_LAMBDA_RUNTIME_API` (throws `IllegalStateException` if missing — "Custom runtime can only be run within AWS Lambda environment") and builds `http://<value>`. `startRuntimeApiEventLoop` then (`AbstractMicronautLambdaRuntime.java:383`):

1. **Creates the handler** via `createHandler(args)`: `createRequestHandler(args)` → `createRequestStreamHandler(args)` → `createEnvironmentHandler()`, which parses the `_HANDLER` env var (`Class::method`, class part only) and instantiates the class via `BeanIntrospection` (so the class must be `@Introspected`).
2. **Validates** it is a `RequestHandler` or `RequestStreamHandler` and that it exposes an `ApplicationContext` (`ApplicationContextProvider`); otherwise `ConfigurationException`.
3. Looks up `UserAgentProvider` and creates a Micronaut `HttpClient` to the Runtime API with **all timeouts disabled** (read, read-idle, connect set to `null`), because `invocation/next` is a long poll.
4. Loops forever (`loopUntil` predicate always true in `run`), each time calling `GET /2018-06-01/runtime/invocation/next`.

### RequestHandler path
- Response headers become a `RuntimeContext` (request id from `Lambda-Runtime-Aws-Request-Id`, deadline from `Lambda-Runtime-Deadline-Ms`, ARN from `Lambda-Runtime-Invoked-Function-Arn`; logger is `LambdaRuntime.getLogger()`).
- `Lambda-Runtime-Trace-Id` is copied into system property `com.amazonaws.xray.traceHeader` (`propagateTraceId`).
- `createHandlerRequest`: if request type equals handler request type, pass through; for ALB, API GW v1 and v2 events, the event **body** is JSON-decoded into the handler request type with the context's `JsonMapper`.
- After `handleRequest`, `createResponse`: pass through if types match; if the runtime response type is `APIGatewayProxyResponseEvent` or `APIGatewayV2HTTPResponse`, the handler result is serialised to JSON and wrapped in a 200 Base64 response (400 text if serialization fails).
- `POST /2018-06-01/runtime/invocation/{requestId}/response` with the result (empty string for null/`Void`).
- An empty request id logs a warning and skips the event.

### RequestStreamHandler path
The raw `byte[]` body is passed as an `InputStream`; whatever the handler writes to the `ByteArrayOutputStream` is posted as the response.

### Errors
- Invocation failure → `POST .../invocation/{requestId}/error` with `AwsLambdaRuntimeApiError` (message, type); optional `Lambda-Runtime-Function-Error-Type` header. Errors while reporting are swallowed.
- Any exception during set-up or in the loop → `POST /2018-06-01/runtime/init/error` with a fresh client.

All outgoing requests get a `User-Agent` header when a `UserAgentProvider` bean exists (`decorateWithUserAgent`).

## Logging

The runtime logs through `LambdaRuntime.getLogger()` (not SLF4J), filtered by `getLogLevel()`, default `WARN`. Override `getLogLevel()` in a subclass to see `DEBUG`/`TRACE` loop details.

## GraalVM hints

`AbstractMicronautLambdaRuntime` is annotated with `@TypeHint` for API Gateway v1/v2, ALB, CloudFront, CloudWatch Logs, CodeCommit, Cognito, Config, IoT button, Lex, SNS, SQS and scheduled event classes, so they remain reflectively accessible in a native image.

## Constants

| Interface | Contents |
|---|---|
| `AwsLambdaRuntimeApi` | URI templates `INVOCATION_TEMPLATE`, `ERROR_TEMPLATE`, `NEXT_INVOCATION_URI`, `INIT_ERROR_URI`; request builders |
| `ReservedRuntimeEnvironmentVariables` | `_HANDLER`, `AWS_REGION`, `AWS_EXECUTION_ENV`, `AWS_LAMBDA_FUNCTION_NAME`, `AWS_LAMBDA_FUNCTION_MEMORY_SIZE`, `AWS_LAMBDA_FUNCTION_VERSION`, `AWS_LAMBDA_LOG_GROUP_NAME`, `AWS_LAMBDA_LOG_STREAM_NAME`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN`, `AWS_LAMBDA_RUNTIME_API`, `LAMBDA_TASK_ROOT`, `LAMBDA_RUNTIME_DIR`, `TZ` |
| `LambdaRuntimeInvocationResponseHeaders` | `Lambda-Runtime-Aws-Request-Id`, `Lambda-Runtime-Deadline-Ms`, `Lambda-Runtime-Invoked-Function-Arn`, `Lambda-Runtime-Trace-Id`, `Lambda-Runtime-Client-Context`, `Lambda-Runtime-Cognito-Identity` |

`RuntimeContext` does not yet build `ClientContext`/`CognitoIdentity` from their headers (TODOs in `RuntimeContext.java`).

## Related pages

- [Flows](../flows.md#custom-runtime-event-loop) — sequence diagram of the loop.
- [API Gateway proxy](api-gateway-proxy.md) — the functions the HTTP runtimes wrap.
