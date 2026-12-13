---
title: Transactions, connections and Spring interop
summary: data-tx (@Transactional, TransactionOperations, sync/async/reactive), data-connection (@Connectable, ConnectionOperations), their JDBC/Hibernate implementations, Oracle sessionless/recoverable transactions, and the data-spring* adapters.
order: 90
sources:
  - data-tx/build.gradle
  - data-connection/build.gradle
  - data-tx/src/main/java/io/micronaut/transaction/annotation/Transactional.java
  - data-tx/src/main/java/io/micronaut/transaction/interceptor/TransactionalInterceptor.java
  - data-connection/src/main/java/io/micronaut/data/connection/annotation/Connectable.java
  - data-tx-jdbc/src/main/java/io/micronaut/transaction/jdbc/DataSourceTransactionManager.java
  - data-connection-jdbc/src/main/java/io/micronaut/data/connection/jdbc/operations/DefaultDataSourceConnectionOperations.java
  - data-spring/build.gradle
  - data-spring-jdbc/src/main/java/io/micronaut/data/spring/jdbc
  - data-spring-jpa/src/main/java/io/micronaut/data/spring/jpa
---

# Transactions, connections and Spring interop

Micronaut Data has its own transaction and connection management. It does not depend on Spring or JTA. Two layers are kept separate:

- **Connection management** (`data-connection`): open a connection or session, bind it to the current `PropagatedContext`, and release it.
- **Transaction management** (`data-tx`): begin/commit/rollback on top of a bound connection, with propagation, isolation, savepoints and synchronizations.

`data-tx` has an `api` dependency on `data-connection` (`data-tx/build.gradle`). `data-connection` depends only on Micronaut AOP, context propagation and Reactor (`data-connection/build.gradle`).

```mermaid
flowchart TD
    app["Service method<br/>@Transactional / @Connectable"]
    txi["TransactionalInterceptor"]
    ci["ConnectableInterceptor"]
    reg["TransactionOperationsRegistry"]
    subgraph impls["Per data source implementations"]
        dstm["DataSourceTransactionManager<br/>(data-tx-jdbc)"]
        htm["HibernateTransactionManager<br/>(data-tx-hibernate)"]
        r2tm["DefaultR2dbcReactorTransactionOperations<br/>(data-r2dbc)"]
        mtm["MongoTransactionOperationsImpl<br/>(data-mongodb)"]
        stm["SpringJdbcTransactionOperations /<br/>SpringHibernateTransactionOperations"]
    end
    conn["ConnectionOperations<br/>(DefaultDataSourceConnectionOperations, ...)"]
    app --> txi
    app --> ci
    txi --> reg
    reg --> dstm
    reg --> htm
    reg --> r2tm
    reg --> mtm
    reg --> stm
    dstm --> conn
    ci --> conn
```

## data-tx

| Package (`io.micronaut.transaction.…`) | Contents |
|---|---|
| (root) | `TransactionOperations`, `TransactionManager`, `SynchronousTransactionManager`, `TransactionDefinition` (propagation, isolation, timeout, read-only), `TransactionStatus`, `TransactionOperationsRegistry`, `SavepointManager` |
| `annotation` | `@Transactional`, `@ReadOnly`, `@TransactionalEventListener`, `@OracleTransactional` (with `Sessionless` and `Recoverable` modes) |
| `interceptor` | `TransactionalInterceptor`, `TransactionalEventInterceptor`, `RecoverableTransactionExecutor`, `TransactionDataSourceTenantResolver` |
| `async`, `reactive`, `sync` | `AsyncTransactionOperations`, `ReactiveTransactionOperations`, `ReactorReactiveTransactionOperations`, and adaptors between the styles (`AsyncUsingReactiveTransactionOperations`, `AsyncUsingSyncTransactionOperations`, `SynchronousTransactionOperationsFromReactiveTransactionOperations`) |
| `support` | `AbstractDefaultTransactionOperations`, `AbstractReactorTransactionOperations`, `DefaultTransactionOperationsRegistry`, `TransactionSynchronization`, `TransactionExecutionListener` |
| `recovery`, `sessionless` | Commit-outcome recovery and the sessionless transaction SPI |
| `test` | `DefaultTestTransactionExecutionListener`, used by `micronaut-test` to roll back test transactions |

`@Transactional` is `@Around @Type(TransactionalInterceptor.class)`. Its members are `value`/`transactionManager`, `propagation` (default `REQUIRED`), `isolation`, `timeout`, `readOnly`, `rollbackFor`, `noRollbackFor` and `name`. The processor remaps `jakarta.transaction.Transactional`, `javax.transaction.Transactional` and Spring's `@Transactional` onto it (`data-processor/.../mappers/jta`, `mappers/spring`).

### TransactionalInterceptor

`TransactionalInterceptor` (`data-tx/src/main/java/io/micronaut/transaction/interceptor/TransactionalInterceptor.java`) runs in `InterceptPhase.TRANSACTION`. It:

1. Resolves the transaction manager name: the tenant data source first (DATASOURCE multi-tenancy), otherwise `@Transactional(value)`.
2. Picks synchronous, async (`CompletionStage`) or reactive (`Publisher`) `TransactionOperations` from `TransactionOperationsRegistry`, depending on the method's return type. For Reactor it uses `withTransactionMono` or `withTransactionFlux`.
3. Caches the resolved invocation by `(tenant, target class, executable method)`. It reuses a cached entry only when the annotation metadata is the same instance. This lets two beans that inherit the same method use different transaction managers (lines 145–155).
4. Rejects `@OracleTransactional` sessionless mode combined with `@OracleTransactional.Recoverable`.

## data-connection

`@Connectable` (`data-connection/src/main/java/io/micronaut/data/connection/annotation/Connectable.java`) is the connection-level counterpart of `@Transactional`. It has `value`/`connectionManager`, `propagation` (default `REQUIRED`), `timeout` and `readOnly`. `ConnectableInterceptor` implements it. Back ends implement `ConnectionOperations<C>` (sync), `ReactorConnectionOperations<C>` or `AsyncConnectionOperations<C>`, usually by extending `AbstractConnectionOperations` / `AbstractReactorConnectionOperations`. `ConnectionCustomizer` lets a connection be adjusted when it is opened. `@ClientInfo` and `OracleClientInfoConnectionCustomizer` use it to set Oracle client info.

## JDBC implementations

| Class | Notes |
|---|---|
| `DefaultDataSourceConnectionOperations` (`data-connection-jdbc`) | `@EachBean(DataSource.class)` connection manager |
| `ContextualConnection`, `DelegatingDataSource`, `ContextualAwareDataSource` (`data-connection-jdbc/.../advice`) | Proxy `DataSource`/`Connection` that returns the connection bound to the context. Third-party code that calls `dataSource.getConnection()` therefore joins the current transaction |
| `DataSourceTransactionManager` (`data-tx-jdbc`) | `@EachBean(DataSource.class)`, `@Requires(condition = JdbcTransactionManagerCondition.class)`. Partially based on Spring's class of the same name. It unwraps `DelegatingDataSource`, handles savepoints, and treats SQL Server's "This operation is not supported." on `releaseSavepoint` as harmless |
| `OracleSessionlessTransactionHandler`, `OracleTransactionRecoveryResolver`, `OracleTransactionPriorityTransactionExecutionListener` (`data-tx-jdbc/.../oracle`) | Oracle-only features, enabled when `oracle.jdbc.OracleConnection` is on the classpath: sessionless transactions (suspend and resume a transaction across connections by id), commit-outcome recovery, and transaction priority |

## Spring interop

| Module | Provides |
|---|---|
| `data-spring` | Adapters that let repositories use Spring Data types: `PageableDelegate`, `PageDelegate`, `SortDelegate`, `SpringDataTypeConverters`, and `SpringPageableRequestArgumentBinder` for HTTP. `api` dependency on `spring-data-commons`, implementation dependency on `micronaut-spring` (`data-spring/build.gradle`) |
| `data-spring-jdbc` | `SpringJdbcTransactionOperations` and `SpringJdbcConnectionOperations`, which run Micronaut Data on Spring's `DataSourceTransactionManager` (`DataSourceTransactionManagerFactory`), plus a `JdbcTemplateFactory` for `JdbcTemplate` beans |
| `data-spring-jpa` | `SpringHibernateTransactionOperations` and `SpringHibernateConnectionOperations` on Spring's `HibernateTransactionManager`, and `SpecificationConverters` for Spring Data JPA `Specification` |

The type roles for `org.springframework.data.domain.Pageable`/`Page`/`Slice`/`Sort` and Spring JPA specifications are registered in the processor (`RepositoryTypeElementVisitor.java:177-184`). Spring-style repository interfaces (`org.springframework.data.repository.Repository`) are recognised there as well (`SPRING_REPO`).

## Non-obvious behaviour

- The Hibernate transaction manager **replaces** `DataSourceTransactionManager` for a data source when Hibernate is configured (`@Replaces`). See [JPA and Hibernate](jpa-hibernate.md).
- JDBC operations run inside `connectionOperations.execute(ConnectionDefinition.READ_ONLY | DEFAULT, …)`. They join an existing bound connection or transaction if there is one. Otherwise they open a connection per operation, unless `datasources.<name>.allow-connection-per-operation=false`. In that case they fail with "Connection is required for this operation. Annotate with @Connectable, @Transactional or enable `isAllowConnectionPerOperation`" (`DefaultJdbcRepositoryOperations.java:916-940`).
- `data-tx` has `compileOnly` dependencies on `micronaut-test-core`/`micronaut-test-spock`, so it can supply the test transaction listener without forcing those modules on users.
