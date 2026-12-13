---
title: Architecture
summary: C4-style view of micronaut-json-schema - its Gradle modules, how they depend on each other, the build-time vs run-time split, and key design decisions.
order: 10
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - json-schema-validation/build.gradle.kts
  - json-schema-validator/build.gradle.kts
  - json-schema-validator-networknt/build.gradle.kts
  - json-schema-utils/build.gradle.kts
  - json-schema-generator/build.gradle
  - json-schema-processor/build.gradle
  - json-schema-configuration-validator/build.gradle.kts
  - json-schema-bom/build.gradle
  - json-schema-annotations/src/main/java/io/micronaut/jsonschema/naming/JsonSchemaNaming.java
---

# Architecture

## What kind of system this is

`micronaut-json-schema` is a **multi-module Java library** (Maven group `io.micronaut.jsonschema`, version `2.4.0` in `gradle.properties`) that belongs to the Micronaut framework family. Nothing in it is a deployed service. It ships:

- a **compile-time annotation processor** that writes JSON Schema files for `@JsonSchema` beans;
- **runtime libraries** that load those schemas from the classpath and validate values against them;
- a **source generator** that goes the other way (JSON Schema to Java/Kotlin beans), plus **Gradle and Maven plugins** that discover schemas in an Oracle database and generate records from them;
- a **configuration validator** that checks a Micronaut application's configuration against the JSON schemas Micronaut ships for `@ConfigurationProperties`, available as a runtime bean, management endpoints and a CLI.

## Context view

```mermaid
flowchart LR
  dev["Application developer"]
  subgraph lib["micronaut-json-schema (this repo)"]
    proc["Annotation processor"]
    val["Validator runtime"]
    gen["Source generator + build plugins"]
    cfg["Configuration validator"]
  end
  javac["javac / kapt / Groovy / Python compiler<br/>(Micronaut inject visitors)"]
  app["Micronaut application<br/>(classpath META-INF/schemas)"]
  mncore["Micronaut core modules<br/>(META-INF/micronaut-configuration-schemas)"]
  oracle["Oracle Database<br/>(SQL domains, JSON duality views)"]
  remote["Remote schema URLs<br/>(https only by default)"]
  networknt["NetworkNT json-schema-validator"]
  ci["CI build / ops tooling"]

  dev -->|"annotates beans"| javac
  javac -->|"runs"| proc
  proc -->|"writes *.schema.json"| app
  app -->|"validate values"| val
  val -.->|"optional engine"| networknt
  dev -->|"Gradle/Maven build"| gen
  gen -->|"JDBC metadata queries"| oracle
  gen -->|"fetch $ref"| remote
  cfg -->|"reads schemas"| mncore
  cfg -->|"reads Environment"| app
  ci -->|"runs CLI"| cfg
```

## Module (container) view

Module directories are `json-schema-*`; with `useStandardizedProjectNames = true` (`settings.gradle`) each is published as `micronaut-json-schema-<suffix>`.

```mermaid
flowchart TD
  ann["annotations<br/>@JsonSchema, @GeneratedFromJsonSchema, JsonSchemaNaming"]
  common["common<br/>Schema model, JsonSchemaMapperFactory"]
  proc["processor<br/>JsonSchemaVisitor"]
  utils["utils<br/>JsonSchemaClassPathResourceLoader"]
  validator["validator<br/>JsonSchemaValidator + built-in engine"]
  nnt["validator-networknt<br/>NetworkNtJsonSchemaValidator"]
  validation["validation<br/>(aggregate, no code)"]
  cfgval["configuration-validator"]
  gen["generator<br/>SourceGenerator, records pipeline"]
  gradle["gradle-plugin<br/>io.micronaut.jsonschema.records"]
  maven["maven-plugin<br/>generate-from-json-schema-sources"]
  bom["bom"]

  proc --> ann
  proc --> common
  utils --> ann
  validator --> utils
  nnt --> validator
  validation --> validator
  validation --> nnt
  cfgval --> utils
  gen --> ann
  gen --> common
  gradle --> gen
  maven --> gen
```

| Module | Role | Runs at | Page |
|---|---|---|---|
| `json-schema-annotations` | `@JsonSchema`, `@GeneratedFromJsonSchema`, shared naming rules `JsonSchemaNaming` | compile + runtime | [Processor](components/processor.md) |
| `json-schema-common` | Jackson-serialisable `Schema` model and `JsonSchemaMapperFactory` | compile/build time | [Processor](components/processor.md) |
| `json-schema-processor` | `JsonSchemaVisitor`, a Micronaut `TypeElementVisitor` registered via `META-INF/services` | compile time | [Processor](components/processor.md) |
| `json-schema-utils` | Classpath schema loaders, `micronaut.jsonschema` config | runtime | [Validator](components/validator.md) |
| `json-schema-validator` | `JsonSchemaValidator` API + built-in engine (drafts 04 to 2020-12) | runtime | [Validator](components/validator.md) |
| `json-schema-validator-networknt` | `@Replaces` the default validator with NetworkNT | runtime | [Validator](components/validator.md) |
| `json-schema-validation` | Backwards-compatible aggregate of the two above (no sources) | runtime | [Validator](components/validator.md) |
| `json-schema-generator` | Schema to Java/Kotlin bean generation; discovery pipeline; Oracle providers | build time | [Generator](components/generator.md), [Records pipeline](components/records-pipeline.md) |
| `json-schema-gradle-plugin` | Gradle plugin `io.micronaut.jsonschema.records` | build time | [Records pipeline](components/records-pipeline.md) |
| `json-schema-maven-plugin` | Maven goal `generate-from-json-schema-sources` | build time | [Records pipeline](components/records-pipeline.md) |
| `json-schema-configuration-validator` | Validates `Environment` against config schemas; endpoints; CLI | runtime / CI | [Configuration validator](components/configuration-validator.md) |
| `json-schema-bom` | Bill of materials | — | [Development](development.md) |
| `test-suite*`, `test-suite-generator-*`, `test-suite-validator-tck` | Java/Groovy/Kotlin/Python test suites and the validator TCK | test | [Development](development.md) |

## Key design decisions

### One naming rule shared by build time and run time
`JsonSchemaNaming` (`json-schema-annotations/src/main/java/io/micronaut/jsonschema/naming/JsonSchemaNaming.java`) computes a schema's title, `$id`, URI and file name. The processor uses it to write `META-INF/<outputLocation>/<kebab-name>.schema.json`; the runtime loaders use the same methods to find the file for a `Class`. Keeping it in the tiny annotations module lets both sides depend on it without pulling in the processor.

### Schemas reference each other through the classpath by default
Since 2.3.2 the default base URI is `classpath:META-INF/<outputLocation>` (`JsonSchemaNaming.defaultBaseUri`), so `$ref`s between generated schemas resolve without any network. The older default `http://localhost:8080/schemas/` survives as the default of `micronaut.jsonschema.validation.base-uri` so that schemas compiled with older versions keep working (`JsonSchemaValidatorConfiguration`).

### Built-in validator first, NetworkNT optional
The `json-schema-validator` module contains its own JSON Schema engine (`validation/engine/*`) and the NetworkNT implementation is a separate module that `@Replaces` it. The reason is recorded in `gradle/libs.versions.toml` and `json-schema-bom/build.gradle`: managing NetworkNT 3.x in the BOM would force it on applications such as Apache Camel that need NetworkNT 2.x (same `com.networknt.schema` package). The BOM therefore deliberately does **not** manage `json-schema-validator`. `micronaut-json-schema-validation` keeps its pre-2.3.2 behaviour by depending on both modules, so NetworkNT wins there.

### Discovery is pluggable and opt-in
Record generation from discovered schemas goes through the `SchemaDiscoveryProvider` SPI. The two Oracle providers are built in; others are loaded with `ServiceLoader` from a separate provider classpath. The Maven goal is inert unless `jsonSchemaRecords.skip=false`, and the Gradle task only runs when invoked or wired up.

### Optional management integration
The configuration validator compiles against `micronaut-management` as `compileOnly`; its endpoints and health indicators are guarded by `@Requires(classes = Endpoint.class | HealthIndicator.class)`, so applications without management get only the `ConfigurationErrors` bean.

## Directory layout

| Path | Contents |
|---|---|
| `json-schema-*/` | Published modules (see table above) |
| `test-suite/`, `test-suite-groovy/`, `test-suite-kotlin/`, `test-suite-python/` | Processor + validator tests per language |
| `test-suite-generator-java/` etc. | Generator tests; JSON fixtures in `test-suite-generator-java/src/test/resources` |
| `test-suite-validator-tck/` | Validator TCK (tests in `src/main`) plus the upstream `JSON-Schema-Test-Suite` |
| `buildSrc/` | Convention plugins and test-only `BeanGeneratorTask`, `MockSchemaServerService` |
| `src/main/docs/guide/` | Asciidoc user guide (`toc.yml`) |
| `.github/workflows/` | CI, release, snapshot, GraalVM and Python pipelines |
