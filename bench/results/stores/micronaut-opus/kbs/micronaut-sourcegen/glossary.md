---
title: Glossary
summary: Project-specific terms — ObjectDef, backend, SourceGenerator, TypeElementVisitor, ISOLATING, round postponement, source fallback, bridge method, TCK, @GeneratedSource.
order: 100
sources:
  - sourcegen-model/src/main/java/io/micronaut/sourcegen/model/ObjectDef.java
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/SourceGenerators.java
  - sourcegen-generator-bytecode-jdk/src/main/java/io/micronaut/sourcegen/generator/bytecode/jdk/ByteCodeGenerator.java
  - test-suite-tck/README.md
---

# Glossary

| Term | Meaning |
|---|---|
| **Model** / `*Def` | The immutable, language-neutral description of generated code in `io.micronaut.sourcegen.model`: `ClassDef`, `RecordDef`, `InterfaceDef`, `EnumDef`, `AnnotationObjectDef`, `MethodDef`, `FieldDef`, `ExpressionDef`, `StatementDef`, … See [Model](components/model.md). |
| **`ObjectDef`** | Sealed base class of the five kinds of type definitions that can be written as a file or class. |
| **`TypeDef` / `ClassTypeDef`** | References to types. `ClassTypeDef` variants differ in how much metadata they carry: name only (`ClassName`), a loaded class (`JavaClass`), a compilation element (`ClassElementType`) or a generated definition (`ClassDefType`). |
| **Backend** | An implementation that turns an `ObjectDef` into output: the Java or Kotlin source generator, or the ASM or JDK bytecode generator. |
| **`SourceGenerator`** | The SPI (`io.micronaut.sourcegen.generator.SourceGenerator`) that backends implement. Despite the name, bytecode backends implement it too. |
| **`SourceGenerators`** | Static registry that loads `SourceGenerator`s by `ServiceLoader` and looks them up by `VisitorContext.Language`. |
| **`TypeElementVisitor`** | Micronaut's compile-time visitor SPI (`io.micronaut.inject.visitor`). Built-in and custom generators are visitors. |
| **`VisitorContext`** | Micronaut's handle to the running compilation. Gives access to `visitGeneratedSourceFile`, `visitClass`, options, `getClassElement` and the language. |
| **ISOLATING / AGGREGATING** | Micronaut `VisitorKind`. ISOLATING means one output per originating source, which is safe for incremental compilation. All built-in visitors are ISOLATING. |
| **Originating element** | The source element passed to `write(...)` so the compiler can tie generated output to its input. |
| **Round / `PostponeToNextRoundException`** | Annotation processing runs in rounds. A visitor whose inputs are not yet resolvable is postponed; `SourceGenerators.handleFatalException` detects the exception by simple class name. |
| **Source fallback** | In the JDK backend: (1) rendering a definition to Java and compiling it in memory with javac when the ClassFile writer cannot lower it; (2) writing a top-level type as `.java` source when bytecode emission fails altogether. |
| **Direct lowering** | Writing a class with the JDK ClassFile API without going through javac (`JdkClassFileWriter`). |
| **`CompilationTypes`** | Functional interface that lets the JDK writer look up types of the running compilation by binary name, usually `visitorContext::getClassElement`. |
| **Bridge method** | A synthetic method that the compiler normally adds for generic overrides. The bytecode writers add bridges themselves using `BridgeResolver`, which needs supertype metadata. |
| **Lowered enum** | An `EnumDef` turned into an equivalent `ClassDef` by `EnumGenUtils.toClassDef` before it is written as bytecode. |
| **`@GeneratedSource`** | CLASS-retained marker added to all written types by default since 2.2.4 (`ObjectDef.markAsGenerated`). Helps coverage tools; unlike `@Generated`, it does not stop Micronaut processing the type. |
| **`@Singular`** | Marks a collection or map property so builders get add-one, add-all and `clear<Prop>` methods. The singular name comes from the annotation value or `singulars.txt`. |
| **Staged builder** | A builder that forces required properties to be set in order through one stage interface per property, ending in `BuildFinal`. |
| **Wither** | An interface of default `with<Prop>` copy methods for a record. |
| **TCK** | Technology Compatibility Kit. Here (1) `sourcegen-bytecode-writer-tck`, an abstract JUnit suite for writers, and (2) `test-suite-tck/`, fixtures shared by every backend's processor test suite. |
| **`sourcegen.backend`** | System property set by each test suite (`java`, `bytecode`, `bytecode-jdk`) so TCK tests can be disabled per backend. |
| **JavaPoet fork** | `io.micronaut.sourcegen.javapoet`, a maintained copy of Square's JavaPoet with record support. |
