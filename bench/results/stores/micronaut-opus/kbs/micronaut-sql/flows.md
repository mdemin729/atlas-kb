---
title: Runtime flows
summary: Sequence diagrams for data source startup, Hibernate SessionFactory bootstrap, UCP pool start, runtime credential rotation, jOOQ transactions and the shutdown order of SessionFactory and pools.
order: 70
sources:
  - jdbc/src/main/java/io/micronaut/jdbc/BaseDatasourceFactory.java
  - jdbc/src/main/java/io/micronaut/jdbc/CalculatedSettings.java
  - jdbc-hikari/src/main/java/io/micronaut/configuration/jdbc/hikari/DatasourceFactory.java
  - jdbc-hikari/src/main/java/io/micronaut/configuration/jdbc/hikari/DatasourceConfiguration.java
  - jdbc-ucp/src/main/java/io/micronaut/configuration/jdbc/ucp/ConnectionPoolManagerListener.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/conf/SessionFactoryPerDataSourceFactory.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/conf/AbstractHibernateFactory.java
  - jooq/src/main/java/io/micronaut/configuration/jooq/DSLContextFactory.java
  - jooq/src/main/java/io/micronaut/configuration/jooq/MicronautTransactionProvider.java
---

# Runtime flows

## Startup: from configuration to DataSource

Example with `jdbc-hikari`; the other pool modules differ only in the pool class.

```mermaid
sequenceDiagram
    participant ctx as ApplicationContext
    participant conf as hikari DatasourceConfiguration
    participant calc as CalculatedSettings
    participant mgr as JdbcDatabaseManager
    participant fac as hikari DatasourceFactory
    participant ora as OracleSessionProgramHelper
    ctx->>conf: create one per datasources.name entry
    conf->>calc: new CalculatedSettings(this)
    ctx->>conf: bind properties, then PostConstruct
    conf->>calc: getUrl, getDriverClassName, getUsername, getPassword
    calc->>mgr: findDatabase(url) or embedded driver lookup
    mgr-->>calc: driver class, default URL, validation query
    calc-->>conf: values copied into HikariConfig fields
    ctx->>fac: dataSource(conf) eagerly because of Context
    Note over ctx,fac: skipped when datasources.name.enabled is false
    fac->>ora: apply v$session.program if Oracle
    fac->>fac: new HikariUrlDataSource(conf) and attach MeterRegistry
    fac-->>ctx: DataSource bean qualified by name
```

Missing driver or URL after all fallbacks raises `ConfigurationException` during startup (`CalculatedSettings.getDriverClassName`, `getUrl`).

## Hibernate SessionFactory bootstrap

```mermaid
sequenceDiagram
    participant ctx as ApplicationContext
    participant f as SessionFactoryPerDataSourceFactory
    participant cr as StandardServiceRegistryBuilderCreator
    participant sc as SettingsConfigurer
    participant sup as SettingsSupplier beans
    participant hib as Hibernate ORM
    ctx->>f: buildHibernateStandardServiceRegistry(jpaConfig or copy, name, dataSource)
    f->>cr: create(jpaConfiguration)
    cr-->>f: StandardServiceRegistryBuilder
    f->>sc: configure(jpaConfiguration, builder)
    sc->>sup: supply(jpaConfiguration)
    sup-->>sc: non-JTA DataSource, BeanContainer, session context class
    sc->>hib: applySettings(jpa properties plus supplied settings)
    f->>hib: build ServiceRegistry, MetadataSources
    f->>hib: add scanned entities and mapping resources
    alt no entities found
        f-->>ctx: ConfigurationException naming jpa.name.entity-scan.packages
    else entities found
        f->>hib: SessionFactoryBuilder with configurers, build
        hib-->>ctx: SessionFactory bean named like the DataSource
    end
```

With Hibernate Reactive on the classpath the same steps run per `jpa.<name>` entry from `SessionFactoryPerJpaConfigurationFactory`, the creator is `ReactiveRegistryCreator`, and the pool comes from a Vert.x `Pool` bean instead of a `DataSource` ([Hibernate](components/hibernate.md)).

## UCP pool start

```mermaid
sequenceDiagram
    participant ctx as ApplicationContext
    participant fac as ucp DatasourceFactory
    participant lis as ConnectionPoolManagerListener
    participant res as DataSourceResolver
    participant pds as PoolDataSourceImpl
    participant mig as Liquibase or Flyway
    ctx->>fac: dataSource(conf)
    fac-->>ctx: PoolDataSource named like the config
    opt a migration runs first
        mig->>pds: getConnection, which starts the pool
    end
    ctx->>lis: onCreated(BeanCreatedEvent of DataSource)
    lis->>res: resolve(bean)
    lis->>pds: startPool, idempotent under the data source lock
    alt pool cannot start or name already used
        lis-->>ctx: ConfigurationException
    end
```

Calling `startPool()` instead of `createConnectionPool` + `startConnectionPool` is the 7.2.1 fix for UCP-45350 when another component took a connection first (`ConnectionPoolManagerListener.java:109-126`). The listener is absent when `ucp-manager.enabled=false`.

## Runtime credential rotation

```mermaid
sequenceDiagram
    participant src as Config source or app code
    participant ctx as ApplicationContext
    participant base as BaseDatasourceFactory
    participant pool as Pool-specific factory
    src->>ctx: publish RefreshEvent with changed keys and old values
    ctx->>base: onApplicationEvent(RefreshEvent)
    loop each changed key
        base->>base: match datasources.name.username or .password
        base->>ctx: getRequiredProperty(key) for the new value
    end
    base->>pool: dataSourceCredentialsChanged(name, credentials)
    alt Hikari
        pool->>pool: set credentials then softEvictConnections
    else Tomcat
        pool->>pool: set credentials then testIdle
    else DBCP
        pool->>pool: set credentials then restart
    else UCP
        pool->>pool: reconfigureDataSource with user and password
    end
```

Documentation samples of a password refresher live in `test-suite/src/test/java/io/micronaut/docs/jdbc/refresh/` and `.../refreshdiff/`.

## jOOQ transaction with Micronaut transactions

```mermaid
sequenceDiagram
    participant app as Application code
    participant dsl as DSLContext from DSLContextFactory
    participant tp as MicronautTransactionProvider
    participant tm as DataSourceTransactionManager
    app->>dsl: transaction(lambda)
    dsl->>tp: begin(context)
    tp->>tm: getTransaction(DEFAULT)
    tp->>tp: store status under io.micronaut.transaction
    dsl->>dsl: status.propagate(run lambda)
    alt lambda succeeds
        dsl->>tp: commit
        tp->>tm: commit(status)
    else lambda throws
        dsl->>tp: rollback
        tp->>tm: rollback(status)
    end
```

Propagation makes Micronaut-managed code called from inside the lambda (for example a Micronaut Data repository on the same data source) join the same transaction.

## Shutdown order

Since 7.2.1 (`6da02f95` "Close the SessionFactory before its DataSource pool on shutdown"):

```mermaid
sequenceDiagram
    participant ctx as ApplicationContext
    participant sf as SessionFactory
    participant ds as DataSource bean
    participant fac as Pool DatasourceFactory
    ctx->>sf: close, because it depends on the DataSource
    Note over sf: create-drop schema drop still has connections
    ctx->>ds: destroy DataSource bean
    ctx->>fac: onDestroyed(BeanDestroyedEvent)
    fac->>fac: findDataSourceName, remove from map, close pool
    ctx->>fac: PreDestroy close for any remaining pools
```

The dependency exists because `SessionFactoryPerDataSourceFactory.buildHibernateStandardServiceRegistry` injects the `DataSource` parameter even though Hibernate receives it through settings. Hikari, Tomcat and UCP factories implement `BeanDestroyedEventListener<DataSource>`; `findDataSourceName` ignores beans the factory did not create.
