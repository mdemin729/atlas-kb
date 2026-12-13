---
title: Integration
summary: Contracts between the parts of Micronaut build and tooling - published Maven artifacts, Gradle plugin ids, HTTP endpoints and CLI - with provider, consumers, and the interfaces that could not be matched.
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

The system has no queues, topics or shared databases. Parts talk through Maven coordinates, Gradle plugin ids and one HTTP API. Relationships between parts are listed in [Containers](containers.md).

## Shared libraries and BOMs (matched, confirmed)

| Contract | Provider | Consumers | Notes |
|---|---|---|---|
| `io.micronaut.platform:micronaut-platform` (BOM) | [micronaut-platform](../micronaut-platform/interfaces.md) | [micronaut-gradle-plugin](../micronaut-gradle-plugin/interfaces.md) (imported into user builds, source of the `mn` catalog), [micronaut-starter](../micronaut-starter/interfaces.md) (version resolution) | The Gradle version catalog is published alongside; exact coordinates not determined from the repository |
| `io.micronaut.test:micronaut-test-bom` | [micronaut-test](../micronaut-test/interfaces.md) | [micronaut-build](../micronaut-build/interfaces.md) (as the `mnTest` catalog), [micronaut-platform](../micronaut-platform/interfaces.md) (imported BOM) | Built with `io.micronaut.build.internal.bom` |
| `io.micronaut.test:micronaut-test-junit5`, `micronaut-test-spock` | micronaut-test | micronaut-build (`MicronautModulePlugin` picks one by `testFramework`) | Added to every Micronaut module build |
| `io.micronaut.openapi:micronaut-openapi-generator` | [micronaut-openapi](../micronaut-openapi/interfaces.md) | micronaut-gradle-plugin (`io.micronaut.openapi` plugin) | Entry point `MicronautCodeGeneratorEntryPoint` |
| `io.micronaut.jsonschema:micronaut-json-schema-generator` | [micronaut-json-schema](../micronaut-json-schema/interfaces.md) | micronaut-gradle-plugin (`io.micronaut.jsonschema` plugin) | |
| `io.micronaut.sourcegen:micronaut-sourcegen-generator` | [micronaut-sourcegen](../micronaut-sourcegen/interfaces.md) | micronaut-json-schema | Generated types carry `@Serdeable` and `@JsonSchema` |

## Gradle plugin contracts

| Contract | Provider | Intended consumers | Confidence |
|---|---|---|---|
| `io.micronaut.build.internal.{common,module,bom,docs,publishing,...}`, `io.micronaut.build.shared.settings` | micronaut-build (`io.micronaut.build.internal:micronaut-gradle-plugins`, `-kotlin-build-plugins`) | `buildSrc` and `settings.gradle` of micronaut-platform, -test, -openapi, -json-schema, -sourcegen | confirmed from the consumer side; no `consumes` entry exists, so the name join did not show it |
| `io.micronaut.application`, `io.micronaut.library`, `docker`, `graalvm`, `aot`, `test-resources`, `openapi`, `jsonschema`, `configuration.validation`, `crac`, `openrewrite`, `platform.catalog` | micronaut-gradle-plugin (`io.micronaut.gradle:micronaut-*-plugin`) | End-user builds; no part of this system declares itself a consumer | not applicable |

## HTTP and CLI contracts

| Contract | Provider | Consumers |
|---|---|---|
| Launch REST API (`GET /versions`, `/application-types[/{type}[/features[/{lang}]]]`, `/create/{type}/{name}`, `/{name}.zip`, `/preview/{type}/{name}`, `/diff/{type}/{name}`, `/diff/{type}/feature/{feature}`, `/select-options/`) at `launch.micronaut.io` | [micronaut-starter](../micronaut-starter/interfaces.md) | The separate Launch UI and curl; no consumer in this system |
| `mn` CLI | micronaut-starter | Developers |
| `micronaut-starter-core` library | micronaut-starter | None in this system |
| `GET /configurationerrors`, `GET /injecterrors`, CLI `ConfigurationJsonSchemaValidatorCli` | [micronaut-json-schema](../micronaut-json-schema/interfaces.md) | Applications that add the configuration validator |
| Generator names `java-micronaut-client/server`, `kotlin-micronaut-client/server` | micronaut-openapi | OpenAPI Generator machinery, driven by micronaut-gradle-plugin (inferred from the entry-point description) |

## Service-provider interfaces

| SPI | Provider | Implementations |
|---|---|---|
| `io.micronaut.sourcegen.generator.SourceGenerator` | micronaut-sourcegen | Java/Groovy, Kotlin, ASM and JDK bytecode backends in the same repository ([sourcegen › Architecture](../micronaut-sourcegen/architecture.md)) |
| `io.micronaut.inject.visitor.TypeElementVisitor` | Micronaut core (external) | Visitors in micronaut-openapi, micronaut-json-schema (`JsonSchemaVisitor`) and micronaut-sourcegen |

## Unmatched interfaces

Consumed, no provider in this system (external Micronaut modules or third parties):

- micronaut-build: `micronaut-core-bom`, `micronaut-inject`, `-inject-java`, `-inject-groovy`, `-inject-python`, `-context-python`, `micronaut-aot-core`, `micronaut-docs-asciidoc-config-props`, `micronaut-logging-bom`, `develocity.micronaut.io`, Sonatype and Maven Central URLs.
- micronaut-gradle-plugin: `micronaut-aot-*`, `micronaut-test-resources-*`, `gradle-docker-plugin`, `native-gradle-plugin`, `shadow-gradle-plugin`, `goomph`, `tomlj`, OpenRewrite plugin, Docker daemon.
- micronaut-platform: about 70 module `*-bom` artifacts (core, data, security, serde, kafka, grpc, aws, gcp, azure, ...), `micronaut-maven-plugin`, `native-maven-plugin`, `junit-bom`, `jna`, `lombok`, `spock-core`.
- micronaut-starter: GitHub API (`POST /user/repos`, `PUT /repos/{owner}/{repo}/actions/secrets/{secretName}`, `GET /repos/{owner}/{repo}/actions/runs`), services `github-api-v3`, `github-oauth`, `analytics` (`POST /analytics/report`), Rocker, picocli, JGit, SnakeYAML.
- micronaut-sourcegen: `micronaut-core-processor`, KotlinPoet, ASM.
- micronaut-test: Kotest, REST Assured, ByteBuddy, Netty, R2DBC, Micronaut Data JDBC connection.
- micronaut-openapi: Swagger core/parser, `org.openapitools:openapi-generator`, `micronaut-views-freemarker`, `cdn.jsdelivr.net`.
- micronaut-json-schema: `networknt json-schema-validator`, `micronaut-serde-jackson`, `micronaut-management`, `maven-plugin-api`, Oracle Database (JDBC).

Provided, no consumer in this system (consumed by end users or other Micronaut repositories):

- micronaut-build: all plugin ids and both artifacts (consumers are in other repositories; see above).
- micronaut-gradle-plugin: all plugin ids and `micronaut-*-plugin` artifacts.
- micronaut-platform: `io.micronaut.platform:micronaut-parent`.
- micronaut-sourcegen: `-bom`, `-generator-kotlin`, `-generator-bytecode`, `-generator-bytecode-jdk`, `-bytecode-writer-jdk`.
- micronaut-starter: the `mn` CLI, all Launch endpoints, `micronaut-starter-core`, `launch.micronaut.io`.
- micronaut-test: `-core`, `-kotest5`, `-netty-leak`, `-rest-assured`, `-type-pollution`.
- micronaut-openapi: `micronaut-openapi`, `-adoc`, `-annotations`, `-bom`, `-common`.
- micronaut-json-schema: annotations, bom, common, configuration-validator, processor, validator, validator-networknt, gradle and maven plugins.
