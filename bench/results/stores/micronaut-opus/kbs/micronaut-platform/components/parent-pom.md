---
title: Parent POM
summary: The :micronaut-parent project - how io.micronaut.platform:micronaut-parent is produced from pom-template.xml, which properties are injected, and what plugin management Maven apps inherit.
order: 40
sources:
  - parent/build.gradle.kts
  - parent/src/pom-template.xml
  - buildSrc/src/main/kotlin/io.micronaut.build.internal.maven-pom.gradle.kts
  - buildSrc/src/main/kotlin/io/micronaut/build/internal/PomExtension.kt
  - buildSrc/src/main/java/io/micronaut/build/internal/RewritePom.java
  - gradle/libs.versions.toml
---

# Parent POM

`parent/` (Gradle path `:micronaut-parent`) publishes `io.micronaut.platform:micronaut-parent`, a `pom`-packaged artifact that Maven applications use as `<parent>`. Its own parent is `io.micronaut.platform:micronaut-platform` at the same version (`parent/src/pom-template.xml:10`), so inheriting it gives the full platform dependency management plus Maven build defaults.

## Build mechanics

`parent/build.gradle.kts` applies the local convention plugin `io.micronaut.build.internal.maven-pom` and configures the `pom` extension:

```kotlin
pom {
    catalogPropertyPrefix.set("parent")
    includeBomPropertiesStringListProperty.set(listOf(
        libs.boms.micronaut.grpc.get().toString(),
        libs.boms.micronaut.picocli.get().toString()
    ))
}
```

The convention plugin (`buildSrc/src/main/kotlin/io.micronaut.build.internal.maven-pom.gradle.kts`):

1. Applies `java-platform` and `io.micronaut.build.internal.publishing`, and creates a `MavenPublication` named `parent` from the `javaPlatform` component.
2. Disables Gradle module metadata (`GenerateModuleMetadata`), so only the POM is published.
3. Registers `rewritePomFile` (`RewritePom`) whose output is the destination of `generatePomFileForParentPublication`; the generate task is `finalizedBy` it. In effect the Gradle-generated POM is replaced by the template output.
4. In `afterEvaluate`, copies every catalog version alias starting with `parent.` into `pom.pomProperties`, turning `parent-maven-compiler-plugin` into the key `maven-compiler-plugin`, and sets the token `version` to the project version.
5. Makes `publishParentPublicationToMavenLocal`, `...ToBuildRepository`, `...ToSonatypeRepository`, `...ToExternalRepository` and `signParentPublication` depend on `rewritePomFile`; disables `PublishToMavenRepository` tasks whose name starts with `publishMaven`; signs the `parent` publication when `signing` is applied.

```mermaid
flowchart LR
    toml["libs.versions.toml<br/>parent-* versions"]
    grpc["micronaut-grpc-bom POM"]
    picocli["micronaut-picocli-bom POM"]
    tmpl["parent/src/pom-template.xml"]
    gen["generatePomFileForParentPublication"]
    rw["rewritePomFile (RewritePom)"]
    out["build/publications/parent/pom-default.xml"]
    pub["publish / sign tasks"]

    toml -->|"pomProperties"| rw
    grpc -->|"non-micronaut.* properties"| rw
    picocli -->|"non-micronaut.* properties"| rw
    tmpl --> rw
    gen -->|"finalizedBy"| rw
    rw --> out
    out --> pub
```

### What `RewritePom` does

`buildSrc/src/main/java/io/micronaut/build/internal/RewritePom.java` parses the template with secure XML processing and walks every node:

- A node whose trimmed text is `%%token%%` gets the value of `tokenReplacements[token]`. Only `version` is defined, used for the project version, the parent version and `micronaut.version`.
- In `<project><properties>` it appends one `<key.version>` element per `pomProperties` entry, then every property of the BOMs in `includeBomPropertiesStringListProperty`. BOM properties are resolved via Gradle's artifact resolution query (POM artifacts), properties starting with `micronaut.` are skipped, and later BOMs override earlier ones with a warning.
- Whitespace-only text nodes are removed, and the result is written with 4-space indentation.

Importing the gRPC and Picocli BOM properties is what makes `${grpc.version}` (used by the `protoc-jar-maven-plugin` configuration) resolvable in the parent POM.

## What the parent POM provides to Maven applications

### Properties
Fixed in the template: `jdk.version` and `release.version` = 17, compiler source/target/release derived from them, `maven.compiler.parameters=true`, UTF-8 encodings, `exec.executable=java`, `micronaut.version` = platform version, `graalvm.metadata-repository.enabled=true`, `resources.autodetection.enabled=true`.

Generated from `parent-*` catalog versions (at 5.2.10):

| Property | Version |
|---|---|
| `maven.version` | 3.9.16 |
| `micronaut-maven-plugin.version` | 5.0.2 |
| `maven-compiler-plugin.version` | 3.16.0 |
| `maven-surefire-plugin.version` / `maven-failsafe-plugin.version` | 3.6.0 |
| `maven-shade-plugin.version` | 3.6.2 |
| `maven-enforcer-plugin.version` | 3.6.3 |
| `jib-maven-plugin.version` | 3.5.2 |
| `azure-functions-maven-plugin.version` | 1.42.0 |
| `function-maven-plugin.version` | 1.0.2 |
| `protoc-jar-maven-plugin.version` | 3.11.4 |
| `gmavenplus-plugin.version` | 5.1.0 |
| `jrebel-maven-plugin.version` | 1.2.1 |
| `graalpy-maven-plugin.version` | 25.2.4 |
| `openrewrite-maven-plugin.version` | 6.46.1 |
| others | `exec-maven-plugin`, `maven-deploy-plugin`, `maven-install-plugin`, `maven-jar-plugin`, `maven-resources-plugin` |

The template also uses `${maven.native.plugin.version}` and `${micronaut.core.version}`, which are not `parent-*` entries; they are expected to come from the inherited `micronaut-platform` BOM properties (the generation rules of those property names live in micronaut-build and are not visible here).

### Plugin management
`<build><pluginManagement>` pins and preconfigures: `io.micronaut.maven:micronaut-maven-plugin` (extensions, configuration validation disabled), `protoc-jar-maven-plugin` (Java + gRPC from `src/main/proto`), `exec-maven-plugin`, Google Cloud `function-maven-plugin`, `azure-functions-maven-plugin`, the core Apache Maven plugins, `maven-compiler-plugin` with `io.micronaut:micronaut-inject-java` as annotation processor, `maven-failsafe-plugin`, `maven-shade-plugin` (manifest + services transformers, signature files excluded), `org.graalvm.buildtools:native-maven-plugin` (`--no-fallback`), `jib-maven-plugin` with `micronaut-maven-jib-integration`, `maven-enforcer-plugin` with `micronaut-maven-enforcer-rules` (Java 17, `checkSnakeYaml`), `gmavenplus-plugin`, `jrebel-maven-plugin`, `rewrite-maven-plugin`.

### Profiles
| Profile | Activation | Effect |
|---|---|---|
| `graalvm` | file `${env.JAVA_HOME}/bin/native-image` exists | Adds `io.micronaut:micronaut-graal` annotation processor |
| `native` | manual | Runs `native-maven-plugin` `generateTestResourceConfig` and `test` in the `test` phase |

## Non-obvious points

- The template's `<scm>` points to `micronaut-core` and `<description>` is "Natively Cloud Native"; these are inherited text, not this repository.
- `parent-graalpy-maven-plugin` is generated as a property but the template does not reference it; it is available to child POMs.
- Since Platform 5.0, Kotlin applications built with Maven are not supported (`src/main/docs/guide/breaks.adoc`); the parent POM has no Kotlin configuration.
- The generated POM is checked by the managed dependencies guide generator: any `${...}` plugin-version property in the template that is neither generated nor documented fails the build (see [Build logic](build-logic.md#managed-dependencies-guide)).
