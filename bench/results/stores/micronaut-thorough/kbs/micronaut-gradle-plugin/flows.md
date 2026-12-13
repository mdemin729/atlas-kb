---
title: Runtime flows
summary: Sequence diagrams for applying io.micronaut.application, building a Docker image, and test-resources server startup during a test run.
order: 60
sources:
  - gradle-plugin/src/main/java/io/micronaut/gradle/MicronautApplicationPlugin.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautComponentPlugin.java
  - docker-plugin/src/main/java/io/micronaut/gradle/docker/MicronautDockerPlugin.java
  - test-resources-plugin/src/main/java/io/micronaut/gradle/testresources/MicronautTestResourcesPlugin.java
---

# Runtime flows

## Applying `io.micronaut.application`

```mermaid
sequenceDiagram
    participant build as build.gradle
    participant app as MicronautApplicationPlugin
    participant min as MicronautMinimalApplicationPlugin
    participant comp as MicronautComponentPlugin
    participant dock as MicronautDockerPlugin
    participant gv as MicronautGraalPlugin
    build->>app: plugins id io.micronaut.application
    app->>min: apply
    min->>comp: apply (after Gradle ApplicationPlugin)
    comp->>comp: create micronaut extension, micronautBoms, annotation processor args
    app->>dock: apply
    app->>gv: apply (adds native-build-tools)
    build->>comp: micronaut block sets runtime and testRuntime
    comp->>comp: afterEvaluate adds test runtime and runtime dependencies
```

The `micronaut { }` block is read lazily: runtime-specific dependencies are added with `addAllLater`, test runtime dependencies in `afterEvaluate`.

## Building a Docker image

```mermaid
sequenceDiagram
    participant user as gradlew dockerBuild
    participant layers as buildLayers
    participant df as dockerfile
    participant db as dockerBuild
    participant daemon as Docker daemon
    user->>layers: depends on
    layers->>layers: copy libs, snapshot libs, project libs, app, resources into build/docker/main/layers
    user->>df: generate build/docker/main/Dockerfile
    df->>df: use custom Dockerfile template if present
    user->>db: run
    db->>daemon: build image named after project
```

`dockerPush` depends on `dockerBuild`; `assemble` depends on `buildLayers`.

## Test resources during `test`

```mermaid
sequenceDiagram
    participant test as Test task
    participant start as internalStartTestResourcesService
    participant srv as Test Resources server JVM
    participant stop as Session listener
    test->>start: dependsOn
    start->>start: infer server classpath from runtimeClasspath
    start->>srv: launch with access token and settings dir
    start-->>test: settings dir via ServerConnectionParametersProvider
    test->>srv: app resolves properties through client
    stop->>srv: stop at build session end unless shared
```

If a shared server is enabled (`shared.test.resources`), the settings directory is a per-user location and the server is not stopped at session end.
