---
title: Bytecode backends (ASM and JDK ClassFile)
summary: How ByteCodeGenerator emits .class files directly, the ASM writer vs the JDK 25 writer with Java source fallback, and the processor options they read.
order: 40
sources:
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/AbstractByteCodeGenerator.java
  - sourcegen-generator-bytecode/src/main/java/io/micronaut/sourcegen/generator/bytecode/ByteCodeGenerator.java
  - sourcegen-generator-bytecode-jdk/src/main/java/io/micronaut/sourcegen/generator/bytecode/jdk/ByteCodeGenerator.java
  - sourcegen-bytecode-writer/src/main/java/io/micronaut/sourcegen/bytecode/ByteCodeWriter.java
  - sourcegen-bytecode-writer-jdk/src/main/java/io/micronaut/sourcegen/bytecode/jdk/ByteCodeWriter.java
  - sourcegen-bytecode-writer-jdk/build.gradle.kts
---

# Bytecode backends

## Shared template: `AbstractByteCodeGenerator`

`sourcegen-generator/.../AbstractByteCodeGenerator.java` is the base for both backends. It:

- rejects `write(ObjectDef, Writer)` with `IllegalStateException` (no textual output);
- applies `markAsGenerated`, then writes the top-level type and walks `getInnerTypes()` breadth-first using a deque;
- delegates each type to `writeClass(objectDef, outerType, context, originatingElements)`, whose boolean result says whether member types should still be traversed (the JDK backend returns `false` when it already emitted members).

## ASM backend

- `sourcegen-generator-bytecode`'s `ByteCodeGenerator` (`Language.JAVA`) calls `new ByteCodeWriter(false, true)` and writes bytes through `context.visitClass(className, originatingElements)`.
- `sourcegen-bytecode-writer`'s `ByteCodeWriter` uses ASM (`ClassWriter` with `COMPUTE_MAXS | COMPUTE_FRAMES`, optional `CheckClassAdapter`), targets `V17`, and has per-node writers under `expression/` and `statement/` packages (one `*Writer` class per `ExpressionDef` / `StatementDef` variant).
- It synthesizes bridge methods itself (`BridgeResolver`), which needs supertype metadata: reference supertypes through `ClassTypeDef.of(ObjectDef | Class | ClassElement)`, not `ClassTypeDef.of(String)`, otherwise generic calls may fail with `AbstractMethodError` at runtime (documented in the class Javadoc).
- Shared helpers (`ModifierUtils`, `SignatureUtils`, `TypeUtils`, `EnumGenUtils`, `AnnotationTargetUtils`) are in `sourcegen-bytecode-writer-core`.

## JDK backend

- `sourcegen-generator-bytecode-jdk`'s `ByteCodeGenerator` uses `sourcegen-bytecode-writer-jdk`'s `ByteCodeWriter`, built on the JDK 25 `java.lang.classfile` API and an in-memory Java 17 compiler fallback for definitions needing source-level lowering. Output is pinned to Java 17 and verified. Experimental; module toolchain is Java 25 and binary-compatibility checking is disabled.
- If class-file emission fails for a top-level type, it logs a warning and writes Java source via `JavaPoetSourceGenerator` instead (so this module depends on `sourcegen-generator-java`). For a member type whose outer class is already emitted, it raises `ProcessingException`.
- Processor options (annotation-processor `-A` options read from `VisitorContext.getOptions()`):

| Option | Meaning |
|---|---|
| `micronaut.sourcegen.bytecode.jdk.sourcepath` | Extra source roots (separated by `File.pathSeparator`) for types still being compiled |
| `micronaut.sourcegen.bytecode.jdk.classpath` | Compile classpath, since a processor cannot see javac's classpath |

Default source roots are the project dir, `src/main/java` and `src/test/java`.

## Testing

`sourcegen-bytecode-writer-tck` (`ByteCodeWriterTck`, `IfElseCompletionTck`) is a shared test kit run against both writers; tests also decompile output with the IntelliJ Java decompiler (`libs.intellij.java.decompiler`).
