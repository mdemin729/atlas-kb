---
title: Python (GraalPy) support
summary: The context-python, context-python-netty and inject-python modules that let Micronaut beans be written in Python on GraalPy, with pooling, asyncio and Netty event-loop integration.
order: 70
sources:
  - settings.gradle
  - gradle/libs.versions.toml
  - context-python/src/main/java/io/micronaut/context/python/PythonPool.java
  - context-python/src/main/java/io/micronaut/context/python/annotation/PythonApplication.java
  - context-python-netty/src/main/java/io/micronaut/context/python/netty/NettyPythonEventLoop.java
---

# Python (GraalPy) support

A newer part of the repo (CI has `python.yml` and `python-static-compilation.yml`). GraalPy is pinned as `managed-graalpy` (`org.graalvm.python:python`, `python-embedding`) in `gradle/libs.versions.toml`.

| Module | Role |
|---|---|
| `inject-python` | Compile-time front end for Python sources (details not examined) |
| `context-python` | Runtime in `io.micronaut.context.python`: `GraalPyContextFactory`, `GraalPyEngineFactory`, `PythonPool`/`PythonPoolConfiguration`, `PythonAsyncioRuntime`, `PythonEventLoop`, value conversion (`PythonConversion`, `PolyglotValueConverter`, `PythonHttpConversion`), `PythonInPlaceReloader` |
| `context-python-netty` | Binds the Python asyncio loop to Netty (`NettyPythonEventLoop`, `NettyPythonEventLoopServerCustomizer`) |

Annotations: `@PythonApplication`, `@PythonClass`, `@PythonModule`, `@CompileStatic`, `@TypeChecked`, `@EventLoopSafe`, scope `@ContextPooled`. Python static compilation is supported through `aop/StaticAdvice` and `PythonStatic`. Recent commit `6c137964e9` changed how Java objects are passed to Python methods (Python object rather than the Java wrapper; `None` rather than Java null).

Test projects: `test-suite-python`, `test-suite-python-corpus`, `test-suite-dev-python`.
