---
title: Configuration reference
summary: All configuration prefixes read by micronaut-sql (datasources.*, jpa.*, jooq.*, ucp-manager.*, oracle.ucp.*, vertx.pg.client.*, vertx.mysql.client.*, jasync.client.*, metrics and health toggles) with the class that binds each.
order: 80
sources:
  - jdbc/src/main/java/io/micronaut/jdbc/BasicJdbcConfiguration.java
  - jdbc/src/main/java/io/micronaut/jdbc/JdbcDataSourceEnabled.java
  - jdbc/src/main/java/io/micronaut/jdbc/OracleSessionProgramHelper.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/JpaConfiguration.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/package-info.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/metrics/HibernateMetricsBinder.java
  - jooq/src/main/java/io/micronaut/configuration/jooq/JooqConfigurationProperties.java
  - jooq/src/main/java/io/micronaut/configuration/jooq/R2dbcJooqConfigurationProperties.java
  - jdbc-ucp/src/main/java/io/micronaut/configuration/jdbc/ucp/UniversalConnectionPoolManagerConfiguration.java
  - jdbc-ucp/src/main/java/io/micronaut/configuration/jdbc/ucp/OracleUcpConfiguration.java
  - vertx-pg-client/src/main/java/io/micronaut/configuration/vertx/pg/client/PgClientSettings.java
  - vertx-mysql-client/src/main/java/io/micronaut/configuration/vertx/mysql/client/MySQLClientSettings.java
  - jasync-sql/src/main/java/io/micronaut/configuration/jasync/JasyncClientSettings.java
---

# Configuration reference

micronaut-sql reads only Micronaut application configuration (YAML/properties/environment). It defines no environment variables of its own. Names below are as they appear in code; Micronaut's relaxed binding maps camelCase setters to kebab-case keys.

## JDBC data sources (`datasources.<name>.*`)

Bound by each pool module's `DatasourceConfiguration` (`@EachProperty(value = "datasources", primary = "default")`). `default` is the primary bean.

| Key | Meaning | Evidence |
|---|---|---|
| `url`, `driver-class-name`, `username`, `password` | Connection settings; computed when absent ([JDBC core](components/jdbc-core-and-pools.md#default-calculation-calculatedsettings)) | `BasicJdbcConfiguration`, `CalculatedSettings` |
| `validation-query` | Overrides the per-database query | `CalculatedSettings.getValidationQuery` |
| `data-source-properties.*` | Driver connection properties (also used for Oracle JDBC extension providers) | `BasicJdbcConfiguration.setDataSourceProperties`, `src/main/docs/guide/jdbc/oracle-jdbc-driver-extensions.adoc` |
| `enabled` | `false` disables the data source bean | `JdbcDataSourceEnabled` |
| `dialect` | Read to detect Oracle for the session-program feature; also used by Micronaut Data | `jdbc-hikari/.../DatasourceFactory.java:76` |
| `oracle.session.enabled` | `false` stops setting `v$session.program` | `OracleSessionProgramHelper` |
| any pool-native property | Hikari `HikariConfig`, Tomcat `PoolProperties`, DBCP `BasicDataSource`, UCP `PoolDataSourceImpl` setters | pool `DatasourceConfiguration` classes |

Related: `micronaut.application.name` is used as the Oracle `v$session.program`; `micronaut.metrics.binders.jdbc.enabled` (default `true`) controls Hikari Micrometer wiring.

## Oracle UCP

| Key | Default | Evidence |
|---|---|---|
| `ucp-manager.enabled` | `true` | `UniversalConnectionPoolManagerConfiguration`, `ConnectionPoolManagerListener` |
| `ucp-manager.jmx.enabled` | `false` | `UniversalConnectionPoolManagerConfiguration.JMXBeanConfiguration` |
| `oracle.ucp.destroy-on-reload` | unset → system property not touched | `OracleUcpConfiguration`, `OracleUcpConfigurator` |
| `oracle.ucp.create-connection-in-borrow-thread` | unset | same |

## Hibernate (`jpa.<name>.*`)

| Key | Meaning |
|---|---|
| `jpa.enabled` | `false` disables the whole hibernate-jpa package (`package-info.java`) |
| `jpa.<name>.enabled` | `false` disables the SessionFactory for that data source |
| `jpa.<name>.properties.*` | Passed verbatim to Hibernate (e.g. `hibernate.hbm2ddl.auto`) |
| `jpa.<name>.entity-scan.packages`, `jpa.<name>.entity-scan.enabled`, `jpa.<name>.packages-to-scan` | Entity discovery |
| `jpa.<name>.mapping-resources` | XML mapping files |
| `jpa.<name>.compile-time-hibernate-proxies` | Use Micronaut-generated proxies |
| `jpa.<name>.reactive` | Build a Hibernate Reactive registry (needs `hibernate-reactive`) |
| `micronaut.metrics.binders.hibernate.enabled`, `micronaut.metrics.binders.hibernate.tags.*` | Hibernate Micrometer metrics |

## jOOQ

| Key | Meaning |
|---|---|
| `jooq.datasources.<name>.sql-dialect` | Explicit dialect; otherwise detected from a live connection |
| `jooq.datasources.<name>.json-converter-enabled` | Use Micronaut `JsonMapper` for JSON/JSONB |
| `jooq.r2dbc-datasources.<name>.sql-dialect`, `.json-converter-enabled` | Same for R2DBC connection factories |

## Reactive clients

| Prefix | Notable keys | Binding class |
|---|---|---|
| `vertx.pg.client` | `uri`, `host`, `port`, `database`, `user`, `password`, `ssl-mode`, `max-size`, `pem-trust-options.cert-paths` | `PgClientConfiguration`, `PgPemTrustOptionsConfiguration` |
| `vertx.mysql.client` | `uri`, `host`, `port`, `database`, `user`, `password`, `max-size` | `MySQLClientConfiguration` |
| `jasync.client` | jasync `ConnectionPoolConfigurationBuilder` properties (`host`, `port`, `database`, `username`, `password`, `max-active-connections`, ...), `ssl.mode`, `ssl.root-cert`, `ssl.client-cert`, `ssl.client-private-key` | `JasyncPoolConfiguration` |

The exact option names under the Vert.x and jasync prefixes come from the third-party builder classes (`PgConnectOptions`, `PoolOptions`, `NetClientOptions`, `ConnectionPoolConfigurationBuilder`); the ones listed are illustrative and not exhaustive.

## Health toggles

`endpoints.health.vertx.pg.client.enabled`, `endpoints.health.vertx.mysql.client.enabled`, `endpoints.health.jasync.enabled` — see [Reactive clients](components/reactive-clients.md#health-indicators).

## Secrets

Database passwords are ordinary configuration values (`datasources.<name>.password`, `vertx.pg.client.password`, `jasync.client.password`). The library does not fetch secrets itself; rotation is handled through `RefreshEvent` ([Flows](flows.md#runtime-credential-rotation)).
