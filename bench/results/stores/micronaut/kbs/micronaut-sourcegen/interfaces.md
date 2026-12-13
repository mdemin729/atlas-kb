---
title: Interfaces
summary: Maven artifacts and service-loader extension points micronaut-sourcegen publishes, and the Micronaut, ASM, JavaPoet and KotlinPoet libraries it consumes.
order: 15
sources:
  - gradle.properties
  - settings.gradle.kts
  - gradle/libs.versions.toml
  - sourcegen-generator/build.gradle.kts
  - sourcegen-generator-kotlin/build.gradle.kts
  - sourcegen-bytecode-writer/build.gradle.kts
  - sourcegen-generator/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor
provides:
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-annotations"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-model"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator-java"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator-kotlin"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator-bytecode"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator-bytecode-jdk"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-bytecode-writer"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-bytecode-writer-jdk"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-bom"
  - kind: other
    name: "io.micronaut.sourcegen.generator.SourceGenerator"
    note: Java service-loader SPI implemented by backends
consumes:
  - kind: package
    name: "io.micronaut:micronaut-core-processor"
  - kind: package
    name: "org.ow2.asm:asm"
  - kind: package
    name: "org.ow2.asm:asm-commons"
  - kind: package
    name: "org.ow2.asm:asm-tree"
  - kind: package
    name: "org.ow2.asm:asm-util"
  - kind: package
    name: "com.squareup:kotlinpoet"
  - kind: package
    name: "com.squareup:kotlinpoet-javapoet"
  - kind: other
    name: "io.micronaut.inject.visitor.TypeElementVisitor"
    note: Micronaut SPI the built-in visitors implement
---

# Interfaces

micronaut-sourcegen is a build-time library: no endpoints, topics, databases or CLI. Its boundary is published Maven artifacts, Java service-loader contracts, and annotation-processor options. Artifact ids follow the `micronaut-<module>` convention and group `io.micronaut.sourcegen` (`gradle.properties`); the exact artifactId prefix is inferred from the BOM coordinates in `README.md` (`micronaut-sourcegen-bom`) and the `parentModuleId` in `buildSrc` (`micronaut-sourcegen-annotations`), not read from published metadata.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.sourcegen:micronaut-sourcegen-annotations` | `@Builder`, `@Wither`, `@ToString`, `@Delegate`, `@GeneratedSource`, ... | `sourcegen-annotations/src/main/java/io/micronaut/sourcegen/annotations` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-model` | DSL `io.micronaut.sourcegen.model` | `sourcegen-model/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-generator` | `SourceGenerator`, `SourceGenerators`, built-in visitors | `sourcegen-generator/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-generator-java` | Java/Groovy source backend | `sourcegen-generator-java/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-generator-kotlin` | Kotlin source backend | `sourcegen-generator-kotlin/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-generator-bytecode` | ASM bytecode backend | `sourcegen-generator-bytecode/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-generator-bytecode-jdk` | JDK 25 bytecode backend | `sourcegen-generator-bytecode-jdk/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-bytecode-writer` | ASM `ByteCodeWriter` | `sourcegen-bytecode-writer/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-bytecode-writer-jdk` | JDK `ByteCodeWriter` | `sourcegen-bytecode-writer-jdk/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-bom` | Bill of materials | `sourcegen-bom/build.gradle.kts` |
| other | `io.micronaut.sourcegen.generator.SourceGenerator` | Service-loader SPI for backends | `sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/SourceGenerator.java` |
| other | annotation processor options `micronaut.sourcegen.bytecode.jdk.sourcepath`, `micronaut.sourcegen.bytecode.jdk.classpath` | Configure JDK bytecode backend | `sourcegen-generator-bytecode-jdk/.../ByteCodeGenerator.java:57` |

Other modules (`sourcegen-bytecode-writer-core`, `sourcegen-bytecode-writer-tck`) are also in the build; whether they are published was not determined.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-core-processor` | `ClassElement`, `VisitorContext`, `SoftServiceLoader` (`api` in generator, `compileOnly` elsewhere) | `sourcegen-generator/build.gradle.kts` |
| other | `io.micronaut.inject.visitor.TypeElementVisitor` | Implemented by six visitors | `sourcegen-generator/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor` |
| package | `org.ow2.asm:asm`, `asm-commons`, `asm-tree`, `asm-util` | Bytecode writing (9.10.1) | `sourcegen-bytecode-writer/build.gradle.kts`, `gradle/libs.versions.toml` |
| package | `com.squareup:kotlinpoet`, `com.squareup:kotlinpoet-javapoet` | Kotlin source rendering | `sourcegen-generator-kotlin/build.gradle.kts` |
| other | JDK 25 `java.lang.classfile`, `javax.tools` | JDK bytecode writer | `sourcegen-bytecode-writer-jdk/build.gradle.kts` |
| package | `org.jspecify:jspecify` | Nullness annotations imported in sources; declared dependency not verified | `sourcegen-generator/.../SourceGenerators.java` |
