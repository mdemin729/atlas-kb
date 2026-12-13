---
title: Document back ends (MongoDB and Azure Cosmos DB)
summary: data-mongodb, data-azure-cosmos and data-document-model - @MongoRepository/@CosmosRepository, query builders, serde-based BSON/JSON mapping, per-MongoClient operations, sync vs reactive driver selection, and their configuration.
order: 80
sources:
  - data-mongodb/build.gradle
  - data-azure-cosmos/build.gradle
  - data-mongodb/src/main/java/io/micronaut/data/mongodb/annotation/MongoRepository.java
  - data-mongodb/src/main/java/io/micronaut/data/mongodb/conf/MongoDataConfiguration.java
  - data-mongodb/src/main/java/io/micronaut/data/mongodb/operations/DefaultMongoRepositoryOperations.java
  - data-azure-cosmos/src/main/java/io/micronaut/data/cosmos/annotation/CosmosRepository.java
  - data-azure-cosmos/src/main/java/io/micronaut/data/cosmos/config/CosmosDatabaseConfiguration.java
  - data-azure-cosmos/src/main/java/io/micronaut/data/cosmos/common/CosmosDatabaseInitializer.java
  - data-document-model/src/main/java/io/micronaut/data/document/model/query/builder/MongoQueryBuilder.java
---

# Document back ends (MongoDB and Azure Cosmos DB)

The document back ends reuse the same processor, `@DataMethod` contract and runtime interceptors as the SQL back ends. They differ in three ways:

1. **Query builders** in `data-document-model`: `MongoQueryBuilder` renders MongoDB filter, sort and update JSON, and `CosmosSqlQueryBuilder` renders the Cosmos SQL dialect.
2. **Entity encoding** uses `micronaut-serde` instead of a JDBC row mapper. `data-document-processor` adds serde metadata to entities at compile time, and `data-document-model/.../serde/*` provides custom id, relation and converter (de)serializers.
3. Both stereotypes carry `@DocumentProcessorRequired`, so compilation fails if `data-document-processor` is not on the annotation-processor path.

## MongoDB (`data-mongodb`)

### Public surface

| Item | Details |
|---|---|
| `@MongoRepository(value / serverName, databaseName)` | `queryBuilder = MongoQueryBuilder`, `operations = MongoRepositoryOperations`, `implicitQueries = true`, `queryDtoTypes = BsonDocument` (`data-mongodb/src/main/java/io/micronaut/data/mongodb/annotation/MongoRepository.java`) |
| Query annotations | `@MongoFindQuery`, `@MongoAggregateQuery`, `@MongoUpdateQuery`, `@MongoUpdateReturningQuery`, `@MongoDeleteQuery`, `@MongoFilter`, `@MongoSort`, `@MongoProjection`, `@MongoCollation`, and `@Mongo*Options` (`annotation/`) |
| Executors | `MongoQueryExecutor`, `MongoReactiveQueryExecutor` (`repository/`). These are repository mix-ins that take raw `Bson` filters and pipelines |
| Operations | `MongoRepositoryOperations`, `MongoReactiveRepositoryOperations`, `MongoReactorRepositoryOperations` |
| Name providers | `MongoDatabaseNameProvider`, `MongoCollectionNameProvider` (default beans are replaceable) |
| Transactions / sessions | `MongoTransactionOperations`, `MongoConnectionOperations`, `MongoReactorConnectionOperations`. All are bound to the driver's `ClientSession` |

### Runtime structure

- `DefaultMongoRepositoryOperations` is `@EachBean(MongoClient.class)` and `@RequiresSyncMongo`. `DefaultReactiveMongoRepositoryOperations` is `@EachBean(MongoClient.class)` and `@RequiresReactiveMongo` for the reactive-streams client. Both extend `AbstractMongoRepositoryOperations`.
- `MongoTransactionOperationsImpl` / `DefaultMongoReactorTransactionOperations` and `MongoConnectionOperationsImpl` / `DefaultMongoReactorConnectionOperations` are also created per `MongoClient`.
- `DataCodecRegistry` and `MappedEntityCodec` (`serde/`) connect micronaut-serde to the MongoDB `CodecRegistry`. `MongoAutomaticClassModelsDisabler` turns off the driver's own POJO class models.
- `MongoCollectionsCreator` / `MongoReactiveCollectionsCreator` are `@Context` beans. They create collections at startup only when `micronaut.data.mongodb.create-collections=true`.
- The database name comes from `@MongoRepository(databaseName)` or from the connection URL. If neither gives one, startup fails with `DATABASE_CONFIGURATION_ERROR_MESSAGE` (`MongoDataConfiguration.java:38`).

### Configuration

| Property | Meaning | Source |
|---|---|---|
| `micronaut.data.mongodb.create-collections` | Create collections for entities at startup | `MongoDataConfiguration.CREATE_COLLECTIONS_PROPERTY` |
| `micronaut.data.mongodb.driver-type` | `SYNC` or `REACTIVE`, for when both drivers are on the classpath | `MongoDataConfiguration.DRIVER_TYPE_PROPERTY` |
| `micronaut.data.mongodb.ignore-json-views` | Ignore `@JsonView` on entity properties | `MongoDataConfiguration.JSON_VIEWS_PROPERTY` |
| `mongodb.*` | Client connection settings, read by `micronaut-mongo-sync` / `micronaut-mongo-reactive`. The doc examples set `mongodb.uuid-representation` | keys defined outside this repository |

### Dependencies

From `data-mongodb/build.gradle`, the `api` dependencies are `micronaut-data-runtime`, `micronaut-data-document-model`, `micronaut-data-connection`, `micronaut-serde-bson`, `micronaut-serde-support`, `micronaut-mongo-reactive` and `micronaut-mongo-sync`. The last two are added with `org.mongodb` and `io.micronaut` excluded. The application has to bring the MongoDB driver itself; it is `compileOnly` here.

## Azure Cosmos DB (`data-azure-cosmos`)

### Public surface

| Item | Details |
|---|---|
| `@CosmosRepository(value / serverName)` | `queryBuilder = CosmosSqlQueryBuilder`, `operations = CosmosRepositoryOperations`, `namedParameters = true`, ANSI dialect with `@p1`-style parameters, and an extra `PartitionKey` type role (`data-azure-cosmos/src/main/java/io/micronaut/data/cosmos/annotation/CosmosRepository.java`) |
| `@PartitionKey`, `@ETag` | Entity annotations for the partition key and optimistic-concurrency ETag (`annotation/`) |
| Operations | `CosmosRepositoryOperations`, implemented by `SyncCosmosRepositoryOperations` (`@Singleton`) on top of `DefaultReactiveCosmosRepositoryOperations` (`@Singleton`) |
| `CosmosDiagnosticsProcessor` | Hook for Cosmos request diagnostics |
| `CosmosAccessException` | `DataAccessException` subtype |

There is a single Cosmos operations bean (`@Singleton`), not one per client.

### Startup initializer

`CosmosDatabaseInitializer` (`data-azure-cosmos/src/main/java/io/micronaut/data/cosmos/common/CosmosDatabaseInitializer.java`) is a `@Context` bean. It requires `CosmosClient` on the classpath and the properties `azure.cosmos.endpoint` and `azure.cosmos.key`. It creates or updates the database and containers according to `azure.cosmos.database.update-policy`.

### Configuration (`azure.cosmos.database.*`, `CosmosDatabaseConfiguration`)

| Property | Meaning |
|---|---|
| `database-name` | Database to use |
| `update-policy` | `StorageUpdatePolicy`, default `NONE` |
| `throughput-settings.*` | Database throughput (`ThroughputSettings`) |
| `container-settings[n].container-name`, `.partition-key-path`, `.throughput-settings.*` | Per-container settings |
| `packages` | Packages scanned for entities |
| `query-metrics-enabled` | Default `true` |
| `disable-non-streaming-order-by` | Default `false` |

The connection itself (`azure.cosmos.endpoint`, `azure.cosmos.key`, …) is configured through `micronaut-azure-cosmos` from micronaut-azure.

### Dependency notes

`data-azure-cosmos/build.gradle` pins Jackson 2 (`jackson-override`) and Micrometer (`micrometer-override`) as `api` constraints, because "Azure Cosmos currently brings a vulnerable Jackson 2 version". It adds `jackson-databind` at run time because "Serde Cosmos depends on Jackson parsers". Test resources are disabled for this module. Tests use the Testcontainers Cosmos emulator (`testcontainers-azure`).

## Shared test kit

`data-document-tck` holds specs and entities that both document back ends reuse. The Jakarta Data TCK runs against MongoDB in `jakarta-data-tck/mongodb`.
