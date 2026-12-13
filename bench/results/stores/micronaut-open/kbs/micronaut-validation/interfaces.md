---
title: Interfaces
summary: Published Maven artifacts, extension points and SPI files provided by micronaut-validation, and the Micronaut and Jakarta libraries it consumes.
order: 60
sources:
  - validation/build.gradle
  - validation-processor/build.gradle
  - validation-bom/build.gradle
  - gradle.properties
  - validation/src/main/resources/META-INF/services/io.micronaut.inject.annotation.AnnotatedElementValidator
  - validation-processor/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor
provides:
  - kind: package
    name: "io.micronaut.validation:micronaut-validation"
    note: Runtime validator and AOP interceptor
  - kind: package
    name: "io.micronaut.validation:micronaut-validation-processor"
    note: Annotation processor for compile-time validation marking
  - kind: package
    name: "io.micronaut.validation:micronaut-validation-bom"
    note: Bill of materials
consumes:
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-core-reactive"
  - kind: package
    name: "jakarta.validation:jakarta.validation-api"
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
  - kind: package
    name: "io.micronaut:micronaut-http-server"
    note: compileOnly, optional for ConstraintExceptionHandler
  - kind: package
    name: "io.micronaut:micronaut-core-processor"
    note: compileOnly in the processor
---

# Interfaces

No HTTP endpoints, topics, datastores or CLI: this is a library. Coordinates follow `projectGroup=io.micronaut.validation` and the standardized project names (`useStandardizedProjectNames`); artifact IDs are inferred from the README badge (`micronaut-validation`) and the `micronaut-validation-processor` doc dependency, the BOM ID is inferred from the module name.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.validation:micronaut-validation` | `api` exposes `micronaut-inject`, `micronaut-core-reactive`, `jakarta.validation-api` | `validation/build.gradle` |
| package | `io.micronaut.validation:micronaut-validation-processor` | Add to `annotationProcessor` | `validation-processor/build.gradle`, `src/main/docs/guide/compileTimeValidation.adoc` |
| package | `io.micronaut.validation:micronaut-validation-bom` | BOM | `validation-bom/build.gradle` |
| other | `@Validated` | AOP annotation with `groups()` | `validation/src/main/java/io/micronaut/validation/Validated.java` |
| other | `io.micronaut.validation.validator.Validator` | Micronaut extension of `jakarta.validation.Validator` | `validation/src/main/java/io/micronaut/validation/validator/Validator.java` |
| other | Constraints `@InEnum` `@NotInEnum` `@InList` `@NotInList` `@UniqueElements` `@URL` | Extra constraint annotations | `validation/src/main/java/io/micronaut/validation/annotation` |
| other | Config `micronaut.validator.enabled`, `micronaut.validator.*` | `ValidatorConfiguration.PREFIX` | `validation/src/main/java/io/micronaut/validation/validator/ValidatorConfiguration.java` |
| other | ServiceLoader `io.micronaut.validation.validator.constraints.ConstraintValidator` | Extension point for compile-time custom constraints | `src/main/docs/guide/compileTimeValidation.adoc` |
| other | Bean `ConstraintExceptionHandler` | Maps `ConstraintViolationException` to HTTP 400 | `validation/src/main/java/io/micronaut/validation/exceptions/ConstraintExceptionHandler.java` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-inject` | `api`; BeanIntrospection, AOP, visitor SPI | `validation/build.gradle` |
| package | `io.micronaut:micronaut-core-reactive` | `api` | `validation/build.gradle` |
| package | `jakarta.validation:jakarta.validation-api` | 3.1.1, `api` | `gradle/libs.versions.toml` |
| package | `io.micronaut.reactor:micronaut-reactor` | `implementation` | `validation/build.gradle` |
| package | `io.micronaut:micronaut-http-server` | `compileOnly` | `validation/build.gradle` |
| package | `io.micronaut:micronaut-core-processor` | `compileOnly` in processor | `validation-processor/build.gradle` |
| other | `HttpLocaleResolver` bean | Optional, used when present for locale of messages | `validation/src/main/java/io/micronaut/validation/validator/messages/HttpInterpolatorLocaleResolver.java` |
| other | `ErrorResponseProcessor` bean | Used by `ConstraintExceptionHandler` | same handler file |
