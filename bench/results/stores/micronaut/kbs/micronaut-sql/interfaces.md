---
title: Interfaces
summary: Maven artifacts and configuration prefixes Micronaut SQL provides, and the libraries, databases and Micronaut modules it consumes.
order: 80
provides:
  - kind: package
    name: "io.micronaut.sql:micronaut-sql-bom"
    note: BOM aligning all module versions
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc"
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc-hikari"
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc-dbcp"
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc-tomcat"
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc-unpooled"
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc-ucp"
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc-sqlite"
  - kind: package
    name: "io.micronaut.sql:micronaut-hibernate-jpa"
  - kind: package
    name: "io.micronaut.sql:micronaut-hibernate-reactive"
  - kind: package
    name: "io.micronaut.sql:micronaut-jooq"
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbi"
  - kind: package
    name: "io.micronaut.sql:micronaut-mybatis"
  - kind: package
    name: "io.micronaut.sql:micronaut-vertx-pg-client"
  - kind: package
    name: "io.micronaut.sql:micronaut-vertx-mysql-client"
  - kind: package
    name: "io.micronaut.sql:micronaut-jasync-sql"
consumes:
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-aop"
  - kind: package
    name: "io.micronaut.validation:micronaut-validation"
  - kind: package
    name: "io.micronaut.data:micronaut-data-tx"
    note: optional, transaction integration
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-core"
    note: optional, metrics
  - kind: package
    name: "io.micronaut:micronaut-management"
    note: optional, health indicators
  - kind: package
    name: "com.zaxxer:HikariCP"
  - kind: package
    name: "org.hibernate.orm:hibernate-core"
  - kind: package
    name: "org.jooq:jooq"
  - kind: package
    name: "org.jdbi:jdbi3-core"
  - kind: package
    name: "io.vertx:vertx-pg-client"
  - kind: datastore
    name: "datasources"
    note: relational database addressed by JDBC URL from datasources.NAME.url
---

# Interfaces

Micronaut SQL is a library set: nothing is served over the network. What crosses the boundary is Maven artifacts, configuration properties and Micronaut beans. Artifact ids follow `micronaut-<module>` from the "standardized project names" setting (`settings.gradle`); the exact coordinates were inferred from the module names and group `io.micronaut.sql` (`gradle.properties`), except the BOM, which `README.md` names explicitly.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.sql:micronaut-sql-bom` | BOM for all modules | `README.md`, `settings.gradle` |
| package | `io.micronaut.sql:micronaut-jdbc` | `BasicJdbcConfiguration`, `JdbcDatabaseManager`, pool metadata SPI | `jdbc/build.gradle` |
| package | `io.micronaut.sql:micronaut-jdbc-hikari` / `-dbcp` / `-tomcat` / `-unpooled` / `-ucp` / `-sqlite` | `DataSource` beans per `datasources.<name>` | `settings.gradle` |
| package | `io.micronaut.sql:micronaut-hibernate-jpa`, `-hibernate-reactive` | `SessionFactory` and transactional `Session` beans | `hibernate-jpa/build.gradle` |
| package | `io.micronaut.sql:micronaut-jooq`, `-jdbi`, `-mybatis` | `DSLContext`, `Jdbi`, `SqlSessionFactory` beans | `settings.gradle` |
| package | `io.micronaut.sql:micronaut-vertx-pg-client`, `-vertx-mysql-client`, `-jasync-sql` | Reactive clients | `settings.gradle` |
| other | `datasources.<name>.*` config | `url`, `username`, `password`, `driver-class-name`, `dialect`, pool-specific props; name `default` is primary | `jdbc/.../BasicJdbcConfiguration.java:35` |
| other | `jpa.<name>.*`, `jpa.enabled` | Hibernate properties, `entity-scan` | `hibernate-jpa/.../JpaConfiguration.java:53` |
| other | `jooq.datasources.*`, `jooq.r2dbc-datasources.*` | jOOQ configuration | `jooq/.../JooqConfigurationProperties.java:26` |
| other | `vertx.pg.client.*`, `vertx.mysql.client.*`, `jasync.client.*` | Reactive client config | `*ClientSettings.java` |
| other | `oracle.ucp.*`, `ucp-manager.*` | Oracle UCP config | `jdbc-ucp/.../OracleUcpConfiguration.java:36` |
| other | Health indicators | contribute to the Management `/health` endpoint for Vert.x PG/MySQL and jasync clients | `*HealthIndicator.java` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-inject`, `micronaut-aop`, `micronaut-context` | DI and AOP runtime | `jdbc/build.gradle`, `hibernate-jpa/build.gradle` |
| package | `io.micronaut.validation:micronaut-validation` | Bean validation in Hibernate | `hibernate-jpa/build.gradle` |
| package | `io.micronaut.data:micronaut-data-tx` (+ `-hibernate`, `-jdbc`) | Optional transactions (`compileOnly`) | `jooq/build.gradle`, `jdbi/build.gradle` |
| package | `io.micronaut.micrometer:micronaut-micrometer-core` | Optional metrics | `jdbc-hikari/build.gradle` |
| package | `io.micronaut:micronaut-management` | Optional health | `vertx-pg-client/build.gradle` |
| package | `io.micronaut.spring:micronaut-spring` / `spring-jdbc` | Optional Spring transaction adapters | `jooq/build.gradle` |
| package | `com.zaxxer:HikariCP` | Hikari pool | `jdbc-hikari/build.gradle` |
| package | `org.hibernate.orm:hibernate-core` | JPA | `hibernate-jpa/build.gradle` |
| package | `org.jooq:jooq` | jOOQ | `jooq/build.gradle` |
| package | `org.jdbi:jdbi3-core` | JDBI | `jdbi/build.gradle` |
| package | `io.vertx:vertx-pg-client` | Vert.x PG client | `vertx-pg-client/build.gradle` |
| datastore | `datasources` | User databases reached via JDBC URL/driver (H2, MySQL, PostgreSQL, Oracle, SQL Server, MariaDB, etc.) | `jdbc/.../JdbcDatabaseManager.java:38` |

Other consumed libraries (DBCP, Tomcat JDBC, Oracle UCP, MyBatis, Vert.x MySQL client, jasync-sql) are declared in their module `build.gradle` / `gradle/libs.versions.toml`; exact coordinates were not verified.
