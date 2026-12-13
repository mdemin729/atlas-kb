---
title: Cross-cutting concerns
summary: Conventions shared by the four libraries - artifact naming and BOMs, named @EachProperty/@EachBean fan-out, classpath activation, configuration prefixes, credentials, health, Micrometer metrics, executors, native image and testing.
order: 60
sources:
  - micronaut-data/architecture.md
  - micronaut-data/interfaces.md
  - micronaut-data/index.md
  - micronaut-sql/architecture.md
  - micronaut-sql/interfaces.md
  - micronaut-sql/index.md
  - micronaut-sql/components/jdbc-core-and-pools.md
  - micronaut-sql/components/hibernate.md
  - micronaut-redis/architecture.md
  - micronaut-redis/interfaces.md
  - micronaut-redis/index.md
  - micronaut-cache/architecture.md
  - micronaut-cache/interfaces.md
  - micronaut-cache/index.md
---

# Cross-cutting concerns

The four repositories are separate Micronaut framework modules, but they follow the same conventions. Knowing these conventions makes any one of them easier to read.

## Packaging and versioning

| Part | Maven group | Version | BOM | Artifact naming |
|---|---|---|---|---|
| micronaut-data | `io.micronaut.data` | 5.2.5 | `micronaut-data-bom` | `micronaut-<dir>` via `useStandardizedProjectNames = true` |
| micronaut-sql | `io.micronaut.sql` | 7.2.1 | `micronaut-sql-bom` | same |
| micronaut-redis | `io.micronaut.redis` | 7.2.0 | `micronaut-redis-bom` | same. Java packages keep the old `io.micronaut.configuration.lettuce` root |
| micronaut-cache | `io.micronaut.cache` | 6.2.0 | `micronaut-cache-bom` | same |

All four build with Gradle and the Micronaut build plugins against Micronaut 5 ([data › Index](../micronaut-data/index.md), [sql › Index](../micronaut-sql/index.md), [redis › Index](../micronaut-redis/index.md), [cache › Index](../micronaut-cache/index.md)). Each publishes a BOM. Which versions of its siblings each repository aligns to is not determined from the knowledge bases. micronaut-data and micronaut-cache refer to micronaut-sql artifacts through an `mnSql` catalog alias ([Containers](containers.md#build-catalog-evidence)).

## Named bean fan-out (`@EachProperty` / `@EachBean`)

The central configuration pattern of the system: a named configuration entry produces a family of beans that share the same `@Named` qualifier.

| Part | Configuration entry | Beans per name |
|---|---|---|
| micronaut-sql | `datasources.<name>` (`primary = "default"`), `jpa.<name>` | `DataSource`, then `SessionFactory`, jOOQ `Configuration`, `Jdbi`, MyBatis `Configuration` ([sql › Architecture](../micronaut-sql/architecture.md#configuration-driven-each-bean-fan-out)) |
| micronaut-data | Same `datasources.<name>`, plus `r2dbc.datasources.<name>` | `DefaultJdbcRepositoryOperations`, `DataSourceTransactionManager` or `HibernateTransactionManager`, `HibernateJpaOperations`, R2DBC and Mongo operations ([data › Architecture](../micronaut-data/architecture.md#one-operations-bean-per-data-source)) |
| micronaut-redis | `redis.servers.<name>`, `redis.caches.<name>` | Named Lettuce clients and connections, one `SyncCache` per cache ([redis › Architecture](../micronaut-redis/architecture.md#named-servers-as-a-parallel-bean-family)) |
| micronaut-cache | `micronaut.caches.<name>`, `ehcache.caches.<name>` | One `SyncCache` per cache, collected by name in `DefaultCacheManager` ([cache › Architecture](../micronaut-cache/architecture.md#caches-are-beans-resolved-by-name)) |

Because the data-source name is the shared key, an application that declares `datasources.orders` gets a matching pool, transaction manager, repository operations bean and, if configured, a `SessionFactory`, all named `orders`. In micronaut-data's `DATASOURCE` multi-tenancy mode the tenant name is the data-source name ([data › Flows](../micronaut-data/flows.md#4-data-source-and-tenant-routing)).

Two cache-name pitfalls are documented: Caffeine and Oracle both bind `micronaut.caches`, so the same name appears twice and `DefaultCacheManager` rejects it ([cache › Oracle provider](../micronaut-cache/components/oracle.md#caveat-shared-micronautcaches-prefix)). Redis caches use the separate `redis.caches` prefix.

## Activation by classpath and conditions

There is no central switch in any part. Features turn on when a module or optional library is on the classpath and `@Requires` conditions pass. Optional integrations are `compileOnly` throughout:

- micronaut-sql: Micrometer, management health, Micronaut Data transactions, Spring transactions, JCache, Bean Validation, R2DBC ([sql › Architecture](../micronaut-sql/architecture.md#optional-collaborators-by-classpath-condition)).
- micronaut-data: Reactor, RxJava 3, Kotlin coroutines, Jakarta Data, Spring, vendor drivers ([data › Architecture](../micronaut-data/architecture.md#optional-integrations-are-compileonly)).
- micronaut-redis: `micronaut-management` and Micrometer in core ([redis › Architecture](../micronaut-redis/architecture.md#constraints)).
- micronaut-cache: Micrometer, management, JCache API, GraalVM SVM, Flyway ([cache › Architecture](../micronaut-cache/architecture.md#optional-integrations-are-compileonly)).

As a result, several cross-part relationships exist only when the application adds the artifact itself. The most important case: micronaut-sql's Hibernate integration needs `micronaut-data-tx-hibernate` on the application classpath ([Integration](integration.md#shared-libraries-maven-packages)).

Per-module enable flags include `datasources.<name>.enabled`, `jpa.enabled`, `redis.enabled`, `micronaut.session.http.redis.enabled`, `noop-cache.enabled`, `hazelcast.enabled`, `infinispan.enabled`, `ehcache.enabled` and `cache.enabled` (Oracle package).

## Credentials and secrets

All parts read credentials only from application configuration. The KBs list names, never values.

| Part | Credential keys |
|---|---|
| micronaut-sql | `datasources.<name>.username` / `password`, `vertx.pg.client.password`, `vertx.mysql.client.password`, `jasync.client.password`. Runtime credential rotation is covered in [sql › JDBC core and pools](../micronaut-sql/components/jdbc-core-and-pools.md) |
| micronaut-data | Uses the micronaut-sql / micronaut-r2dbc keys. Cosmos needs `azure.cosmos.endpoint` and `azure.cosmos.key` |
| micronaut-redis | `redis.password`, `redis.authentication`, credentials inside `redis.uri` |
| micronaut-cache | `infinispan.client.hotrod.security.authentication.*`. `cache-oracle` reads `datasources.<name>.username` / `password` directly for schema migration |

## Health and management

| Contribution | Part | Notes |
|---|---|---|
| Health indicator `redis` / `redis(<client>)` | micronaut-redis | Active when `micronaut-management` is present |
| Health indicators `vertx-pg-client`, `vertx-mysql-client`, `postgres-reactive` | micronaut-sql | Reactive clients only. JDBC health comes from `JdbcIndicator` in Micronaut management, not from micronaut-sql ([sql › JDBC core and pools](../micronaut-sql/components/jdbc-core-and-pools.md#non-obvious-behaviour)) |
| Endpoint `caches` (`/caches...`) | micronaut-cache | `endpoints.caches.enabled` (default off), `endpoints.caches.sensitive` |

The `/health` endpoint and the management base path belong to Micronaut management, which is outside this system.

## Metrics (Micrometer)

| Part | Metrics | Toggle |
|---|---|---|
| micronaut-sql | Hikari pool metrics. Hibernate `SessionFactory` metrics through `hibernate-micrometer` | `micronaut.metrics.binders.jdbc.enabled`, `micronaut.metrics.binders.hibernate.enabled` |
| micronaut-cache | `CaffeineCacheMetricsBinder`, `JCacheMetricsBinder` | `micronaut.metrics.binders.cache.enabled` |
| micronaut-redis | Lettuce command latency | Active when a `MeterRegistry` bean exists |
| micronaut-data | No Micrometer integration documented | n/a |

## Executors

Blocking work is moved onto Micronaut's named executors: `io` (micronaut-data async operations, cache interceptor), `blocking` (`OracleSyncCache`, Redis pub/sub listeners), `scheduled` (Redis) ([data › JPA and Hibernate](../micronaut-data/components/jpa-hibernate.md), [cache › Interfaces](../micronaut-cache/interfaces.md#external-systems), [redis › Interfaces](../micronaut-redis/interfaces.md#consumes)).

## GraalVM native image

All four target native image. micronaut-data avoids reflection and builds entity models from bean introspections. micronaut-sql ships native-image metadata and compile-time Hibernate proxies (`@GenerateProxy`). micronaut-redis keeps its bean graph resolvable at compile time. micronaut-cache provides a `CaffeineFeature` and native test suites. Each repository's CI runs native tests ([data › Architecture](../micronaut-data/architecture.md#no-reflection-graalvm-friendly), [sql › Architecture](../micronaut-sql/architecture.md#native-image-support), [redis › Architecture](../micronaut-redis/architecture.md#configuration-driven-bean-graph-via-requires), [cache › Index](../micronaut-cache/index.md)).

## Testing conventions

Integration tests run against real servers through Testcontainers, by way of Micronaut Test Resources in micronaut-data and micronaut-sql. User-guide examples are tested in several languages (Java, Groovy, Kotlin, and Python in all four). Shared test kits are published for implementers: `micronaut-data-tck`, `micronaut-data-document-tck` and `micronaut-cache-tck`. See each repository's development page: [data](../micronaut-data/development.md), [sql](../micronaut-sql/development.md), [redis](../micronaut-redis/development.md), [cache](../micronaut-cache/development.md).
