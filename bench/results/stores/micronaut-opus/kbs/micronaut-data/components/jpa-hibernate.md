---
title: JPA and Hibernate back ends
summary: data-jpa, data-hibernate-jpa and data-hibernate-reactive - JPA-QL generated at compile time, HibernateJpaOperations per DataSource, Hibernate Reactive per SessionFactory, jpa.<name>.reactive switch, Hibernate tx/connection modules.
order: 70
sources:
  - data-jpa/src/main/java/io/micronaut/data/jpa/repository/JpaRepository.java
  - data-hibernate-jpa/build.gradle
  - data-hibernate-reactive/build.gradle
  - data-hibernate-jpa/src/main/java/io/micronaut/data/hibernate/operations/HibernateJpaOperations.java
  - data-hibernate-jpa/src/main/java/io/micronaut/data/hibernate/event/EventIntegrator.java
  - data-hibernate-reactive/src/main/java/io/micronaut/data/hibernate/reactive/operations/DefaultHibernateReactiveRepositoryOperations.java
  - data-connection-hibernate/src/main/java/io/micronaut/data/hibernate/conf/AbstractHibernateCondition.java
  - data-tx-hibernate/src/main/java/io/micronaut/transaction/hibernate/HibernateTransactionManager.java
  - data-connection-hibernate/src/main/java/io/micronaut/data/hibernate/connection/HibernateConnectionConnectionOperations.java
---

# JPA and Hibernate back ends

In JPA mode Micronaut Data generates **JPA-QL** at compile time (`JpaQueryBuilder`, the default `queryBuilder` of `@RepositoryConfiguration`). Hibernate runs it. Entities are standard `jakarta.persistence` entities, and the processor maps JPA annotations onto its own model (see [Annotation processor](annotation-processor.md)). Hibernate keeps its own metamodel; Micronaut Data adds no runtime metamodel of its own on top.

## Modules

| Module | Responsibility | Key classes |
|---|---|---|
| `data-jpa` | Hibernate-independent JPA API | `JpaRepository` (adds `saveAndFlush`, `flush`, `load`, `merge`, `persist`, `refresh`, `remove`, `detach`), `JpaRepositoryOperations`, `@EntityGraph`, the interceptors `FlushInterceptor`, `LoadInterceptor`, `MergeInterceptor`, `PersistInterceptor`, `RefreshInterceptor`, `RemoveInterceptor`, `DetachInterceptor` |
| `data-hibernate-jpa` | Synchronous Hibernate ORM back end | `HibernateJpaOperations`, `AbstractHibernateOperations`, `EventIntegrator`, `DefaultPhysicalNamingStrategy`, `HibernateTransactionManagersFactory`, Jakarta Data exception converters |
| `data-hibernate-reactive` | Hibernate Reactive back end (Mutiny excluded, Reactor API) | `DefaultHibernateReactiveRepositoryOperations`, `DefaultHibernateReactiveSynchronousRepositoryOperations`, `DefaultHibernateReactorTransactionOperations`, `DefaultHibernateReactorConnectionOperations`, `HibernateReactorRepositoryOperations` (`@Experimental`) |
| `data-tx-hibernate` | Transaction manager bound to a Hibernate `Session` | `HibernateTransactionManager`, `MicronautSessionContext`, `BeanContextServiceConfigurer` |
| `data-connection-hibernate` | Session-as-connection management and the sync/reactive switch | `HibernateConnectionOperations`, `HibernateConnectionConnectionOperations`, `@RequiresSyncHibernate`, `@RequiresReactiveHibernate` |

`data-hibernate-jpa` has `api` dependencies on `hibernate-core` (`mnSql.hibernate.core`), `micronaut-data-runtime`, `micronaut-data-tx-hibernate` and `micronaut-data-jpa`. It uses `micronaut-hibernate-jpa` from micronaut-sql as an implementation dependency, excluding javassist and `io.micronaut.data` (`data-hibernate-jpa/build.gradle`). That module creates the `SessionFactory`/`JpaConfiguration` beans from the `jpa.<name>.*` configuration. `data-hibernate-reactive` exposes `micronaut-hibernate-reactive` as `api`.

## Synchronous vs reactive selection

`AbstractHibernateCondition` (`data-connection-hibernate/src/main/java/io/micronaut/data/hibernate/conf/AbstractHibernateCondition.java`) reads `jpa.<dataSourceName>.reactive` (default `false`) for the qualifier of the bean that is being created:

- `@RequiresSyncHibernate` beans (`HibernateJpaOperations`, `HibernateConnectionOperations`, …) are created when it is `false`.
- `@RequiresReactiveHibernate` beans (all `data-hibernate-reactive` operations) are created when it is `true`.

Each named data source can therefore be synchronous or reactive (see `doc-examples/hibernate-sync-and-reactive-example-java`).

## HibernateJpaOperations

`HibernateJpaOperations` (`data-hibernate-jpa/src/main/java/io/micronaut/data/hibernate/operations/HibernateJpaOperations.java`) is `@EachBean(DataSource.class)` and `@RequiresSyncHibernate`. It implements `JpaRepositoryOperations`, `AsyncCapableRepository`, `ReactiveCapableRepository`, `CriteriaRepositoryOperations` and `PageIdCriteriaRepositoryOperations`.

- Constructor parameters: `SessionFactory`, `ConnectionOperations<Session>`, `TransactionOperations<Session>`, `JpaConfiguration` (all `@Parameter`), the `io` executor, `RuntimeEntityRegistry` and `DataConversionService`.
- Reads `uniqueResultOnFindOne` and `defaultFetchSize`/`default-fetch-size` from the `JpaConfiguration` properties map (lines 153–156).
- Supports keyset ("cursored") pagination through Hibernate's `KeyedPage`.
- Async and reactive methods run on the `io` executor through `ExecutorAsyncOperations`.

`EventIntegrator` is a Hibernate `Integrator`. It bridges Hibernate's own entity lifecycle events to Micronaut Data's `EntityEventListener`s, so that `@DateCreated`, `@PrePersist`-style callbacks and similar features behave the same as on the JDBC back end.

`DefaultPhysicalNamingStrategy` is installed by `PhysicalNamingStrategyConfiguration`, a `BeanCreatedEventListener<JpaConfiguration>`. It applies Micronaut Data's naming conventions to Hibernate's physical names.

## Transactions and connections

- `HibernateTransactionManager` is `@EachBean(DataSource.class)`, `@Replaces(DataSourceTransactionManager.class)`, and `@Requires(condition = HibernateTransactionManagerCondition.class)`. When Hibernate is configured, it takes the place of the plain JDBC transaction manager (`data-tx-hibernate/src/main/java/io/micronaut/transaction/hibernate/HibernateTransactionManager.java`).
- `MicronautSessionContext` is a Hibernate `CurrentSessionContext`. It makes `SessionFactory.getCurrentSession()` return the session bound by Micronaut's connection/transaction management.
- `HibernateConnectionConnectionOperations` (`@Replaces(DefaultDataSourceConnectionOperations.class)`) exposes the JDBC `Connection` of the current Hibernate session. JDBC repositories that run in the same transaction therefore share the session's connection (`doc-examples/example-hibernate-and-jdbc`).

## Testing

Tests reuse `data-tck` and run on H2 and Postgres/MySQL through test resources (`data-hibernate-jpa/build.gradle:53-63`). Hibernate Reactive tests use the Vert.x Postgres/MySQL clients (`data-hibernate-reactive/build.gradle:34-35`). The Jakarta Data TCK runs against Hibernate in `jakarta-data-tck/hibernate`.
