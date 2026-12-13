---
title: Runtime and compile-time flows
summary: Sequence diagrams for compiling a repository method, executing a JDBC finder call, a @Transactional save, and data-source/tenant routing of a repository call.
order: 30
sources:
  - data-processor/src/main/java/io/micronaut/data/processor/visitors/RepositoryTypeElementVisitor.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/intercept/DataIntroductionAdvice.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/intercept/DataInterceptorResolver.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/intercept/DefaultFindAllInterceptor.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/operations/DefaultRepositoryOperationsRegistry.java
  - data-jdbc/src/main/java/io/micronaut/data/jdbc/operations/DefaultJdbcRepositoryOperations.java
  - data-tx/src/main/java/io/micronaut/transaction/interceptor/TransactionalInterceptor.java
---

# Runtime and compile-time flows

These scenarios show how the modules described in [Architecture](architecture.md) work together. The class names are real; follow the citations to the code.

## 1. Compiling a repository method

A developer writes `@JdbcRepository(dialect = Dialect.POSTGRES) interface BookRepository extends CrudRepository<Book, Long> { List<Book> findByTitle(String title); }`.

```mermaid
sequenceDiagram
    participant javac as Java compiler and Micronaut inject-java
    participant visitor as RepositoryTypeElementVisitor
    participant entity as MappedEntityVisitor
    participant matcher as FindMethodMatcher
    participant qb as SqlQueryBuilder
    participant bean as Generated BeanDefinition
    javac->>visitor: visitClass(BookRepository)
    visitor->>visitor: configureSqlDialectOptions and newQueryBuilder
    loop each abstract method
        visitor->>entity: resolve SourcePersistentEntity Book
        visitor->>matcher: match(MethodMatchContext)
        matcher->>qb: build criteria query and render SQL
        qb-->>matcher: QueryResult with SQL and parameter bindings
        matcher-->>visitor: MethodMatchInfo with runtime interceptor
        visitor->>visitor: processMethodInfo annotates Query and DataMethod
    end
    javac->>bean: write introduction bean with annotation metadata
```

Walkthrough:

1. `visitClass` resolves the dialect (`POSTGRES`) and instantiates the `QueryBuilder` that `@RepositoryConfiguration` on `@JdbcRepository` names (`RepositoryTypeElementVisitor.java:249-329`).
2. For `findByTitle` the matchers are tried in service-file order. `FindMethodMatcher` parses the method name into a criteria query, and `SqlQueryBuilder` renders something like `SELECT ... FROM "book" book_ WHERE (book_."title" = ?)`.
3. `processMethodInfo` stores the SQL in `@Query`. It stores `interceptor = FindAllInterceptor`, the root entity, the result type and the parameter bindings in `@DataMethod` (`RepositoryTypeElementVisitor.java:603-760`).
4. Because `@Repository` is an `@Introduction`, Micronaut writes a bean class that implements `BookRepository`. Every method of that class delegates to the interceptor chain. If no matcher could implement a method, compilation stops with a `ProcessingException`.

## 2. Executing a finder on JDBC

```mermaid
sequenceDiagram
    participant caller as Application code
    participant proxy as BookRepository bean
    participant advice as DataIntroductionAdvice
    participant resolver as DataInterceptorResolver
    participant registry as RepositoryOperationsRegistry
    participant icpt as DefaultFindAllInterceptor
    participant ops as DefaultJdbcRepositoryOperations
    participant conn as DataSource ConnectionOperations
    participant db as Database
    caller->>proxy: findByTitle(title)
    proxy->>advice: intercept(context)
    advice->>resolver: resolve(methodKey, context, injectionPointDataSource)
    alt first call for this method
        resolver->>registry: provide(JdbcRepositoryOperations, default)
        registry-->>resolver: operations bean for DataSource default
        resolver->>resolver: instantiate interceptor via BeanIntrospection
    end
    resolver-->>advice: cached DataInterceptor
    advice->>icpt: intercept(methodKey, context)
    icpt->>icpt: prepareQuery builds PreparedQuery from DataMethod metadata
    icpt->>ops: findAll(preparedQuery)
    ops->>conn: execute(READ_ONLY, callback)
    conn->>db: PreparedStatement executeQuery
    db-->>ops: ResultSet
    ops->>ops: SqlResultEntityTypeMapper maps rows to Book
    ops-->>icpt: Iterable of Book
    icpt-->>caller: List of Book converted to the declared return type
```

Walkthrough:

- `DataIntroductionAdvice` dispatches on the return type. Synchronous methods call the interceptor directly. `Publisher` and `CompletionStage` results go through `InterceptedMethod.handleResult` (`DataIntroductionAdvice.java:78-93`).
- `DataInterceptorResolver` caches one interceptor per `(tenant data source, method, injection-point data source)` (`DataInterceptorResolver.java:71-94`).
- `DefaultFindAllInterceptor` uses `prepareQuery` when the method carries `@Query`. Otherwise it builds a `PagedQuery` for the implicit `findAll()` (`DefaultFindAllInterceptor.java:45-68`).
- `DefaultJdbcRepositoryOperations.executeRead` runs inside `connectionOperations.execute(ConnectionDefinition.READ_ONLY…)`. It joins a bound connection, or opens one when per-operation connections are allowed (`DefaultJdbcRepositoryOperations.java:916-925`).

The R2DBC, Mongo and Cosmos back ends follow the same path. Only the operations bean and the mapping layer differ.

## 3. A `@Transactional` service calling a repository save

```mermaid
sequenceDiagram
    participant svc as BookService bean
    participant txi as TransactionalInterceptor
    participant reg as TransactionOperationsRegistry
    participant tm as DataSourceTransactionManager
    participant repo as BookRepository bean
    participant ops as DefaultJdbcRepositoryOperations
    participant db as Database
    svc->>txi: intercept(saveBooks)
    txi->>reg: provideSynchronous(TransactionOperations, dataSource)
    reg-->>txi: DataSourceTransactionManager for default
    txi->>tm: execute(definition, callback)
    tm->>db: getConnection and setAutoCommit false
    tm->>svc: proceed in propagated context with bound connection
    svc->>repo: save(book)
    repo->>ops: persist or update depending on identity state
    ops->>ops: entity events such as DateCreated and PrePersist
    ops->>db: INSERT or UPDATE using the bound connection
    tm->>db: commit, or rollback on exception
```

Walkthrough:

- `TransactionalInterceptor` resolves the manager by `@Transactional(value)` or by the tenant data source. It picks the synchronous, async or reactive flavour from the method's return type (`TransactionalInterceptor.java:93-186`).
- The connection is bound to Micronaut's `PropagatedContext`, so the repository's `ConnectionOperations` finds it and does not open a new one.
- Since Micronaut Data 5, `save` chooses insert or update from the entity's identity state. `micronaut.data.save-as-insert=true` restores the old always-insert behaviour (`DataConfiguration.java:36`, `:63-65`).
- Entity lifecycle listeners from `data-runtime/src/main/java/io/micronaut/data/runtime/event/listeners/` (auto timestamp, UUID, version, tenant id) run before the statement executes.

## 4. Data-source and tenant routing

```mermaid
sequenceDiagram
    participant advice as DataIntroductionAdvice
    participant resolver as DataInterceptorResolver
    participant tenant as DataSourceTenantResolver
    participant registry as DefaultRepositoryOperationsRegistry
    participant ctx as BeanLocator
    advice->>resolver: resolve(key, context, injection point data source)
    resolver->>tenant: resolveTenantDataSourceName()
    alt tenant data source present
        resolver->>registry: provide(operationsType, tenantName)
    else no tenant
        resolver->>registry: provide(operationsType, repository or injection point data source)
    end
    registry->>ctx: getBean(operationsType, Qualifiers.byName(name))
    ctx-->>registry: operations bean or NoSuchBeanException
    registry-->>resolver: operations, or ConfigurationException No backing RepositoryOperations
```

Walkthrough:

- In `DATASOURCE` multi-tenancy mode the tenant name **is** the data-source name. Each tenant therefore needs its own configured `datasources.<tenant>` entry.
- Without a tenant, `@Repository("other")` on the interface wins over `@Repository("other")` on the injection point. The injection-point value is used only when the interface does not name one (`DataInterceptorResolver.java:96-104`).
- A missing operations bean surfaces as `ConfigurationException` "No backing RepositoryOperations configured for repository for datasource: [...]" (`DefaultRepositoryOperationsRegistry.java:45-58`).
