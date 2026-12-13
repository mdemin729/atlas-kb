---
title: Minimal plugin and application/library plugins
summary: The shared core (micronaut extension, BOM import, annotation processing, runtimes) in minimal-plugin and the high-level io.micronaut.application/library plugins that compose it.
order: 20
sources:
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautBasePlugin.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautComponentPlugin.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautMinimalApplicationPlugin.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautExtension.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautRuntime.java
  - gradle-plugin/src/main/java/io/micronaut/gradle/MicronautApplicationPlugin.java
---

# Minimal plugin and application/library plugins

## Responsibility

`minimal-plugin` is the foundation all other modules depend on. `gradle-plugin` is a thin aggregator offering the plugin ids most users apply (`io.micronaut.application`, `io.micronaut.library`).

## Plugin chain

```mermaid
flowchart TD
    A["io.micronaut.application<br/>MicronautApplicationPlugin"] --> B["MicronautMinimalApplicationPlugin"]
    A --> E["AptEclipsePlugin (goomph)"]
    A --> D["MicronautDockerPlugin"]
    A --> G["MicronautGraalPlugin"]
    B --> AP["Gradle ApplicationPlugin"]
    B --> C["MicronautComponentPlugin"]
    C --> Base["MicronautBasePlugin"]
```

- `MicronautBasePlugin` (`MicronautBasePlugin.java:25`) registers the `micronaut` extension, a `micronautSourceSetConfigurer` registry, and the unresolvable `micronautBoms` configuration.
- `MicronautComponentPlugin` configures Java/Groovy/Kotlin compilation: adds `-parameters`, the `-Amicronaut.processing.*` annotation-processor options (incremental, group, module, annotations), makes `annotationProcessor`/`implementation` etc. extend `micronautBoms`, adds the test runtime dependencies, registers the `inspectRuntimeClasspath` sanity-check task, and reorders Lombok first in annotation processors (with a warning).
- `MicronautMinimalApplicationPlugin` adds the `developmentOnly` configuration and `developmentRuntimeClasspath`, customises `run` (always re-executes; adds JVM args; continuous mode `-t` sets `micronaut.io.watch.*` system properties), picks a logging backend if `logback.xml` or `simplelogger.properties` exists in resources, and adds runtime-specific dependencies from `MicronautRuntimeDependencies`. The `GOOGLE_FUNCTION` runtime adds an `invoker` configuration, a `runFunction` task and applies Shadow.

## The `micronaut` extension

`MicronautExtension` properties: `version`, `runtime` (`MicronautRuntime`), `testRuntime` (`MicronautTestRuntime`), `serialization`, `enableNativeImage` (default true), `importMicronautPlatform` (default true), `ignoredAutomaticDependencies`, `additionalFilesToWatch`, `incrementalNativeBuild`, and the nested `processing { }` block (`AnnotationProcessing`).

`MicronautRuntime` values: `NONE`, `NETTY`, `TOMCAT`, `JETTY`, `UNDERTOW`, `LAMBDA_JAVA`, `LAMBDA_PROVIDED`, `ORACLE_FUNCTION`, `GOOGLE_FUNCTION`, `AZURE_FUNCTION`, `HTTP_POJA`, `HTTP_SERVER_JDK`. Each carries a `DockerBuildStrategy` (default, lambda, Oracle function) consumed by the Docker plugin.

## Notable behaviour

- BOM: `PluginsHelper.maybeAddMicronautPlatformBom` adds `io.micronaut.platform:micronaut-platform` unless `importMicronautPlatform` is false.
- Version properties (`PluginsHelper.KNOWN_VERSION_PROPERTIES`, `MicronautRuntimeDependencies.KNOWN_VERSION_PROPERTIES`) are exposed as extension properties.
- Kotlin (`MicronautKotlinSupport`) and Shadow (`ShadowPluginSupport`) are only configured when those plugins are present.
- The `testFixtures` source set provides `AbstractGradleBuildSpec` used by every module's tests.
- Other helper types: `SourceSetConfigurerRegistry`, `AutomaticDependency`, `VersionCatalogLookupCache`, `LenientGradle`, `AttributeUtils`.
