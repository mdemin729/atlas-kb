---
title: micronaut-json-schema
summary: Micronaut modules that generate JSON Schema from annotated beans, generate Java/Kotlin types from JSON Schema, validate JSON against schemas, and validate application configuration.
order: 0
sources:
  - README.md
  - settings.gradle
---

# micronaut-json-schema

`micronaut-json-schema` (version 2.4.0, group `io.micronaut.jsonschema`) is the Micronaut project's JSON Schema toolkit. It is a multi-module Gradle build of libraries and build plugins, not a service. Its guide describes it as helping "transform schemas to beans and beans to schemas", plus a configuration validator that checks Micronaut configuration against schemas on the classpath.

Four capabilities: an annotation processor that writes `META-INF/schemas/*.schema.json` for `@JsonSchema` types; a source generator (and Gradle/Maven plugins) that turns JSON Schema into Java records/classes or Kotlin data classes, optionally discovering schemas from Oracle databases; runtime `JsonSchemaValidator` implementations (built-in engine or NetworkNT); and a configuration/dependency-injection validator with CLI, HTML/JSON reports, management endpoints and health indicators.

Technologies: Java 25 in CI, Gradle with Micronaut build plugins, Micronaut core/inject/json, Micronaut SourceGen and Serde, Jackson, NetworkNT json-schema-validator (optional), Testcontainers Oracle for tests, Asciidoc docs.

```mermaid
flowchart LR
    app["Micronaut application"]
    subgraph repo["micronaut-json-schema"]
        proc["processor + annotations"]
        gen["generator + gradle/maven plugins"]
        val["validator modules"]
        cfg["configuration-validator"]
    end
    app -->|"@JsonSchema"| proc
    app -->|"schemas to types"| gen
    app -->|"validate JSON"| val
    app -->|"validate config"| cfg
    gen -.->|"JDBC discovery"| oracle["Oracle DB"]
```

## Pages

- [Architecture](architecture.md): module map, dependencies, design decisions and directory layout.
- [Interfaces](interfaces.md): published artifacts, plugin ids, CLI, endpoints, SPIs, and what the repo consumes.
- [Annotation processor and annotations](components/processor.md): how `@JsonSchema` beans become schema files; processor options.
- [Source generator and build plugins](components/generator.md): schema-to-source generation, records pipeline, Oracle providers, Gradle and Maven plugins.
- [Runtime validators and schema loading](components/validators.md): `JsonSchemaValidator`, built-in versus NetworkNT, classpath loaders.
- [Configuration validator](components/configuration-validator.md): config and DI validation, CLI, endpoints, rule SPI.
- [Development, build and CI](development.md): building, test suites, workflows, release.
