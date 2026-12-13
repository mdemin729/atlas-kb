---
title: Configuration reference
summary: Where micronaut-openapi reads compile-time settings from (-A options, system props, openapi.properties, application.yml) and the most important micronaut.openapi.* keys with defaults.
order: 70
sources:
  - openapi/src/main/java/io/micronaut/openapi/visitor/OpenApiConfigProperty.java
  - openapi/src/main/java/io/micronaut/openapi/visitor/ConfigUtils.java
  - src/main/docs/guide/configuration
---

# Configuration reference

All configuration is read **at compile time** by the annotation processor. Nothing on this page has any effect when the application runs. The full list of keys with Javadoc is in `openapi/src/main/java/io/micronaut/openapi/visitor/OpenApiConfigProperty.java`, and the user guide covers them in `src/main/docs/guide/configuration/`.

## Sources and precedence

`ConfigUtils.getConfigProperty` (`openapi/src/main/java/io/micronaut/openapi/visitor/ConfigUtils.java:1280`) checks these sources in order. The first value found wins and is cached for the compilation.

1. **Processor options.** `-Akey=value` for keys in `OpenApiConfigProperty.ALL`, otherwise JVM **system properties** of the compiler process (for example `options.forkOptions.jvmArgs` in Gradle).
2. **`openapi.properties`** in the project directory. A different file can be set with `micronaut.openapi.config.file`.
3. **Micronaut `Environment`** built at compile time from `src/main/resources/application.*`, or from `micronaut.openapi.config.file.locations`.

## Core switches

| Key | Default | Effect |
|---|---|---|
| `micronaut.openapi.enabled` | `true` | Turns processing off entirely |
| `micronaut.openapi.openapi31.enabled` | `false` | Emit OpenAPI 3.1 instead of 3.0 |
| `micronaut.openapi.openapi31.json-schema-dialect` | — | `jsonSchemaDialect` for 3.1 |
| `micronaut.openapi.project.dir` | derived | Project root, used to find `openapi.properties` and `application.yml` |
| `micronaut.openapi.environments` | — | Active environments for `@Requires(env)` and config loading |
| `micronaut.environment.enabled` | `true` | Build the compile-time `Environment` |
| `micronaut.openapi.config.file.locations` | `<project>/src/main/resources/` | Config locations (`classpath:`, `file:`, `project:`) |

## Output

| Key | Default | Effect |
|---|---|---|
| `micronaut.openapi.filename` | `<title>-<version>` | Spec file name |
| `micronaut.openapi.json.format` | `false` | Write JSON instead of YAML |
| `micronaut.openapi.target.file` | — | Write to an explicit file instead of `META-INF/swagger/` |
| `micronaut.openapi.views.spec` | — | Turn on and configure HTML views ([Views](components/openapi-views.md)) |
| `micronaut.openapi.views.dest.dir` | — | Write views to a directory instead of `META-INF/swagger/views` |
| `micronaut.openapi.additional.files` (+ `files-merge-mode`, `include-patterns`, `exclude-patterns`, `*-pattern-style`) | — / `replace` / `ant` | Merge hand-written YAML/JSON specs into the generated one |
| `micronaut.openapi.groups.<group>.*` | — | Per-group title, filename and so on |
| `micronaut.openapi.adoc.*` | disabled | AsciiDoc output ([Annotations, common and AsciiDoc](components/annotations-common-adoc.md)) |

## Schema generation

| Key | Default | Effect |
|---|---|---|
| `micronaut.openapi.property.naming.strategy` | — | Jackson `PropertyNamingStrategy` applied to properties |
| `micronaut.openapi.property.include` | `USE_DEFAULTS` | Jackson include mode (`ALWAYS` is the alternative) |
| `micronaut.openapi.field.visibility.level` | `PUBLIC` | Lowest field visibility that is turned into properties |
| `micronaut.openapi.constructor-arguments-as-required` | `true` | Primary-constructor args are marked required |
| `micronaut.openapi.schema.mapping.<class>` | — | Replace a class's schema with another type |
| `micronaut.openapi.schema.decorator.prefix/postfix.<package>` | — | Schema name prefix/postfix by package |
| `micronaut.openapi.schema.name.separator.{empty,generic,inner-class}` | `false` / `_` / `.` | Schema naming for generics and inner classes |
| `micronaut.openapi.schema.duplicate-resolution` | `auto` | `auto` adds an index suffix, `error` fails |
| `micronaut.openapi.schema.extra.enabled` | — | Process `@OpenAPIExtraSchema` |
| `micronaut.openapi.schema.dynamic-refs.enabled` | `false` | Emit `$dynamicRef`/`$dynamicAnchor` for recursive types (3.1) |
| `micronaut.openapi.generator.extensions.enabled` | `true` | Add `x-enum-varnames`, `x-enum-descriptions` and similar extensions for OpenAPI Generator |
| `micronaut.openapi.json.view.default.inclusion` | `true` | Include un-annotated properties in `@JsonView` schemas |
| `micronaut.openapi.docs.format` | `HTML_TO_MD` | Javadoc/KDoc conversion (`PLAIN`, `MD_TO_HTML`) |

## Operations, tags, paths

| Key | Default | Effect |
|---|---|---|
| `micronaut.openapi.operation.duplicate-resolution` | `auto` | Duplicate operationId handling |
| `micronaut.openapi.response.read-successful-from-code` | `true` | Derive the success response from the return type even when `@ApiResponse` is present |
| `micronaut.openapi.server.context.path` | — | Prefix added to every path (and to the view spec URL) |
| `micronaut.server.context-path` | — | Micronaut server context path, also honoured |
| `micronaut.openapi.tag.generation.by.class.enabled` / `by.package.enabled` | — | Auto-generate tags |
| `micronaut.openapi.tag.generation.{naming.strategy,remove.prefixes,remove.postfixes,description.max.length}` | — | Auto-tag shaping |
| `micronaut.openapi.security.enabled` | `true` | Derive security from micronaut-security config and annotations |
| `micronaut.openapi.security.default-schema-name` | — | Name for the implicit security scheme |
| `micronaut.openapi.versioning.enabled` | `true` | Split by micronaut-router API versions |
| `micronaut.openapi.exclude.classes` / `exclude.packages` | — | Exclude controllers |
| `micronaut.openapi.expand.*` | — | Custom placeholders expanded in the final document |

## Management endpoints

| Key | Effect |
|---|---|
| `endpoints.enabled` | Process management / actuator endpoints |
| `endpoints.path`, `endpoints.tags`, `endpoints.servers`, `endpoints.security-requirements`, `endpoints.extensions`, `endpoints.groups`, `endpoints.groups-excluded` | Shared settings for all endpoints |
| `endpoints.<id>.*` | Per-endpoint settings (`ConfigUtils.endpointsProperties`) |

Spring Boot equivalents that are also read: `server.servlet.context-path`, `spring.webflux.base-path`, `management.endpoints.web.*`, `management.server.base-path`, `spring.application.name`.

## Deprecated keys

`micronaut.openapi.schema.<class>`, `micronaut.openapi.schema-prefix.*` and `micronaut.openapi.schema-postfix.*` are `@Deprecated(forRemoval = true)`. Use `schema.mapping` and `schema.decorator.*` instead (`OpenApiConfigProperty.java:47-73`).
