---
title: Runtime flows
summary: Sequence diagrams for application startup bean creation, a cached method call, HTTP session save and expiry, and Pub/Sub listening and publishing.
order: 70
sources:
  - redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/DefaultRedisClientFactory.java
  - redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/TopLevelRedisConnectionRegistrar.java
  - redis-lettuce-cache/src/main/java/io/micronaut/configuration/lettuce/cache/RedisCache.java
  - redis-lettuce-session/src/main/java/io/micronaut/configuration/lettuce/session/RedisSessionStore.java
  - redis-lettuce-pubsub/src/main/java/io/micronaut/configuration/lettuce/pubsub/RedisPubSubListenerRegistry.java
  - redis-lettuce-pubsub/src/main/java/io/micronaut/configuration/lettuce/pubsub/intercept/RedisPubSubClientIntroductionAdvice.java
---

# Runtime flows

These flows show how the modules cooperate at run time. Component details are in [core](components/core.md), [cache](components/cache.md), [session](components/session.md) and [pub/sub](components/pubsub.md).

## Startup: from configuration to connection beans

```mermaid
sequenceDiagram
  participant ctx as Micronaut BeanContext
  participant cfg as DefaultRedisConfiguration
  participant fac as DefaultRedisClientFactory
  participant mut as ClientResourcesMutators
  participant reg as TopLevelRedisConnectionRegistrar
  participant redis as Redis server
  ctx->>cfg: bind redis.* properties
  ctx->>reg: create at startup (Context scope)
  reg->>ctx: register typed StatefulRedisConnection K,V for each unqualified RedisCodec
  ctx->>fac: request RedisClient
  fac->>mut: mutate ClientResources builder
  mut-->>fac: thread pools, latency recorder
  fac-->>ctx: RedisClient (no network yet)
  ctx->>fac: request StatefulRedisConnection (on first injection)
  alt redis.replica-uris configured
    fac->>redis: MasterReplica.connect
  else standalone
    fac->>redis: RedisClient.connect with primary codec
  end
  fac-->>ctx: connection bean, closed on shutdown
```

Walkthrough: `DefaultRedisConfiguration` exists only if a `redis` property is present and `redis.enabled` is not `false`. With `redis.uris` the cluster factory and `TopLevelRedisClusterConnectionRegistrar` take the place of the ones shown. Connection beans are singletons created when first needed; typed connections are registered as definitions up front but connect lazily via a supplier. `RedisHealthIndicator`, if present, injects all clients so they exist before the first `/health` call.

## Cached method call

```mermaid
sequenceDiagram
  participant app as Application method with Cacheable
  participant mc as Micronaut Cache interceptor
  participant cache as RedisCache
  participant redis as Redis server
  app->>mc: invoke
  mc->>cache: get(key, type)
  cache->>cache: serialize key as prefix:key
  cache->>redis: GET key
  opt expire-after-access set
    cache->>redis: PEXPIRE key ms
  end
  alt hit
    redis-->>cache: bytes
    cache-->>mc: deserialized value
  else miss
    redis-->>cache: nil
    mc->>app: proceed to real method
    mc->>cache: put(key, result)
    cache->>redis: PSETEX key ttl bytes or SET key bytes
  end
```

Walkthrough: keys are prefixed with `namespace:cacheName` by the default key serializer; values use `JdkSerializer` unless configured. With `read-retries`/`insert-retries` the `GET`/`SET` calls are wrapped in Micronaut Retry. With `redis.pool.enabled=true` the same flow runs through `RedisConnectionPoolCache`, which acquires and releases a pooled connection around each call. The interceptor's own interaction pattern belongs to Micronaut Cache and is simplified here.

## HTTP session lifecycle

```mermaid
sequenceDiagram
  participant http as Micronaut session filter
  participant store as RedisSessionStore
  participant redis as Redis server
  participant bus as ApplicationEventPublisher
  http->>store: save(new session)
  store->>redis: HMSET ns sessions id
  store->>redis: PUBLISH ns event session-created id
  store->>redis: EXPIRE hash, SETEX ns expiry id, ZADD active-sessions
  redis-->>store: message on session-created channel
  store->>redis: HGETALL hash
  store->>bus: SessionCreatedEvent
  loop every expired-session-check
    store->>redis: ZRANGEBYSCORE active-sessions now-1m to now+1m
    store->>redis: GET each expiry key to trigger expiry
  end
  redis-->>store: keyevent expired for ns expiry id
  store->>redis: ZREM active-sessions id
  store->>redis: HGETALL hash (still alive for 5 more minutes)
  store->>bus: SessionExpiredEvent
```

Walkthrough: the session hash outlives the expiry key by five minutes so it can still be loaded when the `expired` keyspace event arrives. Deleting a session sets max-inactive to zero and deletes the expiry key, which produces a `del` event and a `SessionDeletedEvent`. Every application instance subscribed to the same Redis receives these notifications.

## Pub/Sub: listener and declarative client

```mermaid
sequenceDiagram
  participant proc as RedisListenerMethodProcessor
  participant reg as RedisPubSubListenerRegistry
  participant redis as Redis server
  participant client as RedisPubSubClient proxy
  participant pub as RedisPubSubPublisher
  participant exec as blocking executor
  participant bean as RedisListener bean
  proc->>reg: subscribe(connection, channels, executor, consumer)
  reg->>redis: SUBSCRIBE or PSUBSCRIBE (dedicated byte connection)
  client->>pub: publishOnConnection(conn, channel, body, mediaType)
  pub->>pub: MessageBodyWriter serializes body (JSON default)
  pub->>redis: PUBLISH channel bytes
  redis-->>pub: subscriber count
  pub-->>client: count converted to return type
  redis-->>reg: message(channel, bytes)
  reg->>exec: submit task, activeTasks++
  exec->>bean: bind arguments and invoke method
  alt listener throws
    exec->>exec: RedisListenerExceptionHandler.handle
  end
```

Walkthrough: subscriptions are made once per connection name and channel; several methods on the same channel share a subscription and each receives the message. On graceful shutdown the registry unsubscribes and waits until `activeTasks` reaches zero.
