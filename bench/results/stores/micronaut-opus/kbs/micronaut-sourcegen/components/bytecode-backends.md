---
title: Bytecode backends (ASM and JDK ClassFile)
summary: How ObjectDefs become .class files directly — the ASM ByteCodeWriter, the JDK 25 ClassFile writer with its in-memory javac fallback, shared core utilities, and the writer TCK.
order: 70
sources:
  - sourcegen-bytecode-writer/src/main/java/io/micronaut/sourcegen/bytecode/ByteCodeWriter.java
  - sourcegen-bytecode-writer/build.gradle.kts
  - sourcegen-bytecode-writer-core/build.gradle.kts
  - sourcegen-bytecode-writer-jdk/build.gradle.kts
  - sourcegen-bytecode-writer-jdk/src/main/java/io/micronaut/sourcegen/bytecode/jdk/ByteCodeWriter.java
  - sourcegen-bytecode-writer-jdk/src/main/java/io/micronaut/sourcegen/bytecode/jdk/JdkClassFileWriter.java
  - sourcegen-bytecode-writer-jdk/src/main/java/io/micronaut/sourcegen/bytecode/jdk/CompilationTypes.java
  - sourcegen-bytecode-writer-tck/src/main/java/io/micronaut/sourcegen/bytecode/tck/ByteCodeWriterTck.java
  - sourcegen-generator-bytecode/src/main/java/io/micronaut/sourcegen/generator/bytecode/ByteCodeGenerator.java
  - sourcegen-generator-bytecode-jdk/src/main/java/io/micronaut/sourcegen/generator/bytecode/jdk/ByteCodeGenerator.java
  - src/main/docs/guide/generators.adoc
---

# Bytecode backends (ASM and JDK ClassFile)

Instead of emitting source text for javac to compile in a later round, a bytecode backend writes `.class` files straight from the [model](model.md) through `VisitorContext.visitClass`. There are two independent implementations, each split into a reusable **writer** (`ObjectDef` → `byte[]`) and an annotation-processor **generator** that plugs the writer into the `SourceGenerator` SPI.

```mermaid
flowchart LR
    subgraph asm["ASM backend"]
        genAsm["sourcegen-generator-bytecode<br/>ByteCodeGenerator"]
        writerAsm["sourcegen-bytecode-writer<br/>ByteCodeWriter (ASM 9)"]
    end
    subgraph jdk["JDK backend (toolchain 25)"]
        genJdk["sourcegen-generator-bytecode-jdk<br/>ByteCodeGenerator"]
        writerJdk["sourcegen-bytecode-writer-jdk<br/>ByteCodeWriter"]
        javaGen["sourcegen-generator-java<br/>JavaPoetSourceGenerator"]
    end
    core["sourcegen-bytecode-writer-core<br/>TypeUtils, SignatureUtils, BridgeResolver, EnumGenUtils"]
    tck["sourcegen-bytecode-writer-tck<br/>ByteCodeWriterTck"]
    abstractGen["sourcegen-generator<br/>AbstractByteCodeGenerator"]
    genAsm --> writerAsm
    genAsm --> abstractGen
    genJdk --> writerJdk
    genJdk --> abstractGen
    writerJdk -->|"fallback rendering"| javaGen
    writerAsm --> core
    writerJdk --> core
    tck -.->|"tests"| writerAsm
    tck -.->|"tests"| writerJdk
```

## Shared core: sourcegen-bytecode-writer-core

`io.micronaut.sourcegen.bytecode.core` contains "backend-neutral bytecode metadata utilities" (`package-info.java`): `TypeUtils` (descriptors), `SignatureUtils` (generic signatures), `BridgeResolver` (which bridge methods a class needs), `EnumGenUtils` (turns an `EnumDef` into an equivalent `ClassDef`), `ModifierUtils` and `AnnotationTargetUtils`. It depends only on `sourcegen-model` and has no ASM dependency, so the JDK backend can use it without pulling ASM in. The ASM module keeps classes of the same names (`io.micronaut.sourcegen.bytecode.TypeUtils`, `BridgeResolver`, `EnumGenUtils`) that delegate to core or add ASM `Type` conversions (`sourcegen-bytecode-writer/src/main/java/io/micronaut/sourcegen/bytecode/TypeUtils.java:42-48`).

## ASM writer: sourcegen-bytecode-writer

`io.micronaut.sourcegen.bytecode.ByteCodeWriter` (`ByteCodeWriter.java:102`) uses `org.ow2.asm` (`asm`, `asm-commons`, `asm-tree`, `asm-util` 9.x):

- `write(ObjectDef[, outerType])` returns class bytes (line 1399). `writeObject(ClassVisitor, …)` and `writeClass`/`writeRecord`/`writeInterface`/`writeAnnotationObject` let callers write into their own ASM `ClassVisitor`.
- It uses `ClassWriter.COMPUTE_MAXS | COMPUTE_FRAMES`, optionally wraps the visitor in `CheckClassAdapter` (`checkClass` flag), and targets class-file version `V17`.
- Statements and expressions are lowered by dedicated writer classes in `io.micronaut.sourcegen.bytecode.statement` (for example `IfElseStatementWriter`, `TryCatchStatementWriter`, `SwitchStatementWriter`, `SynchronizedStatementWriter`) and `io.micronaut.sourcegen.bytecode.expression` (for example `LambdaExpressionWriter` with `MetafactoryHandle`, `StringConcatenationExpressionWriter`, `SwitchExpressionWriter`). `MethodContext` tracks locals and labels.
- Enums are lowered to classes through `EnumGenUtils.toClassDef` (line 154).
- **Bridge methods are synthesised by the writer itself**, derived from supertype metadata. That requires supertypes referenced through a definition, class or `ClassElement`, not just a name (Javadoc, lines 88-101).
- Type-use annotations are written with proper `TypePath`s, for example `List<@Nullable String>` (lines 162-200).

The generator `io.micronaut.sourcegen.generator.bytecode.ByteCodeGenerator` (`sourcegen-generator-bytecode/.../ByteCodeGenerator.java:35`) holds one shared `ByteCodeWriter(false, true)` and writes each definition with `context.visitClass(className, originatingElements)`. Member types are handled by the `AbstractByteCodeGenerator` traversal.

## JDK writer: sourcegen-bytecode-writer-jdk

`io.micronaut.sourcegen.bytecode.jdk.ByteCodeWriter` (`@Experimental`, since 2.2) builds on the JDK 25 `java.lang.classfile` API. The module compiles with a Java 25 toolchain (`build.gradle.kts:11-15`) and excludes `org.ow2.asm:asm` from its dependencies, so its runtime graph has no ASM. Output classes are pinned to Java 17.

### Two paths: direct lowering and source fallback

```mermaid
flowchart TD
    start["writeAll(objectDef, outerType)"]
    direct["JdkClassFileWriter.write<br/>ClassFile API, stack maps, verify"]
    ok{"bytes produced?"}
    members["recurse into inner types<br/>each picks its own path"]
    render["render Java source with<br/>JavaPoetSourceGenerator"]
    javac["in-memory javac<br/>--release 17 -proc:none"]
    normalize["normalizeAndVerify<br/>restore parameter annotations"]
    result["Map of binary name to bytes"]
    start --> direct --> ok
    ok -->|"yes"| members --> result
    ok -->|"no: UnsupportedOperationException"| render --> javac --> normalize --> result
```

- **Direct path.** `JdkClassFileWriter.write` (`JdkClassFileWriter.java:105`) returns `Optional.empty()` only when a construct is unsupported, signalled by `UnsupportedOperationException`. Any other exception is treated as a writer defect and is not hidden behind the fallback (comment at line 130). Stack maps are generated with a `SourcegenClassHierarchyResolver`, which can resolve types from compiled bytes, generated `ObjectDef`s, the class loader, and an optional `CompilationTypes` lookup.
- **Fallback path.** `writeAll` (`ByteCodeWriter.java:193`) renders the definition, plus any generated types it references, to Java source with `JavaPoetSourceGenerator` and compiles it with `ToolProvider.getSystemJavaCompiler()` using `--release 17 -proc:none`, an explicit class path and an optional `-sourcepath` (`compilerOptions`, line 403). Member types are compiled inside their real enclosing definition when one is available, otherwise inside an empty stub (`compileFallback`, line 230). Results are normalised through the ClassFile API, parameter annotations javac dropped are restored, and the class is verified.
- `JavaPoetSourceGenerator` sits behind a lazy holder, so `sourcegen-generator-java` only needs to be present when a fallback actually happens. A `LinkageError` turns into a message telling the user to add it (lines 630-641).
- javac and class-path discovery are cached per JVM, with one `StandardJavaFileManager` per distinct option set (`Tooling`, line 650). The writer needs a full JDK 25 that includes javac (line 382).

`CompilationTypes` (`CompilationTypes.java:35`) is a functional interface `Optional<ClassElement> find(String binaryName)`. Code that calls the writer directly from inside a compiler should pass `visitorContext::getClassElement` so that types still being compiled can be resolved.

### The JDK annotation-processor generator

`io.micronaut.sourcegen.generator.bytecode.jdk.ByteCodeGenerator` (`sourcegen-generator-bytecode-jdk/.../ByteCodeGenerator.java:49`):

1. Rebuilds the source path (`<projectDir>`, `src/main/java`, `src/test/java`, plus the `micronaut.sourcegen.bytecode.jdk.sourcepath` option) and the class path (the `micronaut.sourcegen.bytecode.jdk.classpath` option, the classes output directory, and the jars containing a few marker resources such as `io/micronaut/core/annotation/Introspected.class`) (lines 149-188).
2. Creates a `ByteCodeWriter(sourcePath, classPath, true, context::getClassElement)` and calls `writeAll`.
3. Writes the produced classes with `context.visitClass`. If members were produced together with their outer type, it returns `false` so the traversal does not write them a second time (lines 104-116).
4. If writing a **top-level** class fails, it logs a compiler warning and writes Java **source** through `visitGeneratedSourceFile` instead, so the type is compiled in a later round. This keeps annotation-processing round semantics when a peer generated type does not exist yet. If a **member** type fails, it throws, because its enclosing class has already been written (lines 88-103).

If the source fallback fails as well, the `ProcessingException` names both failures and attaches the bytecode failure as suppressed (lines 133-146).

## Writer TCK: sourcegen-bytecode-writer-tck

`io.micronaut.sourcegen.bytecode.tck.ByteCodeWriterTck` is an abstract JUnit test class. A backend extends it and implements `protected abstract byte[] write(ObjectDef definition)`; the TCK loads the bytes in a private class loader and checks their behaviour. `IfElseCompletionTck` covers if/else completion cases. It is published as a module but compiled against the baseline toolchain so every backend can run it (comment in `sourcegen-bytecode-writer-tck/build.gradle.kts:11-12`). The implementations that run it are `sourcegen-bytecode-writer/src/test/java/io/micronaut/sourcegen/bytecode/AsmByteCodeWriterTckTest.java` and `sourcegen-bytecode-writer-jdk/src/test/java/io/micronaut/sourcegen/bytecode/jdk/JdkByteCodeWriterTckTest.java`.

Separately, the annotation-processor test suites share source-level fixtures from `test-suite-tck/` (see [Development](../development.md)).

## Known limitations

- According to `test-suite-tck/README.md`, "BeanIntrospection metadata is only produced by the source backend". The example there shows how tests that depend on it are disabled for `bytecode.*` backends. The likely reason is that generated `.class` files do not go back through Micronaut's source processors, but the repository does not state the full reason.
- `binaryCompatibility` checks are disabled for `sourcegen-bytecode-writer-core`, `-jdk`, `-tck` and `sourcegen-generator-bytecode-jdk`, so treat these modules as unstable API.
