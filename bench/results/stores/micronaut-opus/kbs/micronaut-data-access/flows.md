---
title: Cross-part flows
summary: Sequence diagrams for scenarios that span parts - data source startup feeding Micronaut Data, a @Transactional JDBC save, Hibernate session binding, jOOQ/Jdbi joining a transaction, and @Cacheable on Redis and on Oracle.
order: 40
sources:
  - micronaut-data/flows.md
  - micronaut-data/components/sql-backends.md
  - micronaut-data/components/jpa-hibernate.md
  - micronaut-data/components/transactions-and-connections.md
  - micronaut-sql/architecture.md
  - micronaut-sql/components/hibernate.md
  - micronaut-sql/components/query-libraries.md
  - micronaut-sql/components/jdbc-core-and-pools.md
  - micronaut-redis/components/cache.md
  - micronaut-cache/flows.md
  - micronaut-cache/components/oracle.md
---

# Cross-part flows

Every flow runs in one JVM: the parts are libraries, so "crossing a part" means calling a bean that another repository publishes. Flows that stay inside one repository are documented there: [data › Flows](../micronaut-data/flows.md), [sql › Flows](../micronaut-sql/flows.md), [redis › Flows](../micronaut-redis/flows.md), [cache › Flows](../micronaut-cache/flows.md).

## 1. Startup: from `datasources.default` to a repository operations bean

```mermaid
sequenceDiagram
    participant cfg as Application configuration
    participant pool as micronaut-sql pool module e.g. jdbc-hikari
    participant ds as DataSource bean default
    participant djc as micronaut-data DataJdbcConfiguration
    participant tm as micronaut-data DataSourceTransactionManager
    participant ops as micronaut-data DefaultJdbcRepositoryOperations
    cfg->>pool: datasources.default.url, username, password, pool keys
    pool->>pool: CalculatedSettings fills driver, URL, validation query
    pool->>ds: create DataSource eagerly as Context bean
    cfg->>djc: datasources.default.dialect, schema-generate
    ds->>tm: EachBean DataSource creates transaction manager default
    ds->>ops: EachBean DataSource creates operations default
    djc->>ops: Parameter DataJdbcConfiguration for default
```

Walkthrough:

1. One `@EachProperty("datasources")` configuration produces one `DataSource` per name. The pool module that is present (Hikari, Tomcat, DBCP, UCP or unpooled) creates it at startup, so misconfiguration fails fast ([sql › Architecture](../micronaut-sql/architecture.md#configuration-driven-each-bean-fan-out)).
2. micronaut-data binds its own keys from the same `datasources.<name>` block and creates one `DefaultJdbcRepositoryOperations` and one `DataSourceTransactionManager` per `DataSource` ([data › SQL back ends](../micronaut-data/components/sql-backends.md)).
3. A repository picks a data source by name (`@Repository("name")` or the stereotype's `dataSource`). If no operations bean has that name, the result is `ConfigurationException` "No backing RepositoryOperations configured..." ([data › Flows](../micronaut-data/flows.md#4-data-source-and-tenant-routing)).

On shutdown, micronaut-sql closes a pool only after the beans that depend on it (for example a `SessionFactory`) have been destroyed ([sql › Architecture](../micronaut-sql/architecture.md#eager-startup-and-ordered-shutdown)).

## 2. `@Transactional` save on a JDBC repository

```mermaid
sequenceDiagram
    participant svc as Application service
    participant txi as data-tx TransactionalInterceptor
    participant tm as data-tx-jdbc DataSourceTransactionManager
    participant ds as micronaut-sql DataSource pool
    participant repo as Repository bean
    participant ops as data-jdbc DefaultJdbcRepositoryOperations
    participant db as Database
    svc->>txi: call Transactional method
    txi->>tm: execute(definition, callback)
    tm->>ds: getConnection
    ds->>db: borrow pooled connection
    tm->>tm: setAutoCommit false, bind connection to PropagatedContext
    svc->>repo: save(entity)
    repo->>ops: persist or update
    ops->>db: INSERT or UPDATE on the bound connection
    tm->>db: commit or rollback
    tm->>ds: return connection to pool
```

The transaction manager and the repository both belong to micronaut-data. micronaut-sql supplies only the `DataSource` and its pool. Details of interceptor resolution and entity events: [data › Flows](../micronaut-data/flows.md#3-a-transactional-service-calling-a-repository-save).

## 3. Hibernate: `SessionFactory` from micronaut-sql, sessions from micronaut-data

```mermaid
sequenceDiagram
    participant sf as micronaut-sql SessionFactoryPerDataSourceFactory
    participant sup as micronaut-sql CurrentSessionContextClassSettingSupplier
    participant htm as data-tx-hibernate HibernateTransactionManager
    participant msc as data-tx-hibernate MicronautSessionContext
    participant ops as data-hibernate-jpa HibernateJpaOperations
    participant jdbc as data-jdbc repository in same transaction
    sup->>sf: hibernate.current_session_context_class = MicronautSessionContext
    sf->>sf: build SessionFactory per DataSource from jpa.name config
    htm->>htm: replaces DataSourceTransactionManager for this DataSource
    ops->>htm: run repository call in transaction
    htm->>msc: bind Session to propagated context
    ops->>sf: getCurrentSession
    sf->>msc: resolve current session
    msc-->>ops: bound Session
    jdbc->>htm: HibernateConnectionConnectionOperations
    htm-->>jdbc: JDBC Connection of the current Session
```

Walkthrough:

- micronaut-sql builds the `SessionFactory`. Its `DataSourceSettingSupplier` points Hibernate at the same-named `DataSource`, unwrapped through `DataSourceResolver` ([sql › Hibernate](../micronaut-sql/components/hibernate.md)).
- The transaction and session context come from `micronaut-data-tx-hibernate`. micronaut-sql only has a `compileOnly` dependency on it, so the application must add it ([sql › Hibernate](../micronaut-sql/components/hibernate.md#responsibility)).
- `HibernateTransactionManager` `@Replaces` `DataSourceTransactionManager`. `HibernateConnectionConnectionOperations` hands JDBC repositories the session's connection, so Hibernate and JDBC repositories share one transaction ([data › JPA and Hibernate](../micronaut-data/components/jpa-hibernate.md#transactions-and-connections)).
- With `jpa.<name>.reactive: true`, micronaut-sql's `hibernate-reactive` switches to `SessionFactoryPerJpaConfigurationFactory` and micronaut-data activates its `@RequiresReactiveHibernate` operations instead.

## 4. jOOQ or Jdbi joining a Micronaut transaction

```mermaid
sequenceDiagram
    participant app as Application code
    participant dsl as micronaut-sql jOOQ DSLContext or Jdbi
    participant bridge as MicronautTransactionProvider or MicronautDataTransactionHandler
    participant tm as data-tx-jdbc DataSourceTransactionManager
    participant db as Database
    app->>dsl: transaction(callback) or inTransaction
    dsl->>bridge: begin
    bridge->>tm: start or join transaction for same-named DataSource
    tm->>db: connection with autoCommit false
    dsl->>db: statements on the transactional connection
    app-->>dsl: callback returns
    dsl->>bridge: commit or rollback
    bridge->>tm: commit or rollback
```

Both bridges are `@EachBean(DataSourceTransactionManager.class)` and exist only when `micronaut-data-tx-jdbc` is on the classpath. jOOQ's `DSLContextFactory` also runs the callback inside `TransactionStatus.propagate(...)`, so Micronaut Data repositories called inside a jOOQ transaction see it ([sql › Query libraries](../micronaut-sql/components/query-libraries.md)). Spring equivalents (`SpringTransactionProvider`, `SpringTransactionHandler`) exist for `PlatformTransactionManager`.

## 5. `@Cacheable` backed by Redis

```mermaid
sequenceDiagram
    participant caller as Caller
    participant icpt as cache-core CacheInterceptor
    participant mgr as cache-core DefaultCacheManager
    participant rc as redis-lettuce-cache RedisCache
    participant redis as Redis
    participant target as Target method
    caller->>icpt: invoke Cacheable method
    icpt->>mgr: getCache(name)
    mgr-->>icpt: RedisCache bean for redis.caches.name
    icpt->>rc: get(key, type)
    rc->>rc: DefaultStringKeySerializer with namespace:cache prefix
    rc->>redis: GET key, PEXPIRE if expire-after-access
    alt miss
        icpt->>target: proceed
        target-->>icpt: result
        icpt->>rc: put(key, result)
        rc->>redis: PSETEX or SET
    end
    icpt-->>caller: value
```

micronaut-cache owns the annotation semantics, key generation and error handling. micronaut-redis owns the storage, serialization (`JdkSerializer` by default), expiry and retries. Each `RedisCache` uses its own `byte[]` connection, or a shared pool when `redis.pool.enabled=true` ([redis › Cache](../micronaut-redis/components/cache.md), [cache › Flows](../micronaut-cache/flows.md#1-synchronous-cacheable-non-atomic)).

## 6. `@Cacheable` backed by Oracle: three parts in one call

```mermaid
sequenceDiagram
    participant icpt as cache-core CacheInterceptor
    participant oc as cache-oracle OracleSyncCache
    participant repo as OracleCacheEntryRepository JdbcRepository
    participant ops as data-jdbc DefaultJdbcRepositoryOperations
    participant ds as micronaut-sql Hikari DataSource
    participant db as Oracle Database
    icpt->>oc: get(key, type) offloaded to blocking executor if async
    oc->>oc: fail-open check, SHA-256 of OSON key
    oc->>repo: findById(cacheName, keyHash)
    repo->>ops: precomputed SELECT from DataMethod metadata
    ops->>ds: connection for micronaut.oracle.cache.datasource
    ds->>db: SELECT from MN_CACHE_ENTRY
    db-->>oc: row or none
    alt repository throws and fail-open
        oc->>oc: bypass Oracle for fail-open-retry-interval
    end
    oc-->>icpt: value, miss or unavailable
```

This is the one scenario where all three persistence and caching parts take part. micronaut-cache owns the cache semantics and the `MN_CACHE_*` schema. micronaut-data runs the precompiled repository queries. micronaut-sql pools the connections ([cache › Oracle provider](../micronaut-cache/components/oracle.md), [cache › Flows](../micronaut-cache/flows.md#4-oracle-read-with-fail-open)). At startup, schema initialization skips the pool and opens its own `DriverManager` connections from `datasources.<name>.*` ([cache › Flows](../micronaut-cache/flows.md#5-oracle-schema-initialization-at-startup)).
