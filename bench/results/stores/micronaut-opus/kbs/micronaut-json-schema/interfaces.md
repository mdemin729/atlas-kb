---
title: Interfaces
summary: Everything crossing the repo boundary - published io.micronaut.jsonschema Maven artifacts, management endpoints, CLI, Gradle/Maven plugin entry points, SPIs, consumed libraries, Oracle views and config keys.
order: 20
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - json-schema-gradle-plugin/build.gradle
  - json-schema-maven-plugin/src/main/resources/META-INF/maven/plugin.xml
  - json-schema-configuration-validator/src/main/java/io/micronaut/jsonschema/configuration/validator/management
  - json-schema-configuration-validator/src/main/java/io/micronaut/jsonschema/configuration/validator/cli/ConfigurationJsonSchemaValidatorCli.java
  - json-schema-generator/src/main/java/io/micronaut/jsonschema/generator/oracle/OracleDiscoverySupport.java
  - json-schema-utils/src/main/java/io/micronaut/jsonschema/utils/JsonSchemaResourceUtils.java
provides:
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-annotations"
    note: "@JsonSchema, @GeneratedFromJsonSchema, JsonSchemaNaming"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-common"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-processor"
    note: Annotation processor writing META-INF/schemas/*.schema.json
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-utils"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-validator"
    note: JsonSchemaValidator with the built-in engine
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-validator-networknt"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-validation"
    note: Aggregate of validator + validator-networknt
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-generator"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-configuration-validator"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-gradle-plugin"
    note: Gradle plugin id io.micronaut.jsonschema.records
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-maven-plugin"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-bom"
  - kind: http-endpoint
    name: "GET /configurationerrors"
    note: Micronaut management endpoint id configurationerrors (needs micronaut-management)
  - kind: http-endpoint
    name: "GET /injecterrors"
    note: Management endpoint id injecterrors, only when DI validation is enabled
  - kind: cli
    name: "io.micronaut.jsonschema.configuration.validator.cli.ConfigurationJsonSchemaValidatorCli"
    note: Java main class; writes configuration-errors.json/html
  - kind: cli
    name: "io.micronaut.jsonschema.configuration.validator.cli.ConfigurationJsonSchemaValidatorCliBootstrap"
  - kind: other
    name: "io.micronaut.jsonschema.records"
    note: Gradle plugin id; registers task generateFromJsonSchemaSources
  - kind: other
    name: "micronaut-json-schema:generate-from-json-schema-sources"
    note: Maven goal (prefix micronaut-json-schema)
  - kind: other
    name: "io.micronaut.jsonschema.generator.discovery.SchemaDiscoveryProvider"
    note: ServiceLoader SPI for schema discovery providers
  - kind: other
    name: "io.micronaut.jsonschema.configuration.validator.ConfigurationRule"
    note: ServiceLoader SPI for custom configuration rules
consumes:
  - kind: package
    name: "io.micronaut:micronaut-json-core"
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-http"
  - kind: package
    name: "io.micronaut:micronaut-management"
    note: Optional (compileOnly) for endpoints and health indicators
  - kind: package
    name: "io.micronaut:micronaut-core-processor"
    note: compileOnly in processor and generator
  - kind: package
    name: "tools.jackson.core:jackson-databind"
    note: Jackson 3 ObjectMapper for schema (de)serialisation
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jackson"
  - kind: package
    name: "com.networknt:json-schema-validator"
    note: Only in validator-networknt; deliberately not managed by the BOM
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-model"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator-java"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator-kotlin"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-annotations"
  - kind: package
    name: "org.apache.maven:maven-plugin-api"
    note: Provided by Maven at run time
  - kind: package
    name: "org.apache.maven:maven-core"
    note: Provided by Maven at run time
  - kind: datastore
    name: "USER_DOMAINS"
    note: Oracle dictionary view (or ALL_/DBA_ variant) read by oracle-domains
  - kind: datastore
    name: "USER_DOMAIN_CONSTRAINTS"
    note: Fallback for oracle-domains (or ALL_/DBA_ variant)
  - kind: datastore
    name: "USER_JSON_DUALITY_VIEWS"
    note: Oracle dictionary view (or ALL_/DBA_ variant) read by oracle-duality-views
  - kind: other
    name: "META-INF/micronaut-configuration-schemas"
    note: Classpath folder of configuration schemas shipped by Micronaut core modules
---

# Interfaces

This repository is a library; nothing is deployed. Its boundary is made of published Maven artifacts, the classpath conventions they read and write, two optional Micronaut management endpoints, a CLI, build-tool plugins and two SPIs. All artifacts share group `io.micronaut.jsonschema` (`gradle.properties`) and version `2.4.0`.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.jsonschema:micronaut-json-schema-annotations` | `@JsonSchema`, `@GeneratedFromJsonSchema`, `JsonSchemaNaming` | `json-schema-annotations/build.gradle` |
| package | `io.micronaut.jsonschema:micronaut-json-schema-common` | `Schema` model, `JsonSchemaMapperFactory` | `json-schema-common/build.gradle` |
| package | `io.micronaut.jsonschema:micronaut-json-schema-processor` | `JsonSchemaVisitor` annotation processor | `json-schema-processor/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor` |
| package | `io.micronaut.jsonschema:micronaut-json-schema-utils` | `JsonSchemaClassPathResourceLoader`, `JsonSchemaConfiguration` | `json-schema-utils/build.gradle.kts` |
| package | `io.micronaut.jsonschema:micronaut-json-schema-validator` | `JsonSchemaValidator`, built-in engine | `json-schema-validator/build.gradle.kts` |
| package | `io.micronaut.jsonschema:micronaut-json-schema-validator-networknt` | NetworkNT-backed `JsonSchemaValidator` | `json-schema-validator-networknt/build.gradle.kts` |
| package | `io.micronaut.jsonschema:micronaut-json-schema-validation` | aggregate, no sources | `json-schema-validation/build.gradle.kts` |
| package | `io.micronaut.jsonschema:micronaut-json-schema-generator` | `SourceGenerator`, `JsonSchemaRecordsPipeline`, Oracle providers | `json-schema-generator/build.gradle` |
| package | `io.micronaut.jsonschema:micronaut-json-schema-configuration-validator` | config + DI validation, endpoints, CLI | `json-schema-configuration-validator/build.gradle.kts` |
| package | `io.micronaut.jsonschema:micronaut-json-schema-gradle-plugin` | Gradle plugin implementation | `json-schema-gradle-plugin/build.gradle` |
| package | `io.micronaut.jsonschema:micronaut-json-schema-maven-plugin` | Maven plugin | `json-schema-maven-plugin/src/main/resources/META-INF/maven/plugin.xml` |
| package | `io.micronaut.jsonschema:micronaut-json-schema-bom` | BOM (does not manage NetworkNT) | `json-schema-bom/build.gradle` |
| http-endpoint | `GET /configurationerrors` | Management endpoint id `configurationerrors`, returns `{"errors":[ConfigurationError...]}`; path is relative to the management base path | `json-schema-configuration-validator/.../management/ConfigurationEndpoint.java` |
| http-endpoint | `GET /injecterrors` | Management endpoint id `injecterrors`, DI errors; requires DI validation enabled | `.../management/InjectErrorsEndpoint.java` |
| other | health indicator `configuration` | Contributes to Micronaut `/health`; DOWN on config errors | `.../management/ConfigurationHealthIndicator.java` |
| other | health indicator `injecterrors` | Contributes to `/health`; DI errors | `.../management/InjectErrorsHealthIndicator.java` |
| cli | `io.micronaut.jsonschema.configuration.validator.cli.ConfigurationJsonSchemaValidatorCli` | `java -cp ... <class> --classpath ... --out ...`; exit 0/1/2 | `.../cli/ConfigurationJsonSchemaValidatorCli.java` |
| cli | `io.micronaut.jsonschema.configuration.validator.cli.ConfigurationJsonSchemaValidatorCliBootstrap` | Minimal-classpath launcher for the above | `.../cli/ConfigurationJsonSchemaValidatorCliBootstrap.java` |
| other | Gradle plugin `io.micronaut.jsonschema.records` | Extension `jsonSchemaRecords`, task `generateFromJsonSchemaSources`, configuration `jsonSchemaRecordsProviders` | `json-schema-gradle-plugin/build.gradle`, `JsonSchemaRecordsGradlePlugin.java` |
| other | Maven goal `micronaut-json-schema:generate-from-json-schema-sources` | Phase `generate-sources`; inert unless `jsonSchemaRecords.skip=false` | `GenerateFromJsonSchemaSourcesMojo.java:42` |
| other | SPI `io.micronaut.jsonschema.generator.discovery.SchemaDiscoveryProvider` | Built-ins `oracle-domains`, `oracle-duality-views` | `json-schema-generator/src/main/resources/META-INF/services/...SchemaDiscoveryProvider` |
| other | SPI `io.micronaut.jsonschema.configuration.validator.ConfigurationRule` | Custom configuration rules | `ConfigurationRule.java`, `META-INF/services/...ConfigurationRule` |
| other | Classpath output `META-INF/schemas/*.schema.json` | Written by the processor (folder from `micronaut.jsonschema.outputLocation`) | `JsonSchemaVisitor.writeSchema`, `JsonSchemaContext.DEFAULT_OUTPUT_LOCATION` |
| other | Bundled meta-schemas `META-INF/micronaut-json-schema-validation/metaschemas/` | draft-04/06/07, 2019-09, 2020-12 | `json-schema-validator/src/main/resources/...` |
| other | `manifest.json` in the schema cache dir | Records pipeline output | `JsonSchemaRecordsPipeline.writeManifest` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-json-core` | `JsonMapper`, `JsonNode` | `json-schema-validator/build.gradle.kts` |
| package | `io.micronaut:micronaut-inject` | DI, AST visitors | `json-schema-configuration-validator/build.gradle.kts`, `JsonSchemaVisitor.java` |
| package | `io.micronaut:micronaut-http` | implementation dep of processor | `json-schema-processor/build.gradle` |
| package | `io.micronaut:micronaut-management` | optional; endpoints + health | `json-schema-configuration-validator/build.gradle.kts` |
| package | `io.micronaut:micronaut-core-processor` | compileOnly | `json-schema-processor/build.gradle`, `json-schema-generator/build.gradle` |
| package | `tools.jackson.core:jackson-databind` | Jackson 3 (`tools.jackson.databind.*` imports) via catalog alias `mn.jackson.databind` | `json-schema-common/build.gradle`, `JsonSchemaVisitor.java` |
| package | `io.micronaut.serde:micronaut-serde-jackson` | generator and configuration validator | `json-schema-generator/build.gradle` |
| package | `com.networknt:json-schema-validator` | 3.0.9; NetworkNT engine | `gradle/libs.versions.toml`, `json-schema-validator-networknt/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-*` (model, generator, generator-java, generator-kotlin, annotations) | code emission | `json-schema-generator/build.gradle` |
| package | `org.apache.maven:maven-plugin-api`, `org.apache.maven:maven-core` | compileOnly, provided by Maven | `json-schema-maven-plugin/build.gradle` |
| datastore | Oracle `USER_/ALL_/DBA_DOMAINS`, `*_DOMAIN_CONSTRAINTS`, `*_JSON_DUALITY_VIEWS`, `dbms_metadata.get_ddl`, `dual` | Read via JDBC by the Oracle providers; the JDBC driver is supplied by the user (`jdbcClasspath`) | `OracleDiscoverySupport.java:51-61,355-417` |
| service | Remote schema URLs | `$ref`/`jsonUrl` fetched by `UrlLoader`, allow-list default `^https://.*/.*.json` | `json-schema-generator/.../loaders/UrlLoader.java:42` |
| other | `META-INF/micronaut-configuration-schemas/` | Configuration schemas shipped by Micronaut core modules (5.0.0-M10+) | `JsonSchemaResourceUtils.configurationSchemasFolder`, `ConfigurationJsonSchemaClassPathResourceLoader.java` |
| config | `micronaut.jsonschema.output-location` | runtime folder name, default `schemas` | `JsonSchemaConfigurationProperties.java` |
| config | `micronaut.jsonschema.validation.base-uri`, `.classpath-folders`, `.assert-formats`, `.classpath-folder` (deprecated) | validator | `JsonSchemaValidatorConfiguration.java`, `DefaultJsonSchemaValidator.java:74-75` |
| config | `micronaut.jsonschema.configuration.validator.*`, `endpoints.health.configurationerrors.enabled`, `endpoints.health.injecterrors.enabled` | configuration validator | `ConfigurationValidatorConfiguration.java`, `HealthConfiguration.java` |
| config | processor options `micronaut.jsonschema.{outputLocation,baseUri,binaryAsArray,draft,strictMode}` | `-A` compiler args | `JsonSchemaContext.java:59-64` |
| secret | `DB_URL`, `DB_USER`, `DB_PASSWORD`, `JSON_SCHEMA_RECORDS_JDBC_URL`, `JSON_SCHEMA_RECORDS_USERNAME`, `JSON_SCHEMA_RECORDS_PASSWORD`; Gradle/Maven properties `jsonSchemaRecords.jdbcUrl/username/password`; Maven `jsonSchemaRecords.serverId` | Credentials for JDBC discovery | `JsonSchemaRecordsGradlePlugin.java:46-48`, `GenerateFromJsonSchemaSourcesMojo.java:192-235` |

Endpoint paths assume Micronaut's default of mapping endpoint id to `/<id>`; the actual base path depends on the application's management configuration, which is not part of this repository.
