---
title: Validator runtime
summary: How DefaultValidator walks beans, properties, containers and cascades; its configuration beans, group sequences, traversable resolver, value extractors, message interpolation and caches.
order: 30
sources:
  - validation/src/main/java/io/micronaut/validation/validator/DefaultValidator.java
  - validation/src/main/java/io/micronaut/validation/validator/Validator.java
  - validation/src/main/java/io/micronaut/validation/validator/ValidatorConfiguration.java
  - validation/src/main/java/io/micronaut/validation/validator/DefaultValidatorConfiguration.java
  - validation/src/main/java/io/micronaut/validation/validator/DefaultValidatorFactory.java
  - validation/src/main/java/io/micronaut/validation/validator/BeanValidationContext.java
  - validation/src/main/java/io/micronaut/validation/validator/DefaultConstraintValidatorContext.java
  - validation/src/main/java/io/micronaut/validation/validator/extractors/DefaultValueExtractors.java
  - validation/src/main/java/io/micronaut/validation/validator/extractors/InternalValueExtractors.java
  - validation/src/main/java/io/micronaut/validation/validator/messages/DefaultMessageInterpolator.java
  - validation/src/main/java/io/micronaut/validation/validator/messages/DefaultMessages.java
  - validation/src/main/java/io/micronaut/validation/validator/resolver/CompositeTraversableResolver.java
---

# Validator runtime

This page covers `validation/src/main/java/io/micronaut/validation/validator/` and its `extractors`, `messages` and `resolver` subpackages. These packages hold the validation engine. Constraint validators are covered in [Constraints](constraints.md). AOP and HTTP wiring are covered in [Method validation and HTTP integration](method-validation-and-http.md).

## Public API

| Type | Kind | Purpose |
|---|---|---|
| `Validator` | interface, extends `jakarta.validation.Validator` | Bean, property and value validation. Overloads accept a `BeanIntrospection` or a `BeanValidationContext`. `Validator.getInstance()` builds a validator without a bean context |
| `ExecutableMethodValidator` | interface | Validates parameters and return values of Micronaut `ExecutableMethod`s and constructors. `createValid(Class, Object...)` validates constructor arguments, instantiates, then validates the instance |
| `ReactiveValidator` | interface | `validatePublisher(ReturnType, Publisher, groups)` and `validateCompletionStage(...)` |
| `BeanValidationContext` | interface | Carries groups. The `isPropertyValidated(object, property)` hook can skip properties |
| `ValidatorConfiguration` | interface | `PREFIX = "micronaut.validator"`, `ENABLED = "micronaut.validator.enabled"`. Exposes every collaborator plus `isPrependPropertyPath()` |
| `DefaultValidatorConfiguration` | `@ConfigurationProperties("micronaut.validator")` | Default implementation. Also implements `jakarta.validation.ValidatorContext` |
| `DefaultValidatorFactory` | `@Singleton`, `@Requires(missingBeans = ValidatorFactory.class)` | `jakarta.validation.ValidatorFactory` adapter. `getMessageInterpolator`, `getConstraintValidatorFactory`, `getParameterNameProvider` and `unwrap` throw `UnsupportedOperationException` |
| `DefaultValidator` | `@Singleton @Primary` | The single engine implementing all of the interfaces above plus `AnnotatedElementValidator` and `BeanDefinitionValidator` |

`DefaultValidator.getConstraintsForClass` returns an `IntrospectedBeanDescriptor` when an introspection exists and an `EmptyDescriptor` otherwise. `unwrap` is unsupported.

## Configuration

| Property | Default | Effect |
|---|---|---|
| `micronaut.validator.enabled` | `true` | When `false`, the package-level `@Requires` in every main package disables all beans of the module |
| `micronaut.validator.prepend-property-path` | `true` | Prefixes violation messages with the property path, both in `ConstraintViolationException` messages and in HTTP error bodies |

The property name `prepend-property-path` is derived from the setter `setPrependPropertyPath` under the `@ConfigurationProperties` prefix. It is not spelled out as a literal in the code.

`DefaultValidatorConfiguration` receives collaborators through `@Inject` setters. Each getter falls back to a default when nothing was injected:

| Collaborator | Bean in this module | Fallback when no bean context |
|---|---|---|
| `ConstraintValidatorRegistry` | `DefaultConstraintValidators` | `new DefaultConstraintValidators()` |
| `ConstraintValidatorFactory` | `DefaultInternalConstraintValidatorFactory` | `new DefaultInternalConstraintValidatorFactory(beanIntrospector, null)` |
| `ValueExtractorRegistry` | `DefaultValueExtractors` | `new DefaultValueExtractors()` |
| `ClockProvider` | `DefaultClockProvider` | `new DefaultClockProvider()` |
| `TraversableResolver` | `CompositeTraversableResolver` (`@Primary`) | a default resolver |
| `MessageInterpolator` | `DefaultMessageInterpolator` | a default interpolator |
| `BeanIntrospector` | — | `BeanIntrospector.SHARED` |
| `ConversionService` | injected | `ConversionService.SHARED` |

## Validation algorithm

All entry points build a `DefaultConstraintValidatorContext`. It holds:

- the root bean and root class
- the current `ValidationPath`
- the active groups, group conversions and validated-object set
- the violations collected so far

### Bean validation

`validate(introspection, object, context)` calls `doValidate` (`DefaultValidator.java:989`):

1. If the object was already validated in this context, return. The validated-object set breaks cycles in object graphs.
2. For each validation group from `findGroupSequences(introspection)`:
   - Visit the bean itself as an element, which runs class-level constraints.
   - Call `visitProperty` for every `BeanProperty`.
   - If any violation was produced in this group, stop. Later groups in a sequence are skipped.
   - Cascading (`@Valid`) is allowed only in the first group pass (`canCascade`).

`visitProperty` skips write-only properties. It asks the `TraversableResolver.isReachable(...)` and the `BeanValidationContext.isPropertyValidated(...)` hook whether to continue. It applies `@ConvertGroup` conversions, reads the value through the introspection, and calls `visitElement`.

### Element visiting

`visitElement` (`DefaultValidator.java:1157`) does three things:

1. **Collect constraints.** `getConstraints` collects the annotations that carry the `@Constraint` stereotype and wraps each in a `DefaultConstraintDescriptor`. The result is cached per `AnnotationMetadata` and then filtered by the active groups.
2. **Check containers.** This applies only when the element carries the `ValidatedElement` marker. `visitContainer` asks the `ValueExtractorRegistry` for extractors of the declared type. When extractors exist it validates the extracted values: elements, map keys and values, `Optional` contents. It applies type-argument constraints (`List<@NotBlank String>`) and handles `UNWRAP` and unwrap-by-default semantics. Configuration errors raise `ConstraintDeclarationException`, for example several unwrap-by-default extractors, or explicit unwrapping with zero or several extractors. A legacy extractor handles arrays annotated `@Valid`.
3. **Run validators and cascade.** If the value was not handled as a container, `validateConstrains` runs each validator. Then, if `@Valid` is present and the value is non-null, `propagateValidation` cascades into the nested object, subject to `TraversableResolver.isCascadable`.

### Running a constraint (`validateConstrains`)

`DefaultValidator.java:1406`:

- **Skip on mismatched target.** A constraint whose `validationAppliesTo` does not match the current `ConstraintTarget` (implicit, parameters, return value) is skipped.
- **Validator lookup with `validatedBy`.** If the constraint declares `validatedBy` classes (preserved by the processor's remapper), the `InternalConstraintValidatorFactory` instantiates the first one compatible with the element type and target. A plain `jakarta.validation.ConstraintValidator` is adapted and `initialize`d with a synthesized annotation.
- **Validator lookup without `validatedBy`.** The `ConstraintValidatorRegistry` is asked for `(constraintType, elementType)`.
- **No validator found.** Lookup failure throws `UnexpectedTypeException("Cannot find a constraint validator ...")`.
- **Violation.** When `isValid` returns `false`, a `DefaultConstraintViolation` is created. Its message is the template (possibly overridden by the validator via the context) run through the `MessageInterpolator`. If the validator disabled the default violation, it must have added its own, or a `ValidationException` is thrown.
- **Exceptions.** Exceptions from validators are wrapped in `ValidationException` unless they already are one.

### Group sequences

`DefaultConstraintValidatorContext.findGroupSequences` (lines 240-280) does the following:

- When no groups are requested, it uses `Default`.
- It honours `@GroupSequence` on the bean class (a redefined default sequence) and on group interfaces. The processor makes those interfaces `@Introspected`.
- Results are cached in `DefaultValidator.findGroupSequencesCache`.
- `withGroupSequence` returns a `GroupsValidation` closeable whose `isFailed()` drives the stop-after-failure behaviour.

### Method, constructor and reactive validation

- **`validateParameters`.** Adds a method node to the path. It first runs cross-parameter constraints declared on the method itself, under a cross-parameter node with the argument array as the value. It then validates each argument that carries the processor-added `ValidatedElement` marker. Unmarked arguments are skipped (`DefaultValidator.java:925-987`). Publisher and `CompletionStage` arguments are instrumented so that emitted values are validated lazily.
- **`validateReturnValue`.** Validates the result under a return-value node.
- **`validatePublisher`.** Wraps the publisher in `Mono.flatMap` for single-valued types (`Publishers.isSingle`) or `Flux.flatMap` otherwise. Each emitted item is validated under a `<publisher element>` container node. Violations are emitted as `ConstraintViolationException` errors. The result is converted back to the declared publisher type through the `ConversionService`.
- **`validateCompletionStage`.** Instruments the stage the same way.

## Value extractors

`DefaultValueExtractors` (`@Singleton`, `@Internal`) holds three maps:

- **Internal extractors.** Built from `InternalValueExtractors`: `Optional`, `OptionalInt`/`OptionalLong`/`OptionalDouble` (unwrap by default), `Iterable`, and `Map` keys and values. The class is `@Introspected(accessKind = FIELD)`, so its fields can be enumerated without reflection.
- **Local extractors.** Every `jakarta.validation.valueextraction.ValueExtractor` bean in the context, plus any added through `addValueExtractor`.
- **A lookup cache.** Exact type first (local, then internal), then the first assignable type.

Registering two extractors for the same container type and type-argument index throws `ValueExtractorDeclarationException`.

## Messages

- `DefaultMessages` is a `@Prototype` `StaticMessageSource`. It holds English defaults keyed `<constraint FQCN>.message` for the standard `jakarta.validation.constraints.*` annotations, for example `"must not be blank"`.
- `DefaultMessageInterpolator` substitutes `{name}` placeholders in two steps:
  1. From the constraint attributes plus `validatedValue` and `validatedPath`.
  2. Otherwise from the `MessageSource`, which can look up nested keys such as `{jakarta.validation.constraints.NotNull.message}`.

  Unresolved placeholders are left as is. `\{`, `\}` and `\$` are escapes.
- The locale comes from an optional `InterpolatorLocaleResolver`. In HTTP servers, `HttpInterpolatorLocaleResolver` (`@Requires(beans = HttpLocaleResolver.class)`) resolves it from `ServerRequestContext.currentRequest()`. Otherwise `Locale.getDefault()` is used.

## Traversable resolution

`CompositeTraversableResolver` (`@Primary`) collects every `TraversableResolver` bean. A property is reachable or cascadable only if all of them agree. With none registered it allows everything.

## Non-obvious behaviour

- **No introspection, no validation.** `validate(Object)` throws `ValidationException` when the class has no introspection. It does not silently pass.
- **Exception message format.** `ConstraintViolationExceptionUtil.createConstraintViolationException` builds the exception message by joining `path: message` entries with `", "`. Paths are omitted when prepending is disabled.
- **Annotation values at compile time.** `validatedAnnotatedElement` (from `AnnotatedElementValidator`) returns only messages. The compiler uses it to reject invalid annotation values (see [Constraints](constraints.md#compile-time-validation-of-annotation-values)).
