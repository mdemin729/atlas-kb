---
title: Constraints and constraint validators
summary: Built-in and Micronaut-specific constraints, the ConstraintValidator SPI, how validators are registered and looked up (registry vs. validatedBy factory), and compile-time validation of annotation values.
order: 40
sources:
  - validation/src/main/java/io/micronaut/validation/validator/constraints/ConstraintValidator.java
  - validation/src/main/java/io/micronaut/validation/validator/constraints/ConstraintValidatorRegistry.java
  - validation/src/main/java/io/micronaut/validation/validator/constraints/DefaultConstraintValidators.java
  - validation/src/main/java/io/micronaut/validation/validator/constraints/InternalConstraintValidators.java
  - validation/src/main/java/io/micronaut/validation/validator/constraints/DefaultInternalConstraintValidatorFactory.java
  - validation/src/main/java/io/micronaut/validation/validator/DefaultAnnotatedElementValidator.java
  - validation/src/main/java/io/micronaut/validation/annotation/InList.java
  - validation/src/main/java/io/micronaut/validation/annotation/URL.java
  - validation/src/main/resources/META-INF/services/io.micronaut.inject.annotation.AnnotatedElementValidator
  - src/main/docs/guide/compileTimeValidation.adoc
---

# Constraints and constraint validators

The code is in `validation/src/main/java/io/micronaut/validation/validator/constraints/` and `validation/src/main/java/io/micronaut/validation/annotation/`.

## The `ConstraintValidator` SPI

`io.micronaut.validation.validator.constraints.ConstraintValidator<A, T>` extends `jakarta.validation.ConstraintValidator<A, T>`. It is a `@FunctionalInterface` with the following method:

```java
boolean isValid(@Nullable T value, @NonNull AnnotationValue<A> annotationMetadata, @NonNull ConstraintValidatorContext context);
```

The validator reads constraint attributes from a Micronaut `AnnotationValue`. It does not get a reflective annotation instance, which keeps it reflection-free. The project docs recommend this interface over the Jakarta one (`src/main/docs/guide/quickStart.adoc`). The interface is `@Indexed(ConstraintValidator.class)`, so implementations declared as beans are indexed for lookup. `ConstraintValidator.VALID` is an always-true sentinel. The registry caches it to remember a failed lookup.

The Micronaut `ConstraintValidatorContext` adds the following to the Jakarta context:

- `getRootBean()`
- `getClockProvider()`
- `messageTemplate(String)`, which overrides the message template of the violation being reported

## Built-in constraint coverage

`InternalConstraintValidators` is a package-private class annotated `@Introspected(accessKind = FIELD)`. Its fields are lambdas, and `DefaultConstraintValidators` enumerates them through the introspection. Keys are derived from the generic type arguments of each field.

| Constraint (`jakarta.validation.constraints`) | Supported target types (from field declarations) |
|---|---|
| `AssertTrue`, `AssertFalse` | `Boolean` |
| `DecimalMax`, `DecimalMin`, `Digits` | `Number`, `CharSequence` |
| `Max`, `Min`, `Negative`, `NegativeOrZero`, `Positive`, `PositiveOrZero` | `Number` |
| `NotBlank` | `CharSequence` |
| `NotNull`, `Null` | `Object` |
| `NotEmpty` | primitive arrays, `Object[]`, `CharSequence`, `Collection`, `Map` |
| `Size` | primitive arrays, `Object[]`, `CharSequence`, `Collection`, `Map` |
| `Past`, `PastOrPresent`, `Future`, `FutureOrPresent` | `TemporalAccessor`, `Date`, `Calendar` |
| `Pattern` | `CharSequence` (`PatternValidator`) |
| `Email` | `CharSequence` (`EmailValidator`, excluded from Spotless in `validation/build.gradle`) |

The time-based validators use the configured `ClockProvider`.

## Micronaut-specific constraints

These live in `io.micronaut.validation.annotation`. Each is declared with `@Constraint(validatedBy = ...)`, and each validator is a `@Singleton` bean.

| Annotation | Validator | Attributes | Default message |
|---|---|---|---|
| `@InList` | `InListValidator` | `String[] value`, `caseSensitive` (default `true`) | `Not in the list of supported values ({validatedValue})` |
| `@NotInList` | `NotInListValidator` | `String[] value`, `caseSensitive` | `Not a supported value ({validatedValue})` |
| `@InEnum` | `InEnumValidator` | `Class<? extends Enum<?>> value`, `caseSensitive` | `Not in the list of supported values ({validatedValue})` |
| `@NotInEnum` | `NotInEnumValidator` | `Class<? extends Enum<?>> value`, `caseSensitive` | `Not a supported value ({validatedValue})` |
| `@URL` (since 5.1.0) | `URLValidator` | `protocol`, `host`, `port` (default `-1` = any), `regexp` (default `.*`), `flags`; repeatable via `URL.List` | `must be a valid URL` |
| `@UniqueElements` | `UniqueElementsValidator` | — | `contains duplicates ({validatedValue})` |

`URLValidator` treats empty values as valid. It parses the value with `new URI(value).toURL()` and then checks the optional protocol, host and port. `ValidatedElement` in the same package is an `@Internal` marker added by the processor. It is not a constraint.

## How a validator is found

`DefaultValidator.validateConstrains` picks one of two paths, depending on whether the constraint carries `validatedBy` classes. The processor copies `@Constraint(validatedBy)` into annotation metadata (see [Validation processor](validation-processor.md)).

```mermaid
flowchart TD
    start["Constraint on element"]
    hasBy{"validatedBy present?"}
    fac["InternalConstraintValidatorFactory.getInstance<br/>(type, targetType, constraintTarget)"]
    reg["ConstraintValidatorRegistry.findConstraintValidator<br/>(constraintType, targetType)"]
    found{"validator found?"}
    run["isValid(value, annotationValue, context)"]
    err["UnexpectedTypeException"]

    start --> hasBy
    hasBy -->|"yes"| fac
    hasBy -->|"no"| reg
    fac --> found
    reg --> found
    found -->|"yes"| run
    found -->|"no"| err
```

### Registry path: `DefaultConstraintValidators`

`DefaultConstraintValidators` is the `@Singleton` implementation of `ConstraintValidatorRegistry`. `findConstraintValidator(constraintType, targetType)` resolves in this order:

1. Cache hit on `ValidatorKey(constraintType, targetType)`.
2. Exact match among the internal validators.
3. Compatible match among the internal validators (`TypeArgumentQualifier.areTypesCompatible`), for example a subtype of `Number`.
4. With a `BeanContext`: a `ConstraintValidator` bean qualified by type arguments (`Qualifiers.byTypeArguments(constraintType, targetType)`). This is how users register a validator for a custom constraint that has no `validatedBy`: they declare a `@Singleton` or `@Factory` bean of type `ConstraintValidator<MyConstraint, MyType>`.
5. Without a bean context: the protected `findLocalConstraintValidator` hook.

A miss caches `ConstraintValidator.VALID` and returns empty. `DefaultValidator` then throws `UnexpectedTypeException`. The registry treats primitive target types as their wrappers.

### `validatedBy` path: `DefaultInternalConstraintValidatorFactory`

`DefaultInternalConstraintValidatorFactory` is `@Bean(typed = InternalConstraintValidatorFactory.class)`. It implements `jakarta.validation.ConstraintValidatorFactory`, and lookups are cached per validator class:

- If the validator class has a `BeanIntrospection`, it is instantiated through it. Its target type is read from the `ConstraintValidator` type arguments.
- Otherwise the first bean registration of that type in the `BeanContext` is used. Such beans are destroyed through `releaseInstance`.
- `getInstance(type, targetType, constraintTarget)` returns `null` when the validator does not support the element type. The same happens when the `@SupportedValidationTarget` does not match: a `PARAMETERS` cross-parameter constraint needs `ValidationTarget.PARAMETERS`.

## Compile-time validation of annotation values

`validation/src/main/resources/META-INF/services/io.micronaut.inject.annotation.AnnotatedElementValidator` registers `DefaultAnnotatedElementValidator`. Micronaut's compiler loads it through `ServiceLoader` while building annotation metadata. It calls `validatedAnnotatedElement` to check annotation members that are themselves constrained. The guide's example is `@TimeOff(duration="junk")`, which fails compilation against a `@DurationPattern` constraint. Values that are property placeholders (`${...}`) are deferred to run time (`src/main/docs/guide/compileTimeValidation.adoc`).

There is no bean context in the compiler, so `DefaultAnnotatedElementValidator` uses a private `LocalConstraintValidators` subclass. It overrides `findLocalConstraintValidator` to load validators via `SoftServiceLoader.load(ConstraintValidator.class)`. Custom validators used at compile time must meet these requirements:

- be declared in `META-INF/services/io.micronaut.validation.validator.constraints.ConstraintValidator`
- be public with a public no-arg constructor
- be on the annotation processor classpath

Load failures print a `WARNING` to `System.err` rather than failing.

## Adding a custom constraint (summary)

1. Declare an annotation meta-annotated with `@jakarta.validation.Constraint`.
2. Provide a validator by one of these routes:
   - `validatedBy` pointing at a class that is introspected or is a bean
   - a `ConstraintValidator<MyConstraint, T>` bean found by type arguments
   - for compile time, a service-loader entry
3. Optionally provide a default message through a `MessageSource` key `<annotation FQCN>.message`, or set the `message` member.
