---
title: Telemetry and distributed tracing
summary: How the library creates OpenTelemetry PUBLISH/RECEIVE spans, injects and extracts W3C trace context in SQS/SNS message attributes, what propagateTracing and noTracing change, and the Application Insights events emitted.
order: 70
sources:
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/telemetry/TraceInjectingExecutionInterceptor.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/telemetry/TraceExtractingMessageInterceptor.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/SqsClientFactory.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsQueueFactory.kt
  - release-notes/7.x.md
  - readme-docs/RunningLocally.md
---

# Telemetry and distributed tracing

The library uses only the **OpenTelemetry API** (`GlobalOpenTelemetry`, tracer name `hmpps-sqs`). The SDK and export come from the Application Insights Java agent the consuming service runs with. Without an agent or SDK the global tracer is a no-op. That is how the API normally behaves; this repository does not state it.

## Outbound: `TraceInjectingExecutionInterceptor`

This is an AWS SDK `ExecutionInterceptor`, added to every SQS and SNS client whose `propagateTracing` is `true` (`SqsClientFactory.kt:27-31`). In `modifyRequest` (`TraceInjectingExecutionInterceptor.kt:23-55`):

| Request type | Span name | `messaging.system` | `messaging.destination.name` |
|---|---|---|---|
| `PublishRequest` | `PUBLISH <eventType>` or `PUBLISH` | `aws.sns` | topic name (after last `:` of ARN) |
| `PublishBatchRequest` | `PUBLISH` | `aws.sns` | topic name |
| `SendMessageRequest` | `PUBLISH <eventType>` or `PUBLISH` | `aws_sqs` | queue name (after last `/` of URL) |
| `SendMessageBatchRequest` | `PUBLISH` | `aws_sqs` | queue name |

Each span has kind `PRODUCER` and attribute `messaging.operation.type=send`. Inside the span the configured text-map propagator injects context (`traceparent`, `tracestate` for W3C) as String message attributes. If the request already carries `noTracing=true`, nothing is injected, but the span is still created. Since 7.0.0 Application Insights shows these as `AppDependencies` with `DependencyType` `Queue Message | aws_sqs` / `Queue Message | aws.sns` and the destination in `Target`.

Note that the span ends as soon as `modifyRequest` returns, before the HTTP call completes, so it does not measure send latency. This is inferred from the `try/finally` in `withSpan`.

Injection adds attributes. SQS limits a message to 10 message attributes. That is an AWS constraint and is not checked by the library.

## Inbound: `TraceExtractingMessageInterceptor`

This is a Spring Cloud AWS `MessageInterceptor<Any>`, installed on every per-queue listener container factory regardless of `propagateTracing` (`HmppsQueueFactory.kt:75`). Before the listener runs, it tries to find message attributes in three places, in order:

1. payload is `SnsMessage` with an `eventType`: use its `messageAttributes`;
2. payload is a `String` containing `MessageAttributes`: parse `/MessageAttributes` from the JSON envelope;
3. otherwise: the raw SQS `messageAttributes()` from header `Sqs_Source_Data`.

Messages from SNS carry the trace context inside the envelope; direct SQS messages carry it in real SQS attributes. That is why there are several paths. Next it extracts a parent context with the global propagator and starts a `CONSUMER` span `RECEIVE <eventType>` (or `RECEIVE`) with `messaging.system=aws_sqs` and `messaging.destination.name=<queue name>`. The span and its `Scope` go into message headers `span` and `scope`.

`afterProcessing` records the exception, unwrapping `CompletionException`, sets status `ERROR`, ends the span and closes the scope.

Every exception in `intercept` is caught and logged, and the original message is returned. The class KDoc explains why: an exception thrown from a `MessageInterceptor` loses the message instead of sending it to the DLQ.

## `propagateTracing` vs `noTracing`

| Setting | Effect |
|---|---|
| `QueueConfig.propagateTracing=false` / `TopicConfig.propagateTracing=false` | Outbound: the client gets **no** inject interceptor, so no PUBLISH span and no injected context. Inbound: the RECEIVE span is still created, but `traceparent`/`tracestate` are hidden from the propagator, so each message starts a new `OperationId` (behaviour since 7.1.0). |
| `noTracing = true` on `publish` / `sendMessage` / `eventTypeMessageAttributes` | Adds attribute `noTracing=true`. The PUBLISH span is created, but context is not injected into that message. |

## Application Insights custom events

Emitted with `com.microsoft.applicationinsights.TelemetryClient` when a bean is available:

| Event | Emitted by |
|---|---|
| `<eventType>-sent-to-dlq` | `HmppsErrorVisibilityHandler` on the last retry |
| `RetryDLQ`, `RetryDLQMessagesById`, `DeleteDLQMessagesById`, `PurgeQueue` | `HmppsQueueService` admin operations |

Property names are listed in [Queue admin endpoints](queue-admin.md#telemetry-events-application-insights-customevents) and [Messaging helpers](messaging.md#error-visibility-timeouts).

## Investigating in Log Analytics

From the README: received messages appear in `AppRequests`, published ones in `AppDependencies`. Use `AppRequests | union AppDependencies | where OperationId == "<id>"` to follow a chain. To try it locally, run `test-app` with the Application Insights agent jar built by `./gradlew test-app:assemble` and set `APPLICATIONINSIGHTS_CONNECTION_STRING` (`readme-docs/RunningLocally.md`).
