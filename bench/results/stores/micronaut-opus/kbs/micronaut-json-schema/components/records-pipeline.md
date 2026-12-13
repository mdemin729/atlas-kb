---
title: Records pipeline, Oracle discovery and build plugins
summary: The opt-in jsonSchemaRecords pipeline - SchemaDiscoveryProvider SPI, Oracle domain and duality-view providers, manifest.json, and the Gradle plugin / Maven goal that run it.
order: 60
sources:
  - json-schema-generator/src/main/java/io/micronaut/jsonschema/generator/records/JsonSchemaRecordsPipeline.java
  - json-schema-generator/src/main/java/io/micronaut/jsonschema/generator/discovery
  - json-schema-generator/src/main/java/io/micronaut/jsonschema/generator/oracle
  - json-schema-gradle-plugin/src/main/java/io/micronaut/jsonschema/gradle
  - json-schema-gradle-plugin/build.gradle
  - json-schema-maven-plugin/src/main/java/io/micronaut/jsonschema/maven/GenerateFromJsonSchemaSourcesMojo.java
  - json-schema-maven-plugin/src/main/resources/META-INF/maven/plugin.xml
---

# Records pipeline, Oracle discovery and build plugins

Since 2.2.0 the generator can **discover** JSON Schemas from external sources at build time and generate records (or classes) from them. Code: `json-schema-generator/.../records`, `.../discovery`, `.../oracle`, plus `json-schema-gradle-plugin` and `json-schema-maven-plugin`. The per-schema code generation itself is the [source generator](generator.md).

## Pipeline

`JsonSchemaRecordsPipeline.execute(JsonSchemaRecordsGeneratorConfig)` (`JsonSchemaRecordsPipeline.java:104`):

1. Resolve configured sources (`SourceSpec(name, provider, options)`).
2. For each source, resolve a `SchemaDiscoveryProvider` by id, built-ins first, then `ServiceLoader` on the provider classloader (`SchemaDiscoveryProviders.resolve`). Providers with `usesJdbc() == true` share one lazily opened JDBC connection (`DriverManager.getConnection(jdbcUrl, username, password)`).
3. Call `provider.discover(context, source)` to get schemas, warnings and skipped entries. A `SourceUnavailableException` or `SQLException` fails the build when `failOnMissingSource` is set, otherwise it becomes a `SOURCE_UNAVAILABLE`-style warning.
4. Write each discovered schema, pretty-printed, to `<schemaCacheDir>/sources/<source>/<OWNER_>NAME.schema.json` (sanitised, max 128 chars, de-duplicated with `_2`, `_3`...).
5. Plan one top-level type per schema (`toTypeName`: PascalCase of the schema name) and detect **name collisions** by FQCN and output file. A collision fails the build (`NAME_COLLISION`) unless `skipOnError`.
6. For each plan: load the cached schema, warn on non-2020-12 `$schema` (`SCHEMA_DIALECT`), inline local composition refs, turn a root `anyOf` into `oneOf`, reject unsupported roots (external `$ref`, non-`$defs` local `$ref`, unflattenable `allOf`, multi-type unions → `UNSUPPORTED_KEYWORD`), then run `SourceGenerator` in the records profile. Java uses `PREFER_RECORD` when `languageLevel >= 16`, otherwise `ALWAYS_CLASS`; Kotlin always `PREFER_RECORD`.
7. Write `<schemaCacheDir>/manifest.json` (`JsonSchemaRecordsManifest`): generator name `json-schema-record-generator` + version, timestamp, sources, effective parameters, discovered schema files, warnings, skipped, emitted files and generated source files.

Secrets are not written to logs or the manifest: option keys containing `password`, `passwd`, `secret`, `token`, `credential` or ending in `key` are replaced with `<redacted>`, and JDBC URLs have query strings and inline `user/pass@` removed (`sanitizeJdbcUrl`).

Log lines use a fixed prefix, for example `[jsonschema-records] WARN source=... scope=... name=... step=... code=... msg="..."`.

## Built-in Oracle providers

| Provider id | Class | Dictionary views queried | Retrieval mode |
|---|---|---|---|
| `oracle-domains` | `OracleDomainSchemaDiscoveryProvider` | `USER_DOMAINS` / `ALL_DOMAINS` / `DBA_DOMAINS`; fallback `*_DOMAIN_CONSTRAINTS` | `DOMAIN_DDL` via `dbms_metadata.get_ddl('SQL_DOMAIN', ...)`, then `DOMAIN_CONSTRAINTS` (parses `VALIDATE USING '...'` from `search_condition`) |
| `oracle-duality-views` | `OracleDualityViewSchemaDiscoveryProvider` | `USER_JSON_DUALITY_VIEWS` / `ALL_...` / `DBA_...` (`view_name, json_schema`) | `DUALITY_DB_PROVIDED` |

Shared behaviour (`OracleDiscoverySupport`):
- Source options: `owner`, `include`, `exclude` (lists; comma- or newline-separated; identifiers upper-cased).
- Without `owner`, `USER_*` views are used. With `owner`, `ALL_*` then `DBA_*` are probed; if neither is queryable but the owner equals the session user (`SYS_CONTEXT('USERENV','SESSION_USER')`), it falls back to `USER_*` with a warning.
- Only view names in a fixed allow-list (`ALLOWED_DICTIONARY_VIEWS`) are ever interpolated into SQL; filters are bound parameters.
- No matching objects → `NO_INPUTS_DISCOVERED` (error with `failOnMissingSource`, else warning).

Diagnostic codes seen in the code include `MISSING_JSON_SCHEMA`, `MALFORMED_JSON`, `GET_DDL_FAILED`, `DICTIONARY_VIEW_UNAVAILABLE`, `DOMAIN_CONSTRAINTS_PARSE_FAILED`, `NO_INPUTS_DISCOVERED`, `SOURCE_UNAVAILABLE`, `SCHEMA_DIALECT`, `UNSUPPORTED_KEYWORD`, `NAME_COLLISION`, `GENERATION_FAILED`.

## Custom providers

Implement `io.micronaut.jsonschema.generator.discovery.SchemaDiscoveryProvider` (`providerId()`, optional `usesJdbc()`, `sourceScope()`, and `discover(...)`), register it in `META-INF/services/io.micronaut.jsonschema.generator.discovery.SchemaDiscoveryProvider`, and put it on the `jsonSchemaRecordsProviders` configuration (Gradle) or the plugin's dependencies (Maven; the Mojo uses its own classloader).

## Gradle plugin `io.micronaut.jsonschema.records`

`JsonSchemaRecordsGradlePlugin` (`json-schema-gradle-plugin/.../JsonSchemaRecordsGradlePlugin.java`) adds:

- configuration `jsonSchemaRecordsProviders` (resolvable) for custom provider jars;
- extension `jsonSchemaRecords` (`JsonSchemaRecordsExtension`) with a nested `providers { oracle { jdbcUrl, username, password } }` block;
- task `generateFromJsonSchemaSources` (`GenerateFromJsonSchemaSourcesTask`);
- with the Java plugin: adds `outputDir` to `main` Java (and Kotlin, if `org.jetbrains.kotlin.jvm` is applied) sources and makes `compileJava`/`compileKotlin` `mustRunAfter` the task. It does not add a `dependsOn`, so the task must be run or wired explicitly.

| Extension property | Default |
|---|---|
| `jdbcUrl` / `username` / `password` | Gradle property `jsonSchemaRecords.jdbcUrl` etc., else env `DB_URL` / `DB_USER` / `DB_PASSWORD`, else `JSON_SCHEMA_RECORDS_JDBC_URL` / `_USERNAME` / `_PASSWORD`; `providers.oracle.*` takes precedence |
| `targetPackage` | none (required) |
| `language` / `languageLevel` | `JAVA` / `21` |
| `schemaCacheDir` | `build/jsonschema-cache` |
| `outputDir` | `build/generated/sources/jsonschema` |
| `sources` | `[]` — list of maps with `name`, `provider`, `options` |
| `jdbcClasspath`, `providerClasspath` | JDBC driver jars / provider jars |
| `skipOnError` / `failOnMissingSource` / `generatedAnnotation` | `false` / `true` / `false` |

## Maven goal `generate-from-json-schema-sources`

`GenerateFromJsonSchemaSourcesMojo` — artifact `io.micronaut.jsonschema:micronaut-json-schema-maven-plugin`, goal prefix `micronaut-json-schema` (`plugin.xml`), default phase `generate-sources`, thread-safe.

- **Opt-in**: `jsonSchemaRecords.skip` defaults to `true`; set it to `false` to run.
- User properties `jsonSchemaRecords.{jdbcUrl,username,password,serverId,targetPackage,language,languageLevel,skipOnError,failOnMissingSource,generatedAnnotation,skip}`; `<sources>` with `name`, `provider`, `options`, `optionValues`; `<providers><oracle>`.
- Credential order: explicit parameter, `providers/oracle`, Maven `settings.xml` server (`serverId`, username/password only), then env `DB_URL` / `DB_USER` / `DB_PASSWORD`.
- Defaults: `${project.build.directory}/jsonschema-cache` and `${project.build.directory}/generated-sources/jsonschema`; the output directory is added as a compile source root.
