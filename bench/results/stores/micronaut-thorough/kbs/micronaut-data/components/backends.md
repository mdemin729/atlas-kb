---
title: Backends
summary: The per-database implementation modules (JDBC, R2DBC, MongoDB in depth; Hibernate, Cosmos DB, Spring in outline) - stereotype annotations, operations beans per datasource, config prefixes and behaviour.
order: 50
sources:
  - settings.gradle
  - data-jdbc
  - data-r2dbc
  - data-mongodb
  - data-jdbc/build.gradle
  - data-jdbc/src/main/java/io/micronaut/data/jdbc/annotation/JdbcRepository.java
  - data-jdbc/src/main/java/io/micronaut/data/jdbc/config/DataJdbcConfiguration.java
  - data-jdbc/src/main/java/io/micronaut/data/jdbc/config/SchemaGenerator.java
  - data-jdbc/src/main/java/io/micronaut/data/jdbc/operations/DefaultJdbcRepositoryOperations.java
  - data-jdbc/src/main/java/io/micronaut/data/jdbc/transaction/TransactionManagersFactory.java
  - data-r2dbc/src/main/java/io/micronaut/data/r2dbc/annotation/R2dbcRepository.java
  - data-r2dbc/src/main/java/io/micronaut/data/r2dbc/config/DataR2dbcConfiguration.java
  - data-r2dbc/src/main/java/io/micronaut/data/r2dbc/operations/DefaultR2dbcRepositoryOperations.java
  - data-r2dbc/src/main/java/io/micronaut/data/r2dbc/connection/DefaultR2dbcReactorConnectionOperations.java
  - data-mongodb/build.gradle
  - data-mongodb/src/main/java/io/micronaut/data/mongodb/annotation/MongoRepository.java
  - data-mongodb/src/main/java/io/micronaut/data/mongodb/conf/MongoDataConfiguration.java
  - data-mongodb/src/main/java/io/micronaut/data/mongodb/conf/RequiresSyncMongo.java
  - data-mongodb/src/main/java/io/micronaut/data/mongodb/operations/DefaultMongoRepositoryOperations.java
  - data-mongodb/src/main/java/io/micronaut/data/mongodb/init/AbstractMongoCollectionsCreator.java
  - data-mongodb/src/main/java/io/micronaut/data/mongodb/init/MongoCollectionsCreator.java
  - data-mongodb/src/main/java/io/micronaut/data/mongodb/session/MongoConnectionOperationsImpl.java
  - data-mongodb/src/main/java/io/micronaut/data/mongodb/transaction/MongoTransactionOperationsImpl.java
  - data-azure-cosmos/src/main/java/io/micronaut/data/cosmos/config/CosmosDatabaseConfiguration.java
  - data-hibernate-jpa/build.gradle
  - data-spring-jpa/build.gradle
---

# Backends

Each backend supplies a `RepositoryOperations` implementation, a repository stereotype annotation (a `@RepositoryConfiguration` meta-annotation that selects the `QueryBuilder` and operations type at compile time) and Micronaut configuration. At run time `DataInterceptorResolver` finds the operations bean through the stereotype's `operations` type and the datasource name (see [Model and runtime](model-and-runtime.md)).

| Module | Query language | Main classes | Config prefix |
|---|---|---|---|
| `data-jdbc` | SQL via `SqlQueryBuilder` | `@JdbcRepository`, `DefaultJdbcRepositoryOperations`, `JdbcRepositoryOperations`, `JdbcOperations`, `DataJdbcConfiguration`, `SchemaGenerator`; vendor converter factories for MySQL, Oracle, Postgres | `datasources.<name>` (`@EachProperty(DataJdbcConfiguration.PREFIX, primary = "default")`) |
| `data-r2dbc` | SQL via `SqlQueryBuilder` | `@R2dbcRepository`, `DefaultR2dbcRepositoryOperations`, `R2dbcRepositoryOperations`, `R2dbcOperations`, `DataR2dbcConfiguration`, `R2dbcSchemaGenerator` | `@EachProperty(BasicR2dbcProperties.PREFIX, primary = "default")`; the constant is defined in the external `micronaut-r2dbc` library |
| `data-hibernate-jpa` | JPA-QL via `JpaQueryBuilder` | plain `@Repository` (JPA-QL is the default query builder), `@EntityGraph` from `data-jpa`, `HibernateJpaOperations`, `AbstractHibernateOperations`, `PhysicalNamingStrategyConfiguration` | Hibernate/JPA config from `micronaut-sql` |
| `data-hibernate-reactive` | JPA-QL | Reactive Hibernate operations on top of `data-hibernate-jpa` and `micronaut-hibernate-reactive` | - |
| `data-jpa` | - | JPA-specific annotations, criteria/specification support (depends on `data-runtime`, `data-model`) | - |
| `data-mongodb` | MongoDB documents via `MongoQueryBuilder` (from `data-document-model`) | `@MongoRepository`, `DefaultMongoRepositoryOperations`, `DefaultReactiveMongoRepositoryOperations`, `MongoCollectionsCreator`, `MongoDataConfiguration` | `micronaut.data.mongodb`; Mongo client config comes from `micronaut-mongo` |
| `data-azure-cosmos` | Cosmos SQL-like query | `@CosmosRepository`, `CosmosRepositoryOperations`, `SyncCosmosRepositoryOperations`, `DefaultReactiveCosmosRepositoryOperations`, `CosmosDatabaseInitializer`, `CosmosDatabaseConfiguration` | `azure.cosmos.database`; initializer requires `azure.cosmos.endpoint` and `azure.cosmos.key` |
| `data-spring`, `data-spring-jdbc`, `data-spring-jpa` | - | Spring Data `Repository` support and Spring transaction compatibility | - |

The Hibernate, Cosmos DB and Spring rows describe module contents from file names and build files; their code was not read in detail.

## JDBC (`data-jdbc`)

### Stereotype

`@JdbcRepository` is `@RepositoryConfiguration(queryBuilder = SqlQueryBuilder.class, operations = JdbcRepositoryOperations.class, implicitQueries = false, namedParameters = false, typeRoles = SqlResultConsumer.ROLE)` plus `@Repository` (`data-jdbc/src/main/java/io/micronaut/data/jdbc/annotation/JdbcRepository.java`). `value` and `dataSource` both alias `@Repository.value` and default to `"default"`; `dialect` is mandatory and aliases `@Repository.dialect`; `version` (since 5.2) pins the target SQL dialect version.

### Operations bean

`DefaultJdbcRepositoryOperations` is `@EachBean(DataSource.class)`: one instance per configured `DataSource`, receiving that datasource's name, its `DataJdbcConfiguration`, and the matching `ConnectionOperations<Connection>` and `TransactionOperations<Connection>` beans via `@Parameter`. It extends `AbstractSqlRepositoryOperations` from `data-runtime`, so SQL generation, entity mapping, cascades and batch handling are shared with R2DBC.

- **Connection handling**: every read goes through `executeRead` (`ConnectionDefinition.READ_ONLY`), every write through `executeWrite` (`ConnectionDefinition.DEFAULT`); both call `ConnectionOperations.execute`, so they reuse a connection opened by `@Transactional` or `@Connectable` when present. If `allow-connection-per-operation` is false and no connection is active, they throw `DataAccessException` ("Connection is required for this operation ..."). Default is `true`.
- **Schema multi-tenancy**: when a `SchemaTenantResolver` bean exists, `applySchema` calls `JdbcSchemaHandler.useSchema` on the connection before each operation.
- **Async and reactive** are not native: `async()` returns an `ExecutorAsyncOperations` over the `io` executor and `reactive()` wraps it in `ExecutorReactiveOperations`. `TransactionManagersFactory` adds an `AsyncUsingSyncTransactionOperations` bean per `DataSource` so `CompletionStage` and Kotlin coroutine methods can run in a synchronous transaction manager.
- **`findOne`**: by default only the first row is read (the statement is limited to a single result). With `unique-result-on-find-one=true` a second row raises `NonUniqueResultException`; for queries with joins all rows are consumed to assemble the entity graph.
- **Dialect specifics**: Oracle `INSERT/UPDATE ... RETURNING` is handled through `OracleReturningSupport`; upsert-with-returning is dispatched to a per-dialect `JdbcUpsertReturningExecutor` (Oracle and SQL Server implementations exist); `SqlExceptionMapper` beans (for example `OracleSqlExceptionMapper`) are grouped by `Dialect` and applied to `SQLException`s.
- **Resources**: the class is `AutoCloseable`/`@PreDestroy` and shuts down its executor resolver.

### Configuration (`DataJdbcConfiguration`, prefix `datasources.<name>`)

| Property | Default | Meaning |
|---|---|---|
| `dialect` | `ANSI` | `Dialect` used by the schema generator and operations |
| `dialect-options.version` | unset | Target dialect version (`SqlDialectOptionsConfiguration`) |
| `schema-generate` | `NONE` | `CREATE`, `CREATE_DROP`, `VALIDATE`, ... (`SchemaGenerate`) |
| `schema-generate-name` / `schema-generate-names` | unset | Schema(s) to create and use before generating or validating |
| `batch-generate` | `false` | Generate DDL in batch when the dialect allows batching |
| `packages` | empty | Restrict schema generation to these entity packages |
| `allow-connection-per-operation` | `true` | See above |
| `unique-result-on-find-one` | `false` | Fail on multiple rows for `findOne` (marked `@NextMajorVersion` to become the default) |
| `default-fetch-size` | `Fetch.DEFAULT_FETCH_SIZE` | Statement fetch size |
| `enabled` | `true` | `Toggleable` flag; `SchemaGenerator` skips a disabled datasource (other effects were not traced) |

`SchemaGenerator` (`@Context`, described in its Javadoc as "used for testing purposes") runs `@PostConstruct`: for each enabled configuration with `schema-generate` not `NONE` it finds `@MappedEntity` introspections (inner classes, abstract classes and `@JsonSubView` types are skipped; `@JsonView` entities sort last), unwraps `DelegatingDataSource`, optionally creates and selects the configured schemas, then generates DDL with `SqlQueryBuilder` or, for `VALIDATE`, checks the existing tables with the dialect's `SqlTableMappingValidator` (only one validator per dialect is allowed).

### Build notes

`data-jdbc` has `api` dependencies on `data-runtime`, `data-tx-jdbc` and `data-connection-jdbc`; the Oracle, Postgres, MySQL and pgvector drivers are `compileOnly`, so applications bring their own. Tests run against H2, MariaDB, MySQL, PostgreSQL, MS SQL Server and Oracle through Test Resources, with the MS SQL driver restricted to JDK8-compatible versions (`data-jdbc/build.gradle`). Each database has a spec extending `AbstractRepositorySpec` from [`data-tck`](data-tck.md) (for example `data-jdbc/src/test/groovy/io/micronaut/data/jdbc/h2/H2RepositorySpec.groovy`).

## R2DBC (`data-r2dbc`)

- `@R2dbcRepository` mirrors `@JdbcRepository` (same `value`/`dataSource`/`dialect`/`version`, `implicitQueries = false`, `namedParameters = false`) but selects `R2dbcRepositoryOperations`, adds a `tx-status` type role for `ReactiveTransactionStatus` parameters, and carries `@SqlQueryConfiguration` that changes the positional parameter format for `POSTGRES` (`$1`) and `SQL_SERVER` (`@p1`).
- `DefaultR2dbcRepositoryOperations` is `@EachBean(ConnectionFactory.class)` and package-private. It extends the same `AbstractSqlRepositoryOperations`, implements the reactive facet natively (`reactive()` returns `DefaultR2dbcReactiveRepositoryOperations`, built on Reactor) and gets the blocking `RepositoryOperations` API through `BlockingExecutorReactorRepositoryOperations.block(...)`, which runs the Mono under the current `PropagatedContext`. `async()` adapts the reactive operations with `ReactorToAsyncOperationsAdaptor`. Result rows are read with `Row` index base `0` (JDBC uses `1`).
- Cascades use `ReactiveCascadeOperations`; entity and batch persist/update build `R2dbcEntityOperations` / `R2dbcEntitiesOperations` and return `Mono`/`Flux`.
- `DefaultR2dbcReactorConnectionOperations` (`@EachBean(ConnectionFactory.class)`) opens connections with `connectionFactory.create()`, applies the tenant schema (`R2dbcSchemaHandler.useSchema`) before the handler runs, and captures an `R2dbcConnectionState` for new connections that is restored when the connection is closed (returned to the pool).
- Dialect-specific beans: `R2dbcUpsertReturningExecutor` (Oracle, SQL Server), `VectorBindSupport` (Oracle), `R2dbcExceptionMapper` (Oracle) and converter factories for Oracle and Postgres vectors. `OracleTransactionPriorityReactiveTransactionExecutionListener` lives in the `transaction` package.
- `DataR2dbcConfiguration` has the same schema-generation settings as the JDBC one (`schema-generate`, `batch-generate`, `dialect`, `dialect-options`, `packages`, `schema-generate-name(s)`, `default-fetch-size`) and additionally holds the `ConnectionFactory` and a `Provider<R2dbcOperations>`. It has no `enabled` or connection-per-operation switch.

## MongoDB (`data-mongodb`)

### Stereotype and processor requirement

`@MongoRepository` configures `MongoQueryBuilder`, `MongoRepositoryOperations`, `implicitQueries = true`, `namedParameters = false` and `queryDtoTypes = BsonDocument.class`; `value` and `serverName` alias `@Repository.value` (default `"default"`), and `databaseName` selects the database. It is annotated `@DocumentProcessorRequired`, so the build must put `data-document-processor` on the annotation-processor path; the module's own `build.gradle` does so. Query annotations: `@MongoFindQuery`, `@MongoAggregateQuery`, `@MongoUpdateQuery`, `@MongoUpdateReturningQuery`, `@MongoDeleteQuery`, `@MongoFilter`, `@MongoProjection`, `@MongoSort`, `@MongoCollation` and option annotations (`@MongoFindOptions`, `@MongoAggregateOptions`, ...).

### Driver selection and beans

`@RequiresSyncMongo` (class `com.mongodb.client.MongoClient` present and `NotReactiveDriverSelectedCondition`) and the reactive counterpart gate the beans, and `micronaut.data.mongodb.driver-type` (`SYNC` or `REACTIVE`) picks one when both drivers are on the class path. `data-mongodb` has `api` dependencies on `data-runtime`, `data-document-model`, `data-connection`, serde BSON/support and the `micronaut-mongo` sync and reactive modules.

`DefaultMongoRepositoryOperations` is `@EachBean(MongoClient.class)`; the bean named `Primary` is the default client. Its constructor looks up the `MongoDatabaseNameProvider` and `MongoConnectionOperations` with the same name qualifier. All work runs inside `withClientSession`, i.e. `MongoConnectionOperations.execute(ConnectionDefinition.DEFAULT, ...)`, which starts a `ClientSession` (`MongoConnectionOperationsImpl.openConnection` calls `mongoClient.startSession()`), reusing an existing session if one is propagated. `findStream` streams from a live cursor only when a session is already active, otherwise it materialises a list inside a temporary session.

### Behaviour that differs from the SQL backends

- `findAll(PagedQuery)`, `count(PagedQuery)` and `findStream(PagedQuery)` throw `DataAccessException("Not supported!")`; only prepared-query variants are implemented. `findPage` over a prepared query returns a `Page` whose total is `-1` (unknown).
- `findOne(PreparedQuery)` branches on the prepared query: count, aggregation pipeline or filtered find. `execute(...)` supports only `UPDATE_RETURNING` (via `findOneAndUpdate`) and rejects collection return types.
- Optimistic locking in `executeUpdate` is checked by comparing the modified count; `deleteAll` with `all()` uses `deleteMany` with an empty filter.
- Entity-insert fills a missing id from the inserted id returned by the driver.
- Entities and results are encoded through BSON codecs registered by `DataCodecRegistry` / `MappedEntityCodec` in the `serde` package; `ignore-json-views` disables `@JsonView` handling.

### Transactions

`MongoTransactionOperationsImpl` extends `AbstractDefaultTransactionOperations<ClientSession>`: `doBegin` calls `startTransaction` with the definition's timeout as `maxCommitTime`, `doCommit` calls `commitTransaction`, `doRollback` calls `abortTransaction`, and `getConnection()` throws `NoTransactionException` when the session has no active transaction. Reactive variants are `DefaultMongoReactorConnectionOperations` / `DefaultMongoReactorTransactionOperations`. See [Transactions and connections](transactions-and-connections.md).

### Configuration (`MongoDataConfiguration`, prefix `micronaut.data.mongodb`)

| Property | Meaning |
|---|---|
| `create-collections` | When `true`, `MongoCollectionsCreator` (sync) or `MongoReactiveCollectionsCreator` creates a collection for every `@MappedEntity` (and join collections for many-to-many and foreign-key associations) at startup if it does not exist |
| `driver-type` | `SYNC` or `REACTIVE`, to choose when both drivers are present |
| `ignore-json-views` | Ignore `@JsonView` on mapped entity properties when encoding and decoding |

The database name must come from `@MongoRepository(databaseName)` or the connection URL; otherwise `MongoDataConfiguration.DATABASE_CONFIGURATION_ERROR_MESSAGE` is raised.

## Other notes

- Document stores (`data-mongodb`, `data-azure-cosmos`) require `data-document-processor` on the annotation-processor path; the processor fails otherwise (see [Annotation processor](processor.md)).
- Cosmos depends on `micronaut-azure-cosmos` and `micronaut-serde-jackson`.
- Vector search (pgvector, Oracle, MySQL `DISTANCE(`) is handled by `VectorSearchMethodMatcher` in the processor and `VectorSimilarityDialect` in `data-model`; JDBC and R2DBC each ship vendor vector converters.
- Multi-tenancy modes (datasource, schema, discriminator, Mongo database) are demonstrated in [Documentation examples](doc-examples.md).
- Sibling Micronaut modules such as Flyway and Coherence appear as imported catalogs and have a `coherence-example-java` doc example; their integration is not in a dedicated module here.
