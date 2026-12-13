---
title: Reactive SQL client modules (Vert.x PG/MySQL, jasync)
summary: The vertx-pg-client, vertx-mysql-client and jasync-sql modules, their configuration prefixes, activation conditions and health indicators.
order: 50
sources:
  - vertx-pg-client/build.gradle
  - vertx-pg-client/src/main/java/io/micronaut/configuration/vertx/pg/client/PgClientSettings.java
  - vertx-mysql-client/src/main/java/io/micronaut/configuration/vertx/mysql/client/MySQLClientSettings.java
  - jasync-sql/src/main/java/io/micronaut/configuration/jasync/JasyncClientSettings.java
---

# Reactive SQL client modules

These modules do not use JDBC or `datasources.*`; each has its own property prefix and a `@Requires`-style marker annotation that activates the beans only when the prefix is configured.

| Module | Prefix | Activation | Beans / classes | Health |
|---|---|---|---|---|
| `vertx-pg-client` | `vertx.pg.client` | `@RequiresVertxPgClient` | `PgClientFactory`, `PgClientRxJava3Factory` (RxJava3 variant, `compileOnly`), `PgDriverFactory`, `PgConnectOptionsResolver`, `PgClientConfiguration`, `PgPemTrustOptionsConfiguration` (`vertx.pg.client.pem-trust-options`) | `PgHealthIndicator`, property `endpoints.health.vertx.pg.client.enabled` |
| `vertx-mysql-client` | `vertx.mysql.client` | `@RequiresVertxMySQLClient` | `MySQLClientFactory`, `MySQLDriverFactory`, `MySQLClientConfiguration` | `MySQLHealthIndicator`, `endpoints.health.vertx.mysql.client.enabled` |
| `jasync-sql` | `jasync.client` | `@RequiresJasyncClient` | `JasyncPostgreSQLClientFactory` (needs `PostgreSQLConnectionBuilder`), `JasyncMySQLClientFactory` (needs `MySQLConnectionBuilder`), `JasyncPoolConfiguration` (+ `ssl` sub-config) | `JasyncHealthIndicator`, `endpoints.health.jasync.enabled` |

Health indicators require a `HealthEndpoint` bean, so `micronaut-management` is `compileOnly` and the indicators exist only when the app includes it. `vertx-pg-client` uses `micronaut-reactor` internally and `ongres scram-client` at runtime for SCRAM auth (`vertx-pg-client/build.gradle`). `tests/vertx-pg-client-native` checks GraalVM native behaviour.

These clients are also what `hibernate-reactive` can use as an external pool (see [Hibernate](hibernate.md)).
