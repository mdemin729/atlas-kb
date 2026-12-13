---
title: Integration
summary: Contracts between the parts - shared Maven artifacts, BOMs, Gradle plugin ids, SPIs and the Launch REST API - with provider, consumers and confidence, ending with the interfaces that could not be matched.
order: 30
sources:
  - micronaut-build/interfaces.md
  - micronaut-gradle-plugin/interfaces.md
  - micronaut-platform/interfaces.md
  - micronaut-starter/interfaces.md
  - micronaut-sourcegen/interfaces.md
  - micronaut-test/interfaces.md
  - micronaut-openapi/interfaces.md
  - micronaut-json-schema/interfaces.md
---

# Integration

The parts exchange Maven coordinates and Gradle plugin ids. There are no queues, topics or shared databases between them. The only HTTP API is the Launch REST API, and no other part in this system calls it.

## Shared libraries and BOMs (confirmed)

| Contract | Provider | Consumers | Notes |
|---|---|---|---|
| `io.micronaut.test:micronaut-test-bom` | `micronaut-test` ([interfaces](../micronaut-test/interfaces.md)) | `micronaut-build` (imported as the `mnTest` catalog), `micronaut-platform` (a `boms-*` import) | [build interfaces](../micronaut-build/interfaces.md), [platform interfaces](../micronaut-platform/interfaces.md) |
| `io.micronaut.test:micronaut-test-spock`, `micronaut-test-junit5` | `micronaut-test` | `micronaut-build` (module plugin picks one via `testFramework`) | [build interfaces](../micronaut-build/interfaces.md) |
| `io.micronaut.platform:micronaut-platform` | `micronaut-platform` ([interfaces](../micronaut-platform/interfaces.md)) | `micronaut-gradle-plugin` (BOM imported into user builds, source of the `mn` catalog), `micronaut-starter` (BOM for version resolution) | [gradle-plugin interfaces](../micronaut-gradle-plugin/interfaces.md), [starter interfaces](../micronaut-starter/interfaces.md) |
| `io.micronaut.openapi:micronaut-openapi-generator` | `micronaut-openapi` ([interfaces](../micronaut-openapi/interfaces.md)) | `micronaut-gradle-plugin` (`io.micronaut.openapi` plugin) | Entry point `MicronautCodeGeneratorEntryPoint`; generator names `java-micronaut-client`, `java-micronaut-server`, `kotlin-micronaut-client`, `kotlin-micronaut-server` |
| `io.micronaut.jsonschema:micronaut-json-schema-generator` | `micronaut-json-schema` ([interfaces](../micronaut-json-schema/interfaces.md)) | `micronaut-gradle-plugin` (`io.micronaut.jsonschema` plugin) | Added to the generator classpath |
| `io.micronaut.sourcegen:micronaut-sourcegen-generator` | `micronaut-sourcegen` ([interfaces](../micronaut-sourcegen/interfaces.md)) | `micronaut-json-schema` (generator emits Java/Kotlin through SourceGen) | [json-schema architecture](../micronaut-json-schema/architecture.md) |

## Gradle plugin ids and settings plugin

| Contract | Provider | Consumers | Confidence |
|---|---|---|---|
| `io.micronaut.build.shared.settings` and `io.micronaut.build.internal.{bom,common,module,docs,publishing,...}` | `micronaut-build` | `micronaut-platform` (shared settings 8.2.3, `io.micronaut.build.internal.bom`), `micronaut-test` (`test-bom`), `micronaut-openapi` (bom, binary-compatibility-check, `openapi-*` conventions), `micronaut-json-schema` (`micronautBuild` extension) | confirmed |
| Same ids | `micronaut-build` | `micronaut-sourcegen`, `micronaut-gradle-plugin`, `micronaut-starter` | inferred; sourcegen and gradle-plugin say "Micronaut build plugins/conventions", starter says only "convention plugins" |
| `io.micronaut.application`, `io.micronaut.library`, `io.micronaut.docker`, `io.micronaut.graalvm`, `io.micronaut.aot`, `io.micronaut.test-resources`, `io.micronaut.openapi`, `io.micronaut.jsonschema`, `io.micronaut.platform.catalog`, ... | `micronaut-gradle-plugin` | End-user builds, outside this system | no consumer inside the system |
| `io.micronaut.jsonschema.records` (Gradle plugin id) | `micronaut-json-schema` | none inside the system | unmatched; distinct from `io.micronaut.jsonschema` provided by `micronaut-gradle-plugin` |

`micronaut-build` documents that its plugins are "not intended to be used in user's projects" ([build architecture](../micronaut-build/architecture.md)), so the user-facing plugin family is `micronaut-gradle-plugin`.

## SPIs

| SPI | Defined by | Implemented or consumed by | Source |
|---|---|---|---|
| `io.micronaut.inject.visitor.TypeElementVisitor` | Micronaut core (outside the system) | `micronaut-sourcegen` (six visitors), `micronaut-openapi` (eight visitors), `micronaut-json-schema` (`JsonSchemaVisitor`) | [sourcegen interfaces](../micronaut-sourcegen/interfaces.md), [openapi architecture](../micronaut-openapi/architecture.md), [json-schema architecture](../micronaut-json-schema/architecture.md) |
| `io.micronaut.sourcegen.generator.SourceGenerator` | `micronaut-sourcegen` | Backends in the same repository (Java, Kotlin, bytecode) | [sourcegen architecture](../micronaut-sourcegen/architecture.md) |
| `TestExecutionListener`, `TestMethodInterceptor`, `TestPropertyProviderFactory` | `micronaut-test` | Other Micronaut modules (for example Data transactions), outside the system | [test architecture](../micronaut-test/architecture.md) |
| `SchemaDiscoveryProvider`, `ConfigurationRule` | `micronaut-json-schema` | In-repo providers | [json-schema interfaces](../micronaut-json-schema/interfaces.md) |

## HTTP API: Launch

Provider `micronaut-starter` (`launch.micronaut.io`): `GET /versions`, `/application-types[/{type}[/features[/{lang}]]]`, `/create/{type}/{name}`, `/{name}.zip`, `/preview/{type}/{name}`, `/diff/{type}/{name}`, `/diff/{type}/feature/{feature}`, `/select-options/`. Consumers are the separate Launch UI, curl and IDE plugins, all outside the system. Details: [starter interfaces](../micronaut-starter/interfaces.md).

Starter consumes `analytics` (`POST /analytics/report`) and GitHub (`github-api-v3`: `POST /user/repos`, `PUT /repos/{owner}/{repo}/actions/secrets/{secretName}`, `GET /repos/{owner}/{repo}/actions/runs`; `github-oauth`). These are external services with no provider among the sources.

## Management endpoints

`micronaut-json-schema` provides `GET /configurationerrors` and `GET /injecterrors` (needs `micronaut-management`) and the CLI `ConfigurationJsonSchemaValidatorCli`; no source consumes them.

## Unmatched interfaces

Consumed, with no provider in this system (external Micronaut repositories or third parties):

| Consumer | Interfaces |
|---|---|
| `micronaut-build` | `micronaut-core-bom`, `micronaut-inject`, `micronaut-inject-java`, `micronaut-inject-groovy`, `micronaut-aot-core`, `micronaut-docs-asciidoc-config-props`, `micronaut-logging-bom`, Pyronaut `micronaut-inject-python` and `micronaut-context-python`; services `develocity.micronaut.io`, `repo1.maven.org`, Sonatype staging and snapshot endpoints |
| `micronaut-gradle-plugin` | AOT artifacts (`micronaut-aot-api`, `-core`, `-std-optimizers`, `-cli`), Test Resources artifacts (`-build-tools`, `-client`, `-core`, `-server`), `gradle-docker-plugin`, `native-gradle-plugin`, `goomph`, `tomlj`, OpenRewrite plugin, optional Shadow plugin, Docker daemon |
| `micronaut-platform` | ~70 module BOMs (core, data, security, serde, kafka, grpc, aws, gcp, azure, and others), `junit-bom`, `jna`, `lombok`, `spock-core`, `micronaut-maven-plugin`, `native-maven-plugin`, Develocity, SonarCloud, Maven Central. It lists `micronaut-test-resources-bom` among the module BOMs, but `micronaut-test-resources` is not one of the sources |
| `micronaut-starter` | GitHub endpoints and services, `analytics`, `rocker-runtime`, `picocli`, `jgit`, `java-diff-utils`, `snakeyaml`, `micronaut-http-client`, `micronaut-serde-jackson` |
| `micronaut-sourcegen` | `micronaut-core-processor`, ASM, KotlinPoet |
| `micronaut-test` | `micronaut-inject`, `micronaut-context`, `micronaut-http-server`, JUnit, Spock, Kotest, REST Assured, Netty, ByteBuddy, Micronaut Data JDBC, R2DBC SPI |
| `micronaut-openapi` | `micronaut-core`, `micronaut-http`, `micronaut-inject`, `micronaut-views-freemarker`, Swagger models, annotations and parser, `org.openapitools:openapi-generator`, Jackson, `cdn.jsdelivr.net` |
| `micronaut-json-schema` | `micronaut-inject`, `micronaut-json-core`, `micronaut-management`, `micronaut-serde-jackson`, `com.networknt:json-schema-validator`, `maven-plugin-api`, Oracle Database (JDBC) |

Provided, with no consumer among the sources:

| Provider | Interfaces |
|---|---|
| `micronaut-build` | `micronaut-gradle-plugins` and `micronaut-kotlin-build-plugins` artifacts (consumed through buildscript classpaths of repositories, which are only partly visible here), plugin ids `io.micronaut.build.internal.*` |
| `micronaut-gradle-plugin` | All `io.micronaut.gradle:micronaut-*-plugin` artifacts and plugin ids (consumed by end users) |
| `micronaut-json-schema` | `-annotations`, `-common`, `-processor`, `-validator`, `-validator-networknt`, `-configuration-validator`, `-gradle-plugin`, `-maven-plugin`, `-bom`, plus the endpoints and CLI above |
| `micronaut-openapi` | `micronaut-openapi`, `-annotations`, `-common`, `-adoc`, `-bom` |
| `micronaut-platform` | `io.micronaut.platform:micronaut-parent` (for Maven users) |
| `micronaut-sourcegen` | `-bom`, `-generator-bytecode`, `-generator-bytecode-jdk`, `-generator-kotlin`, `-bytecode-writer-jdk`, `SourceGenerator` SPI |
| `micronaut-starter` | `mn` CLI, the Launch endpoints, `micronaut-starter-core` |
| `micronaut-test` | `-core`, `-kotest5`, `-netty-leak`, `-rest-assured`, `-type-pollution` |
