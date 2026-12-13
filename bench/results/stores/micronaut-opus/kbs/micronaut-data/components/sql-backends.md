---
title: SQL back ends (JDBC and R2DBC)
summary: data-jdbc and data-r2dbc - @JdbcRepository/@R2dbcRepository, per-DataSource/ConnectionFactory operations beans, dialect-specific behaviour, vector and JSON support, schema generation and datasources.* configuration.
order: 60
sources:
  - data-jdbc/build.gradle
  - data-r2dbc/build.gradle
  - data-jdbc/src/main/java/io/micronaut/data/jdbc/annotation/JdbcRepository.java
  - data-jdbc/src/main/java/io/micronaut/data/jdbc/operations/DefaultJdbcRepositoryOperations.java
  - data-jdbc/src/main/java/io/micronaut/data/jdbc/config/DataJdbcConfiguration.java
  - data-jdbc/src/main/java/io/micronaut/data/jdbc/config/SchemaGenerator.java
  - data-r2dbc/src/main/java/io/micronaut/data/r2dbc/annotation/R2dbcRepository.java
  - data-r2dbc/src/main/java/io/micronaut/data/r2dbc/operations/DefaultR2dbcRepositoryOperations.java
  - data-r2dbc/src/main/java/io/micronaut/data/r2dbc/config/DataR2dbcConfiguration.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/operations/internal/sql/AbstractSqlRepositoryOperations.java
---

# SQL back ends (JDBC and R2DBC)

Both back ends generate **native SQL at compile time** with `SqlQueryBuilder` and run it without an ORM. They share most of their logic in `AbstractSqlRepositoryOperations` (`data-runtime/src/main/java/io/micronaut/data/runtime/operations/internal/sql/AbstractSqlRepositoryOperations.java`) and in the `SqlResultEntityTypeMapper`. They differ in the driver API: blocking `java.sql` for JDBC, reactive `io.r2dbc.spi` for R2DBC.

## Comparison

| | `data-jdbc` | `data-r2dbc` |
|---|---|---|
| Stereotype | `@JdbcRepository(dialect=…, dataSource=…, version=…)` | `@R2dbcRepository(dialect=…, dataSource=…, version=…)` |
| Operations interface | `JdbcRepositoryOperations` | `R2dbcRepositoryOperations`, `ReactorReactiveRepositoryOperations` |
| Implementation | `DefaultJdbcRepositoryOperations`, `@EachBean(DataSource.class)` | `DefaultR2dbcRepositoryOperations`, `@EachBean(ConnectionFactory.class)` |
| Raw driver access | `JdbcOperations` (`ConnectionCallback`, `PreparedStatementCallback`) | `R2dbcOperations` |
| Transactions | `DataSourceTransactionManager` from `data-tx-jdbc` (built by `TransactionManagersFactory`) | `DefaultR2dbcReactorTransactionOperations` (`R2dbcTransactionManagerFactory`) |
| Connections | `DefaultDataSourceConnectionOperations` from `data-connection-jdbc` | `DefaultR2dbcReactorConnectionOperations` (`R2dbcConnectionManagerFactory`) |
| Configuration prefix | `datasources.<name>.*` (`DataJdbcConfiguration.PREFIX`) | `r2dbc.datasources.<name>.*` (`BasicR2dbcProperties.PREFIX` from `micronaut-r2dbc`; see `doc-examples/r2dbc-example-java/src/main/resources/application.yml`) |
| Schema generator | `SchemaGenerator` (`@Context`) | `R2dbcSchemaGenerator` (`@Context`) |
| Async/reactive methods | Supported: async via `ExecutorAsyncOperations` on the `io` executor, reactive on top of that (`AsyncCapableRepository`, `ReactiveCapableRepository`) | Natively reactive (Reactor) |
| Upstream dependencies | `micronaut-jdbc` (`mnSql.micronaut.jdbc`) | `micronaut-r2dbc-core`, `r2dbc-spi`, `micronaut-reactor` |

### Stereotype configuration

`@JdbcRepository` (`data-jdbc/src/main/java/io/micronaut/data/jdbc/annotation/JdbcRepository.java`) declares `queryBuilder = SqlQueryBuilder.class`, `operations = JdbcRepositoryOperations.class`, `implicitQueries = false` and `namedParameters = false`. It also adds the `SqlResultConsumer` type role. `dialect()` is required, and `value`/`dataSource` default to `"default"`.

`@R2dbcRepository` uses the same settings and also overrides the positional parameter format: `$1` for `POSTGRES` and `@p1` for `SQL_SERVER` (`@SqlQueryConfiguration`). It registers the `tx-status` type role (`R2dbcRepository.PARAMETER_TX_STATUS_ROLE`) for a `ReactiveTransactionStatus` parameter.

## DefaultJdbcRepositoryOperations

Key points from `data-jdbc/src/main/java/io/micronaut/data/jdbc/operations/DefaultJdbcRepositoryOperations.java`:

- Takes the data-source name, `DataJdbcConfiguration`, `ConnectionOperations<Connection>` and `TransactionOperations<Connection>` as `@Parameter`s of the `@EachBean`. It also takes the `io` `ExecutorService`, `SchemaTenantResolver` (schema multi-tenancy), `JdbcSchemaHandler`, an optional `JsonMapper`, the dialect-specific `JdbcUpsertReturningExecutor`s and the `SqlExceptionMapper`s.
- Reads results with `ColumnNameResultSetReader`/`ColumnIndexResultSetReader` and binds parameters with `JdbcQueryStatement`.
- Caches the detected database version for each data source and checks it against the dialect target version (`databaseVersion`, `checkedTargetVersions`).
- Uses dialect-specific helpers. Oracle: `OracleReturningSupport`, `OracleJdbcUpsertReturningExecutor`, `OracleSqlExceptionMapper`, `OracleJdbcJsonColumnMapper`. SQL Server: `SqlServerJdbcUpsertReturningExecutor`.
- Batches inserts through `SqlBatchSupport` when the dialect allows it.

### Vendor converters

Registered conditionally with `@Requires(classes=…)` so that the driver stays optional:

| Class (`data-jdbc/.../convert/vendor/`) | Condition |
|---|---|
| `PostgresJdbcVectorConverter`, `PostgresTypeConvertersFactory` | `com.pgvector.PGvector` present |
| `PostgresJdbcSparseVectorConverter` | `PGsparsevec` present |
| `OracleJdbcVectorConverter`, `OracleTypeConvertersFactory` | Oracle `VECTOR` / `DATE` types present |
| `MySqlJdbcVectorConverter`, `MySqlTypeConvertersFactory` | `com.mysql.cj.jdbc.Driver` present |

R2DBC has the equivalents for Postgres (`io.r2dbc.postgresql.codec.Vector`) and Oracle (`VECTOR`, `OracleR2dbcVectorBindSupport`).

## Configuration

`DataJdbcConfiguration` is `@EachProperty("datasources", primary = "default")`. It sits beside the connection-pool settings that `micronaut-jdbc` reads from the same `datasources.<name>` block.

| Property under `datasources.<name>.` | Default | Meaning |
|---|---|---|
| `schema-generate` | `NONE` | `CREATE`, `CREATE_DROP`, `VALIDATE` (experimental) or `NONE` (`SchemaGenerate`) |
| `batch-generate` | `false` | Generate tables in a batch |
| `dialect` | `ANSI` | Runtime dialect |
| `dialect-options.*` | – | `DialectOptionsConfiguration` builder |
| `packages` | empty | Packages scanned for schema generation |
| `schema-generate-name(s)` | – | Target schema(s) for generation |
| `allow-connection-per-operation` | `true` | Open a connection per operation when none is bound |
| `enabled` | `true` | Toggle |
| `unique-result-on-find-one` | `false` | Fail when `findOne` returns several rows (marked `@NextMajorVersion("Make the default")`) |
| `default-fetch-size` | `Fetch.DEFAULT_FETCH_SIZE` | JDBC fetch size |

`DataR2dbcConfiguration` has the same schema/dialect/packages/fetch-size properties under the R2DBC data-source prefix.

`SchemaGenerator` (`data-jdbc/src/main/java/io/micronaut/data/jdbc/config/SchemaGenerator.java`) is a `@Context` bean documented as "used for testing purposes". It creates or drops tables for introspected `@MappedEntity` classes, or validates them with the dialect's `SqlTableMappingValidator` (`data-model/.../sql/validation/`). Production schema management usually uses Flyway or Liquibase from other Micronaut modules; the `micronaut-flyway` catalog is imported in `settings.gradle`.

## Testing

Both modules use the `io.micronaut.test-resources` Gradle plugin. Tests run against real databases started by Testcontainers: MySQL, MariaDB, Postgres, SQL Server, Oracle XE/Free (`data-jdbc/build.gradle:85-99`, `data-r2dbc/build.gradle:99-112`). H2 and H2GIS are used for fast in-memory tests. A build-time rule rejects `mssql-jdbc` versions that are not `jre8` builds.

## Non-obvious behaviour

- The JDBC module has a `compileOnly` dependency on `data-hibernate-jpa`. This supports mixed JDBC + Hibernate applications (see `doc-examples/example-hibernate-and-jdbc`).
- Repositories with a hard-coded `@Repository` data source that differs from the operations bean's data source are recorded in `repositoriesWithHardcodedDataSource`, and no runtime query builder is created for them (`AbstractSqlRepositoryOperations.java:189-200`).
- Tests set the system property `oracle.jdbc.timezoneAsRegion=false`.
