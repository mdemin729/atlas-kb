---
title: Model and runtime
summary: What data-model and data-runtime contain - annotations, entity model, query builders, RepositoryOperations, DataIntroductionAdvice, interceptor resolution, save semantics, events, multi-tenancy and configuration.
order: 30
sources:
  - data-model
  - data-runtime
  - data-model/build.gradle
  - data-runtime/build.gradle
  - data-model/src/main/java/io/micronaut/data/operations/RepositoryOperations.java
  - data-model/src/main/java/io/micronaut/data/annotation/Repository.java
  - data-model/src/main/java/io/micronaut/data/annotation/RepositoryConfiguration.java
  - data-model/src/main/java/io/micronaut/data/intercept/DataInterceptor.java
  - data-model/src/main/java/io/micronaut/data/intercept/annotation/DataMethod.java
  - data-model/src/main/java/io/micronaut/data/model/PersistentEntity.java
  - data-model/src/main/java/io/micronaut/data/model/runtime/RuntimePersistentEntity.java
  - data-model/src/main/java/io/micronaut/data/model/Pageable.java
  - data-model/src/main/java/io/micronaut/data/model/query/builder/QueryBuilder.java
  - data-model/src/main/java/io/micronaut/data/model/query/builder/sql/Dialect.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/intercept/DataIntroductionAdvice.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/intercept/DataInterceptorResolver.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/intercept/AbstractQueryInterceptor.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/intercept/DefaultAbstractFindPageInterceptor.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/operations/DefaultRepositoryOperationsRegistry.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/config/DataConfiguration.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/event/EntityEventRegistry.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/event/listeners/TenantIdEntityEventListener.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/multitenancy/conf/MultiTenancyConfiguration.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/http/PageableRequestArgumentBinder.java
---

# Model and runtime

`data-model` is the API that application code, the processor and every backend compile against. `data-runtime` is the backend-independent execution layer: one AOP advice, the default interceptors, entity events, tenant resolution and shared SQL-operation plumbing.

```mermaid
flowchart LR
    app["Repository interface<br/>@Repository"] --> advice["DataIntroductionAdvice"]
    advice --> resolver["DataInterceptorResolver"]
    resolver --> registry["RepositoryOperationsRegistry"]
    resolver --> interceptor["Default*Interceptor<br/>(AbstractQueryInterceptor)"]
    interceptor --> ops["RepositoryOperations<br/>(backend bean per datasource)"]
    ops --> events["EntityEventRegistry"]
```

## `data-model`

Depends (`api`) only on Micronaut `inject`, `aop` and `core-reactive`; reactor is an `implementation` dependency, and JPA, Jackson, serde and JDBC drivers are `compileOnly` (`data-model/build.gradle`).

| Package (`io.micronaut.data...`) | Contents |
|---|---|
| `annotation` | `@Repository`, `@RepositoryConfiguration`, `@MappedEntity`, `@MappedProperty`, `@Id`, `@EmbeddedId`, `@GeneratedValue`, `@Version`, `@Relation`, `@Join`, `@Query`, `@Where`, `@TenantId`, `@DateCreated`, `@DateUpdated`, `@Index`, `@TypeDef`, `@JsonView`, vector annotations (`@VectorIndex`, `@VectorShape`, ...), Jakarta-Data-style `@Find`, `@Insert`, `@Save`, `@Update`, `@Delete`, `@Upsert` |
| `annotation.event`, `event`, `event.listeners` | Lifecycle annotations (`@PrePersist`, `@PostLoad`, ...) and the `EntityEventListener` contract |
| `annotation.sql` | SQL-only annotations (`@Procedure`, `@JoinTable`, `@JoinColumn`, `@ColumnTransformer`, ETag annotations) |
| `repository` | `GenericRepository`, `CrudRepository`, `PageableRepository`, plus `async`, `reactive` (Reactive Streams, Reactor, RxJava) and `jpa` (`JpaSpecificationExecutor`, `jpa.criteria.*Specification`) variants |
| `operations` | `RepositoryOperations`, `RepositoryOperationsRegistry`, `PrimaryRepositoryOperations`, `HintsCapableRepository`, criteria operations, `async` and `reactive` variants |
| `model` | `Page`, `Slice`, `CursoredPage`, `Pageable`, `CursoredPageable`, `Sort`, `Limit`, `PersistentEntity`, `PersistentProperty`, `Association`, `DataType`; `model.naming`, `model.jpa.criteria` (criteria API implementation), `model.vector`, `model.geo` |
| `model.query.builder` | `QueryBuilder`, `QueryResult`, `QueryParameterBinding`; `sql.SqlQueryBuilder`, `sql.Dialect`, `sql.SqlDialectOptions`, `jpa.JpaQueryBuilder`, table-mapping validators per dialect |
| `model.runtime` | `RuntimePersistentEntity`, `RuntimePersistentProperty`, `RuntimeEntityRegistry`, `PreparedQuery`, `StoredQuery`, `PagedQuery`, insert/update/delete operation descriptors, `AttributeConverter` and vector converters (`runtime.convert`) |
| `intercept` | One `DataInterceptor` sub-interface per operation (`FindOneInterceptor`, `SaveAllInterceptor`, ...), with `async` and `reactive` families; `RepositoryMethodKey`; `annotation.DataMethod*` metadata |
| `exceptions` | `DataAccessException` hierarchy |

### Key contracts

- **`RepositoryOperations`** (`data-model/src/main/java/io/micronaut/data/operations/RepositoryOperations.java`) is the contract every backend implements: `findOne` (by id and by `PreparedQuery`), `exists`, `findAll`, `findStream`, `findPage`, `count`, `persist`, `update`, `delete`, `deleteAll`, `executeUpdate`, `executeDelete`. `persistAll` and `updateAll` have default implementations that split the batch and call the single-entity methods; `execute` (used for `*_RETURNING` queries) throws `DataAccessException` unless a backend overrides it. `getEntity` defaults to `PersistentEntity.of(type)`.
- **`@Repository`** is an `@Introduction` with `@DefaultScope(Prototype.class)`; its single member `value` is the datasource/connection name (`Repository.java`).
- **`@RepositoryConfiguration`** is a meta-annotation that stereotypes pick a backend with. Defaults: `queryBuilder = JpaQueryBuilder.class`, `operations = RepositoryOperations.class`, `implicitQueries = true`, `namedParameters = true`, and type roles for `Pageable`, `Sort`, `Slice`, `Page`, `CursoredPage`. Backend stereotypes override these (see [Backends](backends.md)).
- **`DataInterceptor<T, R>`** has one method, `intercept(RepositoryMethodKey, MethodInvocationContext)`. The processor stores the interceptor class name in `@DataMethod(interceptor = ...)`; the other `DataMethod` members (`META_MEMBER_*` constants) carry the root entity, result type, DTO flag, optimistic-lock flag, parameter type roles and extra queries. Many members are marked deprecated for removal and unused.
- **`RuntimePersistentEntity`** is a stateless view over a `BeanIntrospection`. It skips `@Transient` properties, classifies properties into identity, version, `RuntimeAssociation`/`RuntimeEmbedded` (annotated with `@Relation`) and plain properties, and throws `MappingException` if a constructor argument has no matching property. When the type carries `@InstantiateWithDefaultConstructor` (set by the processor for a `@JsonCreator` whose arguments are not persistent properties) the introspection constructor is ignored.
- **`Pageable`** defaults to offset mode, `requestTotal() == true`, and `Pageable.UNPAGED` has size `-1`. `CursoredPageable` supports keyset pagination.
- **`Dialect`** enumerates `H2`, `MYSQL`, `POSTGRES`, `SQL_SERVER`, `ORACLE`, `SQLITE`, `ANSI` together with capability flags (batch support, string UUIDs, JSON entities, `INSERT/UPDATE/DELETE ... RETURNING`, read-only connections, supported join types). Only Postgres, Oracle and SQLite report `RETURNING` support for update/insert/delete (`Dialect.java`).

## `data-runtime`

Depends (`api`) on `data-model` and `data-tx`; `jakarta.data`, Jackson-core JSON and the multitenancy library are `compileOnly` (`data-runtime/build.gradle`).

### Dispatch path

```mermaid
sequenceDiagram
    participant App as Caller
    participant Adv as DataIntroductionAdvice
    participant Res as DataInterceptorResolver
    participant Reg as RepositoryOperationsRegistry
    participant Int as Default interceptor
    participant Ops as RepositoryOperations
    App->>Adv: repository method call
    Adv->>Res: resolve(key, context, injectionPointDataSourceName)
    alt not cached for tenant data source and method key
        Res->>Reg: provide(operations type, data source name)
        Res->>Res: instantiate interceptor via BeanIntrospection
    end
    Res-->>Adv: DataInterceptor
    Adv->>Int: intercept(key, context)
    Int->>Ops: findOne, persist, executeUpdate ...
    Ops-->>Adv: result converted per return type
```

- **`DataIntroductionAdvice`** (`@InterceptorBean(Repository.class)`, `@Prototype`) is created per injected repository instance and records the datasource given by `@Repository` on the injection point (`injectionPointDataSourceName`). It dispatches on `InterceptedMethod.resultType()`: `PUBLISHER`, `COMPLETION_STAGE` (propagating `PropagatedContext`, converting the result to the declared type, unwrapping `CompletionException`), or `SYNCHRONOUS`.
- **`DataInterceptorResolver`** (`@Singleton`) picks the datasource name in this order: the tenant datasource from `DataSourceTenantResolver` (if a resolver bean exists and returns a name), else `@Repository` on the method, else the injection point's. It reads `@RepositoryConfiguration(operations)` (default `PrimaryRepositoryOperations`) and `@DataMethod(interceptor)`, asks the registry for the operations bean, finds a non-abstract class assignable to the interceptor type through `BeanIntrospector.SHARED` and instantiates it by introspection, passing the operations when the constructor has arguments. Results are cached in a `ConcurrentHashMap` keyed by tenant datasource, `RepositoryMethodKey` and (only without a tenant) the injection-point datasource; `computeIfAbsent` is deliberately avoided to prevent recursive-update errors. It fails with `IllegalStateException` when the interceptor class is missing from the classpath or the method has no compile-time query information (the processor was not run).
- Two decorators are applied by the resolver: when `@ConvertException` is present each exception is passed through the `ExceptionConverter` beans (this is how the Jakarta Data exception converters are applied), and a null check rejects a null `ENTITY`/`ENTITIES` argument that is not declared nullable with `IllegalArgumentException` before any interceptor logic runs.
- **`DefaultRepositoryOperationsRegistry`** looks up the operations bean by type, adding `Qualifiers.byName(dataSourceName)` when a name is given, and wraps `NoSuchBeanException` in a `ConfigurationException` ("No backing RepositoryOperations configured ...").

### Interceptors

`runtime.intercept.Default*Interceptor` classes implement the `data-model` interceptor interfaces (find one/by id/optional/all/page/slice/cursored page/stream, count, exists, insert, save, update, delete, `*Returning*` variants, procedure); `intercept.async` and `intercept.reactive` hold the `CompletionStage` and reactive counterparts. All extend `AbstractQueryInterceptor`, which:

- takes the stored query from annotation metadata and caches `StoredQuery`/count queries per `RepositoryMethodKey`;
- lets the operations bean customise behaviour by implementing `StoredQueryResolver`, `StoredQueryDecorator`, `PreparedQueryResolver`, `PreparedQueryDecorator` or `PagedQueryResolver`, falling back to the `Default*Resolver` classes in `runtime.query`;
- exposes `findRepositoryOperations(Class)` to reach async/reactive facets of the operations object.

`DefaultAbstractFindPageInterceptor` shows a non-obvious path: for a method with `@Query` it runs the page query, and only if the page has no total and `Pageable.requestTotal()` is true does it run the count query separately and rebuild the `Page` (or `CursoredPage`); without `@Query` it calls `operations.findPage(PagedQuery)`.

### Save semantics

`persistOrUpdate` in `AbstractQueryInterceptor` chooses between insert and update for `save`/`saveAll`:

| Setting | Effect |
|---|---|
| `micronaut.data.save-as-insert=true` | Always insert (restores the Micronaut Data 4 behaviour, per the Javadoc in `DataConfiguration.java`) |
| default | `resolveSaveOperation`: update when the entity already has an identity and the entity is an update candidate, otherwise insert |
| `micronaut.data.save-assigned-id-fallback-to-update=true` | For entities without `@Version` and with a non-generated, non-negative id, insert first and fall back to update if the converted exception says the entity already exists (`INSERT_WITH_UPDATE_FALLBACK`) |

### Configuration

| Class | Prefix | Settings |
|---|---|---|
| `DataConfiguration` (`DataSettings.PREFIX`) | `micronaut.data` | `save-as-insert`, `save-assigned-id-fallback-to-update` |
| `DataConfiguration.PageableConfiguration` | `micronaut.data.pageable` | `max-page-size` (100), `default-page-size` (falls back to max), `sort-ignore-case`, `sort-delimiter` (`,`), `sort-parameter-name`, `size-parameter-name`, `page-parameter-name` |
| `MultiTenancyConfiguration` | `micronaut.data.multi-tenancy` | `mode`: `DATASOURCE`, `SCHEMA` or `DISCRIMINATOR` |
| `SqlDialectOptionsConfiguration` | no prefix of its own; bound as `dialect-options` under each JDBC (`datasources.<name>`) and R2DBC datasource configuration | `version`, the target dialect version used for SQL generation (since 5.2) |

`PageableRequestArgumentBinder` (active when Micronaut HTTP is on the classpath) binds a `Pageable` controller argument from `page`, `size` and repeated `sort` parameters (`name,direction`; an unparsable direction falls back to `ASC`); size is capped at `max-page-size`. In `PageableConfiguration.setPageParameterName` the guard tests the size parameter name, not the page name (`DataConfiguration.java`), so an empty page name is only rejected when the size name is also empty.

### Entity events

`EntityEventRegistry` (`@Primary`) implements `EntityEventListener` by aggregating all other `EntityEventListener` bean definitions plus `@EntityEventMapping` methods, caching listeners per `RuntimePersistentEntity` and event type; listener failures are wrapped in `PersistenceEventException`. Built-in listeners in `runtime.event.listeners`: `AutoTimestampEntityEventListener` (`@DateCreated`/`@DateUpdated`), `UUIDGeneratingEntityEventListener`, `VersionGeneratingEntityEventListener`, `TenantIdEntityEventListener`, `AutoPopulatedEntityEventListener` and `AnnotatedMethodInvokingEntityEventListener`. Listeners that also implement `UpsertEntityEventListener` take part in upserts.

### Multi-tenancy

Three modes (`MultiTenancyMode`): `DATASOURCE` (one database/pool per tenant), `SCHEMA` (one schema per tenant) and `DISCRIMINATOR` (a tenant column). Beans are enabled by `*MultiTenancyEnabledCondition` classes that compare `MultiTenancyConfiguration.getMode()`, and require an application-supplied `TenantResolver`.

- DATASOURCE: `DefaultDataSourceTenantResolver` uses the tenant identifier as the datasource name; `DataInterceptorResolver` then selects the operations bean of that name.
- SCHEMA: `SchemaTenantResolver` is consulted by the JDBC and R2DBC operations, which switch schema on each connection (see [Backends](backends.md)).
- DISCRIMINATOR: `TenantIdEntityEventListener` (`@Requires(beans = TenantResolver.class)`) fills a `@TenantId` property on pre-persist and upsert when it is null, converting the resolved identifier to the property type. How queries are filtered by tenant was not traced in this module.

### Other packages

`runtime.convert` (`DataConversionService`, Jakarta Data converters), `runtime.criteria` (runtime criteria builder and the `RuntimePersistent*` criteria types), `runtime.mapper` and `mapper.sql` (result mapping: `SqlResultEntityTypeMapper`, `SqlDTOMapper`, JSON column readers), `runtime.operations.internal` (shared cascade, entity and batch operation helpers and `sql.AbstractSqlRepositoryOperations` used by JDBC and R2DBC), `runtime.query` and `runtime.date` (`DateTimeProvider`).

## Non-obvious behaviour

- Interceptor choice is made at compile time by the processor and only resolved at run time; there is no query parsing at run time.
- Interceptor instances are cached per method and datasource, so one repository bean can serve different data sources only via the injection-point name or the tenant resolver.
- The injection-point datasource is part of the interceptor cache key only when no tenant datasource applies. [Transactions and connections](transactions-and-connections.md) describes the matching per-bean keying (target class plus executable method) in the transaction and connection interceptors, which keeps inherited methods from sharing one transaction manager across beans.
