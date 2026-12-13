---
title: Method validation and HTTP integration
summary: How ValidatingInterceptor and @Validated validate method parameters, return values, publishers and CompletionStages, how beans and configuration are validated on creation, and how violations become HTTP 400 responses.
order: 60
sources:
  - validation/src/main/java/io/micronaut/validation/Validated.java
  - validation/src/main/java/io/micronaut/validation/ValidatingInterceptor.java
  - validation/src/main/java/io/micronaut/validation/ConstraintViolationExceptionUtil.java
  - validation/src/main/java/io/micronaut/validation/exceptions/ConstraintExceptionHandler.java
  - validation/src/main/java/io/micronaut/validation/validator/DefaultValidator.java
  - validation/src/main/java/io/micronaut/validation/validator/messages/HttpInterpolatorLocaleResolver.java
  - src/main/docs/guide/configurationValidation.adoc
---

# Method validation and HTTP integration

This page covers the parts of `validation` that hook the validator into Micronaut's AOP, bean lifecycle and HTTP server.

## `@Validated` and `ValidatingInterceptor`

`io.micronaut.validation.Validated` has these properties:

- `@Around` advice, `@Inherited`
- targets types and methods
- bound to `ValidatingInterceptor` via `@Type(ValidatingInterceptor.class)`
- one member, `Class<?>[] groups()` (since 3.5.0), which selects validation groups for the advised calls

The [processor](validation-processor.md) also annotates every method with constrained or `@Valid` parameters or return values with `@RequiresValidation`. How micronaut-inject turns that marker into advice is defined in micronaut-core and not visible in this repository.

`ValidatingInterceptor` is a `@Singleton` `MethodInterceptor`. It runs at order `InterceptPhase.VALIDATE.getPosition()` (`ValidatingInterceptor.POSITION`).

### Choosing the validator

The constructor receives `@Nullable Validator`, `@Nullable ValidatorFactory`, `ConversionService` and `ValidatorConfiguration`:

| Situation | Validator used |
|---|---|
| A `ValidatorFactory` exists and its validator is a Micronaut `Validator` (the default `DefaultValidatorFactory`) | Micronaut `ExecutableMethodValidator` |
| A `ValidatorFactory` exists with a foreign validator (for example Hibernate Validator from `micronaut-hibernate-validator`) | `jakarta.validation.executable.ExecutableValidator` via `forExecutables()`, using `java.lang.reflect.Method` |
| No factory, but a Micronaut `Validator` | Micronaut `ExecutableMethodValidator` |
| Neither | No validation; `context.proceed()` |

### Interception logic (Micronaut validator path)

`ValidatingInterceptor.intercept` (`ValidatingInterceptor.java:112`):

1. **Parameters.** If the method has arguments, call `validateParameters(target, executableMethod, values, groups)`. On violations, throw `ConstraintViolationException`, built by `ConstraintViolationExceptionUtil.createConstraintViolationException(prependPropertyPath, violations)`.
2. **Reactive validator** (`DefaultValidator` is one). Classify the return type with `InterceptedMethod.of(context, conversionService)`:
   - `PUBLISHER`: wrap the result with `validatePublisher`, so each emitted item is validated lazily.
   - `COMPLETION_STAGE`: wrap it with `validateCompletionStage`, using the first type argument.
   - `SYNCHRONOUS`: proceed, then validate the return value **only if** `hasReturnValueValidation` is true.
   - Otherwise `interceptedMethod.unsupported()`. Exceptions go through `interceptedMethod.handleException`.
3. **Non-reactive Micronaut validator.** Same synchronous return-value rule.

### Skipping return-value validation

`hasReturnValueValidation` is cached per `ExecutableMethod` in a `ConcurrentHashMap`. It returns `false` for `void` methods and for return types with no `@Constraint`/`@Valid` stereotype anywhere in their type arguments.

The Javadoc gives the reason. Return-value validation resolves group sequences, which asks for a `BeanIntrospection` of the default group, and the default group has none. On runtimes where an introspection miss is expensive, this cost hit every advised call. The Javadoc cites roughly a tenth of request time on a "Pyronaut" (Python front-end) application. The change came with release 5.2.1 (commit "Skip return value validation when the return type has no constraint (#700)").

The skip covers only the Micronaut-validator path. The foreign `ExecutableValidator` path always validates the return value.

## Validation on bean creation (`BeanDefinitionValidator`)

`DefaultValidator` implements `io.micronaut.inject.validation.BeanDefinitionValidator`, which the bean context calls during bean creation.

- **`validateBeanArgument`** validates an injection-point argument that has `@Valid` or a constraint, under a constructor node of the declaring bean.
- **`validateBean`**:
  - If the bean (or the proxy target type) has an introspection, it validates it like any object.
  - Otherwise, if the bean is `Intercepted` and the definition has a `@ConfigurationReader` stereotype (a `@ConfigurationProperties` interface implemented by a generated proxy), it invokes each `@Property` executable method that has a constraint or `@Valid` and validates the returned value.
  - Otherwise it throws `BeanInstantiationException("Cannot validate bean [...]. No bean introspection present. Please add @Introspected.")`.

Violations raise `BeanInstantiationException`. Its message reads `Validation failed for bean definition [<type>]` followed by `path - message` lines (`failOnError`, `DefaultValidator.java:1567`).

The guide recommends annotating validated `@ConfigurationProperties` with `@Context` so validation happens at startup (`src/main/docs/guide/configurationValidation.adoc`).

## HTTP: `ConstraintExceptionHandler`

`io.micronaut.validation.exceptions.ConstraintExceptionHandler` is declared as follows:

- `@Singleton @Produces`
- `@Requires(classes = {ConstraintViolationException.class, ExceptionHandler.class})`, so it is active only when `micronaut-http-server` is on the classpath. The module depends on it `compileOnly` (`validation/build.gradle`).
- implements `ExceptionHandler<ConstraintViolationException, HttpResponse<?>>`

Behaviour:

- **Status.** The response is always `400 Bad Request` (`HttpResponse.badRequest()`).
- **Body.** The body is produced by the application's `ErrorResponseProcessor`, for example JSON:API error or Problem JSON, depending on which processor bean is present.
- **No violations.** The single error message is the exception message, or `Bad Request`.
- **With violations.** One message per violation from `buildMessage`, **sorted** alphabetically.
- **`buildMessage`.** When `prependPropertyPath` is enabled, the message is prefixed with a property path that skips `METHOD` and `CONSTRUCTOR` nodes, renders iterable indexes or keys as `[i]`, and joins names with `.`, then `": "`. For example, a constrained `@Body` parameter `book` with an invalid `title` would be rendered as `book.title: must not be blank` (illustration derived from the algorithm). `buildMessage` is `protected`, so applications can subclass and `@Replaces` the handler to change the format.

## Locale-aware messages in HTTP requests

`HttpInterpolatorLocaleResolver` is package-private, `@Requires(beans = HttpLocaleResolver.class)`. It resolves the interpolation locale from `ServerRequestContext.currentRequest()` with the server's `HttpLocaleResolver`. Violation messages therefore follow the request's locale when localized message sources are available. See [Validator runtime](validator-runtime.md#messages).

## Groups

Group selection works at three levels:

- **Per advised class or method.** `@Validated(groups = ...)`.
- **Per element.** `jakarta.validation.groups.ConvertGroup`, handled in `DefaultConstraintValidatorContext.convertGroups`.
- **Programmatic.** `BeanValidationContext.fromGroups(...)`.
