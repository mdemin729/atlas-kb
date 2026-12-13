---
title: Interfaces
summary: What micronaut-openapi publishes (Maven artifacts, annotations, processor outputs, generator API and names) and what it consumes (libraries, Micronaut modules, CDNs, configuration keys).
order: 20
sources:
  - settings.gradle.kts
  - gradle.properties
  - gradle/libs.versions.toml
  - openapi/build.gradle.kts
  - openapi-annotations/build.gradle.kts
  - openapi-common/build.gradle.kts
  - openapi-adoc/build.gradle.kts
  - openapi-generator/build.gradle.kts
  - openapi/src/main/resources/META-INF/services
provides:
  - kind: package
    name: "io.micronaut.openapi:micronaut-openapi"
    note: Compile-time annotation processor that generates OpenAPI specs and views
  - kind: package
    name: "io.micronaut.openapi:micronaut-openapi-annotations"
    note: OpenAPIGroup, OpenAPIInclude, OpenAPIExclude, OpenAPIDecorator and related annotations
  - kind: package
    name: "io.micronaut.openapi:micronaut-openapi-common"
    note: Jackson 3 mappers and serializers for the Swagger model
  - kind: package
    name: "io.micronaut.openapi:micronaut-openapi-adoc"
    note: OpenAPI to AsciiDoc converter
  - kind: package
    name: "io.micronaut.openapi:micronaut-openapi-generator"
    note: Micronaut client/server code generator used by the Micronaut Gradle plugin
  - kind: package
    name: "io.micronaut.openapi:micronaut-openapi-bom"
  - kind: other
    name: "java-micronaut-client"
    note: openapi-generator generator name
  - kind: other
    name: "java-micronaut-server"
    note: openapi-generator generator name
  - kind: other
    name: "kotlin-micronaut-client"
    note: openapi-generator generator name
  - kind: other
    name: "kotlin-micronaut-server"
    note: openapi-generator generator name
consumes:
  - kind: package
    name: "io.micronaut:micronaut-core"
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-http"
  - kind: package
    name: "io.swagger.core.v3:swagger-annotations"
  - kind: package
    name: "io.swagger.core.v3:swagger-models"
  - kind: package
    name: "tools.jackson.core:jackson-databind"
  - kind: package
    name: "tools.jackson.dataformat:jackson-dataformat-yaml"
  - kind: package
    name: "com.github.chhorz:javadoc-parser"
  - kind: package
    name: "com.vladsch.flexmark:flexmark-html2md-converter"
  - kind: package
    name: "com.vladsch.flexmark:flexmark-profile-pegdown"
  - kind: package
    name: "org.jsoup:jsoup"
  - kind: package
    name: "org.freemarker:freemarker"
  - kind: package
    name: "org.pegdown:pegdown"
  - kind: package
    name: "org.parboiled:parboiled-java"
  - kind: package
    name: "org.openapitools:openapi-generator"
  - kind: package
    name: "io.swagger:swagger-parser"
  - kind: package
    name: "io.swagger.parser.v3:swagger-parser-v3"
  - kind: package
    name: "com.fasterxml.jackson.core:jackson-databind"
  - kind: package
    name: "org.apache.commons:commons-lang3"
  - kind: package
    name: "org.apache.commons:commons-text"
  - kind: package
    name: "commons-codec:commons-codec"
  - kind: package
    name: "commons-io:commons-io"
  - kind: package
    name: "org.atteo:evo-inflector"
  - kind: package
    name: "org.commonmark:commonmark"
  - kind: package
    name: "com.google.guava:guava"
  - kind: package
    name: "org.slf4j:slf4j-ext"
  - kind: package
    name: "org.yaml:snakeyaml"
---

# Interfaces

This repository is a set of libraries. It exposes no network endpoints, topics or databases of its own. What crosses its boundary is Maven artifacts, a compile-time processor contract (annotations, configuration keys, generated files) and a Java API for code generation.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.openapi:micronaut-openapi` | Annotation processor. Registers 8 `TypeElementVisitor`s, 2 `AnnotationMapper`s and the Swagger retention `AnnotationTransformer`s through `META-INF/services` | `openapi/build.gradle.kts`, `openapi/src/main/resources/META-INF/services/` |
| package | `io.micronaut.openapi:micronaut-openapi-annotations` | `io.micronaut.openapi.annotation.*` (`OpenAPIGroup`, `OpenAPIGroupInfo(s)`, `OpenAPIInclude(s)`, `OpenAPIExclude(s)`, `OpenAPIDecorator`, `OpenAPIExtraSchema(s)`, `OpenAPIManagement`, `OpenAPISecurity`, `OpenAPIRequest`). Re-exports `swagger-annotations` | `openapi-annotations/src/main/java/io/micronaut/openapi/annotation/` |
| package | `io.micronaut.openapi:micronaut-openapi-common` | `io.micronaut.openapi.OpenApiUtils` (JSON/YAML mappers for 3.0 and 3.1) and `io.micronaut.openapi.swagger.core.*` (de)serializers. Binary-compat checked | `openapi-common/src/main/java/io/micronaut/openapi/OpenApiUtils.java` |
| package | `io.micronaut.openapi:micronaut-openapi-adoc` | `io.micronaut.openapi.adoc.OpenApiToAdocConverter.convert(...)` | `openapi-adoc/src/main/java/io/micronaut/openapi/adoc/OpenApiToAdocConverter.java` |
| package | `io.micronaut.openapi:micronaut-openapi-generator` | `io.micronaut.openapi.generator.MicronautCodeGeneratorEntryPoint.builder()` and option builders | `openapi-generator/src/main/java/io/micronaut/openapi/generator/MicronautCodeGeneratorEntryPoint.java` |
| package | `io.micronaut.openapi:micronaut-openapi-bom` | BOM for the artifacts above | `openapi-bom/build.gradle.kts` |
| other | `java-micronaut-client` | `JavaMicronautClientCodegen.NAME` | `openapi-generator/src/main/java/io/micronaut/openapi/generator/JavaMicronautClientCodegen.java:81` |
| other | `java-micronaut-server` | `JavaMicronautServerCodegen.NAME` | `openapi-generator/src/main/java/io/micronaut/openapi/generator/JavaMicronautServerCodegen.java:63` |
| other | `kotlin-micronaut-client` | `KotlinMicronautClientCodegen.NAME` | `openapi-generator/src/main/java/io/micronaut/openapi/generator/KotlinMicronautClientCodegen.java:84` |
| other | `kotlin-micronaut-server` | `KotlinMicronautServerCodegen.NAME` | `openapi-generator/src/main/java/io/micronaut/openapi/generator/KotlinMicronautServerCodegen.java:62` |
| other (generated file) | `META-INF/swagger/<title>-<version>.yml` (or `.json`, or per-group names) | OpenAPI document written into the user's compiled classes. Applications expose it themselves, for example at `/swagger/**` | `OpenApiApplicationVisitor.java:1049`, `src/main/docs/guide/exposingSwaggerOutput.adoc` |
| other (generated file) | `META-INF/swagger/views/{swagger-ui,redoc,rapidoc,openapi-explorer,scalar}/` | HTML views when `micronaut.openapi.views.spec` enables them | `OpenApiApplicationVisitor.java:998`, `openapi/src/main/java/io/micronaut/openapi/view/OpenApiViewConfig.java` |
| other (processor options) | `micronaut.openapi.*` | Compile-time configuration keys accepted as `-A` options, system properties or config | `openapi/src/main/java/io/micronaut/openapi/visitor/OpenApiConfigProperty.java` |
| other (test entry point) | `io.micronaut.openapi.testsuite.GeneratorMain` | `main` used only by this repository's test suites, not published | `test-suite-generator-util/src/main/java/io/micronaut/openapi/testsuite/GeneratorMain.java` |

No HTTP endpoints are provided. The views and spec files are static resources whose URLs depend on the consuming application's `micronaut.router.static-resources` configuration.

## Consumes

### Libraries (runtime of the processor / generator)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-core`, `io.micronaut:micronaut-inject`, `io.micronaut:micronaut-http` | AST/visitor API, `Environment`, HTTP annotations | `openapi/build.gradle.kts`, `openapi-annotations/build.gradle.kts` |
| package | `io.swagger.core.v3:swagger-annotations`, `io.swagger.core.v3:swagger-models` | Swagger annotations read from user code, and the in-memory model (`managed-swagger`) | `gradle/libs.versions.toml`, `openapi-common/build.gradle.kts` |
| package | `tools.jackson.core:jackson-databind`, `tools.jackson.dataformat:jackson-dataformat-yaml` | Jackson 3 serialization (`mn.jackson.*`; code imports `tools.jackson.*`) | `openapi-common/build.gradle.kts`, `OpenApiUtils.java` |
| package | `com.github.chhorz:javadoc-parser` | Javadoc/KDoc parsing for descriptions | `openapi/build.gradle.kts` |
| package | `com.vladsch.flexmark:flexmark-html2md-converter`, `com.vladsch.flexmark:flexmark-profile-pegdown`, `org.jsoup:jsoup` | HTML to Markdown and back for descriptions | `openapi/build.gradle.kts` |
| package | `org.freemarker:freemarker`, `org.pegdown:pegdown`, `org.parboiled:parboiled-java` | AsciiDoc rendering and Markdown parsing (`mnViews.freemarker`) | `openapi-adoc/build.gradle.kts` |
| package | `org.openapitools:openapi-generator` | Base codegen framework, partly shadowed by local `org.openapitools.codegen.DefaultCodegen` / `DefaultGenerator` | `openapi-generator/build.gradle.kts` |
| package | `io.swagger:swagger-parser`, `io.swagger.parser.v3:swagger-parser-v3` | Parse input definitions | `openapi-generator/build.gradle.kts` |
| package | `com.fasterxml.jackson.core:jackson-databind` | Jackson 2 constraint for openapi-generator | `openapi-generator/build.gradle.kts` |
| package | `org.apache.commons:commons-lang3`, `org.apache.commons:commons-text`, `commons-codec:commons-codec`, `commons-io:commons-io`, `org.atteo:evo-inflector`, `org.commonmark:commonmark`, `com.google.guava:guava`, `org.slf4j:slf4j-ext`, `org.yaml:snakeyaml` | Generator utilities | `openapi-generator/build.gradle.kts` |

### Optional integrations (referenced by class or annotation name, not declared dependencies)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| other | `io.micronaut.management.endpoint.annotation.Endpoint` and `io.micronaut.management.endpoint.*Endpoint` classes | Management endpoints documented when present on the compile classpath | `OpenApiEndpointVisitor.java:126`, `visitor/management/EndpointUtils.java` |
| other | `org.springframework.boot.actuate.endpoint.web.annotation.WebEndpoint` | Spring Boot actuator endpoints (via micronaut-spring) | `OpenApiEndpointVisitor.java:129` |
| other | `io.micronaut.security.endpoints.LoginController`, `LogoutController`, `io.micronaut.security.token.jwt.endpoints.KeysController`, `OauthController` | Included by `@OpenAPISecurity` | `OpenAPISecurityAnnotationMapper.java` |
| other | `micronaut.security.*` config | Intercept-URL maps turned into security requirements | `visitor/security/SecurityProperties.java` |

### External hosts

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `cdn.jsdelivr.net` | **Build time:** `RemoteDownloadTask` downloads Swagger UI, Redoc, RapiDoc, RapiPDF, OpenAPI Explorer and Scalar bundles. **View time:** some assets are loaded by the browser | `openapi/build.gradle.kts`, `src/main/docs/guide/openApiViews.adoc` |
| service | `fonts.googleapis.com` | Loaded by generated views in the browser | `src/main/docs/guide/openApiViews.adoc` |

### Configuration read from the consuming application (compile time)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| config file | `openapi.properties` | Default processor config file in the project directory | `OpenApiConfigProperty.OPENAPI_CONFIG_FILE` |
| config file | `src/main/resources/application.*` | Loaded into a compile-time `Environment` | `ConfigUtils.createEnv` |
| config key | `micronaut.server.context-path`, `micronaut.application.name`, `jackson.json-view.enabled`, `endpoints.*` | Micronaut settings that change the spec | `OpenApiConfigProperty.java` |
| config key | `server.servlet.context-path`, `spring.webflux.base-path`, `management.endpoints.web.*`, `management.server.base-path`, `spring.application.name` | Spring Boot settings | `OpenApiConfigProperty.java:78-94` |

No secrets are needed at run time. The CI secrets (Sonatype, Sonar, Develocity, GitHub tokens) are used only by the workflows in `.github/workflows/`.
