---
title: Runtime and compile-time flows
summary: Sequence diagrams for how a constrained method call is validated at run time and how the processor marks classes at compile time.
order: 40
sources:
  - validation/src/main/java/io/micronaut/validation/ValidatingInterceptor.java
  - validation-processor/src/main/java/io/micronaut/validation/visitor/ValidationVisitor.java
  - validation/src/main/java/io/micronaut/validation/exceptions/ConstraintExceptionHandler.java
---

# Flows

## Compile time: marking

```mermaid
sequenceDiagram
    participant javac as Micronaut compiler
    participant rem as ValidationAnnotationRemapper
    participant vv as ValidationVisitor
    participant idx as IntrospectedValidationIndexesVisitor
    javac->>rem: remap jakarta.validation annotations
    rem-->>javac: add Inherited stereotype and validatedBy member
    javac->>idx: visitClass with Introspected
    idx-->>javac: add indexed Constraint and Valid
    javac->>vv: visitMethod, visitField, visitConstructor
    vv-->>javac: annotate RequiresValidation on element and class
```

A class annotated `RequiresValidation` gets `@Validated`-style AOP applied by Micronaut core (the `RequiresValidation` annotation lives in `micronaut-inject`; how it maps to `@Validated` advice is not shown in this repository).

## Run time: validated method call returning HTTP 400

```mermaid
sequenceDiagram
    participant client as HTTP client
    participant ctl as Controller proxy
    participant vi as ValidatingInterceptor
    participant val as DefaultValidator
    participant eh as ConstraintExceptionHandler
    client->>ctl: request
    ctl->>vi: intercept(context)
    vi->>val: validateParameters(target, method, values, groups)
    val-->>vi: set of ConstraintViolation
    alt violations not empty
        vi-->>ctl: throw ConstraintViolationException
        ctl->>eh: handle(request, exception)
        eh-->>client: 400 Bad Request with sorted messages
    else valid
        vi->>ctl: proceed, then validate return value if constrained
    end
```

For `Publisher` and `CompletionStage` return types the return value is validated lazily by `ReactiveValidator` as items/results are emitted.
