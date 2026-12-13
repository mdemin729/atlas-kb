---
title: Interfaces
summary: Everything crossing the repository boundary - the io.micronaut.data Maven artifacts and public APIs it publishes, and the libraries, databases and configuration it consumes.
order: 20
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - data-bom/build.gradle
  - data-model/build.gradle
  - data-processor/build.gradle
  - data-runtime/build.gradle
  - data-jdbc/build.gradle
  - data-r2dbc/build.gradle
  - data-hibernate-jpa/build.gradle
  - data-hibernate-reactive/build.gradle
  - data-mongodb/build.gradle
  - data-azure-cosmos/build.gradle
  - data-spring/build.gradle
  - data-spring-jdbc/build.gradle
  - data-spring-jpa/build.gradle
  - data-tx/build.gradle
  - data-connection/build.gradle
  - data-connection-jdbc/build.gradle
provides:
  - kind: package
    name: "io.micronaut.data:micronaut-data-bom"
    note: BOM for all published Micronaut Data modules
  - kind: package
    name: "io.micronaut.data:micronaut-data-model"
    note: Annotations, repository interfaces, operations SPI, query builders
  - kind: package
    name: "io.micronaut.data:micronaut-data-processor"
    note: Compile-time annotation processor for repositories
  - kind: package
    name: "io.micronaut.data:micronaut-data-document-processor"
    note: Annotation processor add-on required for MongoDB and Cosmos repositories
  - kind: package
    name: "io.micronaut.data:micronaut-data-jpa-metamodel-processor"
    note: Generates JPA static metamodel classes
  - kind: package
    name: "io.micronaut.data:micronaut-data-runtime"
  - kind: package
    name: "io.micronaut.data:micronaut-data-tx"
    note: Transaction management (@Transactional)
  - kind: package
    name: "io.micronaut.data:micronaut-data-connection"
  - kind: package
    name: "io.micronaut.data:micronaut-data-document-model"
  - kind: package
    name: "io.micronaut.data:micronaut-data-jpa"
  - kind: package
    name: "io.micronaut.data:micronaut-data-hibernate-jpa"
  - kind: package
    name: "io.micronaut.data:micronaut-data-hibernate-reactive"
  - kind: package
    name: "io.micronaut.data:micronaut-data-tx-hibernate"
  - kind: package
    name: "io.micronaut.data:micronaut-data-connection-hibernate"
  - kind: package
    name: "io.micronaut.data:micronaut-data-jdbc"
  - kind: package
    name: "io.micronaut.data:micronaut-data-connection-jdbc"
  - kind: package
    name: "io.micronaut.data:micronaut-data-tx-jdbc"
  - kind: package
    name: "io.micronaut.data:micronaut-data-r2dbc"
  - kind: package
    name: "io.micronaut.data:micronaut-data-mongodb"
  - kind: package
    name: "io.micronaut.data:micronaut-data-azure-cosmos"
  - kind: package
    name: "io.micronaut.data:micronaut-data-spring"
  - kind: package
    name: "io.micronaut.data:micronaut-data-spring-jdbc"
  - kind: package
    name: "io.micronaut.data:micronaut-data-spring-jpa"
  - kind: package
    name: "io.micronaut.data:micronaut-data-tck"
    note: Published test kit for back-end implementations
  - kind: package
    name: "io.micronaut.data:micronaut-data-document-tck"
    note: Published test kit for document back ends
consumes:
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-aop"
  - kind: package
    name: "io.micronaut:micronaut-core-reactive"
  - kind: package
    name: "io.micronaut:micronaut-runtime"
  - kind: package
    name: "io.micronaut:micronaut-context-propagation"
  - kind: package
    name: "io.micronaut:micronaut-json-core"
  - kind: package
    name: "io.projectreactor:reactor-core"
  - kind: package
    name: "jakarta.persistence:jakarta.persistence-api"
  - kind: package
    name: "jakarta.transaction:jakarta.transaction-api"
  - kind: package
    name: "org.antlr:antlr4-runtime"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator-java"
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc"
  - kind: package
    name: "io.micronaut.sql:micronaut-hibernate-jpa"
  - kind: package
    name: "io.micronaut.sql:micronaut-hibernate-reactive"
  - kind: package
    name: "org.hibernate.orm:hibernate-core"
  - kind: package
    name: "io.micronaut.r2dbc:micronaut-r2dbc-core"
  - kind: package
    name: "io.r2dbc:r2dbc-spi"
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-bson"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-support"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jackson"
  - kind: package
    name: "io.micronaut.mongodb:micronaut-mongo-sync"
  - kind: package
    name: "io.micronaut.mongodb:micronaut-mongo-reactive"
  - kind: package
    name: "io.micronaut.azure:micronaut-azure-cosmos"
  - kind: package
    name: "com.fasterxml.jackson.core:jackson-databind"
  - kind: package
    name: "com.fasterxml.jackson.core:jackson-annotations"
  - kind: package
    name: "org.springframework.data:spring-data-commons"
  - kind: package
    name: "org.springframework.data:spring-data-jpa"
  - kind: package
    name: "io.micronaut.spring:micronaut-spring"
  - kind: package
    name: "jakarta.data:jakarta.data-api"
    note: Optional (compileOnly) Jakarta Data integration
  - kind: package
    name: "io.micronaut.multitenancy:micronaut-multitenancy"
    note: Optional tenant resolution
  - kind: datastore
    name: "PostgreSQL"
  - kind: datastore
    name: "MySQL"
  - kind: datastore
    name: "MariaDB"
  - kind: datastore
    name: "Oracle Database"
  - kind: datastore
    name: "SQL Server"
  - kind: datastore
    name: "H2"
  - kind: datastore
    name: "SQLite"
  - kind: datastore
    name: "MongoDB"
  - kind: datastore
    name: "Azure Cosmos DB"
---

# Interfaces

Micronaut Data is a library. It exposes **no HTTP, RPC, topic or CLI interfaces**. Its boundary consists of the **Maven artifacts it publishes**, the **Java APIs and annotations** in them, the **configuration properties** it reads, and the **libraries and databases** it relies on at run time.

Artifact names come from `projectGroupId=io.micronaut.data` (`gradle.properties`) together with `useStandardizedProjectNames = true` (`settings.gradle:23`), which prefixes every project directory with `micronaut-`. The current version is `5.2.5`.

## Provides

### Published artifacts

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.data:micronaut-data-bom` | BOM. Excludes projects whose names contain `benchmark`/`example` or end in `-tck` | `data-bom/build.gradle` |
| package | `io.micronaut.data:micronaut-data-model` | Annotations, repository interfaces, `RepositoryOperations` SPI, persistent model, `SqlQueryBuilder`/`JpaQueryBuilder` | `data-model/build.gradle` |
| package | `io.micronaut.data:micronaut-data-processor` | Annotation processor (`RepositoryTypeElementVisitor`, method matchers) | `data-processor/build.gradle` |
| package | `io.micronaut.data:micronaut-data-document-processor` | Processor add-on for `@MongoRepository`/`@CosmosRepository` | `data-document-processor/` |
| package | `io.micronaut.data:micronaut-data-jpa-metamodel-processor` | JPA static metamodel generator | `data-jpa-metamodel-processor/` |
| package | `io.micronaut.data:micronaut-data-runtime` | Introduction advice, interceptors, mappers, events, config | `data-runtime/build.gradle` |
| package | `io.micronaut.data:micronaut-data-tx` | `@Transactional`, `TransactionOperations` | `data-tx/build.gradle` |
| package | `io.micronaut.data:micronaut-data-connection` | `@Connectable`, `ConnectionOperations` | `data-connection/build.gradle` |
| package | `io.micronaut.data:micronaut-data-document-model` | `MongoQueryBuilder`, `CosmosSqlQueryBuilder`, serde helpers | `data-document-model/` |
| package | `io.micronaut.data:micronaut-data-jpa` | `JpaRepository`, `JpaRepositoryOperations`, `@EntityGraph` | `data-jpa/` |
| package | `io.micronaut.data:micronaut-data-hibernate-jpa` | Hibernate ORM back end | `data-hibernate-jpa/build.gradle` |
| package | `io.micronaut.data:micronaut-data-hibernate-reactive` | Hibernate Reactive back end | `data-hibernate-reactive/build.gradle` |
| package | `io.micronaut.data:micronaut-data-tx-hibernate` | `HibernateTransactionManager` | `data-tx-hibernate/` |
| package | `io.micronaut.data:micronaut-data-connection-hibernate` | Hibernate connection operations, sync/reactive conditions | `data-connection-hibernate/` |
| package | `io.micronaut.data:micronaut-data-jdbc` | JDBC back end (`@JdbcRepository`) | `data-jdbc/build.gradle` |
| package | `io.micronaut.data:micronaut-data-connection-jdbc` | `DataSource` connection management | `data-connection-jdbc/build.gradle` |
| package | `io.micronaut.data:micronaut-data-tx-jdbc` | `DataSourceTransactionManager`, Oracle transaction features | `data-tx-jdbc/` |
| package | `io.micronaut.data:micronaut-data-r2dbc` | R2DBC back end (`@R2dbcRepository`) | `data-r2dbc/build.gradle` |
| package | `io.micronaut.data:micronaut-data-mongodb` | MongoDB back end (`@MongoRepository`) | `data-mongodb/build.gradle` |
| package | `io.micronaut.data:micronaut-data-azure-cosmos` | Azure Cosmos DB back end (`@CosmosRepository`) | `data-azure-cosmos/build.gradle` |
| package | `io.micronaut.data:micronaut-data-spring` | Spring Data type adapters | `data-spring/build.gradle` |
| package | `io.micronaut.data:micronaut-data-spring-jdbc` | Spring JDBC transaction manager integration | `data-spring-jdbc/build.gradle` |
| package | `io.micronaut.data:micronaut-data-spring-jpa` | Spring ORM/Hibernate transaction manager integration | `data-spring-jpa/build.gradle` |
| package | `io.micronaut.data:micronaut-data-tck` | Test kit, published via `data-tck-module` | `data-tck/build.gradle`, `buildSrc/.../io.micronaut.build.internal.data-tck-module.gradle` |
| package | `io.micronaut.data:micronaut-data-document-tck` | Document test kit | `data-document-tck/build.gradle` |
| package | Jakarta Data TCK support (project `jakarta-data-support-tck`) | Also applies `data-tck-module`. The final artifact id is not determined from the repository | `settings.gradle:187-189`, `jakarta-data-tck/support/build.gradle` |

### Public Java APIs (for application code)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| other | `@io.micronaut.data.annotation.Repository` | Marks an interface or abstract class to implement at compile time. `value` = data-source name | `data-model/.../annotation/Repository.java` |
| other | `@JdbcRepository`, `@R2dbcRepository`, `@MongoRepository`, `@CosmosRepository` | Back-end stereotypes | see [Architecture](architecture.md#one-stereotype-per-back-end) |
| other | `CrudRepository`, `PageableRepository`, `GenericRepository`, async/reactive/RxJava variants, `JpaSpecificationExecutor`, `JpaRepository` | Base repository interfaces | `data-model/.../repository/`, `data-jpa/.../repository/JpaRepository.java` |
| other | `@MappedEntity`, `@Id`, `@GeneratedValue`, `@Relation`, `@Query`, `@Join`, `@Where`, `@TenantId`, `@Version`, … | Entity and query annotations | `data-model/.../annotation/` |
| other | `@io.micronaut.transaction.annotation.Transactional`, `@ReadOnly`, `@TransactionalEventListener`, `@OracleTransactional` | Transactions | `data-tx/.../annotation/` |
| other | `@io.micronaut.data.connection.annotation.Connectable` | Connection scoping | `data-connection/.../annotation/Connectable.java` |
| other | `RepositoryOperations`, `DataInterceptor`, `EntityEventListener`, `ExceptionConverter`, `AttributeConverter`, `MongoCollectionNameProvider`, `CosmosDiagnosticsProcessor` | Extension SPIs | `data-model/.../operations/`, `.../intercept/`, `.../event/` |
| other | `JdbcOperations`, `R2dbcOperations` | Low-level driver access | `data-jdbc/.../runtime/JdbcOperations.java`, `data-r2dbc/.../operations/R2dbcOperations.java` |
| other | `Pageable` HTTP binding | `PageableRequestArgumentBinder` binds query parameters `page`, `size` and `sort` (names configurable) into `Pageable` when Micronaut HTTP is present. It is a binder, not an endpoint | `data-runtime/.../http/PageableRequestArgumentBinder.java` |

### Configuration properties read

| Kind | Name | Details | Evidence |
|---|---|---|---|
| other | `micronaut.data.*` | `save-as-insert`, `save-assigned-id-fallback-to-update`, `pageable.*`, `multi-tenancy.mode` | `data-runtime/.../config/DataConfiguration.java`, `.../multitenancy/conf/MultiTenancyConfiguration.java` |
| other | `datasources.<name>.*` | `schema-generate`, `dialect`, `packages`, `allow-connection-per-operation`, `default-fetch-size`, … | `data-jdbc/.../config/DataJdbcConfiguration.java` |
| other | `r2dbc.datasources.<name>.*` | Same schema/dialect keys for R2DBC | `data-r2dbc/.../config/DataR2dbcConfiguration.java` |
| other | `jpa.<name>.reactive`, `jpa.<name>.properties.*` | Sync vs reactive Hibernate, `uniqueResultOnFindOne`, `defaultFetchSize` | `data-connection-hibernate/.../conf/AbstractHibernateCondition.java`, `HibernateJpaOperations.java:153-156` |
| other | `micronaut.data.mongodb.*` | `create-collections`, `driver-type`, `ignore-json-views` | `data-mongodb/.../conf/MongoDataConfiguration.java` |
| other | `azure.cosmos.database.*` | `database-name`, `update-policy`, `container-settings`, … | `data-azure-cosmos/.../config/CosmosDatabaseConfiguration.java` |
| other | `micronaut.data.jpa.metamodel.enabled` | Build-time flag of the metamodel processor | `JpaMetamodelProcessor.java:56` |
| other | Logger `io.micronaut.data.query` | Query logging | `data-runtime/.../config/DataSettings.java` |

## Consumes

### Libraries (runtime / API dependencies)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-inject`, `micronaut-aop`, `micronaut-core-reactive` | DI, AOP introduction and reactive type support (`api` of data-model) | `data-model/build.gradle` (`mn.micronaut.inject`, `mn.micronaut.aop`, `mn.micronaut.core.reactive`) |
| package | `io.micronaut:micronaut-runtime`, `micronaut-context-propagation`, `micronaut-json-core` | Runtime, propagated context, JSON columns | `data-r2dbc/build.gradle`, `data-connection/build.gradle`, `data-jdbc/build.gradle` |
| package | `io.projectreactor:reactor-core` | Internal reactive implementation | `mn.reactor` in `data-model/build.gradle`, `data-runtime/build.gradle` |
| package | `jakarta.persistence:jakarta.persistence-api` | JPA annotations and criteria API (`api` of data-processor, implementation of data-runtime) | `data-processor/build.gradle`, `data-runtime/build.gradle` |
| package | `jakarta.transaction:jakarta.transaction-api` | `api` of data-tx | `data-tx/build.gradle` |
| package | `org.antlr:antlr4-runtime` | Jakarta Query parser at compile time | `data-processor/build.gradle`, `gradle/libs.versions.toml` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-generator`, `micronaut-sourcegen-generator-java` | Source generation in the processor | `data-processor/build.gradle` |
| package | `io.micronaut.sql:micronaut-jdbc` | `DataSource` beans and `datasources.*` configuration | `data-jdbc/build.gradle`, `data-connection-jdbc/build.gradle` |
| package | `io.micronaut.sql:micronaut-hibernate-jpa` | `SessionFactory` / `JpaConfiguration` beans | `data-hibernate-jpa/build.gradle`, `data-spring-jpa/build.gradle` |
| package | `io.micronaut.sql:micronaut-hibernate-reactive` | Hibernate Reactive `SessionFactory` | `data-hibernate-reactive/build.gradle` |
| package | `org.hibernate.orm:hibernate-core` | Hibernate ORM (`mnSql.hibernate.core`) | `data-hibernate-jpa/build.gradle` |
| package | `io.micronaut.r2dbc:micronaut-r2dbc-core`, `io.r2dbc:r2dbc-spi` | R2DBC `ConnectionFactory` beans and SPI | `data-r2dbc/build.gradle` |
| package | `io.micronaut.reactor:micronaut-reactor` | Reactor integration | `data-r2dbc/build.gradle`, `data-hibernate-reactive/build.gradle` |
| package | `io.micronaut.serde:micronaut-serde-bson`, `micronaut-serde-support`, `micronaut-serde-jackson` | Document encoding | `data-mongodb/build.gradle`, `data-azure-cosmos/build.gradle` |
| package | `io.micronaut.mongodb:micronaut-mongo-sync`, `micronaut-mongo-reactive` | `MongoClient` beans and `mongodb.*` configuration | `data-mongodb/build.gradle` |
| package | MongoDB Java driver (sync and reactive streams) | `compileOnly` (`mnMongo.mongo.driver`, `mnMongo.mongo.reactive`). Supplied by the application; exact artifact ids come from the micronaut-mongo catalog and are not determined here | `data-mongodb/build.gradle` |
| package | `io.micronaut.azure:micronaut-azure-cosmos` | `CosmosClient` / `CosmosAsyncClient` beans | `data-azure-cosmos/build.gradle`, `gradle/libs.versions.toml` |
| package | `com.fasterxml.jackson.core:jackson-databind`, `jackson-annotations` | Cosmos JSON nodes, Jackson annotations | `data-azure-cosmos/build.gradle`, `data-jdbc/build.gradle` |
| package | `org.springframework.data:spring-data-commons`, `spring-data-jpa` | Spring Data interop | `data-spring/build.gradle`, `data-spring-jpa/build.gradle` |
| package | `io.micronaut.spring:micronaut-spring`, Spring JDBC (`mnSpring.spring.jdbc`) | Spring integration | `data-spring/build.gradle`, `data-spring-jdbc/build.gradle` |
| package | `jakarta.data:jakarta.data-api` (optional) | Jakarta Data annotations and types | `libs.managed.jakarta.data.api` in `data-runtime/build.gradle` |
| package | `io.micronaut.multitenancy:micronaut-multitenancy` (optional) | Tenant resolvers | `data-runtime/build.gradle` |
| package | Vendor drivers (optional): PostgreSQL JDBC, `com.pgvector:pgvector`, Oracle `ojdbc11`, MySQL Connector/J, R2DBC Postgres/Oracle | Vendor-specific converters behind `@Requires(classes=…)` | `data-jdbc/build.gradle`, `data-r2dbc/build.gradle` |

### Databases

| Kind | Name | Details | Evidence |
|---|---|---|---|
| datastore | `PostgreSQL` | `Dialect.POSTGRES`. JDBC, R2DBC, Hibernate (Reactive). pgvector support | `Dialect.java`, `KnownModules.JDBC_POSTGRESQL` in `data-jdbc/build.gradle` |
| datastore | `MySQL` | `Dialect.MYSQL` | `data-jdbc/build.gradle`, `data-r2dbc/build.gradle` |
| datastore | `MariaDB` | Uses `Dialect.MYSQL`. Tested via `KnownModules.JDBC_MARIADB` | `data-jdbc/build.gradle` |
| datastore | `Oracle Database` | `Dialect.ORACLE`. JSON views, vectors, sessionless/recoverable transactions | `data-jdbc/build.gradle`, `data-tx-jdbc/.../oracle/` |
| datastore | `SQL Server` | `Dialect.SQL_SERVER` | `data-jdbc/build.gradle` |
| datastore | `H2` | `Dialect.H2`, in-memory tests | `data-jdbc/build.gradle` |
| datastore | `SQLite` | `Dialect.SQLITE` | `test-suite-data-jdbc-sqlite/`, `doc-examples/jdbc-sqlite` |
| datastore | `MongoDB` | Via `MongoClient` | `data-mongodb/` |
| datastore | `Azure Cosmos DB` | Via the Azure Cosmos SDK. Needs `azure.cosmos.endpoint` and `azure.cosmos.key` | `data-azure-cosmos/.../common/CosmosDatabaseInitializer.java` |

Micronaut Data owns no schema of its own. Tables and collections belong to the application's entities. The optional schema generators only create them on request.

### Required configuration and secrets (names only)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| other | `datasources.<name>.url`, `username`, `password` | Read by `micronaut-jdbc`, not by this repository | `doc-examples/jdbc-example-java/src/main/resources/application.yml` |
| other | `r2dbc.datasources.<name>.url` | Read by `micronaut-r2dbc` | `doc-examples/r2dbc-example-java/src/main/resources/application.yml` |
| other | `mongodb.*` | Client configuration read by `micronaut-mongo` (the doc examples set, for example, `mongodb.uuid-representation`). The connection keys are defined outside this repository | `doc-examples/mongo-example-records-java/src/test/resources/application-test.yml` |
| other | `azure.cosmos.endpoint`, `azure.cosmos.key` | Required for `CosmosDatabaseInitializer` | `CosmosDatabaseInitializer.java:66-67` |
