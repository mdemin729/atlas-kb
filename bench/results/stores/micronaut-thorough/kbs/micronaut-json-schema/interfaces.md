---
title: Interfaces
summary: Published Maven artifacts, plugin ids, CLI, management endpoints and processor options this repository provides, and the Micronaut libraries, databases and URLs it consumes.
order: 15
sources:
  - settings.gradle
  - json-schema-gradle-plugin/build.gradle
  - json-schema-maven-plugin/src/main/resources/META-INF/maven/plugin.xml
  - json-schema-configuration-validator/src/main/java/io/micronaut/jsonschema/configuration/validator/management/ConfigurationEndpoint.java
  - json-schema-generator/build.gradle
  - json-schema-validator-networknt/build.gradle.kts
provides:
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-annotations"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-common"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-processor"
    note: Annotation processor producing META-INF/schemas files
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-generator"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-gradle-plugin"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-maven-plugin"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-utils"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-validator"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-validator-networknt"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-validation"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-configuration-validator"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-bom"
  - kind: other
    name: "io.micronaut.jsonschema.records"
    note: Gradle plugin id
  - kind: cli
    name: "io.micronaut.jsonschema.configuration.validator.cli.ConfigurationJsonSchemaValidatorCli"
    note: Main class run with java -cp
  - kind: http-endpoint
    name: "GET /configurationerrors"
    note: Management endpoint id configurationerrors; needs micronaut-management; path prefix depends on endpoints config
  - kind: http-endpoint
    name: "GET /injecterrors"
    note: Management endpoint id injecterrors
consumes:
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-json-core"
  - kind: package
    name: "io.micronaut:micronaut-management"
    note: Optional, for endpoints and health indicators
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jackson"
  - kind: package
    name: "com.networknt:json-schema-validator"
    note: Only in validator-networknt and validation modules
  - kind: package
    name: "org.apache.maven:maven-plugin-api"
  - kind: datastore
    name: "Oracle Database (JDBC)"
    note: Optional source for oracle-domains and oracle-duality-views providers
---

# Interfaces

This is a library/tooling repository: it exposes artifacts and build-time/run-time hooks, not a network service. The names in the frontmatter are inferred from module names plus the Maven group `io.micronaut.jsonschema` (group and artifact names appear in `micronautBuild.descriptor.parentModuleId` in each `build.gradle`); exact published artifact ids were not verified against a registry.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `micronaut-json-schema-annotations` | `@JsonSchema`, `@GeneratedFromJsonSchema`, `JsonSchemaNaming` | `json-schema-annotations/src/main/java/io/micronaut/jsonschema/JsonSchema.java` |
| package | `micronaut-json-schema-processor` | `TypeElementVisitor` generating schemas | `json-schema-processor/build.gradle` |
| package | `micronaut-json-schema-common` | `Schema` model, mapper factory | `json-schema-common/build.gradle` |
| package | `micronaut-json-schema-generator` | `SourceGenerator`, records pipeline, `SchemaDiscoveryProvider` SPI | `json-schema-generator/build.gradle` |
| package | `micronaut-json-schema-gradle-plugin` | Plugin id `io.micronaut.jsonschema.records`, task `generateFromJsonSchemaSources` | `json-schema-gradle-plugin/build.gradle` |
| package | `micronaut-json-schema-maven-plugin` | Goal `micronaut-json-schema:generate-from-json-schema-sources` | `json-schema-maven-plugin/src/main/resources/META-INF/maven/plugin.xml` |
| package | `micronaut-json-schema-utils` | Classpath schema loaders, `micronaut.jsonschema` config | `json-schema-utils/build.gradle.kts` |
| package | `micronaut-json-schema-validator` | `JsonSchemaValidator` and built-in engine | `json-schema-validator/build.gradle.kts` |
| package | `micronaut-json-schema-validator-networknt` | NetworkNT-based validator | `json-schema-validator-networknt/build.gradle.kts` |
| package | `micronaut-json-schema-validation` | Aggregator of the two validators | `json-schema-validation/build.gradle.kts` |
| package | `micronaut-json-schema-configuration-validator` | Config and DI validation, CLI, endpoints | `json-schema-configuration-validator/build.gradle.kts` |
| package | `micronaut-json-schema-bom` | Version BOM | `json-schema-bom/build.gradle` |
| cli | `ConfigurationJsonSchemaValidatorCli` / `...CliBootstrap` | Writes `configuration-errors.json` and `.html` | `json-schema-configuration-validator/src/main/java/io/micronaut/jsonschema/configuration/validator/cli/` |
| http-endpoint | `configurationerrors` | Returns `{ "errors": [...] }` | `.../management/ConfigurationEndpoint.java:42` |
| http-endpoint | `injecterrors` | DI validation results | `.../management/InjectErrorsEndpoint.java` |
| other | SPI `SchemaDiscoveryProvider` | `ServiceLoader` file `META-INF/services/io.micronaut.jsonschema.generator.discovery.SchemaDiscoveryProvider` | `json-schema-generator/src/main/resources/META-INF/services/` |
| other | SPI `ConfigurationRule` | `META-INF/services/io.micronaut.jsonschema.configuration.validator.ConfigurationRule` | `json-schema-configuration-validator/src/main/resources/META-INF/services/` |
| other | Processor options `micronaut.jsonschema.baseUri`, `outputLocation`, `binaryAsArray`, `draft`, `strictMode` | Compile-time options | `src/main/docs/guide/processor/globalConfiguration.adoc` |
| other | Generated resources `META-INF/schemas/*.schema.json` | Output for consuming apps | `JsonSchemaVisitor.java` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-inject` and core processor | Visitor API (`TypeElementVisitor`) and DI | `json-schema-processor/build.gradle`, `json-schema-configuration-validator/build.gradle.kts` |
| package | `micronaut-json-core` | `JsonMapper`, `JsonNode` | `json-schema-validator/build.gradle.kts` |
| package | `micronaut-management` | Optional, `compileOnly` | `json-schema-configuration-validator/build.gradle.kts` |
| package | Micronaut SourceGen (`model`, `generator`, `generator-java`, `generator-kotlin`, `annotations`) | Emits sources | `json-schema-generator/build.gradle` |
| package | `micronaut-serde-jackson` | Used by generator and validator | `json-schema-generator/build.gradle` |
| package | `jackson-databind` | `api` of processor and common | `json-schema-common/build.gradle` |
| package | NetworkNT `json-schema-validator` | Library `libs.networknt.json.schema.validator` | `json-schema-validator-networknt/build.gradle.kts` |
| package | Maven plugin API, core, annotations | `compileOnly` for the Maven plugin | `json-schema-maven-plugin/build.gradle` |
| datastore | Oracle Database via JDBC | URL/user/password from Gradle properties `jsonSchemaRecords.jdbcUrl`, `.username`, `.password`, or env `DB_URL`, `DB_USER`, `DB_PASSWORD`, `JSON_SCHEMA_RECORDS_*` | `json-schema-gradle-plugin/.../JsonSchemaRecordsGradlePlugin.java:46` |
| other | Remote `*.json` schema URLs | Fetched only if matching the allow-list, default `^https://.*/.*.json` | `json-schema-generator/.../loaders/UrlLoader.java:42` |
