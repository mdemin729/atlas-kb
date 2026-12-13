---
title: micronaut-validation overview
summary: Micronaut module implementing Jakarta Bean Validation with compile-time processing and AOP, without reflection or Hibernate Validator.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
---

# micronaut-validation

`micronaut-validation` (version 5.2.1, group `io.micronaut.validation`) provides Jakarta Bean Validation for Micronaut applications. A runtime module supplies the `Validator`, built-in and extra constraints, method validation via `@Validated` AOP, and an HTTP 400 handler. A companion annotation processor marks constrained elements at compile time so validation uses bean introspection instead of reflection.

It is a library, not a service: there are no endpoints or datastores. It is built with Gradle and tested in Java, Groovy, Kotlin and Python suites plus the Jakarta Validation TCK.

Technologies: Java, Micronaut (inject, AOP, introspection), `jakarta.validation-api` 3.1.1, Reactor, Gradle, GraalVM CI.

```mermaid
flowchart LR
    app["Micronaut app"] --> rt["validation (runtime)"]
    app -->|"annotationProcessor"| proc["validation-processor"]
    proc --> rt
    rt --> core["micronaut-core"]
    rt --> jv["jakarta.validation-api"]
```

## Pages

- [Architecture](architecture.md): modules, dependencies, design decisions, directory map.
- [Runtime validator](components/validation-runtime.md): Validator, interceptor, constraints, configuration, HTTP handler.
- [Annotation processor](components/validation-processor.md): visitors and remapper that mark elements at compile time.
- [Flows](flows.md): compile-time marking and validated-call-to-400 sequences.
- [Development](development.md): build, tests, TCK, CI and release.
- [Interfaces](interfaces.md): published artifacts and consumed libraries.
