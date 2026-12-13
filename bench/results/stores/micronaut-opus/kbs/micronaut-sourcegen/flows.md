---
title: Runtime flows
summary: Sequence diagrams of what happens at compile time — a @Builder processed by the Java source backend, the JDK bytecode backend with its source fallback, and round postponement.
order: 80
sources:
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/visitors/BuilderAnnotationVisitor.java
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/SourceGenerator.java
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/SourceGenerators.java
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/AbstractByteCodeGenerator.java
  - sourcegen-generator-bytecode-jdk/src/main/java/io/micronaut/sourcegen/generator/bytecode/jdk/ByteCodeGenerator.java
  - sourcegen-bytecode-writer-jdk/src/main/java/io/micronaut/sourcegen/bytecode/jdk/ByteCodeWriter.java
---

# Runtime flows

"Runtime" for this project means **compile time of the consuming application**: everything below runs inside javac, KAPT or KSP, driven by Micronaut's annotation-processing infrastructure. Nothing from this repository runs in the application itself, apart from the annotation classes.

## 1. `@Builder` with the Java source backend

```mermaid
sequenceDiagram
    participant javac as javac with Micronaut processor
    participant visitor as BuilderAnnotationVisitor
    participant registry as SourceGenerators
    participant gen as JavaPoetSourceGenerator
    participant ctx as VisitorContext
    javac->>visitor: start(context)
    javac->>visitor: visitClass(Person element)
    visitor->>visitor: read bean properties and primary constructor
    visitor->>visitor: build ClassDef PersonBuilder with model API
    visitor->>registry: findByLanguage(JAVA)
    registry-->>visitor: JavaPoetSourceGenerator
    visitor->>gen: write(builderDef, context, element)
    gen->>gen: markAsGenerated adds GeneratedSource
    gen->>ctx: visitGeneratedSourceFile(package, PersonBuilder, element)
    ctx-->>gen: GeneratedFile
    gen->>gen: render TypeSpec and JavaFile into writer
    javac->>javac: next round compiles PersonBuilder.java
```

Walkthrough:

1. Micronaut finds `BuilderAnnotationVisitor` through `META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor` and calls it for each type annotated with `@Builder`.
2. The visitor builds a backend-neutral `ClassDef` (`BuilderAnnotationVisitor.createBuilder`, line 176).
3. `SourceGenerators.findByLanguage` returns the first generator registered for the context's language (`SourceGenerators.java:54`).
4. `SourceGenerator.write(objectDef, context, elements)` defaults to `markAsGenerated = true` (`SourceGenerator.java:58-82`). The originating element is passed along, so incremental compilation can link the output to its source.
5. The generated source is compiled in a later round, where other processors (for example the one that creates `@Introspected` metadata) see it.

For Kotlin the flow is the same, with `micronaut-inject-kotlin` driving it and `KotlinPoetSourceGenerator` writing `.kt` files.

## 2. JDK bytecode backend, direct or fallback

```mermaid
sequenceDiagram
    participant visitor as Any visitor
    participant gen as jdk ByteCodeGenerator
    participant writer as jdk ByteCodeWriter
    participant cf as JdkClassFileWriter
    participant javac as In-memory javac
    participant ctx as VisitorContext
    visitor->>gen: write(objectDef, context, element)
    gen->>gen: AbstractByteCodeGenerator queues member types
    gen->>gen: compute sourcePath and classPath from context and options
    gen->>writer: writeAll(objectDef, outerType)
    writer->>cf: write(objectDef, outerType)
    alt construct supported
        cf-->>writer: class bytes, verified
    else UnsupportedOperationException
        writer->>writer: render Java source with JavaPoetSourceGenerator
        writer->>javac: compile with release 17 and proc none
        javac-->>writer: class bytes
        writer->>writer: normalize, restore parameter annotations, verify
    end
    writer-->>gen: map of binary name to bytes
    alt bytes produced
        gen->>ctx: visitClass(name) for type and produced members
    else failure on a top-level type
        gen->>ctx: warn and visitGeneratedSourceFile
        gen->>gen: write Java source, return false to skip members
    end
```

Walkthrough:

1. `AbstractByteCodeGenerator.write` marks the definition as generated and processes it and its member types through a queue (`AbstractByteCodeGenerator.java:53-78`).
2. The JDK generator reconstructs the paths javac needs. The processor cannot see the compilation's class path, which is why the `micronaut.sourcegen.bytecode.jdk.classpath` option exists (`ByteCodeGenerator.java:51-65`).
3. The writer first tries direct ClassFile lowering. Only an `UnsupportedOperationException` sends it to the javac fallback (`JdkClassFileWriter.java:129-133`).
4. If even the fallback cannot produce the class, for example because a peer generated type does not exist yet, a top-level type is emitted as Java **source** with a warning. That way it still compiles in the next round (`ByteCodeGenerator.java:88-103`).

The ASM backend follows the same outer flow without a fallback: `ByteCodeWriter.write` either returns bytes or throws, and the failure is reported as a `ProcessingException`.

## 3. Postponing to the next round

```mermaid
sequenceDiagram
    participant javac as Compiler round N
    participant visitor as BuilderAnnotationVisitor
    participant registry as SourceGenerators
    javac->>visitor: visitClass(element)
    visitor->>visitor: processed.add(name) then write
    visitor-->>visitor: PostponeToNextRoundException thrown
    visitor->>registry: handleFatalException(element, Builder, e, callback)
    registry->>visitor: callback removes name from processed
    visitor-->>javac: rethrow PostponeToNextRoundException
    javac->>visitor: round N+1 visitClass(element) again
```

When a type the builder depends on cannot be resolved yet, Micronaut's Java or Kotlin infrastructure throws `PostponeToNextRoundException`. `SourceGenerators.handleFatalException` detects it **by simple class name**, because neither inject module is a dependency of `sourcegen-generator`. It then runs the visitor's callback, which removes the element from `processed` and rethrows, so the element is visited again in the next round (`SourceGenerators.java:66-78`, `BuilderAnnotationVisitor.java:133-141`). Any other exception becomes a `ProcessingException` attached to the element.
