---
title: JDBC core and connection pools
summary: The jdbc module's shared contracts (CalculatedSettings, JdbcDatabaseManager, DataSourceResolver, credential refresh) and how the Hikari, Tomcat, DBCP, UCP, unpooled and SQLite modules build DataSource beans.
order: 30
sources:
  - jdbc/src/main/java/io/micronaut/jdbc/BasicJdbcConfiguration.java
  - jdbc/src/main/java/io/micronaut/jdbc/CalculatedSettings.java
  - jdbc/src/main/java/io/micronaut/jdbc/JdbcDatabaseManager.java
  - jdbc/src/main/java/io/micronaut/jdbc/BaseDatasourceFactory.java
  - jdbc/src/main/java/io/micronaut/jdbc/JdbcDataSourceEnabled.java
  - jdbc/src/main/java/io/micronaut/jdbc/DataSourceResolver.java
  - jdbc/src/main/java/io/micronaut/jdbc/CompositeDataSourceResolver.java
  - jdbc/src/main/java/io/micronaut/jdbc/OracleSessionProgramHelper.java
  - jdbc/src/main/java/io/micronaut/jdbc/metadata/DataSourcePoolMetadata.java
  - jdbc-hikari/src/main/java/io/micronaut/configuration/jdbc/hikari/DatasourceFactory.java
  - jdbc-hikari/src/main/java/io/micronaut/configuration/jdbc/hikari/DatasourceConfiguration.java
  - jdbc-tomcat/src/main/java/io/micronaut/configuration/jdbc/tomcat/DatasourceFactory.java
  - jdbc-dbcp/src/main/java/io/micronaut/configuration/jdbc/dbcp/DatasourceFactory.java
  - jdbc-dbcp/src/main/java/io/micronaut/configuration/jdbc/dbcp/DatasourceConfiguration.java
  - jdbc-ucp/src/main/java/io/micronaut/configuration/jdbc/ucp/DatasourceFactory.java
  - jdbc-ucp/src/main/java/io/micronaut/configuration/jdbc/ucp/DatasourceConfiguration.java
  - jdbc-ucp/src/main/java/io/micronaut/configuration/jdbc/ucp/ConnectionPoolManagerListener.java
  - jdbc-ucp/src/main/java/io/micronaut/configuration/jdbc/ucp/OracleUcpConfigurator.java
  - jdbc-unpooled/src/main/java/io/micronaut/configuration/jdbc/unpooled/DatasourceFactory.java
  - jdbc-sqlite/src/main/java/io/micronaut/sql/sqlite/SqliteConnectionCapabilities.java
---

# JDBC core and connection pools

## Responsibility

The `jdbc` module (`io.micronaut.jdbc`, artifact `micronaut-jdbc`) defines the contracts every JDBC pool module implements. It creates no `DataSource` itself; it only depends on `micronaut-inject` and `micronaut-context` (`jdbc/build.gradle`). The pool modules each turn the `datasources.<name>` configuration tree into a `javax.sql.DataSource` bean named `<name>`.

## Public surface of `jdbc`

| Type | Purpose |
|---|---|
| `BasicJdbcConfiguration` (`jdbc/src/main/java/io/micronaut/jdbc/BasicJdbcConfiguration.java`) | Interface every pool `DatasourceConfiguration` implements. `PREFIX = "datasources"`. Distinguishes *configured* values (`getConfiguredUrl()`) from *effective* values (`getUrl()`). |
| `CalculatedSettings` | Computes effective driver, URL, username, password and validation query when not configured. |
| `JdbcDatabaseManager` | Static table of known drivers, URL prefixes, validation queries and embedded-DB default URLs. |
| `JdbcDataSourceEnabled` | `Condition` that disables a data source when `datasources.<name>.enabled=false`. |
| `DataSourceResolver` / `CompositeDataSourceResolver` | Unwrap proxied data sources; the composite is `@Singleton @Primary` and loops over all resolvers until a fixpoint. |
| `BaseDatasourceFactory` (`@Internal`) | Base of pool factories; listens for `RefreshEvent` and propagates rotated credentials. |
| `OracleSessionProgramHelper` (`@Internal`) | Sets the Oracle `v$session.program` connection property from `micronaut.application.name`. |
| `metadata.DataSourcePoolMetadata`, `AbstractDataSourcePoolMetadata`, `DataSourcePoolMetadataProvider` | Pool statistics (idle, active, max, min, usage) consumed by metrics binders outside this repository. |

### Default calculation (`CalculatedSettings`)

| Setting | Resolution order |
|---|---|
| Driver class | Configured value (must be on classpath, else `ConfigurationException`) → driver matched from the URL prefix (`jdbc:<prefix>:`) → first embedded driver on the classpath → `ConfigurationException` "No driver class name specified" |
| URL | Configured value → embedded database default URL with the data source name substituted (e.g. `jdbc:h2:mem:%s;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE`) → `ConfigurationException` |
| Username / password | Configured value → embedded DB defaults (`sa` / empty for H2-style DBs; `null` for SQLite) |
| Validation query | Configured value → per-database query from `JdbcDatabaseManager` (`SELECT 1`, `SELECT 1 FROM DUAL` for Oracle, ...) |

Embedded drivers checked, in order: H2, Derby, HSQLDB, SQLite (`JdbcDatabaseManager.java:38-43`). Non-embedded known drivers: MySQL, Oracle, PostgreSQL, SQL Server, MariaDB, Google App Engine, jTDS, Firebird, DB2, AS400, Teradata, Informix. `findDatabase` throws `IllegalArgumentException` if a URL does not start with `jdbc`.

### Runtime credential rotation

`BaseDatasourceFactory` is a `RefreshEventListener` observing the `datasources` prefix. For each changed key matching `datasources.(.*).username` or `datasources.(.*).password` it reads the **new** value from the `ApplicationContext` (the event carries old values), groups changes per data source and calls `dataSourceCredentialsChanged(name, credentials)`. An empty new username raises `IllegalStateException`. Each pool reacts differently:

| Pool | Reaction |
|---|---|
| Hikari | Sets username/password on the data source and its `HikariConfigMXBean`, then `softEvictConnections()` |
| Tomcat | Sets credentials, then `testIdle()` |
| DBCP | Sets credentials on `BasicDataSource`, then `restart()` |
| UCP | `PoolDataSource.reconfigureDataSource(Properties{user,password})` |
| Unpooled | Sets credentials on `DriverManagerDataSource` (next connection uses them) |

The user guide (`src/main/docs/guide/jdbc/jdbc-runtime-password-update.adoc`) lists Hikari, Tomcat and UCP as supported; the DBCP and unpooled implementations also exist in code.

### Oracle session program

Hikari, Tomcat and unpooled factories call `OracleSessionProgramHelper.apply(...)` when building a data source (DBCP and UCP apply it inside their configuration classes). If the dialect (`datasources.<name>.dialect`) is `oracle` or the URL starts with `jdbc:oracle`, `datasources.<name>.oracle.session.enabled` is not `false`, `v$session.program` is not already set, and `micronaut.application.name` is non-empty, the application name is added as connection property `v$session.program`. Failures are logged at debug and ignored.

## Pool modules

All pool modules follow the same pattern: a `DatasourceConfiguration` annotated `@EachProperty(value = "datasources", primary = "default")` and a `DatasourceFactory extends BaseDatasourceFactory`.

| Module | Configuration class extends | DataSource produced | Metadata bean | Close behaviour |
|---|---|---|---|---|
| `jdbc-hikari` | `com.zaxxer.hikari.HikariConfig` | `HikariUrlDataSource` (`@Context @EachBean(DatasourceConfiguration)`) | — (Hikari reports to Micrometer directly) | `onDestroyed` + `@PreDestroy close()` |
| `jdbc-tomcat` | `org.apache.tomcat.jdbc.pool.PoolProperties` | `org.apache.tomcat.jdbc.pool.DataSource` | `TomcatDataSourcePoolMetadata` per `DataSource` | `onDestroyed` + `close()` |
| `jdbc-dbcp` | `org.apache.commons.dbcp2.BasicDataSource` | The configuration bean **is** the `DataSource` (`@Context @EachProperty`) | `DbcpDataSourcePoolMetadata` per `DataSource` | Not handled by the factory |
| `jdbc-ucp` | none (wraps `PoolDataSourceImpl` via `@ConfigurationBuilder`) | `oracle.ucp.jdbc.PoolDataSource` | `OracleUcpDataSourcePoolMetadata` | Destroys pool through `UniversalConnectionPoolManager` |
| `jdbc-unpooled` | none | `DriverManagerDataSource` (opens a new connection per call) | — | none needed |

### Hikari specifics

`DatasourceConfiguration.postConstruct()` copies calculated values into Hikari's fields because Hikari validates fields rather than calling getters. If a `MeterRegistry` bean exists and `micronaut.metrics.binders.jdbc.enabled` is not `false`, the registry is set on the pool (`DatasourceFactory.addMeterRegistry`); a missing Micrometer class is tolerated via `NoClassDefFoundError`.

### UCP specifics

- `DatasourceConfiguration` exposes all `PoolDataSourceImpl` properties except `connectionFactoryProperties`, `URL`, `username`, `password`, and uses the data source name as UCP connection pool name.
- `UniversalConnectionPoolManagerFactory` creates the UCP manager unless `ucp-manager.enabled=false`; `ucp-manager.jmx.enabled` turns on JMX management.
- `ConnectionPoolManagerListener` (a `BeanCreatedEventListener<DataSource>`, lowest precedence) starts each pool after creation. For `PoolDataSourceImpl` it calls `startPool()`, which is idempotent under the data source's own lock — this is the fix for UCP-45350 when Liquibase or Flyway borrowed a connection first (`ConnectionPoolManagerListener.java:109-126`). Other `PoolDataSource` implementations go through `createConnectionPool` + `startConnectionPool`.
- `OracleUcpConfigurator` copies `oracle.ucp.destroy-on-reload` / `oracle.ucp.create-connection-in-borrow-thread` into the system properties `oracle.ucp.destroyOnReload` / `oracle.ucp.createConnectionInBorrowThread` unless already set.
- The module brings `com.oracle.database.jdbc:ucp17` and `ojdbc17` as `api` dependencies (`jdbc-ucp/build.gradle`).

### SQLite (`jdbc-sqlite`)

Not a pool. It adds `org.xerial:sqlite-jdbc` as an `api` dependency and registers `SqliteConnectionCapabilities` via `META-INF/services/io.micronaut.data.connection.ConnectionCapabilities`. The capability check reports `READ_ONLY` as unsupported when `DatabaseMetaData.getDatabaseProductName()` is `SQLite`, so Micronaut Data does not call `setReadOnly` on SQLite connections. Combine it with a pool module (tests: `tests/jdbc-hikari-tests/jdbc-hikari-sqlite`, `tests/jdbc-ucp-tests/jdbc-ucp-sqlite`).

## Non-obvious behaviour

- `JdbcDataSourceEnabled` treats an unqualified bean as `default`, so `datasources.default.enabled=false` disables the primary data source.
- DBCP's `DatasourceConfiguration` is itself the `DataSource`; it does not carry the `JdbcDataSourceEnabled` condition in the code read here.
- JDBC health checks are not implemented in this repository; the guide points to `JdbcIndicator` in Micronaut management (`src/main/docs/guide/jdbc/jdbc-healthchecks.adoc`).
- Transaction management for plain JDBC comes from `micronaut-data-tx-jdbc`, not from this repository (`src/main/docs/guide/jdbc/jdbc-transactions.adoc`).
