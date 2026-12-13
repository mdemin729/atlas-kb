---
title: Annotations and built-in visitors
summary: The @Builder, @SuperBuilder, @StagedBuilder, @Wither, @ToString, @EqualsAndHashCode, @Delegate annotations, the TypeElementVisitors that implement them, and the SourceGenerator SPI.
order: 50
sources:
  - sourcegen-annotations/src/main/java/io/micronaut/sourcegen/annotations
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/SourceGenerator.java
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/SourceGenerators.java
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/AbstractByteCodeGenerator.java
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/visitors
  - sourcegen-generator/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor
  - src/main/docs/guide/annotations
---

# Annotations and built-in visitors

Two modules give Micronaut SourceGen its user-facing features:

- `sourcegen-annotations` (`io.micronaut.sourcegen:micronaut-sourcegen-annotations`) — the annotations an application puts on its own types. It goes on the application's compile classpath.
- `sourcegen-generator` (`io.micronaut.sourcegen:micronaut-sourcegen-generator`) — the `SourceGenerator` SPI, the `SourceGenerators` registry, and the `TypeElementVisitor` implementations that turn the annotations into generated types. It goes on the annotation-processor path, normally pulled in by a backend module (see [Source generators](source-generators.md)).

## Annotations

| Annotation | Target | Retention | Generates | Visitor |
|---|---|---|---|---|
| `@Builder(annotatedWith = Introspected.class)` | type, annotation type | RUNTIME | `<Type>Builder` class | `BuilderAnnotationVisitor` |
| `@SuperBuilder(annotatedWith = …)` | type, annotation type | RUNTIME | `Abstract<Type>SuperBuilder<C, B>` and, for non-abstract types, `<Type>SuperBuilder` | `SuperBuilderAnnotationVisitor` |
| `@StagedBuilder(annotatedWith = …)` | type, annotation type | RUNTIME | `<Type>StagedBuilder` with one stage interface per required property, `BuildFinal`, and a `Builder` implementation | `StagedBuilderAnnotationVisitor` |
| `@Singular(value = "")` | field, parameter | RUNTIME | add-one / add-all / `clear<Prop>` methods on builders | used by the builder visitors |
| `@Wither` | type, field, parameter (records) | RUNTIME | `<Record>Wither` interface of default `with<Prop>` methods; with `@Builder` also `with()` and `with(Consumer)` | `WitherAnnotationVisitor` |
| `@ToString` (+ nested `Exclude`) | type, annotation type | RUNTIME | `<Type>Object` with static `toString(instance)` | `ObjectAnnotationVisitor` |
| `@EqualsAndHashCode` (+ nested `Exclude`) | type, annotation type | RUNTIME | `<Type>Object` with static `equals(instance, o)` and `hashCode(instance)` | `ObjectAnnotationVisitor` |
| `@Delegate(type = Void.class)` | type, annotation type | RUNTIME | `<Type>Delegate` abstract class forwarding to a delegatee | `DelegateAnnotationVisitor` |
| `@GeneratedSource` | type | CLASS | nothing — a marker added to generated types | applied by `ObjectDef.markAsGenerated()` |

Names are taken from the visitors: `BuilderAnnotationVisitor.java:187`, `SuperBuilderAnnotationVisitor.java:122,186`, `StagedBuilderAnnotationVisitor.java:71-72`, `WitherAnnotationVisitor.java:208`, `ObjectAnnotationVisitor.java:94`, `DelegateAnnotationVisitor.java:59`. For nested source types the builder/wither name is the binary name with `$` removed (`BuilderAnnotationVisitor.java:183-186`).

`@Builder`, `@SuperBuilder` and `@StagedBuilder` add `@Introspected` to the generated builder unless `annotatedWith` lists other annotations (`BuilderAnnotationVisitor.addAnnotations`, line 236). The annotations reference `io.micronaut.core.annotation.Introspected`, so the annotations module depends on Micronaut core.

`@GeneratedSource` (since 2.2.4, `GeneratedSource.java`) is CLASS-retained so coverage tools can recognise generated code. Unlike Micronaut's `@Generated`, it does not stop Micronaut from processing the type.

## Registration

The visitors are registered through `sourcegen-generator/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor` in `sourcegen-generator`:

```
BuilderAnnotationVisitor
WitherAnnotationVisitor
SuperBuilderAnnotationVisitor
StagedBuilderAnnotationVisitor
ObjectAnnotationVisitor
DelegateAnnotationVisitor
```

Micronaut's annotation-processing infrastructure (`micronaut-inject-java` for javac, `micronaut-inject-kotlin` for KAPT/KSP) loads them and calls `visitClass` for annotated types. All built-in visitors return `VisitorKind.ISOLATING`: one generated output per originating type, which keeps incremental compilation working.

## The SourceGenerator SPI

```mermaid
classDiagram
    class SourceGenerator {
        <<interface>>
        getLanguage() Language
        write(ObjectDef, Writer)
        write(ObjectDef, VisitorContext, Element[])
        write(ObjectDef, VisitorContext, boolean, Element[])
    }
    class SourceGenerators {
        getAll() List
        findByLanguage(Language) Optional
        handleFatalException(Element, Class, Exception, Consumer)
    }
    class AbstractByteCodeGenerator {
        <<abstract>>
        writeClass(ObjectDef, ClassTypeDef, VisitorContext, Element[]) boolean
    }
    SourceGenerators --> SourceGenerator : SoftServiceLoader
    SourceGenerator <|.. AbstractByteCodeGenerator
```

- `SourceGenerator` (`SourceGenerator.java:34`) declares its language and how to write an `ObjectDef`. The default `write(objectDef, context, markAsGenerated, elements)` marks the definition as generated (default `true`), asks `VisitorContext.visitGeneratedSourceFile` for a file and renders into it. Failures become a `ProcessingException` naming the type.
- `SourceGenerators` (`SourceGenerators.java:38`) loads all implementations once with `SoftServiceLoader` and caches them in a static list. `findByLanguage` returns **any** generator matching the language. There is no priority, so a processor path should contain exactly one Java backend; the guide says "Select exactly one Java Sourcegen backend on an annotation-processor path" (`src/main/docs/guide/generators.adoc:31`).
- `SourceGenerators.handleFatalException` (line 66) recognises `PostponeToNextRoundException` **by simple class name**, because the class exists in both inject-java and inject-kotlin and neither is on this module's classpath. Postponed types are removed from the visitor's `processed` set so they are retried in the next round; anything else becomes `ProcessingException("Failed to generate a @<Annotation>: …")`.
- `AbstractByteCodeGenerator` (`AbstractByteCodeGenerator.java:40`) is the base for bytecode backends. It refuses `write(ObjectDef, Writer)` and goes through member types breadth-first with a queue: each `writeClass` call returns whether its member types still need to be visited. That lets the JDK backend's source fallback, which already emitted members, stop them being written twice.

## How the builder visitor works

`BuilderAnnotationVisitor.visitClass` (line 100) shows the pattern every built-in visitor follows:

1. Skip if the type was already processed in this round (`processed` set, cleared in `start`).
2. Read bean properties and the non-private primary constructor, or the default constructor.
3. Build a `ClassDef` with the model API: nullable `protected` fields per property (initialised from `@Bindable(defaultValue)` if present), fluent setters, `@Singular` methods, a no-arg constructor, an all-properties `@Creator` constructor, a static `builder()` and `build()`.
4. `SourceGenerators.findByLanguage(context.getLanguage())`; return silently if none.
5. `sourceGenerator.write(builderDef, context, element)`.

`build()` passes constructor arguments from the builder fields, matching constructor parameters to properties by name and, for JavaBeans names such as `getABC()` → `ABC`, through the backing field or a lower-cased first character (`findProperty`, line 431). Properties the constructor does not take are set through their setters, and only when non-null, so constructor defaults survive (`assignProperty`, line 724). `@Singular` collections become immutable `List.of`/`Set.of`/`Collections.unmodifiable*` values depending on size and declared type (`singularValueExpression`, line 746). Singular names come from `@Singular("name")` or `Singulars.singularize`, backed by `sourcegen-generator/src/main/resources/singulars.txt`.

`SuperBuilderAnnotationVisitor` requires the superclass (other than `java.lang.Record`) to be annotated with `@SuperBuilder` and fails with a `ProcessingException` otherwise (line 84).

## Writing your own visitor

Custom generators follow the same pattern; `test-suite-custom-generators/src/main/java/io/micronaut/sourcegen/custom/visitor/GenerateInterfaceBuilder.java` is the canonical example used by the guide. The generator project must be a separate module on the target project's annotation-processor path, and `micronaut-core-processor` must never end up on the application's runtime classpath (`src/main/docs/guide/generators.adoc:13`).
