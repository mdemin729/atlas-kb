---
title: Interfaces
summary: Gradle plugin ids and Maven artifacts this repository publishes, plus the libraries, tool artifacts, container images and services the plugins pull in at build time.
order: 20
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - buildSrc/src/main/groovy/io/micronaut/internal/build/plugin/MicronautPluginExtension.java
  - minimal-plugin/build.gradle
  - gradle-plugin/build.gradle
  - docker-plugin/build.gradle
  - graalvm-plugin/build.gradle
  - aot-plugin/build.gradle
  - crac-plugin/build.gradle
  - test-resources-plugin/build.gradle
  - openapi-plugin/build.gradle
  - jsonschema-plugin/build.gradle
  - openrewrite-plugin/build.gradle
  - platform-catalog-plugin/build.gradle
  - configuration-validation-plugin/build.gradle
  - minimal-plugin/src/main/java/io/micronaut/gradle/PluginsHelper.java
  - docker-plugin/src/main/java/io/micronaut/gradle/docker/NativeImageDockerfile.java
  - docker-plugin/src/main/java/io/micronaut/gradle/docker/MicronautDockerfile.java
  - crac-plugin/src/main/java/io/micronaut/gradle/crac/MicronautCRaCPlugin.java
  - test-resources-plugin/src/main/java/io/micronaut/gradle/testresources/MicronautTestResourcesPlugin.java
provides:
  - kind: package
    name: "io.micronaut.application"
    note: Gradle plugin id, full application plugin (minimal + Docker + GraalVM + Eclipse APT)
  - kind: package
    name: "io.micronaut.library"
    note: Gradle plugin id, library plugin (minimal library + GraalVM + Eclipse APT)
  - kind: package
    name: "io.micronaut.minimal.application"
  - kind: package
    name: "io.micronaut.minimal.library"
  - kind: package
    name: "io.micronaut.component"
  - kind: package
    name: "io.micronaut.docker"
  - kind: package
    name: "io.micronaut.graalvm"
  - kind: package
    name: "io.micronaut.aot"
  - kind: package
    name: "io.micronaut.crac"
  - kind: package
    name: "io.micronaut.test-resources"
  - kind: package
    name: "io.micronaut.test-resources-consumer"
  - kind: package
    name: "io.micronaut.openapi"
  - kind: package
    name: "io.micronaut.jsonschema"
  - kind: package
    name: "io.micronaut.openrewrite"
  - kind: package
    name: "io.micronaut.configuration.validation"
  - kind: package
    name: "io.micronaut.platform.catalog"
    note: Settings plugin id
  - kind: package
    name: "io.micronaut.gradle:micronaut-gradle-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-minimal-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-docker-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-graalvm-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-aot-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-crac-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-test-resources-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-openapi-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-jsonschema-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-openrewrite-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-configuration-validation-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-platform-catalog-plugin"
consumes:
  - kind: package
    name: "com.bmuschko:gradle-docker-plugin"
  - kind: package
    name: "org.graalvm.buildtools:native-gradle-plugin"
  - kind: package
    name: "com.diffplug.gradle:goomph"
  - kind: package
    name: "io.micronaut.aot:micronaut-aot-api"
  - kind: package
    name: "io.micronaut.aot:micronaut-aot-core"
  - kind: package
    name: "io.micronaut.aot:micronaut-aot-std-optimizers"
  - kind: package
    name: "io.micronaut.aot:micronaut-aot-cli"
  - kind: package
    name: "io.micronaut.testresources:micronaut-test-resources-build-tools"
  - kind: package
    name: "io.micronaut.testresources:micronaut-test-resources-server"
  - kind: package
    name: "io.micronaut.testresources:micronaut-test-resources-client"
  - kind: package
    name: "io.micronaut.testresources:micronaut-test-resources-core"
  - kind: package
    name: "org.openrewrite.rewrite:org.openrewrite.rewrite.gradle.plugin"
  - kind: package
    name: "io.micronaut.openrewrite:micronaut-openrewrite"
  - kind: package
    name: "org.tomlj:tomlj"
  - kind: package
    name: "io.micronaut.platform:micronaut-platform"
    note: BOM added to micronautBoms and source of the mn version catalog
  - kind: package
    name: "io.micronaut.openapi:micronaut-openapi-generator"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-generator"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-configuration-validator"
  - kind: package
    name: "org.jetbrains.kotlin:kotlin-gradle-plugin"
    note: Optional, compileOnly; used only when the user applies Kotlin
  - kind: package
    name: "com.google.devtools.ksp:symbol-processing-gradle-plugin"
    note: Optional, compileOnly
  - kind: package
    name: "com.gradleup.shadow:shadow-gradle-plugin"
    note: Optional, compileOnly
  - kind: service
    name: "eclipse-temurin"
    note: Default JVM Docker base image
  - kind: service
    name: "ghcr.io/graalvm/native-image-community"
  - kind: service
    name: "public.ecr.aws/amazonlinux/amazonlinux"
  - kind: service
    name: "cgr.dev/chainguard/wolfi-base"
  - kind: service
    name: "fnproject/fn-java-fdk"
  - kind: service
    name: "ubuntu:22.04"
    note: Default CRaC base image
  - kind: service
    name: "download.oracle.com/graalvm"
  - kind: service
    name: "api.azul.com"
    note: Queried from inside the CRaC checkpoint Dockerfile
---

# Interfaces

This repository is a set of Gradle plugins, so what crosses its boundary is: plugin ids and Maven artifacts it publishes; the Gradle DSL and task names those plugins add to user builds; and the artifacts, images and services the plugins fetch while a user's build runs. It exposes no HTTP endpoints, topics or databases.

## Provides

### Published plugins and artifacts

Plugin ids are built by `MicronautPluginExtension.register` as `"io.micronaut." + alias` (`buildSrc/src/main/groovy/io/micronaut/internal/build/plugin/MicronautPluginExtension.java:32`). Artifacts are group `io.micronaut.gradle` (`gradle.properties`) with standardized names `micronaut-<dir>` (`settings.gradle`, `useStandardizedProjectNames`). Published to the Gradle Plugin Portal by `publishPlugins` (`.github/workflows/release.yml`).

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.application` | `MicronautApplicationPlugin`; applies minimal application, Docker, GraalVM, Eclipse APT | `gradle-plugin/build.gradle` |
| package | `io.micronaut.library` | `MicronautLibraryPlugin`; minimal library, GraalVM, Eclipse APT | `gradle-plugin/build.gradle` |
| package | `io.micronaut.minimal.application` | `MicronautMinimalApplicationPlugin`; `application` + component plugin, no Docker/GraalVM | `minimal-plugin/build.gradle` |
| package | `io.micronaut.minimal.library` | `MicronautMinimalLibraryPlugin`; `java-library` + component plugin | `minimal-plugin/build.gradle` |
| package | `io.micronaut.component` | `MicronautComponentPlugin`; shared base for library/app | `minimal-plugin/build.gradle` |
| package | `io.micronaut.docker` | `MicronautDockerPlugin` | `docker-plugin/build.gradle` |
| package | `io.micronaut.graalvm` | `MicronautGraalPlugin` | `graalvm-plugin/build.gradle` |
| package | `io.micronaut.aot` | `MicronautAotPlugin` | `aot-plugin/build.gradle` |
| package | `io.micronaut.crac` | `MicronautCRaCPlugin` | `crac-plugin/build.gradle` |
| package | `io.micronaut.test-resources` | `MicronautTestResourcesPlugin` | `test-resources-plugin/build.gradle` |
| package | `io.micronaut.test-resources-consumer` | `MicronautTestResourcesConsumerPlugin` | `test-resources-plugin/build.gradle` |
| package | `io.micronaut.openapi` | `MicronautOpenAPIPlugin` | `openapi-plugin/build.gradle` |
| package | `io.micronaut.jsonschema` | `MicronautJSONSchemaPlugin` | `jsonschema-plugin/build.gradle` |
| package | `io.micronaut.openrewrite` | `MicronautOpenRewritePlugin` | `openrewrite-plugin/build.gradle` |
| package | `io.micronaut.configuration.validation` | `MicronautConfigurationValidationPlugin` | `configuration-validation-plugin/build.gradle` |
| package | `io.micronaut.platform.catalog` | `MicronautCatalogSettingsPlugin` (a `Plugin<Settings>`) | `platform-catalog-plugin/build.gradle` |
| package | `io.micronaut.gradle:micronaut-<module>` | One jar per module (12 artifacts, listed in frontmatter) | `settings.gradle`, `build.gradle` (javadoc deps) |

### Gradle DSL (extensions)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| other | `micronaut { }` | `MicronautExtension`: `version`, `runtime`, `testRuntime`, `serialization`, `processing { }`, `importMicronautPlatform`, `ignoredAutomaticDependencies`, `enableNativeImage`, `incrementalNativeBuild`, `additionalFilesToWatch`, plus per-module version properties (`core`, `data`, `serde`, `aws`, …) | `minimal-plugin/src/main/java/io/micronaut/gradle/MicronautExtension.java` |
| other | `micronaut.docker`, `micronaut.dockerImages` | `DockerExtension.useCopyLink`; container of `MicronautDockerImage` | `docker-plugin/src/main/java/io/micronaut/gradle/docker/MicronautDockerPlugin.java` |
| other | `micronaut.nativeLambda` | `NativeLambdaExtension` (`lambdaRuntime`, `lambdaRuntimeClassName`) | `graalvm-plugin/src/main/java/io/micronaut/gradle/graalvm/MicronautGraalPlugin.java` |
| other | `micronaut.aot` | `AOTExtension` / `AOTOptimizations` | `aot-plugin/src/main/java/io/micronaut/gradle/aot/AOTOptimizations.java` |
| other | `micronaut.crac` | `CRaCConfiguration` | `crac-plugin/src/main/java/io/micronaut/gradle/crac/CRaCConfiguration.java` |
| other | `micronaut.testResources` | `TestResourcesConfiguration` | `test-resources-plugin/src/main/java/io/micronaut/gradle/testresources/TestResourcesConfiguration.java` |
| other | `micronaut.openapi`, `micronaut.jsonschema`, `micronaut.configurationValidation`, `micronaut.openrewrite` | Generator/tool extensions | see [Generator and tooling plugins](components/generator-and-tooling-plugins.md) |

### Gradle tasks (CLI surface via `./gradlew <task>`)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| cli | `inspectRuntimeClasspath` | Classpath sanity check, report in `build/reports/inspectRuntimeClasspath.txt` | `MicronautComponentPlugin.java` |
| cli | `runFunction` | Google Cloud Function invoker (runtime `GOOGLE_FUNCTION`) | `MicronautMinimalApplicationPlugin.java` |
| cli | `buildLayers`, `dockerfile`, `dockerBuild`, `dockerPush`, `runnerJar` | JVM image (prefixed with image name for non-`main` images) | `MicronautDockerPlugin.java` |
| cli | `dockerfileNative`, `dockerBuildNative`, `dockerPushNative`, `dockerPrepareContext`, `buildNativeLayersTask` | Native image (when GraalVM plugin applied) | `MicronautDockerPlugin.java` |
| cli | `buildNativeLambda`, `createLambdaContainer`, `destroyLambdaContainer` | Extract `/function/function.zip` for runtime `LAMBDA_PROVIDED` | `MicronautDockerPlugin.java` |
| cli | `prepareJitOptimizations`, `prepareNativeOptimizations`, `writeJitAOTConfig`, `writeNativeAOTConfig`, `optimizedJitJar`, `optimizedNativeJar`, `optimizedRun`, `createAotSampleConfigurationFiles` | AOT | `MicronautAotPlugin.java` |
| cli | `nativeOptimizedCompile` | GraalVM binary named `optimized` | `MicronautAotPlugin.java:271` |
| cli | `checkpointScripts`, `checkpointDockerfile`, `checkpointBuildImage`, `checkpointCreateContainer`, `checkpointDockerRun`, `checkpointAwaitSuccess`, `checkpointRemoveContainer`, `dockerfileCrac`, `dockerBuildCrac`, `dockerPushCrac` | CRaC | `MicronautCRaCPlugin.java` |
| cli | `startTestResourcesService`, `stopTestResourcesService`, `internalStartTestResourcesService`, `copyTestResourceServerConfig` | Test Resources | `MicronautTestResourcesPlugin.java`, `MicronautTestResourcesConsumerPlugin.java` |
| cli | `generate<Name>OpenApiApis`, `generate<Name>OpenApiModels` | OpenAPI server/client generation | `DefaultOpenApiExtension.java:387` |
| cli | `generatingSourcesFrom<Name>` | JSON Schema generation | `DefaultJSONSchemaExtension.java:117` |
| cli | `configurationValidation(Report)`, `runConfigurationValidation(Report)`, `testConfigurationValidation(Report)` | Config validation | `MicronautConfigurationValidationPlugin.java` |

### Variant published between projects

| Kind | Name | Details | Evidence |
|---|---|---|---|
| other | Usage attribute `micronaut.test.resources` | Consumable configuration `testresourcesSettingsElements` carries the server settings directory to `io.micronaut.test-resources-consumer` projects | `MicronautTestResourcesPlugin.java:82` |

## Consumes

### Libraries on the plugin classpath

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `com.bmuschko:gradle-docker-plugin` | `api` of docker-plugin; provides `Dockerfile`, `DockerBuildImage`, container tasks | `docker-plugin/build.gradle` |
| package | `org.graalvm.buildtools:native-gradle-plugin` | `api` of graalvm-plugin (`NativeImagePlugin`) | `graalvm-plugin/build.gradle` |
| package | `com.diffplug.gradle:goomph` | `AptEclipsePlugin` | `gradle-plugin/build.gradle` |
| package | `io.micronaut.aot:micronaut-aot-api`, `-core`, `-std-optimizers`, `-cli` | aot-plugin `implementation`; also resolved at the user's chosen version into `aotOptimizerRuntimeClasspath` | `aot-plugin/build.gradle`, `MicronautAotPlugin.java:391` |
| package | `io.micronaut.testresources:micronaut-test-resources-build-tools` | `ServerUtils`, `TestResourcesClasspath`, `VersionInfo` | `test-resources-plugin/build.gradle` |
| package | `org.openrewrite.rewrite:org.openrewrite.rewrite.gradle.plugin` | `RewritePlugin` | `openrewrite-plugin/build.gradle` |
| package | `org.tomlj:tomlj` | Parses `gradle/libs.versions.toml` and override files | `platform-catalog-plugin/build.gradle` |
| package | Kotlin, KSP, Shadow Gradle plugins | `compileOnly` (`libs.bundles.optionalPlugins`, `libs.shadowPlugin`) | `minimal-plugin/build.gradle` |

### Artifacts resolved into user builds

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.platform:micronaut-platform` | BOM added as `platform(...)` to `micronautBoms`; catalog `mn` in settings plugin | `PluginsHelper.java:49`, `MicronautCatalogSettingsPlugin.java:63` |
| package | `io.micronaut:micronaut-inject-java`, `micronaut-inject`, `micronaut-inject-groovy`, `micronaut-inject-kotlin`, `micronaut-graal` | Automatic processor/implementation deps | `PluginsHelper.java`, `MicronautGraalPlugin.java:205` |
| package | Runtime deps per `micronaut.runtime` (e.g. `io.micronaut:micronaut-http-server-netty`, `io.micronaut.aws:micronaut-function-aws-api-proxy`) | See [minimal-plugin](components/minimal-plugin.md) | `MicronautRuntimeDependencies.java` |
| package | `io.micronaut.testresources:micronaut-test-resources-server`, `-client`, `-core`, `-server-thin` | Server/client classpaths | `MicronautTestResourcesPlugin.java:99,127,290` |
| package | `io.micronaut.openapi:micronaut-openapi-generator` | `openApiGenerator` configuration | `MicronautOpenAPIPlugin.java:53` |
| package | `io.micronaut.jsonschema:micronaut-json-schema-generator` | `jsonSchemaGenerator` configuration | `MicronautJSONSchemaPlugin.java:53` |
| package | `io.micronaut.jsonschema:micronaut-json-schema-configuration-validator` | `configurationValidator` configuration | `MicronautConfigurationValidationPlugin.java:98` |
| package | `io.micronaut.openrewrite:micronaut-openrewrite` | Default recipes, version `+`; overridable via system property `mn.openrewrite.recipes.coords` | `MicronautOpenRewritePlugin.java:14` |
| package | `com.google.cloud.functions.invoker:java-function-invoker:1.0.0-beta2` | `invoker` configuration for `runFunction` | `MicronautMinimalApplicationPlugin.java:242` |

### Container images and remote services

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `eclipse-temurin` | Default JVM base, tag `25-jre`/`21-jre`/`17-jre` from target compatibility | `MicronautDockerfile.java:29,243` |
| service | `ghcr.io/graalvm/native-image-community` | Native builder stage, tag `<jdk>-ol<oraclelinux>` | `NativeImageDockerfile.java:504` |
| service | `public.ecr.aws/amazonlinux/amazonlinux` | Lambda native base image | `NativeImageDockerfile.java:66` |
| service | `cgr.dev/chainguard/wolfi-base` | Default native runtime base image | `NativeImageDockerfile.java:860` |
| service | `fnproject/fn-java-fdk` | Oracle Function stages | `MicronautDockerfile.java:133`, `NativeImageDockerfile.java:576` |
| service | `ubuntu:22.04` | CRaC default base image | `MicronautCRaCPlugin.java:47` |
| service | `download.oracle.com/graalvm` | GraalVM JDK tarball downloaded inside Lambda native builder | `NativeImageDockerfile.java:78` |
| service | `api.azul.com` | Zulu CRaC JDK metadata lookup inside checkpoint Dockerfile | `CRaCCheckpointDockerfile.java:194` |
| service | Docker daemon | Via `DockerRemoteApiPlugin` (`com.bmuschko`) | `MicronautDockerPlugin.java:59` |
| service | Maven Central, Sonatype snapshots `https://s01.oss.sonatype.org/content/repositories/snapshots/` | Added by catalog plugin when no repositories are declared (snapshots only for `-SNAPSHOT`) | `MicronautCatalogSettingsPlugin.java:54` |

### Configuration read from the user's build

| Kind | Name | Details | Evidence |
|---|---|---|---|
| other | `micronautVersion` (Gradle/project property), catalogs `mn`/`libs` versions `micronaut.platform`/`micronaut` | Micronaut version lookup order | `PluginsHelper.findMicronautVersion` |
| other | `micronaut.runtime` project property | Overrides `micronaut.runtime` | `PluginsHelper.resolveRuntime` |
| other | `graalvm.native.incremental` | Experimental layered native builds | `MicronautGraalPlugin.java:160` |
| other | `io.micronaut.graalvm.rich.output` system property | Native rich output | `MicronautGraalPlugin.java:43` |
| other | `shared.test.resources` / `SHARED_TEST_RESOURCES`, `SHARED_TEST_RESOURCES_NAMESPACE`, `micronaut.test-resources.server.port` | Test Resources sharing and port | `MicronautTestResourcesPlugin.java:119,304` |
| other | `gradle/<catalog>-override.versions.toml` | Version overrides for the `mn` catalog | `MicronautCatalogSettingsPlugin.java:38` |
