---
title: Python compiler (inject-python)
summary: The Pyronaut front end: PythonAnnotationProcessor parses Python with GraalPy inside javac and generates Java stubs, a GraalPy virtual file system and bean definitions; options and pipeline stages.
order: 61
sources:
  - inject-python
---

# Python compiler (`inject-python`)

`inject-python` (packages `io.micronaut.python.compiler`, `.processing`, `.imports`; experimental, since 5.2.0, binary compatibility checked after 5.2.0) is the Python front end of [compile-time processing](compile-time-processing.md). Unlike the Java, Kotlin and Groovy front ends it does not read Python through a compiler model: it runs Python analysis code *in GraalPy during javac*, builds Micronaut `ClassElement`s for the Python classes, writes Java stubs that carry their annotations, and writes the Python sources into a GraalPy virtual file system (VFS) that [`context-python`](python-integration.md) executes at runtime. It depends (`api`) on `core-processor`, `inject-java`, the sourcegen generators and GraalPy (`libs.managed.graalpy`, `graalpy.embedding`).

## Entry points

| Type | Role |
|---|---|
| `PythonAnnotationProcessor` | A javac `Processor` (registered in `META-INF/services/javax.annotation.processing.Processor`) extending `AbstractInjectAnnotationProcessor`; supports `io.micronaut.context.python.annotation.PythonApplication`. A class annotated with it names the Python source directories (`src`) or inline `code`. |
| `PyronautCompiler` | Builder-style driver that runs javac with the processor over generated Java sources: `buildClassLoader()` compiles in memory (`PyronautJavaCompiler`, `InMemoryJavaFileManager`, `JavaFileObjectClassLoader`) and `compile()` writes to `targetDir`; `main(sourceDir, destinationDir)` is a CLI form. Options such as type-check mode, static-compilation mode and the report directory are forwarded to the processor as `-A` options. |
| `PythonBytecodeCompiler` | Produces the GraalPy bytecode cache content (a `.pyc`-style header plus marshalled code) for a Python source, returned as a `Result`. |
| `PythonProcessingSession` | Owns one initialized GraalPy context across serialized compilations (not thread safe). It keeps the annotation-processor class loader for as long as the context lives, because the GraalPy context retains its host class loader; a new loader per compilation would make annotation types loaded by Python incompatible with the visitors. It releases static state of known processors after each compilation (the OpenAPI visitor), and discards everything when a processor failed. Used by [development mode](dev-mode.md) to recompile quickly. |
| `PythonAstParser` | Wraps the GraalPy context and the Python driver scripts; `cpusampler` system property `micronaut.python.cpusampler` profiles the Python side. |

The Python-side logic ships as resources under `GRAALPY-VFS/io.micronaut/micronaut-inject-python/src/`: `micronaut_transformer.py`, `micronaut_processor.py`, `micronaut_typecheck.py`, `micronaut_static.py`, `micronaut_lowering.py`, `micronaut_facades.py`. The build precompiles them to bytecode (`compileVfsPythonBytecode`, task type `PythonVfsBytecodeCompile`, replacing the raw sources in `processResources`).

## Pipeline for one `@PythonApplication`

`PythonAnnotationProcessor.processAnnotationTimed` runs these stages (each is a span in `CompilationProfiler`):

1. **Transform**: `applyASTTransforms` parses each source and rewrites it (decorators, Java imports, facades); transform results carry validation errors, decorators and Java class imports.
2. **Source visitors** (`PythonSourceVisitor`) and diagnostics (`PythonDiagnostics`).
3. **Parse the model** into a `PythonEnvironment` (`ClassDef`, `FunctionDef`, `ScriptDef`, ... in `processing.model`) when source directories are used; class and member elements are in `processing.element` (`PythonClassElement`, `PythonMethodElement`, `PythonScriptElement`, ...) with annotation metadata built by `PythonAnnotationMetadataBuilder`.
4. **Write the VFS** under `GRAALPY-VFS/micronaut-application/`: each source to `src/<path>`, or inline code as the launcher `src/__main__.py`. Members of a package are contributed through generated modules named `__micronaut_members_<hash>` and merged by the identical package initialiser, so a main and a test compilation (or application and library) that share one namespace at run time do not overwrite each other; the launcher executes those modules from the source directory instead of importing them.
5. **Type check** (`parser.typeCheck`, configurable through `TypeCheckMode`) before any stub is generated, and **plan static compilation** (`StaticCompilationMode`, `StaticCompilationPlan`, optional report): the `staticcompile` package (`StaticCompilationPlan`, `StaticCompilationDecision`, `StaticBodyGenerator`, `Ir`, `EventLoopSafety`) decides which Python functions get a statically compiled Java body; its internals were not read. The `@CompileStatic` and `@TypeChecked` annotations of `context-python` are the source-level switches.
6. **Compile bytecode caches** for the VFS Python files when `micronaut.python.bytecode` is true (or set by `setCompilePythonBytecode`), so that development mode and the build write the same resources.
7. **Manifests**: `__micronaut_java_imports_<hash>` records the Java packages, types and annotations the Python imports, which the runtime serves as modules without generated files; facade modules, Java instance members (`PythonJavaInstanceMembersCollector`), functional-interface providers (`PythonFunctionalInterfaceProviderGenerator`) and the `fileslist.txt` of the VFS.
8. **Run `TypeElementVisitor`s** over the Python classes through `PythonTypeElementVisitorProcessor`: aggregating visitors over every class element, isolating visitors over the affected class elements. The visitors registered by this module are `PythonStubGenerator` and `TargetTypeMappingGenerator`.
9. **Bean definitions**: `PythonBeanDefinitionProcessor` loops over class and script elements and calls `BeanDefinitionCreatorFactory.produce` (the same decision table as for Java), skipping `@Generated` and `@Vetoed` classes, writing `OutputObjectDef`s through the Python visitor context. Duplicates are suppressed by name.

`PythonStubGenerator` (a very large class) emits the Java types: stubs for Python classes, scripts, enums, interfaces and annotations, plus pooled-context stubs (`PythonPooledStubGenerator`). The stubs let Java code and the Micronaut annotation processors see Python classes as ordinary beans, and carry runtime annotations such as `@PythonClass`/`@PythonModule` that `TypeElementVisitorProcessor` recognises to avoid visiting the generated class twice (see [compile-time processing](compile-time-processing.md)).

## Options

| Option | Meaning |
|---|---|
| `micronaut.python.source.root` | Directory against which relative `@PythonApplication(src = ...)` resolve (default: the working directory) |
| `micronaut.python.bytecode` | Whether every generated Python resource gets a GraalPy bytecode cache |
| `PythonClassExclusions.OPTION`, `PythonPooledStubGenerator.IGNORE_OPTION` | Class exclusions; singleton dependencies of pooled types not to warn about (the same list as `micronaut.python.pool.ignoreDependencies` in the runtime configuration) |
| `PythonReflectionGate.OPTION`, `.WARNINGS_OPTION` | Which generated Java types carry the runtime annotations of their Python class |
| type-check and static-compilation options | Set through `PyronautCompiler` builder (`TypeCheckMode.OPTION`, `StaticCompilationMode.OPTION`, `REPORT_OPTION`) |

`PythonReflectionGate` explains the reflection policy: runtime annotations of third-party annotation types (JPA, JAXB, Jackson, ...) are copied onto the generated Java class only when it asks for them: `@AllowsReflection` on the Python class or member, a meta-annotated annotation type, or the pattern list of the property `PythonReflectionGate.PROPERTY` (the property of `io.micronaut.reflection.ReflectionIntrospectionPolicy`; comma-separated class names, `*` wildcard, matched against the whole name; read from the visitor context options as a camel-case annotation processor option, or as a system property of the compiler JVM). JUnit and Micronaut test annotations that are read from the generated class are always copied.

## Incrementality

`PythonIncrementalMode` and `IncrementalCompilation` (with `IncrementalProcessorTracker`, `JavaCompilationTracker`) let a recompilation re-process only affected sources (`incrementalSources`, `isAffectedSource`); shared outputs (members modules, manifests, aggregating visitors) are rewritten only when the processor handles shared outputs. The `dev` module has a `PythonSourceCompiler` and `PythonCompilation` for the same job (see [Development mode](dev-mode.md)).

## Imports

`io.micronaut.python.imports` maps Python imports to Java types: `PythonImportMappings` (service-loaded `PythonImportMapper`s), `PythonModuleMapping`, `ClassIndex`, `ResolvedModule`. The runtime strips a leading `io.` from Java package names when it derives module names, so `io.swagger.v3.oas.annotations` is imported as `swagger.v3.oas.annotations`; compile-time lookups try the prefixed form as well (`PythonAstParser.JAVA_IO_PACKAGE_PREFIX`).

## Not examined

The Python driver scripts, `StaticBodyGenerator`, `PythonStubGenerator` internals and the incremental cache layout were not read in detail.
