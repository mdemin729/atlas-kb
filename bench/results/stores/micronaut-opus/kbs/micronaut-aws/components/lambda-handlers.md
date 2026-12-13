---
title: Lambda handlers (function-aws)
summary: How MicronautRequestHandler and MicronautRequestStreamHandler bootstrap a context in Lambda, register the Lambda Context, fill MDC, publish AfterExecutionEvent and serialize events.
order: 30
sources:
  - function-aws/src/main/java/io/micronaut/function/aws/MicronautRequestHandler.java
  - function-aws/src/main/java/io/micronaut/function/aws/MicronautRequestStreamHandler.java
  - function-aws/src/main/java/io/micronaut/function/aws/LambdaApplicationContextBuilder.java
  - function-aws/src/main/java/io/micronaut/function/aws/HandlerUtils.java
  - function-aws/src/main/java/io/micronaut/function/aws/DefaultLambdaContextFactory.java
  - function-aws/src/main/java/io/micronaut/function/aws/DefaultDiagnosticInfoPopulator.java
  - function-aws/src/main/java/io/micronaut/function/aws/JsonMapperCustomPojoSerializer.java
  - function-aws/src/main/java/io/micronaut/function/aws/event/AfterExecutionEvent.java
  - aws-lambda-events-serde/src/main/java/io/micronaut/aws/lambda/events/serde/SerdeCustomPojoSerializer.java
  - function-aws-test/src/main/java/io/micronaut/function/aws/test/annotation/MicronautLambdaTest.java
---

# Lambda handlers (function-aws)

`function-aws` is the foundation of every Lambda integration in the repository. It supplies base classes that implement the AWS Lambda Java interfaces (`RequestHandler`, `RequestStreamHandler` from `com.amazonaws:aws-lambda-java-core`) on top of Micronaut's function executors (`io.micronaut:micronaut-function`). The API Gateway proxy, Alexa and custom-runtime modules all reuse its pieces.

Companion modules covered here:

- `aws-lambda-events-serde` — Micronaut Serde support for the `aws-lambda-java-events` POJOs.
- `function-aws-test` — `@MicronautLambdaTest` for JUnit 5.

## Public surface

| Type | Purpose |
|---|---|
| `MicronautRequestHandler<I, O>` (`function-aws/src/main/java/io/micronaut/function/aws/MicronautRequestHandler.java:44`) | Abstract typed handler. Subclass and implement `execute(I)`; the input type is resolved from generics |
| `MicronautRequestStreamHandler` (`MicronautRequestStreamHandler.java:41`) | Stream handler that dispatches to a Micronaut `@FunctionBean`/function by name |
| `LambdaApplicationContextBuilder` | `ApplicationContextBuilder` preset for Lambda |
| `MicronautLambdaContext.ENVIRONMENT_LAMBDA` | The `"lambda"` environment name |
| `HandlerUtils.configureWithContext(...)` | Per-invocation hook used by all handlers |
| `LambdaContextFactory` / `DefaultLambdaContextFactory` | Registers Lambda `Context`, `LambdaLogger`, `ClientContext`, `CognitoIdentity` as singletons |
| `DiagnosticInfoPopulator` / `DefaultDiagnosticInfoPopulator` | Fills SLF4J MDC from the Lambda context and X-Ray trace id |
| `AfterExecutionEvent` | Application event published after each invocation (success or failure) |
| `JsonMapperCustomPojoSerializer` | `CustomPojoSerializer` backed by a Micronaut `JsonMapper` |
| `XRayUtils` | Parses the X-Ray trace id from `_X_AMZN_TRACE_ID` or the `com.amazonaws.xray.traceHeader` system property |

## Context lifecycle

`LambdaApplicationContextBuilder.setLambdaConfiguration` (`LambdaApplicationContextBuilder.java:33`) sets:

- environments `function` (`Environment.FUNCTION`) and `lambda`;
- `eagerInitConfiguration(true)` and `eagerInitSingletons(true)`.

Eager initialisation moves bean creation into the Lambda init phase instead of the first request.

`MicronautRequestHandler`'s no-arg constructor (the one Lambda calls) builds and starts the context, then calls `applicationContext.inject(this)` so the handler itself can use `@Inject` fields. Alternative constructors accept an existing `ApplicationContext` or `ApplicationContextBuilder` (useful in tests). Exceptions during construction are logged and rethrown so Lambda reports an init failure.

`MicronautRequestStreamHandler.close()` deliberately does nothing: the context is closed by the JVM shutdown hook registered in Micronaut's `AbstractExecutor`, so a warm container keeps its context across invocations.

## Per-invocation behaviour

```mermaid
sequenceDiagram
    participant rt as Lambda runtime
    participant h as MicronautRequestHandler
    participant hu as HandlerUtils
    participant ctx as ApplicationContext
    participant app as execute in subclass
    rt->>h: handleRequest(input, context)
    h->>hu: configureWithContext(this, context)
    hu->>ctx: LambdaContextFactory.registerSingletons(context)
    hu->>ctx: DiagnosticInfoPopulator fills MDC
    alt input is not an instance of I
        h->>ctx: ConversionService.convert(input, I)
    end
    h->>app: execute(input)
    app-->>h: output
    h->>ctx: publish AfterExecutionEvent.success(context, output)
    h-->>rt: output
```

On an exception, `AfterExecutionEvent.failure(context, throwable)` is published and the exception rethrown (`MicronautRequestHandler.java:104-117`). The event Javadoc stresses that listeners must be synchronous, because the Lambda execution environment may be frozen right after the handler returns.

Because the Lambda `Context` is re-registered as a singleton on every invocation, beans can inject `com.amazonaws.services.lambda.runtime.Context` — but only beans resolved after the first invocation see it (they are not available during eager init).

### MDC keys

`DefaultDiagnosticInfoPopulator` writes `AWSRequestId`, `AWSFunctionName`, `AWSFunctionVersion`, `AWSFunctionArn`, `AWSFunctionMemoryLimit`, `AWSFunctionRemainingTime` and, when present, `AWS-XRAY-TRACE-ID`. Override it by replacing the bean.

### Stream handler function name

`MicronautRequestStreamHandler.resolveFunctionName` first uses Micronaut's configured function name and falls back to `Context.getFunctionName()` captured on the current invocation.

## Serialization (CustomPojoSerializer)

The Lambda Java runtime discovers a `com.amazonaws.services.lambda.runtime.CustomPojoSerializer` through `ServiceLoader`. Two implementations exist:

| Class | Module | Mapper |
|---|---|---|
| `JsonMapperCustomPojoSerializer` | `function-aws` | First `JsonMapperSupplier` found via `ServiceLoader`, ordered by `OrderUtil`; throws `IllegalStateException` if none |
| `SerdeCustomPojoSerializer` | `aws-lambda-events-serde` | `io.micronaut.serde.ObjectMapper.create(..., "io.micronaut.aws.lambda.events.serde")`; registered in `META-INF/services` |

The point (stated in the Javadoc) is to avoid "paying a double hit": without it the runtime deserialises with its own Jackson and the application deserialises again.

`aws-lambda-events-serde` contains roughly 65 small `final class *Serde` holders such as `SQSEventSerde`, each carrying `@SerdeImport` annotations for an event type and its nested types, often reusing the mixins from `com.amazonaws:aws-lambda-java-serialization` (e.g. `SQSEventMixin`). Coverage includes API Gateway v1/v2 and WebSocket, ALB, S3, SNS, SQS, DynamoDB, Kinesis/Firehose, Kafka, ActiveMQ, RabbitMQ, Cognito user pool triggers, CloudFormation custom resources, CloudFront, CloudWatch Logs, scheduled events, Lex, Connect, Secrets Manager rotation, IAM policy responses, and `JodaDateTimeSerde`.

## Testing support (function-aws-test)

`@MicronautLambdaTest` (`function-aws-test/src/main/java/io/micronaut/function/aws/test/annotation/MicronautLambdaTest.java`) mirrors `@MicronautTest` attributes (`environments`, `propertySources`, `rebuildContext`, `contextBuilder`, `startApplication`, ...) and is backed by `MicronautLambdaJunit5Extension`, which applies the Lambda context-builder settings (eager init, extra environments) to the test context.

## Related pages

- [API Gateway proxy](api-gateway-proxy.md) — HTTP handlers built on this module.
- [Custom runtime](custom-runtime.md) — drives these handlers outside the managed Java runtime.
- [Flows](../flows.md) — end-to-end invocation sequences.
