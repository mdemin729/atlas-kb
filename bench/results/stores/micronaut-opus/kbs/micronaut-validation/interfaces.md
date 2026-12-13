---
title: Interfaces
summary: What micronaut-validation publishes (Maven artifacts, public Java APIs, service-loader extensions, config keys, the HTTP 400 handler) and what it consumes (Micronaut core, Jakarta Validation API, Reactor).
order: 20
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - validation/build.gradle
  - validation-processor/build.gradle
  - validation-bom/build.gradle
  - validation/src/main/resources/META-INF/services/io.micronaut.inject.annotation.AnnotatedElementValidator
  - validation-processor/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor
  - validation-processor/src/main/resources/META-INF/services/io.micronaut.inject.annotation.AnnotationRemapper
  - validation/src/main/java/io/micronaut/validation/validator/ValidatorConfiguration.java
  - validation/src/main/java/io/micronaut/validation/exceptions/ConstraintExceptionHandler.java
provides:
  - kind: package
    name: "io.micronaut.validation:micronaut-validation"
    note: Runtime Jakarta Bean Validation implementation for Micronaut
  - kind: package
    name: "io.micronaut.validation:micronaut-validation-processor"
    note: Annotation processor / KSP visitors preparing validation metadata
  - kind: package
    name: "io.micronaut.validation:micronaut-validation-bom"
    note: BOM aligning the module versions
consumes:
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-aop"
    note: io.micronaut.aop types used by ValidatingInterceptor; not declared directly
  - kind: package
    name: "io.micronaut:micronaut-core-reactive"
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
  - kind: package
    name: "jakarta.validation:jakarta.validation-api"
  - kind: package
    name: "io.micronaut:micronaut-http-server"
    note: compileOnly; ConstraintExceptionHandler and HttpInterpolatorLocaleResolver activate only when present
  - kind: package
    name: "io.micronaut:micronaut-core-processor"
    note: compileOnly dependency of the processor module
---

# Interfaces

micronaut-validation is an in-process library. It exposes no network endpoints, topics or data stores of its own. Everything that crosses its boundary is a Maven artifact, a Java API or a framework extension point inside a Micronaut application.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.validation:micronaut-validation` | Runtime module (`validation` project). Exposes `jakarta.validation-api`, `micronaut-inject` and `micronaut-core-reactive` as `api` dependencies | `settings.gradle`, `gradle.properties` (`projectGroup`), `validation/build.gradle` |
| package | `io.micronaut.validation:micronaut-validation-processor` | Compile-time module; add to `annotationProcessor` / `ksp` | `validation-processor/build.gradle`, `src/main/docs/guide/quickStart.adoc` |
| package | `io.micronaut.validation:micronaut-validation-bom` | Bill of materials | `validation-bom/build.gradle` |
| Java API | `io.micronaut.validation.validator.Validator`, `ExecutableMethodValidator`, `ReactiveValidator`, `BeanValidationContext` | Programmatic validation; inject `Validator` or call `Validator.getInstance()` | `validation/src/main/java/io/micronaut/validation/validator/` |
| Java API | `io.micronaut.validation.Validated` | `@Around` advice with `groups()` | `validation/src/main/java/io/micronaut/validation/Validated.java` |
| Java API | `io.micronaut.validation.validator.constraints.ConstraintValidator`, `ConstraintValidatorContext`, `ConstraintValidatorRegistry` | SPI for custom constraint validators | `validation/src/main/java/io/micronaut/validation/validator/constraints/` |
| Java API | `io.micronaut.validation.validator.extractors.ValueExtractorRegistry`, `ValueExtractorDefinition` | SPI for container value extraction | `validation/src/main/java/io/micronaut/validation/validator/extractors/` |
| Java API | `io.micronaut.validation.validator.messages.InterpolatorLocaleResolver` | Hook choosing the message locale | `validation/src/main/java/io/micronaut/validation/validator/messages/InterpolatorLocaleResolver.java` |
| Java API | Constraints `@InList`, `@NotInList`, `@InEnum`, `@NotInEnum`, `@URL`, `@UniqueElements` | Extra constraints in `io.micronaut.validation.annotation` | `validation/src/main/java/io/micronaut/validation/annotation/` |
| Java API | `io.micronaut.validation.ConstraintViolationExceptionUtil` | Builds `ConstraintViolationException` with path-prefixed message | `validation/src/main/java/io/micronaut/validation/ConstraintViolationExceptionUtil.java` |
| Bean | `jakarta.validation.ValidatorFactory` (`DefaultValidatorFactory`) | Registered only if no other `ValidatorFactory` bean exists | `validation/src/main/java/io/micronaut/validation/validator/DefaultValidatorFactory.java` |
| Bean | `io.micronaut.inject.validation.BeanDefinitionValidator` (`DefaultValidator`) | Bean context validates constrained beans, injection points and `@ConfigurationProperties` on creation | `validation/src/main/java/io/micronaut/validation/validator/DefaultValidator.java` |
| HTTP behaviour | `ExceptionHandler<ConstraintViolationException, HttpResponse<?>>` (`ConstraintExceptionHandler`) | Maps violations to `400 Bad Request` through `ErrorResponseProcessor`. Not an endpoint | `validation/src/main/java/io/micronaut/validation/exceptions/ConstraintExceptionHandler.java` |
| Service-loader extension | `io.micronaut.inject.annotation.AnnotatedElementValidator` → `DefaultAnnotatedElementValidator` | Compile-time validation of annotation values | `validation/src/main/resources/META-INF/services/io.micronaut.inject.annotation.AnnotatedElementValidator` |
| Service-loader extension | `io.micronaut.inject.visitor.TypeElementVisitor` → `ValidationVisitor`, `IntrospectedValidationIndexesVisitor` | Compile-time metadata | `validation-processor/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor` |
| Service-loader extension | `io.micronaut.inject.annotation.AnnotationRemapper` → `ValidationAnnotationRemapper` | Makes constraints `@Inherited`, records `validatedBy` | `validation-processor/src/main/resources/META-INF/services/io.micronaut.inject.annotation.AnnotationRemapper` |
| Configuration | `micronaut.validator.enabled` | Default `true`; `false` removes all module beans | `ValidatorConfiguration.java`, package `package-info.java` files |
| Configuration | `micronaut.validator.prepend-property-path` | Default `true`; property path prefix in messages | `DefaultValidatorConfiguration.java` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-inject` | Bean context, annotation metadata, `BeanIntrospection`, `ExecutableMethod`, `BeanDefinitionValidator`, `MessageSource` (`api`) | `validation/build.gradle` |
| package | `io.micronaut:micronaut-aop` | `MethodInterceptor`, `InterceptedMethod`, `@Around`, used by `ValidatingInterceptor`. Not declared in `validation/build.gradle`; assumed transitive | `validation/src/main/java/io/micronaut/validation/ValidatingInterceptor.java` |
| package | `io.micronaut:micronaut-core-reactive` | `Publishers` helpers (`api`) | `validation/build.gradle` |
| package | `io.micronaut.reactor:micronaut-reactor` | Reactor `Mono`/`Flux` used in publisher validation (`implementation`) | `validation/build.gradle`, `DefaultValidator.java` |
| package | `jakarta.validation:jakarta.validation-api` | Version `3.1.1` (`api`) | `gradle/libs.versions.toml`, `validation/build.gradle` |
| package | `io.micronaut:micronaut-http-server` | `compileOnly`; `ExceptionHandler`, `ErrorResponseProcessor`, `HttpLocaleResolver` | `validation/build.gradle`, `ConstraintExceptionHandler.java`, `HttpInterpolatorLocaleResolver.java` |
| package | `io.micronaut:micronaut-core-processor` | `compileOnly` in the processor | `validation-processor/build.gradle` |
| Service-loader input | `META-INF/services/io.micronaut.validation.validator.constraints.ConstraintValidator` | Custom validators loaded at compile time by `DefaultAnnotatedElementValidator` | `DefaultAnnotatedElementValidator.java`, `src/main/docs/guide/compileTimeValidation.adoc` |
| Beans (optional) | `ConstraintValidator`, `jakarta.validation.valueextraction.ValueExtractor`, `TraversableResolver`, `ClockProvider`, `MessageSource`, `HttpLocaleResolver`, `ErrorResponseProcessor` | Discovered from the application context | component pages |

The module needs no external services, databases, queues or secrets at run time. Test-only dependencies (Netty server, HTTP client, RxJava3, Jackson, the Jakarta Validation TCK, Arquillian, JMH) are left out of the lists above. See [Development](development.md).
