---
title: Micronaut Validation
summary: Reflection-free Jakarta Bean Validation implementation for Micronaut, with a compile-time processor, an AOP method-validation interceptor and an HTTP 400 exception handler.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
  - src/main/docs/guide/quickStart.adoc
---

# Micronaut Validation

`micronaut-validation` is the Micronaut framework's own implementation of the Jakarta Bean Validation API (`jakarta.validation`). Applications annotate beans, `@Introspected` classes, method parameters, return values and `@ConfigurationProperties` with constraints such as `@NotBlank`, `@Size` or `@Valid`. The module enforces them in three places:

- programmatically through an injectable `Validator`
- automatically on advised method calls through `ValidatingInterceptor`
- during bean creation through `BeanDefinitionValidator`

In HTTP servers, violations turn into `400 Bad Request` responses.

The design moves the expensive work to compile time. The `micronaut-validation-processor` annotation processor (Java, Groovy, Kotlin KSP and Python front ends) marks what needs validation and preserves constraint metadata. At run time the validator works from generated annotation metadata and bean introspections only, with no reflection or runtime proxies. The project's docs say this suits GraalVM native images and gives faster startup than Hibernate Validator. The same docs say the module is not fully spec compliant: there is no constraint metadata API and no XML configuration. Users who need full compliance use `micronaut-hibernate-validator` instead.

Main technologies:

- Java (a JDK 25 GraalVM toolchain in CI)
- Gradle with Micronaut's internal build plugins
- Micronaut core `5.2.x` (inject, AOP, introspection)
- Jakarta Validation API `3.1.1`
- Project Reactor for reactive validation
- Spock and JUnit 5 for tests, plus the Jakarta Bean Validation TCK

This checkout is version `5.2.1`, group `io.micronaut.validation`.

## Context

```mermaid
flowchart LR
    app["Micronaut application code<br/>(constraints on beans, methods, config)"]
    subgraph thisRepo["micronaut-validation repository"]
        proc["micronaut-validation-processor<br/>(compile time)"]
        val["micronaut-validation<br/>(run time)"]
        bom["micronaut-validation-bom"]
    end
    compiler["Micronaut compiler<br/>(inject-java / KSP / Groovy / Python)"]
    core["micronaut-inject + micronaut-aop"]
    http["micronaut-http-server (optional)"]
    api["jakarta.validation-api"]
    reactor["micronaut-reactor"]

    app -->|"compiled by"| compiler
    compiler -->|"loads visitors"| proc
    app -->|"injects Validator, uses @Validated"| val
    val -->|"implements"| api
    val --> core
    val --> reactor
    val -->|"400 via ExceptionHandler"| http
```

## Pages

- [Architecture](architecture.md): C4-style view of micronaut-validation. Covers the runtime validator, the compile-time processor, how they split work between build and run time, and how directories map to modules.
- [Interfaces](interfaces.md): what micronaut-validation publishes (Maven artifacts, public Java APIs, service-loader extensions, config keys, the HTTP 400 handler) and what it consumes (Micronaut core, Jakarta Validation API, Reactor).
- [Validator runtime](components/validator-runtime.md): how `DefaultValidator` walks beans, properties, containers and cascades. Also covers its configuration beans, group sequences, traversable resolver, value extractors, message interpolation and caches.
- [Constraints and constraint validators](components/constraints.md): built-in and Micronaut-specific constraints, the `ConstraintValidator` SPI, and how validators are registered and looked up (registry vs. `validatedBy` factory). Also covers compile-time validation of annotation values.
- [Validation processor](components/validation-processor.md): the compile-time module. Covers `ValidationVisitor`, `IntrospectedValidationIndexesVisitor` and `ValidationAnnotationRemapper`, the metadata they add, and the compile errors they raise.
- [Method validation and HTTP integration](components/method-validation-and-http.md): how `ValidatingInterceptor` and `@Validated` validate parameters, return values, publishers and CompletionStages; how beans and configuration are validated on creation; and how violations become HTTP 400 responses.
- [Runtime flows](flows.md): sequence diagrams for compile-time marking, a failed parameter validation returning HTTP 400, reactive return validation, and bean validation on creation.
- [Development, testing and release](development.md): Gradle modules, test suites per language, the Jakarta Validation TCK, JMH benchmarks, CI workflows and the release process.
- [Glossary](glossary.md): Micronaut and Bean Validation terms used in this codebase.
