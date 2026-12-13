---
title: Annotations, common serialization and AsciiDoc modules
summary: The small supporting modules - micronaut-openapi-annotations (OpenAPIGroup, OpenAPIInclude, ...), micronaut-openapi-common (Jackson 3 mappers for the Swagger model) and micronaut-openapi-adoc (FreeMarker AsciiDoc).
order: 60
sources:
  - openapi-annotations/src/main/java/io/micronaut/openapi/annotation
  - openapi-common/src/main/java/io/micronaut/openapi/OpenApiUtils.java
  - openapi-common/src/main/java/io/micronaut/openapi/swagger/core/util/ObjectMapperFactory.java
  - openapi-adoc/src/main/java/io/micronaut/openapi/adoc/OpenApiToAdocConverter.java
  - openapi/src/main/java/io/micronaut/openapi/visitor/AdocModule.java
---

# Annotations, common serialization and AsciiDoc modules

## micronaut-openapi-annotations

These annotations live in application code, next to the Swagger `io.swagger.v3.oas.annotations.*` ones (re-exported through `api(libs.managed.swagger.annotations)` in `openapi-annotations/build.gradle.kts`). The processor reads them at compile time. Package: `io.micronaut.openapi.annotation`.

| Annotation | Purpose | Handled by |
|---|---|---|
| `@OpenAPIGroup` | Puts an endpoint or controller into one or more groups (with `exclude`) so it lands in a per-group spec file | `OpenApiGroupInfoVisitor`, `AbstractOpenApiEndpointVisitor` |
| `@OpenAPIGroupInfo` / `@OpenAPIGroupInfos` | Per-group `@OpenAPIDefinition` info, filename, security schemes, adoc settings | `OpenApiGroupInfoVisitor`, `OpenApiApplicationVisitor` |
| `@OpenAPIInclude` / `@OpenAPIIncludes` | Include already-compiled controllers or endpoints by class, class name or package, with extra tags, security, groups and a custom URI | `OpenApiIncludeVisitor` |
| `@OpenAPIExclude` / `@OpenAPIExcludes` | Exclude controllers or endpoints from the spec | `OpenApiExcludeVisitor` |
| `@OpenAPIManagement` | Shortcut for `@OpenAPIInclude` of all Micronaut management endpoints | `OpenAPIManagementAnnotationMapper` |
| `@OpenAPISecurity` | Shortcut for `@OpenAPIInclude` of micronaut-security `LoginController`, `LogoutController`, `KeysController`, `OauthController` | `OpenAPISecurityAnnotationMapper` |
| `@OpenAPIDecorator` | Prefix/suffix for operationIds, for example when one interface is mounted twice | endpoint visitors |
| `@OpenAPIExtraSchema` / `@OpenAPIExtraSchemas` | Keep schemas that no endpoint references (or exclude some) | `OpenApiExtraSchemaVisitor` |
| `@OpenAPIRequest` | Alternative to Micronaut `@RequestBean`, for example in Spring Boot apps | `AbstractOpenApiEndpointVisitor.processRequestBean` |

The build excludes `micronaut-inject-java` and the core BOM so that the module only pulls in Micronaut API types, not the compiler.

## micronaut-openapi-common

This module serializes and deserializes `io.swagger.v3.oas.models.*` with **Jackson 3** (`tools.jackson.*`). It is shared by the processor and the adoc module.

- `OpenApiUtils` (`openapi-common/src/main/java/io/micronaut/openapi/OpenApiUtils.java`) exposes ready-made mappers: `JSON_MAPPER` / `JSON_MAPPER_31`, `CONVERT_JSON_MAPPER` / `_31`, `YAML_MAPPER` / `_31`, and `OPENAPI_31_VERSION = "3.1.0"`.
- `swagger/core/util/ObjectMapperFactory` builds them, registering `DeserializationModule` / `DeserializationModule31` and the mixins.
- `swagger/core/jackson/*Serializer` and `mixin/*Mixin` are Micronaut ports of the swagger-core Jackson support: `SchemaSerializer`, `Schema31Serializer`, `PathsSerializer`, `ApiResponsesSerializer`, mixins for `OpenAPI`, `Schema`, `Components`, `Info`, `Operation`, `MediaType`, `Example`, `Discriminator` and others.
- `swagger/core/util/*Deserializer` covers models, parameters, paths, callbacks, security schemes and API responses, for both 3.0 and 3.1.

The Javadoc and code do not say why these are ported rather than taken from `io.swagger.core.v3:swagger-core`. A plausible reason is the move to Jackson 3, but that is not stated in the sources.

The module applies the `binary-compatibility-check` plugin (`openapi-common/build.gradle.kts`), so changes to its public API are checked against the previous release.

## micronaut-openapi-adoc

This module converts an `OpenAPI` model to AsciiDoc with FreeMarker.

- **Entry points** (`OpenApiToAdocConverter`):
  - `convert()` reads system properties: `micronaut.openapi.adoc.openapi.path` (required), `micronaut.openapi.adoc.output.dir` (default `build/generated`), `micronaut.openapi.adoc.output.filename` (default `openApiDoc.adoc`).
  - `convert(OpenAPI, Map props, Writer)` is the in-process variant.
- **Templates**: `openapi-adoc/src/main/resources/template/*.ftl`. The root is `openApiDoc.ftl`, with sub-templates `overview`, `paths`, `definitions`, `parameters`, `requestBody`, `responses`, `content`, `examples`, `headers`, `links`, `properties`, `propertyDescription`, `schemaType`, `securityRequirements`, `servers`, `externalDocs`.
  - Sub-templates can be overridden with `micronaut.openapi.adoc.templates.<name>`.
  - Extra template directories come from `micronaut.openapi.adoc.template.dir`, comma-separated, with `classpath:` or `file:` prefixes. They are searched before the built-in ones.
  - The root template file is set by `micronaut.openapi.adoc.template.filename`.
- **Markdown handling**: `md/MdToAdocConverter` turns Markdown descriptions (pegdown/parboiled) into AsciiDoc before rendering.
- **Invocation from the processor**: `OpenApiApplicationVisitor.writeYamlToFile` checks with `Class.forName` whether `io.micronaut.openapi.adoc.OpenApiToAdocConverter` is on the processor classpath. It calls `AdocModule.convert` per document when `micronaut.openapi.adoc.enabled` is true and the group has adoc enabled. `openapi` only has a `compileOnly` dependency on this module.
