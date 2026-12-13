---
title: Interfaces
summary: Everything crossing the micronaut-sql boundary - the io.micronaut.sql Maven artifacts and injectable beans it provides, and the Micronaut, ORM, pool, driver and client libraries plus databases it consumes.
order: 20
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - sql-bom/build.gradle
  - jdbc/build.gradle
  - jdbc-hikari/build.gradle
  - jdbc-tomcat/build.gradle
  - jdbc-dbcp/build.gradle
  - jdbc-ucp/build.gradle
  - jdbc-unpooled/build.gradle
  - jdbc-sqlite/build.gradle.kts
  - hibernate-jpa/build.gradle
  - hibernate-reactive/build.gradle
  - jooq/build.gradle
  - jdbi/build.gradle
  - mybatis/build.gradle.kts
  - vertx-pg-client/build.gradle
  - vertx-mysql-client/build.gradle
  - jasync-sql/build.gradle
provides:
  - kind: package
    name: "io.micronaut.sql:micronaut-sql-bom"
    note: BOM aligning all micronaut-sql modules
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc"
    note: Shared JDBC contracts (BasicJdbcConfiguration, DataSourceResolver, pool metadata)
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc-hikari"
    note: HikariCP DataSource per datasources.<name>
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc-tomcat"
    note: Tomcat JDBC pool DataSource per datasources.<name>
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc-dbcp"
    note: Commons DBCP2 DataSource per datasources.<name>
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc-ucp"
    note: Oracle UCP DataSource per datasources.<name>
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc-unpooled"
    note: DriverManager-based DataSource without pooling
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc-sqlite"
    note: SQLite driver and Micronaut Data ConnectionCapabilities
  - kind: package
    name: "io.micronaut.sql:micronaut-hibernate-jpa"
    note: Hibernate ORM SessionFactory per DataSource
  - kind: package
    name: "io.micronaut.sql:micronaut-hibernate-reactive"
    note: Hibernate Reactive integration using a Vert.x Pool
  - kind: package
    name: "io.micronaut.sql:micronaut-jooq"
    note: jOOQ Configuration and DSLContext per DataSource or R2DBC ConnectionFactory
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbi"
    note: Jdbi instance per DataSource
  - kind: package
    name: "io.micronaut.sql:micronaut-mybatis"
    note: MyBatis Configuration, SqlSessionFactory, SqlSessionManager per DataSource
  - kind: package
    name: "io.micronaut.sql:micronaut-vertx-pg-client"
    note: Vert.x reactive PostgreSQL Pool and health indicator
  - kind: package
    name: "io.micronaut.sql:micronaut-vertx-mysql-client"
    note: Vert.x reactive MySQL Pool and health indicator
  - kind: package
    name: "io.micronaut.sql:micronaut-jasync-sql"
    note: jasync-sql PostgreSQL/MySQL connection pool and health indicator
consumes:
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-context"
  - kind: package
    name: "io.micronaut:micronaut-aop"
  - kind: package
    name: "io.micronaut:micronaut-runtime"
  - kind: package
    name: "io.micronaut:micronaut-management"
    note: Optional, health indicators
  - kind: package
    name: "io.micronaut.validation:micronaut-validation"
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
  - kind: package
    name: "io.projectreactor:reactor-core"
  - kind: package
    name: "io.micronaut.data:micronaut-data-connection-jdbc"
  - kind: package
    name: "io.micronaut.data:micronaut-data-tx"
    note: Optional, jOOQ and Jdbi transaction bridges
  - kind: package
    name: "io.micronaut.data:micronaut-data-tx-jdbc"
    note: Optional, DataSourceTransactionManager bridges
  - kind: package
    name: "io.micronaut.data:micronaut-data-tx-hibernate"
    note: Optional at compile time, required by users for Hibernate transactions
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-core"
    note: Optional, Hikari and Hibernate metrics
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-caffeine"
  - kind: package
    name: "io.micronaut:micronaut-json-core"
    note: Optional, jOOQ JSON converter
  - kind: package
    name: "org.springframework:spring-jdbc"
    note: Optional, Spring transaction and exception translation bridges
  - kind: package
    name: "org.hibernate.orm:hibernate-core"
  - kind: package
    name: "org.hibernate.orm:hibernate-micrometer"
    note: Optional
  - kind: package
    name: "org.hibernate.orm:hibernate-jcache"
    note: Optional
  - kind: package
    name: "org.hibernate.reactive:hibernate-reactive-core"
  - kind: package
    name: "jakarta.transaction:jakarta.transaction-api"
  - kind: package
    name: "jakarta.persistence:jakarta.persistence-api"
  - kind: package
    name: "com.zaxxer:HikariCP"
  - kind: package
    name: "org.apache.tomcat:tomcat-jdbc"
  - kind: package
    name: "org.apache.commons:commons-dbcp2"
  - kind: package
    name: "com.oracle.database.jdbc:ucp17"
  - kind: package
    name: "com.oracle.database.jdbc:ojdbc17"
  - kind: package
    name: "org.xerial:sqlite-jdbc"
  - kind: package
    name: "org.jooq:jooq"
  - kind: package
    name: "org.jdbi:jdbi3-core"
  - kind: package
    name: "org.mybatis:mybatis"
  - kind: package
    name: "io.vertx:vertx-sql-client"
  - kind: package
    name: "io.vertx:vertx-pg-client"
  - kind: package
    name: "io.vertx:vertx-mysql-client"
  - kind: package
    name: "io.vertx:vertx-codegen"
  - kind: package
    name: "io.vertx:vertx-rx-java3"
    note: Optional, RxJava3 Pool wrapper
  - kind: package
    name: "com.github.jasync-sql:jasync-postgresql"
    note: Optional, chosen by the application
  - kind: package
    name: "com.github.jasync-sql:jasync-mysql"
    note: Optional, chosen by the application
  - kind: package
    name: "com.ongres.scram:scram-client"
---

# Interfaces

micronaut-sql is a library: it exposes no HTTP, RPC, topics or CLI. What crosses its boundary is (a) the Maven artifacts and the beans/APIs they put into a Micronaut application, and (b) the libraries and databases those artifacts depend on.

## Provides

### Published artifacts

Group `io.micronaut.sql` (`gradle.properties`), artifact names standardized as `micronaut-<project>` (`settings.gradle`, `useStandardizedProjectNames = true`; names confirmed by `dependency:` macros in `src/main/docs/guide/*.adoc`). Version at this commit: `7.2.1`.

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.sql:micronaut-sql-bom` | BOM of all non-`:test*` projects | `sql-bom/build.gradle` |
| package | `io.micronaut.sql:micronaut-jdbc` | Package `io.micronaut.jdbc` | `jdbc/build.gradle` |
| package | `io.micronaut.sql:micronaut-jdbc-hikari` | HikariCP data sources | `jdbc-hikari/build.gradle` |
| package | `io.micronaut.sql:micronaut-jdbc-tomcat` | Tomcat JDBC data sources | `jdbc-tomcat/build.gradle` |
| package | `io.micronaut.sql:micronaut-jdbc-dbcp` | Commons DBCP2 data sources | `jdbc-dbcp/build.gradle` |
| package | `io.micronaut.sql:micronaut-jdbc-ucp` | Oracle UCP data sources | `jdbc-ucp/build.gradle` |
| package | `io.micronaut.sql:micronaut-jdbc-unpooled` | Unpooled `DriverManagerDataSource` | `jdbc-unpooled/build.gradle` |
| package | `io.micronaut.sql:micronaut-jdbc-sqlite` | SQLite support | `jdbc-sqlite/build.gradle.kts`, `src/main/docs/guide/jdbc/jdbc-sqlite.adoc` |
| package | `io.micronaut.sql:micronaut-hibernate-jpa` | Hibernate ORM integration | `hibernate-jpa/build.gradle` |
| package | `io.micronaut.sql:micronaut-hibernate-reactive` | Hibernate Reactive integration | `hibernate-reactive/build.gradle` |
| package | `io.micronaut.sql:micronaut-jooq` | jOOQ integration | `jooq/build.gradle` |
| package | `io.micronaut.sql:micronaut-jdbi` | Jdbi integration | `jdbi/build.gradle` |
| package | `io.micronaut.sql:micronaut-mybatis` | MyBatis integration (since 7.1.0) | `mybatis/build.gradle.kts` |
| package | `io.micronaut.sql:micronaut-vertx-pg-client` | Vert.x PostgreSQL client | `vertx-pg-client/build.gradle` |
| package | `io.micronaut.sql:micronaut-vertx-mysql-client` | Vert.x MySQL client | `vertx-mysql-client/build.gradle` |
| package | `io.micronaut.sql:micronaut-jasync-sql` | jasync-sql client | `jasync-sql/build.gradle` |

### Public Java API and beans

| Kind | Name | Details | Evidence |
|---|---|---|---|
| other (API) | `io.micronaut.jdbc.BasicJdbcConfiguration` | Contract for data source configs; `PREFIX = "datasources"` | `jdbc/src/main/java/io/micronaut/jdbc/BasicJdbcConfiguration.java` |
| other (API) | `io.micronaut.jdbc.DataSourceResolver` | Extension point to unwrap proxied data sources | `jdbc/src/main/java/io/micronaut/jdbc/DataSourceResolver.java` |
| other (API) | `io.micronaut.jdbc.metadata.DataSourcePoolMetadata` | Pool statistics for metrics | `jdbc/src/main/java/io/micronaut/jdbc/metadata/DataSourcePoolMetadata.java` |
| other (bean) | `javax.sql.DataSource` per `datasources.<name>` | From pool modules | `jdbc-*/.../DatasourceFactory.java` |
| other (bean) | `org.hibernate.SessionFactory`, `TransactionalSession` per data source / `jpa.<name>` | | `hibernate-jpa/.../conf/SessionFactoryPerDataSourceFactory.java` |
| other (API) | `@GenerateProxy`, `StandardServiceRegistryBuilderCreator`, `StandardServiceRegistryBuilderConfigurer`, `SettingsSupplier`, `SessionFactoryBuilderConfigurer` | Hibernate extension points | `hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/` |
| other (bean) | `org.jooq.Configuration`, `org.jooq.DSLContext` | Per `DataSource` / R2DBC `ConnectionFactory` | `jooq/.../DSLContextFactory.java` |
| other (bean) | `org.jdbi.v3.core.Jdbi`; API `JdbiCustomizer` | | `jdbi/.../JdbiFactory.java` |
| other (bean) | MyBatis `Configuration`, `SqlSessionFactory`, `SqlSessionManager`; API `MyBatisConfigurationCustomizer` | | `mybatis/.../MyBatisFactory.java` |
| other (bean) | `io.vertx.sqlclient.Pool`, `io.vertx.rxjava3.sqlclient.Pool` | Vert.x clients | `vertx-pg-client/.../PgDriverFactory.java`, `vertx-mysql-client/.../MySQLDriverFactory.java` |
| other (bean) | `com.github.jasync.sql.db.Connection` | jasync pool | `jasync-sql/.../JasyncPostgreSQLClientFactory.java` |
| other (health) | Health indicators `vertx-pg-client`, `vertx-mysql-client`, `postgres-reactive` | Contribute to the application's `/health` endpoint (endpoint itself is Micronaut management) | `*/health/*HealthIndicator.java` |
| other (config) | Configuration prefixes `datasources`, `jpa`, `jooq.datasources`, `jooq.r2dbc-datasources`, `ucp-manager`, `oracle.ucp`, `vertx.pg.client`, `vertx.mysql.client`, `jasync.client` | See [Configuration](configuration.md) | binding classes |

## Consumes

### Libraries (runtime `api` / `implementation`, and optional `compileOnly` bridges)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-inject`, `io.micronaut:micronaut-context` | All modules | `jdbc/build.gradle` |
| package | `io.micronaut:micronaut-aop` | hibernate-jpa, jdbi | `hibernate-jpa/build.gradle`, `jdbi/build.gradle` |
| package | `io.micronaut:micronaut-runtime` | hibernate-reactive | `hibernate-reactive/build.gradle` |
| package | `io.micronaut:micronaut-management` | Optional; health indicators | `vertx-pg-client/build.gradle` |
| package | `io.micronaut.validation:micronaut-validation` | hibernate-jpa | `hibernate-jpa/build.gradle` |
| package | `io.micronaut.reactor:micronaut-reactor`, `io.projectreactor:reactor-core` | Vert.x clients; jasync (`mn.reactor`) | `vertx-pg-client/build.gradle`, `jasync-sql/build.gradle` |
| package | `io.micronaut.data:micronaut-data-connection-jdbc` | jdbc-sqlite (`ConnectionCapabilities`) | `jdbc-sqlite/build.gradle.kts` |
| package | `io.micronaut.data:micronaut-data-tx`, `micronaut-data-tx-jdbc`, `micronaut-data-tx-hibernate` | Optional transaction bridges | `jooq/build.gradle`, `jdbi/build.gradle`, `hibernate-jpa/build.gradle` |
| package | `io.micronaut.micrometer:micronaut-micrometer-core` | Optional metrics | `jdbc-hikari/build.gradle`, `hibernate-jpa/build.gradle` |
| package | `io.micronaut.cache:micronaut-cache-caffeine` | jdbi runtime (replaces Jdbi's Caffeine) | `jdbi/build.gradle` |
| package | `io.micronaut:micronaut-json-core` | Optional jOOQ JSON converter | `jooq/build.gradle` |
| package | `org.springframework:spring-jdbc` | Optional Spring bridges (jOOQ, Jdbi) | `jooq/build.gradle`, `jdbi/build.gradle` |
| package | `org.hibernate.orm:hibernate-core`, `hibernate-micrometer` (opt.), `hibernate-jcache` (opt.) | | `hibernate-jpa/build.gradle` |
| package | `org.hibernate.reactive:hibernate-reactive-core` | | `hibernate-reactive/build.gradle` |
| package | `jakarta.transaction:jakarta.transaction-api`, `jakarta.persistence:jakarta.persistence-api` | | `hibernate-jpa/build.gradle`, `jooq/build.gradle` |
| package | `com.zaxxer:HikariCP` | | `jdbc-hikari/build.gradle` |
| package | `org.apache.tomcat:tomcat-jdbc` | | `jdbc-tomcat/build.gradle` |
| package | `org.apache.commons:commons-dbcp2` | | `jdbc-dbcp/build.gradle` |
| package | `com.oracle.database.jdbc:ucp17`, `com.oracle.database.jdbc:ojdbc17` | | `jdbc-ucp/build.gradle` |
| package | `org.xerial:sqlite-jdbc` | | `jdbc-sqlite/build.gradle.kts` |
| package | `org.jooq:jooq` (+ `org.jooq:jooq-bom`) | | `jooq/build.gradle` |
| package | `org.jdbi:jdbi3-core` (+ `org.jdbi:jdbi3-bom`) | | `jdbi/build.gradle` |
| package | `org.mybatis:mybatis` | | `mybatis/build.gradle.kts` |
| package | `io.vertx:vertx-sql-client`, `io.vertx:vertx-pg-client`, `io.vertx:vertx-mysql-client`, `io.vertx:vertx-codegen`, `io.vertx:vertx-rx-java3` (opt.) | | `vertx-*/build.gradle`, `hibernate-reactive/build.gradle` |
| package | `com.github.jasync-sql:jasync-postgresql`, `com.github.jasync-sql:jasync-mysql` | `compileOnly`; the app adds one | `jasync-sql/build.gradle` |
| package | `com.ongres.scram:scram-client` | Runtime, SCRAM auth for Vert.x Pg / Hibernate Reactive | `vertx-pg-client/build.gradle`, `hibernate-reactive/build.gradle` |

JDBC drivers (PostgreSQL, MySQL, MariaDB, SQL Server, Oracle, H2) are version-managed in `gradle/libs.versions.toml` but supplied by the application, except `ojdbc17` (jdbc-ucp) and `sqlite-jdbc` (jdbc-sqlite).

### Databases and external systems

| Kind | Name | Details | Evidence |
|---|---|---|---|
| datastore | Any JDBC database configured under `datasources.<name>.url` | Known drivers: H2, Derby, HSQLDB, SQLite, MySQL, Oracle, PostgreSQL, SQL Server, MariaDB, App Engine, jTDS, Firebird, DB2, AS400, Teradata, Informix | `jdbc/src/main/java/io/micronaut/jdbc/JdbcDatabaseManager.java` |
| datastore | PostgreSQL via Vert.x or jasync wire protocol | `vertx.pg.client.*`, `jasync.client.*` | `vertx-pg-client`, `jasync-sql` |
| datastore | MySQL via Vert.x or jasync wire protocol | `vertx.mysql.client.*`, `jasync.client.*` | `vertx-mysql-client`, `jasync-sql` |
| other (config/secret) | `datasources.<name>.username`, `datasources.<name>.password`, `vertx.pg.client.password`, `vertx.mysql.client.password`, `jasync.client.password` | Credentials; supplied by application configuration | [Configuration](configuration.md) |
| other (config) | `micronaut.application.name` | Used as Oracle `v$session.program` | `jdbc/src/main/java/io/micronaut/jdbc/OracleSessionProgramHelper.java` |

No concrete hostnames or database names are hard-coded in the library; test applications obtain databases from Micronaut Test Resources / Testcontainers ([Development](development.md)).
