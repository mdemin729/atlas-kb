---
title: Glossary
summary: Definitions of Micronaut-specific terms used across this codebase — bean definition reference, $Exec, introspection, introduction advice, proxy target, ExecutionFlow, generation, Pyronaut, TCK and more.
order: 110
sources:
  - inject/AGENTS.md
  - core-processor/AGENTS.md
  - src/main/docs/guide/devMode.adoc
  - context-python/src/main/java/io/micronaut/context/python/PythonPool.java
  - http/src/main/java/io/micronaut/http/annotation/SameOrigin.java
---

# Glossary

| Term | Meaning |
|---|---|
| **Bean definition** (`BeanDefinition`) | Generated description of one bean: type, scope, constructor, injection points, executable methods, lifecycle hooks. Implemented by bytecode that `BeanDefinitionWriter` emits |
| **Bean definition reference** (`BeanDefinitionReference`) | Lightweight handle to a definition. The context checks conditions and qualifiers on it **before** loading the full definition or the user class. Listed in `META-INF/micronaut/` |
| **`$Definition` / `$Exec` / `$Introspection`** | Suffixes of generated classes: the bean definition, its executable-methods dispatcher, and a bean introspection |
| **Executable method** (`ExecutableMethod`) | Reflection-free invoker for a method. Created for `@Executable`, AOP, event listeners and routes |
| **Bean introspection** (`BeanIntrospection`, `@Introspected`) | Generated, reflection-free metadata for a class's properties, constructors and methods. Used for JSON binding, validation and configuration |
| **Annotation metadata** | Compile-time model of annotations and stereotypes (`AnnotationMetadata`, `DefaultAnnotationMetadata`). It is read at run time without `java.lang.reflect` |
| **Stereotype** | An annotation that is meta-annotated with another annotation. For example `@Controller` is a `@Bean` stereotype, and `@Endpoint` carries `@SameOrigin` |
| **Qualifier** | Rule that narrows bean candidates: by name, annotation, type argument, primary, `@EachBean` origin or interceptor binding (`io.micronaut.inject.qualifiers.Qualifiers`) |
| **`@EachProperty` / `@EachBean`** | Iterable beans: one delegate per configuration key or per origin bean, created at run time as a `BeanDefinitionDelegate` |
| **`ConfigurationPath`** | Stack of configuration-reader segments used to resolve properties of iterable configuration beans |
| **Around advice** | AOP that decorates an existing implementation (`@Around`, `MethodInterceptor`) |
| **Introduction advice** | AOP that supplies the implementation of abstract or interface methods (`@Introduction`), for example `@Client` interfaces and configuration interfaces |
| **Adapter** (`@Adapter`) | Introduction proxy that implements a SAM interface by delegating to a bean method. `AdapterIntroduction` is synthesised at run time |
| **Proxy target** | AOP mode in which the proxy and the target are separate beans (`@Around(proxyTarget = true)`, forced for factory products). Variants are lazy and hot-swap |
| **Interceptor binding** | Normalised internal `@InterceptorBinding(kind=...)` metadata. It links advice annotations to interceptor beans |
| **Evaluated expression** | `#{...}` expression in an annotation value, compiled into its own class (`EvaluatedExpressionWriter`) |
| **sourcegen** | `io.micronaut.sourcegen`, the model (`ClassDef`, `MethodDef`, ...) that writers build before ASM emits bytecode. It is an external Micronaut project |
| **`ExecutionFlow`** | `io.micronaut.core.execution` abstraction for possibly-asynchronous results. `tryCompleteValue()` allows a synchronous fast path |
| **`PropagatedContext`** | Context (MDC, tracing, request) carried across threads and reactive operators (`context-propagation`) |
| **Pre-matching filter** | Server filter that runs before route matching. Route filters run after a match |
| **Loopback host check** | 5.3.0 server check: on a loopback-bound listener, a non-local `Host` gets 421 (`LoopbackHostCheck`) |
| **`@SameOrigin`** | 5.3.0 route marker: a request whose `Origin` is neither the request's own host and port nor CORS-allowed gets 403 |
| **Endpoint** | Management bean annotated `@Endpoint(id)`, exposed at `endpoints.all.path` + id. *Sensitive* endpoints get 401 without a security handler |
| **Training run** | A run that starts the application to warm caches and then stops it (`Micronaut.announceTrainingRun`, `TrainingWarmup`) |
| **TCK** | Test compatibility kit. `http-tck`, `http-server-tck` and `http-client-tck` are published so that other implementations run the same tests |
| **BOM** | `micronaut-core-bom`, the Maven bill of materials. `managed-*` versions in `gradle/libs.versions.toml` end up in it |
| **NoReflection** | Error Prone check that bans reflection in main sources, except for classes allow-listed in `noReflection { allowIn(...) }` |
| **Pyronaut** | Name of the Micronaut-for-Python compiler and tooling (`PyronautCompiler`, `pyronaut dev`) |
| **GraalPy** | GraalVM's Python implementation, embedded through `org.graalvm.python:python-embedding` |
| **Primary context / pooled context** | Python runtime: the primary GraalPy context is created at startup. Pooled contexts are borrowed by generated bridges (`PythonPool`) |
| **Static compilation (Python)** | 5.3.0 option that compiles eligible Python function bodies to Java bytecode (`@CompileStatic`, `processing.staticcompile`) |
| **Generation** | In dev mode, one class-loader instance of the reloadable tier. A restart creates a new generation; a native image has a budget of 50 |
| **Reloadable tier** | Project classes and resources that dev mode reloads. The framework and libraries stay on the launch classpath |
| **`BeanRetentionPolicy`** | Dev-mode policy for singletons that survive a restart, such as a `DataSource` |
| **Manifest (dev)** | Properties file (`micronaut.dev.*`) that the build writes to tell `MicronautDevMain` about classes, sources and classpaths |
