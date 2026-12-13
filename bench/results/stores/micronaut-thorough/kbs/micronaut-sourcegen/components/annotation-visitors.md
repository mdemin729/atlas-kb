---
title: Annotations and built-in visitors
summary: The user-facing annotations (Builder, Wither, ToString, Delegate...) and the TypeElementVisitors in sourcegen-generator that generate code for them.
order: 25
sources:
  - sourcegen-annotations/src/main/java/io/micronaut/sourcegen/annotations
  - sourcegen-generator/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/visitors/BuilderAnnotationVisitor.java
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/visitors/ObjectAnnotationVisitor.java
---

# Annotations and built-in visitors

## Annotations (`sourcegen-annotations`)

Package `io.micronaut.sourcegen.annotations`: `Builder`, `StagedBuilder`, `SuperBuilder`, `Wither`, `Delegate`, `ToString`, `EqualsAndHashCode`, `Singular`, and `GeneratedSource`. `GeneratedSource` is a `CLASS`-retention `TYPE` marker (since 2.2.4) that lets coverage tools identify generated code without stopping Micronaut from processing the type. `ToString.Exclude` is looked up by `ObjectAnnotationVisitor`.

## Visitors (`sourcegen-generator`)

Registered in `sourcegen-generator/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor`:

| Visitor | Trigger annotation | Output |
|---|---|---|
| `BuilderAnnotationVisitor` | `@Builder` | Builder class from bean properties and the primary/default constructor; supports `@Singular` (`Singulars` with `singulars.txt` word list) |
| `StagedBuilderAnnotationVisitor` | `@StagedBuilder` | Staged (step-wise) builder |
| `SuperBuilderAnnotationVisitor` | `@SuperBuilder` | Builder usable with inheritance |
| `WitherAnnotationVisitor` | `@Wither` | Wither interface/methods (`WitherGenerator`) |
| `ObjectAnnotationVisitor` | `@ToString`, `@EqualsAndHashCode` | `<Name>Object` class with `toString`/`equals`/`hashCode` helpers |
| `DelegateAnnotationVisitor` | `@Delegate` | Delegating methods |

All are `@Internal`, `VisitorKind.ISOLATING`, keep a `processed` set cleared in `start()`, resolve the backend with `SourceGenerators.findByLanguage(context.getLanguage())` and return silently when none exists, write with `sourceGenerator.write(def, context, element)`, and route non-`ProcessingException` failures through `SourceGenerators.handleFatalException` so a postponed round can retry (the processed marker is removed in that case).

## Writing your own

Follow the same shape; see [Model](model.md) and the example visitors in `test-suite-custom-generators/src/main/java/io/micronaut/sourcegen/custom/visitor/` (repository generators, records, enums, lambdas, switches, inner types, generic bridges...). A custom visitor module is registered the same way (`sourcegen-generator/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor`) and put on `annotationProcessor` (Java) or `ksp` (Kotlin).
