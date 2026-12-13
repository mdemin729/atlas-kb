---
title: OpenAPI processor (micronaut-openapi)
summary: How the compile-time visitors in the openapi module find controllers and endpoints, build the Swagger model, split it by group/version, post-process it and write META-INF/swagger files.
order: 30
sources:
  - openapi/src/main/java/io/micronaut/openapi/visitor/OpenApiApplicationVisitor.java
  - openapi/src/main/java/io/micronaut/openapi/visitor/OpenApiControllerVisitor.java
  - openapi/src/main/java/io/micronaut/openapi/visitor/AbstractOpenApiEndpointVisitor.java
  - openapi/src/main/java/io/micronaut/openapi/visitor/OpenApiEndpointVisitor.java
  - openapi/src/main/java/io/micronaut/openapi/visitor/OpenApiIncludeVisitor.java
  - openapi/src/main/java/io/micronaut/openapi/visitor/ConfigUtils.java
  - openapi/src/main/java/io/micronaut/openapi/visitor/Utils.java
  - openapi/src/main/resources/META-INF/services
---

# OpenAPI processor (micronaut-openapi)

The `openapi` module (artifact `io.micronaut.openapi:micronaut-openapi`) is added to a project's annotation-processor path. Micronaut's compiler integration finds it through `ServiceLoader` files in `openapi/src/main/resources/META-INF/services/`.

## Registered extensions

| Service file | Implementations |
|---|---|
| `io.micronaut.inject.visitor.TypeElementVisitor` | `OpenApiApplicationVisitor`, `OpenApiControllerVisitor`, `OpenApiEndpointVisitor`, `OpenApiIncludeVisitor`, `OpenApiExcludeVisitor`, `OpenApiJacksonVisitor`, `OpenApiGroupInfoVisitor`, `OpenApiExtraSchemaVisitor` |
| `io.micronaut.inject.annotation.AnnotationMapper` | `OpenAPIManagementAnnotationMapper`, `OpenAPISecurityAnnotationMapper` |
| `io.micronaut.inject.annotation.AnnotationTransformer` | ~45 `*RetentionPolicyAnnotationTransformer`s, one per Swagger annotation (`Operation`, `Schema`, `Tag`, ...), each rewriting it to `RetentionPolicy.SOURCE` |

## Visitors

| Visitor | `getOrder()` | Triggers on | Responsibility |
|---|---|---|---|
| `OpenApiJacksonVisitor` | 200 | Jackson annotations | Records `@JsonTypeInfo`/subtype data used for discriminators |
| `OpenApiApplicationVisitor` | 100 | `io.swagger.v3.oas.annotations.*`, `@OpenAPIGroupInfo(s)` | Reads `@OpenAPIDefinition` (info, tags, servers, security, security schemes). Its `finish()` assembles and writes the final documents. |
| `OpenApiExcludeVisitor` | 80 | `@OpenAPIExclude` | Marks classes/packages to skip |
| `OpenApiIncludeVisitor` | 70 | `@OpenAPIInclude` (and, through mappers, `@OpenAPIManagement`, `@OpenAPISecurity`) | Visits already-compiled classes by name or package with ad-hoc controller/endpoint visitors (`OpenApiIncludeVisitor.java:65`) |
| `OpenApiControllerVisitor` | 50 | `io.micronaut.http.annotation.*`, `io.swagger.v3.oas.annotations.*` | Turns `@Controller` methods into operations |
| `OpenApiEndpointVisitor` | 40 | `io.micronaut.management.endpoint.annotation.Endpoint`, `org.springframework.boot.actuate.endpoint.web.annotation.WebEndpoint` | Same for management / actuator endpoints, driven by `endpoints.*` config |
| `OpenApiGroupInfoVisitor` | — | `@OpenAPIGroupInfo` | Gives an endpoint its groups (`@OpenAPIGroup`, package-based groups) |
| `OpenApiExtraSchemaVisitor` | — | `@OpenAPIExtraSchema` | Collects schemas that must survive unused-schema removal |

The direction in which Micronaut sorts these order values is set by Micronaut core and could not be determined from this repository.

### Controller and method filtering

`OpenApiControllerVisitor.ignore(ClassElement, ...)` (`OpenApiControllerVisitor.java:156`) skips a class when:

- it has no `@Controller` (unless a parent class is being processed),
- it has `@Hidden`,
- `@Requires(env=...)` / `notEnv` does not match the active environments.

Methods are skipped when they are private or static, have `@Hidden` or `@Operation(hidden=true)`, have `@JsonAnySetter`, or fail the `@Requires` check. The HTTP method comes from the `@HttpMethodMapping` stereotype (`@Get`, `@Post`, ...). Media types come from `@Consumes`/`@Produces` and default to `Utils.DEFAULT_MEDIA_TYPES`.

### Building an operation

`AbstractOpenApiEndpointVisitor.visitMethod` (`AbstractOpenApiEndpointVisitor.java:454`) holds most of the logic, about 2,000 lines:

- **Paths**: from `UriMatchTemplate`s. Path variables that are not declared as parameters are added from the template (`addParamsByUriTemplate`).
- **Parameters**: `@PathVariable`, `@QueryValue`, `@Header`, `@CookieValue`, `@RequestBean`/`@OpenAPIRequest`, implicit query aggregators, and Swagger `@Parameter`/`@Parameters` (`processParameters`, `processParameter`, `processRequestBean`).
- **Request body**: `@Body` or the remaining parameters (`processBody`, `processExtraBodyParameters`), plus Swagger `@RequestBody`.
- **Responses**: `readResponse` builds a success response from the return type. Reactive wrappers and `HttpResponse` are unwrapped in `returnType`. It merges `@ApiResponse` annotations. `micronaut.openapi.response.read-successful-from-code` controls whether the return type is still used when annotations already define responses.
- **JSON views**: when `jackson.json-view.enabled` is set, a `@JsonView` class leads to separate schema variants.
- **Callbacks, webhooks, servers, extensions, security, tags** are read from the matching Swagger annotations.
- **Descriptions** come from Javadoc/KDoc through `javadoc/JavadocParser`. They are converted according to `micronaut.openapi.docs.format` (`PLAIN`, `HTML_TO_MD` default, `MD_TO_HTML`).

Schemas for parameters and bodies are built by `SchemaDefinitionUtils` and `SchemaUtils`. These handle generics, inner classes, naming separators, `micronaut.openapi.schema.mapping`, decorators, Kotlin/Java nullability annotations, Bean Validation constraints and protobuf messages (`ProtoUtils`).

Each finished operation is stored as an `EndpointInfo` (URL, method, operation, groups, version) in the static `Utils.endpointInfos`. It is not written straight into one `OpenAPI` object, which is what allows the later split into groups and versions.

## Final assembly (`OpenApiApplicationVisitor.finish`)

```mermaid
flowchart TD
  start["finish(context)"]
  chk{"openapi enabled and<br/>new elements visited?"}
  ep["processEndpoints<br/>(endpoints.* config)"]
  merge["mergeMicronautEndpointInfos"]
  split["divideOpenapiByGroupsAndVersions<br/>-> Map of (version, group) to OpenApiInfo"]
  post["postProcessOpenApi per document"]
  write["writeYamlToFile<br/>META-INF/swagger/filename"]
  adoc["AdocModule.convert<br/>(if adoc on classpath and enabled)"]
  views["generateViews<br/>META-INF/swagger/views"]

  start --> chk
  chk -->|"no"| done["return"]
  chk -->|"yes"| ep --> merge --> split --> post --> write --> adoc --> views
```

`postProcessOpenApi` (`OpenApiApplicationVisitor.java:877`) runs in this order:

1. `fixInfoBlockIfNeeded`. A missing title falls back to `micronaut.application.name`, then `spring.application.name`, then `"Service"`. A missing version becomes `"1.0.0"`.
2. `applyPropertyNamingStrategy` (`micronaut.openapi.property.naming.strategy`).
3. `applyPropertyServerContextPath` (`micronaut.openapi.server.context.path`).
4. `normalizeOpenApi`, run twice: sorting and normalisation.
5. `JacksonDiscriminatorPostProcessor.addMissingDiscriminatorType`, then `OpenApiOperationsPostProcessor.processOperations` (operationId deduplication per `micronaut.openapi.operation.duplicate-resolution`).
6. `removeUnusedSchemas`. Up to 100 passes. A schema counts as used if its `#/components/schemas/<name>` ref appears in the serialized document. Extra schemas are kept.
7. `mergeAdditionalOpenApiFiles` (`micronaut.openapi.additional.files`, merge mode `replace` by default, or `append`).
8. `removeEmptyComponents`, `findAndRemoveDuplicates`, `addExtraSchemas`.
9. `resolvePropertyPlaceHolders`. `${...}` placeholders and `micronaut.openapi.expand.*` properties are expanded.

### Group / version splitting

`divideOpenapiByGroupsAndVersions` (`OpenApiApplicationVisitor.java:680`) returns a single document if there are no groups and no versions. Otherwise:

- It creates one document per `(version, group)` pair. Versions come from micronaut-router `@Version` when `micronaut.openapi.versioning.enabled`.
- It adds endpoints that have no group or version to every document, unless the group sets `commonExclude` or the endpoint lists the group in `excludedGroups`.

Group properties (title, filename, adoc settings, ...) come from `micronaut.openapi.groups.<name>.*` and `@OpenAPIGroupInfo`.

### Output location

- By default each document is written through `VisitorContext.visitMetaInfFile("swagger/<filename>")`, which places it in `META-INF/swagger/` of the compiled classes. It is also registered as a generated resource so GraalVM native-image includes it (`addGeneratedResource`).
- `micronaut.openapi.target.file` writes to an explicit path instead.
- File name: `micronaut.openapi.filename`, or by default `<title>-<version>.yml`. The extension is `.json` when `micronaut.openapi.json.format=true` (see `FileUtils.calcFinalFilename`).

## Configuration resolution

`ConfigUtils.getConfigProperty` (`ConfigUtils.java:1280`) resolves each key once per compilation and caches it in the visitor context, in this order:

1. Annotation-processor options (`-A...`) for keys in `OpenApiConfigProperty.ALL`, otherwise JVM system properties.
2. `openapi.properties`. The path can be changed with `micronaut.openapi.config.file` and is resolved relative to the project directory.
3. The compile-time Micronaut `Environment` (`getEnv`). It loads `src/main/resources/application.*` of the project, or `micronaut.openapi.config.file.locations` (`classpath:`, `file:` or `project:` prefixes). Active environments come from `micronaut.openapi.environments`. `micronaut.environment.enabled=false` turns it off.

The project directory comes from `micronaut.openapi.project.dir`, or is derived from the classes output path (`getProjectPath`, `ConfigUtils.java:1178`). The Python example passes it explicitly because it cannot be derived there (`buildSrc/src/main/kotlin/io.micronaut.build.internal.openapi-example-python.gradle.kts`).

The most important keys are listed in [Configuration](configuration.md).

## Integration with other Micronaut modules

| Integration | Mechanism | Evidence |
|---|---|---|
| micronaut-security | Reads `micronaut.security.*` intercept-url maps and `@Secured` to build security requirements. `@OpenAPISecurity` includes `LoginController`, `LogoutController`, `KeysController`, `OauthController`. | `visitor/security/`, `OpenAPISecurityAnnotationMapper.java` |
| micronaut-management | `@OpenAPIManagement` includes `BeansEndpoint`, `EnvironmentEndpoint`, `HealthEndpoint`, `InfoEndpoint`, `LoggersEndpoint`, `RefreshEndpoint`, `RoutesEndpoint`, `ServerStopEndpoint`, `ThreadDumpEndpoint`. Prometheus is handled specially. | `visitor/management/EndpointUtils.java`, `OpenApiApplicationVisitor.java:1149` |
| Spring Boot (via micronaut-spring) | Reads `server.servlet.context-path`, `spring.webflux.base-path`, `management.endpoints.web.*` and `@WebEndpoint` | `OpenApiConfigProperty.java:78`, `visitor/management/SpringActuator*.java` |
| micronaut-router versioning | `RouterVersioningProperties` | `visitor/group/RouterVersioningProperties.java` |
| JAX-RS | Covered by `test-suite-jaxrs-java` through micronaut-jaxrs annotation mapping | `test-suite-jaxrs-java/build.gradle.kts` |

## Non-obvious behaviour

- **Test mode.** With the context attribute `io.micronaut.OPENAPI_TEST`, nothing is written to disk. Results go into static `Utils.test*` references that the Spock tests read.
- **Errors in `visitClass`** are logged as warnings and do not fail compilation. Errors in `finishDocument` are logged and then rethrown.
- **Incremental compilation.** `visitedElements` makes `finish()` a no-op when no new annotated element was seen. This avoids rewriting files on every processing round.
