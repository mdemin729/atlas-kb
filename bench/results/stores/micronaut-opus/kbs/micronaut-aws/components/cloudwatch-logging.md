---
title: CloudWatch logging (aws-cloudwatch-logging)
summary: How the Logback CloudWatchLoggingAppender batches events and ships them to CloudWatch Logs via a static bridge to the CloudWatchLogsClient bean; group/stream naming, emergency appender.
order: 90
sources:
  - aws-cloudwatch-logging/build.gradle.kts
  - aws-cloudwatch-logging/src/main/java/io/micronaut/aws/cloudwatch/logging/CloudWatchLoggingAppender.java
  - aws-cloudwatch-logging/src/main/java/io/micronaut/aws/cloudwatch/logging/CloudWatchLoggingClient.java
  - aws-cloudwatch-logging/src/main/java/io/micronaut/aws/cloudwatch/logging/CloudWatchJsonFormatter.java
---

# CloudWatch logging (aws-cloudwatch-logging)

This module sends application logs straight to Amazon CloudWatch Logs from a Logback appender. It is meant for workloads not already captured by a log agent (Lambda already captures stdout). Dependencies: `aws-sdk-v2`, `software.amazon.awssdk:cloudwatchlogs`, `micronaut-serde-jackson`, Logback and `logback-json-classic` (`aws-cloudwatch-logging/build.gradle.kts`).

## The chicken-and-egg problem and its solution

Logback starts before the Micronaut `ApplicationContext`, but the CloudWatch client is a Micronaut bean (built by `CloudwatchLogsClientFactory` with the usual credentials/region chains). The module bridges the two with **static state**:

- `CloudWatchLoggingClient` (`@Context` — created eagerly at context start, `@Internal`) receives the `CloudWatchLogsClient` bean and `micronaut.application.name`, and stores them in static fields (`setLogging`).
- `CloudWatchLoggingAppender` (configured in `logback.xml`) only calls static methods on `CloudWatchLoggingClient`. Until the client is "ready" (`isReady()`), events are queued and the appender does not try to configure itself.
- `CloudWatchLoggingClient` also listens for `ServerStartupEvent`, which supplies the embedded server host; `@PreDestroy` closes the client and clears the static state.

```mermaid
flowchart LR
    logback["Logback logger"]
    appender["CloudWatchLoggingAppender<br/>deque, 100 ms dispatch"]
    bridge["CloudWatchLoggingClient<br/>static fields"]
    bean["CloudWatchLogsClient bean<br/>(aws-sdk-v2)"]
    cw["Amazon CloudWatch Logs"]
    emergency["Emergency appender<br/>(optional, e.g. STDOUT)"]
    logback -->|"append(event)"| appender
    appender -->|"putLogs, createLogGroup, getToken"| bridge
    bean -->|"injected at context start"| bridge
    bridge -->|"PutLogEvents"| cw
    appender -->|"on send failure"| emergency
```

## Appender behaviour

`CloudWatchLoggingAppender` (`aws-cloudwatch-logging/src/main/java/io/micronaut/aws/cloudwatch/logging/CloudWatchLoggingAppender.java:49`) extends `AppenderBase<ILoggingEvent>` and implements `AppenderAttachable`.

| Property (logback.xml) | Default | Meaning |
|---|---|---|
| `queueSize` | 128 | Bounded `LinkedBlockingDeque`; `append` waits up to `publishPeriod` ms then drops the event |
| `publishPeriod` | 100 | Offer timeout in ms (the dispatch task itself runs every 100 ms) |
| `maxBatchSize` | 128 | Events per `PutLogEvents` call |
| `groupName` | `micronaut.application.name` | Log group |
| `streamName` | server host from `ServerStartupEvent` | Log stream |
| `createGroupAndStream` | `true` | Create group and stream on first configure (already-exists is logged as info) |
| `dispatchOnStart` | `false` | Start the dispatch task in `start()` instead of on first `append` |
| `blackListLoggerName` | none | Logger names to ignore (`addBlackListLoggerName`) |
| `encoder` | required | Typically a layout using `CloudWatchJsonFormatter` |

Dispatch loop (`dispatchEvents`): if not yet configured, `tryToConfigure()` waits for the bridge, resolves group/stream names and optionally creates them; then drains up to `maxBatchSize` events, encodes them, and sends them. `sendLogsToCloudWatch` fetches the stream's upload sequence token (`DescribeLogStreams`) once, makes up to 2 attempts, and refreshes the token on `InvalidSequenceTokenException`. If sending fails and an appender is attached (only one allowed), the batch is replayed into that **emergency appender**.

### Caveat: stream name without an HTTP server

The stream name defaults to the host from `ServerStartupEvent`. In an application that never starts an embedded server and has no explicit `streamName`, `tryToConfigure()` keeps returning false and events stay queued (and are eventually dropped once the queue is full). Set `streamName` explicitly in such applications. The most recent commit in the history is titled "Fix CloudWatch logging for Picocli applications"; how far it addresses this case beyond what the code above shows was not determined.

## Related pages

- [AWS SDK integration](aws-sdk.md) — `CloudwatchLogsClientFactory` and credentials.
