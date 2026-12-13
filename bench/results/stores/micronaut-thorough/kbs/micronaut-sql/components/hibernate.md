---
title: Hibernate modules (hibernate-jpa, hibernate-reactive)
summary: How Micronaut SQL builds one Hibernate SessionFactory per DataSource, exposes a transactional Session proxy, and optionally switches to Hibernate Reactive.
order: 30
sources:
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/conf/SessionFactoryPerDataSourceFactory.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/TransactionalSessionInterceptor.java
  - hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/JpaConfiguration.java
  - hibernate-reactive/src/main/java/io/micronaut/configuration/hibernate/reactive/conf/ReactiveRegistryCreator.java
  - hibernate-jpa/build.gradle
---

# Hibernate modules

## `hibernate-jpa`

Package `io.micronaut.configuration.hibernate.jpa`. Enabled unless `jpa.enabled=false` (`package-info.java`). Configuration is `JpaConfiguration`, an `@EachProperty("jpa")` with primary name from `JpaConfiguration.PRIMARY`; `entity-scan` is a nested config.

### Bean chain

`AbstractHibernateFactory` holds the build logic; two factories choose the keying:

- `SessionFactoryPerDataSourceFactory` (default; active only when `org.hibernate.reactive.provider.ReactiveServiceRegistryBuilder` is absent): `@EachBean(DataSource.class)` → `ServiceRegistry` → `MetadataSources` → `Metadata` → `SessionFactoryBuilder` → `SessionFactory` (`preDestroy = "close"`, `@Context`). If no `jpa.<name>` config exists for a datasource, the primary/only `JpaConfiguration` is copied with that name; if one exists but `isEnabled()` is false, a `DisabledBeanException` is thrown.
- `SessionFactoryPerJpaConfigurationFactory`: keyed by `JpaConfiguration` instead (used with reactive).

Customization hooks are lists of beans: `StandardServiceRegistryBuilderConfigurer`, `SessionFactoryBuilderConfigurer`, `SettingsSupplier` (data source, JCache manager, validator factory, current session context class), plus `InterceptorConfigurer`, `ValidatorFactoryConfigurer`, `JPATraversableResolver`. `StandardServiceRegistryBuilderCreator` is the swap point used by reactive.

### Transactional session

`TransactionalSession` / `TransactionalSessionAdvice` produce an AOP-introduced `Session` bean; `TransactionalSessionInterceptor` delegates every call to `sessionFactory.getCurrentSession()` and ignores `close()` since transactions manage it. Transaction management itself comes from Micronaut Data (`micronaut-data-tx-hibernate`, `compileOnly`).

### Proxies and metrics

`proxy/*` (`IntroducedHibernateProxy*`, `IntrospectedHibernateBytecodeProvider`) replace Hibernate's runtime bytecode proxying with Micronaut-introspection/AOP proxies for GraalVM. `HibernateMetricsBinder` (Micrometer, on by default when present) publishes Hibernate statistics.

## `hibernate-reactive`

Two classes: `ReactiveRegistryCreator` (`@Requires(classes = ReactiveServiceRegistryBuilder.class)`) returns a `ReactiveServiceRegistryBuilder` when `jpaConfiguration.isReactive()`, otherwise a plain `StandardServiceRegistryBuilder`; `ExternalVertxSqlClientPoolSettingSupplier` supplies an externally managed Vert.x SQL pool setting. Adding this module flips `hibernate-jpa` to the per-`JpaConfiguration` factory.

## Lifecycle note

The registry factory injects the `DataSource` only to register the dependency, so the `SessionFactory` is destroyed before the pool closes (needed for `create-drop`).
