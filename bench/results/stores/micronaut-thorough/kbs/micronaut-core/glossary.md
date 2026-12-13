---
title: Glossary
summary: Project-specific terms in micronaut-core such as bean definition, introspection, TCK, noReflection, Pyronaut and BOM.
order: 90
sources:
  - README.md
  - inject/build.gradle.kts
  - context-python/build.gradle.kts
  - core-bom/build.gradle.kts
---

# Glossary

| Term | Meaning |
|---|---|
| Bean definition | Compile-time generated class describing how to construct and inject a bean; loaded by `DefaultBeanContext`. |
| `ApplicationContext` / `BeanContext` | Runtime container created from generated definitions and an `Environment`. |
| `Environment` | Property sources, active environment names and placeholder resolution (`io.micronaut.context.env`). |
| Introspection | Reflection-free access to bean properties generated at compile time (`io.micronaut.core.beans`). |
| Executable method | Method metadata generated so it can be invoked without reflection (`AbstractExecutableMethod`). |
| `TypeElementVisitor` | Compile-time extension point run over source types by the processors in `core-processor`. |
| AOP advice / interceptor | `MethodInterceptor` applied through generated subclasses, not runtime proxies. |
| `@Internal`, `@Experimental` | Markers excluding code from the semver public API (`io.micronaut.core.annotation`). |
| `noReflection` | Gradle extension in module builds listing classes allowed to use specific reflection categories. |
| TCK | Technology Compatibility Kit: shared tests (`http-server-tck`, `http-client-tck`) run against each implementation. |
| BOM | `core-bom`, the Bill of Materials that aligns module and library versions. |
| Endpoint | Management feature declared with `@Endpoint` and exposed over HTTP (`management`). |
| GraalPy / Pyronaut | Python-on-JVM runtime used by `context-python`; `pyronautBytecodeCompiler` is the Gradle configuration compiling Python to bytecode. The name "Pyronaut" is only seen in that build configuration; its broader meaning is not determined. |
| Sourcegen | `micronaut-sourcegen`, an external library used for bytecode writing in `core-processor`. |
