---
title: Glossary
summary: Project-specific terms - visitor, EndpointInfo, OpenApiInfo, group, version, views spec, extra schema, decorator, adoc, test mode - and where each lives in the code.
order: 100
sources:
  - openapi/src/main/java/io/micronaut/openapi/visitor
  - openapi/src/main/java/io/micronaut/openapi/visitor/group
  - openapi/src/main/java/io/micronaut/openapi/view
---

# Glossary

| Term | Meaning | Code |
|---|---|---|
| Visitor | A Micronaut `TypeElementVisitor` that the compiler calls for annotated classes and methods. This project's processing logic consists of these visitors. | `openapi/src/main/java/io/micronaut/openapi/visitor/OpenApi*Visitor.java` |
| `VisitorContext` | Micronaut compile-time context. Used here to read `-A` options, write `META-INF` files and store attributes shared between visitors. | `ContextUtils` |
| `EndpointInfo` | One operation (URL, HTTP method, Swagger `Operation`, groups, version) collected by an endpoint visitor before the final documents are assembled. | `openapi/src/main/java/io/micronaut/openapi/visitor/group/EndpointInfo.java` |
| `OpenApiInfo` | One output document (OpenAPI model plus filename, group, version, adoc flag). The final result is a map keyed by `Pair<version, group>`. | `openapi/src/main/java/io/micronaut/openapi/visitor/group/OpenApiInfo.java` |
| Group | A named subset of endpoints that produces its own spec file. Set with `@OpenAPIGroup`, package rules or `micronaut.openapi.groups.*`. | `openapi/src/main/java/io/micronaut/openapi/visitor/group/GroupProperties.java` |
| Version | An API version from micronaut-router `@Version`. Each version gets its own document. | `openapi/src/main/java/io/micronaut/openapi/visitor/group/RouterVersioningProperties.java` |
| Common endpoints | Endpoints with no group or version. They are copied into every group/version document unless excluded. | `OpenApiApplicationVisitor.divideOpenapiByGroupsAndVersions` |
| Views spec | The comma-separated `key=value` string in `micronaut.openapi.views.spec` that turns on HTML UIs. | `openapi/src/main/java/io/micronaut/openapi/view/OpenApiViewConfig.java` |
| Mapping path | URL segment where the spec is assumed to be served (`swagger` by default). Used to build the URL the views fetch. | `OpenApiViewConfig.DEFAULT_SPEC_MAPPING_PATH` |
| Extra schema | A schema kept in `components.schemas` even though nothing references it. | `@OpenAPIExtraSchema`, `OpenApiExtraSchemaVisitor` |
| Schema decorator | Prefix/postfix added to schema names by package, used to resolve clashing class names. | `ConfigUtils.getSchemaDecoration` |
| `@OpenAPIDecorator` | Prefix/suffix for operationIds. | `openapi-annotations/.../OpenAPIDecorator.java` |
| Additional files | Hand-written OpenAPI YAML/JSON merged into the generated document. | `micronaut.openapi.additional.files` |
| Adoc | AsciiDoc output produced by `micronaut-openapi-adoc` from the generated spec. | `OpenApiToAdocConverter`, `AdocModule` |
| Generator extensions | `x-enum-varnames`, `x-enum-descriptions`, `x-deprecated` and similar, added so that OpenAPI Generator produces more accurate clients. | `micronaut.openapi.generator.extensions.enabled` |
| Test mode | Context attribute `io.micronaut.OPENAPI_TEST`. Output is kept in static fields instead of being written to files. | `Utils.isTestMode` |
| Codegen | An openapi-generator `CodegenConfig` implementation, here `Java/KotlinMicronaut{Client,Server}Codegen`. | `openapi-generator/src/main/java/io/micronaut/openapi/generator/` |
| Parameter / response-body mapping | Generator options that replace spec parameters or header-carrying responses with custom Java types (for example `Pageable`, `Page`). | `ParameterMapping`, `ResponseBodyMapping` |
