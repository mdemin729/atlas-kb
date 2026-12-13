---
title: Architecture
summary: Module layout of micronaut-validation (runtime validator, annotation processor, BOM, test suites), how they depend on each other, and the design decisions behind reflection-free validation.
order: 10
sources:
  - settings.gradle
  - validation/build.gradle
  - validation-processor/build.gradle
  - validation/src/main/java/io/micronaut/validation/ValidatingInterceptor.java
  - validation-processor/src/main/java/io/micronaut/validation/visitor/ValidationVisitor.java
---

# Architecture

`micronaut-validation` is a Micronaut module that implements Jakarta Bean Validation (`jakarta.validation-api` 3.1.1, `gradle/libs.versions.toml`) without reflection or a third-party provider such as Hibernate Validator. Constraint metadata is computed at compile time and applied at run time through Micronaut AOP and bean introspection.

## Context view

```mermaid
flowchart LR
    app["Micronaut application"]
    subgraph mod["micronaut-validation"]
        proc["validation-processor<br/>(annotation processor)"]
        rt["validation<br/>(runtime)"]
    end
    core["micronaut-core<br/>(inject, aop, core-reactive)"]
    jv["jakarta.validation-api"]
    http["micronaut-http-server<br/>(optional)"]
    reactor["micronaut-reactor"]
    app -->|"annotationProcessor"| proc
    app -->|"implementation"| rt
    proc --> rt
    rt --> core
    rt --> jv
    rt -.->|"compileOnly"| http
    rt --> reactor
```

Users are Micronaut application and library developers. External systems are only other libraries (Micronaut core, Jakarta Validation API, Reactor); there is no network service or datastore.

## Modules

| Module (Gradle path) | Role | Evidence |
|---|---|---|
| `validation` | Runtime artifact `io.micronaut.validation:micronaut-validation`: `Validator`, constraint validators, `@Validated` AOP interceptor, HTTP exception handler | `validation/build.gradle` |
| `validation-processor` | Annotation processor: marks elements needing validation, remaps annotations, adds introspection indexes | `validation-processor/build.gradle` |
| `validation-bom` | Bill of materials for the modules | `validation-bom/build.gradle` |
| `test-suite`, `test-suite-groovy`, `test-suite-kotlin`, `test-suite-python` | Integration tests per JVM language (Java, Groovy, Kotlin, Python) | `settings.gradle` |
| `tests:jakarta-validation-tck` | Runs the Jakarta Validation TCK (TestNG + Arquillian container) against the Micronaut provider | `tests/jakarta-validation-tck/build.gradle` |
| `buildSrc` | Convention plugins `io.micronaut.build.internal.validation-*` | `buildSrc/src/main/groovy` |

`validation-processor` depends on `validation` (`implementation projects.micronautValidation`) because the compile-time validator reuses the runtime constraint validators. The runtime module's tests use the processor as an annotation processor.

## Key design decisions

- **Compile-time marking.** `ValidationVisitor` (a `TypeElementVisitor`, order 10) adds `io.micronaut.inject.validation.RequiresValidation` to fields, methods, constructors and their declaring classes when parameters/return types carry `jakarta.validation` constraints or `@Valid`. A private method requiring validation is a compile error (`ProcessingException`). See [Annotation processor](components/validation-processor.md).
- **Introspection instead of reflection.** `IntrospectedValidationIndexesVisitor` adds `@Introspected(indexed=...)` entries for `Constraint` and `Valid`, so `DefaultValidator` finds constrained properties via `BeanIntrospection`. See [Runtime validator](components/validation-runtime.md).
- **AOP for method validation.** `@Validated` is `@Around` advice bound to `ValidatingInterceptor` at `InterceptPhase.VALIDATE`. It adapts to either Micronaut's own `Validator` or any other `jakarta.validation.ValidatorFactory` bean.
- **Replaceable provider.** `DefaultValidatorFactory` is `@Requires(missingBeans = ValidatorFactory.class)`, so another provider can take over. Everything is disabled by `micronaut.validator.enabled=false` (package-level `@Requires` in `package-info.java`).
- **Compile-time validators via ServiceLoader.** `DefaultAnnotatedElementValidator` is registered in `META-INF/services/io.micronaut.inject.annotation.AnnotatedElementValidator` so Micronaut's compiler can validate annotation values; custom constraints must be listed in `META-INF/services/io.micronaut.validation.validator.constraints.ConstraintValidator` (`src/main/docs/guide/compileTimeValidation.adoc`).

## Directory map

| Path | Content |
|---|---|
| `validation/src/main/java/io/micronaut/validation` | `Validated`, `ValidatingInterceptor`, `ConstraintViolationExceptionUtil` |
| `.../validation/annotation` | Extra constraints `@InEnum`, `@NotInEnum`, `@InList`, `@NotInList`, `@UniqueElements`, `@URL`, `@ValidatedElement` |
| `.../validation/validator` | `Validator`, `DefaultValidator`, configuration, factory, `ReactiveValidator`, descriptors |
| `.../validator/constraints`, `extractors`, `messages`, `resolver` | Built-in constraint validators, value extractors, message interpolation, traversable resolver |
| `.../validation/exceptions` | `ConstraintExceptionHandler` |
| `validation-processor/src/main/java/io/micronaut/validation` | `visitor/`, `transformer/` |
| `src/main/docs/guide` | Asciidoc user guide |
