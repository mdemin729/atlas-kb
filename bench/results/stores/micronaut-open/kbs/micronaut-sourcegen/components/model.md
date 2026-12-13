---
title: Model (sourcegen-model)
summary: The language-neutral DSL of ObjectDef, TypeDef, ExpressionDef, StatementDef and builders that every SourceGen backend renders.
order: 20
sources:
  - sourcegen-model/src/main/java/io/micronaut/sourcegen/model/ObjectDef.java
  - sourcegen-model/src/main/java/io/micronaut/sourcegen/model/ClassDef.java
  - sourcegen-model/build.gradle.kts
  - .agents/skills/micronaut-sourcegen/SKILL.md
---

# Model (sourcegen-model)

Package `io.micronaut.sourcegen.model`. It describes what to generate without committing to a language.

## Elements

| Group | Types (files in `sourcegen-model/src/main/java/io/micronaut/sourcegen/model/`) |
|---|---|
| Object kinds | `ObjectDef` (base), `ClassDef`, `InterfaceDef`, `RecordDef`, `EnumDef`, `AnnotationObjectDef` |
| Members | `FieldDef`, `PropertyDef`, `MethodDef`, `ParameterDef`, `AnnotationDef` |
| Types | `TypeDef` (primitives, arrays, wildcards, type variables), `ClassTypeDef` (class names, parameterized), `ThisType`, `SuperType` |
| Expressions | `ExpressionDef` (constants, invocations, new instance/array, casts, switch/if-else, lambdas, math, string concat, `instanceof`), `VariableDef`, `LambdaDef`, method-reference classes |
| Statements | `StatementDef` (multi, return, define-and-assign, if, switch, try/catch, while, throw, synchronized, super-constructor call) |
| Helpers | `Invocations`, `MethodReferences`, `JavaIdioms`, `GeneratedAnnotationUtils` |

## How to use it

- Construct elements through builders and factories (`ClassDef.builder(name)`, `MethodDef.builder(...).build((aThis, params) -> ...)`, `TypeDef.of`, `ClassTypeDef.of(Class | ClassElement | ObjectDef | String)`, `ExpressionDef.constant`, `expr.returning()`), not by calling record constructors directly; the repository's own guidance (`.agents/skills/micronaut-sourcegen/SKILL.md`) forbids direct `new ...record(...)`.
- Reference generated members through their `FieldDef`/`MethodDef` instances (`aThis.field(fieldDef)`, `receiver.invoke(methodDef, ...)`).
- `ObjectDef.markAsGenerated()` adds the `@GeneratedSource` marker; `SourceGenerator.write` calls it by default.
- `ObjectDef.getInnerTypes()` supports nested types; backends traverse them (see [Bytecode backends](bytecode-backends.md)).

## Dependencies

`implementation(projects.sourcegenAnnotations)`; `compileOnly` Micronaut `core-processor` (for `ClassElement` etc.). No rendering code lives here.

Consumers: [Source backends](source-backends.md), [Bytecode backends](bytecode-backends.md), and [Annotation visitors](annotation-visitors.md).
