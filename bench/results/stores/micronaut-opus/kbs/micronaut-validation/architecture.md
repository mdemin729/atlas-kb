---
title: Architecture
summary: C4-style view of micronaut-validation - the runtime validator, the compile-time processor, how they split work between build and run time, and how directories map to modules.
order: 10
sources:
  - settings.gradle
  - validation/build.gradle
  - validation-processor/build.gradle
  - validation-bom/build.gradle
  - validation/src/main/java/io/micronaut/validation/validator/DefaultValidator.java
  - validation/src/main/java/io/micronaut/validation/ValidatingInterceptor.java
  - validation-processor/src/main/java/io/micronaut/validation/visitor/ValidationVisitor.java
  - src/main/docs/guide/quickStart.adoc
---

# Architecture

## What the system is

`micronaut-validation` is a Micronaut framework module. It implements the Jakarta Bean Validation API (`jakarta.validation:jakarta.validation-api`, version from `gradle/libs.versions.toml`) without runtime reflection. The work is split in two:

- **At compile time**, the annotation processor module (`validation-processor`) inspects user source code. It marks the classes, methods, fields and type arguments that need validation and stores the constraint metadata in Micronaut's generated annotation metadata.
- **At run time**, the `validation` module reads that metadata through `BeanIntrospection` and `ExecutableMethod` and checks the values against it.

The project's docs state the motivation (`src/main/docs/guide/quickStart.adoc`): validation without reflection or runtime proxies, a smaller footprint than Hibernate Validator, faster startup, GraalVM native compatibility without extra configuration, and reactive validation. The same docs say the module is **not fully compliant** with the Bean Validation spec. The constraint metadata API and XML configuration are unsupported. Users who need full compliance swap in `micronaut-hibernate-validator`.

## Context view

```mermaid
flowchart LR
    dev["Application developer"]
    subgraph build["Application build"]
        javac["Java / Groovy / Kotlin KSP compiler<br/>with micronaut-inject processors"]
        proc["micronaut-validation-processor"]
    end
    subgraph runtime["Application runtime (Micronaut ApplicationContext)"]
        val["micronaut-validation"]
        core["micronaut-inject / micronaut-aop<br/>(bean context, AOP, introspection)"]
        http["micronaut-http-server<br/>(optional)"]
    end
    api["jakarta.validation-api"]
    reactor["micronaut-reactor / Reactor"]

    dev -->|"annotates code with jakarta.validation constraints"| javac
    javac -->|"loads visitors and remapper via ServiceLoader"| proc
    javac -->|"emits annotation metadata and introspections"| core
    val -->|"implements"| api
    val -->|"BeanIntrospection, ExecutableMethod, interceptors"| core
    val -->|"Mono / Flux for publisher validation"| reactor
    val -->|"ExceptionHandler for ConstraintViolationException"| http
```

The module has no network, database or messaging dependencies. All of its counterparts are other Micronaut libraries in the same JVM. See [Interfaces](interfaces.md) for the exact artifact names.

## Container / module view

`settings.gradle` defines the Gradle projects. Only three of them are published.

| Gradle project | Published artifact | Role |
|---|---|---|
| `validation` | `io.micronaut.validation:micronaut-validation` | Runtime validator, AOP interceptor, built-in constraint validators, value extractors, message interpolation, HTTP exception handler |
| `validation-processor` | `io.micronaut.validation:micronaut-validation-processor` | Compile-time `TypeElementVisitor`s and `AnnotationRemapper` that prepare metadata |
| `validation-bom` | `io.micronaut.validation:micronaut-validation-bom` | Bill of materials aligning the versions above |
| `test-suite`, `test-suite-groovy`, `test-suite-kotlin`, `test-suite-python` | none | Integration tests per JVM language front end |
| `tests:jakarta-validation-tck` | none | Runs the Jakarta Bean Validation TCK (`jakarta.validation:beanvalidation-tck-tests`) against this implementation |

```mermaid
flowchart TD
    subgraph processorMod["validation-processor"]
        vv["ValidationVisitor"]
        ivv["IntrospectedValidationIndexesVisitor"]
        rm["ValidationAnnotationRemapper"]
    end
    subgraph validationMod["validation"]
        icpt["ValidatingInterceptor<br/>(@Validated, phase VALIDATE)"]
        dv["DefaultValidator"]
        cfg["DefaultValidatorConfiguration<br/>(micronaut.validator)"]
        reg["DefaultConstraintValidators<br/>(ConstraintValidatorRegistry)"]
        fac["DefaultInternalConstraintValidatorFactory"]
        ext["DefaultValueExtractors"]
        msg["DefaultMessageInterpolator"]
        trav["CompositeTraversableResolver"]
        exh["ConstraintExceptionHandler"]
        aev["DefaultAnnotatedElementValidator"]
    end
    vv -->|"depends on (implementation)"| dv
    icpt --> dv
    dv --> cfg
    cfg --> reg
    cfg --> fac
    cfg --> ext
    cfg --> msg
    cfg --> trav
    aev -->|"extends"| dv
```

`validation-processor` has an `implementation` dependency on `validation` (`validation-processor/build.gradle`). It needs constants such as `ValidationAnnotationUtil.CONSTRAINT_VALIDATED_BY`. Also, `validation` ships the service-loaded `DefaultAnnotatedElementValidator`, which the Micronaut compiler uses to check annotation values during compilation.

## Key design decisions

### Compile-time metadata instead of reflection

`DefaultValidator` never scans classes reflectively. It looks up a `BeanIntrospection` through `BeanIntrospector` (`DefaultValidator.java:798-837`). If none exists it throws `ValidationException("... Please annotate with @Introspected")`. This is why the processor must be on the annotation processor path. `IntrospectedValidationIndexesVisitor` adds `@Introspected(indexed = {Constraint, Valid})` so that introspections index constrained properties. `ValidationVisitor` also marks `@GroupSequence` interfaces `@Introspected`, because group sequences are read through introspections at run time.

### Constraints become inherited stereotypes

`ValidationAnnotationRemapper` rewrites every annotation that carries the `@Constraint` stereotype, and `@Valid` itself, so that they also carry `@Inherited`. It copies `@Constraint(validatedBy=...)` into a member named by `ValidationAnnotationUtil.CONSTRAINT_VALIDATED_BY`. As a result, constraints declared on interfaces and superclasses show up on implementations. `ValidationVisitor.inheritAnnotationsForMethod` also copies parameter and type-argument constraints from overridden methods.

### One validator class, many roles

`DefaultValidator` implements `Validator` (extends `jakarta.validation.Validator`), `ExecutableMethodValidator`, `ReactiveValidator`, `AnnotatedElementValidator` and `BeanDefinitionValidator` (`DefaultValidator.java:108-109`). The last interface lets the Micronaut bean context validate injected arguments and `@ConfigurationProperties` beans as they are created. See [Method validation and HTTP integration](components/method-validation-and-http.md).

### Pluggable through the bean context

Every collaborator is a bean, injected into `DefaultValidatorConfiguration` (`@ConfigurationProperties("micronaut.validator")`):

- constraint validator registry
- value extractor registry
- clock provider
- traversable resolver
- message interpolator
- constraint validator factory

Every getter has a fallback that builds a plain default. That way `Validator.getInstance()` works without an application context (`Validator.java:175`). Users add constraint validators and value extractors by declaring beans.

### The whole module can be turned off

Every main package has a `package-info.java` with `@Requires(property = "micronaut.validator.enabled", value = "true", defaultValue = "true")`. Setting the property to `false` removes all of the module's beans.

### Caching sized to avoid leaks

`DefaultValidator` caches constraint descriptors per `AnnotationMetadata` (a `CopyOnWriteMap` capped at 65536 entries) and group sequences per introspection (capped at 16K). `DefaultConstraintValidators` caches validator lookups (16K). The code comments explain why `CopyOnWriteMap` is used: it evicts when full, unlike `ConcurrentHashMap` (`DefaultValidator.java:131-135`).

## Directory layout

| Path | Contents |
|---|---|
| `validation/src/main/java/io/micronaut/validation/` | `Validated`, `ValidatingInterceptor`, `ConstraintViolationExceptionUtil` |
| `.../validation/annotation/` | Extra constraints (`InList`, `NotInList`, `InEnum`, `NotInEnum`, `URL`, `UniqueElements`) and internal `ValidatedElement` |
| `.../validation/validator/` | `Validator`, `DefaultValidator`, configuration, factory, context, `ValidationPath`, descriptors |
| `.../validation/validator/constraints/` | `ConstraintValidator` SPI, registry, factory, built-in validators |
| `.../validation/validator/extractors/` | Value extractors for `Optional*`, `Iterable`, `Map` |
| `.../validation/validator/messages/` | `DefaultMessages`, `DefaultMessageInterpolator`, locale resolvers |
| `.../validation/validator/resolver/` | `CompositeTraversableResolver` |
| `.../validation/exceptions/` | `ConstraintExceptionHandler` (HTTP 400 mapping) |
| `validation/src/jmh/` | JMH benchmarks (`me.champeau.jmh` plugin in `validation/build.gradle`) |
| `validation-processor/src/main/java/io/micronaut/validation/{visitor,transformer}/` | Compile-time visitors and remapper |
| `src/main/docs/guide/` | User guide (AsciiDoc) |
| `buildSrc/` | Convention plugins `io.micronaut.build.internal.validation-*` |
| `tests/jakarta-validation-tck/` | TCK harness (Arquillian container, `TckValidationProvider`) |

Component detail lives in:
- [Validator runtime](components/validator-runtime.md)
- [Constraints and constraint validators](components/constraints.md)
- [Validation processor](components/validation-processor.md)
- [Method validation and HTTP integration](components/method-validation-and-http.md)
