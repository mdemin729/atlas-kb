---
title: Architecture
summary: Module map of Micronaut SQL (JDBC pools, Hibernate, jOOQ, JDBI, MyBatis, Vert.x/jasync clients), how they depend on each other, and the design decisions behind them.
order: 10
sources:
  - settings.gradle
  - gradle.properties
  - buildSrc/src/main/groovy/io.micronaut.build.internal.sql-module.gradle
  - jdbc/src/main/java/io/micronaut/jdbc/BaseDatasourceFactory.java
  - hibernate-jpa/build.gradle
---

# Architecture

Micronaut SQL is a multi-module Gradle build (`rootProject.name = 'sql-parent'`, `settings.gradle`) that publishes integration libraries under group `io.micronaut.sql` (`gradle.properties`). It contains no application or service of its own: each module is a set of Micronaut `@Factory` / `@EachProperty` / `@EachBean` beans that turns configuration properties into ready-to-inject SQL access objects.

## Context view

```mermaid
flowchart LR
    app["Micronaut application"]
    sql["Micronaut SQL modules"]
    core["Micronaut core, AOP, validation"]
    data["Micronaut Data tx / Spring / Micrometer / Management"]
    libs["Third-party libs: HikariCP, DBCP, Tomcat JDBC, UCP, Hibernate, jOOQ, JDBI, MyBatis, Vert.x, jasync"]
    db[("Relational databases")]
    app -->|"adds as dependency, sets datasources.* jpa.* properties"| sql
    sql -->|"uses bean context and conditions"| core
    sql -.->|"optional integration"| data
    sql -->|"wraps"| libs
    libs -->|"JDBC or native wire protocol"| db
```

## Module view

```mermaid
flowchart TD
    jdbc["jdbc (core contracts)"]
    hikari["jdbc-hikari"]
    dbcp["jdbc-dbcp"]
    tomcat["jdbc-tomcat"]
    unpooled["jdbc-unpooled"]
    ucp["jdbc-ucp"]
    sqlite["jdbc-sqlite"]
    hjpa["hibernate-jpa"]
    hreact["hibernate-reactive"]
    jooq["jooq"]
    jdbi["jdbi"]
    mybatis["mybatis"]
    pg["vertx-pg-client"]
    mysql["vertx-mysql-client"]
    jasync["jasync-sql"]
    hikari --> jdbc
    dbcp --> jdbc
    tomcat --> jdbc
    unpooled --> jdbc
    ucp --> jdbc
    hjpa --> jdbc
    jooq --> jdbc
    jdbi --> jdbc
    hreact --> hjpa
    mybatis -.->|"consumes any DataSource bean"| jdbc
```

`vertx-pg-client`, `vertx-mysql-client`, and `jasync-sql` do not depend on `jdbc`; they are standalone reactive clients. `hibernate-reactive` depends on `hibernate-jpa` (it imports `JpaConfiguration` and `StandardServiceRegistryBuilderCreator`). The MyBatis dependency on `jdbc` was not confirmed; `mybatis` consumes `javax.sql.DataSource` beans via `@EachBean(DataSource.class)` (`mybatis/src/main/java/io/micronaut/configuration/mybatis/MyBatisFactory.java:53`).

| Module | Responsibility | Details |
|---|---|---|
| `jdbc` | Shared contracts: `BasicJdbcConfiguration` (prefix `datasources`), `JdbcDatabaseManager` driver registry, `DataSourceResolver`, pool metadata SPI, credential refresh | [JDBC pools](components/jdbc-pools.md) |
| `jdbc-hikari`, `jdbc-dbcp`, `jdbc-tomcat`, `jdbc-unpooled`, `jdbc-ucp` | One `DataSource` per `datasources.<name>` using a specific pool | [JDBC pools](components/jdbc-pools.md) |
| `jdbc-sqlite` | `SqliteConnectionCapabilities` only | not explored further |
| `hibernate-jpa`, `hibernate-reactive` | Hibernate `SessionFactory` per datasource, AOP-proxied `Session` | [Hibernate](components/hibernate.md) |
| `jooq`, `jdbi`, `mybatis` | Query-library beans per datasource | [Query libraries](components/query-libraries.md) |
| `vertx-pg-client`, `vertx-mysql-client`, `jasync-sql` | Non-JDBC reactive clients with health indicators | [Reactive clients](components/reactive-clients.md) |
| `sql-bom` | Bill of materials (`micronaut-sql-bom`) | `README.md` |
| `tests/*`, `test-suite*` | Integration test projects, not published | [Development](development.md) |

## Key design decisions

- **Config-driven bean-per-name.** Every module uses `@EachProperty` / `@EachBean` so that `datasources.default`, `datasources.other` each yield their own pool, `SessionFactory`, `DSLContext`, `SqlSessionFactory`, etc. The name `default` is marked primary (`@EachProperty(..., primary = "default")`).
- **Pool choice by classpath.** Each pool module registers a `DatasourceFactory` guarded by `JdbcDataSourceEnabled`; the application picks the pool by adding the module. Pools share `BasicJdbcConfiguration` so URL, driver and credentials can be derived (embedded-DB defaults via `JdbcDatabaseManager`).
- **Compile-time DI, no reflection.** Modules use `micronaut-graal` annotation processing and `@Requires(classes=...)` / `@Requires(missingClasses=...)` so optional libraries (Micrometer, Management, Micronaut Data, Spring) are `compileOnly` and the beans activate only when present (e.g. `jdbc-hikari/build.gradle`).
- **Lifecycle ordering.** As of 7.2.x the pool is closed on `BeanDestroyedEvent<DataSource>` after dependent beans, and the Hibernate registry factory injects the `DataSource` solely to record the dependency so `create-drop` schema drops run before the pool closes (`hibernate-jpa/.../SessionFactoryPerDataSourceFactory.java:77`).
- **Transaction integration is pluggable.** jOOQ and JDBI ship both Micronaut Data and Spring transaction adapters (`jooq/.../spring/`, `jdbi/.../transaction/spring/`).

## Directory layout

| Path | Contents |
|---|---|
| `<module>/src/main/java` | Module sources; packages `io.micronaut.configuration.<tech>` (older) or `io.micronaut.jdbc`, `io.micronaut.sql.sqlite` |
| `buildSrc/` | Convention plugins (`io.micronaut.build.internal.sql-module`, `sql-test-suite`, `test-application*`) |
| `tests/` | Per-database integration test apps (Hibernate on H2/MariaDB/MySQL/MSSQL/Oracle/Postgres, jOOQ, UCP, etc.) |
| `test-suite*` | Java, Groovy, Kotlin, Python, Oracle OJDBC test suites |
| `config/` | Checkstyle, license header, `accepted-api-changes.json` (binary-compat exceptions) |
| `.github/workflows/` | CI (see [Development](development.md)) |
| `gradle/libs.versions.toml` | Version catalog |
