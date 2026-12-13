---
title: Glossary
summary: Definitions of Micronaut and Bean Validation terms used in this codebase - introspection, stereotype, cascade, group sequence, value extractor, RequiresValidation, ValidatedElement and more.
order: 90
sources:
  - validation/src/main/java/io/micronaut/validation/validator/DefaultValidator.java
  - validation-processor/src/main/java/io/micronaut/validation/visitor/ValidationVisitor.java
  - validation/src/main/java/io/micronaut/validation/ValidatingInterceptor.java
---

# Glossary

| Term | Meaning in this repository |
|---|---|
| **Annotation metadata** | Micronaut's compile-time record of the annotations on an element (`AnnotationMetadata`). The validator reads constraints from it instead of from reflection |
| **Annotation remapper** | A compile-time hook (`AnnotationRemapper`) that rewrites annotations as metadata is built. Here: `ValidationAnnotationRemapper` |
| **Bean introspection** | A generated, reflection-free description of a class's properties and constructor (`BeanIntrospection`). It is required for validating an object; without one the validator throws `ValidationException` |
| **Stereotype** | An annotation that is present because another annotation is meta-annotated with it. "Has `@Constraint` stereotype" means "is a constraint annotation" |
| **Constraint** | An annotation meta-annotated with `@jakarta.validation.Constraint`, such as `@NotBlank` or `@InList` |
| **Constraint validator** | Code that checks one constraint for one target type. Micronaut's variant receives an `AnnotationValue` (see [Constraints](components/constraints.md)) |
| **Cascade / `@Valid`** | Validating the nested object's own constraints. It happens only when `@Valid` is present, the value is non-null and the traversable resolver allows it |
| **Container element / value extractor** | Values inside `Optional`, `Iterable` or `Map` keys and values, extracted by a `ValueExtractor` so constraints on type arguments (`List<@NotBlank String>`) can be checked |
| **Unwrap by default** | A value extractor (`OptionalInt` and similar) whose constraints apply to the wrapped value without explicit `Unwrapping.Unwrap` |
| **Group / group sequence** | Constraint subsets (`groups` member). A `@GroupSequence` orders groups; validation stops after the first group with violations |
| **Group conversion** | `@ConvertGroup(from, to)` changes the active group when cascading |
| **Constraint target** | Whether a constraint applies to the element, a return value or method parameters as a whole (cross-parameter) |
| **Cross-parameter constraint** | A method-level constraint validated against the whole argument array. Its validator needs `@SupportedValidationTarget(PARAMETERS)` |
| **Traversable resolver** | A Jakarta hook deciding whether a property may be reached or cascaded. Combined by `CompositeTraversableResolver` |
| **`@RequiresValidation`** | Marker from micronaut-inject (`io.micronaut.inject.validation.RequiresValidation`) that `ValidationVisitor` adds to classes, methods, fields and parameters needing validation |
| **`ValidatedElement`** | Internal marker added by the processor. `DefaultValidator` only validates method parameters and only extracts container values for elements carrying it |
| **`@Validated`** | Public `@Around` annotation binding `ValidatingInterceptor`, with optional `groups` |
| **Advised method** | A method wrapped by a Micronaut AOP interceptor in a generated proxy. Private methods cannot be advised, hence the processor's compile error |
| **Prepend property path** | Config `micronaut.validator.prepend-property-path`. Prefixes messages with the path, for example `book.title: must not be blank` |
| **Pyronaut** | Name used in the `ValidatingInterceptor` Javadoc for a Micronaut application using the Python front end (cf. `test-suite-python`), where introspection misses are expensive |
| **TCK** | The Jakarta Bean Validation Technology Compatibility Kit, run by `tests/jakarta-validation-tck` |
