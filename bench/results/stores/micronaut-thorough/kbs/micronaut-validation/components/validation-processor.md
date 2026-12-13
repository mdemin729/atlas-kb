---
title: Annotation processor (validation-processor)
summary: What the compile-time validation-processor module does: TypeElementVisitors that mark elements with RequiresValidation, index constraints for introspection, and remap jakarta.validation annotations.
order: 30
sources:
  - validation-processor/src/main/java/io/micronaut/validation/visitor/ValidationVisitor.java
  - validation-processor/src/main/java/io/micronaut/validation/visitor/IntrospectedValidationIndexesVisitor.java
  - validation-processor/src/main/java/io/micronaut/validation/transformer/ValidationAnnotationRemapper.java
  - validation-processor/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor
---

# Annotation processor (validation-processor)

Added to a project's `annotationProcessor` path. It contains three classes, all loaded via `META-INF/services`.

| Class | SPI | Behaviour |
|---|---|---|
| `ValidationVisitor` | `TypeElementVisitor` (`ISOLATING`, order 10, supports `jakarta.validation.*`) | Annotates fields, constructors, methods and their owning class with `RequiresValidation` when constraints / `@Valid` / `@ValidatedElement` are involved. Interfaces with `@GroupSequence` get `@Introspected`. Methods marked `@Vetoed` are skipped. Throws `ProcessingException` for a private method that needs validation. Copies annotations from overridden methods (`inheritAnnotationsForMethod`). |
| `IntrospectedValidationIndexesVisitor` | `TypeElementVisitor` (order `IntrospectedTypeElementVisitor.POSITION + 10`) | For classes with `@Introspected`, appends `Introspected.IndexedAnnotation` entries for `jakarta.validation.Constraint` and `jakarta.validation.Valid`, so the runtime can look up constrained properties by index. |
| `ValidationAnnotationRemapper` | `AnnotationRemapper` (all packages) | Adds `@Inherited` stereotype to `@Valid` and to any annotation meta-annotated with `@Constraint`; copies `Constraint.validatedBy` into the member `ValidationAnnotationUtil.CONSTRAINT_VALIDATED_BY`. |

The ordering comment in `ValidationVisitor.getOrder` says it must run before `ConfigurationReaderVisitor`, which is how `@ConfigurationProperties` classes get validated.

The processor also enables compile-time validation of annotation values: Micronaut's compiler finds `DefaultAnnotatedElementValidator` (runtime module) via ServiceLoader; see [Architecture](../architecture.md). Placeholder values such as `${my.value}` are deferred to run time (`src/main/docs/guide/compileTimeValidation.adoc`).

Related: [Runtime validator](validation-runtime.md).
