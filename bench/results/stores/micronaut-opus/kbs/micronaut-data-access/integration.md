---
title: Integration
summary: Contracts between micronaut-data, micronaut-sql, micronaut-redis and micronaut-cache - shared Maven packages, Java SPIs and beans, shared configuration and data stores - plus every unmatched interface.
order: 30
sources:
  - micronaut-data/interfaces.md
  - micronaut-data/components/jpa-hibernate.md
  - micronaut-data/components/sql-backends.md
  - micronaut-data/components/transactions-and-connections.md
  - micronaut-sql/interfaces.md
  - micronaut-sql/components/hibernate.md
  - micronaut-sql/components/jdbc-core-and-pools.md
  - micronaut-sql/components/query-libraries.md
  - micronaut-redis/interfaces.md
  - micronaut-redis/components/cache.md
  - micronaut-cache/interfaces.md
  - micronaut-cache/components/oracle.md
  - micronaut-cache/components/cache-core.md
---

# Integration

All four parts are in-process libraries, so the contracts between them are **Maven packages** and the **Java SPIs and bean types** inside those packages. None of the parts calls another over HTTP or exchanges events with another through a broker. The only HTTP endpoints (`/caches...`) and Redis channels in the system face operators and other processes, not the other parts. Relationship numbers (#n) refer to the table in [Containers](containers.md#relationships).

## Shared libraries (Maven packages)

| Package | Provider | Consumers | What the consumer uses | Confidence |
|---|---|---|---|---|
| `io.micronaut.sql:micronaut-jdbc` | [micronaut-sql](../micronaut-sql/interfaces.md) | micronaut-data (`data-jdbc`, `data-connection-jdbc`) | `DataSource` beans, `datasources.*` binding (#1) | confirmed |
| `io.micronaut.sql:micronaut-hibernate-jpa` | micronaut-sql | micronaut-data (`data-hibernate-jpa`, `data-spring-jpa`) | `SessionFactory`, `JpaConfiguration` (#2) | confirmed |
| `io.micronaut.sql:micronaut-hibernate-reactive` | micronaut-sql | micronaut-data (`data-hibernate-reactive`) | Reactive `SessionFactory` (#3) | confirmed |
| `io.micronaut.sql:micronaut-jdbc-hikari` | micronaut-sql | micronaut-cache (`cache-oracle`) | Hikari `DataSource` for the Oracle cache datasource (#10) | confirmed |
| `io.micronaut.data:micronaut-data-tx-hibernate` | [micronaut-data](../micronaut-data/interfaces.md) | micronaut-sql (`hibernate-jpa`, `compileOnly`; the application must add it) | `MicronautSessionContext`, `HibernateTransactionManager` (#4) | confirmed |
| `io.micronaut.data:micronaut-data-tx` | micronaut-data | micronaut-sql (`jooq`, `jdbi`, optional) | `TransactionStatus` propagation (#5) | confirmed |
| `io.micronaut.data:micronaut-data-tx-jdbc` | micronaut-data | micronaut-sql (`jooq`, `jdbi`, optional) | `DataSourceTransactionManager` (#5) | confirmed |
| `io.micronaut.data:micronaut-data-connection-jdbc` | micronaut-data | micronaut-sql (`jdbc-sqlite`) | `ConnectionCapabilities` SPI (#6) | confirmed |
| `io.micronaut.data:micronaut-data-jdbc` | micronaut-data | micronaut-cache (`cache-oracle`, with `micronaut-data-processor`) | `@JdbcRepository` repositories (#9) | confirmed |
| `io.micronaut.cache:micronaut-cache-caffeine` | [micronaut-cache](../micronaut-cache/interfaces.md) | micronaut-sql (`jdbi`, runtime) | Replaces Jdbi's own Caffeine dependency (#8) | confirmed |
| `io.micronaut.cache:micronaut-cache-core` | micronaut-cache | micronaut-redis (`redis-lettuce-cache`, `api`) | `SyncCache`/`AsyncCache` SPI, `DefaultStringKeySerializer` (#11) | confirmed |

## Java SPIs and bean contracts

| Contract | Defined in | Implemented / consumed by | Notes | Evidence |
|---|---|---|---|---|
| `javax.sql.DataSource` bean per `datasources.<name>` (`@EachProperty` → `@EachBean`) | micronaut-sql pool modules | micronaut-data `DefaultJdbcRepositoryOperations`, `DataSourceTransactionManager`, `HibernateJpaOperations` (all `@EachBean(DataSource.class)`). micronaut-cache `cache-oracle` looks up a `DataSource` by name | One operations bean and one transaction manager per data source, all sharing the same name qualifier | [sql › Architecture](../micronaut-sql/architecture.md#configuration-driven-each-bean-fan-out), [data › Architecture](../micronaut-data/architecture.md#one-operations-bean-per-data-source) |
| `org.hibernate.SessionFactory` per data source or `jpa.<name>` | micronaut-sql `hibernate-jpa` / `hibernate-reactive` | micronaut-data `HibernateJpaOperations`, Hibernate Reactive operations | `jpa.<name>.reactive` decides which side activates, in both repos | [sql › Hibernate](../micronaut-sql/components/hibernate.md), [data › JPA and Hibernate](../micronaut-data/components/jpa-hibernate.md#synchronous-vs-reactive-selection) |
| `MicronautSessionContext` (Hibernate `CurrentSessionContext`) | micronaut-data `data-tx-hibernate` | micronaut-sql `CurrentSessionContextClassSettingSupplier` sets it as `hibernate.current_session_context_class`. `TransactionalSession` delegates to `getCurrentSession()` | Overridable through a `HibernateCurrentSessionContextClassProvider` bean | [sql › Hibernate](../micronaut-sql/components/hibernate.md#extension-points-beans), [data › JPA and Hibernate](../micronaut-data/components/jpa-hibernate.md#transactions-and-connections) |
| `DataSourceTransactionManager` bean per `DataSource` | micronaut-data `data-tx-jdbc` | micronaut-sql `MicronautTransactionProvider` (jOOQ), `MicronautDataTransactionHandler` (Jdbi) | Replaced by `HibernateTransactionManager` when Hibernate is configured (`@Replaces`). The KBs do not say whether the jOOQ/Jdbi bridges still activate in that case | [sql › Query libraries](../micronaut-sql/components/query-libraries.md), [data › JPA and Hibernate](../micronaut-data/components/jpa-hibernate.md#transactions-and-connections) |
| `io.micronaut.data.connection.ConnectionCapabilities` (ServiceLoader) | micronaut-data `data-connection-jdbc` | micronaut-sql `SqliteConnectionCapabilities` | Reports `READ_ONLY` unsupported on SQLite | [sql › JDBC core and pools](../micronaut-sql/components/jdbc-core-and-pools.md#sqlite-jdbc-sqlite) |
| `io.micronaut.jdbc.DataSourceResolver` | micronaut-sql `jdbc` | Expected to unwrap micronaut-data's `DelegatingDataSource` / `ContextualAwareDataSource` | inferred (#7) | [sql › Architecture](../micronaut-sql/architecture.md#unwrapping-proxied-data-sources), [data › Transactions and connections](../micronaut-data/components/transactions-and-connections.md) |
| `SyncCache` / `AsyncCache` / `CacheManager` | micronaut-cache `cache-core` | micronaut-redis `RedisCache`, `RedisConnectionPoolCache`. micronaut-cache's own providers | `DefaultCacheManager` collects all `SyncCache` beans by name and rejects duplicates | [cache › Architecture](../micronaut-cache/architecture.md#caches-are-beans-resolved-by-name), [redis › Cache](../micronaut-redis/components/cache.md) |

## Shared configuration

| Key space | Read by | Notes |
|---|---|---|
| `datasources.<name>.*` | micronaut-sql pool configs (url, credentials, pool properties). micronaut-data `DataJdbcConfiguration` (`schema-generate`, `dialect`, ...). micronaut-cache `OracleCacheSchemaExecutor` (`url`, `username`, `password`, `driver-class-name`, read directly for Flyway) | Same block, three binders. Data's keys "sit beside" the pool keys ([data › SQL back ends](../micronaut-data/components/sql-backends.md#configuration)) |
| `jpa.<name>.*` | micronaut-sql `JpaConfiguration`. micronaut-data `AbstractHibernateCondition` (`reactive`), `HibernateJpaOperations` (`properties.*`) | |
| `micronaut.caches.<name>.*` | micronaut-cache core, Caffeine, Oracle | Caffeine and Oracle on the same classpath produce duplicate cache names ([cache › Oracle provider](../micronaut-cache/components/oracle.md#caveat-shared-micronautcaches-prefix)) |
| `redis.cache`, `redis.caches.<name>.*` | micronaut-redis | A separate prefix from `micronaut.caches`. How Redis caches and a Caffeine provider coexist with the same name is not determined from the sources |

See [Cross-cutting concerns](cross-cutting.md) for the conventions behind these keys.

## Shared data stores

No data store is shared between two parts at the schema level. The one runtime overlap is the **Oracle datasource** used by `cache-oracle`: micronaut-sql pools it (Hikari), micronaut-data runs the repositories against it, and micronaut-cache owns the `MN_CACHE_*` schema in it. See [Data ownership](data.md).

## APIs and events facing outside the system

| Interface | Provider | Consumer |
|---|---|---|
| `GET`/`DELETE /caches`, `/caches/{name}`, `/caches/{name}/{key}` | micronaut-cache `cache-management` | Operators. No consumer inside the system |
| Redis channel `micronaut:session:event:session-created` | micronaut-redis session store | No consumer in the sources |
| Redis keyspace notifications `__keyevent@*:expired`, `__keyevent@*:del` | Redis server | micronaut-redis session store |
| Health indicators `redis`, `vertx-pg-client`, `vertx-mysql-client`, `postgres-reactive` | micronaut-redis, micronaut-sql | Micronaut management `/health` (external) |

## Unmatched interfaces

### Consumed, with no provider in this system

These are external to the system: other Micronaut modules, third-party libraries and servers.

| Consumer | Kind | Names |
|---|---|---|
| micronaut-data | datastore | PostgreSQL, MySQL, MariaDB, Oracle Database, SQL Server, H2, SQLite, MongoDB, Azure Cosmos DB |
| micronaut-data | package (Micronaut) | `io.micronaut:micronaut-inject`, `micronaut-aop`, `micronaut-core-reactive`, `micronaut-runtime`, `micronaut-context-propagation`, `micronaut-json-core`. `io.micronaut.r2dbc:micronaut-r2dbc-core`, `io.micronaut.reactor:micronaut-reactor`, `io.micronaut.serde:micronaut-serde-bson` / `-support` / `-jackson`, `io.micronaut.mongodb:micronaut-mongo-sync` / `-reactive`, `io.micronaut.azure:micronaut-azure-cosmos`, `io.micronaut.spring:micronaut-spring`, `io.micronaut.multitenancy:micronaut-multitenancy`, `io.micronaut.sourcegen:micronaut-sourcegen-generator` / `-java` |
| micronaut-data | package (third party) | `io.projectreactor:reactor-core`, `jakarta.persistence:jakarta.persistence-api`, `jakarta.transaction:jakarta.transaction-api`, `jakarta.data:jakarta.data-api`, `org.antlr:antlr4-runtime`, `org.hibernate.orm:hibernate-core`, `io.r2dbc:r2dbc-spi`, `com.fasterxml.jackson.core:jackson-databind` / `-annotations`, `org.springframework.data:spring-data-commons` / `spring-data-jpa` |
| micronaut-sql | package (Micronaut) | `io.micronaut:micronaut-inject`, `micronaut-context`, `micronaut-aop`, `micronaut-runtime`, `micronaut-management`, `micronaut-json-core`. `io.micronaut.validation:micronaut-validation`, `io.micronaut.reactor:micronaut-reactor`, `io.micronaut.micrometer:micronaut-micrometer-core` |
| micronaut-sql | package (third party) | `com.zaxxer:HikariCP`, `org.apache.tomcat:tomcat-jdbc`, `org.apache.commons:commons-dbcp2`, `com.oracle.database.jdbc:ucp17` / `ojdbc17`, `org.xerial:sqlite-jdbc`, `org.hibernate.orm:hibernate-core` / `hibernate-micrometer` / `hibernate-jcache`, `org.hibernate.reactive:hibernate-reactive-core`, `org.jooq:jooq`, `org.jdbi:jdbi3-core`, `org.mybatis:mybatis`, `io.vertx:vertx-sql-client` / `vertx-pg-client` / `vertx-mysql-client` / `vertx-codegen` / `vertx-rx-java3`, `com.github.jasync-sql:jasync-postgresql` / `jasync-mysql`, `com.ongres.scram:scram-client`, `org.springframework:spring-jdbc`, `io.projectreactor:reactor-core`, `jakarta.persistence:jakarta.persistence-api`, `jakarta.transaction:jakarta.transaction-api` |
| micronaut-redis | service / topic | `redis`, `__keyevent@*:expired`, `__keyevent@*:del` |
| micronaut-redis | package | `io.lettuce:lettuce-core`, `io.micronaut.session:micronaut-session`, `io.micronaut:micronaut-aop` / `micronaut-http` / `micronaut-management` / `micronaut-messaging` / `micronaut-retry`, `io.micronaut.micrometer:micronaut-micrometer-core` |
| micronaut-cache | service / datastore | Hazelcast cluster, Infinispan Hot Rod server, Terracotta server, Oracle Database |
| micronaut-cache | package | `com.github.ben-manes.caffeine:caffeine`, `org.ehcache:ehcache` / `ehcache-clustered`, `com.hazelcast:hazelcast`, `org.infinispan:infinispan-core` / `infinispan-client-hotrod`, `javax.cache:cache-api`, `com.oracle.database.jdbc:ojdbc11`, `io.micronaut.flyway:micronaut-flyway`, `org.flywaydb:flyway-database-oracle`, `io.micronaut.serde:micronaut-serde-oracle-jdbc-json` / `micronaut-serde-jackson`, `io.micronaut.validation:micronaut-validation`, `io.micronaut.micrometer:micronaut-micrometer-core`, `io.micronaut:micronaut-aop` / `micronaut-inject` / `micronaut-http` / `micronaut-json-core` / `micronaut-management`, `io.projectreactor:reactor-core`, `com.fasterxml.jackson.core:jackson-core`, `org.graalvm.nativeimage:svm` |

Matches found in the pages but not in the name join: micronaut-cache's "Oracle Database" datastore is reached through a Hikari pool from micronaut-sql and repositories from micronaut-data (#9, #10). micronaut-sql's reactive Hibernate uses its own Vert.x client modules, so that link stays inside one repo. micronaut-data's R2DBC back end and micronaut-sql's jOOQ R2DBC support both depend on `micronaut-r2dbc`, which is outside this system.

### Provided, with no consumer in this system

| Provider | Kind | Names | Likely consumer |
|---|---|---|---|
| micronaut-cache | http-endpoint | `GET`/`DELETE /caches`, `/caches/{name}`, `/caches/{name}/{key}` | Operators (outside the system) |
| micronaut-cache | datastore | `MN_CACHE_ENTRY`, `MN_CACHE_CONFIG`, `MN_CACHE_STATS` | Internal to `cache-oracle` |
| micronaut-cache | package | `micronaut-cache-ehcache`, `-hazelcast`, `-infinispan`, `-oracle`, `-noop`, `-management`, `-tck` (and `-bom`) | Applications. Whether external provider repositories (micronaut-redis included) use `micronaut-cache-tck` is not determined; the redis KB does not list it |
| micronaut-data | package | `micronaut-data-azure-cosmos`, `-connection`, `-connection-hibernate`, `-document-model`, `-document-processor`, `-document-tck`, `-hibernate-jpa`, `-hibernate-reactive`, `-jpa`, `-jpa-metamodel-processor`, `-model`, `-mongodb`, `-processor`, `-r2dbc`, `-spring`, `-spring-jdbc`, `-spring-jpa`, `-tck` (and `-runtime`, `-bom`) | Applications |
| micronaut-redis | datastore / topic | `micronaut:session:` keyspace, `micronaut:session:event:session-created` | Other processes sharing the Redis server (none documented) |
| micronaut-redis | package | `micronaut-redis-lettuce`, `-lettuce-core`, `-lettuce-cache`, `-lettuce-session`, `-lettuce-pubsub` (and `-bom`) | Applications |
| micronaut-sql | package | `micronaut-jasync-sql`, `micronaut-jdbc-dbcp`, `micronaut-jdbc-sqlite`, `micronaut-jdbc-tomcat`, `micronaut-jdbc-unpooled`, `micronaut-jdbi`, `micronaut-jooq`, `micronaut-mybatis`, `micronaut-vertx-mysql-client`, `micronaut-vertx-pg-client` (and `micronaut-jdbc-ucp`, `-sql-bom`) | Applications. micronaut-data's JDBC back end works with any pool module, but only `micronaut-jdbc` is named as its dependency |
