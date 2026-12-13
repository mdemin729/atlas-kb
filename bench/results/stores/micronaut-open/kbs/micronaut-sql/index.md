---
title: Micronaut SQL
summary: Micronaut library set that turns datasources.* and related properties into JDBC pools, Hibernate, jOOQ, JDBI, MyBatis and reactive SQL client beans.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
---

# Micronaut SQL

Micronaut SQL (`io.micronaut.sql`, version 7.2.1) is a multi-module Gradle project of integration libraries that give Micronaut applications SQL database access. Each module reads configuration (`datasources.<name>`, `jpa.<name>`, `jooq.datasources`, `vertx.pg.client`, ...) and registers named, lifecycle-managed beans for the underlying library.

It covers JDBC connection pools (HikariCP, DBCP, Tomcat JDBC, Oracle UCP, unpooled), Hibernate ORM and Hibernate Reactive, jOOQ, JDBI, MyBatis, and non-JDBC reactive clients (Vert.x PG/MySQL, jasync-sql). Transaction support plugs into Micronaut Data or Spring; metrics and health come from Micrometer and Micronaut Management when present.

Technologies: Java, Gradle with Micronaut build plugins, Micronaut DI/AOP (compile-time), GraalVM native image support, Testcontainers-based tests.

```mermaid
flowchart LR
    app["Micronaut app"] --> mods["Micronaut SQL modules"]
    mods --> pools["JDBC pools"]
    mods --> orm["Hibernate / jOOQ / JDBI / MyBatis"]
    mods --> rx["Vert.x and jasync clients"]
    pools --> db[("Databases")]
    orm --> pools
    rx --> db
```

## Pages

- [Architecture](architecture.md): module map, dependencies, design decisions, directory layout.
- [Interfaces](interfaces.md): published artifacts, configuration prefixes, consumed libraries and databases.
- [JDBC core and pools](components/jdbc-pools.md): `jdbc` contracts and Hikari/DBCP/Tomcat/UCP/unpooled factories.
- [Hibernate modules](components/hibernate.md): SessionFactory per datasource, transactional Session, reactive mode.
- [Query libraries](components/query-libraries.md): jOOQ, JDBI, MyBatis integration.
- [Reactive clients](components/reactive-clients.md): Vert.x PG/MySQL and jasync-sql with health indicators.
- [Runtime flows](flows.md): startup, credential refresh, shutdown ordering.
- [Development and CI](development.md): build, tests, workflows, releasing.
