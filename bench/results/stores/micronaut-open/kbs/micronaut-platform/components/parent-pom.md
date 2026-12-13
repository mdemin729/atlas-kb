---
title: Parent POM
summary: How the parent/ project generates the micronaut-parent Maven POM from a template and parent-* catalog versions, including profiles and plugin management.
order: 30
sources:
  - parent/build.gradle.kts
  - parent/src/pom-template.xml
  - buildSrc/src/main/java/io/micronaut/build/internal/RewritePom.java
  - buildSrc/src/main/kotlin/io.micronaut.build.internal.maven-pom.gradle.kts
---

# Parent POM

`io.micronaut.platform:micronaut-parent` is the POM Maven-based Micronaut projects inherit from. It is a `pom`-packaged artifact whose parent is `io.micronaut.platform:micronaut-platform` (the BOM), so inheriting it also brings in dependency management.

## Generation

- `parent/build.gradle.kts` applies the local convention plugin `io.micronaut.build.internal.maven-pom` (in `buildSrc`) and sets `catalogPropertyPrefix = "parent"`.
- Catalog versions named `parent-<name>` become properties `<name>.version` (rule documented in `gradle/libs.versions.toml`), e.g. `parent-micronaut-maven-plugin` -> `micronaut-maven-plugin.version`.
- `includeBomPropertiesStringListProperty` additionally exposes properties for the gRPC and Picocli BOMs (`libs.boms.micronaut.grpc`, `libs.boms.micronaut.picocli`) - used for `${grpc.version}` in the template.
- The template `parent/src/pom-template.xml` holds `%%version%%` placeholders; the `rewritePomFile` task (`buildSrc/.../RewritePom.java`) writes `parent/build/publications/parent/pom-default.xml`.

## Template contents (verified in the file)

- Properties: `jdk.version` 17, `release.version` 17, `maven.compiler.parameters`, UTF-8 encodings, `micronaut.version`, GraalVM metadata repository flags.
- Profiles: `graalvm` (active when `${env.JAVA_HOME}/bin/native-image` exists; adds `micronaut-graal` to annotation processor paths) and `native` (runs `native-maven-plugin` tests).
- `pluginManagement`: `micronaut-maven-plugin` (extensions enabled), `protoc-jar-maven-plugin` (generates java and grpc-java from `src/main/proto`), `exec-maven-plugin`, and others pinned from the `parent-*` entries.
- The rest of the template (beyond line 150) was not read in detail.

## Consistency checks

The root task `generateManagedDependenciesGuide` validates that every template property has a matching catalog entry (`validateParentTemplateProperties`); see [Docs generation](docs-generation.md).
