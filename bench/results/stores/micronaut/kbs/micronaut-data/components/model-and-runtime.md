---
title: Model and runtime
summary: What data-model and data-runtime contain - public annotations, repository interfaces, RepositoryOperations, DataIntroductionAdvice, DataInterceptor implementations and core configuration.
order: 30
sources:
  - data-model/build.gradle
  - data-runtime/build.gradle
  - data-model/src/main/java/io/micronaut/data/operations/RepositoryOperations.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/intercept/DataIntroductionAdvice.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/operations/DefaultRepositoryOperationsRegistry.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/config/DataConfiguration.java
---

# Model and runtime

## `data-model`

The API that application code and the processor both compile against. Depends only on Micronaut `inject`, `aop`, `core-reactive` (`api`) and reactor.

| Package (`io.micronaut.data...`) | Contents |
|---|---|
| `annotation` | `@Repository`, `@RepositoryConfiguration`, `@MappedEntity`, `@MappedProperty`, `@Id`, `@GeneratedValue`, `@Version`, `@Relation`, `@Join`, `@Query`, `@Where`, `@TenantId`, `@DateCreated`, `@DateUpdated`, `@Index`, vector annotations (`@VectorIndex`, ...), JSON (`@JsonView`) |
| `annotation.sql`, `annotation.event` | SQL-specific (`@Procedure`, ...) and entity-event annotations |
| `repository` | `GenericRepository`, `CrudRepository`, `PageableRepository`, plus `async`, `reactive`, `jpa` (criteria/specification executors) variants |
| `operations` | `RepositoryOperations`, `CriteriaRepositoryOperations`, `RepositoryOperationsRegistry`, `PrimaryRepositoryOperations`, reactive/async variants |
| `model` | `Page`, `Slice`, `CursoredPage`, `Pageable`, `Sort`, `Limit`, `PersistentEntity`, `DataType`, `JsonDataType`; `model.vector`, `model.geo` |
| `model.query.builder` | `QueryBuilder`, `QueryResult`, `QueryParameterBinding`; `sql.SqlQueryBuilder`, `jpa.JpaQueryBuilder` |
| `model.runtime` | Runtime entity model (`RuntimePersistentEntity`), `PreparedQuery`, insert/update/delete operation descriptors |
| `intercept` | `DataInterceptor` interface family (sync, `async`, `reactive`) and `annotation.DataMethod*` metadata annotations |
| `event` | Entity event listeners |
| `exceptions` | `DataAccessException` hierarchy |

`RepositoryOperations` (`data-model/.../operations/RepositoryOperations.java`) is the contract every backend implements: `findOne`, `findAll(PreparedQuery)`, `count`, `exists`, `persist`/`update`/`delete` for single and batch operations, `findStream`, `getEntity`.

## `data-runtime`

Depends on `data-model` and `data-tx` (`api`).

- `runtime.intercept.DataIntroductionAdvice` - the single `MethodInterceptor` bound to `@Repository`. It builds a `RepositoryMethodKey`, asks `DataInterceptorResolver` for a `DataInterceptor`, then dispatches on `InterceptedMethod.resultType()`: `PUBLISHER`, `COMPLETION_STAGE` (propagating `PropagatedContext` and converting the result), or `SYNCHRONOUS`. It also reads the datasource name from `@Repository` on the injection point, so one repository bean can be injected for different data sources.
- `runtime.intercept.Default*Interceptor` - concrete interceptors (find one/all/page/slice/cursored page/stream, count, exists, insert/save/update/delete single, all, returning variants, procedure). Subpackages `async` and `reactive` hold `CompletionStage` and reactive counterparts. They extend `AbstractQueryInterceptor`, read the precomputed query from annotation metadata and call `RepositoryOperations`.
- `runtime.operations.DefaultRepositoryOperationsRegistry` - looks up the `RepositoryOperations` bean by type and, if present, by name qualifier (the data source name); throws `ConfigurationException` ("No backing RepositoryOperations configured ...") when missing.
- `runtime.config.DataConfiguration` - `@ConfigurationProperties("micronaut.data")` with nested `pageable` settings (`DataSettings.PREFIX = "micronaut.data"`). `SqlDialectOptionsConfiguration` binds `micronaut.data.sql.dialect-options`.
- `runtime.multitenancy` - `MultiTenancyConfiguration` (`micronaut.data.multi-tenancy`), tenant-aware behaviour for `@TenantId` entities (discriminator, schema and datasource modes are exercised by `doc-examples`).
- `runtime.convert` / `model.runtime.convert` - `DataConversionService`, type converters (including vector converters in `convert.vector.impl`).
- `runtime.mapper` and `mapper.sql` - result-mapping packages (contents not inspected in detail).
- `runtime.http` - HTTP-related helpers (contents not inspected in detail).

## Non-obvious behaviour

- Interceptor choice is made at compile time by the processor (`MethodMatchInfo`) and merely resolved at run time; there is no query parsing at run time.
- A repository `@Repository("name")` or `@JdbcRepository(dataSource = "name")` binds to the `RepositoryOperations` bean named like the datasource (see [Backends](backends.md)).
- Recent commits in `git log` (`#4238`, `#4182`) concern per-injection-point `@Repository` data sources and per-bean transaction managers for inherited methods.
