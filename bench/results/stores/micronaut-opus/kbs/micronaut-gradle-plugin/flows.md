---
title: Runtime flows
summary: Sequence diagrams of what happens when a user applies io.micronaut.application, runs dockerBuild / dockerBuildNative, runs optimizedRun with AOT, and runs tests with Test Resources.
order: 80
sources:
  - gradle-plugin/src/main/java/io/micronaut/gradle/MicronautApplicationPlugin.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautMinimalApplicationPlugin.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautComponentPlugin.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/internal/AutomaticDependency.java
  - docker-plugin/src/main/java/io/micronaut/gradle/docker/MicronautDockerPlugin.java
  - docker-plugin/src/main/java/io/micronaut/gradle/docker/NativeImageDockerfile.java
  - aot-plugin/src/main/java/io/micronaut/gradle/aot/MicronautAotPlugin.java
  - aot-plugin/src/main/java/io/micronaut/gradle/aot/AbstractMicronautAotCliTask.java
  - test-resources-plugin/src/main/java/io/micronaut/gradle/testresources/MicronautTestResourcesPlugin.java
---

# Runtime flows

"Runtime" here means a user's Gradle build: configuration phase (plugins apply, register lazy dependencies and tasks) followed by execution phase (tasks run).

## 1. Applying `io.micronaut.application`

```mermaid
sequenceDiagram
  participant script as build.gradle
  participant app as MicronautApplicationPlugin
  participant minapp as MicronautMinimalApplicationPlugin
  participant comp as MicronautComponentPlugin
  participant base as MicronautBasePlugin
  participant dock as MicronautDockerPlugin
  participant graal as MicronautGraalPlugin
  script->>app: plugins id io.micronaut.application
  app->>minapp: apply
  minapp->>minapp: apply Gradle application plugin
  minapp->>comp: apply
  comp->>base: apply (micronaut extension, micronautBoms)
  comp->>comp: register inspectRuntimeClasspath, BOM and processor deps (lazy)
  minapp->>minapp: developmentOnly, runtime deps via addAllLater, run task tuning
  app->>app: apply AptEclipsePlugin
  app->>dock: apply (main image, buildLayers, dockerfile, dockerBuild)
  app->>graal: apply native-build-tools, micronaut-graal processor
  graal-->>dock: withId io.micronaut.graalvm triggers native Docker tasks
  script->>script: micronaut { version, runtime, testRuntime }
  Note over comp,minapp: afterEvaluate and lazy providers read the final DSL values
```

Walkthrough:

- Because dependencies are added with `addAllLater`, the values the user sets in `micronaut { }` after `plugins { }` still drive which BOM, runtime server and test framework are added (`MicronautMinimalApplicationPlugin.registerMicronautRuntimeDependencies`).
- Each `AutomaticDependency` resolves its version from the DSL override, the `mn` catalog, or leaves it versionless for the BOM.
- The Docker build strategy (`DEFAULT`, `LAMBDA`, `ORACLE_FUNCTION`) is chosen in `afterEvaluate` from the resolved runtime (`MicronautDockerPlugin.withBuildStrategy`).

## 2. `./gradlew dockerBuild` and `dockerBuildNative`

```mermaid
sequenceDiagram
  participant gradle as Gradle
  participant layers as buildLayers
  participant df as dockerfile
  participant build as dockerBuild
  participant daemon as Docker daemon
  gradle->>layers: copy LIBS, SNAPSHOT_LIBS, PROJECT_LIBS, APP (runnerJar), RESOURCES
  layers-->>gradle: build/docker/main/layers
  gradle->>df: generate Dockerfile (eclipse-temurin base, COPY --link layers)
  gradle->>build: DockerBuildImage with context build/docker/main
  build->>daemon: build image tagged project.name
  daemon-->>build: image id
```

For the native variant, `dockerfileNative` renders a multi-stage Dockerfile whose first stage (`ghcr.io/graalvm/native-image-community`) runs `native-image` with arguments computed from the GraalVM `main` binary options, `dockerPrepareContext` copies native configuration directories into the context, and the final stage copies `/app/application` onto `cgr.dev/chainguard/wolfi-base` (or the configured `baseImage`). With runtime `LAMBDA_PROVIDED`, `buildNativeLambda` creates a container from the built image and copies `/function/function.zip` out to `build/libs`.

## 3. `./gradlew optimizedRun` with `io.micronaut.aot`

```mermaid
sequenceDiagram
  participant gradle as Gradle
  participant cfg as writeJitAOTConfig
  participant prep as prepareJitOptimizations
  participant cli as AOT CLI JVM
  participant jar as optimizedJitJar
  participant run as optimizedRun
  gradle->>cfg: merge micronaut.aot DSL and configFile
  cfg-->>prep: build/generated/aot/jit.properties
  prep->>cli: javaexec io.micronaut.aot.cli.Main @argfile
  cli-->>prep: generated classes and resource filter
  alt exit code not zero
    prep-->>gradle: fail AOT analysis failed
  end
  gradle->>jar: main jar minus filtered resources plus generated classes plus merged services
  gradle->>run: JavaExec optimized jar plus optimizedRuntimeClasspath
```

The same pipeline with `NATIVE` feeds `optimizedNativeJar` into the GraalVM `optimized` binary (`nativeOptimizedCompile`) and into the `optimized` Docker image.

## 4. `./gradlew test` with `io.micronaut.test-resources`

1. `test` depends on `internalStartTestResourcesService`.
2. The start task reuses a live server if the settings directory or port file points at a listening port; otherwise it calls `ServerUtils.startOrConnectToExistingServer`, which forks the server JVM (classpath from `testResourcesService`) in a background thread and writes `test-resources.properties`.
3. `ServerConnectionParametersProvider` turns those properties into `-Dmicronaut.test.resources.*` JVM arguments for the test JVM; the `micronaut-test-resources-client` on `testRuntimeOnly` uses them to request resources.
4. At the end of the build session a listener reads the stop file and stops the server unless it was started in standalone/shared mode.

A full sequence diagram is on the [Test Resources](components/test-resources.md) page.
