---
title: JDBC core and connection pool modules
summary: How the jdbc module and the Hikari, DBCP, Tomcat, UCP and unpooled modules create named DataSource beans from datasources.* properties, refresh credentials and close pools.
order: 20
sources:
  - jdbc/src/main/java/io/micronaut/jdbc/BaseDatasourceFactory.java
  - jdbc/src/main/java/io/micronaut/jdbc/BasicJdbcConfiguration.java
  - jdbc/src/main/java/io/micronaut/jdbc/JdbcDatabaseManager.java
  - jdbc-hikari/src/main/java/io/micronaut/configuration/jdbc/hikari/DatasourceFactory.java
  - jdbc-ucp/src/main/java/io/micronaut/configuration/jdbc/ucp/OracleUcpConfiguration.java
---

# JDBC core and connection pool modules

## `jdbc` module

Package `io.micronaut.jdbc`. Public pieces:

| Type | Role |
|---|---|
| `BasicJdbcConfiguration` | Interface for per-datasource config. `PREFIX = "datasources"`; getters distinguish *configured* values (`getConfiguredUrl`) from *calculated* ones (`getUrl`) |
| `CalculatedSettings` | Derives URL, driver class and credentials for embedded databases when not configured |
| `JdbcDatabaseManager` | Static registry of known drivers (H2, Derby, HSQLDB, SQLite as embedded; MySQL, Oracle, PostgreSQL, SQL Server, MariaDB, DB2, etc.) keyed by the `jdbc:<prefix>:` URL part; supplies validation queries and in-memory URL templates (`JdbcDatabaseManager.java:38`) |
| `DataSourceResolver`, `CompositeDataSourceResolver` | SPI to wrap/resolve a `DataSource` |
| `JdbcDataSourceEnabled` | `@Requires` condition used by every pool factory |
| `OracleSessionProgramHelper` | Sets Oracle `v$session.program` data-source property when the URL is `jdbc:oracle`; failures are logged at debug and ignored |
| `metadata.DataSourcePoolMetadata(Provider)` | Pool-size metadata SPI, implemented per pool (e.g. `DbcpDataSourcePoolMetadata`, `TomcatDataSourcePoolMetadata`, `OracleUcpDataSourcePoolMetadata`) |
| `BaseDatasourceFactory` (`@Internal`) | Listens to `RefreshEvent` for prefix `datasources`; detects `datasources.<name>.username`/`.password` changes and calls abstract `dataSourceCredentialsChanged` |

## Pool modules

Each pool module has the same shape: a `DatasourceConfiguration` (`@EachProperty(BasicJdbcConfiguration.PREFIX, primary = "default")`) extending the pool's own config class, and a `DatasourceFactory` (`@Factory`) with an `@EachBean(DatasourceConfiguration.class)` method returning `DataSource`.

| Module | Pool | Extra |
|---|---|---|
| `jdbc-hikari` | HikariCP (`HikariUrlDataSource`) | Wires a `MeterRegistry` if present and `micronaut.metrics.binders.jdbc.enabled` is not false; on credential refresh calls `softEvictConnections()` |
| `jdbc-dbcp` | Apache Commons DBCP | pool metadata provider |
| `jdbc-tomcat` | Tomcat JDBC pool | pool metadata provider |
| `jdbc-unpooled` | `DriverManagerDataSource` (no pooling) | |
| `jdbc-ucp` | Oracle Universal Connection Pool | `OracleUcpConfiguration` (`oracle.ucp`), `UniversalConnectionPoolManagerConfiguration` (`ucp-manager`, with `jmx` sub-config), manager bean enabled unless `ucp-manager.enabled=false` |
| `jdbc-sqlite` | `SqliteConnectionCapabilities` | purpose beyond name not determined |

## Non-obvious behaviour

- **Pool shutdown ordering.** `DatasourceFactory` (Hikari) implements `BeanDestroyedEventListener<DataSource>`: each pool is closed when its bean is destroyed (after dependents), and `@PreDestroy close()` closes any remaining ones. Commits `6da02f95` and `4872065b` (UCP-45350 at startup when Liquibase/Flyway takes a connection first) concern this area.
- **Credential rotation.** Refreshing `datasources.<name>.password` (e.g. through a config source plus `RefreshEvent`) updates the live pool without restart; implemented per pool in `dataSourceCredentialsChanged`.
- The `@Context` annotation on the Hikari `dataSource` method makes pools eager at startup.
