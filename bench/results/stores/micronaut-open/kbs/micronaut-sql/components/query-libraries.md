---
title: Query library modules (jOOQ, JDBI, MyBatis)
summary: How the jooq, jdbi and mybatis modules create DSLContext, Jdbi and SqlSessionFactory beans per datasource and join Micronaut Data or Spring transactions.
order: 40
sources:
  - jooq/src/main/java/io/micronaut/configuration/jooq/DSLContextFactory.java
  - jooq/build.gradle
  - jdbi/build.gradle
  - mybatis/src/main/java/io/micronaut/configuration/mybatis/MyBatisFactory.java
---

# Query library modules

## `jooq`

Package `io.micronaut.configuration.jooq`.

- Config: `JooqConfigurationProperties` (`@EachProperty("jooq.datasources")`) for JDBC and `R2dbcJooqConfigurationProperties` (`jooq.r2dbc-datasources`) for R2DBC; factories `JooqConfigurationFactory` / `R2dbcJooqConfigurationFactory` share `AbstractJooqConfigurationFactory`.
- `DSLContextFactory`: `@EachBean(Configuration.class)` returns a `DefaultDSLContext` whose `transaction(...)`/`transactionResult(...)` calls are wrapped so that an existing Micronaut `TransactionStatus` stored in `configuration.data()` under `MicronautTransactionProvider.TX_KEY` is propagated into the jOOQ callback.
- Transactions: `MicronautTransactionProvider`/`MicronautTransaction` (Micronaut Data tx) and `spring/SpringTransactionProvider`, `SpringTransaction`, `JooqExceptionTranslator` (Spring). `JsonConverterProvider` converts JSON columns.
- Build: `api` on `jooq` and `jakarta.persistence-api` (so `UpdatableRecords` can carry `@Entity` for native image); Micronaut Data tx, Spring JDBC are `compileOnly`. A separate `txTest` source set runs transaction tests.

## `jdbi`

`JdbiFactory` builds a `Jdbi` per datasource and applies `JdbiCustomizer` beans. Transaction handlers: `MicronautDataTransactionHandler` and `SpringTransactionHandler` (both extend `AbstractTransactionHandler`). Uses JDBI 3 via BOM; Caffeine is excluded from `jdbi3-core` and Micronaut cache-caffeine is a runtime dependency (`jdbi/build.gradle`).

## `mybatis`

Added in 7.1.0. `MyBatisFactory` chain, all `@EachBean`: `DataSource` → MyBatis `Configuration` (using a `JdbcTransactionFactory` unless a `TransactionFactory` bean is supplied; applies `MyBatisConfigurationCustomizer` beans qualified by the datasource name) → `SqlSessionFactory` → `SqlSessionManager` (`@Bean(typed = SqlSessionManager.class)`). Test projects exist for Java, Groovy, Kotlin and Python (`tests/mybatis-*`).
