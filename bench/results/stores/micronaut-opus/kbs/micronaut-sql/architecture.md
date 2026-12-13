---
title: Architecture
summary: How micronaut-sql is split into Gradle modules (jdbc core, pool modules, ORM/query integrations, reactive clients), how they depend on each other, and the design decisions behind them.
order: 10
sources:
  - settings.gradle
  - build.gradle
  - gradle/libs.versions.toml
  - jdbc/build.gradle
  - hibernate-jpa/build.gradle
  - hibernate-reactive/build.gradle
  - jooq/build.gradle
  - jdbi/build.gradle
  - mybatis/build.gradle.kts
  - sql-bom/build.gradle
  - jdbc/src/main/java/io/micronaut/jdbc/BasicJdbcConfiguration.java
  - jdbc/src/main/java/io/micronaut/jdbc/BaseDatasourceFactory.java
---

# Architecture

## What kind of system this is

micronaut-sql is a **multi-module Java library**, not a deployable service. Each published module is a Micronaut "configuration" module: a set of `@Factory`, `@ConfigurationProperties` / `@EachProperty` and conditional (`@Requires`) beans that are compiled ahead of time by Micronaut's annotation processor. An application adds a module to its classpath, writes `datasources.*`, `jpa.*`, `vertx.pg.client.*` etc. into its configuration, and gets ready-to-inject beans (`javax.sql.DataSource`, `SessionFactory`, `DSLContext`, `Jdbi`, `SqlSessionFactory`, Vert.x `Pool`, jasync `Connection`).

The modules are published under the Maven group `io.micronaut.sql` (`gradle.properties`) with standardized artifact names `micronaut-<project>` (`useStandardizedProjectNames = true` in `settings.gradle`), and a BOM `micronaut-sql-bom` (`sql-bom/build.gradle`).

## Context view

```mermaid
flowchart LR
    app["Micronaut application<br/>(library consumer)"]
    subgraph msql["micronaut-sql modules"]
        jdbcCore["JDBC core + pools"]
        orm["Hibernate JPA / Reactive"]
        query["jOOQ / Jdbi / MyBatis"]
        reactive["Vert.x / jasync clients"]
    end
    core["Micronaut core<br/>(inject, context, aop, runtime)"]
    data["Micronaut Data tx<br/>(optional)"]
    mgmt["Micronaut management /<br/>Micrometer (optional)"]
    db[("Relational database<br/>H2, Postgres, MySQL, MariaDB,<br/>Oracle, SQL Server, SQLite")]
    app --> msql
    msql --> core
    msql -.->|"transactions"| data
    msql -.->|"health, metrics"| mgmt
    jdbcCore -->|"JDBC"| db
    reactive -->|"native wire protocol"| db
    orm --> jdbcCore
    orm -.->|"reactive: Vert.x Pool"| reactive
    query --> jdbcCore
```

The library has no network endpoints of its own. Its only runtime counterparts are the databases reached through JDBC drivers or Vert.x/jasync wire-protocol clients, and other Micronaut modules (core, Data transactions, management, Micrometer, R2DBC, Spring) that are on the application classpath.

## Module (container/component) view

```mermaid
flowchart TD
    subgraph core["Core"]
        jdbc["jdbc<br/>(io.micronaut.jdbc)"]
    end
    subgraph pools["JDBC DataSource providers"]
        hikari["jdbc-hikari"]
        tomcat["jdbc-tomcat"]
        dbcp["jdbc-dbcp"]
        ucp["jdbc-ucp"]
        unpooled["jdbc-unpooled"]
    end
    sqlite["jdbc-sqlite"]
    subgraph integrations["DataSource consumers"]
        hjpa["hibernate-jpa"]
        jooq["jooq"]
        jdbi["jdbi"]
        mybatis["mybatis"]
    end
    hreactive["hibernate-reactive"]
    subgraph rclients["Standalone reactive clients"]
        vpg["vertx-pg-client"]
        vmysql["vertx-mysql-client"]
        jasync["jasync-sql"]
    end
    bom["sql-bom"]
    hikari --> jdbc
    tomcat --> jdbc
    dbcp --> jdbc
    ucp --> jdbc
    unpooled --> jdbc
    hjpa --> jdbc
    jooq --> jdbc
    jdbi --> jdbc
    mybatis --> jdbc
    hreactive -->|"api, excludes jdbc"| hjpa
```

| Module (directory) | Artifact | Role | Page |
|---|---|---|---|
| `jdbc` | `micronaut-jdbc` | Shared contracts: `BasicJdbcConfiguration`, `CalculatedSettings`, `JdbcDatabaseManager`, `DataSourceResolver`, `BaseDatasourceFactory`, pool metadata | [JDBC core and pools](components/jdbc-core-and-pools.md) |
| `jdbc-hikari`, `jdbc-tomcat`, `jdbc-dbcp`, `jdbc-ucp`, `jdbc-unpooled` | `micronaut-jdbc-*` | One `DataSource` bean per `datasources.<name>` entry, backed by a specific pool | [JDBC core and pools](components/jdbc-core-and-pools.md) |
| `jdbc-sqlite` | `micronaut-jdbc-sqlite` | SQLite driver + `ConnectionCapabilities` for Micronaut Data | [JDBC core and pools](components/jdbc-core-and-pools.md) |
| `hibernate-jpa` | `micronaut-hibernate-jpa` | `SessionFactory` per `DataSource` (or per `jpa.<name>`), metrics, compile-time proxies | [Hibernate](components/hibernate.md) |
| `hibernate-reactive` | `micronaut-hibernate-reactive` | Swaps in `ReactiveServiceRegistryBuilder`; plugs a Vert.x `Pool` into Hibernate Reactive | [Hibernate](components/hibernate.md) |
| `jooq`, `jdbi`, `mybatis` | `micronaut-jooq`, `micronaut-jdbi`, `micronaut-mybatis` | Build per-`DataSource` query-library entry points | [Query libraries](components/query-libraries.md) |
| `vertx-pg-client`, `vertx-mysql-client`, `jasync-sql` | `micronaut-vertx-pg-client`, `micronaut-vertx-mysql-client`, `micronaut-jasync-sql` | Single non-JDBC reactive client pool + health indicator | [Reactive clients](components/reactive-clients.md) |
| `sql-bom` | `micronaut-sql-bom` | BOM of all non-test modules | [Development](development.md) |
| `tests/*`, `test-suite*` | not published | Integration test applications and documentation samples | [Development](development.md) |

The JDBC pool modules are mutually exclusive in practice: each one declares its own `@EachProperty("datasources")` configuration class and a factory that produces a `DataSource` per entry. Putting two of them on the classpath would create competing `DataSource` beans; the documentation (`src/main/docs/guide/jdbc.adoc`) tells users to pick one.

## Key design decisions

### Configuration-driven "each bean" fan-out

Everything is keyed by a **data source name**. `@EachProperty(value = "datasources", primary = "default")` on each pool's `DatasourceConfiguration` creates one configuration bean per `datasources.<name>` key; the pool factory uses `@EachBean(DatasourceConfiguration.class)` to create one `DataSource` per configuration; downstream integrations use `@EachBean(DataSource.class)` to create one `SessionFactory` / jOOQ `Configuration` / `Jdbi` / MyBatis `Configuration` per data source, all sharing the same `@Named` qualifier. Users inject the right instance with `@Named("<name>")`. This is why the integrations look up companion beans with `Qualifiers.byName(name)` (for example `AbstractJooqConfigurationFactory`, `MyBatisFactory`, `DataSourceSettingSupplier`).

### Sensible defaults computed, not required

`CalculatedSettings` (`jdbc/src/main/java/io/micronaut/jdbc/CalculatedSettings.java`) fills in the driver class, URL, username, password and validation query from `JdbcDatabaseManager`'s table of known drivers. With only `datasources.default` declared and H2 on the classpath, an in-memory database is configured. Pool configuration classes extend the pool's own config class (`HikariConfig`, `BasicDataSource`, `PoolProperties`) so every native pool property is bindable.

### Optional collaborators by classpath condition

Integrations with Micrometer, management health, Micronaut Data transactions, Spring transactions, JCache, Bean Validation and R2DBC are all `compileOnly` dependencies guarded by `@Requires(classes = ...)` or `@Requires(beans = ...)`. Adding the library to the application classpath activates the bridge; nothing else is configured.

### Eager startup and ordered shutdown

`DataSource` and `SessionFactory` beans are `@Context` (eagerly created at startup) so misconfiguration fails fast. Since 7.2.1 the pool factories also implement `BeanDestroyedEventListener<DataSource>` and close a pool only after its bean (and beans that depend on it, such as a `SessionFactory` doing a `create-drop` schema drop) has been destroyed (`BaseDatasourceFactory.findDataSourceName`, `SessionFactoryPerDataSourceFactory.buildHibernateStandardServiceRegistry`). See [Flows](flows.md#shutdown-order).

### Unwrapping proxied data sources

Instrumentation (for example tracing or Micronaut Data's transaction-aware proxies) may wrap a `DataSource`. `DataSourceResolver` beans unwrap such layers; `CompositeDataSourceResolver` (`@Primary`) applies all registered resolvers repeatedly until nothing changes. Pool metadata, Hibernate's `JAKARTA_NON_JTA_DATASOURCE` setting, jOOQ dialect detection and UCP pool start-up all resolve before type-checking.

### Native image support

Modules ship GraalVM metadata under `src/main/resources/META-INF/native-image/io.micronaut.sql/...` (e.g. `jdbc-hikari`, `jdbc-tomcat`, `jooq`, `jdbc`) and use `@TypeHint`. CI runs native tests for the test applications ([Development](development.md)).

## Directory layout

| Path | Contents |
|---|---|
| `jdbc*/`, `hibernate-*/`, `jooq/`, `jdbi/`, `mybatis/`, `vertx-*/`, `jasync-sql/` | Published library modules (`src/main/java`, `src/test/groovy` or `src/test/java`) |
| `sql-bom/` | BOM project |
| `tests/` | Database-specific integration applications (`hibernate-postgres`, `jdbc-ucp-oracle`, `jooq-r2dbc-postgres`, `mybatis-kotlin`, ...) built with the `test-application` convention plugins |
| `test-suite`, `test-suite-groovy`, `test-suite-kotlin`, `test-suite-python` | Code samples included in the user guide, in four languages |
| `test-suite-ojdbc-extensions*` | Tests of Oracle JDBC driver extension providers with Hikari and UCP |
| `buildSrc/src/main/groovy/` | Convention plugins (`io.micronaut.build.internal.sql-module`, `...test-application`, `...test-application-hibernate`, ...) |
| `src/main/docs/guide/` | Asciidoc user guide (`toc.yml` lists sections) |
| `config/` | Checkstyle, license header, accepted API changes |
| `.github/workflows/` | CI: build, GraalVM native, release, snapshot publishing |
