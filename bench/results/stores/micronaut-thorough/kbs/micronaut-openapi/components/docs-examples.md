---
title: docs-examples — example-java, -kotlin, -groovy, -python
summary: The four parallel example applications that feed the user guide snippets and assert the generated OpenAPI documents in tests; how each language wires in the processor.
order: 35
sources:
  - docs-examples/example-java
  - docs-examples/example-kotlin
  - docs-examples/example-groovy
  - docs-examples/example-python
  - buildSrc/src/main/kotlin/io.micronaut.build.internal.openapi-example-base.gradle.kts
  - buildSrc/src/main/kotlin/io.micronaut.build.internal.openapi-example-python.gradle.kts
---

# docs-examples — example-java, -kotlin, -groovy, -python

`docs-examples/example-java`, `example-kotlin`, `example-groovy` and `example-python` are four Gradle projects (registered in `settings.gradle.kts` as `docs-examples:example-*`) that contain the same set of example classes written in four languages. They are not published. They have two jobs:

1. **Documentation source.** The AsciiDoc guide in `src/main/docs/guide` pulls code with `snippet::` macros, e.g. `snippet::io.micronaut.configuration.openapi.docs.controllers.HelloController[tags="imports,clazz", ..., project-base="docs-examples/example", source="main"]` (`src/main/docs/guide/controllers.adoc:4`). Inside the sources, `tag::name[]` / `end::name[]` comments (for example `imports`, `clazz`, `securityScheme`, `exclude`, `include` in `Application.java`) delimit the excerpts. The `project-base` is the prefix `docs-examples/example`, with the language suffix added by the docs build (the mechanism is not visible in the repository files read here).
2. **Regression tests of the processor.** Each project compiles with `:micronaut-openapi` as the processor, so compilation itself generates `META-INF/swagger/hello-world-0.0.yml` (the title/version in `Application` give the file name). The tests then load that file and assert on it.

Other `docs-examples` projects (`example-config-*`, `example-groups-*`, `example-versions-*`, `example-kotlin-kapt`, `example-kotlin-ksp`) exist in `settings.gradle.kts` and are not covered here.

## Layout

All four projects have the same package structure, `io.micronaut.configuration.openapi.docs` (Python: `micronaut.configuration.openapi.docs`), with 44 source files each:

| Sub-package | Demonstrates |
|---|---|
| (root) `Application` | `@OpenAPIDefinition` (info, contact, license), `@SecurityScheme` with OAuth2, `@OpenAPIExclude`, two `@OpenAPIInclude` (security controllers and the `EnvironmentEndpoint`). |
| `controllers`, `controllers.annotations` | Basic `HelloController`, plain and Swagger-annotated. |
| `accessors` | `Person` with non-standard accessor naming (asserted property order `name`, `debtValue`, `totalGoals`). |
| `customserializers` | `MyDto`, `XmlElement*`, `MyJaxbElement*` (JAXB elements, needs `jakarta.xml.bind`). |
| `decorator` | `Api<Req, Resp>` generic interface plus `MyCatsOperations` / `MyDogsOperations` using `@OpenAPIDecorator`. |
| `dynamicrefs` | `BaseCategory`, `LocalizedCategory` and generic wrappers `Page<T>` / `Response` (the guide page `dynamicRefs.adoc` snippets them). |
| `exclude` | `OldApi`, `InternalApi`, excluded from the spec. |
| `extraschema` (+ `exclude`, `extra`) | `@OpenAPIExtraSchema` with include/exclude by class and by package. |
| `filters` | `OpenApiContextPathFilter` and `OpenApiViewCookieContextPathFilter`: `HttpServerFilter`s, active only when `micronaut.server.context-path-header` is set, that copy a context-path header into a two-minute `contextPath` cookie for the Swagger UI/ReDoc/RapiDoc/OpenAPI Explorer pages. |
| `generics` | `MyController` returning `Response<Pet>` (a generic wrapper) and `NamedResponseController`. |
| `naming`, `resolution` | Two `Pet` / `Owner` pairs annotated with `@Schema(description = ...)` for the schema naming and name-collision resolution sections of the guide. |
| `schemas` | `Pet`, `PetType`, `PetController` and the custom annotation `MyAnn` (schema examples; contents not read in detail). |
| `security` | `OrderController`: `@Secured(SecurityRule.IS_AUTHENTICATED)` and `@SecurityRequirement(name = "openid", scopes = "openid")` on `index()`, matching the `openid` scheme declared in `Application`. |

The annotations used come from [openapi-annotations](supporting-modules.md#openapi-annotations).

Tests (ten per project): `AccessorsStyle`, `HelloController`, `OpenApiDecorator`, `OpenApiExclude`, `OpenApiExtraSchema`, `OpenApiInclude`, `Schemas`, `SecurityScheme`, `SwaggerAnnotations`, plus the helper `OpenApiSpec`. Java uses JUnit 5 (`*Test.java`), Kotlin `*Test.kt`, Groovy Spock (`*Spec.groovy`), Python `*Test.py`.

### How tests read the generated spec

`OpenApiSpec.load(fileName = "hello-world-0.0.yml")` is implemented per language, always the same way: open `/META-INF/swagger/<file>` from the class output, fail with `Generated OpenAPI document not found: ...` if absent, and parse it with `OpenApiUtils.getYamlMapper()` from [openapi-common](supporting-modules.md#openapi-common) into an `io.swagger.v3.oas.models.OpenAPI`. The Python helper does this through `ClassLoader.getSystemResourceAsStream`. Test assertions are on the model, e.g. `OpenApiDecoratorTest` expects operation ids `cats-save-suffix`, `cats-get-suffix`, `dogs-save`, `dogs-get`; `OpenApiExtraSchemaTest` expects `UnusedSchema`, `UnusedModel1`, `ExtraModel` in `components.schemas` and no `ExcludedModel` / `ExcludedByPackage`; `OpenApiExcludeTest` expects no `/old` or `/internal` path.

## Per-language build wiring

Each `build.gradle.kts` is tiny: it applies one convention plugin from [buildSrc](openapi-generator.md#example-project-plugins) and adds the dependencies needed by the `@OpenAPIInclude`, `@Secured` and JAXB examples (`micronaut-http-server`, `micronaut-management`, `micronaut-security`, `jakarta.xml.bind-api`).

| Project | Convention plugin | How the processor runs | Notes |
|---|---|---|---|
| `example-java` | `...openapi-example-java` | `annotationProcessor(project(":micronaut-openapi"))` | Those four extra dependencies are `compileOnly`. |
| `example-kotlin` | `...openapi-example-kotlin` | KSP: `ksp(project(":micronaut-openapi"))` | `build.gradle.kts` also sets `ksp { arg("micronaut.openapi.project.dir", projectDir.toString()) }`. |
| `example-groovy` | `...openapi-example-groovy` | `compileOnly(project(":micronaut-openapi"))` with Groovy AST transforms | Project dir passed as fork JVM arg `-Dmicronaut.openapi.project.dir`. |
| `example-python` | `...openapi-example-python` | Regular `implementation(project(":micronaut-openapi"))` | The extra libraries are `implementation`, not `compileOnly`, because generated Python modules look the Java classes up at runtime; Python sources live under `src/main/python`, tests under `src/test/python`. |

Python sources import Java types directly (`from io.swagger.v3.oas.annotations import OpenAPIDefinition`, `from micronaut.openapi.annotation import OpenAPIExclude`) and write annotation members with keyword arguments and lists (`classes=[OldApi, InternalApi]`) where Java uses array initializers. `Application.py` starts with `Micronaut.run(Application)` under `if __name__ == "__main__"`.

## Things to know when editing

- Adding an example means adding it to all four languages: the guide snippets and the per-language tests assume identical class names and packages.
- Every project passes `micronaut.openapi.project.dir` explicitly, otherwise the processor may pick up another project's directory in a shared Gradle daemon (see [buildSrc](openapi-generator.md#example-project-plugins)).
- Examples set `skipDocumentation = true`, so they are not documented as modules themselves.
- Whether the Python and Kotlin projects are built in the default CI job is not determined from the repository files read; see [development](../development.md).
