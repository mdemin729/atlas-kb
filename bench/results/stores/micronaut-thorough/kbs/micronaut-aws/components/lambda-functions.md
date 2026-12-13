---
title: Lambda functions, HTTP proxy and custom runtime
summary: How function-aws handlers (context, MDC, AfterExecutionEvent), function-aws-api-proxy (API Gateway v1/v2, ALB to servlet exchange), function-aws-custom-runtime (Runtime API loop) and function-client-aws run Micronaut on AWS Lambda.
order: 20
sources:
  - function-aws
  - function-aws-api-proxy
  - function-aws-custom-runtime
  - function-client-aws-v2/src/main/java/io/micronaut/function/client/aws/v2/AwsLambdaFunctionExecutor.java
  - function-aws-api-proxy-test/src/main/java/io/micronaut/function/aws/proxy/test/AwsProxyHttpHandler.java
---

# Lambda functions, HTTP proxy and custom runtime

```mermaid
flowchart TD
    rt["function-aws-custom-runtime: AbstractMicronautLambdaRuntime"] -->|"creates and calls"| proxy
    jvm["Managed Java runtime"] -->|"handler class name"| proxy["function-aws-api-proxy: *EventFunction"]
    proxy -->|"HandlerUtils.configureWithContext"| base["function-aws"]
    proxy -->|"ServletHttpHandler.exchange"| ctl["Micronaut controllers (micronaut-servlet)"]
    jvm --> mh["MicronautRequestHandler / MicronautRequestStreamHandler subclasses"]
    mh --> base
```

## function-aws

Base module (`function-aws/src/main/java/io/micronaut/function/aws`).

### Handlers

- `MicronautRequestHandler<I,O>` (abstract, extends `AbstractFunctionExecutor<I,O,Context>`, implements `RequestHandler<I,O>`). Three constructors: default (builds a context via `buildApplicationContext(null)`), one taking an `ApplicationContext`, one taking an `ApplicationContextBuilder`. Each starts the environment and calls `applicationContext.inject(this)`; failures are logged ("Exception initializing handler") and rethrown. `handleRequest` is `final` (`MicronautRequestHandler.java:104`): it runs `HandlerUtils.configureWithContext`, converts the input through the `ConversionService` if it is not already an instance of the generic input type (resolved reflectively from the subclass; falls back to `Object`; an unconvertible input throws `IllegalArgumentException`), calls `execute(input)` and publishes an `AfterExecutionEvent` (`success` with output, or `failure` with the throwable, which is then rethrown). Subclasses implement `execute`.
- `MicronautRequestStreamHandler` (extends `StreamFunctionExecutor<Context>`, implements `RequestStreamHandler`): same lifecycle for raw streams. It remembers `context.getFunctionName()` and uses it as the function name when the environment does not provide one. Its `close()` deliberately does not close the context; the JVM shutdown hook added by `AbstractExecutor.buildApplicationContext` does.
- `LambdaApplicationContextBuilder` (`setLambdaConfiguration`): environments `function` and `lambda` (`MicronautLambdaContext.ENVIRONMENT_LAMBDA`), `eagerInitConfiguration(true)`, `eagerInitSingletons(true)`. Eager init moves bean construction into the init phase of the Lambda lifecycle instead of the first invocation.

### Per-invocation hooks

`HandlerUtils.configureWithContext(provider, lambdaContext)` (`HandlerUtils.java:40`) is shared by all handlers, including the proxy functions:

1. If a `LambdaContextFactory` bean exists, `DefaultLambdaContextFactory` registers the Lambda `Context` as a singleton in the bean context, plus `LambdaLogger`, `ClientContext` and `CognitoIdentity` when non-null. A handler or controller can therefore inject `Context` (the value is replaced on each invocation).
2. If a `DiagnosticInfoPopulator` bean exists, `DefaultDiagnosticInfoPopulator` puts SLF4J MDC keys `AWSRequestId`, `AWSFunctionName`, `AWSFunctionVersion`, `AWSFunctionArn`, `AWSFunctionMemoryLimit`, `AWSFunctionRemainingTime`, and, if a trace id is found, `AWS-XRAY-TRACE-ID`.
3. `XRayUtils.parseXrayTraceId()` reads `_X_AMZN_TRACE_ID` from the environment, falling back to system property `com.amazonaws.xray.traceHeader`, and returns the part before the first `;` with `Root=` removed. The custom runtime sets that system property from the `Lambda-Runtime-Trace-Id` header on each invocation (see below).

`AfterExecutionEvent` (`event` package) is published after each execution of the two handler classes, so listeners can flush work before the JVM is frozen. Its Javadoc says it must be handled synchronously.

### Serialization

`JsonMapperCustomPojoSerializer` implements Lambda's `CustomPojoSerializer` SPI with Micronaut's `JsonMapper`; see [Lambda events serde](lambda-events-serde.md) for the subclass that makes it work with AWS event types, and `CustomPojoSerializerException` for the wrapped `IOException`.

## function-aws-api-proxy

Runs ordinary Micronaut controllers inside Lambda by turning each event into a `micronaut-servlet` exchange. `build.gradle.kts` exposes `micronaut-http-server`, `micronaut-servlet-core`, `function-aws` and `aws-lambda-events` as `api` and keeps `micronaut-security` `compileOnly`.

### Entry classes

Each entry class extends `FunctionInitializer` and implements `RequestHandler`; they are identical apart from event types.

| Package | Event to response | Entry class | Internal handler |
|---|---|---|---|
| `proxy.payload1` | `APIGatewayProxyRequestEvent` to `APIGatewayProxyResponseEvent` (REST API) | `ApiGatewayProxyRequestEventFunction` | `ApiGatewayProxyEventHandler` |
| `proxy.payload2` | `APIGatewayV2HTTPEvent` to `APIGatewayV2HTTPResponse` (HTTP API) | `APIGatewayV2HTTPEventFunction` | `APIGatewayV2HTTPEventHandler` |
| `proxy.alb` | `ApplicationLoadBalancerRequestEvent` to `ApplicationLoadBalancerResponseEvent` | `ApplicationLoadBalancerFunction` | `ApplicationLoadBalancerHandler` |

Lifecycle (`ApiGatewayProxyRequestEventFunction.java:33`): the no-arg constructor builds a context with `LambdaApplicationContextBuilder`; the `ApplicationContext` constructor reuses a given context (used by the custom runtime). Either way the constructor creates the handler (a `ServletHttpHandler`) and registers a JVM shutdown hook that closes it. `handleRequest` calls `HandlerUtils.configureWithContext` and then `httpHandler.exchange(event, new ...Response()).getResponse().getNativeResponse()`. `close()` removes the hook (ignoring `IllegalStateException` during shutdown) and closes the context only if this function owns it (`closeContext`), else just the handler.

### Event to servlet adaptation

```mermaid
flowchart LR
    ev["Lambda event"] --> h["*EventHandler.createExchange"]
    h --> req["*ServletRequest extends ApiGatewayServletRequest"]
    h --> res["*ServletResponse extends AbstractServletHttpResponse"]
    req --> sh["ServletHttpHandler routes to controller"]
    res --> sh
    sh --> nat["getNativeResponse builds response event"]
```

- `ApiGatewayServletRequest<T, REQ, RES>` (`function-aws-api-proxy/src/main/java/io/micronaut/function/aws/proxy/ApiGatewayServletRequest.java`) is the shared request implementation (`MutableServletHttpRequest`, `FullHttpRequest`, `ServerHttpRequest`). It builds the URI from path plus query parameters (the multi-value map wins over the single-value map when non-empty; a null path becomes `/`), maps an unknown HTTP method to `HttpMethod.CUSTOM`, decodes base64 bodies (`isBase64Encoded`), memoizes the parsed body (`ParsedBodyHolder`), and treats an empty body as `EmptyBodyException`. For `application/x-www-form-urlencoded` and `multipart/form-data` content types the parameters are parsed out of the body with `QueryStringDecoder` (a vendored copy, excluded from Spotless). Headers merge the multi-value and single-value maps (`MapCollapseUtils.collapse`: multi-value entries win, single-value only fill missing keys).
- Payload v2 differences (`APIGatewayV2HTTPEventServletRequest`): path and method come from `requestContext.http`; `cookies` from the event are turned into a `Cookie` header; v2 only has comma-joined query strings, so values are split on `,` (`transformCommaSeparatedValue`).
- `AbstractServletHttpResponse` buffers the body in a `ByteArrayOutputStream`, with a case-insensitive header map, default status 200, and `Set-Cookie` encoding through `ServerCookieEncoder`.
- `getNativeResponse()` builds the Lambda response: single- and multi-value headers, status, and body. If `BinaryTypeConfiguration.isMediaTypeBinary(contentType)` the body is base64 encoded with `isBase64Encoded=true`; otherwise it is written as text, and an empty body is left unset. For payload v2, `Set-Cookie` header values are also copied into the `cookies` list.
- `ApiGatewayBinderRegistry` (`@Replaces(DefaultRequestBinderRegistry.class)`, package-private) swaps in `ServletBinderRegistry`, and the `*EventBinder` / `*ResponseBinder` singletons (for example `APIGatewayV2HTTPEventBinder`) let a controller method take the raw native event as an argument; they return `UNSATISFIED` for any other request type.
- `AwsCookies` decodes the `Cookie` headers and keeps a cookie only if its path is null or a prefix of the request path.
- `MockLambdaContext` and `SystemOutLambdaLogger` provide a null-returning `Context` and a stdout `LambdaLogger`, used in tests.

### Security bridge

`security.MicronautLambdaAuthenticationFetcher` (`@Experimental`, `@Requires(classes = AuthenticationFetcher.class)`) implements Micronaut Security's `AuthenticationFetcher`. For a `ServletHttpRequest` whose native request is an `APIGatewayV2HTTPEvent` it builds an `Authentication` from the JWT authorizer claims (needs a `sub` claim); for a v1 `APIGatewayProxyRequestEvent` it reads the request-context authorizer map (claims directly if it has `sub`, or from a nested `claims` map). If neither yields a result, it falls back to the `x-amzn-oidc-identity` header (the ALB OIDC header) as the principal name with no attributes. ALB native requests only use that header path.

### Test support and stage helpers

`function-aws-api-proxy-test` provides `EmbeddedServerFactory`, which (unless `micronaut.function.aws.proxy.test.enabled=false`) starts a JDK `HttpServer` whose `AwsProxyHttpHandler` converts real HTTP requests into `APIGatewayV2HTTPEvent`s and calls `APIGatewayV2HTTPEventFunction`. This allows the Micronaut HTTP server TCK to run against the Lambda path (`test-suite-http-server-tck-*`, one per payload v1, v2, ALB and the test module).

`aws-apigateway` offers `StageResolver`/`AmazonApiGatewayUtils` to derive the API Gateway stage from a request.

## function-aws-custom-runtime

For the `provided` Lambda runtimes (including GraalVM native). The module has ten classes in `io.micronaut.function.aws.runtime` and a `native-image.properties` that initializes `io.netty.handler.ssl.BouncyCastleAlpnSslUtils` at run time.

### Concrete runtimes

| Class | Types | Handler created |
|---|---|---|
| `MicronautLambdaRuntime` | API Gateway v1 in and out | `new ApiGatewayProxyRequestEventFunction(createApplicationContextBuilderWithArgs(args).build())` |
| `APIGatewayV2HTTPEventMicronautLambdaRuntime` | API Gateway v2 | `APIGatewayV2HTTPEventFunction` |
| `ApplicationLoadBalancerMicronautLambdaRuntime` | ALB | `ApplicationLoadBalancerFunction` |
| `AbstractRequestStreamHandlerMicronautLambdaRuntime` | `InputStream`/`OutputStream` handler types | validates the handler is a `RequestStreamHandler` |

Each concrete class has a `main(String[])` calling `new ...().run(args)`; this is the native executable entry point. `createApplicationContextBuilderWithArgs` parses command-line args into a `CommandLinePropertySource` and sets environment `lambda`. Unlike `LambdaApplicationContextBuilder`, it does not add `function` or enable eager init.

### The event loop

`AbstractMicronautLambdaRuntime<RequestType, ResponseType, HandlerRequestType, HandlerResponseType>` (`AbstractMicronautLambdaRuntime.java:133`); the four type arguments are resolved reflectively from the subclass.

```mermaid
sequenceDiagram
    participant rt as Runtime loop
    participant api as Lambda Runtime API
    participant h as Handler
    rt->>api: GET /2018-06-01/runtime/invocation/next
    api-->>rt: event body plus Lambda-Runtime headers
    rt->>rt: build RuntimeContext from headers, set trace property
    rt->>h: handleRequest(request, context)
    alt success
        rt->>api: POST /invocation/requestId/response
    else exception
        rt->>api: POST /invocation/requestId/error
    end
```

1. `run(args)` reads `AWS_LAMBDA_RUNTIME_API` (throws `IllegalStateException` outside Lambda) and builds `http://<value>`.
2. `startRuntimeApiEventLoop` calls `createHandler(args)` then `validateHandler()` (must be a `RequestHandler` or `RequestStreamHandler`, else `ConfigurationException`; an `ApplicationContext` must be reachable through the handler being an `ApplicationContextProvider`, else `ConfigurationException("Application Context is null")`).
3. It creates a blocking Micronaut `HttpClient` against the Runtime API with read, read-idle and connect timeouts disabled (the `next` call long-polls), and loops while `loopUntil` is true (`run` passes a predicate that is always true; the hook exists so tests can stop the loop). On exit it closes the handler if it is `Closeable`.
4. Any exception that escapes the loop is printed, logged at ERROR and reported with `POST /2018-06-01/runtime/init/error` (`reportInitializationError`, errors swallowed).

Per invocation (`handleInvocationForRequestHandler` / `...ForRequestStreamHandler`):

- Stream handlers get the raw bytes, run into a `ByteArrayOutputStream` and the bytes are posted back.
- `RequestHandler`s get the body deserialized to `RequestType`; `createHandlerRequest` returns it unchanged when `RequestType == HandlerRequestType`, otherwise it extracts the `body` of an ALB, API Gateway v1 or v2 event and deserializes that string into `HandlerRequestType` with the `JsonMapper` bean (null if no `JsonMapper`). A null or `Void` handler result posts an empty body; otherwise `createResponse` applies: same types pass through; if the runtime response type is `APIGatewayProxyResponseEvent` or `APIGatewayV2HTTPResponse` the result is serialized to JSON and wrapped by `respond(...)` as a base64-encoded body with status 200 and `application/json`, or status 400 `text/plain` "Could not serialize response as json"; any other mismatch returns `null`. Note that `respond` always builds an `APIGatewayProxyResponseEvent`, even when the runtime response type is the v2 response class.
- An empty `Lambda-Runtime-Aws-Request-Id` makes the RequestHandler path return without answering (warning logged).
- A handler exception is posted to `.../error` as `AwsLambdaRuntimeApiError(message, type)` JSON through `invocationErrorRequest` (the stack trace is logged, not sent); a failure of that post is swallowed.
- `RuntimeContext` implements Lambda's `Context`: request id, invoked function ARN, deadline (`getRemainingTimeInMillis` is deadline minus now) from `Lambda-Runtime-*` response headers (`LambdaRuntimeInvocationResponseHeaders`); log group, stream, function name, version and memory from the reserved env vars (`ReservedRuntimeEnvironmentVariables`). `getIdentity()` and `getClientContext()` return `null` (marked TODO in code).
- `propagateTraceId` copies `Lambda-Runtime-Trace-Id` into system property `com.amazonaws.xray.traceHeader`, which `XRayUtils` reads.
- If a `UserAgentProvider` bean exists, its value is sent as `User-Agent` on every Runtime API call.

### Handler resolution

`createHandler(args)` tries, in order, `createRequestHandler(args)`, `createRequestStreamHandler(args)` (both return `null` by default; the concrete runtimes override the first) and `createEnvironmentHandler()`, which takes the class name from the `_HANDLER` env var (the part before `::`), loads it with `ClassUtils.forName` and instantiates it with `BeanIntrospection.getIntrospection(clazz).instantiate()`. The handler class must therefore be `@Introspected` (no reflection in native images). If the class cannot be found it logs a warning and returns `null`, which `validateHandler` turns into a `ConfigurationException`.

### Native image hints and logging

The class-level `@TypeHint` lists about 27 `aws-lambda-java-events` classes (API Gateway v1/v2, ALB, scheduled, SNS, SQS, CloudFront and others) with all public/declared constructors, methods and fields so they are reflectable in a native executable. Runtime logging goes through `LambdaRuntime.getLogger()` at a level from `getLogLevel()` (default `WARN`; subclasses override).

## function-client-aws and function-client-aws-v2

Implement Micronaut's `FunctionInvoker`/`FunctionInvokerChooser` so `@FunctionClient` interfaces call Lambda functions. `AwsLambdaFunctionExecutor` (v2) is activated by `@Requires(beans = LambdaAsyncClient.class)` and uses `LambdaClient`/`LambdaAsyncClient` `InvokeRequest`; `function-client-aws` is the SDK v1 counterpart (`AWSLambdaAsyncClientFactory`, `AWSLambdaConfiguration`).

Related: [AWS SDK and clients](aws-sdk-and-clients.md), [Events serde](lambda-events-serde.md), [Flows](../flows.md).
