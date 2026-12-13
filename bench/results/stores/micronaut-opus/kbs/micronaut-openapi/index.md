---
title: micronaut-openapi
summary: Micronaut libraries that generate OpenAPI 3.x specs, Swagger UI/Redoc/RapiDoc/Scalar views and AsciiDoc at compile time, and generate Micronaut Java/Kotlin clients and servers from OpenAPI definitions.
order: 0
sources:
  - README.md
  - settings.gradle.kts
  - gradle.properties
---

# micronaut-openapi

micronaut-openapi (version 7.3.2, Maven group `io.micronaut.openapi`) is the Micronaut project's OpenAPI/Swagger integration. Its main product, `micronaut-openapi`, is an **annotation processor**. It runs while a Micronaut application is compiled, reads `@Controller` classes, management endpoints and Swagger `io.swagger.v3.oas.annotations.*` annotations, and writes an OpenAPI 3.0 or 3.1 document (YAML or JSON) into `META-INF/swagger/` of the compiled output. The README gives the reason for doing this at compile time: the running application then needs no reflection and no extra memory to produce its API description.

On top of the spec, the processor can render static HTML views (Swagger UI, Redoc, RapiDoc, OpenAPI Explorer, Scalar, with RapiPDF). With `micronaut-openapi-adoc` on the processor path it also writes AsciiDoc. It can split the API into several documents by group or API version, merge in hand-written spec files, and document micronaut-security and micronaut-management/Spring Boot actuator endpoints. All configuration is read at compile time from `-A` options, system properties, `openapi.properties` or the application's `application.yml`.

The repository also ships `micronaut-openapi-generator`, which works in the opposite direction. Built on `org.openapitools:openapi-generator`, it turns an OpenAPI definition into Micronaut **client or server sources in Java or Kotlin**. The Micronaut Gradle plugin is meant to call it.

**Main technologies:** Java (CI builds on GraalVM JDK 25; the minimum supported JDK was not determined from the repository), Gradle Kotlin DSL with Micronaut build plugins, Micronaut 5 inject/AST APIs, swagger-core models and annotations, Jackson 3 (`tools.jackson`), openapi-generator with Mustache templates, FreeMarker, Spock/JUnit 5, and tests across Java, Groovy, Kotlin (kapt/ksp) and Python.

## Context

```mermaid
flowchart LR
  appsrc["Micronaut app sources<br/>+ Swagger annotations"]
  subgraph repo["micronaut-openapi repository"]
    proc["micronaut-openapi<br/>annotation processor"]
    ann["micronaut-openapi-annotations"]
    common["micronaut-openapi-common"]
    adoc["micronaut-openapi-adoc"]
    gen["micronaut-openapi-generator"]
  end
  out["META-INF/swagger/*.yml<br/>+ views + .adoc"]
  spec["OpenAPI definition"]
  gp["Micronaut Gradle plugin"]
  code["Generated Micronaut<br/>client/server code"]

  appsrc -->|"compiled with"| proc
  proc --> ann
  proc --> common
  proc -.->|"optional"| adoc
  proc --> out
  gp --> gen
  spec --> gen
  gen --> code
```

## Pages

- [Architecture](architecture.md): C4-style view of micronaut-openapi (compile-time spec generation, UI views, AsciiDoc conversion and the OpenAPI-to-Micronaut code generator), plus module dependencies and design decisions.
- [Interfaces](interfaces.md): what micronaut-openapi publishes (Maven artifacts, annotations, processor outputs, generator API and names) and what it consumes (libraries, Micronaut modules, CDNs, configuration keys).
- [OpenAPI processor (micronaut-openapi)](components/openapi-processor.md): how the compile-time visitors find controllers and endpoints, build the Swagger model, split it by group/version, post-process it and write META-INF/swagger files.
- [OpenAPI views](components/openapi-views.md): how `micronaut.openapi.views.spec` turns on HTML documentation views, where they are rendered, how the spec URL is computed, and which JS assets are bundled or loaded from CDNs.
- [Code generator (micronaut-openapi-generator)](components/openapi-generator.md): the OpenAPI-to-Micronaut source generator, covering the builder API, the four codegens, Mustache templates, options and the patched openapi-generator classes.
- [Annotations, common serialization and AsciiDoc modules](components/annotations-common-adoc.md): micronaut-openapi-annotations, micronaut-openapi-common (Jackson 3 mappers) and micronaut-openapi-adoc (FreeMarker AsciiDoc).
- [Configuration reference](configuration.md): where compile-time settings are read from, and the most important `micronaut.openapi.*` keys with their defaults.
- [Runtime flows](flows.md): sequence diagrams for compile-time spec generation, view rendering, `@OpenAPIInclude` processing and client/server code generation.
- [Development, testing and release](development.md): Gradle build, buildSrc convention plugins, test suites, CI workflows and publishing.
- [Glossary](glossary.md): project-specific terms and where each lives in the code.
