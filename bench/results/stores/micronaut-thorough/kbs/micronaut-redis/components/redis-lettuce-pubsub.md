---
title: redis-lettuce-pubsub
summary: Annotation-driven Redis Pub/Sub for Micronaut (@RedisPubSubClient publishers, @RedisListener and @MessageChannel subscribers), new in 7.0; covers wiring, binding and shutdown.
order: 50
sources:
  - redis-lettuce-pubsub/src/main/java/io/micronaut/configuration/lettuce/pubsub/intercept/RedisPubSubClientIntroductionAdvice.java
  - redis-lettuce-pubsub/src/main/java/io/micronaut/configuration/lettuce/pubsub/processor/RedisListenerMethodProcessor.java
  - redis-lettuce-pubsub/src/main/java/io/micronaut/configuration/lettuce/pubsub/RedisPubSubListenerRegistry.java
  - redis-lettuce-pubsub/src/main/java/io/micronaut/configuration/lettuce/pubsub/annotation/RedisListener.java
---

# redis-lettuce-pubsub

Package `io.micronaut.configuration.lettuce.pubsub`. Module `micronaut-redis-lettuce-pubsub` (Javadoc `@since 7.0`). It depends on Micronaut `aop`, `http` and `messaging`, and on the core module. It is not included in the `redis-lettuce` aggregator.

## Public surface

| Element | Purpose |
|---|---|
| `@RedisPubSubClient` | Marks an interface as a publisher. Optional value is the named connection, plus an `executor` attribute. |
| `@RedisListener` | Marks a bean as a listener. Attributes: `value`/`connection` (named connection) and `executor` (default `TaskExecutors.BLOCKING`). |
| `@MessageChannel` | On a method it gives the channel (`value`), `channels`, `patterns` and `exceptionHandler`. On a parameter of a client method it supplies the channel dynamically. |
| `RedisListenerExceptionHandler` | Handles listener failures. `DefaultRedisListenerExceptionHandler` is the default. |
| `RedisPubSubConfiguration` | Properties under `redis.pubsub`. |

## Publishing

`RedisPubSubClientIntroductionAdvice` intercepts `@RedisPubSubClient` methods. It resolves the channel from a `@MessageChannel` parameter or from the method annotation, and resolves the body argument. It also resolves the outgoing media type via `RedisMessageBodyHandler`, then calls `RedisPubSubPublisher.publishOnConnection`. Return types may be synchronous, `CompletionStage` or `Publisher`. Async variants run on the named executor, `TaskExecutors.BLOCKING` by default. The numeric result is the subscriber count returned by Redis `PUBLISH`, converted to the declared return type.

## Subscribing

`RedisListenerMethodProcessor` is an `ExecutableMethodProcessor<MessageChannel>`. For each method on a `@RedisListener` bean it collects the channel and pattern subscriptions, resolves the executor and exception handler, and registers a callback with `RedisPubSubListenerRegistry.subscribe`. The method is invoked through `DefaultExecutableBinder` with `RedisBinderRegistry`. The binders are `RedisBodyBinder`, `RedisChannelBinder` and `RedisMessageBinder`.

`RedisPubSubListenerRegistry` keeps one `ManagedConnection` per connection name (`<default>` when unnamed). It implements `GracefulShutdownCapable` and refuses new subscriptions once shutdown starts. It tracks active tasks, and `shutdownGracefully()` completes when they drain.

```mermaid
sequenceDiagram
    participant app as Application bean
    participant adv as RedisPubSubClientIntroductionAdvice
    participant pub as RedisPubSubPublisher
    participant redis as Redis
    participant reg as RedisPubSubListenerRegistry
    participant lis as RedisListener bean
    app->>adv: call client method
    adv->>pub: publishOnConnection(connection, channel, body)
    pub->>redis: PUBLISH
    redis-->>reg: message on subscribed channel or pattern
    reg->>lis: bind and invoke on executor
```

Misconfiguration raises `ConfigurationException` (no channel or pattern, unknown executor or exception handler) or `MessagingClientException` (client method without a channel).
