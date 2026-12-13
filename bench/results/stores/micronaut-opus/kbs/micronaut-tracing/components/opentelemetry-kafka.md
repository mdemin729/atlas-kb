---
title: Kafka instrumentation
summary: How tracing-opentelemetry-kafka wraps Micronaut Kafka producers and consumers (or uses Kafka interceptors) to create spans and propagate trace context in record headers, plus topic and header filtering.
order: 50
sources:
  - tracing-opentelemetry-kafka/build.gradle
  - tracing-opentelemetry-kafka/src/main/java/io/micronaut/tracing/opentelemetry/instrument/kafka/KafkaTelemetry.java
  - tracing-opentelemetry-kafka/src/main/java/io/micronaut/tracing/opentelemetry/instrument/kafka/KafkaTelemetryBuilder.java
  - tracing-opentelemetry-kafka/src/main/java/io/micronaut/tracing/opentelemetry/instrument/kafka/KafkaTelemetryConfiguration.java
  - tracing-opentelemetry-kafka/src/main/java/io/micronaut/tracing/opentelemetry/instrument/kafka/KafkaTelemetryFactory.java
  - tracing-opentelemetry-kafka/src/main/java/io/micronaut/tracing/opentelemetry/instrument/kafka/TracingConsumerInterceptor.java
---

# Kafka instrumentation

`tracing-opentelemetry-kafka` traces Apache Kafka clients created by Micronaut Kafka (`io.micronaut.kafka:micronaut-kafka`). It builds on the internal helpers of `io.opentelemetry.instrumentation:opentelemetry-kafka-clients-common`, such as `KafkaInstrumenterFactory`, `KafkaHeadersSetter`, `KafkaProducerRequest` and `KafkaProcessRequest`. Those are pinned separately to `2.13.3-alpha` in `gradle/libs.versions.toml`, because they are not part of the regular instrumentation BOM version.

The package is active when `org.apache.kafka.clients.consumer.Consumer` is on the classpath and `otel.instrumentation.kafka.enabled` is not `false` (`instrument/kafka/package-info.java`).

## Two ways to attach

| Mechanism | Classes | When to use |
|---|---|---|
| **Bean wrapping** (default) | `KafkaTelemetryProducerTracingInstrumentation`, `KafkaTelemetryConsumerTracingInstrumentation` → `MicronautOtelKafkaProducer`, `MicronautOtelKafkaConsumer` | Automatic for every `Producer` / `Consumer` bean. Disable with `otel.instrumentation.kafka.wrapper=false` |
| **Kafka client interceptors** | `TracingProducerInterceptor`, `TracingConsumerInterceptor` | Register them in Kafka's `interceptor.classes` config. Subclass and override `filterRecord(...)` for custom filtering |

The interceptor classes are instantiated by Kafka, not by Micronaut. They get the `KafkaTelemetry` instance through a static holder, `KafkaTelemetryHelper`, a `@Context` bean that stores it in a static field when the context starts (`KafkaTelemetryHelper.java`).

## Components

```mermaid
flowchart TD
    cfg["KafkaTelemetryConfiguration<br/>otel.instrumentation.kafka.*"]
    fac["KafkaTelemetryFactory"]
    bld["KafkaTelemetryBuilder<br/>instrumentation io.opentelemetry.micronaut-kafka-2.6"]
    kt["KafkaTelemetry"]
    helper["KafkaTelemetryHelper (static holder)"]
    pwrap["MicronautOtelKafkaProducer"]
    cwrap["MicronautOtelKafkaConsumer"]
    pint["TracingProducerInterceptor"]
    cint["TracingConsumerInterceptor"]
    filters["KafkaTelemetryProducerTracingFilter /<br/>KafkaTelemetryConsumerTracingFilter beans"]

    cfg --> fac
    filters --> fac
    fac --> bld --> kt
    kt --> helper
    kt -->|"wrap(Producer)"| pwrap
    kt -->|"wrap(Consumer)"| cwrap
    helper --> pint
    helper --> cint
```

## Producer path

`MicronautOtelKafkaProducer.send(record[, callback])`:

1. If the topic is excluded (`excludeTopic`) or a `KafkaTelemetryProducerTracingFilter` bean rejects the record, it sends without tracing.
2. Otherwise it calls `KafkaTelemetry.buildAndInjectSpan(record, producer, callback, producer::send)` (`KafkaTelemetry.java:207`). That method:
   - starts a producer span as a child of `Context.current()`;
   - injects the context into the record headers through the global `TextMapPropagator` and `KafkaHeadersSetter`, but only if propagation is enabled, which is the default. If the headers are read-only, it logs a warning instead;
   - calls `producerInstrumenter.end(...)`, and wraps the callback in a `ProducerCallback` that calls `end(...)` again with the `RecordMetadata` / exception before invoking the user callback under the **parent** context.

The span is ended once synchronously after injection and once more in the send callback. The second call carries the broker metadata. Whether the SDK keeps the first or the second end is SDK behaviour and is not determined from this repository.

`TracingProducerInterceptor.onSend` uses the simpler overload `buildAndInjectSpan(record, clientId)`. It starts the span, injects it and ends it immediately.

## Consumer path

`MicronautOtelKafkaConsumer.poll(Duration)` delegates the poll and keeps the records that pass `excludeTopic` and the `KafkaTelemetryConsumerTracingFilter` beans. It then calls `buildAndFinishSpan(records, consumer)`. For each record a `KafkaProcessRequest` is created and a process span is **started and ended immediately**. The upstream instrumenter extracts the parent from the record headers. The span therefore marks receipt of the record; it does not cover the time your `@KafkaListener` method spends processing it.

`TracingConsumerInterceptor.onConsume` does the same thing using the `group.id` / `client.id` captured in `configure(...)`.

## Topic and header filtering

`KafkaTelemetry.excludeTopic(topic)` (`KafkaTelemetry.java:273`):

- If `included-topics` is non-empty, only those topics are traced (case-insensitive) and `excluded-topics` is **ignored**.
- Otherwise topics in `excluded-topics` are skipped.

`KafkaTelemetryBuilder.build()` adds attribute extractors that copy record headers onto spans when `captured-headers` is non-empty. The default is `*`, meaning all headers. The formatting is in `KafkaAttributesExtractorUtils`: an optional `attribute-prefix` (default `messaging.header.`) applies when `attribute-with-prefix=true`, and `headers-as-lists` controls list versus single-value attributes. In single-value mode, repeated header keys are written as `name`, `name.1`, and so on. `headers-as-lists` only takes effect when `captured-headers` names specific headers, not `*`.

## Configuration

| Property (`otel.instrumentation.kafka.`) | Default | Effect |
|---|---|---|
| `enabled` | true (absent counts as enabled) | Disables the whole package when `false` |
| `wrapper` | true (absent counts as enabled) | Bean wrapping of `Producer`/`Consumer` |
| `captured-headers` | `[*]` | Headers copied to span attributes |
| `headers-as-lists` | `false` | Store header values as lists |
| `attribute-with-prefix` | `false` | Prefix header attribute names |
| `attribute-prefix` | `messaging.header.` | The prefix |
| `included-topics` | empty | Allow-list of topics |
| `excluded-topics` | empty | Deny-list of topics, ignored when `included-topics` is set |

`KafkaTelemetry.metricConfigProperties()` returns Kafka client properties that install `OpenTelemetryMetricsReporter` for Kafka client metrics. Nothing in this module applies them automatically. You have to add them to the client configuration yourself.

## Tests

The module tests use Testcontainers Kafka (`testcontainers-kafka` in `tracing-opentelemetry-kafka/build.gradle`), so Docker is needed to run them.
