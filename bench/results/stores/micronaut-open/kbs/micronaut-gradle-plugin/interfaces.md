---
title: Interfaces
summary: Gradle plugins and Maven artifacts this repository publishes, and the libraries, Gradle plugins, tools and configuration inputs it consumes.
order: 15
provides:
  - kind: package
    name: "io.micronaut.gradle:micronaut-minimal-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-gradle-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-docker-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-graalvm-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-aot-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-test-resources-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-openapi-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-jsonschema-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-configuration-validation-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-crac-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-openrewrite-plugin"
  - kind: package
    name: "io.micronaut.gradle:micronaut-platform-catalog-plugin"
  - kind: other
    name: "io.micronaut.application"
    note: Gradle plugin id
  - kind: other
    name: "io.micronaut.library"
    note: Gradle plugin id
  - kind: other
    name: "io.micronaut.docker"
    note: Gradle plugin id
  - kind: other
    name: "io.micronaut.graalvm"
    note: Gradle plugin id
  - kind: other
    name: "io.micronaut.aot"
    note: Gradle plugin id
  - kind: other
    name: "io.micronaut.test-resources"
    note: Gradle plugin id
  - kind: other
    name: "io.micronaut.test-resources-consumer"
    note: Gradle plugin id
  - kind: other
    name: "io.micronaut.openapi"
    note: Gradle plugin id
  - kind: other
    name: "io.micronaut.jsonschema"
    note: Gradle plugin id
  - kind: other
    name: "io.micronaut.configuration.validation"
    note: Gradle plugin id
  - kind: other
    name: "io.micronaut.crac"
    note: Gradle plugin id
  - kind: other
    name: "io.micronaut.openrewrite"
    note: Gradle plugin id
  - kind: other
    name: "io.micronaut.platform.catalog"
    note: Gradle settings plugin id
  - kind: other
    name: "io.micronaut.minimal.application"
    note: Gradle plugin id
  - kind: other
    name: "io.micronaut.minimal.library"
    note: Gradle plugin id
  - kind: other
    name: "io.micronaut.component"
    note: Gradle plugin id
consumes:
  - kind: package
    name: "io.micronaut.platform:micronaut-platform"
    note: BOM imported into user builds; version from micronaut extension
  - kind: package
    name: "com.bmuschko:gradle-docker-plugin"
  - kind: package
    name: "org.graalvm.buildtools:native-gradle-plugin"
  - kind: package
    name: "com.diffplug.gradle:goomph"
  - kind: package
    name: "org.tomlj:tomlj"
  - kind: package
    name: "org.openrewrite.rewrite:org.openrewrite.rewrite.gradle.plugin"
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
    name: "io.micronaut.testresources:micronaut-test-resources-client"
  - kind: package
    name: "io.micronaut.testresources:micronaut-test-resources-server"
  - kind: package
    name: "io.micronaut.testresources:micronaut-test-resources-core"
  - kind: package
    name: "io.micronaut.openapi:micronaut-openapi-generator"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-generator"
  - kind: package
    name: "com.gradleup.shadow:shadow-gradle-plugin"
    note: optional, compileOnly
  - kind: service
    name: "Docker daemon"
    note: used by docker tasks at execution time
---

# Interfaces

The repository exposes no network endpoints. Its boundary is: Gradle plugin ids and Maven artifacts it publishes, and the libraries/plugins/tools it uses.

## Provides

All artifacts use group `io.micronaut.gradle`; artifact ids follow the standardised project names (`micronaut-<module>`), which is how the root `build.gradle` references them (`project(":micronaut-docker-plugin")`). Plugin ids are `io.micronaut.<alias>` (`buildSrc/.../MicronautPluginExtension.java:40`). Group coordinates were inferred from `buildSrc` and the pom rewrite checking `io.micronaut.gradle`; the published group is not literally declared in the files read.

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.gradle:micronaut-minimal-plugin` | Shared core, minimal app/library plugins | `minimal-plugin/build.gradle` |
| package | `io.micronaut.gradle:micronaut-gradle-plugin` | `application`, `library` plugins | `gradle-plugin/build.gradle` |
| package | `io.micronaut.gradle:micronaut-docker-plugin` | Docker plugin | `docker-plugin/build.gradle` |
| package | `io.micronaut.gradle:micronaut-graalvm-plugin` | GraalVM plugin | `graalvm-plugin/build.gradle` |
| package | `io.micronaut.gradle:micronaut-aot-plugin` | AOT plugin | `aot-plugin/build.gradle` |
| package | `io.micronaut.gradle:micronaut-test-resources-plugin` | Test resources plugins | `test-resources-plugin/build.gradle` |
| package | `io.micronaut.gradle:micronaut-openapi-plugin` | OpenAPI generation | `openapi-plugin/build.gradle` |
| package | `io.micronaut.gradle:micronaut-jsonschema-plugin` | JSON Schema generation | `jsonschema-plugin/build.gradle` |
| package | `io.micronaut.gradle:micronaut-configuration-validation-plugin` | Config validation | `configuration-validation-plugin/build.gradle` |
| package | `io.micronaut.gradle:micronaut-crac-plugin` | CRaC images | `crac-plugin/build.gradle` |
| package | `io.micronaut.gradle:micronaut-openrewrite-plugin` | OpenRewrite helper | `openrewrite-plugin/build.gradle` |
| package | `io.micronaut.gradle:micronaut-platform-catalog-plugin` | Settings plugin for `mn` catalog | `platform-catalog-plugin/build.gradle` |
| other | Gradle plugin ids (`io.micronaut.application`, `.library`, `.docker`, `.graalvm`, `.aot`, `.test-resources`, `.test-resources-consumer`, `.openapi`, `.jsonschema`, `.configuration.validation`, `.crac`, `.openrewrite`, `.platform.catalog`, `.minimal.application`, `.minimal.library`, `.component`) | Applied in user builds | each module `build.gradle` |
| other | `micronaut { }` extension and tasks | `dockerBuild`, `buildLayers`, `nativeCompile` wiring, `startTestResourcesService`, `configurationValidation`, `generate*OpenApiApis`, etc. | see components pages |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.platform:micronaut-platform` | BOM, and `mn` catalog source | `gradle/libs.versions.toml`, `MicronautCatalogSettingsPlugin.java:63` |
| package | `com.bmuschko:gradle-docker-plugin` | Docker tasks (`api` of docker-plugin) | `docker-plugin/build.gradle` |
| package | `org.graalvm.buildtools:native-gradle-plugin` | Native image build | `graalvm-plugin/build.gradle` |
| package | `com.diffplug.gradle:goomph` | Eclipse APT support | `gradle-plugin/build.gradle` |
| package | `org.tomlj:tomlj` | Parse platform catalog | `platform-catalog-plugin/build.gradle` |
| package | `org.openrewrite.rewrite:org.openrewrite.rewrite.gradle.plugin` | OpenRewrite | `openrewrite-plugin/build.gradle` |
| package | `io.micronaut.aot:micronaut-aot-api`, `-core`, `-std-optimizers`, `-cli` | AOT engine | `aot-plugin/build.gradle` |
| package | `io.micronaut.testresources:micronaut-test-resources-build-tools` | Server utilities (`ServerUtils`) | `test-resources-plugin/build.gradle` |
| package | `io.micronaut.testresources:micronaut-test-resources-client`, `-server`, `-core` | Added to user build configurations by version | `MicronautTestResourcesPlugin.java:99,127,128` |
| package | `io.micronaut.openapi:micronaut-openapi-generator` | Added to generator classpath | `MicronautOpenAPIPlugin.java:53` |
| package | `io.micronaut.jsonschema:micronaut-json-schema-generator` | Generator classpath | `jsonschema-plugin/build.gradle` |
| package | `com.gradleup.shadow:shadow-gradle-plugin` | Optional; configured if applied | `minimal-plugin/build.gradle` |
| service | Docker daemon | Image build/push, CRaC, lambda container | `docker-plugin/.../MicronautDockerPlugin.java` |
| other | Gradle properties/env: `micronautVersion`, `graalvm.native.incremental`, `shared.test.resources`, `SHARED_TEST_RESOURCES`, `SHARED_TEST_RESOURCES_NAMESPACE`, system props `micronaut.test-resources.server.port`, `io.micronaut.graalvm.rich.output` | Configuration inputs | respective plugin classes |

Optional Kotlin, KSP and Kotlin all-open plugins are `compileOnly` and not listed as consumed (`libs.bundles.optionalPlugins`). Runtime dependencies added to user projects (e.g. `io.micronaut:micronaut-inject-groovy`, `io.micronaut:micronaut-runtime-osx`) are decided by `MicronautRuntimeDependencies`, not fully enumerated here.
