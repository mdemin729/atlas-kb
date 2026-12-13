---
title: Glossary
summary: Micronaut and project-specific terms used in micronaut-sql - @EachProperty, @EachBean, data source name, CalculatedSettings, DataSourceResolver, UCP, Test Resources and more.
order: 100
sources:
  - jdbc/src/main/java/io/micronaut/jdbc/BasicJdbcConfiguration.java
  - jdbc/src/main/java/io/micronaut/jdbc/DataSourceResolver.java
  - jdbc-ucp/src/main/java/io/micronaut/configuration/jdbc/ucp/ConnectionPoolManagerListener.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/TransactionalSession.java
---

# Glossary

| Term | Meaning in this repository |
|---|---|
| **Data source name** | The `<name>` in `datasources.<name>`. It becomes the `@Named` qualifier of the `DataSource` and of every bean derived from it (`SessionFactory`, `DSLContext`, `Jdbi`, MyBatis beans). `default` is primary. |
| **`@EachProperty`** | Micronaut annotation creating one configuration bean per sub-key of a prefix (`datasources`, `jpa`, `jooq.datasources`). |
| **`@EachBean`** | Micronaut annotation creating one bean per existing bean of a type, inheriting its qualifier. Drives the fan-out from data sources to integrations. |
| **`@Context`** | Eagerly initialized bean; used for `DataSource` and `SessionFactory` so errors surface at startup. |
| **Configured vs. calculated value** | `BasicJdbcConfiguration.getConfiguredUrl()` returns what the user set; `getUrl()` returns the value after `CalculatedSettings` filled in defaults. |
| **`CalculatedSettings`** | Helper that derives driver, URL, credentials and validation query from `JdbcDatabaseManager`. |
| **Embedded database** | H2, Derby, HSQLDB or SQLite; if the driver is on the classpath and no URL is set, an in-memory URL named after the data source is used. |
| **`DataSourceResolver`** | Unwraps proxy/instrumentation layers around a `DataSource`; `CompositeDataSourceResolver` chains all of them. |
| **Pool metadata** | `DataSourcePoolMetadata` beans exposing active/idle/max connections for metrics (Tomcat, DBCP, UCP). |
| **Credential rotation** | Updating `datasources.<name>.username/password` at runtime via a `RefreshEvent`, handled by `BaseDatasourceFactory`. |
| **UCP** | Oracle Universal Connection Pool (`com.oracle.database.jdbc:ucp17`), managed by `UniversalConnectionPoolManager`. |
| **UCP-45350** | UCP error raised when a pool already exists/started; avoided by `ConnectionPoolManagerListener` calling `startPool()` (7.2.1). |
| **`v$session.program`** | Oracle session attribute; set from `micronaut.application.name` by `OracleSessionProgramHelper`. |
| **`TransactionalSession`** | Injectable Hibernate `Session` proxy that always delegates to `SessionFactory.getCurrentSession()`. |
| **Compile-time Hibernate proxies** | Micronaut AOP-generated entity proxies (`@GenerateProxy`) replacing Hibernate's runtime bytecode proxies, mainly for GraalVM native images. |
| **`SettingsSupplier`** | Bean contributing a map of Hibernate settings for a `JpaConfiguration`. |
| **Hibernate Reactive** | Non-blocking Hibernate variant running on a Vert.x SQL client `Pool`; enabled with `jpa.<name>.reactive: true`. |
| **Vert.x `Pool`** | `io.vertx.sqlclient.Pool`, the reactive connection pool created by `vertx-pg-client` / `vertx-mysql-client`. |
| **jasync-sql** | Kotlin/Netty asynchronous PostgreSQL/MySQL driver wrapped by `jasync-sql`. |
| **Test Resources** | Micronaut Test Resources: starts Testcontainers databases for the `tests/*` applications on demand. |
| **BOM** | `micronaut-sql-bom`, the Maven bill of materials pinning all module versions. |
