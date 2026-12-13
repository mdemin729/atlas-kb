---
title: Integration
summary: Contracts between the Micronaut build and tooling repos - Gradle plugin IDs, BOMs and catalogs, tool artifacts, shared libraries, generated-file conventions and HTTP APIs - plus every unmatched interface.
order: 30
sources:
  - micronaut-build/interfaces.md
  - micronaut-build/components/settings-plugins.md
  - micronaut-build/components/module-conventions.md
  - micronaut-gradle-plugin/interfaces.md
  - micronaut-gradle-plugin/components/minimal-plugin.md
  - micronaut-gradle-plugin/components/generator-and-tooling-plugins.md
  - micronaut-platform/interfaces.md
  - micronaut-starter/interfaces.md
  - micronaut-sourcegen/interfaces.md
  - micronaut-test/interfaces.md
  - micronaut-test/development.md
  - micronaut-openapi/interfaces.md
  - micronaut-json-schema/interfaces.md
---

# Integration

This page lists the contracts that connect the parts. The system has no message topics or shared databases. Parts integrate through **Gradle plugin IDs**, **Maven artifacts** (BOMs, catalogs, libraries, tool jars), **files written into a user's build** and, for the starter only, **HTTP**. Each contract names the provider, its consumers and where the detail lives.

## Gradle plugin contracts

### micronaut-build internal plugins

| Contract | Provider | Consumers inside the system | Confidence | Detail |
|---|---|---|---|---|
| `io.micronaut.build.shared.settings` (settings plugin; `micronautBuild { importMicronautCatalog(), useStandardizedProjectNames, … }`) | micronaut-build | micronaut-platform (8.2.3), micronaut-openapi (8.1.5), micronaut-json-schema (8.1.5), micronaut-test (8.1.2), micronaut-sourcegen (8.1.2), micronaut-gradle-plugin (8.0.0), micronaut-starter (8.0.0-M18) | confirmed | [micronaut-build › Settings plugins](../micronaut-build/components/settings-plugins.md) |
| `io.micronaut.build.internal.module` (and `base-module`, `common`, `quality-checks`, `binary-compatibility-check`, `publishing`) | micronaut-build | micronaut-test, micronaut-sourcegen, micronaut-json-schema (through local `*-module` wrappers); micronaut-openapi (`binary-compatibility-check` on `openapi-common`) | confirmed | [micronaut-build › Module conventions](../micronaut-build/components/module-conventions.md) |
| `io.micronaut.build.internal.bom` | micronaut-build | micronaut-platform (`:micronaut-platform`), micronaut-test (`test-bom`) | confirmed | [micronaut-build › BOM and version catalogs](../micronaut-build/components/bom-and-catalogs.md) |
| `io.micronaut.build.internal.parent` | micronaut-build | micronaut-platform, micronaut-test, micronaut-json-schema (root projects) | confirmed | [micronaut-build › Architecture](../micronaut-build/architecture.md) |
| `io.micronaut.build.internal.python` | micronaut-build | micronaut-test (`test-suite-python`), micronaut-json-schema (`test-suite-python`) | confirmed | [micronaut-test › Development](../micronaut-test/development.md), [micronaut-json-schema › Development](../micronaut-json-schema/development.md) |

micronaut-openapi, micronaut-sourcegen and micronaut-json-schema also have `*-bom` modules. Their pages do not say which plugin builds them, so the use of `io.micronaut.build.internal.bom` there is not determined, although the openapi BOM's "version-regression suppressions" match that plugin's feature set ([micronaut-openapi › Development](../micronaut-openapi/development.md)).

### Public Micronaut Gradle plugins

| Contract | Provider | Consumer | Confidence | Detail |
|---|---|---|---|---|
| `io.micronaut.application`, `io.micronaut.library`, `io.micronaut.minimal.*`, `io.micronaut.docker`, `.graalvm`, `.aot`, `.crac`, `.test-resources(-consumer)`, `.openrewrite`, `.openapi`, `.jsonschema`, `.configuration.validation`, `io.micronaut.platform.catalog` | micronaut-gradle-plugin | Application builds (outside the system). micronaut-starter pins "the Micronaut Gradle plugin" in `templates.versions.toml` | confirmed (provider); inferred (starter) | [micronaut-gradle-plugin › Interfaces](../micronaut-gradle-plugin/interfaces.md), [micronaut-starter › Development](../micronaut-starter/development.md) |
| `io.micronaut.jsonschema.records` (task `generateFromJsonSchemaSources`) and Maven goal `micronaut-json-schema:generate-from-json-schema-sources` | micronaut-json-schema | Application builds | — (no consumer in the system) | [micronaut-json-schema › Records pipeline](../micronaut-json-schema/components/records-pipeline.md) |

Two similar names are easy to confuse. `io.micronaut.jsonschema` (micronaut-gradle-plugin) generates sources from JSON Schema files or URLs through `micronaut-json-schema-generator`. `io.micronaut.jsonschema.records` (micronaut-json-schema's own plugin) runs the Oracle discovery records pipeline. The sources do not describe how the two relate.

## BOM and version catalog contracts

| Contract | Provider | Consumers | Confidence | Detail |
|---|---|---|---|---|
| `io.micronaut.platform:micronaut-platform` (BOM + Gradle catalog) | micronaut-platform | micronaut-gradle-plugin (`micronautBoms`, catalog `mn` via `io.micronaut.platform.catalog`), micronaut-starter (own build), application builds | confirmed | [micronaut-platform › Platform BOM and catalog](../micronaut-platform/components/platform-bom.md), [micronaut-gradle-plugin › minimal-plugin](../micronaut-gradle-plugin/components/minimal-plugin.md) |
| `io.micronaut.platform:micronaut-parent` (Maven parent POM) | micronaut-platform | Maven applications (outside the system) | — | [micronaut-platform › Parent POM](../micronaut-platform/components/parent-pom.md) |
| `io.micronaut.test:micronaut-test-bom` | micronaut-test | micronaut-platform (`boms-*`, 5.2.0), micronaut-build (`mnTest` catalog) | confirmed | [micronaut-test › Interfaces](../micronaut-test/interfaces.md) |
| `io.micronaut.openapi:micronaut-openapi-bom` | micronaut-openapi | micronaut-platform (7.3.2) | confirmed | [micronaut-openapi › Interfaces](../micronaut-openapi/interfaces.md) |
| `io.micronaut.jsonschema:micronaut-json-schema-bom` | micronaut-json-schema | micronaut-platform (2.3.1). The BOM deliberately does not manage NetworkNT `json-schema-validator` | confirmed | [micronaut-json-schema › Architecture](../micronaut-json-schema/architecture.md) |
| `io.micronaut.sourcegen:micronaut-sourcegen-bom` | micronaut-sourcegen | micronaut-platform (2.2.4) | confirmed | [micronaut-sourcegen › Interfaces](../micronaut-sourcegen/interfaces.md) |
| `managed-` / `boms-` / `parent-` alias prefixes in `gradle/libs.versions.toml` | micronaut-build (BOM plugin semantics) | micronaut-platform (`parent-` is handled by the platform's own `buildSrc`) | confirmed | [micronaut-build › BOM and version catalogs](../micronaut-build/components/bom-and-catalogs.md), [micronaut-platform › Architecture](../micronaut-platform/architecture.md) |

The catalog *aliases* inside `micronaut-platform` (for example `mn.micronaut.data.jdbc`) are themselves a contract. Removing one is a compatibility break that micronaut-build's `checkVersionCatalogCompatibility` catches, and the platform must list it as an accepted regression ([micronaut-platform › Interfaces](../micronaut-platform/interfaces.md)).

## Tool and library artifact contracts

| Artifact | Provider | Consumer | How it is used | Confidence |
|---|---|---|---|---|
| `io.micronaut.test:micronaut-test-spock`, `micronaut-test-junit5` | micronaut-test | micronaut-build | Added to downstream modules' test classpath per `micronautBuild.testFramework` ([micronaut-build › Interfaces](../micronaut-build/interfaces.md)) | confirmed |
| `io.micronaut.test:micronaut-test-junit5`, `-spock`, `-kotest5` | micronaut-test | micronaut-gradle-plugin | Added per `micronaut.testRuntime` (`JUNIT_5`, `SPOCK_2`, `KOTEST_5`) ([micronaut-gradle-plugin › minimal-plugin](../micronaut-gradle-plugin/components/minimal-plugin.md)) | confirmed |
| `io.micronaut.openapi:micronaut-openapi-generator` | micronaut-openapi | micronaut-gradle-plugin | `openApiGenerator` configuration, `WorkerExecutor.classLoaderIsolation`; codegens `java-micronaut-client`/`-server`, `kotlin-micronaut-client`/`-server` exist on the provider side. Which entry point the plugin calls is not stated on either side ([micronaut-openapi › Code generator](../micronaut-openapi/components/openapi-generator.md)) | confirmed |
| `io.micronaut.openapi:micronaut-openapi` | micronaut-openapi | micronaut-gradle-plugin | Always added to `compileOnly` by the OpenAPI plugin ([micronaut-gradle-plugin › Generator and tooling plugins](../micronaut-gradle-plugin/components/generator-and-tooling-plugins.md)) | confirmed |
| `io.micronaut.openapi:micronaut-openapi-annotations` | micronaut-openapi | micronaut-starter | Annotations on the Launch API `*Operations` interfaces ([micronaut-starter › Interfaces](../micronaut-starter/interfaces.md)) | confirmed |
| `io.micronaut.jsonschema:micronaut-json-schema-generator` | micronaut-json-schema | micronaut-gradle-plugin | `jsonSchemaGenerator` configuration, isolated worker | confirmed |
| `io.micronaut.jsonschema:micronaut-json-schema-configuration-validator` | micronaut-json-schema | micronaut-gradle-plugin | `configurationValidator` configuration; tasks `configurationValidation`, `runConfigurationValidation`, `testConfigurationValidation` | confirmed |
| `io.micronaut.sourcegen:micronaut-sourcegen-model`, `-generator`, `-generator-java`, `-generator-kotlin`, `-annotations` | micronaut-sourcegen | micronaut-json-schema | `json-schema-generator` emits `@Serdeable` classes and records through the model and backends ([micronaut-json-schema › Source generator](../micronaut-json-schema/components/generator.md)) | confirmed |

### Default tool versions baked into consumers

Several consumers compile a default version of another part into themselves, so the version a user gets depends on the consumer's release as well as the provider's:

| Consumer | Mechanism | Defaults for | Source |
|---|---|---|---|
| micronaut-gradle-plugin | Generated `io.micronaut.gradle.DefaultVersions` (`OPENAPI`, `JSONSCHEMA`, test-resources, …) from its `gradle/libs.versions.toml`; overridable through `micronaut.openapi.version`, `micronaut.jsonschema.version` and similar | micronaut-openapi, micronaut-json-schema | [micronaut-gradle-plugin › Architecture](../micronaut-gradle-plugin/architecture.md) |
| micronaut-build | Generated `io.micronaut.build.utils.DefaultVersions` (`SPOCK_VERSION`, `MICRONAUT_BUILD_VERSION`, …) used when a downstream catalog has no entry | Spock, micronaut-build itself | [micronaut-build › Architecture](../micronaut-build/architecture.md) |
| micronaut-starter | `StarterCoordinates` generated from `gradle/templates.versions.toml` | Every dependency version written into generated projects | [micronaut-starter › starter-core](../micronaut-starter/components/starter-core.md) |

## Compile-time hosting contract (shared, external)

micronaut-sourcegen, micronaut-openapi and micronaut-json-schema all plug into the compiler the same way: they register `io.micronaut.inject.visitor.TypeElementVisitor` implementations through `META-INF/services`, and Micronaut's `micronaut-inject-java` / `-kotlin` hosts them. That host belongs to micronaut-core, which is outside this system. The three libraries do not call each other through it. The only direct library-to-library link among them is json-schema → sourcegen.

| Processor | Registered visitors | Output | Source |
|---|---|---|---|
| micronaut-sourcegen | `BuilderAnnotationVisitor`, `WitherAnnotationVisitor`, … | `<Type>Builder`, `<Record>Wither`, … | [micronaut-sourcegen › Interfaces](../micronaut-sourcegen/interfaces.md) |
| micronaut-openapi | 8 visitors incl. `OpenApiApplicationVisitor` | `META-INF/swagger/*.yml`, `META-INF/swagger/views/*` | [micronaut-openapi › Interfaces](../micronaut-openapi/interfaces.md) |
| micronaut-json-schema | `JsonSchemaVisitor` | `META-INF/schemas/*.schema.json` | [micronaut-json-schema › Interfaces](../micronaut-json-schema/interfaces.md) |

## HTTP APIs

| API | Provider | Consumers | Source |
|---|---|---|---|
| Micronaut Launch: `GET /application-types…`, `GET /create/{type}/{name}`, `GET /{name}.zip`, `GET /preview/…`, `GET /diff/…`, `GET /select-options/`, `GET /versions` on `launch.micronaut.io` / `snapshot.micronaut.io` | micronaut-starter | Launch UI and curl users (outside the system) | [micronaut-starter › starter-api](../micronaut-starter/components/starter-api.md) |
| Management endpoints `GET /configurationerrors`, `GET /injecterrors` | micronaut-json-schema (configuration validator) | Applications that include it (outside the system) | [micronaut-json-schema › Configuration validator](../micronaut-json-schema/components/configuration-validator.md) |

No part of this system calls another part over HTTP.

## Unmatched interfaces

### Consumed inside the system, provided by no source here

| Consumer | Interface | Notes |
|---|---|---|
| micronaut-gradle-plugin | `io.micronaut.test:micronaut-test-kotest` (testRuntime `KOTEST_4`) | micronaut-test does not publish it. Its `test-bom` lists it under suppressions as a removed artifact ([micronaut-test › Development](../micronaut-test/development.md)). This looks like a stale mapping; the sources do not say whether `KOTEST_4` still works |
| micronaut-starter | Micronaut Gradle plugin (no id or coordinates named) | Probably micronaut-gradle-plugin (row 23 in [Containers](containers.md#relationships)); inferred |
| micronaut-build | `io.micronaut:micronaut-core-bom`, `micronaut-inject`, `micronaut-inject-java`, `micronaut-inject-groovy`, `micronaut-context`, `micronaut-module-info`, `micronaut-inject-python`, `micronaut-context-python`, `io.micronaut.aot:micronaut-aot-core`, `io.micronaut.docs:micronaut-docs-asciidoc-config-props`, `io.micronaut.logging:micronaut-logging-bom` | Micronaut core, AOT, docs and logging repos are outside this system |
| micronaut-gradle-plugin | `io.micronaut.aot:*`, `io.micronaut.testresources:*`, `io.micronaut.openrewrite:micronaut-openrewrite` | AOT, Test Resources and OpenRewrite repos are outside this system |
| micronaut-platform | 68 other module BOMs (`micronaut-core-bom`, `micronaut-data-bom`, …), `org.junit:junit-bom`, `io.micronaut.maven:micronaut-maven-plugin` | Outside this system |
| micronaut-starter | `io.micronaut.testresources:micronaut-test-resources-build-tools`, Micronaut runtime libraries (`micronaut-http`, `micronaut-serde-jackson`, …), `analytics` service, `github-api-v3`, ACME | Outside this system |
| micronaut-test | `io.micronaut:micronaut-context`, `micronaut-http-server`, `io.micronaut.data:micronaut-data-connection-jdbc` | Outside; Micronaut Data also *implements* micronaut-test's `TestExecutionListener` SPI |
| micronaut-json-schema | `META-INF/micronaut-configuration-schemas` (from Micronaut core modules), Oracle dictionary views, `micronaut-management`, `micronaut-serde-jackson` | Outside this system |
| micronaut-openapi, micronaut-sourcegen | `io.micronaut:micronaut-core`, `micronaut-inject`, `micronaut-http`, `micronaut-core-processor` | Outside (micronaut-core) |
| all | Third-party libraries and Gradle plugins (Spotless, japicmp, Develocity, bmuschko Docker, native-build-tools, KotlinPoet, ASM, swagger, openapi-generator, NetworkNT, …) | External |

### Provided by a source, consumed by no other source here

| Provider | Interface | Notes |
|---|---|---|
| micronaut-build | `io.micronaut.build.internal.*` IDs that no repo here applies directly (for example `docs`, `develocity`, `nullaway`, `kotlin*`, `aot-module`, `version-catalog-updates`, `dependency-updates`, `quality-reporting`, `parent-publishing`) | Several are applied *transitively* by `parent`, `module` or `shared.settings`, which the repos here do apply. Others serve Micronaut repos outside this system |
| micronaut-gradle-plugin | All public plugin IDs and `io.micronaut.gradle:*` artifacts | Consumed by application builds, outside the system |
| micronaut-platform | `io.micronaut.platform:micronaut-parent` | Consumed by Maven applications |
| micronaut-starter | Launch HTTP API, `mn` CLI, `micronaut-starter-core`, `-api`, `-aws-cdk` | Consumed by the Launch UI, developers and generated CDK projects |
| micronaut-sourcegen | `micronaut-sourcegen-generator-bytecode(-jdk)`, `-bytecode-writer-*`, `-bytecode-writer-tck` | Used by applications and generator authors; the sourcegen page says other consumers are "not determined" |
| micronaut-openapi | `micronaut-openapi` processor (as a direct dependency), `micronaut-openapi-common`, `micronaut-openapi-adoc`, generator names `java-micronaut-client` etc. | Used by application builds |
| micronaut-json-schema | `micronaut-json-schema-processor`, `-validator(-networknt)`, `-common`, `-gradle-plugin`, `-maven-plugin`, CLI classes, endpoints, SPIs `SchemaDiscoveryProvider` and `ConfigurationRule` | Used by applications and CI |
| micronaut-test | `micronaut-test-core`, `-kotest5`, `-rest-assured`, `-netty-leak`, `-type-pollution`; SPIs `TestExecutionListener`, `TestMethodInterceptor`, `TestPropertyProviderFactory` | Used by applications and other Micronaut modules (Micronaut Data, Test Resources), outside the system |
