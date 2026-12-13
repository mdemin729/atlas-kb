---
title: Interfaces
summary: Published Gradle plugin artifacts and plugin IDs micronaut-build provides, and the Maven artifacts, services, tokens and Micronaut BOMs its plugins consume.
order: 20
sources:
  - micronaut-gradle-plugins/build.gradle.kts
  - micronaut-kotlin-build-plugins/build.gradle.kts
  - buildSrc/src/main/kotlin/io.micronaut.build.internal.gradle-plugin.gradle.kts
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautSharedSettingsPlugin.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautDevelocityPlugin.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBuildCommonPlugin.groovy
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautModulePlugin.groovy
  - .github/workflows/gradle.yml
provides:
  - kind: package
    name: "io.micronaut.build.internal:micronaut-gradle-plugins"
    note: Main internal Gradle plugin suite on Maven Central
  - kind: package
    name: "io.micronaut.build.internal:micronaut-kotlin-build-plugins"
    note: Kotlin, KAPT and KSP companion plugins
  - kind: other
    name: "io.micronaut.build.internal.common"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.module"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.bom"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.docs"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.internal.publishing"
    note: Gradle plugin ID
  - kind: other
    name: "io.micronaut.build.shared.settings"
    note: Gradle settings plugin ID
consumes:
  - kind: package
    name: "io.micronaut:micronaut-core-bom"
    note: Platform enforced via globalBoms (artifact id chosen by coreBomArtifactId, may be micronaut-bom for older versions)
  - kind: package
    name: "io.micronaut:micronaut-inject-java"
    note: Annotation processor added by the module plugin
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-inject-groovy"
  - kind: package
    name: "io.micronaut.docs:micronaut-docs-asciidoc-config-props"
  - kind: package
    name: "io.micronaut.test:micronaut-test-spock"
  - kind: package
    name: "io.micronaut.test:micronaut-test-junit5"
  - kind: package
    name: "io.micronaut.test:micronaut-test-bom"
    note: Imported as the mnTest version catalog
  - kind: package
    name: "io.micronaut.logging:micronaut-logging-bom"
    note: Imported as the mnLogging version catalog
  - kind: package
    name: "io.micronaut.aot:micronaut-aot-core"
  - kind: package
    name: "io.micronaut:micronaut-inject-python"
  - kind: package
    name: "io.micronaut:micronaut-context-python"
  - kind: service
    name: "develocity.micronaut.io"
    note: Develocity server for build scans and remote cache
  - kind: service
    name: "https://repo1.maven.org/maven2"
    note: Default base repository for finding the binary-compat baseline
  - kind: service
    name: "https://ossrh-staging-api.central.sonatype.com/service/local/"
    note: Sonatype staging endpoint used for publishing
  - kind: service
    name: "https://central.sonatype.com/repository/maven-snapshots/"
    note: Snapshot repository
---

# Interfaces

micronaut-build exposes Gradle plugins, not network endpoints. It has no HTTP server, topics or databases.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.build.internal:micronaut-gradle-plugins` | Group `io.micronaut.build.internal`, version from `projectVersion` in `gradle.properties` (8.2.9 at this commit). Also bundles `grails-doc-files.jar` | `buildSrc/src/main/kotlin/io.micronaut.build.internal.gradle-plugin.gradle.kts`, `micronaut-gradle-plugins/build.gradle.kts` |
| package | `io.micronaut.build.internal:micronaut-kotlin-build-plugins` | Depends on the main suite | `micronaut-kotlin-build-plugins/build.gradle.kts` |
| other | Plugin IDs `io.micronaut.build.internal.{aot-module,base,base-module,binary-compatibility-check,bom,common,dependency-updates,develocity,docs,java-base,kotlin-base,module,nullaway,parent,parent-publishing,publishing,python,quality-checks,quality-reporting,version-catalog-updates}` | Full list with classes in [Plugin catalog](components/plugin-catalog.md) | `micronaut-gradle-plugins/build.gradle.kts:88` |
| other | `io.micronaut.build.shared.settings` | Settings plugin | `micronaut-gradle-plugins/build.gradle.kts:110` |
| other | Plugin IDs `io.micronaut.build.internal.{kotlin,kotlin-kapt,kotlin-ksp}` | Kotlin plugins | `micronaut-kotlin-build-plugins/build.gradle.kts:8` |
| other | Extensions `micronautBuild`, `micronautBom`, settings `micronautBuild` | Configuration DSL | `MicronautBuildExtension.java`, `MicronautBuildSettingsExtension.java` |
| other | Gradle tasks (e.g. `japiCmp`, `checkBom`, `docs`, `publishGuide`, `updateVersionCatalogs`, `pythonCheck`) | Added to consumer builds | [Plugin catalog](components/plugin-catalog.md) |
| other | Generated class `io.micronaut.build.utils.DefaultVersions` | Default versions baked from the catalog; Kotlin has `io.micronaut.build.kotlin.DefaultVersions` | `micronaut-gradle-plugins/build.gradle.kts:70` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-core-bom` (or older BOM id) | Added as a platform to `globalBoms` at the version of `micronaut` | `MicronautBuildCommonPlugin.groovy:69` |
| package | `io.micronaut:micronaut-inject-java`, `micronaut-inject`, `micronaut-inject-groovy` | Added to consumer modules | `MicronautModulePlugin.groovy:30`, `MicronautBuildCommonPlugin.groovy:61` |
| package | `io.micronaut.docs:micronaut-docs-asciidoc-config-props` | Annotation processor for config docs | `MicronautModulePlugin.groovy:31` |
| package | `io.micronaut.test:micronaut-test-spock` / `micronaut-test-junit5` | Chosen by `testFramework` | `MicronautModulePlugin.groovy:39` |
| package | `io.micronaut.test:micronaut-test-bom`, `io.micronaut.logging:micronaut-logging-bom` | Version catalogs `mnTest`, `mnLogging` | `MicronautBuildSettingsExtension.java:232` |
| package | `io.micronaut.aot:micronaut-aot-core` (+ test fixtures) | AOT modules | `MicronautAotModulePlugin.java:57` |
| package | `io.micronaut:micronaut-inject-python`, `micronaut-context-python` | Pyronaut compiler, default for `python` plugin | `README.md` |
| package | `org.spockframework:spock-core`, `org.junit.jupiter:junit-jupiter-api`, `net.bytebuddy:byte-buddy`, `org.objenesis:objenesis`, `ch.qos.logback:logback-classic` | Test dependencies injected into consumers | `MicronautBuildCommonPlugin.groovy:83-94` |
| other | Gradle plugin ecosystem: Spotless, test-logger, Nexus publish, Sonar, GraalVM native build tools, Develocity, japicmp, includegit, Error Prone | Bundled as `implementation` of the plugin jar | `micronaut-gradle-plugins/build.gradle.kts:12` |
| service | `develocity.micronaut.io` | Default server of the `develocity` plugin | `MicronautDevelocityPlugin.java:144` |
| service | `https://repo1.maven.org/maven2` | Baseline lookup by `findBaseline` | `MicronautBinaryCompatibilityPlugin.java:258` |
| service | `https://ossrh-staging-api.central.sonatype.com/service/local/`, `https://central.sonatype.com/repository/maven-snapshots/` | Overridable by `SONATYPE_REPO_URI` / `SONATYPE_SNAPSHOT_REPO_URI` | `MicronautSharedSettingsPlugin.java:228` |
| service | GitHub (tags API, `https://github.com/micronaut-projects/<name>.git`) | Release dropdown, `requiresDevelopmentVersion` | `GitHubApiService.java`, `MicronautBuildSettingsExtension.java:377` |

### Configuration and secrets (names only)

`SONATYPE_USERNAME`, `SONATYPE_PASSWORD` (or `sonatypeOssUsername`/`sonatypeOssPassword`), `GPG_KEY_ID`, `GPG_PASSWORD`, `GPG_FILE` (CI only), `GRADLE_ENTERPRISE_ACCESS_KEY` / `DEVELOCITY_ACCESS_KEY`, `SONAR_TOKEN`, `GH_TOKEN_PUBLIC_REPOS_READONLY`, `GH_USERNAME`, `MICRONAUT_TEST_USE_VENDOR`, `USE_GRADLE_TOOLCHAINS`. Gradle properties read from the consumer: `projectVersion`, `projectGroup`, `projectDesc`, `title`, `projectUrl`, `githubSlug`, `developers`, `micronautVersion`, `skipSigning`, `micronautPublish`, `skipDocumentation`, `develocity.enabled`, `localCache`, `remoteCache`, `cachePush`, `python-ci`.
