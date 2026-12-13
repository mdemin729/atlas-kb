---
title: Documentation plugin
summary: The docs plugin and engine that build every Micronaut user guide — task chain (publishGuide → assembleDocs → docs), configuration-properties reference, aggregated javadoc, releases dropdown, and the Asciidoctor macros (snippet, dependency, api…).
order: 70
sources:
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautDocsPlugin.groovy
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/docs/PublishGuideTask.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/docs/ConfigurationPropertiesPlugin.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/docs/JavadocAggregatorPlugin.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/docs/DocPublisher.groovy
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/docs/DocsExtensionRegistry.groovy
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/docs/SnippetSourceResolver.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/utils/GithubApiUtils.java
---

# Documentation plugin

`io.micronaut.build.internal.docs` (applied to the root project by `parent`) produces the user guide published for every Micronaut module: HTML guide, configuration-properties reference, aggregated javadoc, and a zip. This repository has no guide of its own; it ships the engine (`io.micronaut.docs.*`) and the shared layout/CSS/JS/fonts (`micronaut-gradle-plugins/src/main/template/`, packaged as `grails-doc-files.jar` inside the plugin jar by the `docFilesJar` task in `micronaut-gradle-plugins/build.gradle.kts:58`).

## Inputs in a downstream repository

| Input | Location |
|---|---|
| Guide sources (Asciidoc) and `toc.yml` | `src/main/docs/guide` |
| Extra resources | `src/main/docs/resources` (merged with `grails-doc-files.jar` by `prepareDocsResources`) |
| Code snippets | `test-suite-<lang>` projects (`snippet::` macro) |
| Metadata | root `gradle.properties` (`projectVersion`, `projectDesc`, `githubSlug`, optional `kafkaVersion`) |
| Per-module config properties | generated `config-properties.adoc` from the `micronaut-docs-asciidoc-config-props` annotation processor |

A subproject can opt out of the configuration reference with `skipDocumentation=true`.

## Task chain

```mermaid
flowchart TD
    sub["each module: ConfigurationPropertiesPlugin<br/>javaDocAtReplacement → replaceAtLink → processConfigProps"]
    procRoot["processConfigProps (root Copy)"]
    prep["prepareDocsResources"]
    guide["publishGuide (PublishGuideTask)<br/>+ publishGuideJava/Kotlin/Groovy/..."]
    merge["mergeConfigurationReference"]
    pubRef["publishConfigurationReference"]
    javadoc["javadoc (aggregated)"]
    assemble["assembleDocs (Sync)"]
    validate["validateAssembleDocs"]
    dropdown["createReleasesDropdown"]
    final["assembleFinalDocs"]
    zip["zipDocs"]
    docs["docs"]

    sub --> procRoot
    sub --> merge
    procRoot --> guide
    prep --> guide
    merge --> pubRef
    guide --> assemble
    pubRef --> assemble
    javadoc --> assemble
    assemble --> validate
    guide --> dropdown
    assemble --> final
    dropdown --> final
    assemble --> zip
    final --> docs
    zip --> docs
```

Working directories under the root `build/`: `working/01-includes`, `02-docs-raw`, `03-property-ref`, `04-assembled-docs`, `05-dropdown`, `00-api` (javadoc); final output `build/docs`, zip in `build/distributions`. Tasks are in group `mndocs`.

### `publishGuide`
`PublishGuideTask` (cacheable) loads `doc.properties` from the resources dir, root `gradle.properties` and the task's `properties` map (asciidoctor attributes such as `source-highlighter: highlightjs`, `version`, `api: ../api`, `micronautapi`, `includedir`), then runs `DocPublisher` with the context classloader switched so Radeox bundles resolve. `DocPublisher` builds the guide tree from `toc.yml` (`YamlTocStrategy`) or, failing that, from file names (`LegacyTocStrategy`) and renders with `AsciiDocEngine` (or the legacy gdoc `DocEngine`). The edit link points to `https://github.com/<githubSlug>/edit/<current git branch>/src/main/docs` — the branch is obtained by running `git rev-parse --abbrev-ref HEAD` at configuration time.

One `publishGuide<Lang>` task exists per snippet language; language-specific guides are experimental and are **not** included in `assembleDocs` (see the TODO in `MicronautDocsPlugin.groovy:166`).

### Configuration reference
Each module's `ConfigurationPropertiesPlugin` post-processes its `config-properties.adoc` (resolve `{@value}`-style javadoc references, rewrite `@link`s) and exposes two consumable variants. The root resolves them via `incomingIndividualConfigProps` (for `include::` in the guide) and `incomingConfigProps` (merged into `propertyReference.adoc` and rendered as `guide/configurationreference.html`).

### Aggregated javadoc
`JavadocAggregatorPlugin` replaces the root `javadoc` task with one that documents all subprojects applying `AggregatedJavadocParticipantPlugin` "as if it was a single project", using `micronautBuild.javaVersion` as `-source` and links derived from project properties (Micronaut module API URLs under `micronaut-projects.github.io/.../latest/api/`).

### Releases dropdown
`createReleasesDropdown` rewrites `guide/index.html` with a version selector. Only when Gradle property `createReleaseDropdown=true` does it fetch tags from `GET https://api.github.com/repos/<githubSlug>/tags` through the shared `GitHubApiService` build service (one call per slug per build); on error it falls back to `[]` and the output is not cached.

### Validation
`validateAssembleDocs` (`ValidateAsciidocOutputTask`) scans the assembled HTML and writes `working/reports/assemble-docs.txt`.

## Asciidoctor macros

Registered via the `META-INF/services/org.asciidoctor.jruby.extension.spi.ExtensionRegistry` service file → `DocsExtensionRegistry` (`micronaut-gradle-plugins/src/main/groovy/io/micronaut/docs/DocsExtensionRegistry.groovy`).

| Macro | Class | Purpose |
|---|---|---|
| `api:` | `ApiMacro` | Link to the project's own javadoc |
| `mnapi:` | `MicronautApiMacro` | Link to Micronaut core API (`https://docs.micronaut.io/latest/api`) |
| `ann:` | `AnnotationMacro` | Annotation link rendered as `@Name` |
| `pkg:` | `PackageMacro` | Package link |
| `jdk:`, `jee:` | `JdkApiMacro`, `JeeApiMacro` | JDK / Java EE javadoc |
| `rs:`, `rx:`, `reactor:` | Reactive Streams, RxJava, Reactor macros | Third-party javadoc links |
| `dependency:` | `BuildDependencyMacro` | Renders Gradle, Maven and (for Pyronaut) `pyproject.toml` dependency snippets |
| `snippet::` (block) | `LanguageSnippetMacro` | Multi-language code tabs from test suites |
| `[configuration]` block | `ConfigurationPropertiesMacro` | Renders config examples in several formats (YAML, properties, TOML, Groovy, HOCON, JSON via `converter/*Generator`) |
| `{hidden}` | `macros.HiddenMacro` | Hidden text (translations) |

### Snippet resolution
`SnippetSourceResolver` supports `java`, `groovy`, `kotlin`, `python`, `typescript`. Default locations are `test-suite-<lang>/src/test/<lang>/…`; for Python the `io/` package prefix is dropped; TypeScript keeps the full package and falls back to `Foo.test.ts` / `Foo.spec.ts`. Missing snippets in a language that has a test-suite project log warnings unless the language is listed in the `snippet-optional-languages` attribute. The `languages` attribute overrides which languages render.
