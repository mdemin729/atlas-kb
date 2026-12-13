---
title: Source generator and build plugins
summary: JSON Schema to Java/Kotlin source generation, the records pipeline with Oracle discovery providers, and the Gradle and Maven plugin front ends.
order: 30
sources:
  - json-schema-generator/src/main/java/io/micronaut/jsonschema/generator/SourceGenerator.java
  - json-schema-generator/src/main/java/io/micronaut/jsonschema/generator/records/JsonSchemaRecordsPipeline.java
  - json-schema-gradle-plugin/src/main/java/io/micronaut/jsonschema/gradle/JsonSchemaRecordsGradlePlugin.java
  - json-schema-maven-plugin/src/main/resources/META-INF/maven/plugin.xml
  - src/main/docs/guide/generator/records.adoc
---

# Source generator and build plugins

## Core generator (`json-schema-generator`)

`SourceGenerator` (`.../generator/SourceGenerator.java:92`) takes a `SourceGeneratorConfig` (built by `SourceGeneratorConfigBuilder`) and a language (`JAVA`, `KOTLIN`, or Groovy via sourcegen's `VisitorContext.Language`), loads a `Schema` using a `SchemaLoader` (`FileLoader`, `StreamLoader`, `UrlLoader`), and builds Micronaut SourceGen `ObjectDef`s (class, record, interface, enum). Helpers: `TypeAggregator` (type mapping, naming) and `AnnotationsAggregator` (`@Serdeable`, Jackson annotations such as `@JsonCreator`, `@JsonTypeInfo`, `@JsonSubTypes`). Polymorphic `oneOf`/`anyOf` at the root go to a dedicated path; `SchemaReferenceCompositionSupport` handles `$ref` composition.

`UrlLoader` only fetches URLs matching an allow-list; the default is `^https://.*/.*.json` and it must end in `.json` (`UrlLoader.java:42`). Callers extend it with `UrlLoader.addAllowedUrlPatterns`. `GeneratorMain` is a nine-argument test entry point used by `buildSrc`'s `BeanGeneratorTask` to run generation in a subprocess.

## Records pipeline

`JsonSchemaRecordsPipeline.execute` (`json-schema-generator/src/main/java/io/micronaut/jsonschema/generator/records/JsonSchemaRecordsPipeline.java:104`):

1. Resolve `SourceSpec`s (name, provider id, options) from `JsonSchemaRecordsGeneratorConfig`.
2. For each, resolve a `SchemaDiscoveryProvider` through `SchemaDiscoveryProviders.resolve` (built-ins plus `ServiceLoader`; service file `META-INF/services/io.micronaut.jsonschema.generator.discovery.SchemaDiscoveryProvider`).
3. `discover(SchemaDiscoveryContext, SourceSpec)` returns a `DiscoveryResult` of `DiscoveredSchema`, warnings and skipped entries. A `LazyJdbcConnectionProvider` opens JDBC only when a provider asks.
4. Write schemas to `schemaCacheDir` together with `manifest.json` (`JsonSchemaRecordsManifest`).
5. Generate sources into `outputDir` using `SourceGenerator` with a records adoption strategy; name collisions yield `NAME_COLLISION`.

Built-in providers (package `generator.oracle`): `oracle-domains` (`OracleDomainSchemaDiscoveryProvider`) and `oracle-duality-views` (`OracleDualityViewSchemaDiscoveryProvider`). Failure policy: `failOnMissingSource` (default true) and `skipOnError` (default false). Secrets must not be persisted in the manifest; Oracle providers sanitize JDBC metadata.

## Gradle plugin

Plugin id `io.micronaut.jsonschema.records` (`json-schema-gradle-plugin/build.gradle`), class `JsonSchemaRecordsGradlePlugin`. It creates:
- configuration `jsonSchemaRecordsProviders` (custom provider jars),
- extension `jsonSchemaRecords` (`targetPackage`, `language` default `JAVA`, `languageLevel` default 21, `schemaCacheDir` default `build/jsonschema-cache`, `outputDir` default `build/generated/sources/jsonschema`, `sources`, `skipOnError`, `failOnMissingSource`, `generatedAnnotation`),
- task `generateFromJsonSchemaSources`.

JDBC settings fall back from Gradle properties (`jsonSchemaRecords.jdbcUrl`, `.username`, `.password`) to environment variables (`DB_URL`/`JSON_SCHEMA_RECORDS_JDBC_URL`, `DB_USER`/`JSON_SCHEMA_RECORDS_USERNAME`, `DB_PASSWORD`/`JSON_SCHEMA_RECORDS_PASSWORD`). With the Java plugin, `outputDir` is added to the main source set and `compileJava` must run after the task; the same for `compileKotlin` under the Kotlin JVM plugin. The task is not wired to run automatically.

## Maven plugin

`micronaut-json-schema-maven-plugin`, goal prefix `micronaut-json-schema`, goal `generate-from-json-schema-sources` (`GenerateFromJsonSchemaSourcesMojo`), default phase `generate-sources`. `skip` defaults to `true`; enable with `<skip>false</skip>` or `-DjsonSchemaRecords.skip=false`. `plugin.xml` is hand-maintained and `${project.version}` is filtered in at `processResources`.
