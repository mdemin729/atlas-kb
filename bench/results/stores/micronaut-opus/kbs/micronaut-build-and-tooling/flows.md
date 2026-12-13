---
title: Flows
summary: End-to-end scenarios that cross repo boundaries - a tooling release reaching the platform, generating and building a new app, OpenAPI and JSON Schema code generation, and configuration validation.
order: 40
sources:
  - micronaut-build/flows.md
  - micronaut-build/components/settings-plugins.md
  - micronaut-platform/flows.md
  - micronaut-gradle-plugin/flows.md
  - micronaut-gradle-plugin/components/minimal-plugin.md
  - micronaut-gradle-plugin/components/generator-and-tooling-plugins.md
  - micronaut-starter/flows.md
  - micronaut-starter/development.md
  - micronaut-test/flows.md
  - micronaut-test/development.md
  - micronaut-openapi/components/openapi-generator.md
  - micronaut-json-schema/components/generator.md
  - micronaut-json-schema/flows.md
  - micronaut-sourcegen/architecture.md
---

# Flows

Each flow below crosses at least two parts. Steps inside one part are compressed to a line and linked to that part's own flow page. Where a hop is only inferred, the walkthrough says so.

## 1. A tooling library release reaches application builds

The example is micronaut-openapi. The same path applies to micronaut-test, micronaut-sourcegen and micronaut-json-schema, whose BOMs the platform also imports.

```mermaid
sequenceDiagram
    participant lib as micronaut-openapi repo
    participant mb as micronaut-build plugins
    participant central as Maven Central
    participant renovate as Renovate
    participant plat as micronaut-platform
    participant gp as micronaut-gradle-plugin
    participant app as Application build
    lib->>mb: settings applies io.micronaut.build.shared.settings
    lib->>mb: release workflow runs publish
    mb->>central: signed artifacts incl. micronaut-openapi-bom
    renovate->>central: detect new micronaut-openapi-bom
    renovate->>plat: PR bumping the boms entry in libs.versions.toml
    plat->>mb: check runs bom plugin, checkBom, catalog compatibility
    plat->>central: publishToMavenCentral micronaut-platform BOM and catalog
    app->>gp: plugins id io.micronaut.application
    gp->>central: resolve io.micronaut.platform:micronaut-platform
    gp->>app: platform on micronautBoms, versions for openapi artifacts
```

Walkthrough:

1. The library repository is built and published with micronaut-build. The two publishing mechanisms (Central Publisher API bundle, Nexus staging) are in [micronaut-build › Flows](../micronaut-build/flows.md#publishing-a-release). The library's own pages only say that releases go to Maven Central ([micronaut-openapi › Development](../micronaut-openapi/development.md)), so which mechanism it uses is not determined.
2. Renovate opens one PR per `io.micronaut*:micronaut-*-bom` release and auto-merges patch and minor bumps once `check` passes ([micronaut-platform › Flows](../micronaut-platform/flows.md)).
3. `check` in the platform runs micronaut-build's BOM plugin. It inlines the module BOM's aliases into the platform catalog and fails if a previously published alias disappears, unless that alias is an accepted regression ([micronaut-build › BOM and version catalogs](../micronaut-build/components/bom-and-catalogs.md), [micronaut-platform › Platform BOM and catalog](../micronaut-platform/components/platform-bom.md)).
4. Application builds pick up the new platform through the Micronaut Gradle plugin's `micronautBoms` configuration or the `mn` catalog ([micronaut-gradle-plugin › minimal-plugin](../micronaut-gradle-plugin/components/minimal-plugin.md)).

Version skew is visible at this snapshot: the platform pins `micronaut-json-schema-bom` 2.3.1 while micronaut-json-schema is at 2.4.0 (see [Cross-cutting concerns](cross-cutting.md#versions-at-this-snapshot)).

## 2. Generating, building and testing a new application

```mermaid
sequenceDiagram
    participant dev as Developer
    participant launch as Launch API or mn CLI
    participant core as micronaut-starter-core
    participant gp as Micronaut Gradle plugin
    participant plat as micronaut-platform BOM
    participant mt as micronaut-test-junit5
    participant ctx as Micronaut ApplicationContext
    dev->>launch: GET /create/default/demo?features=... or mn create-app
    launch->>core: ProjectGenerator with options and features
    core->>core: render build files, versions from StarterCoordinates
    core-->>dev: ZIP or files on disk
    dev->>gp: ./gradlew test in the generated project
    gp->>plat: add platform BOM to micronautBoms
    gp->>mt: testRuntime JUNIT_5 adds micronaut-test-junit5
    dev->>mt: JUnit runs @MicronautTest class
    mt->>ctx: build, start, inject test instance
```

Walkthrough:

1. Launch and `mn` share one engine. `ZipOutputHandler` produces the download and `FileSystemOutputHandler` writes to disk for the CLI ([micronaut-starter › Flows](../micronaut-starter/flows.md)). Versions written into generated build files come from `gradle/templates.versions.toml` through the generated `StarterCoordinates` class, so generation needs no network ([micronaut-starter › Architecture](../micronaut-starter/architecture.md)).
2. **Inferred hop:** the starter KB says `templates.versions.toml` pins "the Micronaut Gradle plugin" for generated projects but does not name plugin IDs. That generated Gradle projects apply `io.micronaut.application` (or `io.micronaut.library`) is inferred, not stated.
3. With the plugin applied, the platform BOM and the test framework integration are added lazily from the `micronaut { version, runtime, testRuntime }` DSL ([micronaut-gradle-plugin › Flows](../micronaut-gradle-plugin/flows.md)). `JUNIT_5` adds `micronaut-test-junit5`, `SPOCK_2` adds `micronaut-test-spock`, `KOTEST_5` adds `micronaut-test-kotest5`.
4. micronaut-test then starts one `ApplicationContext` per test class and injects the test instance ([micronaut-test › Flows](../micronaut-test/flows.md)).

## 3. Generating a Micronaut client or server from an OpenAPI definition

```mermaid
sequenceDiagram
    participant user as build.gradle
    participant plugin as io.micronaut.openapi plugin
    participant cfg as openApiGeneratorClasspath
    participant worker as Isolated worker classloader
    participant gen as micronaut-openapi-generator
    participant javac as Compiler
    user->>plugin: micronaut.openapi client(file) or server(file)
    plugin->>cfg: micronaut-openapi-generator at extension version
    plugin->>user: register generateClientOpenApiApis and Models tasks
    user->>worker: run generate task
    worker->>gen: generate sources from the definition
    gen-->>worker: Java or Kotlin sources in build/generated/openapi
    plugin->>javac: add generated src/main/java to main source set
```

Walkthrough:

- The Gradle plugin only knows the generator at `compileOnly`. The user-selected version (default from the plugin's generated `DefaultVersions.OPENAPI`) is resolved into a classpath and run with `WorkerExecutor.classLoaderIsolation` ([micronaut-gradle-plugin › Generator and tooling plugins](../micronaut-gradle-plugin/components/generator-and-tooling-plugins.md)).
- On the provider side the generator offers `MicronautCodeGeneratorEntryPoint.builder()` and four codegens (`java-micronaut-client`, `java-micronaut-server`, `kotlin-micronaut-client`, `kotlin-micronaut-server`). micronaut-openapi says users run it "through the Micronaut OpenAPI Gradle plugin" ([micronaut-openapi › Code generator](../micronaut-openapi/components/openapi-generator.md)). Neither side states which entry point the plugin's worker calls.
- The plugin also adds `io.micronaut.openapi:micronaut-openapi` to `compileOnly`. Defaults include `serializationFramework=MICRONAUT_SERDE_JACKSON` and `useReactive=true`.

This is the opposite direction from the micronaut-openapi **annotation processor**, which writes `META-INF/swagger/*.yml` from controllers during compilation and needs no Gradle plugin ([micronaut-openapi › Flows](../micronaut-openapi/flows.md)).

## 4. Generating beans from JSON Schema (gradle plugin, json-schema, sourcegen)

```mermaid
sequenceDiagram
    participant user as build.gradle
    participant plugin as io.micronaut.jsonschema plugin
    participant worker as Isolated worker classloader
    participant gen as micronaut-json-schema-generator
    participant sg as micronaut-sourcegen
    user->>plugin: micronaut.jsonschema fromFile or fromUrl
    plugin->>user: register generatingSourcesFromName task
    user->>worker: run task with jsonSchemaGeneratorClasspath
    worker->>gen: SourceGenerator generate from schema
    gen->>gen: load schema, choose enum, class, interface or record
    gen->>sg: SourceGenerators.findByLanguage, write ObjectDef
    sg-->>gen: Java or Kotlin source files
    plugin->>user: add build/generated-sources/jsonschema/... to main
```

Walkthrough:

- The Gradle side is described in [micronaut-gradle-plugin › Generator and tooling plugins](../micronaut-gradle-plugin/components/generator-and-tooling-plugins.md). `acceptedUrlPatterns` restricts URL inputs.
- The generator builds `ObjectDef` trees and hands them to whichever sourcegen backend matches the language ([micronaut-json-schema › Source generator](../micronaut-json-schema/components/generator.md)). Sourcegen picks backends by `ServiceLoader` with no priority, so the classpath must hold exactly one Java backend ([micronaut-sourcegen › Architecture](../micronaut-sourcegen/architecture.md)).
- Which json-schema entry point the Gradle worker calls is not stated on either side. json-schema documents `SourceGenerator` + `SourceGeneratorConfig` as its programmatic API.
- The json-schema repository also has its own Gradle plugin, `io.micronaut.jsonschema.records`, for the Oracle discovery pipeline. That is a separate path ([micronaut-json-schema › Records pipeline](../micronaut-json-schema/components/records-pipeline.md)).

## 5. Validating application configuration during the build

```mermaid
sequenceDiagram
    participant gradle as Gradle check or test
    participant plugin as io.micronaut.configuration.validation
    participant val as micronaut-json-schema-configuration-validator
    participant env as Micronaut Environment
    participant schemas as META-INF/micronaut-configuration-schemas
    gradle->>plugin: run configurationValidationReport
    plugin->>val: validator with runtimeClasspath
    val->>env: start environment for scenario environments
    val->>schemas: load schemas shipped by Micronaut modules
    val-->>plugin: errors, result.properties
    gradle->>plugin: configurationValidation reads result.properties
    plugin-->>gradle: fail build on errors
```

Walkthrough:

- The plugin wires three scenarios: `production` into `check`/`build`/`assemble`, `run` into `run`, and `test` into every `Test` task. Report tasks write `result.properties` and check tasks fail on it ([micronaut-gradle-plugin › Generator and tooling plugins](../micronaut-gradle-plugin/components/generator-and-tooling-plugins.md)).
- The validator starts a Micronaut `Environment` on the given classpath and checks it against the configuration schemas that Micronaut core modules ship ([micronaut-json-schema › Flows](../micronaut-json-schema/flows.md)).
- The plugin exposes `javaLauncher` / `javaExecutable`, which suggests it forks a JVM, perhaps through the documented `ConfigurationJsonSchemaValidatorCli`. The sources do not say how the plugin invokes the validator.

## 6. A framework library's tests use Micronaut Test (build-time loop)

Applies to micronaut-test, micronaut-sourcegen, micronaut-openapi and micronaut-json-schema.

```mermaid
sequenceDiagram
    participant settings as settings.gradle
    participant shared as io.micronaut.build.shared.settings
    participant module as io.micronaut.build.internal.module
    participant mt as micronaut-test artifacts
    settings->>shared: apply, importMicronautCatalog
    shared->>shared: mn from micronaut-core-bom, mnTest from micronaut-test-bom
    module->>mt: add micronaut-test-spock or micronaut-test-junit5 per testFramework
    Note over module,mt: micronaut-test substitutes io.micronaut.test modules with its local projects
```

- `importMicronautCatalog()` creates `mn` from `micronaut-core-bom` and `mnTest` from `micronaut-test-bom` ([micronaut-build › Settings plugins](../micronaut-build/components/settings-plugins.md)).
- The module plugin adds the Spock (default) or JUnit integration ([micronaut-build › Interfaces](../micronaut-build/interfaces.md)).
- micronaut-test itself must not test against a published copy of itself, so its `micronaut-test-module` convention substitutes every `io.micronaut.test:*` module with the local project ([micronaut-test › Architecture](../micronaut-test/architecture.md)). For the other three repos this link is inferred from the convention (row 24 in [Containers](containers.md#relationships)).
