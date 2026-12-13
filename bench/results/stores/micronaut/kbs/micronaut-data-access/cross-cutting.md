---
title: Cross-cutting conventions
summary: Conventions shared by the four parts - property-driven bean activation, optional compileOnly integrations, Micrometer and management health, compile-time DI, BOMs and Gradle build setup.
order: 60
sources:
  - micronaut-data/architecture.md
  - micronaut-sql/architecture.md
  - micronaut-cache/architecture.md
  - micronaut-redis/architecture.md
  - micronaut-sql/interfaces.md
  - micronaut-redis/interfaces.md
---

# Cross-cutting conventions

## Configuration

| Part | Prefixes |
|---|---|
| `micronaut-data` | `micronaut.data.*`, `datasources.<name>.*` (JDBC), `azure.cosmos.*` |
| `micronaut-sql` | `datasources.<name>.*`, `jpa.<name>.*`, `jooq.datasources.*`, `vertx.pg.client.*`, `vertx.mysql.client.*`, `jasync.client.*`, `oracle.ucp.*` |
| `micronaut-cache` | `micronaut.caches.<name>`, `ehcache.*`, `hazelcast.*`, `infinispan.client.hotrod`, `micronaut.oracle.cache` |
| `micronaut-redis` | `redis.*` (`uri`, `uris`, `servers.<name>`, `caches`, `pool`), `micronaut.session.http.redis.enabled` |

`datasources.<name>` is shared in practice: defined by `micronaut-sql`, referenced by name from `micronaut-data` repositories (see [Flows](flows.md)). `micronaut.caches.*` is used by Caffeine and Oracle backends, while Redis uses its own `redis.caches.*` ([cache › Architecture](../micronaut-cache/architecture.md), [redis › redis-lettuce-cache](../micronaut-redis/components/redis-lettuce-cache.md)).

## Activation and optional integrations

- **Named beans per property**: `@EachProperty` / `@EachBean` in `micronaut-sql` and `micronaut-redis`; the name `default` is primary in SQL.
- **Property gating**: Redis is switched on by the `redis` property (`redis.enabled=false` disables it); cache backends by `*.enabled` flags (`notEquals false`).
- **`compileOnly` + `@Requires(classes=...)`**: Micrometer, management, Micronaut Data tx and Spring are optional in `micronaut-sql`, `micronaut-cache` and `micronaut-redis`.

## Observability

Micrometer (`micronaut-micrometer-core`) is an optional dependency of sql (pool metrics), cache (Caffeine binder) and redis (command latency). Health indicators come through `micronaut-management`: `redis` (Redis), Vert.x PG/MySQL and jasync (SQL). The `caches` endpoint also uses `micronaut-management`. No tracing or authentication configuration is documented in the four sources.

## Build and compile time

- All four are Gradle multi-module builds with Micronaut build convention plugins (`buildSrc`), a BOM, and docs-snippet test suites; GraalVM native-image support is mentioned for each.
- Compile-time DI/AOP with no runtime reflection is a stated goal in `micronaut-data` and a design choice in sql and redis.
- Versions: data 5.2.5, sql 7.2.1, cache 6.2.0, redis 7.2.0 (`gradle.properties` per source). The compatibility matrix between them is not documented in these sources.
- Tests of data and sql use Testcontainers (need Docker).
