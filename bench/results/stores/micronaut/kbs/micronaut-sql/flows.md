---
title: Runtime flows
summary: Sequence diagrams for DataSource and SessionFactory creation at startup, credential refresh of a live pool, and ordered shutdown.
order: 60
sources:
  - jdbc-hikari/src/main/java/io/micronaut/configuration/jdbc/hikari/DatasourceFactory.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/conf/SessionFactoryPerDataSourceFactory.java
  - jdbc/src/main/java/io/micronaut/jdbc/BaseDatasourceFactory.java
---

# Runtime flows

## Startup: properties to SessionFactory

```mermaid
sequenceDiagram
    participant ctx as Micronaut ApplicationContext
    participant cfg as DatasourceConfiguration
    participant dsf as DatasourceFactory (Hikari)
    participant sff as SessionFactoryPerDataSourceFactory
    participant hib as Hibernate
    ctx->>cfg: bind datasources.NAME.* (EachProperty)
    ctx->>dsf: dataSource(cfg) for each name
    dsf->>dsf: OracleSessionProgramHelper, attach MeterRegistry
    dsf-->>ctx: DataSource bean
    ctx->>sff: buildHibernateStandardServiceRegistry(jpa config, name, dataSource)
    sff->>hib: ServiceRegistry, Metadata, SessionFactoryBuilder
    hib-->>ctx: SessionFactory bean per datasource
```

The same `@EachBean(DataSource.class)` fan-out feeds jOOQ, JDBI and MyBatis.

## Credential refresh

```mermaid
sequenceDiagram
    participant src as Config source
    participant ctx as Environment
    participant base as BaseDatasourceFactory
    participant pool as HikariUrlDataSource
    src->>ctx: datasources.NAME.password changed
    ctx->>base: RefreshEvent
    base->>base: match username and password regex per datasource
    base->>pool: dataSourceCredentialsChanged
    pool->>pool: set credentials on config MXBean
    pool->>pool: softEvictConnections
```

New connections use the new credentials; in-use connections are evicted when returned.

## Shutdown ordering

1. Application context destroys `SessionFactory` first because the registry bean depends on the `DataSource` (`close` runs, e.g. `create-drop` drops the schema).
2. `BeanDestroyedEvent<DataSource>` reaches `DatasourceFactory.onDestroyed`, which removes and closes that pool.
3. `@PreDestroy close()` closes any pools still registered.
