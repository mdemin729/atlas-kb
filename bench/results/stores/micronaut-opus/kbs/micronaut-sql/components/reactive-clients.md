---
title: Reactive SQL clients (Vert.x Pg, Vert.x MySQL, jasync-sql)
summary: How vertx-pg-client, vertx-mysql-client and jasync-sql create a single non-JDBC reactive connection pool from vertx.pg.client.*, vertx.mysql.client.* or jasync.client.* and expose a health indicator.
order: 60
sources:
  - vertx-pg-client/build.gradle
  - vertx-pg-client/src/main/java/io/micronaut/configuration/vertx/pg/client/PgClientFactory.java
  - vertx-pg-client/src/main/java/io/micronaut/configuration/vertx/pg/client/PgDriverFactory.java
  - vertx-pg-client/src/main/java/io/micronaut/configuration/vertx/pg/client/PgClientConfiguration.java
  - vertx-pg-client/src/main/java/io/micronaut/configuration/vertx/pg/client/PgConnectOptionsResolver.java
  - vertx-pg-client/src/main/java/io/micronaut/configuration/vertx/pg/client/PgPemTrustOptionsConfiguration.java
  - vertx-pg-client/src/main/java/io/micronaut/configuration/vertx/pg/client/PgClientRxJava3Factory.java
  - vertx-pg-client/src/main/java/io/micronaut/configuration/vertx/pg/client/health/PgHealthIndicator.java
  - vertx-mysql-client/src/main/java/io/micronaut/configuration/vertx/mysql/client/MySQLClientFactory.java
  - vertx-mysql-client/src/main/java/io/micronaut/configuration/vertx/mysql/client/MySQLDriverFactory.java
  - vertx-mysql-client/src/main/java/io/micronaut/configuration/vertx/mysql/client/health/MySQLHealthIndicator.java
  - jasync-sql/build.gradle
  - jasync-sql/src/main/java/io/micronaut/configuration/jasync/JasyncPoolConfiguration.java
  - jasync-sql/src/main/java/io/micronaut/configuration/jasync/JasyncPostgreSQLClientFactory.java
  - jasync-sql/src/main/java/io/micronaut/configuration/jasync/health/JasyncHealthIndicator.java
---

# Reactive SQL clients (Vert.x Pg, Vert.x MySQL, jasync-sql)

These modules do **not** use JDBC or the `datasources.*` tree. Each creates one singleton client pool that speaks the database wire protocol asynchronously. Unlike the JDBC modules there is no per-name fan-out: one configuration block, one pool.

| Module | Artifact | Config prefix | Bean | Health indicator name |
|---|---|---|---|---|
| `vertx-pg-client` | `micronaut-vertx-pg-client` | `vertx.pg.client` | `io.vertx.sqlclient.Pool` (+ optional `io.vertx.rxjava3.sqlclient.Pool`) | `vertx-pg-client` |
| `vertx-mysql-client` | `micronaut-vertx-mysql-client` | `vertx.mysql.client` | `io.vertx.sqlclient.Pool` | `vertx-mysql-client` |
| `jasync-sql` | `micronaut-jasync-sql` | `jasync.client` | `com.github.jasync.sql.db.Connection` (a `ConnectionPool`) | `postgres-reactive` |

Each package is gated by a meta-annotation (`RequiresVertxPgClient`, `RequiresVertxMySQLClient`, `RequiresJasyncClient`) that requires the configuration prefix to be present and the client classes to be on the classpath — merely adding the dependency without configuration creates nothing.

## Vert.x PostgreSQL client

`PgClientConfiguration` (`@ConfigurationProperties("vertx.pg.client")`) binds three Vert.x option objects via `@ConfigurationBuilder` — `PgConnectOptions` (`host`, `port`, `database`, `user`, `password`, `ssl-mode`, ...), `PoolOptions` (`max-size`, ...) and `NetClientOptions` — plus an optional `uri`.

`PgConnectOptionsResolver.resolve(...)`:

1. If `uri` is set, parse it with `PgDriver.INSTANCE.parseConnectionUri`, then re-apply a non-default configured `ssl-mode` and hostname verification algorithm (which URIs cannot express).
2. Otherwise copy the bound `PgConnectOptions`.
3. If `vertx.pg.client.pem-trust-options.cert-paths` is non-empty and no trust options are set yet, attach `PemTrustOptions` with those certificate files (`PgPemTrustOptionsConfiguration`, since 7.0.0).

Two factories create a `Pool` from the resolved options with `PgDriver.INSTANCE.createPool(...)`, closed via `@Bean(preDestroy = "close")`:

- `PgDriverFactory.build()` (package-private, unconditional) passes the injected `Vertx` (may be `null`).
- `PgClientFactory.client()` (public, `@Requires(missingBeans = Pool.class)`) uses the injected `Vertx` or creates `Vertx.vertx()`.

Which one wins at runtime is decided by Micronaut's bean resolution and was not determined from the source alone; both produce an equivalent pool.

`PgClientRxJava3Factory` wraps the pool as `io.vertx.rxjava3.sqlclient.Pool` when `vertx-rx-java3` is on the classpath. `com.ongres.scram:scram-client` is a runtime dependency for SCRAM authentication.

## Vert.x MySQL client

Same structure with `MySQLClientConfiguration` (`vertx.mysql.client`: `MySQLConnectOptions`, `PoolOptions`, `NetClientOptions`, `uri`), `MySQLDriverFactory` and `MySQLClientFactory`. There is no PEM trust or RxJava3 support in this module.

## jasync-sql

`JasyncPoolConfiguration` (`jasync.client`) binds a jasync `ConnectionPoolConfigurationBuilder`. Optional `jasync.client.ssl.{mode,root-cert,client-cert,client-private-key}` build an `SSLConfiguration` (mode defaults to `Disable`). All `QueryInterceptor` beans are installed as interceptors.

- `JasyncPostgreSQLClientFactory` (requires `jasync-postgresql`) and `JasyncMySQLClientFactory` (requires `jasync-mysql`) each expose a singleton `Connection`. The Postgres factory re-creates the pool if the cached one is disconnected and disconnects it on `@PreDestroy`.
- Both jasync drivers are `compileOnly`; the application chooses which to add.

## Health indicators

All three run `SELECT version();` and report `UP` with a `version` detail or `DOWN` with the exception. They require a `HealthEndpoint` bean (Micronaut management) and can be disabled with:

| Property | Indicator |
|---|---|
| `endpoints.health.vertx.pg.client.enabled=false` | `PgHealthIndicator` |
| `endpoints.health.vertx.mysql.client.enabled=false` | `MySQLHealthIndicator` |
| `endpoints.health.jasync.enabled=false` | `JasyncHealthIndicator` |

(`HealthEndpoint.PREFIX` is `endpoints.health` in Micronaut management.)

## Relationship with Hibernate Reactive

A Vert.x `Pool` bean from these modules is picked up by `ExternalVertxSqlClientPoolSettingSupplier` in `hibernate-reactive`, so Hibernate Reactive shares the application's pool instead of creating its own. See [Hibernate](hibernate.md#hibernate-reactive).
