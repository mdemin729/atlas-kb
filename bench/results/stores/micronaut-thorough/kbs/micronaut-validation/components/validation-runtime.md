---
title: Runtime validator (validation)
summary: The runtime micronaut-validation module: Validator, ValidatingInterceptor, constraint validators, value extractors, message interpolation, configuration and HTTP 400 handling.
order: 20
sources:
  - validation/src/main/java/io/micronaut/validation/ValidatingInterceptor.java
  - validation/src/main/java/io/micronaut/validation/validator/Validator.java
  - validation/src/main/java/io/micronaut/validation/validator/ValidatorConfiguration.java
  - validation/src/main/java/io/micronaut/validation/validator/DefaultValidatorFactory.java
  - validation/src/main/java/io/micronaut/validation/exceptions/ConstraintExceptionHandler.java
---

# Runtime validator (validation)

## Public surface

| Type | Purpose |
|---|---|
| `io.micronaut.validation.validator.Validator` | Extends `jakarta.validation.Validator`; adds `validate` overloads taking `BeanIntrospection` and `BeanValidationContext`; `forExecutables()` returns `ExecutableMethodValidator`. `getConstraintsForClass` is unsupported. |
| `ExecutableMethodValidator`, `ReactiveValidator` | Validate `ExecutableMethod` parameters/returns; `ReactiveValidator` adds `validatePublisher` and `validateCompletionStage`. |
| `io.micronaut.validation.Validated` | `@Around` annotation with `groups()`; binds `ValidatingInterceptor`. |
| `ValidatorConfiguration` / `DefaultValidatorConfiguration` | Config prefix `micronaut.validator`; `micronaut.validator.enabled` toggles the module; exposes registries, `ClockProvider`, `TraversableResolver`, `MessageInterpolator`, `isPrependPropertyPath` (default true). |
| `validation.annotation.*` | Extra constraints: `@InEnum`, `@NotInEnum`, `@InList`, `@NotInList`, `@UniqueElements`, `@URL`; `@ValidatedElement`. |
| `constraints.ConstraintValidator`, `ConstraintValidatorRegistry` | Micronaut's own constraint validator SPI (not the Jakarta one) used for custom constraints. |

## Internal structure

- `DefaultValidator` implements `Validator`, `ReactiveValidator` and executable validation, driven by `BeanIntrospection` data.
- `constraints/` holds built-in validators (`SizeValidator`, `PatternValidator`, `EmailValidator`, `DigitsValidator`, `DecimalMin/MaxValidator`, `URLValidator`, `InEnum…`, `UniqueElementsValidator`, …). `DefaultConstraintValidators` resolves them by constraint and target type; `InternalConstraintValidators` bundles built-ins.
- `extractors/` — `ValueExtractorRegistry`, `DefaultValueExtractors` (container element validation, e.g. `Optional`, collections, maps).
- `messages/` — `DefaultMessageInterpolator`, `DefaultMessages`; `HttpInterpolatorLocaleResolver` is only active when an `HttpLocaleResolver` bean exists, to pick the locale from the request.
- `resolver/CompositeTraversableResolver` — decides whether properties are reachable/cascaded.
- `DefaultValidatorFactory` is `@Internal`, a `ValidatorFactory` active only when no other `ValidatorFactory` bean exists.

## ValidatingInterceptor behaviour

`ValidatingInterceptor` (order `InterceptPhase.VALIDATE`) picks a strategy in its constructor: if a `ValidatorFactory` yields Micronaut's `Validator` it uses it directly; if it yields a foreign provider it uses `ExecutableValidator` via reflection `Method`; otherwise it falls back to the injected Micronaut `Validator`. On `intercept`:

1. Validates parameters (skipped when the method has none), group set from `@Validated.groups`. Violations become a `ConstraintViolationException` via `ConstraintViolationExceptionUtil.createConstraintViolationException`.
2. Proceeds. For `ReactiveValidator`, a `PUBLISHER` result is wrapped with `validatePublisher`, a `COMPLETION_STAGE` with `validateCompletionStage`; synchronous results are validated only if `hasReturnValueValidation` (cached per method in `returnValueValidation`; commit 0445d97 skips return validation when the return type has no constraint).

## HTTP integration

`ConstraintExceptionHandler` (`@Requires(classes = {ConstraintViolationException, ExceptionHandler})`, so `micronaut-http-server` is a `compileOnly` optional dependency) maps `ConstraintViolationException` to 400 Bad Request through `ErrorResponseProcessor`, with sorted messages built from the violation paths.

See [Flows](../flows.md) and [Annotation processor](validation-processor.md).
