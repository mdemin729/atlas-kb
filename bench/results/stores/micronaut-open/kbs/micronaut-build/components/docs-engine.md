---
title: Docs engine
summary: The docs plugin and Asciidoc engine that build Micronaut user guides, config reference and aggregated javadoc, including task pipeline, macros and snippet lookup.
order: 40
sources:
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautDocsPlugin.groovy
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/docs
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/docs
  - README.md
---

# Docs engine

There is no user guide in this repo; it ships the machinery (`io.micronaut.build.internal.docs`, `MicronautDocsPlugin`) and the shared look-and-feel (`micronaut-gradle-plugins/src/main/template/`, packed into `grails-doc-files.jar` by `docFilesJar`). The engine descends from Grails' doc tooling (`libs.grails.gdoc`) and uses AsciidoctorJ.

## Task pipeline (task group `mndocs`)

```mermaid
flowchart LR
    props["processConfigProps (Copy)"] --> guide["publishGuide"]
    res["prepareDocsResources"] --> guide
    guide --> assemble["assembleDocs (Sync)"]
    merge["mergeConfigurationReference"] --> pub["publishConfigurationReference"]
    pub --> assemble
    javadoc["Javadoc tasks"] --> assemble
    assemble --> validate["validateAssembleDocs"]
    assemble --> final["assembleFinalDocs"]
    dropdown["createReleasesDropdown"] --> final
    assemble --> zip["zipDocs"]
```

`docs` depends on `assembleDocs`, `assembleFinalDocs` and `zipDocs`. Output goes to `build/docs`; intermediate dirs are `build/working/01-includes ... 05-dropdown`.

- **Guide source** is `src/main/docs` of the consuming project; edit links point to `https://github.com/${githubSlug}/edit/<branch>/src/main/docs`. Per-language guides (`publishGuide<Lang>`) exist but are not part of the final assembly.
- **Config properties** come from subprojects that apply `ConfigurationPropertiesPlugin` (unless `skipDocumentation=true`), consumed through the `incomingConfigProps` / `incomingIndividualConfigProps` configurations.
- **Release dropdown**: with `-PcreateReleaseDropdown=true`, `GitHubApiService` (shared build service, caches per slug) fetches tags from GitHub; failure yields `[]` and disables caching of the task.
- **Javadoc aggregation**: `JavadocAggregatorPlugin` / `AggregatedJavadocParticipantPlugin`.

## Macros and snippets

Registered by `DocsExtensionRegistry`: API link macros (`ApiMacro`, `MicronautApiMacro`, `JdkApiMacro`, `JeeApiMacro`, `ReactorJavaApiMacro`, ...), `AnnotationMacro`, `PackageMacro`, `ConfigurationPropertiesMacro`, `BuildDependencyMacro` (renders Gradle, Maven and Pyronaut `pyproject.toml`), and `LanguageSnippetMacro` (`snippet::`).

Snippet lookup (`SnippetSourceResolver`): Java/Kotlin/Groovy from their test-suite projects; Python from `test-suite-python/src/test/python` with the `io/` prefix dropped; TypeScript from `test-suite-typescript/src/test/typescript` using the full package, falling back to `Foo.test.ts`/`Foo.spec.ts`. Missing snippets in a language log a warning unless named in the `snippet-optional-languages` attribute.

Table-of-contents strategies: `YamlTocStrategy` and `LegacyTocStrategy`. Config-format converters (`converter/`) emit YAML, TOML, HOCON, JSON, properties and ConfigSlurper variants.

## Validation

`ValidateAsciidocOutputTask` writes `build/working/reports/assemble-docs.txt`; `docs/filters` contain link and header filters.
