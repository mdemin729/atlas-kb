---
title: Settings plugins
summary: How io.micronaut.build.shared.settings and the develocity plugin configure a Micronaut build at settings time — version detection, catalog imports, project renaming, Nexus publishing, build cache and scans.
order: 30
sources:
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautSharedSettingsPlugin.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautBuildSettingsPlugin.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautBuildSettingsExtension.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautDevelocityPlugin.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/catalogs/internal/LenientVersionCatalogParser.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/utils/IncludedBuildSupport.java
---

# Settings plugins

Every Micronaut repository applies `io.micronaut.build.shared.settings` in its `settings.gradle`. It is the entry point that loads the whole plugin suite into the settings classloader and prepares global state before any project script runs.

## Plugins involved

| Class | ID | Role |
|---|---|---|
| `MicronautSharedSettingsPlugin` | `io.micronaut.build.shared.settings` | Orchestrator; applies the two below |
| `MicronautBuildSettingsPlugin` | (none; applied programmatically) | Applies `me.champeau.gradle.igp.IncludeGitPlugin` and creates the `micronautBuild` settings extension |
| `MicronautDevelocityPlugin` | `io.micronaut.build.internal.develocity` | Develocity build scans, remote cache, GitHub Actions plugin |

## What `MicronautSharedSettingsPlugin.apply` does

Source: `micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautSharedSettingsPlugin.java:68`.

1. Registers the shared `InternalStateCheckingService` with `registeredByProjectPlugin = false` (proves the settings plugin ran; project plugins register the same service with `true`).
2. Applies `MicronautBuildSettingsPlugin` and `MicronautDevelocityPlugin`.
3. **Publishing setup** (`applyPublishingPlugin`): once projects are loaded, sets every project's `version` from the `projectVersion` Gradle property (default `undefined`) and `group` from `projectGroup`. If `SONATYPE_USERNAME`/`SONATYPE_PASSWORD` (or the `sonatypeOss*` system properties) are non-empty, applies `io.github.gradle-nexus.publish-plugin` to the root project and creates a `sonatype` repository: staging URL from `SONATYPE_REPO_URI` (default `https://ossrh-staging-api.central.sonatype.com/service/local/`), snapshots from `SONATYPE_SNAPSHOT_REPO_URI`, a fixed staging profile ID constant, and `useStaging` false for `-SNAPSHOT` versions.
4. **Project renaming** (`configureProjectNames`): if `micronautBuild.useStandardizedProjectNames = true`, prefixes every non-root project name with `micronaut-` unless its name starts with one of `nonStandardProjectNamePrefixes` (default `micronaut-`, `test-suite`) or its path starts with `nonStandardProjectPathPrefixes` (default `:examples:`). Otherwise logs a large warning recommending the switch.
5. **Unique names**: after loading, throws `InvalidUserCodeException` if two projects share a name.
6. Adds an extra property `micronautVersion` to every project that lacks one, from the extension's detected Micronaut version.
7. **Writes `micronaut-build-version`** into `gradle.properties` of `buildSrc` and `build-logic` (and any extra `micronautBuildVersionDirectories`) so that included convention builds compile against the same plugin version. Paths must be root-relative and must not escape the settings root, including via symlinks; the file is only rewritten when the value changes.

## The `micronautBuild` settings extension

Source: `micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautBuildSettingsExtension.java`.

### Version detection without a catalog
At settings time the `libs` catalog does not exist yet, so the constructor parses every `gradle/*.versions.toml` with `LenientVersionCatalogParser` and looks up versions `micronaut`, `micronaut-test`, `micronaut-logging`. If absent, it falls back to Gradle properties `micronautVersion`, `micronautTestVersion`, `micronautLoggingVersion`; test and logging fall back further to the generated `DefaultVersions`.

### Catalog version overrides
For every version catalog, Gradle properties `override.<catalogName>.<alias>=<version>` and a file referenced by `override.file.<catalogName>` (lines `alias=version`) override catalog versions. This is how a build can be tested against different dependency versions without editing the TOML.

### Public methods

| Method | Effect |
|---|---|
| `importMicronautCatalog()` | Creates catalog `mn` from `io.micronaut:micronaut-core-bom:<micronautVersion>` (or `micronaut-bom` for ≤3), and after settings evaluation `mnTest` from `io.micronaut.test:micronaut-test-bom` and `mnLogging` from `io.micronaut.logging:micronaut-logging-bom` unless already declared (then warns that the manual declaration can be removed). Adds `mavenCentral()` with `RepositoriesMode.PREFER_PROJECT` once. |
| `importMicronautCatalog(String alias)` | Looks up a library alias in the local TOML, builds its GAV and imports it as a catalog named `mn` + CamelCase of the artifact without `micronaut-` / `-bom` (e.g. `micronaut-aws-bom` → `mnAws`). |
| `importMicronautCatalogFromGAV(String gav)` | Same naming rule from explicit coordinates. Both refuse `micronaut-platform` / `micronaut-bom` platform BOMs to avoid cycles. |
| `addSnapshotRepository()` | Adds `https://central.sonatype.com/repository/maven-snapshots/`. |
| `requiresDevelopmentVersion(repo, branch)` | Includes `https://github.com/micronaut-projects/<repo>.git` at `branch` as a source build via includegit; on code-ready runs `IncludedBuildSupport.configureIncludedBuildCatalogPublication` to pre-publish the included build's catalog; and adds the `disable.micronaut.version.check` marker extension to every project so the Micronaut version mismatch check in `common` is skipped. |

### Properties

| Property | Default | Meaning |
|---|---|---|
| `useLocalCache` | Gradle prop `localCache`, else `true` | Local build cache |
| `useRemoteCache` | Gradle prop `remoteCache`, else `true` | Develocity remote cache |
| `useStandardizedProjectNames` | `false` | `micronaut-` prefixing |
| `nonStandardProjectPathPrefixes` | `[":examples:"]` | Excluded from renaming |
| `nonStandardProjectNamePrefixes` | `["micronaut-", "test-suite"]` | Excluded from renaming |
| `micronautBuildVersionDirectories` | `["buildSrc", "build-logic"]` | Where `micronaut-build-version` is written |

## Develocity plugin

Source: `micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautDevelocityPlugin.java`.

- Disabled entirely with Gradle property `develocity.enabled=false`.
- Applies the Develocity and Common Custom User Data plugins, but stops configuring if `projectGroup` is set and does not start with `io.micronaut` (third-party users of the plugins don't publish to Micronaut's server).
- Server convention `https://develocity.micronaut.io`. Scans publish on CI or when authenticated; with `publishScanOnDemand=true` only when `--scan` is passed.
- Tags scans with `jdk:<major>`, `vendor:<java.vendor>`, and `Predictive Test Selection` when enabled; records env var `PREDICTIVE_TEST_SELECTION`.
- Applies `org.nosphere.gradle.github` Actions plugin to the root project.
- Build cache (when `org.gradle.caching` is not false): local per `useLocalCache`; remote per `useRemoteCache`, with push when `cachePush` (default: on CI) **and** an access key from `GRADLE_ENTERPRISE_ACCESS_KEY` / `DEVELOCITY_ACCESS_KEY` is present. On CI it prints a small cache status table.

CI detection is `ProviderUtils.guessCI` (`micronaut-gradle-plugins/src/main/java/io/micronaut/build/utils/ProviderUtils.java`).

## Related

- Project-level dependency substitution that relies on `useStandardizedProjectNames` is described in [Module conventions](module-conventions.md#dependency-resolution-conventions).
- The flow is drawn in [Flows](../flows.md#settings-evaluation-of-a-downstream-build).
