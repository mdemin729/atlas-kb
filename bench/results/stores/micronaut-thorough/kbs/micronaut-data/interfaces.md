---
title: Interfaces
summary: What Micronaut Data publishes (Maven artifacts io.micronaut.data:micronaut-data-*, annotations, SPI) and what it consumes (Micronaut modules, JDBC/R2DBC/Mongo/Cosmos databases, Spring and Jakarta APIs).
order: 15
provides:
  - kind: package
    name: "io.micronaut.data:micronaut-data-model"
    note: Annotations, repository interfaces, query builders
  - kind: package
    name: "io.micronaut.data:micronaut-data-processor"
    note: Annotation processor; goes on the annotation-processor path
  - kind: package
    name: "io.micronaut.data:micronaut-data-document-processor"
    note: Extra processor for MongoDB and Azure Cosmos repositories
  - kind: package
    name: "io.micronaut.data:micronaut-data-runtime"
  - kind: package
    name: "io.micronaut.data:micronaut-data-tx"
  - kind: package
    name: "io.micronaut.data:micronaut-data-connection"
  - kind: package
    name: "io.micronaut.data:micronaut-data-jdbc"
  - kind: package
    name: "io.micronaut.data:micronaut-data-r2dbc"
  - kind: package
    name: "io.micronaut.data:micronaut-data-hibernate-jpa"
  - kind: package
    name: "io.micronaut.data:micronaut-data-hibernate-reactive"
  - kind: package
    name: "io.micronaut.data:micronaut-data-jpa"
  - kind: package
    name: "io.micronaut.data:micronaut-data-mongodb"
  - kind: package
    name: "io.micronaut.data:micronaut-data-azure-cosmos"
  - kind: package
    name: "io.micronaut.data:micronaut-data-spring"
  - kind: package
    name: "io.micronaut.data:micronaut-data-bom"
    note: Bill of materials for the modules above
consumes:
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-aop"
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc"
  - kind: package
    name: "io.micronaut.r2dbc:micronaut-r2dbc-core"
  - kind: package
    name: "io.micronaut.mongodb:micronaut-mongo-reactive"
  - kind: package
    name: "io.micronaut.mongodb:micronaut-mongo-sync"
  - kind: package
    name: "io.micronaut.azure:micronaut-azure-cosmos"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-api"
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
  - kind: package
    name: "org.springframework.data:spring-data-commons"
  - kind: package
    name: "org.springframework.data:spring-data-jpa"
  - kind: package
    name: "org.antlr:antlr4-runtime"
  - kind: package
    name: "jakarta.data:jakarta.data-api"
    note: compileOnly in data-runtime
  - kind: datastore
    name: "JDBC databases"
    note: H2, MySQL, MariaDB, PostgreSQL, SQL Server, Oracle (drivers supplied by the application)
  - kind: datastore
    name: "MongoDB"
  - kind: datastore
    name: "Azure Cosmos DB"
---

# Interfaces

Micronaut Data is a library set, so it exposes no HTTP endpoints, topics or CLI commands. Its boundary is Maven artifacts, source-level annotations, SPIs and configuration properties.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.data:micronaut-data-model` | Annotations (`@Repository`, `@MappedEntity`, `@Query`, ...), `CrudRepository` / `PageableRepository`, `Page`, `Pageable`, `QueryBuilder`s. Group `io.micronaut.data` from `gradle.properties`; artifact name confirmed in `README.md` badge | `README.md`, `gradle.properties`, `data-model/build.gradle` |
| package | `io.micronaut.data:micronaut-data-processor` | `RepositoryTypeElementVisitor` and other `TypeElementVisitor`s, `MethodMatcher` SPI | `data-processor/build.gradle`, `data-processor/src/main/resources/META-INF/services` |
| package | `io.micronaut.data:micronaut-data-document-processor` | Document-store processing | `data-document-processor/build.gradle` |
| package | `io.micronaut.data:micronaut-data-runtime` | `DataIntroductionAdvice`, interceptors, `DataConfiguration` | `data-runtime/build.gradle` |
| package | `io.micronaut.data:micronaut-data-tx`, `-connection` | Transaction and connection abstractions (`io.micronaut.transaction`, `io.micronaut.data.connection`) | `data-tx/build.gradle`, `data-connection/build.gradle` |
| package | `io.micronaut.data:micronaut-data-jdbc`, `-r2dbc`, `-hibernate-jpa`, `-hibernate-reactive`, `-jpa`, `-mongodb`, `-azure-cosmos`, `-spring` | Backend modules, see [Backends](components/backends.md) | `settings.gradle` |
| package | `io.micronaut.data:micronaut-data-bom` | BOM | `data-bom/build.gradle` |
| other | `@JdbcRepository`, `@R2dbcRepository`, `@MongoRepository`, `@CosmosRepository` | Stereotype annotations selecting backend and query builder | `data-jdbc/.../JdbcRepository.java`, `data-r2dbc/.../R2dbcRepository.java`, `data-mongodb/.../MongoRepository.java`, `data-azure-cosmos/.../CosmosRepository.java` |
| other | `MethodMatcher` service | ServiceLoader SPI for custom repository method matching | `src/main/docs/guide/howItWorks.adoc` |
| other | Configuration `micronaut.data.*` | `micronaut.data.pageable`, `micronaut.data.multi-tenancy`, `micronaut.data.sql.dialect-options`, `micronaut.data.mongodb.create-collections` | `data-runtime/.../DataSettings.java`, `MultiTenancyConfiguration.java`, `SqlDialectOptions.java`, `MongoDataConfiguration.java` |
| other | Configuration `azure.cosmos.database.*` | Cosmos database, throughput and container settings | `CosmosDatabaseConfiguration.java` |

Test kits (`data-tck`, `data-document-tck`, `jakarta-data-tck/*`) are published for internal use but are excluded from the BOM; not listed as provided.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-inject`, `micronaut-aop` | Bean container, AOP and `TypeElementVisitor` API (`api` in `data-model`) | `data-model/build.gradle` |
| package | `io.micronaut.sql:micronaut-jdbc` | DataSource management for `data-jdbc`; also Hibernate JPA integration (`micronaut-hibernate-jpa`) | `data-jdbc/build.gradle`, `data-hibernate-jpa/build.gradle` |
| package | `io.micronaut.r2dbc:micronaut-r2dbc-core` | R2DBC connection factories | `data-r2dbc/build.gradle` |
| package | `io.micronaut.mongodb:micronaut-mongo-reactive`, `micronaut-mongo-sync` | Mongo clients | `data-mongodb/build.gradle` |
| package | `io.micronaut.azure:micronaut-azure-cosmos` | Cosmos client | `gradle/libs.versions.toml`, `data-azure-cosmos/build.gradle` |
| package | `io.micronaut.serde:micronaut-serde-api` and variants (`-bson`, `-jackson`, `-support`) | Serialisation of document entities | `data-document-model/build.gradle`, `data-mongodb/build.gradle` |
| package | `io.micronaut.reactor:micronaut-reactor` | Reactive support | `data-r2dbc/build.gradle`, `data-hibernate-reactive/build.gradle` |
| package | `org.springframework.data:spring-data-commons`, `spring-data-jpa` | Spring Data compatibility | `data-spring/build.gradle`, `data-spring-jpa/build.gradle` |
| package | `org.antlr:antlr4-runtime` | Parser runtime for the processor | `data-processor/build.gradle` |
| package | `jakarta.data:jakarta.data-api` | Jakarta Data annotations (compile-only) | `data-runtime/build.gradle`, `gradle/libs.versions.toml` |
| datastore | JDBC databases | H2, MySQL, MariaDB, PostgreSQL, SQL Server, Oracle (tested); application supplies driver | `data-jdbc/build.gradle` |
| datastore | MongoDB | Via Mongo drivers | `data-mongodb/build.gradle` |
| datastore | Azure Cosmos DB | Needs `azure.cosmos.endpoint` and `azure.cosmos.key` properties | `data-azure-cosmos/src/main/java/io/micronaut/data/cosmos/common/CosmosDatabaseInitializer.java:66` |

Required configuration (names only): `datasources.<name>.*` (JDBC), the R2DBC datasource properties, `azure.cosmos.endpoint`, `azure.cosmos.key`, and optionally `micronaut.data.*`. Artifact names for external Micronaut modules other than Cosmos are derived from version-catalog accessors, not from published coordinates read in this repo.
