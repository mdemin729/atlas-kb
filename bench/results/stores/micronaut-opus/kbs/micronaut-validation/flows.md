---
title: Runtime flows
summary: Sequence diagrams for the main scenarios - compile-time marking, an advised method call that fails parameter validation and returns HTTP 400, reactive return validation, and validating a bean on creation.
order: 70
sources:
  - validation-processor/src/main/java/io/micronaut/validation/visitor/ValidationVisitor.java
  - validation/src/main/java/io/micronaut/validation/ValidatingInterceptor.java
  - validation/src/main/java/io/micronaut/validation/validator/DefaultValidator.java
  - validation/src/main/java/io/micronaut/validation/exceptions/ConstraintExceptionHandler.java
---

# Runtime flows

## 1. Compile time: marking elements for validation

```mermaid
sequenceDiagram
    participant compiler as Micronaut compiler (inject-java or KSP)
    participant remap as ValidationAnnotationRemapper
    participant vv as ValidationVisitor
    participant iv as IntrospectedValidationIndexesVisitor
    participant aev as DefaultAnnotatedElementValidator
    compiler->>remap: remap each annotation
    remap-->>compiler: Constraint and Valid plus Inherited and validatedBy member
    compiler->>aev: validatedAnnotatedElement for constrained annotation members
    aev-->>compiler: violation messages fail compilation
    compiler->>vv: visitClass, visitMethod, visitField, visitConstructor
    vv-->>compiler: annotate RequiresValidation and ValidatedElement
    vv-->>compiler: ProcessingException if a private method needs validation
    compiler->>iv: visitClass for Introspected types
    iv-->>compiler: add indexed Constraint and Valid
    compiler->>compiler: write bean definitions and introspections
```

The remapper runs while annotation metadata is built, so the visitors already see the inherited constraints. Details are in [Validation processor](components/validation-processor.md) and [Constraints](components/constraints.md#compile-time-validation-of-annotation-values).

## 2. Advised controller method with an invalid argument

```mermaid
sequenceDiagram
    participant client as HTTP client
    participant server as Micronaut HTTP server
    participant proxy as Generated AOP proxy
    participant icpt as ValidatingInterceptor
    participant dv as DefaultValidator
    participant reg as ConstraintValidatorRegistry
    participant msg as DefaultMessageInterpolator
    participant handler as ConstraintExceptionHandler
    client->>server: POST with invalid body
    server->>proxy: invoke controller method
    proxy->>icpt: intercept at phase VALIDATE
    icpt->>dv: validateParameters with Validated groups
    dv->>reg: findConstraintValidator for constraint and type
    reg-->>dv: validator
    dv->>dv: isValid returns false
    dv->>msg: interpolate message template
    msg-->>dv: message
    dv-->>icpt: set of violations
    icpt-->>server: throw ConstraintViolationException
    server->>handler: handle request and exception
    handler-->>server: 400 Bad Request via ErrorResponseProcessor
    server-->>client: 400 with sorted path-prefixed messages
```

Walkthrough:

1. The interceptor validates parameters before `proceed()`, so the controller body never runs.
2. When validation passes, a synchronous method is invoked. Its return value is validated only if the return type carries constraints or `@Valid` (see [skipping return-value validation](components/method-validation-and-http.md#skipping-return-value-validation)).
3. The exception message joins `path: message` entries. The HTTP body lists them sorted.

## 3. Reactive return value

```mermaid
sequenceDiagram
    participant caller as Caller
    participant icpt as ValidatingInterceptor
    participant target as Target method
    participant dv as DefaultValidator
    caller->>icpt: call method returning Publisher of T
    icpt->>icpt: InterceptedMethod resultType is PUBLISHER
    icpt->>target: interceptResultAsPublisher
    target-->>icpt: publisher
    icpt->>dv: validatePublisher with return type and groups
    dv-->>icpt: Mono or Flux with flatMap validation, converted to declared type
    icpt-->>caller: wrapped publisher
    caller->>caller: subscribe
    alt item violates constraints
        dv-->>caller: onError ConstraintViolationException
    else item valid
        dv-->>caller: onNext item
    end
```

`CompletionStage` results follow the same pattern through `validateCompletionStage`. Validation happens when the value is emitted, not when the method returns.

## 4. Bean or configuration validated on creation

```mermaid
sequenceDiagram
    participant ctx as ApplicationContext
    participant dv as DefaultValidator (BeanDefinitionValidator)
    participant intro as BeanIntrospector
    ctx->>dv: validateBeanArgument for each constrained injection argument
    ctx->>dv: validateBean after instantiation
    dv->>intro: findIntrospection for bean type
    alt introspection found
        dv->>dv: validate introspection and bean
    else Intercepted ConfigurationReader proxy
        dv->>dv: invoke constrained Property methods and validate values
    else neither
        dv-->>ctx: BeanInstantiationException no introspection
    end
    alt violations
        dv-->>ctx: BeanInstantiationException listing path - message
    end
```

This is how `@ConfigurationProperties` validation fails application startup. Beans must be eagerly created, for example with `@Context`, for the failure to surface at boot.
