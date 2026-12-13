---
title: Docker, GraalVM, AOT and CRaC plugins
summary: How the packaging plugins create layered Docker images, native images, AOT-optimized artifacts and CRaC checkpoint images, with task names and extension points.
order: 30
sources:
  - docker-plugin/src/main/java/io/micronaut/gradle/docker/MicronautDockerPlugin.java
  - graalvm-plugin/src/main/java/io/micronaut/gradle/graalvm/MicronautGraalPlugin.java
  - aot-plugin/src/main/java/io/micronaut/gradle/aot/MicronautAotPlugin.java
  - crac-plugin/src/main/java/io/micronaut/gradle/crac/MicronautCRaCPlugin.java
  - docker-plugin/build.gradle
  - aot-plugin/build.gradle
---

# Docker, GraalVM, AOT and CRaC plugins

## Docker (`io.micronaut.docker`)

`MicronautDockerPlugin` applies the bmuschko `DockerRemoteApiPlugin` and, once `java` is present, creates:

- the `docker` extension (`DockerExtension`, `useCopyLink` default `true`) and a `dockerImages` container of `MicronautDockerImage` objects (default image `main`);
- a `runnerJar` (classifier `runner`) whose manifest `Class-Path` points at `resources/`, `classes/` and `libs/*`;
- layers (`LayerKind`): `LIBS` (non-snapshot), `SNAPSHOT_LIBS`, `PROJECT_LIBS`, `APP`, `EXPANDED_RESOURCES`, so dependency layers cache well.

For each image `<name>` (task names are un-prefixed for `main`): `buildLayers`, `dockerfile`, `dockerBuild`, `dockerPush`. If a file named `Dockerfile` (or `<name>Dockerfile`) exists in the project dir it is used as a template instead of the generated `MicronautDockerfile`. When `io.micronaut.graalvm` is applied it also adds `buildNativeLayersTask`, `dockerfileNative` (`NativeImageDockerfile`), `dockerPrepareContext`, `dockerBuildNative`, `dockerPushNative`. For `LAMBDA_PROVIDED` runtimes it adds `createLambdaContainer`, `buildNativeLambda` (copies `/function/function.zip` from the container into `build/libs`) and `destroyLambdaContainer`. The Docker daemon is required at execution time only. Dockerfile post-processing lives in `DockerfileEditor` and `editor/*`. Base image versions (`oraclelinux`, `amazonlinux`) come from generated `DefaultVersions`.

## GraalVM (`io.micronaut.graalvm`)

`MicronautGraalPlugin` applies `org.graalvm.buildtools.native` (`NativeImagePlugin`) and tunes it: resource autodetection restricted to project dependencies, `-H:+SharedArenaSupport` when `GraalUtil.supportsSharedArenaSupport(javaVersion)`, the system property `io.micronaut.graalvm.rich.output`, and the `micronaut-graal` annotation processor on `main`/`test`. It creates a `nativeLambda` extension (`NativeLambdaRuntime`, default `API_GATEWAY_V1`) and, for `LAMBDA_PROVIDED` apps without `io.micronaut.aws:micronaut-function-aws`, sets the main class of `nativeCompile` to the lambda runtime class. Experimental incremental native builds are enabled by Gradle property `graalvm.native.incremental` (or `micronaut.incrementalNativeBuild`), adding layered-image build args.

## AOT (`io.micronaut.aot`)

`MicronautAotPlugin` creates the `aot` extension (all optimizations default `false`; `version` defaults to the generated `Versions.AOT_VERSION`; `targetPackage` derived from the main class) and, when the component plugin is present, registers prepare-optimization tasks for `JIT` and `NATIVE` target runtimes (`MicronautAotOptimizerTask`, `OptimizerIO.TargetRuntime`), an optimized jar and `optimized` distribution with start scripts, a native binary, optimized runner jars and Docker image layers, and `createAot*Sample` tasks (`MicronautAotSampleConfTask`) that generate sample config. It runs the `io.micronaut.aot:micronaut-aot-*` libraries on separate classpaths (`aotApplicationClasspath`, optimizer runtime classpath, `optimizedRuntimeClasspath`). `MergeServiceFiles` / `AotShadowSupport` handle service-file merging with Shadow.

## CRaC (`io.micronaut.crac`)

`MicronautCRaCPlugin` builds on the Docker plugin: it creates the `crac` extension (`CRaCConfiguration`) and produces a two-stage image — a checkpoint Dockerfile (`CRaCCheckpointDockerfile`) run in a container whose logs are awaited by `checkpointAwaitSuccess`, then a final Dockerfile (`CRaCFinalDockerfile`) with a generated script (`CheckpointScriptTask`).
