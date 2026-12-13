---
title: Supporting modules — annotations, common, adoc, bom
summary: What openapi-annotations, openapi-common, openapi-adoc and openapi-bom contain and who depends on them.
order: 40
sources:
  - openapi-annotations/build.gradle.kts
  - openapi-common/build.gradle.kts
  - openapi-adoc/build.gradle.kts
  - openapi-bom/build.gradle.kts
  - openapi-adoc/src/main/java/io/micronaut/openapi/adoc/OpenApiToAdocConverter.java
---

# Supporting modules

## openapi-annotations

Artifact `micronaut-openapi-annotations`. Files in `openapi-annotations/src/main/java/io/micronaut/openapi/annotation/`: `@OpenAPIDecorator`, `@OpenAPIExclude(s)`, `@OpenAPIExtraSchema/Schemas`, `@OpenAPIGroup(s)`, `@OpenAPIGroupInfo(s)`, `@OpenAPIInclude/Includes`, `@OpenAPIManagement`, `@OpenAPIRequest`, `@OpenAPISecurity`. It exposes `swagger-annotations` (`libs.managed.swagger.annotations`) plus `micronaut-core`, `micronaut-inject`, `micronaut-http` as `api`, so applications get `@OpenAPIDefinition`, `@Operation` etc. transitively. Guide pages: `src/main/docs/guide/micronautOpenApiAnnotations/`.

## openapi-common

Artifact `micronaut-openapi-common`, with binary-compatibility checking. Contains `OpenApiUtils` and a fork of Swagger's Jackson machinery under `io.micronaut.openapi.swagger.core`: serializers (`SchemaSerializer`, `Schema31Serializer`, `PathsSerializer`...), mixins for 3.0 and 3.1 model classes (`OpenAPIMixin`, `OpenAPI31Mixin`, `Schema31Mixin`...), deserializers and `ObjectMapperFactory`. Purpose: read/write both OpenAPI 3.0 and 3.1 consistently, used by the processor (`Utils.getYamlMapper()/getJsonMapper()`) and the adoc converter. Depends on `jackson-databind`, `jackson-dataformat-yaml`, `swagger-models`.

## openapi-adoc

Artifact `micronaut-openapi-adoc`. `OpenApiToAdocConverter.convert()` reads an OpenAPI file from the system property `OpenApiToAdocConfigProperty.MICRONAUT_OPENAPI_ADOC_OPENAPI_PATH`, renders FreeMarker templates (`TemplatePaths`: overview, paths, parameters, responses, definitions, ...) and writes to `build/generated/openApiDoc.adoc` by default (output dir and file name configurable by system properties; appends if the file exists). `md/MdToAdocConverter` (pegdown/parboiled) converts Markdown descriptions. The processor uses it through `AdocModule` (compileOnly dependency). User docs: `src/main/docs/guide/convertToAdoc.adoc`.

## openapi-bom

Artifact `micronaut-openapi-bom` (plugin `io.micronaut.build.internal.bom`) aligning versions of all published modules; suppressions for accepted version regressions are in `openapi-bom/build.gradle.kts`.
