---
title: micronaut-openapi overview
summary: Micronaut library suite that generates OpenAPI 3.x specs and UI views at compile time and generates Micronaut client/server code from OpenAPI definitions.
order: 0
sources:
  - README.md
  - settings.gradle.kts
  - gradle.properties
---

# micronaut-openapi

This Gradle monorepo (group `io.micronaut.openapi`, version 7.3.2) integrates Micronaut with OpenAPI/Swagger. Its main product is an annotation processor that inspects Micronaut controllers and Swagger annotations while the application compiles and writes an OpenAPI 3.0/3.1 file (YAML or JSON) plus optional static viewers (Swagger UI, ReDoc, RapiDoc, OpenAPI Explorer, Scalar, RapiPDF). Doing the work in the compiler avoids runtime memory and CPU cost.

The second product is `micronaut-openapi-generator`, a set of OpenAPI Generator codegens (`java-micronaut-client/server`, `kotlin-micronaut-client/server`) that produce Micronaut code from an existing definition. It is normally invoked by the external Micronaut Gradle plugin. Smaller modules supply annotations, shared Jackson serializers, an OpenAPI-to-AsciiDoc converter and a BOM.

Technologies: Java, Kotlin (Gradle Kotlin DSL, `buildSrc`), Micronaut inject/visitor API, Swagger core/parser, OpenAPI Generator with Mustache templates, FreeMarker, JUnit; docs in AsciiDoc; CI on GitHub Actions.

```mermaid
flowchart LR
    app["Micronaut app sources"] -->|"compile"| proc["micronaut-openapi processor"]
    proc --> spec["META-INF/swagger spec and views"]
    defn["OpenAPI definition"] --> gen["micronaut-openapi-generator"]
    plugin["Micronaut Gradle plugin"] --> gen
    gen --> code["Generated client/server code"]
    proc --> common["annotations, common, adoc"]
```

## Pages

- [Architecture](architecture.md): module map, dependencies, design decisions, directory layout.
- [Interfaces](interfaces.md): published artifacts, generator names, consumed libraries and services.
- [openapi processor](components/openapi-processor.md): visitors, pipeline, views and configuration options of the compile-time generator.
- [openapi-generator](components/openapi-generator.md): code generation entry point, codegens, templates and test approach.
- [Supporting modules](components/supporting-modules.md): annotations (retention, members), common Jackson mappers/mixins for OpenAPI 3.0 and 3.1, adoc converter, BOM.
- [docs-examples](components/docs-examples.md): the Java, Kotlin, Groovy and Python example apps behind the guide snippets and spec assertions.
- [Flows](flows.md): spec generation, groups/versions, code generation sequences.
- [Development](development.md): build, tests, CI workflows, release.
- [Glossary](glossary.md): project-specific terms.
