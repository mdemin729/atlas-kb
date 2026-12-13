---
title: Glossary
summary: Project-specific terms in micronaut-sourcegen such as ObjectDef, backend, SourceGenerator, visitor, wither and staged builder.
order: 60
sources:
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/SourceGenerators.java
  - .agents/skills/micronaut-sourcegen/SKILL.md
---

# Glossary

| Term | Meaning |
|---|---|
| `ObjectDef` | Base of the model for a generated type: `ClassDef`, `RecordDef`, `InterfaceDef`, `EnumDef`, `AnnotationObjectDef`. |
| Backend | A `SourceGenerator` implementation for one output form (JavaPoet, Groovy, KotlinPoet, ASM bytecode, JDK bytecode). |
| `SourceGenerator` | SPI discovered via `META-INF/services`; looked up with `SourceGenerators.findByLanguage`. |
| `TypeElementVisitor` | Micronaut compile-time hook (from `micronaut-core-processor`) in which generators run. |
| `VisitorContext.Language` | `JAVA`, `KOTLIN`, `GROOVY`; selects the backend. |
| Wither | Generated `withX` copy-methods (`@Wither`). |
| Staged builder | Builder with compile-time-ordered steps (`@StagedBuilder`). |
| Singular | `@Singular` on a collection property: builder gets add-one methods; singular names from `singulars.txt`. |
| `@GeneratedSource` | Class-retention marker added to generated types (since 2.2.4). |
| Postpone | Deferring generation to the next processing round via `PostponeToNextRoundException`. |
| TCK | Shared tests every backend must pass (`sourcegen-bytecode-writer-tck`, `test-suite-tck`). |
