---
title: Transactions and connections
summary: The data-connection and data-tx modules - ConnectionOperations and TransactionOperations, @Connectable and @Transactional interceptors, propagation rules, registries and the JDBC, Hibernate, R2DBC, Mongo and Spring variants.
order: 40
sources:
  - data-connection
  - data-tx
  - data-connection/build.gradle
  - data-tx/build.gradle
  - data-tx-jdbc/build.gradle
  - data-tx-hibernate/build.gradle
  - data-connection/src/main/java/io/micronaut/data/connection/ConnectionOperations.java
  - data-connection/src/main/java/io/micronaut/data/connection/ConnectionDefinition.java
  - data-connection/src/main/java/io/micronaut/data/connection/DefaultConnectionOperationsRegistry.java
  - data-connection/src/main/java/io/micronaut/data/connection/annotation/Connectable.java
  - data-connection/src/main/java/io/micronaut/data/connection/interceptor/ConnectableInterceptor.java
  - data-connection/src/main/java/io/micronaut/data/connection/support/AbstractConnectionOperations.java
  - data-connection/src/main/java/io/micronaut/data/connection/support/DefaultConnectionStatus.java
  - data-connection/src/main/java/io/micronaut/data/connection/support/ConnectionCustomizer.java
  - data-tx/src/main/java/io/micronaut/transaction/TransactionOperations.java
  - data-tx/src/main/java/io/micronaut/transaction/TransactionDefinition.java
  - data-tx/src/main/java/io/micronaut/transaction/annotation/Transactional.java
  - data-tx/src/main/java/io/micronaut/transaction/interceptor/TransactionalInterceptor.java
  - data-tx/src/main/java/io/micronaut/transaction/support/AbstractTransactionOperations.java
  - data-tx/src/main/java/io/micronaut/transaction/support/AbstractDefaultTransactionOperations.java
  - data-tx/src/main/java/io/micronaut/transaction/support/DefaultTransactionOperationsRegistry.java
  - data-tx/src/main/java/io/micronaut/transaction/async/AsyncUsingSyncTransactionOperations.java
  - data-tx/src/main/java/io/micronaut/transaction/test/DefaultTestTransactionExecutionListener.java
---

# Transactions and connections

Micronaut Data ships its own connection and transaction layer so that `@Transactional`, `@Connectable` and programmatic transactions work without Spring. `data-connection` owns "get me a connection bound to the current context"; `data-tx` builds transactions on top of it.

## Module layering

```mermaid
flowchart TD
    conn["data-connection<br/>ConnectionOperations"]
    tx["data-tx<br/>TransactionOperations"]
    connjdbc["data-connection-jdbc"]
    connhib["data-connection-hibernate"]
    txjdbc["data-tx-jdbc"]
    txhib["data-tx-hibernate"]
    tx --> conn
    connjdbc --> conn
    connhib --> conn
    txjdbc --> tx
    txjdbc --> connjdbc
    txhib --> tx
    txhib --> txjdbc
    txhib --> connhib
```

`data-tx` has an `api` dependency on `data-connection` and on the Jakarta Transactions API (`data-tx/build.gradle`); Spring, `micronaut-jdbc`, Reactor and the micronaut-test classes are `compileOnly`. `data-connection` depends on `micronaut-context-propagation`, Reactor, `aop`, and `core-reactive` as `implementation` dependencies.

## `data-connection` (package `io.micronaut.data.connection`)

### Contracts

| Type | Role |
|---|---|
| `ConnectionOperations<C>` | `execute(definition, callback)`, `findConnectionStatus()`; the synchronous entry point |
| `SynchronousConnectionManager<C>` | Imperative `getConnection(definition)` / `complete(status)` for managers that cannot use callbacks |
| `ConnectionDefinition` | Propagation (`REQUIRED`, `MANDATORY`, `REQUIRES_NEW`), optional timeout, optional read-only flag, name, annotation metadata. Constants `DEFAULT`, `READ_ONLY`, `REQUIRES_NEW` |
| `ConnectionStatus<C>` | The connection, its definition, `isNew()`, and registration of `ConnectionSynchronization`s |
| `async.AsyncConnectionOperations`, `reactive.ReactiveStreamsConnectionOperations`, `reactive.ReactorConnectionOperations` | Non-blocking forms; `async.AsyncUsingReactiveConnectionOperations` and `sync.SynchronousConnectionOperationsFromReactiveConnectionOperations` adapt between styles |
| `ConnectionOperationsRegistry` | Looks up synchronous, reactive or async operations by type and optional datasource name |
| `support.ConnectionCustomizer<C>` | Experimental ordered hook (since 4.11) that wraps the callback executed with a connection |

### How a connection is acquired

`AbstractConnectionOperations` (the base class of `MongoConnectionOperationsImpl`; the JDBC and Hibernate implementations were not read) implements `execute`:

1. `findConnectionStatus()` searches the `PropagatedContext` for a `ConnectionStatus` whose `DefaultConnectionStatus.isConnectionOf(this)` is true, so each manager only sees its own connections, and several datasources can have connections active in the same context.
2. `getConnection(definition)` applies the propagation: `REQUIRED` reuses an existing status or opens one; `MANDATORY` throws `NoConnectionException` when none exists; `REQUIRES_NEW` always opens a new connection (the code notes that suspending the existing one is not supported).
3. `setupConnection`, then every registered `ConnectionCustomizer` wraps the callback, which runs inside `connection.propagate(...)` so nested calls see the status.
4. In a `finally`, `complete` runs synchronizations: `executionComplete`, then `beforeClosed`, then, only if the status is new, `closeConnection`, then `afterClosed`. Synchronizations are kept sorted and executed in reverse order; a single failure is rethrown as-is, several are combined into an `IllegalStateException` with suppressed causes. A reused (not new) status does not close the connection or run the close hooks.

Subclasses provide `openConnection`, `setupConnection` and `closeConnection` only (see `MongoConnectionOperationsImpl` in `data-mongodb`, which opens a `ClientSession`).

### `@Connectable` and its interceptor

`@Connectable` (`value`/`connectionManager` qualifier, `propagation`, `timeout` in seconds, `readOnly`) is an `@InterceptorBinding(AROUND)`. `ConnectableInterceptor` (`@InterceptorBean(Connectable.class)`, order `InterceptPhase.TRANSACTION.getPosition() - 10`, just ahead of the transaction interceptor's position) resolves the connection manager by return type: `PUBLISHER` uses the Reactor or Reactive Streams operations (`withConnectionMono`/`withConnectionFlux` depending on single-result), `COMPLETION_STAGE` the async operations, otherwise the synchronous ones. The datasource name is `@Connectable`'s qualifier, or the tenant datasource from `ConnectionDataSourceTenantResolver` when one exists.

Invocation metadata is cached per `(tenant datasource, target class, executable method)`, and an entry is reused only if the method's `AnnotationMetadata` is the same object. This keys each bean separately even when several beans inherit the same method but declare different connection managers.

`DefaultConnectionOperationsRegistry` resolves beans with `Qualifiers.byName(dataSourceName)` (or no qualifier when the name is null) and throws `ConfigurationException` with different messages for synchronous, reactive and async lookups.

## `data-tx` (package `io.micronaut.transaction`)

### Contracts

`TransactionOperations<T>` (`execute(definition, callback)`), `SynchronousTransactionManager<T>` (`getTransaction`, `commit`, `rollback`), `TransactionDefinition`, `TransactionStatus`, `SavepointManager`, `TransactionOperationsRegistry`, plus `async.AsyncTransactionOperations`, `reactive.ReactiveTransactionOperations` and `reactive.ReactorReactiveTransactionOperations`. Exceptions live in `transaction.exceptions` (for example `NoTransactionException`, `UnexpectedRollbackException`, `NestedTransactionNotSupportedException`, `TransactionUsageException`, `OracleTransactionPriorityException`).

`TransactionDefinition` is derived from Spring's type. It carries propagation (`REQUIRED`, `SUPPORTS`, `MANDATORY`, `REQUIRES_NEW`, `NOT_SUPPORTED`, `NEVER`, `NESTED`), isolation (`DEFAULT`, `READ_UNCOMMITTED`, `READ_COMMITTED`, `REPEATABLE_READ`, `SERIALIZABLE`, mapped to the JDBC codes), timeout, read-only flag, rollback rules and a name. `NESTED` is implemented with savepoints and needs a manager that supports them, otherwise `NestedTransactionNotSupportedException`.

### `@Transactional` and its interceptor

`@Transactional` (`transactionManager`/`value`, `propagation`, `isolation`, `timeout`, `readOnly`, `rollbackFor`, `noRollbackFor`, `name`) is `@Around` with `@Type(TransactionalInterceptor.class)`. `jakarta.transaction.Transactional` and the `javax` variant are mapped to it by the processor (see [Annotation processor](processor.md)). `TransactionalInterceptor` (order `InterceptPhase.TRANSACTION`):

- resolves the datasource name (tenant datasource first, then `@Transactional`'s qualifier) and the `TransactionOperations` for the return type via `TransactionOperationsRegistry` (reactive Mono/Flux, async, or synchronous);
- caches a `TransactionInvocation` per `(tenant datasource, target class, executable method)` and rebuilds it when the method's annotation metadata instance differs - the same per-bean keying as `ConnectableInterceptor`;
- rejects, with `TransactionUsageException`, an Oracle sessionless mode combined with `@OracleTransactional.Recoverable`; recoverable synchronous calls go through `RecoverableTransactionExecutor`;
- synchronous calls run `transactionManager.execute(definition, status -> context.proceed())`.

### Transaction state machine

`AbstractTransactionOperations<T, C>` (base for all concrete managers) takes a `ConnectionOperations<C>` and an optional `SynchronousConnectionManager<C>`.

- Without a synchronous connection manager (`doExecuteWithoutSynchronousConnectionManager`) the transaction runs inside `connectionOperations.execute(...)`. With one, `getTransaction` is used, which also enables the imperative `commit`/`rollback` API.
- With an existing transaction: `NEVER` and Oracle sessionless modes throw `TransactionUsageException`; `REQUIRES_NEW` and `NOT_SUPPORTED` suspend (`doSuspend`) the current transaction, open a new connection and resume (`doResume`) in an `afterCompletion` synchronization; other propagations create an "existing transaction" status that joins it (`doNestedBegin` for `NESTED`).
- Without a transaction: `REQUIRED`, `REQUIRES_NEW`, `NESTED` start a new one, `SUPPORTS`, `NOT_SUPPORTED`, `NEVER` run with a no-transaction status, and `MANDATORY` throws.
- `commitInternal`: a locally rollback-only transaction is rolled back silently; a globally rollback-only one is rolled back and `UnexpectedRollbackException` is thrown. Otherwise before-commit and before-completion callbacks run, then `doCommit` only for new transactions (or `doNestedCommit`), then after-commit and after-completion. A failure in commit triggers a rollback, and a rollback failure is attached as a suppressed exception to the original error.
- A joined (non-new, non-nested) transaction that rolls back only marks the outer transaction rollback-only.

Concrete managers implement `doBegin`, `doCommit`, `doRollback` (and optionally nested and suspend variants); `AbstractDefaultTransactionOperations` wires `DefaultTransactionStatus`. `MongoTransactionOperationsImpl` is a compact example.

### Async and test support

- `AsyncUsingSyncTransactionOperations` implements async transactions on a synchronous manager: it begins the transaction, runs the handler with the status added to the propagated context, then commits or rolls back in `whenComplete`, restoring the propagated context. `data-jdbc` registers one per `DataSource` (see [Backends](backends.md)).
- `io.micronaut.transaction.test.DefaultTestTransactionExecutionListener` (`@EachBean(TransactionOperations.class)`, `@Replaces` the Spring test listener) wraps each test in a transaction and marks it rollback-only when `rollback` is true (property `AbstractMicronautExtension.TEST_ROLLBACK`, default true); it is active when `micronaut-test` is present and `AbstractMicronautExtension.TEST_TRANSACTIONAL` is true (default). `SINGLE_TRANSACTION` mode is rejected for reactive-backed managers.

## Implementations

| Module | Backs |
|---|---|
| `data-connection-jdbc`, `data-tx-jdbc` | JDBC `DataSource` connections and transactions (uses `micronaut-jdbc`) |
| `data-connection-hibernate`, `data-tx-hibernate` | Hibernate `Session` connections; `HibernateTransactionManagersFactory` lives in `data-hibernate-jpa` |
| `data-r2dbc` (`connection`, `transaction` packages) | `DefaultR2dbcReactorConnectionOperations`, `DefaultR2dbcReactorTransactionOperations`, `R2dbcTransactionManagerFactory` |
| `data-mongodb` (`session`, `transaction`) | `MongoConnectionOperations`, `MongoTransactionOperations`, sync and reactive factories |
| `data-spring-jdbc`, `data-spring-jpa` | Spring `PlatformTransactionManager`-based integration |

The JDBC, Hibernate and Spring rows come from module layout and build files; those modules' sources were not read. `data-jdbc` depends (`api`) on `data-tx-jdbc` and `data-connection-jdbc`; `data-runtime` depends on `data-tx`.

## Gotchas

- Connection and transaction lookups are scoped to the manager instance that created them, so a repository for datasource `a` does not accidentally join a transaction opened for datasource `b`.
- `REQUIRES_NEW` for connections does not suspend the existing connection; at transaction level `REQUIRES_NEW` and `NOT_SUPPORTED` do suspend the transaction through `doSuspend`/`doResume`.
- JDBC operations throw if no connection is active and `allow-connection-per-operation` is disabled ([Backends](backends.md)).
