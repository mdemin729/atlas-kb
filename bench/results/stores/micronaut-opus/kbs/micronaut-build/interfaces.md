---
title: Interfaces
summary: What micronaut-build provides (two Maven artifacts, 24 Gradle plugin IDs, DSL extensions, tasks) and consumes (Gradle plugins, Micronaut artifacts injected downstream, GitHub/Sonatype/Develocity endpoints, secrets).
order: 20
sources:
  - micronaut-gradle-plugins/build.gradle.kts
  - micronaut-kotlin-build-plugins/build.gradle.kts
  - gradle/libs.versions.toml
  - buildSrc/src/main/kotlin/io.micronaut.build.internal.gradle-plugin.gradle.kts
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/utils/GithubApiUtils.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MavenCentralPublishTask.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautSharedSettingsPlugin.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautDevelocityPlugin.java
  - .github/workflows/gradle.yml
  - .github/workflows/release.yml
provides:
  - kind: package
    name: "io.micronaut.build.internal:micronaut-gradle-plugins"
    note: Core internal Gradle plugin suite for Micronaut repositories
  - kind: package
    name: "io.micronaut.build.internal:micronaut-kotlin-build-plugins"
    note: Kotlin, Kapt and KSP companion plugins
  - kind: other
    name: "io.micronaut.build.shared.settings"
    note: Gradle settings plugin ID
  - kind: other
    name: "io.micronaut.build.internal.aot-module"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.base"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.base-module"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.binary-compatibility-check"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.bom"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.common"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.dependency-updates"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.develocity"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.docs"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.java-base"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.kotlin-base"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.module"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.nullaway"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.parent"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.parent-publishing"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.publishing"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.python"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.quality-checks"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.quality-reporting"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.version-catalog-updates"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.kotlin"
    note: Gradle plugin ID (micronaut-kotlin-build-plugins)
  - kind: other
    name: "io.micronaut.build.internal.kotlin-kapt"
    note: Gradle plugin ID (micronaut-kotlin-build-plugins)
  - kind: other
    name: "io.micronaut.build.internal.kotlin-ksp"
    note: Gradle plugin ID (micronaut-kotlin-build-plugins)
consumes:
  - kind: package
    name: "org.apache.commons:commons-lang3"
  - kind: package
    name: "org.apache.commons:commons-text"
  - kind: package
    name: "org.yaml:snakeyaml"
  - kind: package
    name: "org.grails:grails-gdoc-engine"
  - kind: package
    name: "org.asciidoctor:asciidoctorj"
  - kind: package
    name: "org.jsoup:jsoup"
  - kind: package
    name: "org.tomlj:tomlj"
  - kind: package
    name: "org.apache.maven:maven-model-builder"
  - kind: package
    name: "com.diffplug.spotless:spotless-plugin-gradle"
  - kind: package
    name: "com.adarshr:gradle-test-logger-plugin"
  - kind: package
    name: "io.github.gradle-nexus:publish-plugin"
  - kind: package
    name: "org.sonarsource.scanner.gradle:sonarqube-gradle-plugin"
  - kind: package
    name: "org.graalvm.buildtools:native-gradle-plugin"
  - kind: package
    name: "com.gradle:develocity-gradle-plugin"
  - kind: package
    name: "com.gradle:common-custom-user-data-gradle-plugin"
  - kind: package
    name: "org.nosphere.gradle.github:gradle-github-actions-plugin"
  - kind: package
    name: "me.champeau.gradle:japicmp-gradle-plugin"
  - kind: package
    name: "me.champeau.gradle.includegit:plugin"
  - kind: package
    name: "org.sonatype.gradle.plugins:scan-gradle-plugin"
  - kind: package
    name: "net.ltgt.errorprone:net.ltgt.errorprone.gradle.plugin"
  - kind: package
    name: "org.jetbrains.kotlin.jvm:org.jetbrains.kotlin.jvm.gradle.plugin"
  - kind: package
    name: "org.jetbrains.kotlin.kapt:org.jetbrains.kotlin.kapt.gradle.plugin"
  - kind: package
    name: "com.google.devtools.ksp:com.google.devtools.ksp.gradle.plugin"
  - kind: package
    name: "io.micronaut:micronaut-core-bom"
    note: Platform added to downstream modules (micronaut-bom for Micronaut <= 3)
  - kind: package
    name: "io.micronaut:micronaut-inject"
    note: api dependency added by the module plugin
  - kind: package
    name: "io.micronaut:micronaut-inject-java"
    note: annotation processor added by the module plugin
  - kind: package
    name: "io.micronaut:micronaut-inject-groovy"
    note: testCompileOnly / processing dependency added by the common plugin
  - kind: package
    name: "io.micronaut:micronaut-context"
    note: added by the aot-module plugin
  - kind: package
    name: "io.micronaut:micronaut-module-info"
    note: compileOnly when module descriptors are generated (Micronaut 5+)
  - kind: package
    name: "io.micronaut:micronaut-inject-python"
    note: Pyronaut compiler (python plugin)
  - kind: package
    name: "io.micronaut:micronaut-context-python"
    note: Pyronaut compiler (python plugin)
  - kind: package
    name: "io.micronaut.aot:micronaut-aot-core"
    note: added by the aot-module plugin
  - kind: package
    name: "io.micronaut.docs:micronaut-docs-asciidoc-config-props"
    note: annotation processor added by the module plugin
  - kind: package
    name: "io.micronaut.test:micronaut-test-spock"
  - kind: package
    name: "io.micronaut.test:micronaut-test-junit5"
  - kind: package
    name: "io.micronaut.test:micronaut-test-bom"
    note: imported as the mnTest version catalog
  - kind: package
    name: "io.micronaut.logging:micronaut-logging-bom"
    note: imported as the mnLogging version catalog
  - kind: package
    name: "org.spockframework:spock-core"
  - kind: package
    name: "com.uber.nullaway:nullaway"
  - kind: package
    name: "com.google.errorprone:error_prone_core"
  - kind: http-endpoint
    name: "GET /repos/{owner}/{repo}/tags"
    note: GitHub REST API, used for the docs releases dropdown
  - kind: http-endpoint
    name: "POST /api/v1/publisher/upload"
    note: Maven Central Publisher API (central.sonatype.com)
  - kind: http-endpoint
    name: "POST /api/v1/publisher/status"
    note: Maven Central Publisher API deployment status polling
  - kind: service
    name: "api.github.com"
  - kind: service
    name: "central.sonatype.com"
  - kind: service
    name: "ossrh-staging-api.central.sonatype.com"
  - kind: service
    name: "repo1.maven.org"
  - kind: service
    name: "develocity.micronaut.io"
  - kind: service
    name: "sonarcloud.io"
  - kind: other
    name: "micronaut-projects/github-actions/pre-release"
    note: GitHub Action used by the release workflow
  - kind: other
    name: "micronaut-projects/github-actions/post-release"
    note: GitHub Action used by the release workflow
---

# Interfaces

micronaut-build exposes no network API. Its boundary is (a) the Maven artifacts and Gradle plugin IDs that other Micronaut repositories put on their build classpath, plus the DSL and tasks those plugins add, and (b) the libraries, artifacts and HTTP services the plugins use when a downstream build runs.

## Provides

### Published artifacts and plugin IDs

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.build.internal:micronaut-gradle-plugins` | Core plugin jar; also embeds `grails-doc-files.jar` (guide templates) | `micronaut-gradle-plugins/build.gradle.kts:58`, `buildSrc/src/main/kotlin/io.micronaut.build.internal.gradle-plugin.gradle.kts:14` |
| package | `io.micronaut.build.internal:micronaut-kotlin-build-plugins` | Kotlin plugins; depends on the core jar | `micronaut-kotlin-build-plugins/build.gradle.kts` |
| Gradle plugin (settings) | `io.micronaut.build.shared.settings` | `MicronautSharedSettingsPlugin` | `micronaut-gradle-plugins/build.gradle.kts:110` |
| Gradle plugin | `io.micronaut.build.internal.aot-module` | `io.micronaut.build.aot.MicronautAotModulePlugin` | `micronaut-gradle-plugins/build.gradle.kts:88` |
| Gradle plugin | `io.micronaut.build.internal.base` | `MicronautBasePlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.base-module` | `MicronautBaseModulePlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.binary-compatibility-check` | `compat.MicronautBinaryCompatibilityPlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.bom` | `MicronautBomPlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.common` | `MicronautBuildCommonPlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.dependency-updates` | `MicronautDependencyUpdatesPlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.develocity` | `MicronautDevelocityPlugin` (settings-level) | same file |
| Gradle plugin | `io.micronaut.build.internal.docs` | `MicronautDocsPlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.java-base` | `MicronautBuildJavaBasePlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.kotlin-base` | `MicronautBuildKotlinBasePlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.module` | `MicronautModulePlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.nullaway` | `MicronautNullAwayPlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.parent` | `MicronautParentPlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.parent-publishing` | `MicronautParentPublishingPlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.publishing` | `MicronautPublishingPlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.python` | `python.MicronautPythonPlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.quality-checks` | `MicronautQualityChecksParticipantPlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.quality-reporting` | `MicronautQualityReportingAggregatorPlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.version-catalog-updates` | `catalogs.MicronautVersionCatalogUpdatePlugin` | same file |
| Gradle plugin | `io.micronaut.build.internal.kotlin`, `…kotlin-kapt`, `…kotlin-ksp` | Apply `org.jetbrains.kotlin.jvm` / `kotlin-kapt` / `com.google.devtools.ksp` plus `kotlin-base` | `micronaut-kotlin-build-plugins/build.gradle.kts:8` |

The README also mentions `io.micronaut.build.internal.convention-test-library`; that ID is **not** defined in this repository (it belongs to downstream `buildSrc` conventions).

### DSL extensions

| Kind | Name | Details | Evidence |
|---|---|---|---|
| Settings extension | `micronautBuild` (`MicronautBuildSettingsExtension`) | `useStandardizedProjectNames`, `importMicronautCatalog()`, `importMicronautCatalog(alias)`, `importMicronautCatalogFromGAV(gav)`, `addSnapshotRepository()`, `requiresDevelopmentVersion(repo, branch)`, cache flags | `micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautBuildSettingsExtension.java` |
| Project extension | `micronautBuild` (`MicronautBuildExtension`) | `javaVersion`, `testJavaVersion`, `checkstyleVersion`, `enableProcessing`, `enableBom`, `nullAway`, `testFramework`, `useToolchains`, `bomSuppressions`, `resolutionStrategy {}`; nested `binaryCompatibility`, `descriptor`, `nativeImageProperties`, `python`, `aot` | `micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautBuildExtension.java` |
| Project extension | `micronautBom` (`MicronautBomExtension`) | BOM/catalog generation and inlining options | `micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/pom/MicronautBomExtension.java` |
| Project extension | `micronautNullAway` | Error Prone checks/options | `micronaut-gradle-plugins/src/main/java/io/micronaut/build/nullaway/MicronautNullAwayExtension.java` |

### Tasks added to downstream builds (selection)

| Task | Plugin | Purpose |
|---|---|---|
| `japiCmp`, `findBaseline` | binary-compatibility-check | Binary compatibility report against previous release |
| `checkVersionCatalogCompatibility` | binary-compatibility-check (on BOMs) | Catalog regression check |
| `checkPom`, `checkBom` | base-module / bom | Validate generated POMs |
| `preReleaseCheck` | publishing | Hook for pre-release checks |
| `prepareBundle`, `publishToMavenCentral`, `cleanRepo` | parent-publishing | Maven Central Publisher API upload |
| `docs`, `publishGuide`, `assembleDocs`, `zipDocs`, `createReleasesDropdown`, `javadoc` (aggregated) | docs | User guide build |
| `updateVersionCatalogs`, `useLatestVersions` | version-catalog-updates | Catalog version bumps |
| `generateMicronautDescriptor` | base-module (via `MicronautModuleInfoPlugin`) | Micronaut 5+ module descriptor |
| `generateNativeImageProperties` | base | `native-image.properties` generation |
| `compilePython`, `pythonCheck` | python | Pyronaut compilation and Python CI aggregation |
| `desugarLambdas` | base-module (opt-in) | Lambda desugaring trial |
| `testCodeCoverageReport`, `jacocoTestReport` | quality-reporting | Aggregated Jacoco |
| `allDeps` | common | Dependency report |

### Outgoing Gradle variants

`ConfigurationPropertiesPlugin` exposes `configurationPropertiesElements` and `individualConfigurationPropertiesElements` (Category `documentation`, Usage `configuration-properties` / `individual-configuration-properties`) consumed by the root docs project (`micronaut-gradle-plugins/src/main/java/io/micronaut/build/docs/ConfigurationPropertiesPlugin.java:78`).

## Consumes

### Libraries on the plugin classpath

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `org.apache.commons:commons-lang3`, `org.apache.commons:commons-text` | String utilities | `gradle/libs.versions.toml:43` |
| package | `org.yaml:snakeyaml` | YAML TOC, config conversion | `gradle/libs.versions.toml:52` |
| package | `org.grails:grails-gdoc-engine` | Legacy gdoc engine for guides | `gradle/libs.versions.toml:49` |
| package | `org.asciidoctor:asciidoctorj` | Asciidoc rendering, macros | `gradle/libs.versions.toml:40` |
| package | `org.jsoup:jsoup` | HTML post-processing | `gradle/libs.versions.toml:41` |
| package | `org.tomlj:tomlj` | Version catalog parsing | `gradle/libs.versions.toml:58` |
| package | `org.apache.maven:maven-model-builder` | Effective-POM building for BOM inlining | `gradle/libs.versions.toml:61` |
| package | `com.diffplug.spotless:spotless-plugin-gradle` | License headers | `micronaut-gradle-plugins/build.gradle.kts:18` |
| package | `com.adarshr:gradle-test-logger-plugin` | Test logging | same |
| package | `io.github.gradle-nexus:publish-plugin` | OSSRH staging | same |
| package | `org.sonarsource.scanner.gradle:sonarqube-gradle-plugin` | Sonar | same |
| package | `org.graalvm.buildtools:native-gradle-plugin` | GraalVM | same |
| package | `com.gradle:develocity-gradle-plugin`, `com.gradle:common-custom-user-data-gradle-plugin` | Build scans, cache | same |
| package | `org.nosphere.gradle.github:gradle-github-actions-plugin` | Applied to root project with Develocity | same |
| package | `me.champeau.gradle:japicmp-gradle-plugin` | `japiCmp` task | same |
| package | `me.champeau.gradle.includegit:plugin` | `requiresDevelopmentVersion` source dependencies | same |
| package | `org.sonatype.gradle.plugins:scan-gradle-plugin` | OSS Index scanning | same |
| package | `net.ltgt.errorprone:net.ltgt.errorprone.gradle.plugin` | NullAway integration | same |
| package | `org.jetbrains.kotlin.jvm:…gradle.plugin`, `org.jetbrains.kotlin.kapt:…gradle.plugin`, `com.google.devtools.ksp:…gradle.plugin` | Kotlin artifact only | `micronaut-kotlin-build-plugins/build.gradle.kts:17` |

### Artifacts the plugins add to downstream builds

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-core-bom` / `io.micronaut:micronaut-bom` | Platform on `globalBoms`; `micronaut-bom` when Micronaut major ≤ 3 | `micronaut-gradle-plugins/src/main/java/io/micronaut/build/BomSupport.java`, `MicronautBuildCommonPlugin.groovy:63` |
| package | `io.micronaut:micronaut-inject`, `io.micronaut:micronaut-inject-java`, `io.micronaut.docs:micronaut-docs-asciidoc-config-props` | api / annotationProcessor | `micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautModulePlugin.groovy:30` |
| package | `io.micronaut:micronaut-inject-groovy` | testCompileOnly; annotationProcessor if `enableProcessing` | `MicronautBuildCommonPlugin.groovy:59` |
| package | `org.spockframework:spock-core`, `io.micronaut.test:micronaut-test-spock` / `org.junit.jupiter:*`, `io.micronaut.test:micronaut-test-junit5` | per `testFramework` (SPOCK default, JUNIT6) | `MicronautModulePlugin.groovy:34` |
| package | `net.bytebuddy:byte-buddy`, `org.objenesis:objenesis`, `ch.qos.logback:logback-classic` | test deps | `MicronautBuildCommonPlugin.groovy:86` |
| package | `io.micronaut:micronaut-module-info` | compileOnly for descriptor generation | `micronaut-gradle-plugins/src/main/java/io/micronaut/build/info/MicronautModuleInfoPlugin.java:78` |
| package | `io.micronaut.aot:micronaut-aot-core`, `io.micronaut:micronaut-context` | AOT modules | `micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/aot/MicronautAotModulePlugin.java:45` |
| package | `io.micronaut:micronaut-inject-python`, `io.micronaut:micronaut-context-python` | `pyronautCompiler` configuration | `micronaut-gradle-plugins/src/main/java/io/micronaut/build/python/MicronautPythonPlugin.java:82` |
| package | `io.micronaut.test:micronaut-test-bom`, `io.micronaut.logging:micronaut-logging-bom` | Imported as `mnTest`, `mnLogging` catalogs | `MicronautBuildSettingsExtension.java:232` |
| package | `com.uber.nullaway:nullaway`, `com.google.errorprone:error_prone_core` | `errorprone` configuration | `micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautNullAwayPlugin.groovy:28` |
| package | `org.fusesource.jansi:jansi:1.14` | `documentation` configuration of docs projects | `micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautDocsPlugin.groovy:76` |

### External services and endpoints

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /repos/{owner}/{repo}/tags` on `api.github.com` | Releases dropdown; base URL overridable with system property `github.api.base.url`; Basic auth from `GH_USERNAME`/`GH_TOKEN_PUBLIC_REPOS_READONLY` | `micronaut-gradle-plugins/src/main/java/io/micronaut/build/utils/GithubApiUtils.java:46` |
| http-endpoint | `POST /api/v1/publisher/upload`, `POST /api/v1/publisher/status` on `central.sonatype.com` | Bundle upload and status polling (every 30 s, ≤100 times) | `micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MavenCentralPublishTask.java:88` |
| service | `ossrh-staging-api.central.sonatype.com/service/local/` | Nexus staging (overridable via `SONATYPE_REPO_URI`) | `MicronautSharedSettingsPlugin.java:228` |
| service | `central.sonatype.com/repository/maven-snapshots/` | Snapshot repository (overridable via `SONATYPE_SNAPSHOT_REPO_URI`) | `MicronautSharedSettingsPlugin.java:229` |
| service | `repo1.maven.org/maven2` | `maven-metadata.xml` for baseline discovery | `micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/compat/MicronautBinaryCompatibilityPlugin.java:258` |
| service | `repo.maven.apache.org/maven2` and project repositories | POM existence checks (`PomDownloader`) and catalog update metadata | `micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/pom/PomCheckerUtils.java:45` |
| service | `develocity.micronaut.io` | Build scans and remote build cache | `MicronautDevelocityPlugin.java:144`, `settings.gradle.kts:9` |
| service | `sonarcloud.io` | Default `sonar.host.url`, organization `micronaut-projects` | `MicronautQualityReportingAggregatorPlugin.java:56` |
| service | `https://github.com/micronaut-projects/<name>.git` | Source dependency via includegit | `MicronautBuildSettingsExtension.java:377` |
| other | `micronaut-projects/github-actions/pre-release`, `…/post-release` | Release workflow actions | `.github/workflows/release.yml:27` |

### Configuration and secrets (names only)

| Name | Read by | Purpose |
|---|---|---|
| `SONATYPE_USERNAME` / `sonatypeOssUsername`, `SONATYPE_PASSWORD` / `sonatypeOssPassword` | publishing, shared.settings, parent-publishing | Sonatype credentials |
| `GPG_KEY_ID` / `signing.keyId`, `GPG_PASSWORD` / `signing.password`, `secring.gpg` file, `GPG_FILE` (CI) | publishing | Signing |
| `GRADLE_ENTERPRISE_ACCESS_KEY` / `DEVELOCITY_ACCESS_KEY` | develocity | Remote cache push |
| `GH_USERNAME`, `GH_TOKEN_PUBLIC_REPOS_READONLY` | `GithubApiUtils`, functional tests | GitHub API auth |
| `SONAR_TOKEN` | quality plugins | Enables Sonar configuration |
| `OSS_INDEX_USERNAME` / `ossIndexUsername`, `OSS_INDEX_PASSWORD` / `ossIndexPassword` | `SonatypeConfigurationPlugin` | OSS Index |
| `io.micronaut.publishing.uri`, `.username`, `.password`, `.allowInsecureProtocol` (system props) | publishing | Extra "External" Maven repository |
| `USE_GRADLE_TOOLCHAINS`, `GITHUB_ACTIONS`, `CI`, `PREDICTIVE_TEST_SELECTION`, `MICRONAUT_TEST_USE_VENDOR` | various | Environment detection |
| Gradle props: `projectVersion`, `projectGroup`, `projectGroupId`, `title`, `projectDesc`, `projectUrl`, `githubSlug`, `developers`, `micronautVersion`, `micronautPublish`, `skipSigning`, `localCache`, `remoteCache`, `cachePush`, `develocity.enabled`, `publishScanOnDemand`, `override.<catalog>.<alias>`, `override.file.<catalog>`, `micronautBuild.desugarLambdas`, `python-ci`, `python-ci-shard`, `createReleaseDropdown`, `micronaut.jacoco.enabled`, `micronaut.build.findBaseline.maxAttempts` | various | Build behaviour |
