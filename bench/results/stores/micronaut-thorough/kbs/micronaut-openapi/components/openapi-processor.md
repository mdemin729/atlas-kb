---
title: openapi — compile-time processor
summary: How the micronaut-openapi module turns controllers and Swagger annotations into an OpenAPI file and UI views during compilation, with visitors, config options and grouping.
order: 20
sources:
  - openapi/src/main/java/io/micronaut/openapi/visitor/OpenApiApplicationVisitor.java
  - openapi/src/main/java/io/micronaut/openapi/visitor/OpenApiControllerVisitor.java
  - openapi/src/main/java/io/micronaut/openapi/visitor/OpenApiEndpointVisitor.java
  - openapi/src/main/java/io/micronaut/openapi/view/OpenApiViewConfig.java
  - openapi/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor
  - src/main/docs/guide/configuration/availableOptions.adoc
---

# openapi — compile-time processor

Module `openapi`, artifact `io.micronaut.openapi:micronaut-openapi`. Added to `annotationProcessor` / `ksp` / `kapt` of a Micronaut app, it generates the OpenAPI document and optional HTML viewers while the app compiles.

## Visitors

All are `io.micronaut.inject.visitor.TypeElementVisitor`s registered in `openapi/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor`.

| Visitor | Role |
|---|---|
| `OpenApiApplicationVisitor` | Entry/exit point. `visitClass` only reacts to classes annotated `@OpenAPIDefinition`, `@OpenAPIGroupInfo(s)`; reads global info, tags, servers, security. `finish` assembles and writes everything. |
| `OpenApiControllerVisitor` | Visits `@Controller` classes (`TypeElementVisitor<Object, HttpMethodMapping>`), builds paths/operations. Honors `@Requires` against active environments. |
| `OpenApiEndpointVisitor` | Same for Micronaut management endpoints (and Spring actuator-style endpoints via `visitor/management`). |
| `OpenApiIncludeVisitor` / `OpenApiExcludeVisitor` | Process `@OpenAPIInclude` (pull in controllers from other modules/libraries) and `@OpenAPIExclude`. |
| `OpenApiJacksonVisitor` | Collects Jackson metadata (e.g. discriminators, see `postprocessors/JacksonDiscriminatorPostProcessor`). |
| `OpenApiGroupInfoVisitor` | Handles `@OpenAPIGroupInfo` per-group metadata. |
| `OpenApiExtraSchemaVisitor` | Adds schemas marked by `@OpenAPIExtraSchema` (needs `micronaut.openapi.schema.extra.enable`). |

Shared base classes: `AbstractOpenApiVisitor` (schema building) and `AbstractOpenApiEndpointVisitor` (operation building). Helpers: `ConfigUtils` (option lookup), `ContextUtils`, `FileUtils`, `OpenApiNormalizeUtils`, `GroupUtils`, `DynamicRefUtils` (OpenAPI 3.1 `$dynamicRef`).

Annotation mappers (`annotation/mappers`): `OpenAPISecurityAnnotationMapper` rewrites `@OpenAPISecurity` into an `@OpenAPIInclude` of micronaut-security controllers (`LoginController`, `LogoutController`, `KeysController`, `OauthController`); `OpenAPIManagementAnnotationMapper` does the same for management endpoints. `annotation/transformers` contains ~45 `*RetentionPolicyAnnotationTransformer`s that make Swagger annotations (normally source-retention) visible to Micronaut's annotation metadata.

## Pipeline

1. `start`: `Utils.init(context)` resets state.
2. Per class: controller/endpoint visitors register `EndpointInfo`s; the application visitor stores the base `OpenAPI` in the context (`Utils.ATTR_OPENAPI`).
3. `finish` (`OpenApiApplicationVisitor.java:604`): skipped when disabled or when nothing new was visited; else `processEndpoints`, `mergeMicronautEndpointInfos`, `divideOpenapiByGroupsAndVersions` (one `OpenApiInfo` per group/version pair), `postProcessOpenApi` (incl. `mergeAdditionalOpenApiFiles`, duplicate operation/schema resolution, removing unused schemas up to 100 iterations), `writeYamlToFile`, then `generateViews`.
4. Output default: `META-INF/swagger/${applicationName}-${version}.yml` (YAML, or JSON if `micronaut.openapi.json.format=true`); views under `META-INF/swagger/views/`.

## Views

`OpenApiViewConfig.fromSpecification` merges the properties file with the `micronaut.openapi.views.spec` string (`swagger-ui.enabled=true,mapping.path=...`). Renderers: Swagger UI, ReDoc, RapiDoc, OpenAPI Explorer, Scalar, plus RapiPDF; none enabled by default. HTML/JS/CSS templates are in `templates/<renderer>/` resources; JS bundles are fetched from `cdn.jsdelivr.net` at build time. The views are served by the application as static resources (mapping path default `swagger`); serving config is not in this repo's Java sources beyond the generated files (not determined further).

## Configuration

Options are read in this order of sources: annotation-processor `-A` options / system properties, then a properties file (`micronaut.openapi.config.file`, default search `src/main/resources/`), plus `application.yml` loaded through the Micronaut `Environment` when `micronaut.openapi.environments.enabled` is true. Full table: `src/main/docs/guide/configuration/availableOptions.adoc`. Notable options:

| Option | Default | Effect |
|---|---|---|
| `micronaut.openapi.enabled` | true | Master switch |
| `micronaut.openapi.openapi31.enabled` | false | Emit OpenAPI 3.1 |
| `micronaut.openapi.swagger.file.generation.enabled` | true | Disable to only render views for an existing spec |
| `micronaut.openapi.additional.files` (+ `-merge-mode`, include/exclude patterns) | merge mode `replace` | Merge extra YAML/JSON; schemes `file:`, `classpath:`, `project:` |
| `micronaut.openapi.views.spec` | — | Which UIs to render |
| `micronaut.openapi.target.file`, `.filename`, `.views.dest.dir` | see guide | Output naming |
| `micronaut.openapi.project.dir` | auto | Needed for Kotlin incremental processing |
| `micronaut.openapi.docs.format` | `HTML_TO_MD` | Javadoc/KDoc conversion (`PLAIN`, `HTML_TO_MD`, `MD_TO_HTML`) |
| `micronaut.openapi.schema.*` | — | Mapping, decorators (prefix/postfix), name separators, duplicate resolution, dynamic refs |
| `micronaut.openapi.tag.generation.*` | off | Auto tags by class/package |
| `micronaut.openapi.groups.*`, `micronaut.openapi.versioning.enabled` | versioning true | Groups and router versions |
| `endpoints.*` | `endpoints.enabled=false` | Management endpoint documentation |
| `micronaut.openapi.security.enabled` | true | Derive security schemes from micronaut-security |

## Non-obvious behaviour

- Without a class annotated `@OpenAPIDefinition` (or group info), no document is produced (`ignore()` in `OpenApiApplicationVisitor`).
- Errors during `visitClass` are logged as warnings, not compilation failures; `finish` rethrows.
- `Utils.isTestMode()` exposes the model to tests; the module's tests compile sources in-process using the `micronaut.openapi.test.processor.classpath` system property (`openapi/build.gradle.kts`).
- Related: [supporting modules](supporting-modules.md) for serialization and Adoc conversion.
