---
title: Python support (inject-python, context-python, context-python-netty)
summary: Experimental Micronaut-for-Python ("Pyronaut") — how Python sources are parsed into Micronaut AST, compiled to Java stubs and bean definitions, and executed in pooled GraalPy contexts with asyncio on Netty.
order: 80
sources:
  - inject-python/build.gradle.kts
  - inject-python/src/main/java/io/micronaut/python/compiler/PyronautCompiler.java
  - inject-python/src/main/java/io/micronaut/python/processing/PythonAnnotationProcessor.java
  - context-python/build.gradle.kts
  - context-python/src/main/java/io/micronaut/context/python/package-info.java
  - context-python/src/main/java/io/micronaut/context/python/PythonPool.java
  - context-python/src/main/java/io/micronaut/context/python/PythonContextRuntime.java
  - context-python/src/main/java/io/micronaut/context/python/PythonPoolEndpoint.java
  - context-python-netty/src/main/java/io/micronaut/context/python/netty
  - src/main/docs/guide/toc.yml
---

# Python support (inject-python, context-python, context-python-netty)

Since 5.2.0, Micronaut can treat **Python as a source language**. Python classes, decorators-as-annotations and type hints feed the same compile-time bean model as Java. At run time the Python code executes in an embedded **GraalPy** engine. All of this is `@Experimental`. The build tooling and docs refer to the compiler as *Pyronaut* (`PyronautCompiler`, `pyronaut dev`). The guide covers it under "Micronaut for Python" (`src/main/docs/guide/toc.yml`, `languageSupport.python`): decorators, type ordering, Java imports, interfaces, AOP proxies, extending Java classes, type checking, static compilation and async/await.

## Modules

| Module | Role | Key types |
|---|---|---|
| `inject-python` | Compile time: parses Python, builds `ClassElement`s, generates Java stubs and bean definitions, compiles Python bytecode | `PyronautCompiler`, `PyronautJavaCompiler`, `PythonAnnotationProcessor`, `PythonAstParser`, `PythonStubGenerator`, `PythonBeanDefinitionProcessor`, `PythonClassElement`, `PythonImportMappings`, `staticcompile.*`, `typecheck.*` |
| `context-python` | Run time: GraalPy engine and contexts, context pool, value conversion, Java↔Python bridges, AOP proxies for Python classes, `pythonpool` endpoint | `GraalPyEngineFactory`, `GraalPyContextFactory`, `PythonApplicationRuntime`, `PythonContextRuntime`, `PythonPool`, `PythonContextExecutor`, `PythonConversion`, `aop.PythonProxyCreator` |
| `context-python-netty` | Drives Python `asyncio` on Netty event loops | `NettyPythonEventLoop`, `NettyPythonEventLoopProvider`, `NettyPythonEventLoopServerCustomizer` |
| `test-suite-python`, `test-suite-python-corpus`, `test-suite-dev-python`, `inject-python-test` | Python test suites; run by the separate `python.yml` CI workflow | |

Both main modules depend on `org.graalvm.python:python-embedding` (managed version `25.6.5.1`, `gradle/libs.versions.toml`). They enable japicmp only after 5.2.0 (`binaryCompatibility { enabledAfter("5.2.0") }`).

## Compile time

```mermaid
flowchart LR
  py["Python sources<br/>(src paths or inline code)"]
  ann["@PythonApplication(src, code)<br/>on a Java type"]
  proc["PythonAnnotationProcessor"]
  ast["PythonAstParser (in GraalPy)<br/>model.ClassDef / FunctionDef"]
  elems["PythonClassElement, PythonMethodElement, ..."]
  stubs["PythonStubGenerator<br/>Java stub classes"]
  bd["core-processor writers<br/>bean definitions, proxies"]
  javac["PyronautJavaCompiler<br/>one javac run with Java sources"]
  out["classes + Python bytecode in<br/>META-INF/GRAALPY-VFS"]

  py --> proc
  ann --> proc
  proc --> ast --> elems
  elems --> stubs --> javac
  elems --> bd --> javac
  javac --> out
```

- **Entry.** `@PythonApplication` (`context-python/.../annotation/PythonApplication.java`) marks a Java type and names inline `code` or `src` directories. `PythonAnnotationProcessor` reacts to it (`inject-python/.../processing/PythonAnnotationProcessor.java:92-105`). It also advertises its visitors' `-A` options so that build tools can find them.
- **Standalone compiler.** `PyronautCompiler` (`inject-python/.../compiler/PyronautCompiler.java:55-67`) runs the whole pipeline without a build tool. It either compiles to memory and returns a `ClassLoader` (`buildClassLoader()`), or writes to disk (`compile()`). It supports incremental compilation (`PythonIncrementalMode`), profiling reports and diagnostics callbacks. When no package name is given, it uses `pyronaut_application`.
- **Elements.** `processing.element.*` implements the Micronaut AST for Python: classes, enums, methods, properties and parameters with generics. This lets `core-processor` writers produce normal bean definitions (see [Annotation processing](annotation-processing.md)).
- **Imports of Java types** are resolved by `imports.PythonImportMappings` / `ClassIndex`.
- **Type checking** (`processing.typecheck`, `@TypeChecked`) and **static compilation** (`processing.staticcompile`, `@CompileStatic`, since 5.3.0) are optional. Static compilation turns eligible Python function bodies into Java bytecode. Methods whose static bodies never enter Python are marked `@EventLoopSafe`. A `StaticCompilationReport` explains why each candidate function was or was not compiled.
- **Bytecode.** Python sources are pre-compiled into the GraalPy virtual filesystem by the build task `compileVfsPythonBytecode` (`PythonVfsBytecodeCompile`, in both `inject-python/build.gradle.kts` and `context-python/build.gradle.kts`).

## Run time

| Concern | How it works |
|---|---|
| Enablement | The package is a `@Configuration` with `@Requires(property = "micronaut.python.enabled", notEquals = "false")` (`context-python/.../package-info.java`), so it is on by default once the jar is present |
| Engine | `GraalPyEngineFactory` produces one polyglot `Engine` shared by the contexts of an application context |
| Primary context | Created synchronously by `GraalPyContextFactory` together with `PythonApplicationRuntime`; used for non-pooled operations |
| Pool | `PythonPool` (`PythonPool.java:62-75`) is a `@Context` bean and the `PythonContextExecutor`: extra contexts are created lazily when generated bridges borrow them, and `prestart` ones are created on the thread `python-pool-prestart` after startup. The default size is about 2 processors per context, with a minimum of 2. It implements `GracefulShutdownCapable` |
| Bridges | Generated Java classes call the static entry point `PythonContextRuntime` (`PythonContextRuntime.java:49-62`), which resolves the runtime, borrows a context and calls helper functions such as `__micronaut_new_uninitialized_instance` |
| Conversion | `PythonConversion`, `PythonCoercion`, `ValueCoercibles` and the `TargetTypeMapping` beans convert between host and guest values. Python collections are exposed as Java views (`PythonListView`, `PythonMapView`) |
| AOP | `aop.PythonProxyCreator` creates runtime proxies for advised Python classes |
| Asyncio | `PythonEventLoop` / `PythonEventLoopProvider` abstract the loop. `context-python-netty` implements it on Netty event loops (with `netty-resolver-dns` for networking). `PythonAsyncioRuntime` bridges coroutines to Java futures and publishers |
| Observability | `PythonPoolEndpoint` serves `GET /pythonpool` (enabled, sensitive) when `micronaut-management` is present |

Configuration prefixes: `micronaut.python` (`PythonConfiguration`), `micronaut.python.pool` (`PythonPoolConfiguration`), `graalpy.context` (`GraalPyContextConfiguration`), and `micronaut.python.asyncio` (`PythonAsyncioConfiguration`, which has an `enabled` property; its other members have not been checked).

## Dev mode integration

The dev launcher compiles Python through `PyronautCompiler` when `micronaut-inject-python` is on the launch classpath. It keeps its incremental state beside the class output. Python modules are resources of the class output.

- An edit that changes only function bodies leaves the generated classes identical. `PythonInPlaceReloader` (an `InPlaceResourceReloader`) then patches the module into every GraalPy context: the primary one, the pooled ones and the event-loop contexts.
- Other edits start a new generation, while the GraalPy engine stays loaded.

Both cases are described in `src/main/docs/guide/devMode/devModeReload.adoc`. `micronaut.dev.python.warm-up` pre-initialises a context at launch (`src/main/docs/guide/devMode/devModeLaunch.adoc`). See [Dev mode](dev-mode.md).

## Non-obvious behaviour

- **Tests need room.** Several GraalPy contexts live at once in the lifecycle tests, so test workers get `maxHeapSize = "2G"` and a 30-minute timeout (`context-python/build.gradle.kts`).
- **The Python CI is sharded** across `python-ci-shards=2` jobs (`gradle.properties`, `.github/workflows/python.yml`).
- **Reflection is allow-listed.** Many runtime classes use reflection to bridge to Python, and each one is allow-listed in `context-python/build.gradle.kts`. New bridge code must be added there.
