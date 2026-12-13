---
title: jOOQ, Jdbi and MyBatis integrations
summary: How the jooq, jdbi and mybatis modules build a DSLContext, Jdbi or SqlSessionFactory per DataSource (jOOQ also per R2DBC ConnectionFactory), pick up same-named provider beans, and bridge Micronaut or Spring transactions.
order: 50
sources:
  - jooq/build.gradle
  - jooq/src/main/java/io/micronaut/configuration/jooq/JooqConfigurationFactory.java
  - jooq/src/main/java/io/micronaut/configuration/jooq/R2dbcJooqConfigurationFactory.java
  - jooq/src/main/java/io/micronaut/configuration/jooq/AbstractJooqConfigurationFactory.java
  - jooq/src/main/java/io/micronaut/configuration/jooq/AbstractJooqConfigurationProperties.java
  - jooq/src/main/java/io/micronaut/configuration/jooq/DSLContextFactory.java
  - jooq/src/main/java/io/micronaut/configuration/jooq/MicronautTransactionProvider.java
  - jooq/src/main/java/io/micronaut/configuration/jooq/JsonConverterProvider.java
  - jooq/src/main/java/io/micronaut/configuration/jooq/spring/JooqExceptionTranslatorProvider.java
  - jdbi/build.gradle
  - jdbi/src/main/java/io/micronaut/configuration/jdbi/JdbiFactory.java
  - jdbi/src/main/java/io/micronaut/configuration/jdbi/transaction/micronaut/MicronautDataTransactionHandler.java
  - mybatis/build.gradle.kts
  - mybatis/src/main/java/io/micronaut/configuration/mybatis/MyBatisFactory.java
---

# jOOQ, Jdbi and MyBatis integrations

These three modules sit on top of whichever JDBC pool module the application uses. None of them creates a connection pool; each fans out with `@EachBean(DataSource.class)` and gives the resulting beans the data source's name, so `@Named("other") DSLContext` talks to `datasources.other`.

| Module | Artifact | Entry beans per data source | Activation |
|---|---|---|---|
| `jooq` | `micronaut-jooq` | `org.jooq.Configuration`, `org.jooq.DSLContext` | `@Requires(classes = DSLContext.class)` (`jooq/.../package-info.java`) |
| `jdbi` | `micronaut-jdbi` | `org.jdbi.v3.core.Jdbi` | `@Requires(classes = Jdbi.class)` |
| `mybatis` | `micronaut-mybatis` | MyBatis `Configuration`, `SqlSessionFactory`, `SqlSessionManager` | `@Requires(classes = SqlSessionFactory.class)` |

## jOOQ

### Bean chain

```mermaid
flowchart LR
    ds["DataSource (name)"]
    cf["R2DBC ConnectionFactory (name)"]
    jcf["JooqConfigurationFactory"]
    rcf["R2dbcJooqConfigurationFactory"]
    conf["org.jooq.Configuration (name)"]
    dsl["DSLContext (name)"]
    ds --> jcf --> conf
    cf --> rcf --> conf
    conf -->|"DSLContextFactory"| dsl
```

- `JooqConfigurationFactory` (`@EachBean(DataSource.class)`) and `R2dbcJooqConfigurationFactory` (`@EachBean(ConnectionFactory.class)`, only when `io.r2dbc.spi.ConnectionFactory` is on the classpath) both call `AbstractJooqConfigurationFactory.jooqConfiguration(...)`.
- The base method injects optional same-named beans — `TransactionProvider`, `Settings`, `ExecutorProvider`, `RecordMapperProvider`, `RecordUnmapperProvider`, `MetaProvider`, `ConverterProvider` — and collects all same-named `ExecuteListenerProvider`, `RecordListenerProvider`, `VisitListenerProvider`, `TransactionListenerProvider` and `DiagnosticsListenerProvider` beans.
- JDBC: if a same-named `ConnectionProvider` exists it is used, otherwise the `DataSource` is set directly.
- `DSLContextFactory` (`@EachBean(Configuration.class)`) returns a `DefaultDSLContext` subclass whose `transaction(...)` / `transactionResult(...)` methods run the callback inside `TransactionStatus.propagate(...)` when the configuration carries a Micronaut transaction status, so code inside a jOOQ transaction lambda sees the Micronaut transaction.

### Configuration

| Key | Applies to | Meaning |
|---|---|---|
| `jooq.datasources.<name>.sql-dialect` | JDBC | Explicit `SQLDialect`. If absent, the dialect is **detected by opening a connection** at bean creation (`AbstractJooqConfigurationProperties.determineSqlDialect`), after unwrapping via `DataSourceResolver`. |
| `jooq.datasources.<name>.json-converter-enabled` | JDBC | Use `JsonConverterProvider` (Micronaut `JsonMapper`) for `JSON`/`JSONB` when no `ConverterProvider` bean is given. Default `false`. |
| `jooq.r2dbc-datasources.<name>.sql-dialect` / `.json-converter-enabled` | R2DBC | Same; a missing dialect becomes `SQLDialect.DEFAULT` (no detection). |

### Transactions

| Bean | Condition | Bridges |
|---|---|---|
| `MicronautTransactionProvider` | `@EachBean(DataSourceTransactionManager.class)` from `micronaut-data-tx-jdbc` | jOOQ `begin/commit/rollback` → Micronaut `DataSourceTransactionManager`; stores status under key `io.micronaut.transaction` |
| `spring.SpringTransactionProvider` | `@EachBean(PlatformTransactionManager.class)` | jOOQ → Spring transactions |
| `spring.JooqExceptionTranslatorProvider` | `SQLExceptionTranslator` on classpath, per `DataSource` | Translates SQL exceptions with Spring's translator via an `ExecuteListener` |

`jakarta.persistence-api` is an `api` dependency only so that `@Entity` can be used to register generated `UpdatableRecord`s for reflection in native images (`jooq/build.gradle` comment). The module has an additional `txTest` source set run by `check`.

## Jdbi

`JdbiFactory.jdbi(...)` (`jdbi/src/main/java/io/micronaut/configuration/jdbi/JdbiFactory.java`):

1. `Jdbi.create(dataSource)` and `installPlugins()` (ServiceLoader-discovered plugins).
2. Applies optional same-named `TransactionHandler`, `StatementBuilderFactory` and `JdbiCustomizer` beans.
3. Installs `H2DatabasePlugin` if `org.h2.Driver` is on the classpath, because it is not ServiceLoader-registered.

Transaction handlers: `MicronautDataTransactionHandler` (`@EachBean(DataSourceTransactionManager.class)`) maps begin/commit/rollback, isolation levels and savepoints onto Micronaut's `DataSourceTransactionManager`; `SpringTransactionHandler` does the same for Spring's `PlatformTransactionManager`. `jdbi3-core` is consumed with Caffeine excluded; `micronaut-cache-caffeine` is a runtime dependency instead (`jdbi/build.gradle`).

## MyBatis

`MyBatisFactory` (`mybatis/src/main/java/io/micronaut/configuration/mybatis/MyBatisFactory.java`, since 7.1.0):

| Method | Produces |
|---|---|
| `myBatisConfiguration` (`@EachBean(DataSource)`) | `org.apache.ibatis.session.Configuration` with an `Environment(name, transactionFactory, dataSource)`; uses a same-named `TransactionFactory` bean or `JdbcTransactionFactory`; then runs every same-named `MyBatisConfigurationCustomizer` |
| `sqlSessionFactory` (`@EachBean(Configuration)`) | `SqlSessionFactory` via `SqlSessionFactoryBuilder` |
| `sqlSessionManager` (`@EachBean(SqlSessionFactory)`, typed `SqlSessionManager`) | thread-safe `SqlSessionManager` |

Mappers are registered by the application inside a `MyBatisConfigurationCustomizer`; there is no mapper scanning in this module. Sample applications in Java, Groovy, Kotlin and Python live in `tests/mybatis-*`.
