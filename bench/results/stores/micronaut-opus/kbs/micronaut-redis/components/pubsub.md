---
title: redis-lettuce-pubsub (annotation-driven Pub/Sub messaging)
summary: How @RedisListener/@MessageChannel listeners, RedisPubSubPublisher and declarative @RedisPubSubClient interfaces work, including body codecs, argument binding, executors, error handling and graceful shutdown.
order: 60
sources:
  - redis-lettuce-pubsub/build.gradle
  - redis-lettuce-pubsub/src/main/java/io/micronaut/configuration/lettuce/pubsub/
  - src/main/docs/guide/pubsub.adoc
---

# redis-lettuce-pubsub (annotation-driven Pub/Sub messaging)

`redis-lettuce-pubsub` (artifact `io.micronaut.redis:micronaut-redis-lettuce-pubsub`, since 7.0) adds a Micronaut Messaging-style programming model on top of Redis `PUBLISH`/`SUBSCRIBE`. It is **not** included in the `micronaut-redis-lettuce` aggregate module and must be added explicitly. It exposes `micronaut-aop`, `micronaut-http` and `micronaut-messaging` as `api` dependencies and uses [redis-lettuce-core](core.md) as an `implementation` dependency (`redis-lettuce-pubsub/build.gradle`).

## Public surface

| Element | Package | Purpose |
|---|---|---|
| `@RedisListener(value/connection, executor)` | `…pubsub.annotation` | Marks a bean as a listener (meta-annotated `@MessageListener`); `connection` selects a named server; `executor` defaults to `blocking` |
| `@MessageChannel(value, channels, patterns, exceptionHandler)` | `…pubsub.annotation` | On a method: channels/patterns to subscribe to (or publish to, on a client). On a parameter: binds the resolved channel name (listener) or supplies the target channel (client). `@Executable(processOnStartup = true)` |
| `@RedisPubSubClient(value/connection, executor)` | `…pubsub.annotation` | `@Introduction` for declarative publisher interfaces |
| `RedisPubSubPublisher` | `…pubsub` | Imperative `publish(channel, body)` and `publishOnConnection(...)`; returns the subscriber count |
| `RedisMessage` | `…pubsub` | Record `(byte[] body, String channel, String pattern)`; injectable listener argument |
| `RedisListenerExceptionHandler` / `DefaultRedisListenerExceptionHandler` | `…pubsub.exception` | Error SPI; default logs |
| `RedisListenerException` | `…pubsub.exception` | Carries listener bean, message and configured channel |
| `RedisPubSubConfiguration` | `…pubsub` | `redis.pubsub.default-body-media-type` (default `application/json`) |
| `RedisPubSubListenerRegistry` | `…pubsub` | Manages subscriptions and connections; `GracefulShutdownCapable` |

Internal pieces: `RedisListenerMethodProcessor` (startup wiring), `RedisMessageBodyHandler` (codec bridge, `@Internal`), `RedisBinderRegistry` with `RedisBodyBinder`, `RedisChannelBinder`, `RedisMessageBinder`, and `RedisPubSubClientIntroductionAdvice` (package-private).

## Component view

```mermaid
flowchart LR
  subgraph app["Application beans"]
    listener["@RedisListener bean"]
    client["@RedisPubSubClient interface"]
    caller["code injecting RedisPubSubPublisher"]
  end
  subgraph mod["redis-lettuce-pubsub"]
    proc["RedisListenerMethodProcessor"]
    reg["RedisPubSubListenerRegistry"]
    binders["RedisBinderRegistry"]
    body["RedisMessageBodyHandler"]
    advice["RedisPubSubClientIntroductionAdvice"]
    pub["RedisPubSubPublisher"]
  end
  http["Micronaut HTTP MessageBodyHandlerRegistry"]
  util["RedisConnectionUtil (core)"]
  redis[("Redis")]
  proc -->|"subscribe at startup"| reg
  reg -->|"invoke on executor"| listener
  proc --> binders
  binders --> body
  client --> advice
  advice --> pub
  caller --> pub
  pub --> body
  body --> http
  reg --> util
  pub --> util
  util --> redis
```

## Listener registration

`RedisListenerMethodProcessor` is an `ExecutableMethodProcessor<MessageChannel>`; because `@MessageChannel` is `processOnStartup`, it runs for every annotated method at context start (`redis-lettuce-pubsub/src/main/java/io/micronaut/configuration/lettuce/pubsub/processor/RedisListenerMethodProcessor.java:80`). For each method on a `@RedisListener` bean it:

1. Resolves the bean (respecting a qualifier on the bean definition).
2. Collects subscriptions: `value` and `channels` as exact channels, `patterns` as `PSUBSCRIBE` patterns. At least one is required, else `ConfigurationException`.
3. Resolves the executor by name (`@RedisListener.executor`, default `TaskExecutors.BLOCKING`).
4. Resolves the incoming media type: method `@Consumes`, then class `@Consumes`, then `redis.pubsub.default-body-media-type`.
5. Resolves the exception handler: `@MessageChannel.exceptionHandler` bean if set, else the primary `RedisListenerExceptionHandler`.
6. Calls `RedisPubSubListenerRegistry.subscribe(connectionName, subscriptions, executor, consumer)`.

The registry keeps one `ManagedConnection` per connection name (`<default>` when unnamed). Each opens its own `byte[]` pub/sub connection through `RedisConnectionUtil.openBytesRedisPubSubConnection`, issues `SUBSCRIBE`/`PSUBSCRIBE` only for channels not already subscribed, and dispatches each incoming message to every registration for that channel or pattern by submitting to the registration's executor (`RedisPubSubListenerRegistry.java:203`). Channels and patterns are UTF-8 encoded.

## Argument binding

`RedisBinderRegistry.findArgumentBinder` (`redis-lettuce-pubsub/src/main/java/io/micronaut/configuration/lettuce/pubsub/bind/RedisBinderRegistry.java:59`):

| Parameter | Binder | Value |
|---|---|---|
| annotated `@MessageBody` | `RedisBodyBinder` | Body decoded with a `MessageBodyReader` for the resolved media type |
| annotated `@MessageChannel` | `RedisChannelBinder` | Actual channel name, converted to the parameter type |
| type assignable to `RedisMessage` | `RedisMessageBinder` | The raw message |
| anything else | `RedisBodyBinder` | Body, as above |

Body decoding reuses Micronaut HTTP's `MessageBodyHandlerRegistry` (`RedisMessageBodyHandler.java:142`), so JSON works whenever a JSON body reader (e.g. Micronaut Serde or Jackson) is present, and `text/plain` etc. work through the corresponding readers. Codec failures surface as `IllegalArgumentException`.

## Publishing

`RedisPubSubPublisher.publishOnConnection` lazily opens and caches one `byte[]` connection per connection name using `RedisConnectionUtil.openBytesRedisConnection`, serializes the body with a `MessageBodyWriter` (null body becomes an empty payload), and calls synchronous `PUBLISH` on a standalone or cluster connection (`RedisPubSubPublisher.java:118`). Outgoing media type: method `@Produces`, then type `@Produces`, then the configured default.

`RedisPubSubClientIntroductionAdvice` implements `@RedisPubSubClient` methods (`redis-lettuce-pubsub/src/main/java/io/micronaut/configuration/lettuce/pubsub/intercept/RedisPubSubClientIntroductionAdvice.java:73`):

- **Channel**: a parameter annotated `@MessageChannel` wins; else the method's `@MessageChannel` value; else its first `channels` entry; else `MessagingClientException`.
- **Body**: the `@MessageBody` parameter, or the single remaining parameter; more than one candidate is an error.
- **Connection**: `@RedisPubSubClient` value/connection.
- **Return types**: synchronous runs on the caller thread; `CompletionStage` and `Publisher` run `PUBLISH` on the named executor (default `blocking`). The subscriber count is converted to the return type; if that fails and the body is an instance of the return type, the body is returned; `void` returns nothing.

## Error handling and shutdown

Exceptions from binding or the listener method are wrapped in `RedisListenerException` and passed to the handler; exceptions thrown by the handler itself are logged by the registry. Messages rejected by a shutting-down executor are logged and dropped.

`RedisPubSubListenerRegistry` implements `GracefulShutdownCapable`: `shutdownGracefully()` refuses new subscriptions, `UNSUBSCRIBE`/`PUNSUBSCRIBE`s every connection, and completes once the in-flight task counter reaches zero; `reportActiveTasks()` exposes that counter (`RedisPubSubListenerRegistry.java:97`). `close()` (`@PreDestroy`) closes all connections.

## Wire format

There is no envelope: the Redis message payload is exactly the bytes produced by the `MessageBodyWriter` (JSON by default), and no content-type travels with the message. Producers and consumers in other systems must agree on the format out of band; a listener decodes using its own configured media type.
