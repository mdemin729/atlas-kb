---
title: Transactions and connections
summary: The data-connection and data-tx modules - ConnectionOperations and TransactionOperations abstractions and their JDBC, Hibernate, R2DBC, Mongo and Spring variants.
order: 40
sources:
  - data-connection/build.gradle
  - data-tx/build.gradle
  - data-tx-jdbc/build.gradle
  - data-tx-hibernate/build.gradle
  - data-connection/src/main/java/io/micronaut/data/connection/ConnectionOperations.java
  - data-tx/src/main/java/io/micronaut/transaction/TransactionOperations.java
---

# Transactions and connections

Micronaut Data ships its own connection and transaction layer so that `@Transactional` and programmatic transactions work without Spring.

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

## `data-connection` (package `io.micronaut.data.connection`)

- `ConnectionOperations<C>` and `SynchronousConnectionManager` - run a callback with a connection bound to the current thread/context.
- `async.AsyncConnectionOperations`, `reactive.ReactiveStreamsConnectionOperations`, `reactive.ReactorConnectionOperations` - non-blocking forms; `sync.SynchronousConnectionOperationsFromReactiveConnectionOperations` adapts reactive to blocking.
- `support.AbstractConnectionOperations`, `AbstractReactorConnectionOperations` - base implementations.
- `interceptor.ConnectableInterceptor` - AOP advice that opens a connection around annotated methods.
- Uses `micronaut-context-propagation` and Reactor (`data-connection/build.gradle`).

## `data-tx` (package `io.micronaut.transaction`)

`TransactionOperations<T>`, `TransactionManager`, `SynchronousTransactionManager`, `TransactionDefinition`, `TransactionStatus`, `SavepointManager`, `TransactionOperationsRegistry`. `io.micronaut.transaction.test.DefaultTestTransactionExecutionListener` supports transactional tests (conditioned on the `AbstractMicronautExtension.TEST_TRANSACTIONAL` property, default true).

## Implementations

| Module | Backs |
|---|---|
| `data-connection-jdbc`, `data-tx-jdbc` | JDBC `DataSource` connections and transactions (uses `micronaut-jdbc`) |
| `data-connection-hibernate`, `data-tx-hibernate` | Hibernate `Session` connections; `HibernateTransactionManagersFactory` lives in `data-hibernate-jpa` |
| `data-r2dbc` (`connection`, `transaction` packages) | R2DBC: `DefaultR2dbcReactorConnectionOperations`, `DefaultR2dbcReactorTransactionOperations`, `R2dbcTransactionManagerFactory` |
| `data-mongodb` (`session`, `transaction`) | Mongo client sessions: `MongoConnectionOperations`, `MongoTransactionOperations`, sync and reactive factories |
| `data-spring-jdbc`, `data-spring-jpa` | Spring `PlatformTransactionManager`-based integration |

`data-jdbc` depends (`api`) on `data-tx-jdbc` and `data-connection-jdbc`; `data-runtime` depends on `data-tx`.

Related fix history: the recent commit "Use each bean's own transaction manager for inherited methods (#4182)" shows that transaction manager selection is per bean and datasource-aware.
