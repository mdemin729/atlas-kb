---
title: Runtime flows
summary: Sequence diagrams for compile-time spec generation, view rendering, @OpenAPIInclude processing and client/server code generation.
order: 80
sources:
  - openapi/src/main/java/io/micronaut/openapi/visitor/OpenApiApplicationVisitor.java
  - openapi/src/main/java/io/micronaut/openapi/visitor/AbstractOpenApiEndpointVisitor.java
  - openapi/src/main/java/io/micronaut/openapi/visitor/OpenApiIncludeVisitor.java
  - openapi-generator/src/main/java/io/micronaut/openapi/generator/MicronautCodeGeneratorEntryPoint.java
---

# Runtime flows

"Runtime" here means the compiler run of the user's application, or the build step that calls the generator. None of these flows runs when the application itself is running.

## 1. Spec generation during compilation

```mermaid
sequenceDiagram
    participant javac as Compiler (javac/kapt/ksp)
    participant appV as OpenApiApplicationVisitor
    participant ctrlV as OpenApiControllerVisitor
    participant cfg as ConfigUtils
    participant utils as Utils (static state)
    participant out as META-INF/swagger

    javac->>appV: start(context)
    appV->>utils: init(context)
    javac->>appV: visitClass(Application with @OpenAPIDefinition)
    appV->>cfg: isOpenApiEnabled / getConfigProperty
    appV->>appV: readOpenApi, tags, servers, security schemes
    appV->>utils: store OpenAPI under io.micronaut.OPENAPI
    javac->>ctrlV: visitClass(@Controller)
    javac->>ctrlV: visitMethod(each route method)
    ctrlV->>ctrlV: params, body, responses, schemas
    ctrlV->>utils: add EndpointInfo (url, method, operation, groups, version)
    javac->>appV: finish(context)
    appV->>appV: processEndpoints and mergeMicronautEndpointInfos
    appV->>appV: divideOpenapiByGroupsAndVersions
    loop each (version, group) document
        appV->>appV: postProcessOpenApi (normalize, dedupe, remove unused, merge files, placeholders)
        appV->>out: visitMetaInfFile swagger/filename then write YAML or JSON
    end
    appV->>out: generateViews into swagger/views
    javac->>appV: finishCompilation then finish
    appV->>utils: releaseCompilationState
```

Walkthrough:

- The application class must carry `@OpenAPIDefinition`, `@OpenAPIGroupInfo` or `@OpenAPIGroupInfos`. Otherwise `OpenApiApplicationVisitor.visitClass` ignores it (`OpenApiApplicationVisitor.java:252`).
- Without an `OpenAPI` object in the context, `finishDocument` returns without writing anything (`OpenApiApplicationVisitor.java:630`).
- Controller visitors do not write into a document directly. They record `EndpointInfo`s, and `finish` places them into one or more documents.
- Failures while writing a file are logged as warnings (`writeYamlToFile`), so compilation still succeeds.

## 2. View rendering

```mermaid
sequenceDiagram
    participant appV as OpenApiApplicationVisitor
    participant vc as OpenApiViewConfig
    participant cfg as ConfigUtils
    participant out as META-INF/swagger/views

    appV->>cfg: getConfigProperty micronaut.openapi.views.spec
    appV->>vc: fromSpecification(spec, openApiInfos, openapi.properties)
    alt no renderer enabled
        vc-->>appV: isEnabled false
    else views.dest.dir not set
        appV->>vc: setTitle and setSpecFile
        appV->>vc: renderMetaInf(context, swagger/views)
        vc->>out: index.html per renderer with spec URL substituted
        vc->>out: res/*.js and css, swagger-ui theme, oauth2-redirect.html
    else views.dest.dir set
        appV->>vc: render(destDir)
    end
```

The spec URL put into each `index.html` is built by `OpenApiViewConfig.getSpecURL`. See [Views](components/openapi-views.md#spec-url-computation).

## 3. Including compiled classes with @OpenAPIInclude / @OpenAPIManagement

```mermaid
sequenceDiagram
    participant javac as Compiler
    participant mapper as OpenAPIManagementAnnotationMapper
    participant incV as OpenApiIncludeVisitor
    participant grpV as OpenApiGroupInfoVisitor
    participant v as Controller or Endpoint visitor

    javac->>mapper: map @OpenAPIManagement
    mapper-->>javac: @OpenAPIInclude with management endpoint class names
    javac->>incV: visitClass(annotated class)
    loop each class name or package
        incV->>javac: getClassElement(className)
        incV->>grpV: visitClass(classEl)
        alt class has @Controller
            incV->>v: OpenApiControllerVisitor visitClass and visitMethod
        else class has management @Endpoint
            incV->>v: OpenApiEndpointVisitor visitClass and visitMethod
        end
    end
```

Included classes get the tags, security, extensions, groups and custom URI declared on the `@OpenAPIInclude` (`OpenApiIncludeVisitor.java:69-129`).

## 4. Code generation from an OpenAPI definition

```mermaid
sequenceDiagram
    participant caller as Gradle plugin or GeneratorMain
    participant b as MicronautCodeGeneratorBuilder
    participant ep as MicronautCodeGeneratorEntryPoint
    participant parser as OpenAPIParser
    participant cg as Java/Kotlin Micronaut Codegen
    participant dg as DefaultGenerator (patched)

    caller->>b: builder().withDefinitionFile().withOutputDirectory().withOutputs()
    caller->>b: withOptions() and forJavaServer() or forJavaClient() or Kotlin variants
    b->>ep: build()
    caller->>ep: generate()
    ep->>parser: readLocation(definitionFile, resolve=true)
    ep->>cg: setOutputDir, hideGenerationTimestamp, configureOptions
    ep->>dg: opts(ClientOptInput with openAPI and codegen)
    ep->>dg: set models/apis/docs/tests/supportingFiles flags per OutputKind
    dg->>cg: process models and operations
    dg-->>caller: sources written under outputDirectory
```

In this repository the caller is `test-suite-generator-util/.../GeneratorMain.java`, launched by the `OpenApiGeneratorTask` Gradle task. In user builds the caller is the Micronaut Gradle plugin, which lives outside this repository.
