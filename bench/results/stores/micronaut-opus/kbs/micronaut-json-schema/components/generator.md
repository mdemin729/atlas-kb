---
title: Source generator (beans from schema)
summary: How json-schema-generator's SourceGenerator turns JSON Schema files, URLs or folders into Java/Kotlin @Serdeable classes, records, interfaces and enums via micronaut-sourcegen.
order: 50
sources:
  - json-schema-generator/build.gradle
  - json-schema-generator/src/main/java/io/micronaut/jsonschema/generator/SourceGenerator.java
  - json-schema-generator/src/main/java/io/micronaut/jsonschema/generator/GeneratorMain.java
  - json-schema-generator/src/main/java/io/micronaut/jsonschema/generator/loaders/UrlLoader.java
  - json-schema-generator/src/main/java/io/micronaut/jsonschema/generator/utils
  - buildSrc/src/main/groovy/io.micronaut.build.internal.test-suite-generator.gradle
  - src/main/docs/guide/generator/usage.adoc
  - src/main/docs/guide/generator/registration.adoc
---

# Source generator (beans from schema)

Module: `json-schema-generator` (published as `micronaut-json-schema-generator`). This page covers the core schema-to-source engine; the discovery pipeline and build plugins built on top of it are in [Records pipeline](records-pipeline.md).

## Responsibility

Read one or more JSON Schemas and write source files for Micronaut Serialization (`@Serdeable`) types. Code is produced with **micronaut-sourcegen** (`SourceGenerators.findByLanguage`), so the output language is whatever sourcegen supports; the guide documents `JAVA` and `KOTLIN` (`src/main/docs/guide/generator/usage.adoc`). Groovy and Python applications consume the generated Java classes.

## Entry points

| Entry point | Use |
|---|---|
| `SourceGenerator(String lang)` / `SourceGenerator(Language, GeneratorContext)` + `generate(SourceGeneratorConfig)` | Programmatic, documented "run-time generation" API (package `io.micronaut.jsonschema.generator`, marked `@Internal`) |
| `generate(SourceGeneratorConfig, Schema)` | Used by the records pipeline with a pre-loaded, pre-processed schema |
| `GeneratorMain.main(String[9])` | `@Internal` CLI-style entry point used by the build's own `BeanGeneratorTask` in `buildSrc` for the generator test suites |
| `SourceGeneratorConfigBuilder` | `withInputStream`, `withJsonUrl`, `withJsonFile`, `withInputFolder`, `withOutputFolder`, `withOutputPackageName`, `withOutputFileName`, `withGeneratedAnnotation` |

Input precedence (guide): `inputFolder`, then `inputStream`, `jsonUrl`, `jsonFile`. In folder mode every `*.schema.json` under the folder is processed and `generate` returns `null`; in single-input mode it returns the top-level `File`.

## Internal structure

```mermaid
flowchart TD
  cfg["SourceGeneratorConfig"] --> load["loaders: FileLoader, UrlLoader,<br/>StreamLoader, FileProcessor"]
  load --> schema["Schema model<br/>(json-schema-common)"]
  schema --> save["saveDefinitions<br/>register $defs and oneOf in GeneratorContext"]
  save --> decide["generateFromSchema<br/>choose ENUM / CLASS / INTERFACE / RECORD"]
  decide --> build["buildEnum / buildClass /<br/>buildInterface / buildRecord"]
  build --> types["TypeAggregator: JSON type to TypeDef<br/>AnnotationsAggregator: Jackson + validation annotations"]
  build --> sg["micronaut-sourcegen<br/>SourceGenerator.write(ObjectDef)"]
  sg --> out["outputPath/package/Name.java or .kt"]
```

### Choosing what to emit (`generateFromSchema`, `SourceGenerator.java:334`)

| Schema shape | Emitted |
|---|---|
| `enum` | enum |
| top-level `oneOf` with `properties`/`type`/`allOf` | class (superclass of the alternatives) |
| top-level `oneOf` only | interface |
| inherited by another schema, or `shouldBeAClass` | class |
| plain object | record |
| non-object top level | nothing (returns `null`) |

`$defs` entries that are referenced are generated as separate types; a `$defs` key `//` is treated as a comment appended to the description. Superclass/superinterface definitions are registered only after the parent file has been written.

### `@GeneratedFromJsonSchema`

When `generatedAnnotation` is on, generated types get `io.micronaut.jsonschema.GeneratedFromJsonSchema` (class retention) so JaCoCo excludes them while Micronaut still creates bean introspections. The generated code then needs `micronaut-json-schema-annotations` on the compile classpath (compile-only is enough).

### Remote references

`UrlLoader` only fetches URLs that match an allow-list; the default is `^https://.*/.*.json` (`UrlLoader.java:42`). Add patterns with `UrlLoader.addAllowedUrlPatterns` (or `GeneratorMain` argument 8). The records pipeline never fetches remote schemas during generation (`SourceGenerator.java:725`).

### Records profile

`GeneratorContext.enableJsonSchemaRecordsProfile()` switches on stricter behaviour used by the records pipeline: fail fast on generated member-name collisions, model open objects with no declared properties, report unsupported unions/refs as warnings and fall back to `Object`, treat arrays without `items` as arrays of unconstrained values. Warnings are collected in `getWarnings()`.

## Non-obvious behaviour

- `SourceGenerator` keeps `inputFileName`, `language`, `outputPath` and `outputPackageName` in **static** fields, so concurrent generations in one JVM can interfere. The records pipeline creates a new `SourceGenerator` per schema sequentially.
- The `test-suite-generator-*` builds start a `MockSchemaServerService` on `127.0.0.1:38080` serving `test-suite-generator-java/src/test/resources/_fixtures`, so fixture `$ref`s resolve without a real network (`buildSrc/src/main/groovy/io.micronaut.build.internal.test-suite-generator.gradle`).
- Supported keywords and limitations are listed in `src/main/docs/guide/generator/support.adoc`.
