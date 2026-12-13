---
title: minimal-plugin (core)
summary: The shared micronaut extension, Micronaut version/BOM resolution, automatic annotation-processor and runtime dependencies, test runtimes, Kotlin/Groovy/Lombok handling and run-task tweaks.
order: 30
sources:
  - minimal-plugin/build.gradle
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautBasePlugin.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautComponentPlugin.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautMinimalApplicationPlugin.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautMinimalLibraryPlugin.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautExtension.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/PluginsHelper.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautRuntime.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautRuntimeDependencies.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautTestRuntime.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautSerialization.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautKotlinSupport.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/ShadowPluginSupport.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/internal/AutomaticDependency.java
---

# minimal-plugin (core)

`minimal-plugin` is the foundation every other module builds on. It publishes three plugin ids (`minimal-plugin/build.gradle`) and contains the shared types other modules import (`MicronautExtension`, `MicronautRuntime`, `PluginsHelper`, `DockerBuildStrategy`, `NativeLambdaExtension`, `AutomaticDependency`).

| Plugin id | Class | Applies |
|---|---|---|
| (internal, no id) | `MicronautBasePlugin` | Creates `micronaut` extension, `micronautSourceSetConfigurer`, `micronautBoms` configuration |
| `io.micronaut.component` | `MicronautComponentPlugin` | Base plugin + Java/Groovy/Kotlin/BOM/testing configuration |
| `io.micronaut.minimal.library` | `MicronautMinimalLibraryPlugin` | `java-library` + component |
| `io.micronaut.minimal.application` | `MicronautMinimalApplicationPlugin` | `application` + component + runtime deps, `developmentOnly`, `run` tuning |

## The `micronaut` extension

`MicronautExtension` (`minimal-plugin/src/main/java/io/micronaut/gradle/MicronautExtension.java`) holds:

| Property | Default | Effect |
|---|---|---|
| `version` | unset | Micronaut Platform version (see resolution below) |
| `runtime` | `NONE` | `MicronautRuntime` — adds server/function dependencies and selects a Docker build strategy |
| `testRuntime` | `NONE` | `MicronautTestRuntime` — adds test framework deps and enables JUnit Platform |
| `serialization` | `NONE` | `MicronautSerialization` — `SERDE_JACKSON` adds `io.micronaut.serde:micronaut-serde-jackson`, `JACKSON` adds `io.micronaut:micronaut-jackson-databind` (runtimeOnly) |
| `processing { }` | — | `AnnotationProcessing`: `incremental`, `group`, `module`, `annotations`, (deprecated) `additionalSourceSets` |
| `importMicronautPlatform` | `true` | Whether to add the platform BOM |
| `ignoredAutomaticDependencies` | empty | `group:name` coordinates the plugins must not add |
| `enableNativeImage` | `true` | — |
| `incrementalNativeBuild` | Gradle property `graalvm.native.incremental` | Set by the GraalVM plugin |
| `additionalFilesToWatch` | empty | Extra paths for continuous-mode restart |

Per-module version overrides are registered as nested `Property<String>` extensions (`PluginsHelper.registerVersionExtensions`): `core`, `data`, `jaxrs`, `micrometer`, `microstream`, `openapi`, `security`, `serde`, `spring`, `tracing`, `validation` for all components, plus `aws`, `azure`, `gcp`, `httpNetty`, `oraclecloud`, `servlet` for applications. Each defaults to a Gradle property whose name comes from `ConfigurableVersionProperty.gradlePropertyName()` (not read in detail here).

## Micronaut version and BOM resolution

`PluginsHelper.findMicronautVersion` (`PluginsHelper.java:140`) tries, in order:

1. `micronaut { version "…" }`
2. Version catalog `mn` (falling back to `libs`), version alias `micronaut.platform` then `micronaut`
3. Gradle property `micronautVersion`
4. Project property `micronautVersion`
5. Otherwise throws `InvalidUserCodeException("Micronaut version not set …")` — lazily, only when resolved

`maybeAddMicronautPlatformBom` adds `platform("io.micronaut.platform:micronaut-platform:<version>")` to `micronautBoms` when `importMicronautPlatform` is true. `MicronautComponentPlugin.configureMicronautBom` makes `annotationProcessor`, `testAnnotationProcessor`, `api`, `implementation`, `compileOnly` and every registered source set's implementation/annotationProcessor configurations extend `micronautBoms`.

## Automatic dependencies

`AutomaticDependency` (`minimal-plugin/src/main/java/io/micronaut/gradle/internal/AutomaticDependency.java`) is a record of `(configuration, "group:artifact", optional version property)`. `applyTo` registers it lazily via `addAllLater` once the component plugin is present. `resolve` decides the version:

1. Skip entirely if listed in `ignoredAutomaticDependencies`.
2. Use the DSL/Gradle-property version override, if set.
3. Else look up the coordinates in the `mn` catalog (via `VersionCatalogLookupCache`).
4. Else add without a version, leaving it to the BOM.

What is added automatically:

| Trigger | Dependency → configuration | Source |
|---|---|---|
| Every main/test source set | `io.micronaut:micronaut-inject-java` → annotationProcessor; `io.micronaut:micronaut-inject` → api/implementation | `PluginsHelper.configureAnnotationProcessors` |
| User declares a dependency in group `io.micronaut.data`, `.jaxrs`, `.micrometer`, `.microstream`, `.openapi`, `.security`, `.serde`, `.spring`, `.tracing`, `.validation` | Matching processor (e.g. `micronaut-data-processor`, `micronaut-serde-processor`, `micronaut-validation-processor`) → annotation processor configs | `PluginsHelper.GROUP_TO_PROCESSOR_MAP` |
| `src/*/groovy` exists | `io.micronaut:micronaut-inject-groovy` → compileOnly | `MicronautComponentPlugin.configureGroovy` |
| `logback.xml` / `simplelogger.properties` in main resources | `ch.qos.logback:logback-classic` / `org.slf4j:slf4j-simple` → runtimeOnly | `MicronautMinimalApplicationPlugin.configureLogging` |
| macOS host | `io.micronaut:micronaut-runtime-osx` → developmentOnly | `createDevelopmentOnlyConfiguration` |
| `micronaut.runtime` | See table below | `MicronautRuntimeDependencies` |
| `micronaut.testRuntime` | See test runtime table | `MicronautTestRuntime` |

### Runtime → dependencies

| `MicronautRuntime` | Main dependency (implementation) | Extras | Docker strategy |
|---|---|---|---|
| `NETTY` | `io.micronaut:micronaut-http-server-netty` | — | `DEFAULT` |
| `TOMCAT` / `JETTY` / `UNDERTOW` | `io.micronaut.servlet:micronaut-http-server-{tomcat,jetty,undertow}` | — | `DEFAULT` |
| `HTTP_POJA` | `io.micronaut.servlet:micronaut-http-poja-apache` | test: `micronaut-http-poja-test` | `DEFAULT` |
| `HTTP_SERVER_JDK` | `io.micronaut.servlet:micronaut-http-server-jdk` | — | `DEFAULT` |
| `LAMBDA_JAVA` | `io.micronaut.aws:micronaut-function-aws-api-proxy` | dev/test: `-api-proxy-test` | `DEFAULT` |
| `LAMBDA_PROVIDED` | as above + `micronaut-function-aws-custom-runtime` | — | `LAMBDA` |
| `ORACLE_FUNCTION` | `io.micronaut.oraclecloud:micronaut-oraclecloud-function-http` | runtimeOnly `com.fnproject.fn:runtime` | `ORACLE_FUNCTION` |
| `GOOGLE_FUNCTION` | `io.micronaut.gcp:micronaut-gcp-function-http` | `com.google.cloud.functions:functions-framework-api`; registers `runFunction`, applies Shadow | `DEFAULT` |
| `AZURE_FUNCTION` | `io.micronaut.azure:micronaut-azure-function-http` | `com.microsoft.azure.functions:azure-functions-java-library` | `DEFAULT` |
| `NONE` | nothing | — | none |

The runtime can be overridden with the project property `micronaut.runtime` (`PluginsHelper.resolveRuntime`).

### Test runtimes

| `MicronautTestRuntime` | Parsed from | Adds |
|---|---|---|
| `JUNIT_5` | `junit`, `junit5`, `junit_5` | `junit-jupiter-api`, `micronaut-test-junit5`; runtime `junit-jupiter-engine`, `junit-platform-launcher` |
| `SPOCK_2` | `spock`, `spock2`, `spock_2` | `spock-core`, `micronaut-test-spock`, `groovy`, `junit-platform-launcher`; compileOnly `micronaut-inject-groovy` |
| `KOTEST_4` | `kotest`, `kotest4`, `kotest_4` | `mockk`, `micronaut-test-kotest`, `kotest-assertions-core-jvm`, runner; `micronaut-inject-java` → `kotlinProcessors` |
| `KOTEST_5` | `kotest5`, `kotest_5` | same with `micronaut-test-kotest5` |

All non-`NONE` runtimes call `useJUnitPlatform()` on `Test` tasks.

## Compiler configuration

- **Java** (`MicronautComponentPlugin.configureJava`): adds `-parameters`; when incremental processing is on (default) adds `-Amicronaut.processing.incremental=true` and `-Amicronaut.processing.annotations=<group>.*` (or the configured list); adds `-Amicronaut.processing.group/module` when a group is known.
- **Groovy**: `parameters = true`; clears the annotation processor path for incremental Groovy compiles.
- **Kotlin** (`MicronautKotlinSupport`), only when `org.jetbrains.kotlin.jvm` is applied: `javaParameters = true`; creates `kotlinProcessors`; configures `allopen`, `kapt` (adds `micronaut-inject-java`) or `ksp` (adds `micronaut-inject-kotlin` and passes `micronaut.processing.*` KSP args).
- **Lombok**: if `org.projectlombok:lombok` is on an annotation processor path but not first, it is moved first and a warning recommends Micronaut Sourcegen (`detectAndFixLombokUse`).

## Application run behaviour

`MicronautMinimalApplicationPlugin`:

- Creates `developmentOnly` (resolvable, extends `micronautBoms`) and `developmentRuntimeClasspath` (= runtimeClasspath + developmentOnly).
- The `run` task's classpath is replaced with main output + `developmentRuntimeClasspath`, it depends on `inspectRuntimeClasspath`, adds `MicronautRunJvmArgumentsProvider`, and is never up to date.
- In continuous mode (`-t`, or system property `io.micronaut.internal.gradle.continuous`) every `JavaExec` gets `micronaut.io.watch.restart=true`, `micronaut.io.watch.enabled=true` and `micronaut.io.watch.paths` = source dirs + `additionalFilesToWatch`.

`inspectRuntimeClasspath` (`ApplicationClasspathInspector`) fails if a YAML configuration file is present but `snakeyaml` is missing from the runtime classpath.

## Shadow support

`ShadowPluginSupport.withShadowPlugin` reacts to `com.gradleup.shadow`; `configureDefaults` sets `DuplicatesStrategy.WARN` and merges `META-INF/services` files. Using only the legacy `com.github.johnrengelman.shadow` id throws `IllegalStateException` after evaluation.

## Test fixtures

`minimal-plugin` also publishes `testFixtures` containing `AbstractGradleBuildSpec`, the TestKit base class used by every module's tests and by `functional-tests` (see [Development](../development.md)).
