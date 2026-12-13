---
title: Backends
summary: The per-database implementation modules (JDBC, R2DBC, Hibernate JPA/Reactive, MongoDB, Azure Cosmos DB, Spring compat), their repository annotations, operations classes and config prefixes.
order: 50
sources:
  - settings.gradle
  - data-jdbc/build.gradle
  - data-jdbc/src/main/java/io/micronaut/data/jdbc/annotation/JdbcRepository.java
  - data-jdbc/src/main/java/io/micronaut/data/jdbc/config/DataJdbcConfiguration.java
  - data-r2dbc/src/main/java/io/micronaut/data/r2dbc/config/DataR2dbcConfiguration.java
  - data-mongodb/src/main/java/io/micronaut/data/mongodb/conf/MongoDataConfiguration.java
  - data-azure-cosmos/src/main/java/io/micronaut/data/cosmos/config/CosmosDatabaseConfiguration.java
  - data-hibernate-jpa/build.gradle
  - data-spring-jpa/build.gradle
---

# Backends

Each backend supplies a `RepositoryOperations` implementation, a repository stereotype annotation (which selects the `QueryBuilder` and operations type at compile time) and Micronaut configuration.

| Module | Query language | Main classes | Config prefix |
|---|---|---|---|
| `data-jdbc` | SQL via `SqlQueryBuilder` | `@JdbcRepository`, `DefaultJdbcRepositoryOperations`, `JdbcRepositoryOperations`, `JdbcOperations`, `DataJdbcConfiguration`; vendor converter factories for MySQL, Oracle, Postgres | `datasources.<name>` (`@EachProperty(DataJdbcConfiguration.PREFIX, primary = "default")`) |
| `data-r2dbc` | SQL | `@R2dbcRepository`, `DefaultR2dbcRepositoryOperations`, `R2dbcRepositoryOperations`, `ReactorReactiveRepositoryOperations`, `DataR2dbcConfiguration` | `@EachProperty(BasicR2dbcProperties.PREFIX, primary = "default")`; the prefix constant is defined in the external `micronaut-r2dbc` library, not in this repo |
| `data-hibernate-jpa` | JPA-QL via `JpaQueryBuilder` | plain `@Repository` (JPA-QL is the default query builder; no dedicated stereotype found), `@EntityGraph` from `data-jpa`, `HibernateJpaOperations`, `AbstractHibernateOperations`, `PhysicalNamingStrategyConfiguration` | Hibernate/JPA config from `micronaut-sql` |
| `data-hibernate-reactive` | JPA-QL | Reactive Hibernate operations on top of `data-hibernate-jpa` and `micronaut-hibernate-reactive` | - |
| `data-jpa` | - | JPA-specific annotations, criteria/specification support (depends on `data-runtime`, `data-model`) | - |
| `data-mongodb` | MongoDB query documents via `MongoQueryBuilder` (from `data-document-model`) | `DefaultMongoRepositoryOperations`, `DefaultReactiveMongoRepositoryOperations`, `MongoCollectionsCreator`, `MongoDataConfiguration` | `micronaut.data.mongodb` (`create-collections` flag) |
| `data-azure-cosmos` | Cosmos SQL-like query | `CosmosRepositoryOperations`, `SyncCosmosRepositoryOperations`, `DefaultReactiveCosmosRepositoryOperations`, `CosmosDatabaseInitializer`, `CosmosDatabaseConfiguration` | `azure.cosmos.database`; initializer requires `azure.cosmos.endpoint` and `azure.cosmos.key` |
| `data-spring`, `data-spring-jdbc`, `data-spring-jpa` | - | Spring Data `Repository` support and Spring transaction compatibility | - |

Stereotype annotations found: `@JdbcRepository`, `@R2dbcRepository` (`data-r2dbc/.../annotation/R2dbcRepository.java`), `@MongoRepository` (`data-mongodb/.../annotation/MongoRepository.java`), `@CosmosRepository` (`data-azure-cosmos/.../annotation/CosmosRepository.java`).

## Notes

- `data-jdbc` compiles against optional drivers (`ojdbc11`, `postgresql`, `mysql-connector-j`, pgvector) as `compileOnly`; applications bring their own driver. Tests run against H2, MariaDB, MySQL, PostgreSQL, MS SQL Server and Oracle through Test Resources (`data-jdbc/build.gradle`).
- JDBC `@JdbcRepository` requires a `dialect` (`Dialect` enum) and has optional `version` for SQL generation (since 5.2). `implicitQueries = false`, `namedParameters = false` (positional parameters).
- Document stores (`data-mongodb`, `data-azure-cosmos`) require `data-document-processor` on the annotation-processor path; the processor fails otherwise (see [Annotation processor](processor.md)).
- `data-mongodb` depends on `data-connection` and the `micronaut-mongo` reactive and sync drivers plus `micronaut-serde-bson`; Cosmos depends on `micronaut-azure-cosmos` and `micronaut-serde-jackson`.
- Vector search (pgvector, Oracle, MySQL `DISTANCE(`) is handled by `VectorSearchMethodMatcher` in the processor and `VectorSimilarityDialect` in `data-model`.
- Multi-tenancy modes (datasource, schema, discriminator, Mongo database) are demonstrated in `doc-examples/*multitenancy*`.
- Sibling Micronaut modules such as Flyway and Coherence appear as imported catalogs and have a `coherence-example-java` doc example; their integration is not in a dedicated module here.
