---
title: Architecture
summary: Module structure of micronaut-redis (core, cache, session, pubsub), how they depend on each other and on Lettuce, and the design decisions behind them.
order: 10
sources:
  - settings.gradle
  - redis-lettuce-core/build.gradle
  - redis-lettuce-cache/build.gradle
  - redis-lettuce-session/build.gradle
  - redis-lettuce-pubsub/build.gradle
  - redis-lettuce/build.gradle
  - redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/DefaultRedisClientFactory.java
---

# Architecture

## Context

The repository is a Gradle multi-module build of Micronaut framework integrations for Redis. It builds on the [Lettuce](https://lettuce.io) client (`io.lettuce:lettuce-core`, `gradle/libs.versions.toml`). The code runs inside a user's Micronaut application. It opens connections to one or more Redis servers, standalone, primary/replica or cluster.

```mermaid
flowchart LR
    app["Micronaut application"]
    subgraph lib["micronaut-redis"]
        core["redis-lettuce-core"]
        cache["redis-lettuce-cache"]
        session["redis-lettuce-session"]
        pubsub["redis-lettuce-pubsub"]
    end
    lettuce["Lettuce client"]
    redis[("Redis server / cluster")]
    mn["Micronaut cache, session, messaging, management, micrometer"]
    app --> lib
    lib --> lettuce
    lettuce --> redis
    lib --> mn
```

## Modules

| Gradle project (dir) | Role | Depends on |
|---|---|---|
| `redis-lettuce-core` | Client, connection and codec beans, config, health indicator, metrics | `api` Lettuce; `compileOnly` management and micrometer |
| `redis-lettuce-cache` | `SyncCache`/`AsyncCache` implementation | `api` core, `api` `micronaut-cache-core`, `micronaut-retry` |
| `redis-lettuce-session` | Redis-backed HTTP `SessionStore` | `api` core, `api` `micronaut-session` |
| `redis-lettuce-pubsub` | Annotation-driven Pub/Sub publisher and listener (since 7.0) | `api` aop, http, messaging; `implementation` core |
| `redis-lettuce` | Aggregator that pulls in core, cache and session (not pubsub) | `api` of the three |
| `redis-bom` | Bill of materials | `io.micronaut.build.internal.bom` plugin |
| `docs-examples/*` | Java, Groovy, Kotlin and Python snippets for the docs (codecs, pubsub) | n/a |
| `test-suite-graal`, `test-suite-utils` | Native-image and shared test support | not read |

Details: [core](components/redis-lettuce-core.md), [cache](components/redis-lettuce-cache.md), [session](components/redis-lettuce-session.md), [pubsub](components/redis-lettuce-pubsub.md).

```mermaid
flowchart TD
    agg["redis-lettuce (aggregator)"]
    core["redis-lettuce-core"]
    cache["redis-lettuce-cache"]
    session["redis-lettuce-session"]
    pubsub["redis-lettuce-pubsub"]
    agg --> core
    agg --> cache
    agg --> session
    cache --> core
    session --> core
    pubsub --> core
```

## Design decisions

- **Configuration-driven beans.** Everything is activated by the `redis` property prefix (`RedisSetting.PREFIX`, `redis-lettuce-core/.../RedisSetting.java`). The package-level `@Requires(property = "redis")` in `package-info.java` disables the whole module when absent. `redis.enabled=false` also disables it.
- **Three connection topologies, one set of factories.** `DefaultRedisClientFactory` handles `redis.uri` (optionally with `redis.replica-uris` for primary/replica via `MasterReplica.connect`). `DefaultRedisClusterClientFactory` takes over when `redis.uris` is set. `NamedRedisClientFactory` creates one set of beans per `redis.servers.<name>` entry (`@EachBean`), each qualified by name.
- **Pluggable client resources.** `ClientResourcesMutator` beans (for example `MetricsClientResourceMutator`, `ThreadPoolClientResourceMutator`) adjust Lettuce `ClientResources.Builder` before a client is built.
- **Optional integrations via `compileOnly`.** Health and metrics classes need management or micrometer only when those jars are on the classpath (`@Requires(classes = ...)`, `@Requires(beans = MeterRegistry.class)`).
- **Compile-time AOP.** Pub/Sub uses an introduction advice and an `ExecutableMethodProcessor`, so no reflection-based proxies are needed. Every module applies `mn.micronaut.graal` as an annotation processor for GraalVM support.
- **Binary compatibility.** Core, cache and session enable the baseline check after 7.0.0 (`binaryCompatibility.enabledAfter("7.0.0")`). The pubsub module disables `findBaseline` because it is new in 7.0.

## Directory layout

| Path | Contents |
|---|---|
| `redis-lettuce-*/src/main/java/io/micronaut/configuration/lettuce/...` | Production code. Packages: root (core), `health`, `cache`, `cache.expiration`, `session`, `pubsub.*` |
| `buildSrc/src/main/groovy` | Convention plugins (`io.micronaut.build.internal.redis-module`, docs-examples conventions) |
| `gradle/libs.versions.toml` | Version catalog (Lettuce 7.6.0.RELEASE, Micronaut 5.2.9) |
| `docs-examples/` | Doc snippet projects, also executed as tests |
| `.github/workflows/` | CI and release workflows, see [development](development.md) |
