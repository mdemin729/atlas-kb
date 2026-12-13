---
title: Hibernate JPA and Hibernate Reactive
summary: How hibernate-jpa builds a Hibernate SessionFactory per DataSource or per jpa.* entry through pluggable configurer/supplier beans, and how hibernate-reactive swaps in Hibernate Reactive with a Vert.x Pool.
order: 40
sources:
  - hibernate-jpa/build.gradle
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/JpaConfiguration.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/conf/AbstractHibernateFactory.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/conf/SessionFactoryPerDataSourceFactory.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/conf/SessionFactoryPerJpaConfigurationFactory.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/conf/serviceregistry/builder/configures/internal/SettingsConfigurer.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/conf/serviceregistry/builder/configures/internal/CompileProxyConfigurer.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/conf/settings/internal/DataSourceSettingSupplier.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/conf/settings/internal/MicronautContainerSettingsSupplier.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/conf/settings/internal/CurrentSessionContextClassSettingSupplier.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/TransactionalSession.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/TransactionalSessionInterceptor.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/metrics/HibernateMetricsBinder.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/proxy/GenerateProxy.java
  - hibernate-reactive/build.gradle
  - hibernate-reactive/src/main/java/io/micronaut/configuration/hibernate/reactive/conf/ReactiveRegistryCreator.java
  - hibernate-reactive/src/main/java/io/micronaut/configuration/hibernate/reactive/conf/ExternalVertxSqlClientPoolSettingSupplier.java
---

# Hibernate JPA and Hibernate Reactive

## Responsibility

`hibernate-jpa` (artifact `micronaut-hibernate-jpa`, package `io.micronaut.configuration.hibernate.jpa`) bootstraps Hibernate ORM (`org.hibernate.orm:hibernate-core`, version in `gradle/libs.versions.toml`) without `persistence.xml`, using Micronaut beans for every step. `hibernate-reactive` (artifact `micronaut-hibernate-reactive`) reuses that pipeline but builds Hibernate Reactive service registries.

The whole package is active only when `jpa.enabled` is not `false` and both `org.hibernate.SessionFactory` and `jakarta.persistence.Entity` are on the classpath (`package-info.java`). Transactions and the `MicronautSessionContext` come from `micronaut-data-tx-hibernate`, which is a `compileOnly` dependency here; the application must add it (`src/main/docs/guide/hibernate.adoc`).

## Two factory strategies

```mermaid
flowchart TD
    cls{"ReactiveServiceRegistryBuilder<br/>on classpath?"}
    perDs["SessionFactoryPerDataSourceFactory<br/>@EachBean(DataSource)"]
    perJpa["SessionFactoryPerJpaConfigurationFactory<br/>@EachBean(JpaConfiguration)"]
    reg["ServiceRegistry"]
    ms["MetadataSources"]
    md["Metadata"]
    sfb["SessionFactoryBuilder"]
    sf["SessionFactory<br/>@Context, preDestroy close"]
    cls -->|"no (JDBC)"| perDs
    cls -->|"yes (reactive)"| perJpa
    perDs --> reg
    perJpa --> reg
    reg --> ms --> md --> sfb --> sf
```

- **`SessionFactoryPerDataSourceFactory`** (`hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/conf/SessionFactoryPerDataSourceFactory.java`) is used when Hibernate Reactive is absent. It creates one chain per `DataSource` bean. If a `jpa.<name>` configuration exists for the data source it is used (and `enabled: false` throws `DisabledBeanException`, disabling just that chain); otherwise the `jpa.default` configuration — or the single configured one, or a fresh default — is copied under the data source name. The `DataSource` is injected into the registry method only to record a bean dependency, so the `SessionFactory` is destroyed before its pool closes.
- **`SessionFactoryPerJpaConfigurationFactory`** is used when the per-data-source factory is missing (i.e. Hibernate Reactive is on the classpath). It creates one chain per `jpa.<name>` entry, because reactive session factories have no JDBC `DataSource`.

Both extend `AbstractHibernateFactory`, which:

1. Gets a `StandardServiceRegistryBuilder` from the `StandardServiceRegistryBuilderCreator` bean and runs every `StandardServiceRegistryBuilderConfigurer`.
2. Adds entities found by `EntityScanConfiguration.findEntities()` plus `mapping-resources` to `MetadataSources`. If none are found it fails with a `ConfigurationException` naming the `jpa.<name>.entity-scan.packages` property.
3. Runs every `SessionFactoryBuilderConfigurer` on the `SessionFactoryBuilder`, then builds the `SessionFactory`, logging mapping errors.

## Extension points (beans)

| Interface | Built-in implementations | What they do |
|---|---|---|
| `StandardServiceRegistryBuilderCreator` | `DefaultStandardServiceRegistryBuilderCreatorCreator` (when no other bean; throws if `jpa.*.reactive=true`), `ReactiveRegistryCreator` (in `hibernate-reactive`) | Create the registry builder with a bootstrap registry using the app class loader and an optional `@Primary Integrator` |
| `StandardServiceRegistryBuilderConfigurer` | `SettingsConfigurer`, `CompileProxyConfigurer` | Apply settings; install `IntrospectedHibernateBytecodeProvider` when `compile-time-hibernate-proxies` is true |
| `SettingsSupplier` | `DataSourceSettingSupplier`, `MicronautContainerSettingsSupplier`, `CurrentSessionContextClassSettingSupplier`, `JCacheManagerSettingSupplier`, `ValidatorFactorySettingSupplier`, `ExternalVertxSqlClientPoolSettingSupplier` (reactive) | Contribute Hibernate settings maps |
| `SessionFactoryBuilderConfigurer` | `InterceptorConfigurer` (if an `org.hibernate.Interceptor` bean exists), `ValidatorFactoryConfigurer` | Customize the `SessionFactoryBuilder` |
| `HibernateCurrentSessionContextClassProvider` | none | Override `hibernate.current_session_context_class` |

`SettingsConfigurer` merges, in order: `jpa.<name>.properties.*` (flat, raw keys), `SESSION_FACTORY_NAME=<name>`, `SESSION_FACTORY_NAME_IS_JNDI=false`, then every supplier's map. Notable suppliers:

- `DataSourceSettingSupplier` sets `JAKARTA_NON_JTA_DATASOURCE` to the `DataSource` named like the JPA configuration, unwrapped through `DataSourceResolver`.
- `MicronautContainerSettingsSupplier` sets Hibernate's `BEAN_CONTAINER` to an adapter that looks beans up in the Micronaut context (by type, or by type + name) and falls back to Hibernate's producer.
- `CurrentSessionContextClassSettingSupplier` sets `CURRENT_SESSION_CONTEXT_CLASS` to `io.micronaut.transaction.hibernate.MicronautSessionContext` unless a provider bean overrides it.

## `JpaConfiguration` (`jpa.<name>`)

`@EachProperty(value = "jpa", primary = "default")`. Properties: `enabled`, `properties` (passed to Hibernate), `mapping-resources`, `compile-time-hibernate-proxies`, `reactive`, `packages-to-scan`, and nested `entity-scan.enabled` / `entity-scan.packages`. `copy(name)` clones a configuration for another data source.

## Injectable runtime beans

| Bean | Source |
|---|---|
| `SessionFactory` / `EntityManagerFactory` per name | the factories above |
| `TransactionalSession` (a `Session` proxy, `@EachBean(SessionFactory)`) | `TransactionalSession` + `TransactionalSessionInterceptor`: every call is delegated to `sessionFactory.getCurrentSession()`; `close()` is ignored because the transaction manager owns the session |
| Hibernate metrics | `HibernateMetricsBinder` monitors each `SessionFactory` via `HibernateMetrics.monitor` when Micrometer and `hibernate-micrometer` are present and `micronaut.metrics.binders.hibernate.enabled` is not `false`; extra tags from `micronaut.metrics.binders.hibernate.tags` |
| Validation | `JPATraversableResolver` and the validator-factory configurers integrate `micronaut-validation` |

### Compile-time proxies

Entities annotated with `@GenerateProxy` (`hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/proxy/GenerateProxy.java`, `@Experimental`) get Micronaut AOP introduction proxies implementing `IntroducedHibernateProxy`. With `jpa.<name>.compile-time-hibernate-proxies: true`, `CompileProxyConfigurer` registers `IntrospectedHibernateBytecodeProvider`, which supplies `IntroducedHibernateProxyFactoryFactory` and a no-op bytecode enhancer. This targets GraalVM native images, where runtime bytecode generation is unavailable.

## Hibernate Reactive

`hibernate-reactive/build.gradle` depends on `micronaut-hibernate-jpa` (excluding the `jdbc` module) and `org.hibernate.reactive:hibernate-reactive-core`. Two beans do the work:

- `ReactiveRegistryCreator` (`@Requires(classes = ReactiveServiceRegistryBuilder.class)`) returns a `ReactiveServiceRegistryBuilder` for configurations with `reactive: true`, otherwise a standard builder.
- `ExternalVertxSqlClientPoolSettingSupplier` (`@Requires(bean = io.vertx.sqlclient.Pool.class)`) sets Hibernate Reactive's `SQL_CLIENT_POOL` setting to a `SqlClientPool` that wraps the application's Vert.x `Pool` (for example the one built by [vertx-pg-client](reactive-clients.md)). Its close future is a no-op, so Hibernate does not close a pool it does not own.

Because Hibernate Reactive's presence on the classpath removes `SessionFactoryPerDataSourceFactory`, reactive applications must declare `jpa.<name>` entries explicitly. Vert.x SQL client and `com.ongres.scram:scram-client` are runtime dependencies (the build comment explains the Vert.x version is forced to avoid jackson-core advisories).
