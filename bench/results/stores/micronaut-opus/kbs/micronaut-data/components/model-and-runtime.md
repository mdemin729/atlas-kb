---
title: Model and runtime core
summary: data-model (annotations, repository interfaces, RepositoryOperations SPI, query builders) and data-runtime (DataIntroductionAdvice, interceptors, mappers, entity events, multi-tenancy, micronaut.data config).
order: 50
sources:
  - data-model/build.gradle
  - data-runtime/build.gradle
  - data-model/src/main/java/io/micronaut/data/annotation/Repository.java
  - data-model/src/main/java/io/micronaut/data/annotation/RepositoryConfiguration.java
  - data-model/src/main/java/io/micronaut/data/operations/RepositoryOperations.java
  - data-model/src/main/java/io/micronaut/data/model/query/builder/sql/Dialect.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/intercept/DataIntroductionAdvice.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/intercept/DataInterceptorResolver.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/operations/DefaultRepositoryOperationsRegistry.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/config/DataConfiguration.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/multitenancy/MultiTenancyMode.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/http/PageableRequestArgumentBinder.java
---

# Model and runtime core

These two modules are shared by every back end. `data-model` holds the **user-facing API and the shared metamodel**. `data-runtime` holds the **execution machinery** that the generated repository beans delegate to.

## data-model

Published as `micronaut-data-model`. It has `api` dependencies on `micronaut-inject`, `micronaut-aop` and `micronaut-core-reactive`, and an `implementation` dependency on Reactor. JPA, RxJava 3, Jackson, Serde, and the Postgres/Oracle drivers are only `compileOnly` (`data-model/build.gradle`).

### Package map

| Package (`io.micronaut.data.…`) | Contents |
|---|---|
| `annotation` | `@Repository`, `@RepositoryConfiguration`, `@MappedEntity`, `@MappedProperty`, `@Id`, `@GeneratedValue`, `@Relation`, `@Embeddable`, `@EmbeddedId`, `@Query`, `@Join`, `@Where`, `@Version`, `@DateCreated`, `@DateUpdated`, `@TenantId`, `@WithTenantId`, `@WithoutTenantId`, `@TypeDef`, `@TypeRole`, `@JsonView`, `@Vector*`, Jakarta-Data style `@Find`/`@Insert`/`@Update`/`@Delete`/`@Save`/`@Upsert`, `@Reservable` |
| `annotation.sql` | SQL-specific annotations such as `@Procedure` |
| `repository` | `GenericRepository`, `CrudRepository`, `PageableRepository` |
| `repository.async`, `repository.reactive` | `AsyncCrudRepository`, `ReactiveStreamsCrudRepository`, `ReactorCrudRepository`, `RxJavaCrudRepository`, … |
| `repository.jpa`, `repository.jpa.criteria` | `JpaSpecificationExecutor` (sync/async/reactive) and `PredicateSpecification`, `QuerySpecification`, `UpdateSpecification`, `DeleteSpecification`, criteria builders |
| `operations`, `operations.async`, `operations.reactive` | The back-end SPI: `RepositoryOperations`, `PrimaryRepositoryOperations`, `RepositoryOperationsRegistry`, `CriteriaRepositoryOperations`, `AsyncRepositoryOperations`, `ReactiveRepositoryOperations`, `ReactorReactiveRepositoryOperations`, … |
| `intercept`, `intercept.annotation` | `DataInterceptor` and one sub-interface per operation (`FindAllInterceptor`, `SaveEntityInterceptor`, …), `RepositoryMethodKey`, `@DataMethod`, `@DataMethodQuery` |
| `model` | `PersistentEntity`, `PersistentProperty`, `Association`, `Pageable`, `Page`, `Slice`, `CursoredPage`, `Sort`, `Limit`, `DataType`, `JsonDataType` |
| `model.runtime` | `RuntimePersistentEntity`, `RuntimeEntityRegistry`, `StoredQuery`, `PreparedQuery`, `PagedQuery`, the `InsertOperation`/`UpdateOperation`/`DeleteOperation` value types, `AttributeConverterRegistry` |
| `model.query.builder` | `QueryBuilder`, `QueryResult`, `JpaQueryBuilder`, `sql.SqlQueryBuilder`, `sql.Dialect`, `sql.SqlDialectOptions`, `sql.SqlQueryConfiguration`, `sql.validation.*TableMappingValidator` |
| `event` | `EntityEventListener`, `EntityEventContext`, `QueryEventContext` |
| `exceptions` | `DataAccessException`, `EmptyResultException`, `NonUniqueResultException`, `OptimisticLockException`, `EntityExistsException`, `DataIntegrityViolationException`, `ExceptionConverter` |

### SQL dialects

`Dialect` (`data-model/src/main/java/io/micronaut/data/model/query/builder/sql/Dialect.java`) has the values `H2`, `MYSQL`, `POSTGRES`, `SQL_SERVER`, `ORACLE`, `SQLITE` and `ANSI`. Each value records capabilities that the query builders and runtime check, such as batch support, returning clauses and supported types. A target dialect **version** can be set on `@JdbcRepository(version=…)` / `@R2dbcRepository(version=…)` (since 5.2). It ends up in `@SqlQueryConfiguration`.

## data-runtime

Published as `micronaut-data-runtime`. It has `api` dependencies on `micronaut-data-model` and `micronaut-data-tx`. Kotlin coroutines, multitenancy, `micronaut-json-core` and Jakarta Data are `compileOnly` (`data-runtime/build.gradle`).

### Package map

| Package (`io.micronaut.data.runtime.…`) | Responsibility |
|---|---|
| `intercept` | `DataIntroductionAdvice`, `DataInterceptorResolver`, `AbstractQueryInterceptor`, and 30 `Default*Interceptor` classes for synchronous methods |
| `intercept.async`, `intercept.reactive` | The same operations for `CompletionStage` and `Publisher` return types |
| `intercept.criteria` | Interceptors for specification methods (`FindAllSpecificationInterceptor`, …) |
| `operations` | `DefaultRepositoryOperationsRegistry`, executor-based async/reactive adaptors (`ExecutorAsyncOperations`, `ExecutorReactiveOperations`) |
| `operations.internal`, `operations.internal.sql` | Base classes for back ends: `AbstractRepositoryOperations`, `AbstractSqlRepositoryOperations`, sync/reactive entity and cascade operations, `SqlBatchSupport`, vector-scoring support |
| `query` | `StoredQueryResolver`, `PreparedQueryResolver`, `PagedQueryResolver` and decorators that turn `@DataMethod` metadata into `StoredQuery`/`PreparedQuery` objects |
| `mapper`, `mapper.sql` | `ResultReader`, `TypeMapper`, `DTOMapper`, `BeanIntrospectionMapper`, `SqlResultEntityTypeMapper` (row-to-entity mapping including joins) |
| `criteria` | `RuntimeCriteriaBuilder` and runtime JPA-criteria implementations used by specifications |
| `event`, `event.listeners` | `EntityEventRegistry` and built-in listeners: auto-timestamp, UUID generation, version generation, tenant id, `@AutoPopulated`, annotated `@PrePersist`-style methods |
| `convert` | `DataConversionService`, Jakarta Data converters |
| `multitenancy` | `MultiTenancyMode`, `DataSourceTenantResolver`, `SchemaTenantResolver`, `TenantResolver` |
| `config` | `DataConfiguration`, `DataSettings`, `SchemaGenerate`, `SqlDialectOptionsConfiguration` |
| `http` | `PageableRequestArgumentBinder`, which binds `Pageable` from HTTP query parameters when `micronaut-http` is present |
| `support` | `DefaultRuntimeEntityRegistry`, attribute converter registry, Jakarta Data exception converters |

### Interceptor resolution

`DataIntroductionAdvice` (`data-runtime/src/main/java/io/micronaut/data/runtime/intercept/DataIntroductionAdvice.java`) is the `@InterceptorBean(Repository.class)` for every repository. It is `@Prototype`, and it records the data-source name from `@Repository` on the **injection point**, if there is one. For each call it:

1. Builds a `RepositoryMethodKey` and asks `DataInterceptorResolver` for the cached `DataInterceptor`.
2. Dispatches on the return type: `PUBLISHER`, `COMPLETION_STAGE` (it re-propagates `PropagatedContext` on completion and converts the value, including Kotlin `Flow`) or `SYNCHRONOUS`.

`DataInterceptorResolver` (`data-runtime/src/main/java/io/micronaut/data/runtime/intercept/DataInterceptorResolver.java`):

- Chooses the data-source name in this order: the tenant data source (when `DataSourceTenantResolver` returns one), then `@Repository` on the repository, then `@Repository` on the injection point.
- Reads `@RepositoryConfiguration(operations)` and falls back to `PrimaryRepositoryOperations`. It looks the operations up through `RepositoryOperationsRegistry.provide(type, dataSourceName)`, which is a `BeanLocator.getBean` call with `Qualifiers.byName` (`DefaultRepositoryOperationsRegistry`).
- Reads `@DataMethod(interceptor)`. It finds a concrete introspected class that implements it and instantiates it with the operations bean as the only constructor argument.
- Wraps the interceptor with `@ConvertException` converters when they are declared.
- Wraps it with a null check that rejects a `null` entity/entities argument (one not declared nullable) with `IllegalArgumentException`.
- Caches by `(tenant data source, method key, injection-point data source)`. It avoids `computeIfAbsent` to prevent "Recursive update" errors.

### Configuration owned by the runtime

| Property | Type / default | Source |
|---|---|---|
| `micronaut.data.save-as-insert` | `boolean`, `false`. Restores the Micronaut Data 4 behaviour where `save` always inserts | `DataConfiguration.java:36` |
| `micronaut.data.save-assigned-id-fallback-to-update` | `boolean`, `false` | `DataConfiguration.java:42` |
| `micronaut.data.pageable.max-page-size` | `100` | `DataConfiguration.PageableConfiguration` |
| `micronaut.data.pageable.default-page-size` | defaults to max page size | same |
| `micronaut.data.pageable.sort-ignore-case` | `false` | same |
| `micronaut.data.pageable.sort-parameter-name` / `size-parameter-name` / `page-parameter-name` | `sort` / `size` / `page` | same |
| `micronaut.data.pageable.sort-delimiter` | `,` | same |
| `micronaut.data.multi-tenancy.mode` | `DATASOURCE`, `SCHEMA` or `DISCRIMINATOR` | `multitenancy/conf/MultiTenancyConfiguration.java` |

Queries are logged through the logger `io.micronaut.data.query` (`DataSettings.QUERY_LOG`).

### Multi-tenancy modes

`MultiTenancyMode` (`data-runtime/src/main/java/io/micronaut/data/runtime/multitenancy/MultiTenancyMode.java`):

- `DATASOURCE`: one data source / connection pool per tenant. `DataSourceTenantResolver` switches the operations bean.
- `SCHEMA`: same database, a different schema per tenant. `SchemaTenantResolver` is consumed by the SQL operations.
- `DISCRIMINATOR`: shared tables. `@TenantId` properties are filled by `TenantIdEntityEventListener` and added to queries.

Tenant resolution itself comes from the optional `micronaut-multitenancy` module.

## Non-obvious behaviour

- `AbstractSqlRepositoryOperations` builds a `SqlQueryBuilder` **at run time** for each repository bean whose `@Repository` data source matches. This is needed for dynamic queries such as specifications and `Pageable` sorting (`data-runtime/src/main/java/io/micronaut/data/runtime/operations/internal/sql/AbstractSqlRepositoryOperations.java:189`).
- Interceptors are created through `BeanIntrospection.instantiate(datastore)`, not through DI. A custom `DataInterceptor` therefore needs to be `@Introspected` and to have a constructor that takes `RepositoryOperations`.
- The `PageableRequestArgumentBinder` clamps `size` to `max-page-size` and treats a negative `page` as 0.
