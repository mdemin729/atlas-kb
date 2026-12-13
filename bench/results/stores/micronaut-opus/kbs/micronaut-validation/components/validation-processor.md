---
title: Validation processor
summary: The compile-time module micronaut-validation-processor - ValidationVisitor, IntrospectedValidationIndexesVisitor and ValidationAnnotationRemapper, what metadata they add and which compile errors they raise.
order: 50
sources:
  - validation-processor/build.gradle
  - validation-processor/src/main/java/io/micronaut/validation/visitor/ValidationVisitor.java
  - validation-processor/src/main/java/io/micronaut/validation/visitor/IntrospectedValidationIndexesVisitor.java
  - validation-processor/src/main/java/io/micronaut/validation/transformer/ValidationAnnotationRemapper.java
  - validation-processor/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor
  - validation-processor/src/main/resources/META-INF/services/io.micronaut.inject.annotation.AnnotationRemapper
---

# Validation processor

`validation-processor` is published as `io.micronaut.validation:micronaut-validation-processor`. Applications add it to the annotation processor path:

- `annotationProcessor` for Java
- the compile classpath for Groovy and Python
- `ksp` for Kotlin (`test-suite-kotlin/build.gradle.kts`)

It contains no runtime code. Its job is to enrich the annotation metadata that Micronaut's compiler (`micronaut-inject-java`, `-groovy`, `-kotlin` and so on) generates, so that the [runtime validator](validator-runtime.md) can work from metadata alone.

It depends on `mn.micronaut.core.processor` (compile-only) and on `projects.micronautValidation` (implementation), as declared in `validation-processor/build.gradle`.

## Registration

| Service file | Implementations |
|---|---|
| `validation-processor/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor` | `io.micronaut.validation.visitor.ValidationVisitor`, `io.micronaut.validation.visitor.IntrospectedValidationIndexesVisitor` |
| `validation-processor/src/main/resources/META-INF/services/io.micronaut.inject.annotation.AnnotationRemapper` | `io.micronaut.validation.transformer.ValidationAnnotationRemapper` (per its source location) |

Both visitors are `ISOLATING` (incremental-processing friendly) and support the annotation pattern `jakarta.validation.*`.

## `ValidationAnnotationRemapper`

This remapper applies to all packages (`AnnotationRemapper.ALL_PACKAGES`):

- **`@jakarta.validation.Valid`** gets an `@Inherited` stereotype.
- **Any annotation with the `@jakarta.validation.Constraint` stereotype** gets `@Inherited`. If it declares `validatedBy`, the classes are copied into a member named `ValidationAnnotationUtil.CONSTRAINT_VALIDATED_BY`.

Why this matters:

- **Inheritance.** Micronaut's annotation hierarchy then propagates constraints from interfaces and superclasses to implementing methods and classes.
- **Validator lookup.** `DefaultValidator` can find the declared validator classes from the constraint's own metadata, without reflecting on the annotation type. See [Constraints](constraints.md#how-a-validator-is-found).

## `ValidationVisitor`

`ValidationVisitor` has order `10`. A source comment says it "Should run before ConfigurationReaderVisitor". It decides which elements require validation and annotates them. Two annotations are added:

- `io.micronaut.inject.validation.RequiresValidation` (from micronaut-inject) on the element and on its declaring class
- `io.micronaut.validation.annotation.ValidatedElement` (internal, triggers cascading) on each element or type argument that is constrained or `@Valid`

### Rules per element

| Element | Requires validation when | Notes |
|---|---|---|
| Class | — | A `@GroupSequence` interface is annotated `@Introspected`, so the runtime can read its sequence |
| Field | It, or any of its type arguments (recursively), has a `@Constraint` stereotype or `@Valid` | |
| Constructor | Any parameter or the return type requires validation | |
| Method | Any parameter requires validation, the return type requires validation, or the method metadata itself has `@Valid` or a `@Constraint` stereotype | Methods with `@Vetoed` stereotypes are skipped |

Every type argument is visited, so `List<@NotBlank String>` and `Map<String, @Valid Item>` are detected. The visitor deliberately keeps walking every parameter and type argument after the first match, so that all of them get marked for cascading.

### Private methods

For a **private** method in a concrete class, `@Constraint`-only parameters do not count (`requireOnConstraint = false`), while `@Valid` still does. If the method is nonetheless found to require validation, the visitor throws:

> `ProcessingException: Method annotated for validation but is declared private. Change the method to be non-private in order for AOP advice to be applied.`

This is the main compile error users see from this module. AOP advice cannot be applied to private methods.

### Inheriting constraints from overridden methods

For every overridden method, `inheritAnnotationsForMethod` copies `@Constraint`-stereotyped and `@Valid` annotations from the parent's parameters and return type when the child lacks them. Type arguments are handled recursively, as long as the types match. Source comments note that Micronaut does not inherit type-argument annotations by default. That is why the visitor does this copying instead of relying on `@Inherited`.

A `try/catch IllegalStateException` around `annotate(...)` is commented as a "workaround Groovy bug".

## `IntrospectedValidationIndexesVisitor`

This visitor runs at `IntrospectedTypeElementVisitor.POSITION + 10`, just before Micronaut's introspection visitor. For every class with an `@Introspected` stereotype, it appends `@Introspected.IndexedAnnotation` entries for `jakarta.validation.Constraint` and `jakarta.validation.Valid` to the `indexed` member. The generated introspection then indexes which properties carry constraints or `@Valid`.

## How the output is used at run time

| Metadata added at compile time | Consumer at run time |
|---|---|
| `@RequiresValidation` on methods and classes | micronaut-inject. The exact mechanism by which this marker applies `ValidatingInterceptor` advice to beans lives in micronaut-core and is not determined from this repository |
| `@Introspected` on group-sequence interfaces | `DefaultConstraintValidatorContext.findGroupSequences` |
| `CONSTRAINT_VALIDATED_BY` member | `DefaultConstraintDescriptor` / `DefaultValidator.validateConstrains` |
| `@Inherited` on constraints | `AnnotationMetadataHierarchy` lookups in the validator and interceptor |
| `ValidatedElement` marker | `DefaultValidator` skips any method parameter without it (`DefaultValidator.java:945`) and only applies value extractors to containers that carry it (`isValidated`, line 1372). Code compiled without the processor therefore gets no parameter validation |

## Tests

`validation-processor/src/test` uses `mn.micronaut.inject.java.test` and `mn.micronaut.inject.groovy.test` to compile sources in-process and assert on the generated metadata. Language-specific behaviour is also covered by `test-suite-groovy`, `test-suite-kotlin` (KSP) and `test-suite-python`.
