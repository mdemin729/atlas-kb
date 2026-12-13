---
title: Language-neutral model (sourcegen-model)
summary: The io.micronaut.sourcegen.model API — ObjectDef, ClassDef, TypeDef, ExpressionDef, StatementDef — that generators build and every backend renders.
order: 40
sources:
  - sourcegen-model/src/main/java/io/micronaut/sourcegen/model/ObjectDef.java
  - sourcegen-model/src/main/java/io/micronaut/sourcegen/model/TypeDef.java
  - sourcegen-model/src/main/java/io/micronaut/sourcegen/model/ClassTypeDef.java
  - sourcegen-model/src/main/java/io/micronaut/sourcegen/model/ExpressionDef.java
  - sourcegen-model/src/main/java/io/micronaut/sourcegen/model/StatementDef.java
  - sourcegen-model/src/main/java/io/micronaut/sourcegen/model/VariableDef.java
  - sourcegen-model/src/main/java/io/micronaut/sourcegen/model/GeneratedAnnotationUtils.java
  - sourcegen-model/build.gradle.kts
---

# Language-neutral model (sourcegen-model)

`sourcegen-model` (published as `io.micronaut.sourcegen:micronaut-sourcegen-model`) is the heart of the project: an immutable, builder-based description of Java/Kotlin types and the code inside their methods. A code generator builds a tree of `*Def` objects; a backend (JavaPoet, KotlinPoet, ASM or the JDK ClassFile API) turns that tree into source or bytecode. Nothing in the model knows which backend will be used, which is what makes a single generator work for Java, Kotlin (KAPT/KSP) and direct bytecode emission.

All public types are marked `@Experimental` (for example `sourcegen-model/src/main/java/io/micronaut/sourcegen/model/ObjectDef.java:31`).

## Dependencies

From `sourcegen-model/build.gradle.kts`:

| Dependency | Scope | Why |
|---|---|---|
| `sourcegen-annotations` | implementation | `GeneratedAnnotationUtils` references `@GeneratedSource` |
| `micronaut-core-processor` | compileOnly | factory methods such as `ClassTypeDef.of(ClassElement)` and `TypeDef.of(ClassElement)` accept Micronaut AST elements |

Because the processor is only `compileOnly`, users of the model must bring `micronaut-core-processor` themselves (the guide in `src/main/docs/guide/generators.adoc` says so explicitly).

## Type hierarchy

```mermaid
classDiagram
    class AbstractElement
    class ObjectDef
    class ClassDef
    class RecordDef
    class InterfaceDef
    class EnumDef
    class AnnotationObjectDef
    class MethodDef
    class FieldDef
    class PropertyDef
    class ParameterDef
    class AnnotationDef
    AbstractElement <|-- ObjectDef
    ObjectDef <|-- ClassDef
    ObjectDef <|-- RecordDef
    ObjectDef <|-- InterfaceDef
    ObjectDef <|-- EnumDef
    ObjectDef <|-- AnnotationObjectDef
    ObjectDef o-- MethodDef
    ObjectDef o-- PropertyDef
    ObjectDef o-- ObjectDef : innerTypes
    ClassDef o-- FieldDef
    MethodDef o-- ParameterDef
    AbstractElement o-- AnnotationDef
```

`ObjectDef` is a `sealed` abstract class permitting exactly `ClassDef`, `EnumDef`, `InterfaceDef`, `RecordDef` and `AnnotationObjectDef` (`ObjectDef.java:32`). Each subtype has a nested builder (`ClassDef.builder(name)`, `InterfaceDef.builder(name)`, …). Every backend switches over these five kinds; adding a sixth would require touching all of them.

Key `ObjectDef` operations:

| Method | Purpose |
|---|---|
| `getMethods()`, `getProperties()`, `getSuperinterfaces()`, `getInnerTypes()` | structural access used by backends |
| `withClassName(ClassName)` | copy with a new name (used when nesting/rebasing member types) |
| `markAsGenerated()` | copy annotated with `@GeneratedSource`, recursively for member types, never twice (`ObjectDef.java:99`, `GeneratedAnnotationUtils.java:40`) |
| `asTypeDef()` | a `ClassTypeDef.ClassDefType` that carries the full definition, not just the name |
| `getContextualType(TypeDef)` | resolves the `TypeDef.THIS` / `TypeDef.SUPER` placeholders against this definition |

## Types: `TypeDef` and `ClassTypeDef`

`TypeDef` (`TypeDef.java:44`) and `ClassTypeDef` (`ClassTypeDef.java:45`) are sealed interfaces of records:

| Variant | Meaning |
|---|---|
| `TypeDef.Primitive` | `int`, `boolean`, … (also `TypeDef.VOID`) |
| `TypeDef.Array` | array with component type and dimensions |
| `TypeDef.TypeVariable` | named type variable with bounds |
| `TypeDef.Wildcard` | `? extends` / `? super` |
| `TypeDef.AnnotatedTypeDef` | type-use annotations on a non-class type |
| `ClassTypeDef.JavaClass` | backed by a loaded `java.lang.Class` |
| `ClassTypeDef.ClassName` | name only (no member metadata) |
| `ClassTypeDef.ClassElementType` | backed by a Micronaut `ClassElement` from the current compilation |
| `ClassTypeDef.ClassDefType` | backed by another generated `ObjectDef` |
| `ClassTypeDef.Parameterized` | raw type plus type arguments |
| `ClassTypeDef.AnnotatedClassTypeDef` | type-use annotations on a class type |

### Why the variant matters

How a type is referenced changes what a bytecode backend can do. The ASM writer's Javadoc (`sourcegen-bytecode-writer/src/main/java/io/micronaut/sourcegen/bytecode/ByteCodeWriter.java:88-101`) warns that bridge methods are derived from supertype metadata: a generic supertype referenced by `ClassTypeDef.of(String)` carries none, so no bridges are generated and calls may fail with `AbstractMethodError` at runtime. Prefer `ClassTypeDef.of(ObjectDef)`, `ClassTypeDef.of(Class)` or `ClassTypeDef.of(ClassElement)`. `SuperBuilderAnnotationVisitor` follows this rule deliberately when referencing parent builders (comment at `sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/visitors/SuperBuilderAnnotationVisitor.java:87-89`).

## Code: expressions, statements and variables

Method bodies are trees of `ExpressionDef` and `StatementDef` records. Expressions have a type; statements do not.

| Family | Records (selection) | Source |
|---|---|---|
| `ExpressionDef` | `NewInstance`, `Cast`, `Constant`, `InvokeInstanceMethod`, `InvokeStaticMethod`, `ComparisonOperation`, `MathBinaryOperation`, `MathUnaryOperation`, `StringConcatenation`, `IsNull`, `IsNotNull`, `And`, `Or`, `IfElse`, `Switch`, `SwitchYieldCase`, `NewArrayOfSize`, `NewArrayInitialized`, `GetPropertyValue`, `InvokeGetClassMethod`, `InvokeHashCodeMethod`, `EqualsStructurally`, `EqualsReferentially`, `InstanceOf`, `ArrayElement`, `Lambda` | `ExpressionDef.java:1027-1770` |
| `StatementDef` | `Multi`, `Throw`, `Return`, `Assign`, `PutField`, `PutStaticField`, `DefineAndAssign`, `If`, `IfElse`, `Switch`, `While`, `Try`, `Synchronized`, `InvokeSuperConstructor` | `StatementDef.java:133-459` |
| `VariableDef` (also an expression) | `Local`, `MethodParameter`, `Field`, `StaticField`, `This`, `Super`, `ExceptionVar` | `VariableDef.java:33-334` |
| Method references | `StaticMethodReferenceExpression`, `InstanceMethodReferenceExpression`, `ConstructorMethodReferenceExpression` | separate files in the package |

The API is fluent: `ClassTypeDef.of(ArrayList.class).instantiate()`, `field.isNull().doIf(...)`, `expr.newLocal("name", var -> ...)`, `expr.returning()`, `cond.asExpressionSwitch(...)`. `MethodDef.builder(name).build((self, params) -> StatementDef)` supplies the `This` variable and parameter variables to a lambda that produces the body. `BuilderAnnotationVisitor` is the most complete real-world example of the style (`sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/visitors/BuilderAnnotationVisitor.java:278-304`).

Helper classes `JavaIdioms` (for example `JavaIdioms.concatStrings`) and `Invocations` / `MethodReferences` package common patterns.

## Non-obvious behaviour

- **Immutability and copies.** Builders produce immutable definitions; `markAsGenerated`, `withClassName` and the package-private `withAnnotations` return copies. Member types are renamed through `rebaseInnerTypes` (`ObjectDef.java:122`) using `Outer$Inner` binary names.
- **`THIS` / `SUPER` placeholders.** `getContextualType` throws for `SUPER` on an `InterfaceDef` and for either placeholder when no `ObjectDef` is available (`ObjectDef.java:147-182`).
- **The model has no output logic.** Rendering lives entirely in backends; see [Source generators](source-generators.md) and [Bytecode backends](bytecode-backends.md).
