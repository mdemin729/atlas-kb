---
title: Module conventions
summary: What the base, java-base, common, base-module, module, aot-module, quality, nullaway, python, kotlin and related plugins configure on a Micronaut library subproject, and the micronautBuild project extension.
order: 40
sources:
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBasePlugin.groovy
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautBuildExtensionPlugin.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautBuildExtension.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautBuildJavaBasePlugin.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBuildCommonPlugin.groovy
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBaseModulePlugin.groovy
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautModulePlugin.groovy
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/aot/MicronautAotModulePlugin.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautQualityChecksParticipantPlugin.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautQualityReportingAggregatorPlugin.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautDependencyResolutionConfigurationPlugin.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/python/MicronautPythonPlugin.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/desugar/internal/LambdaDesugaring.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/info/MicronautModuleInfoPlugin.java
  - micronaut-kotlin-build-plugins/src/main/java/io/micronaut/build/kotlin/MicronautBuildKotlinPlugin.java
---

# Module conventions

These plugins configure an individual library subproject of a Micronaut repository. Most builds apply only `io.micronaut.build.internal.module`, which pulls in everything else.

## The `micronautBuild` project extension

Created by `MicronautBuildExtensionPlugin` (`micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautBuildExtensionPlugin.java:31`); defaults set in `MicronautBuildExtension`'s constructor.

| Property | Default | Used by |
|---|---|---|
| `javaVersion` | `25` (`DEFAULT_JAVA_VERSION`) | source/target compatibility or toolchain, Kotlin `jvmTarget`, javadoc `-source`, `sonar.java.source` |
| `testJavaVersion` | current JVM major | test launcher when toolchains are on |
| `useToolchains` | `true` if env `USE_GRADLE_TOOLCHAINS` is empty or `true`, else `false` | `java-base` |
| `checkstyleVersion` | `DefaultVersions.CHECKSTYLE_VERSION` | `quality-checks` |
| `enableProcessing` | `false` | adds `micronaut-inject-groovy` processors and `-Amicronaut.processing.group/module` |
| `enableBom` | `true` | adds the core BOM platform |
| `enforcedPlatform` | `false` | setting it `true` now **fails** the build |
| `nullAway` | `false` | applies `nullaway` plugin after evaluation |
| `testFramework` | `TestFramework.SPOCK` | `module` (also `JUNIT6`) |
| `dependencyUpdatesPattern` | `(?i).+(-|\.?)(b|M|RC|Dev)\d?.*` | legacy |
| `bomSuppressions` | — | POM checker suppressions |
| `resolutionStrategy { }` | — | applied to all configurations by `dependency-updates` when no `libs.versions.toml` exists |
| `compileOptions` | — | applied to `JavaCompile`/`GroovyCompile` |

Nested extensions created by other plugins: `binaryCompatibility`, `descriptor`, `nativeImageProperties`, `python`, `aot`.

## Plugin by plugin

### `base` — `MicronautBasePlugin`
Applies dependency-resolution conventions, validates and sets `project.version` from `projectVersion` (must start with a digit, else `IllegalArgumentException`; missing → `undefined`), creates the extension, and applies `ConfigurationPropertiesPlugin`, `AggregatedJavadocParticipantPlugin` and `NativeImageSupportPlugin` (`micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBasePlugin.groovy:33`).

### Dependency resolution conventions
`MicronautDependencyResolutionConfigurationPlugin`:
- adds `mavenCentral()` unless settings use `FAIL_ON_PROJECT_REPOS`;
- `preferProjectModules()` on every configuration;
- on GitHub Actions, disables caching of changing and dynamic modules;
- after projects are evaluated, substitutes `io.micronaut*:micronaut-<name>` with the local project `:<name>` (or `:micronaut-<name>` with standardized names) — platforms for `*-bom` — "because we want to test with what we're building". `test-suite*` projects are skipped.

### `java-base` — `MicronautBuildJavaBasePlugin`
- Toolchains if `useToolchains`, otherwise sets `sourceCompatibility`/`targetCompatibility` to `javaVersion` so only the current JDK is needed.
- `JavaCompile`: UTF-8, `-parameters`, `compileOptions`.
- `Test`: JUnit Platform, `-Duser.country=US -Duser.language=en`; Develocity test retry (2 retries / 20 max failures on GitHub Actions), predictive test selection per `BuildEnvironment.isTestSelectionEnabled()`, test distribution off.
- `C2TestJitArgumentProvider` adds `-XX:+UnlockExperimentalVMOptions -XX:-UseJVMCICompiler` to tests and forked compilers so GraalVM JDKs use C2 for short-lived JVMs; opt out with `micronaut.test.graal-jit=true`.
- `MICRONAUT_TEST_USE_VENDOR=true` makes `java.vendor` a test input.

### `kotlin-base` and the Kotlin artifact
`MicronautBuildKotlinBasePlugin` applies `java-base` and, when `org.jetbrains.kotlin.jvm` is present, sets `kotlin.compilerOptions.jvmTarget` convention to `javaVersion` via reflection. The separate artifact's `kotlin` plugin applies `org.jetbrains.kotlin.jvm` + `kotlin-base`; `kotlin-kapt` and `kotlin-ksp` add `org.jetbrains.kotlin.kapt` / `com.google.devtools.ksp` on top (`micronaut-kotlin-build-plugins/src/main/java/io/micronaut/build/kotlin/`).

### `common` — `MicronautBuildCommonPlugin`
Source: `micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBuildCommonPlugin.groovy`.
- Applies `base`, `quality-checks`, `java-base`, `groovy`, `java-library`, `idea`, Spotless, test-logger.
- `globalBoms` configuration (extended by `implementation`, `annotationProcessor`, `testAnnotationProcessor`) receives `platform("io.micronaut:<micronaut-core-bom|micronaut-bom>:<micronautVersion>")` when `enableBom`.
- Adds `groovy-templates`/`groovy-dateutil` to `documentation` (group `org.codehaus.groovy` for Groovy ≤ 3, else `org.apache.groovy`), `micronaut-inject-groovy` to `testCompileOnly`, byte-buddy/objenesis/logback-classic for tests when versions are known.
- **Micronaut version guard**: after resolving `compileClasspath`/`runtimeClasspath`, fails if `io.micronaut:micronaut-core` major.minor differs from the declared `micronautVersion`, unless the `disable.micronaut.version.check` extension exists (set by `requiresDevelopmentVersion`).
- Jar manifest: `Automatic-Module-Name` = `<group>.<name>` sanitised, `Implementation-Version`, `Implementation-Title`.
- Spotless license headers from root `config/spotless.license.java` for Java, Groovy and Kotlin sources; Spotless tasks are marked incompatible with the configuration cache.
- Registers `allDeps`.

### `quality-checks` — `MicronautQualityChecksParticipantPlugin`
Checkstyle with root `config/checkstyle/checkstyle.xml`, `maxErrors 1`, `maxWarnings 10`; `checkstyleTest` disabled; `checkstyleMain` depends on `spotlessCheck`. Jacoco with includes `io.micronaut.*`, enabled on GitHub Actions or with `micronaut.jacoco.enabled`. Sonar checkstyle report path set only when `SONAR_TOKEN` exists.

### `quality-reporting` — root only
`MicronautQualityReportingAggregatorPlugin` throws if not on the root project. Aggregates Jacoco into `testCodeCoverageReport` (plus a `jacocoTestReport` alias), and when `SONAR_TOKEN` is set applies `org.sonarqube` with project key `<githubSlug with _>`, organization `micronaut-projects`, host `https://sonarcloud.io`, ignores issues in `**/src/test/**` and excludes `.github/**` (CI tooling synced from micronaut-project-template).

### `base-module` — `MicronautBaseModulePlugin`
Applies `common`, `dependency-updates`, `publishing`, `binary-compatibility-check`, `SonatypeConfigurationPlugin` (OSS Index scan with `OSS_INDEX_*` credentials), `MicronautModuleInfoPlugin`; NullAway if `nullAway`; lambda desugaring if selected; JUnit Platform; settings-plugin assertion; and a `checkPom` task when `maven-publish` is present.

### `module` — `MicronautModulePlugin`
On top of `base-module`: `annotationProcessor io.micronaut:micronaut-inject-java` and `io.micronaut.docs:micronaut-docs-asciidoc-config-props`, `api io.micronaut:micronaut-inject`, and test dependencies per `testFramework` (Spock + `micronaut-test-spock`, or JUnit Jupiter + `micronaut-test-junit5` + launcher/engine).

### `aot-module` — `MicronautAotModulePlugin`
For Micronaut AOT code generators, which **must not use Micronaut DI**: forces `enableBom=false` and `enableProcessing=false`; `compileOnlyApi` on `io.micronaut.aot:micronaut-aot-core:<aot.version>` (default `1.0.0`) and `io.micronaut:micronaut-context`; tests use the AOT test-fixtures capability (name prefixed `micronaut-` from AOT 2.x).

### `dependency-updates` — `MicronautDependencyUpdatesPlugin`
If root `gradle/libs.versions.toml` exists, applies `version-catalog-updates` on the root and does nothing else. Otherwise applies `micronautBuild.resolutionStrategy` and registers deprecated `dependencyUpdates` / `useLatestVersions` tasks pointing to Renovate. (The README's mention of the `com.github.ben-manes.versions` plugin is out of date: that plugin is not applied.)

### `nullaway` — `MicronautNullAwayPlugin`
Applies `net.ltgt.errorprone`, adds `com.uber.nullaway:nullaway` and `error_prone_core` to `errorprone`, and maps the `micronautNullAway` extension's `checks`, `options`, `additionalActions`, and disables `disabledChecks` for tasks/projects whose names contain configured substrings.

### Module descriptor — `MicronautModuleInfoPlugin`
Enabled when the Micronaut version (or an included `micronaut-core` build's `projectVersion`) is ≥ 5.0.0. Adds `compileOnly io.micronaut:micronaut-module-info` and a `generateMicronautDescriptor` task generating `<Artifact>ModuleInfo` in package `<group>.info`. The parent module is inferred as the `<root-without--parent>-core` project; ambiguity throws with instructions to set `micronautBuild.descriptor.parentModuleId`.

### Native image properties — `NativeImageSupportPlugin`
`micronautBuild.nativeImageProperties` (disabled by default) drives `generateNativeImageProperties`, whose output directory is added to `main` resources.

### Lambda desugaring trial
`LambdaDesugaring.configure` activates only with Gradle property `micronautBuild.desugarLambdas` (`true` or a comma list of project names, with or without `micronaut-`). It registers `desugarLambdas` over `compileJava` output and makes `jar` pack the rewritten classes (`build/desugared-classes/java/main`), writing a report to `build/reports/desugarLambdas/main.txt`. Tests, javadoc and sources jars keep the compiler output.

### `python` — `MicronautPythonPlugin`
Adds a `python` source directory set per source set compiled by `compile<SourceSet>Python` with the Pyronaut compiler from the `pyronautCompiler` configuration (`io.micronaut:micronaut-inject-python` and `micronaut-context-python` at `micronautBuild.python.compilerVersion`, default the Micronaut version; empty string = declare manually). `Test` tasks run only with `-Ppython-ci`; `-Ppython-ci-shard=<i>/<n>` shards test classes by hash of the top-level class name (`TestShard`). Each applying project's `check` is wired into a root `pythonCheck` task. The C2 JIT arguments are removed for these tests because GraalPy needs the Graal compiler.
