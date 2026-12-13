---
title: micronaut-sql knowledge base
summary: Micronaut SQL is a set of Micronaut modules that configure JDBC pools, Hibernate JPA/Reactive, jOOQ, Jdbi, MyBatis and Vert.x/jasync reactive SQL clients from application configuration.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - src/main/docs/guide/toc.yml
---

# micronaut-sql knowledge base

**micronaut-sql** (`micronaut-projects/micronaut-sql`, version 7.2.1 at this commit) is the Micronaut framework's collection of SQL database integration modules. It contains no application or service: each module is a Java library, published to Maven Central under group `io.micronaut.sql`. Adding a module to a Micronaut application turns configuration such as `datasources.default.url` or `jpa.default.properties.*` into injectable beans: `javax.sql.DataSource`, Hibernate `SessionFactory`, jOOQ `DSLContext`, `Jdbi`, MyBatis `SqlSessionFactory`, Vert.x `Pool`, or a jasync `Connection`.

The modules form layers. The `jdbc` module holds shared contracts and default calculation (driver, URL and validation query detection, in-memory database defaults, credential rotation). Five pool modules (`jdbc-hikari`, `jdbc-tomcat`, `jdbc-dbcp`, `jdbc-ucp`, `jdbc-unpooled`) each build one `DataSource` per configured name. Integration modules (`hibernate-jpa`, `jooq`, `jdbi`, `mybatis`) then build one entry point per `DataSource`, with the same name. `hibernate-reactive` and the standalone reactive clients (`vertx-pg-client`, `vertx-mysql-client`, `jasync-sql`) skip JDBC and use the database wire protocols directly.

Main technologies: Java built with a Java 25 / GraalVM toolchain (the bytecode target level is set by the shared Micronaut build plugin and is not stated in this repository), Micronaut 5 compile-time dependency injection and AOP, Gradle with Micronaut build plugins, Hibernate ORM 7 and Hibernate Reactive 4, jOOQ 3.21, Jdbi 3, MyBatis 3, Vert.x 5, HikariCP, Tomcat JDBC, Commons DBCP2, Oracle UCP, Spock/JUnit tests, and Testcontainers via Micronaut Test Resources. Versions are listed in `gradle/libs.versions.toml`.

## Context

```mermaid
flowchart LR
    app["Micronaut application"]
    subgraph msql["micronaut-sql (io.micronaut.sql)"]
        jdbc["jdbc + pool modules"]
        integ["hibernate-jpa, jooq, jdbi, mybatis"]
        hr["hibernate-reactive"]
        rc["vertx-pg-client, vertx-mysql-client, jasync-sql"]
    end
    mn["Micronaut core, Data tx,<br/>management, Micrometer"]
    db[("Relational databases")]
    app -->|"config + injection"| msql
    integ --> jdbc
    hr -->|"Vert.x Pool"| rc
    msql --> mn
    jdbc -->|"JDBC"| db
    rc -->|"wire protocol"| db
```

## Pages

- [Architecture](architecture.md) — How micronaut-sql is split into Gradle modules (jdbc core, pool modules, ORM/query integrations, reactive clients), how they depend on each other, and the design decisions behind them.
- [Interfaces](interfaces.md) — Everything crossing the micronaut-sql boundary: the io.micronaut.sql Maven artifacts and injectable beans it provides, and the Micronaut, ORM, pool, driver and client libraries plus databases it consumes.
- [JDBC core and connection pools](components/jdbc-core-and-pools.md) — The jdbc module's shared contracts (CalculatedSettings, JdbcDatabaseManager, DataSourceResolver, credential refresh) and how the Hikari, Tomcat, DBCP, UCP, unpooled and SQLite modules build DataSource beans.
- [Hibernate JPA and Hibernate Reactive](components/hibernate.md) — How hibernate-jpa builds a Hibernate SessionFactory per DataSource or per jpa.* entry through pluggable configurer/supplier beans, and how hibernate-reactive swaps in Hibernate Reactive with a Vert.x Pool.
- [jOOQ, Jdbi and MyBatis integrations](components/query-libraries.md) — How the jooq, jdbi and mybatis modules build a DSLContext, Jdbi or SqlSessionFactory per DataSource (jOOQ also per R2DBC ConnectionFactory), pick up same-named provider beans, and bridge Micronaut or Spring transactions.
- [Reactive SQL clients](components/reactive-clients.md) — How vertx-pg-client, vertx-mysql-client and jasync-sql create a single non-JDBC reactive connection pool from vertx.pg.client.*, vertx.mysql.client.* or jasync.client.* and expose a health indicator.
- [Runtime flows](flows.md) — Sequence diagrams for data source startup, Hibernate SessionFactory bootstrap, UCP pool start, runtime credential rotation, jOOQ transactions and the shutdown order of SessionFactory and pools.
- [Configuration reference](configuration.md) — All configuration prefixes read by micronaut-sql (datasources.*, jpa.*, jooq.*, ucp-manager.*, oracle.ucp.*, vertx.pg.client.*, vertx.mysql.client.*, jasync.client.*, metrics and health toggles) with the class that binds each.
- [Development, testing and release](development.md) — How to build and test with Gradle (Java 25/GraalVM), how the database integration test applications and multi-language doc samples are organized, and what the GitHub Actions CI and release workflows do.
- [Glossary](glossary.md) — Micronaut and project-specific terms: @EachProperty, @EachBean, data source name, CalculatedSettings, DataSourceResolver, UCP, Test Resources and more.
