---
title: Micronaut Gradle Plugin
summary: Multi-module set of official Gradle plugins (io.micronaut.application, docker, graalvm, aot, test-resources, openapi and more) for building Micronaut applications and libraries.
order: 0
sources:
  - README.md
  - settings.gradle
  - AGENTS.md
---

# Micronaut Gradle Plugin

This repository (v5.1.0) contains the official Gradle plugins for Micronaut. Users apply `io.micronaut.application` or `io.micronaut.library` in their builds; the plugins import the Micronaut Platform BOM, set up annotation processing for Java, Kotlin and Groovy, choose runtime and test-runtime dependencies, and add tasks for Docker images, GraalVM native images, AOT optimization, CRaC, Test Resources, OpenAPI/JSON Schema code generation and configuration validation.

It is a multi-project Gradle build. A shared `minimal-plugin` holds the core logic and a `micronaut { }` extension; feature plugins (`docker-plugin`, `graalvm-plugin`, `aot-plugin`, ...) extend it, and `gradle-plugin` composes them into the high-level plugins. Everything is Java, tested with Spock and Gradle TestKit.

```mermaid
flowchart LR
    user["User build.gradle"] --> app["gradle-plugin<br/>application / library"]
    app --> min["minimal-plugin"]
    app --> feat["docker, graalvm, aot,<br/>test-resources, openrewrite"]
    feat --> min
    feat --> ext["Docker, GraalVM, Micronaut AOT and Test Resources libraries"]
```

Technologies: Java, Gradle plugin API, Groovy/Spock tests, AsciiDoctor docs, GitHub Actions, Micronaut Build conventions.

## Pages

- [Architecture](architecture.md): module layout, plugin dependency graph, design decisions.
- [Interfaces](interfaces.md): published plugin ids and artifacts, and consumed libraries and tools.
- [Minimal plugin and application/library plugins](components/minimal-plugin.md): shared core, `micronaut` extension, plugin chain.
- [Docker, GraalVM, AOT and CRaC plugins](components/docker-graalvm-aot-crac.md): packaging plugins, tasks and layers.
- [Test Resources plugin](components/test-resources-plugin.md): test resources server lifecycle and sharing.
- [OpenAPI, JSON Schema, configuration validation, OpenRewrite and catalog plugins](components/codegen-and-utility-plugins.md): smaller feature plugins.
- [Runtime flows](flows.md): sequence diagrams for key scenarios.
- [Development](development.md): build, test, docs, CI and release.
- [Glossary](glossary.md): project-specific terms.
