---
title: Lambda functions, HTTP proxy and custom runtime
summary: How function-aws handlers, function-aws-api-proxy (API Gateway v1/v2, ALB), function-aws-custom-runtime and function-client-aws run Micronaut on AWS Lambda.
order: 20
sources:
  - function-aws/src/main/java/io/micronaut/function/aws/MicronautRequestHandler.java
  - function-aws-api-proxy/src/main/java/io/micronaut/function/aws/proxy/payload1/ApiGatewayProxyRequestEventFunction.java
  - function-aws-custom-runtime/src/main/java/io/micronaut/function/aws/runtime/AbstractMicronautLambdaRuntime.java
  - function-aws-custom-runtime/src/main/java/io/micronaut/function/aws/runtime/AwsLambdaRuntimeApi.java
  - function-client-aws-v2/src/main/java/io/micronaut/function/client/aws/v2/AwsLambdaFunctionExecutor.java
  - function-aws-api-proxy-test/src/main/java/io/micronaut/function/aws/proxy/test/AwsProxyHttpHandler.java
---

# Lambda functions, HTTP proxy and custom runtime

## function-aws

Base module. `MicronautRequestHandler<I,O>` (`function-aws/.../MicronautRequestHandler.java`) extends `AbstractFunctionExecutor` and implements `RequestHandler<I,O>`. Its constructor builds an `ApplicationContext` (or accepts one/a builder), injects itself, and `handleRequest` is final: it calls `HandlerUtils.configureWithContext` (registers the Lambda `Context`, X-Ray trace header via `XRayUtils`/`_X_AMZN_TRACE_ID`) and publishes `AfterExecutionEvent` after execution. `MicronautRequestStreamHandler` is the stream variant. `LambdaApplicationContextBuilder` creates contexts with the `lambda` environment (`MicronautLambdaContext.ENVIRONMENT_LAMBDA`). `JsonMapperCustomPojoSerializer` plugs Micronaut JSON into Lambda's custom POJO serialization.

## function-aws-api-proxy

Runs ordinary Micronaut controllers inside Lambda. Entry classes, each a `RequestHandler` that delegates to a `ServletHttpHandler` from `micronaut-servlet`:

| Package | Event | Entry class |
|---|---|---|
| `proxy.payload1` | API Gateway REST (payload v1) | `ApiGatewayProxyRequestEventFunction` |
| `proxy.payload2` | API Gateway HTTP API (payload v2) | `APIGatewayV2HTTPEventFunction` |
| `proxy.alb` | Application Load Balancer | `ApplicationLoadBalancerFunction` |

Each package contains a handler, servlet request/response adapters and binders (`APIGatewayProxyRequestEventBinder` etc., registered via `ApiGatewayBinderRegistry`) so controllers can take the raw event as an argument. `security.MicronautLambdaAuthenticationFetcher` bridges API Gateway authorizer data to Micronaut Security (security is `compileOnly`). The entry class registers a JVM shutdown hook that closes the handler.

`function-aws-api-proxy-test` provides `EmbeddedServerFactory`, which (unless `micronaut.function.aws.proxy.test.enabled=false`) starts a JDK `HttpServer` whose `AwsProxyHttpHandler` converts real HTTP requests into `APIGatewayV2HTTPEvent`s and calls `APIGatewayV2HTTPEventFunction`. This allows the Micronaut HTTP server TCK to run against the Lambda path (`test-suite-http-server-tck-*`).

`aws-apigateway` offers `StageResolver`/`AmazonApiGatewayUtils` to derive the API Gateway stage from a request.

## function-aws-custom-runtime

For the `provided` Lambda runtimes (including GraalVM native). `AbstractMicronautLambdaRuntime` (generic over request, response, handler request, handler response types) implements the loop against the Lambda Runtime API (`AwsLambdaRuntimeApi`): `GET /2018-06-01/runtime/invocation/next`, `POST /2018-06-01/runtime/invocation/{requestId}/response`, `.../error`, and `POST /2018-06-01/runtime/init/error`. The endpoint comes from the reserved env var `AWS_LAMBDA_RUNTIME_API` (`ReservedRuntimeEnvironmentVariables`).

Handler resolution: override `createRequestHandler`/`createRequestStreamHandler`, otherwise the class named by the `_HANDLER` env var (split on `::`) is instantiated through `BeanIntrospection`, so it must be `@Introspected`. The handler must be a `RequestHandler` or `RequestStreamHandler`, else `ConfigurationException`. If the handler response type differs from the runtime response type and the latter is an API Gateway response, the result is serialized to JSON (HTTP 200) or a 400 "Could not serialize response as json". Concrete runtimes: `MicronautLambdaRuntime`, `APIGatewayV2HTTPEventMicronautLambdaRuntime`, `ApplicationLoadBalancerMicronautLambdaRuntime`. The class-level `@TypeHint` lists the `aws-lambda-java-events` classes needing reflection in native images.

## function-client-aws and function-client-aws-v2

Implement Micronaut's `FunctionInvoker`/`FunctionInvokerChooser` so `@FunctionClient` interfaces call Lambda functions. `AwsLambdaFunctionExecutor` (v2) is activated by `@Requires(beans = LambdaAsyncClient.class)` and uses `LambdaClient`/`LambdaAsyncClient` `InvokeRequest`; `function-client-aws` is the SDK v1 counterpart (`AWSLambdaAsyncClientFactory`, `AWSLambdaConfiguration`).

Related: [AWS SDK and clients](aws-sdk-and-clients.md), [Events serde](lambda-events-serde.md), [Flows](../flows.md).
