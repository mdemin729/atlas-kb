---
title: Plugin catalog
summary: Every published plugin ID, the implementation class behind it, what it configures, and the micronautBuild extension options consumers set.
order: 20
sources:
  - micronaut-gradle-plugins/build.gradle.kts
  - micronaut-kotlin-build-plugins/build.gradle.kts
  - README.md
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautBuildExtension.java
---

# Plugin catalog

Plugin IDs are declared with `definePlugin(...)` in the `micronautBuildPlugin` block of each plugin project's build file; the prefix is `io.micronaut.build.internal.` (except `io.micronaut.build.shared.settings`). Change IDs only there (`AGENTS.md`).

## Plugins in `micronaut-gradle-plugins`

| ID suffix | Implementation class | Purpose |
|---|---|---|
| `common` | `io.micronaut.build.MicronautBuildCommonPlugin` | Java/Groovy, Micronaut BOM platform, IDEA, Spotless license headers, test logger, Micronaut version-mismatch check |
| `base` | `MicronautBasePlugin` | Registers the `micronautBuild` extension |
| `base-module` | `MicronautBaseModulePlugin` | Base module setup; also hosts the lambda-desugaring trial |
| `module` | `MicronautModulePlugin` | Standard module: `micronaut-inject-java` annotation processor, `micronaut-inject` API, Spock/JUnit 6 test deps |
| `aot-module` | `io.micronaut.build.aot.MicronautAotModulePlugin` | AOT code-generator module; disables BOM and processing, adds `io.micronaut.aot:micronaut-aot-core` |
| `bom` | `MicronautBomPlugin` | Java platform + version catalog publication, see [BOM and catalogs](bom-and-version-catalogs.md) |
| `binary-compatibility-check` | `compat.MicronautBinaryCompatibilityPlugin` | `japiCmp` against the previous release; `checkVersionCatalogCompatibility` for BOMs |
| `publishing` | `MicronautPublishingPlugin` | Maven publication, POM metadata, signing |
| `parent-publishing` | `MicronautParentPublishingPlugin` | Root-project publishing conventions |
| `parent` | `MicronautParentPlugin` | Root-project conventions |
| `docs` | `MicronautDocsPlugin` | Guide, config reference, javadoc aggregation, docs zip, see [Docs engine](docs-engine.md) |
| `dependency-updates` | `MicronautDependencyUpdatesPlugin` | `com.github.ben-manes.versions` wiring |
| `version-catalog-updates` | `catalogs.MicronautVersionCatalogUpdatePlugin` | `updateVersionCatalogs`, `useLatestVersions`; root project only |
| `develocity` | `MicronautDevelocityPlugin` | Settings plugin: build scans, remote cache |
| `java-base` / `kotlin-base` | `MicronautBuildJavaBasePlugin` / `MicronautBuildKotlinBasePlugin` | Compile defaults (`-parameters`, UTF-8, test JVM args, Develocity test retry) |
| `nullaway` | `MicronautNullAwayPlugin` | NullAway / Error Prone, enabled with `micronautBuild.nullAway` |
| `quality-checks` | `MicronautQualityChecksParticipantPlugin` | Checkstyle, Jacoco, Sonar properties |
| `quality-reporting` | `MicronautQualityReportingAggregatorPlugin` | Root-only aggregation of quality reports |
| `python` | `python.MicronautPythonPlugin` | Pyronaut compile tasks, test sharding |
| `shared.settings` (`io.micronaut.build.shared.settings`) | `MicronautSharedSettingsPlugin` | Settings: project naming, version/group, Nexus publishing, Develocity |

Other implementation-only plugins (not exposed by ID in the build file): `graalvm.NativeImageSupportPlugin`, `docs.ConfigurationPropertiesPlugin`, `docs.JavadocAggregatorPlugin`, `info.MicronautModuleInfoPlugin`, `SonatypeConfigurationPlugin`.

## Plugins in `micronaut-kotlin-build-plugins`

| ID | Class |
|---|---|
| `io.micronaut.build.internal.kotlin` | `io.micronaut.build.kotlin.MicronautBuildKotlinPlugin` |
| `io.micronaut.build.internal.kotlin-kapt` | `MicronautBuildKotlinKaptPlugin` |
| `io.micronaut.build.internal.kotlin-ksp` | `MicronautBuildKotlinKspPlugin` |

Published as `io.micronaut.build.internal:micronaut-kotlin-build-plugins`.

## `micronautBuild` extension

Defined in `MicronautBuildExtension` (defaults in constructor):

| Property | Default |
|---|---|
| `javaVersion` | 25 |
| `testJavaVersion` | current JDK major |
| `checkstyleVersion` | `DefaultVersions.CHECKSTYLE_VERSION` |
| `dependencyUpdatesPattern` | `(?i).+(-|\.?)(b|M|RC|Dev)\d?.*` |
| `enforcedPlatform` | false (setting it true throws in `common`) |
| `enableProcessing` | false (adds `-Amicronaut.processing.group/module`) |
| `enableBom` | true |
| `nullAway` | false |
| `testFramework`, `useToolchains`, `bomSuppressions`, `resolutionStrategy { }` | no default in constructor |

Settings-side extension `MicronautBuildSettingsExtension`: `useLocalCache`, `useRemoteCache`, `useStandardizedProjectNames` (prefixes projects with `micronaut-`, skipping `test-suite-` and `:examples:`), `micronautBuildVersionDirectories` (default `buildSrc`, `build-logic`), `importMicronautCatalog()` (creates `mn`, `mnTest`, `mnLogging` catalogs), `importMicronautCatalogFromGAV`, `addSnapshotRepository()`, `requiresDevelopmentVersion(project, branch)` (git include of an upstream repo).

## Notable behaviours

- **Version check:** `common` fails resolution if `io.micronaut:micronaut-core` resolves to a different major.minor than the project's declared Micronaut version, unless the `disable.micronaut.version.check` extension is set (done automatically by `requiresDevelopmentVersion`).
- **Version override:** Gradle properties `override.<catalog>.<alias>=<version>` or `override.file.<catalog>` rewrite catalog versions at settings time.
- **Publishing disabled** for projects whose name contains `doc` (not `adoc`) or `example`, or with `-PmicronautPublish=false`.
- **Lambda desugaring (trial, #956):** `-PmicronautBuild.desugarLambdas=true|core,inject` adds a `desugarLambdas` task whose output `jar` packs (`desugar/internal/DesugarLambdas.java`); requires JDK 25+.
