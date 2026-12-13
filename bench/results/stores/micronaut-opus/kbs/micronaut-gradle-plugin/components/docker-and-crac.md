---
title: Docker and CRaC plugins
summary: How io.micronaut.docker builds layered JVM and GraalVM native images (base images, build strategies, Lambda ZIPs, Dockerfile editing) and how io.micronaut.crac builds checkpointed images on top.
order: 40
sources:
  - docker-plugin/build.gradle
  - docker-plugin/src/main/java/io/micronaut/gradle/docker/MicronautDockerPlugin.java
  - docker-plugin/src/main/java/io/micronaut/gradle/docker/MicronautDockerfile.java
  - docker-plugin/src/main/java/io/micronaut/gradle/docker/NativeImageDockerfile.java
  - docker-plugin/src/main/java/io/micronaut/gradle/docker/DockerBuildOptions.java
  - docker-plugin/src/main/java/io/micronaut/gradle/docker/DockerExtension.java
  - docker-plugin/src/main/java/io/micronaut/gradle/docker/model/LayerKind.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/docker/DockerBuildStrategy.java
  - crac-plugin/src/main/java/io/micronaut/gradle/crac/MicronautCRaCPlugin.java
  - crac-plugin/src/main/java/io/micronaut/gradle/crac/CRaCCheckpointDockerfile.java
  - crac-plugin/src/main/java/io/micronaut/gradle/crac/CRaCFinalDockerfile.java
  - crac-plugin/src/main/resources/checkpoint.sh
---

# Docker and CRaC plugins

## docker-plugin (`io.micronaut.docker`)

`MicronautDockerPlugin` (`docker-plugin/src/main/java/io/micronaut/gradle/docker/MicronautDockerPlugin.java`) applies `com.bmuschko.gradle.docker.DockerRemoteApiPlugin` (from `com.bmuschko:gradle-docker-plugin`) and `MicronautBasePlugin`. Everything else happens once the `java` plugin is present.

### Image model

- `micronaut.docker` — `DockerExtension` with one property, `useCopyLink` (default `true`): rewrites `COPY` to `COPY --link` in generated Dockerfiles (`MicronautDockerfile.applyStandardTransforms`).
- `micronaut.dockerImages` — a `NamedDomainObjectContainer<MicronautDockerImage>`. Each image is a list of `Layer`s (`LayerKind` + files + `RuntimeKind` JIT/NATIVE). Every image added to the container gets its own task set (`createDockerImage`).
- The plugin creates the `main` image with layers in this order (cache-friendly: rarely changing first):

| Layer (`LayerKind`) | Source dir in context | Target in image | Content |
|---|---|---|---|
| `LIBS` | `layers/libs` | `libs` | Non-snapshot external dependencies |
| `SNAPSHOT_LIBS` | `layers/snapshot_libs` | `libs` | `-SNAPSHOT` external dependencies |
| `PROJECT_LIBS` | `layers/project_libs` | `libs` | Other projects of the build |
| `APP` | `layers/app` | (workdir root) | `runnerJar` output |
| `EXPANDED_RESOURCES` | `layers/resources` | `resources` | Main resources dir |

`runnerJar` (classifier `runner`) contains main classes only, with `Main-Class` and a `Class-Path` of `resources/ classes/ libs/<each runtime jar>`. The AOT plugin adds an `optimized` image the same way (see [GraalVM and AOT](graalvm-and-aot.md)).

### Tasks per image

Names are shown for `main`; other images prefix the name (e.g. `optimizedDockerBuild`), see `adaptTaskName`.

| Task | Type | Notes |
|---|---|---|
| `buildLayers` | `BuildLayersTask` | Copies JIT layers to `build/docker/main/layers`; `assemble` depends on it |
| `dockerfile` | `MicronautDockerfile`, or plain `Dockerfile` from template if a `Dockerfile` exists in the project dir | Writes `build/docker/main/Dockerfile` |
| `dockerBuild` | `DockerBuildImage` | Image name defaults to `project.name` |
| `dockerPush` | `DockerPushImage` | Group `upload` |
| `buildNativeLayersTask`, `dockerfileNative`, `dockerPrepareContext`, `dockerBuildNative`, `dockerPushNative` | — | Only when `io.micronaut.graalvm` is applied; output under `build/docker/native-main/`. A project-dir `DockerfileNative` is used as template if present |
| `createLambdaContainer`, `buildNativeLambda`, `destroyLambdaContainer` | Docker container tasks | Only for runtime `LAMBDA_PROVIDED`: copies `/function/function.zip` to `build/libs/<name>-<version>-lambda.zip` |

### JVM Dockerfile (`MicronautDockerfile`)

Defaults: base image `eclipse-temurin:<tag>` where tag is `25-jre`, `21-jre`, `17-jre` or `latest` from the Java target compatibility; working dir `/home/app`; exposed port `8080`; args from the `application` plugin's default JVM args. The `DockerBuildStrategy` comes from `micronaut.runtime` after evaluation:

| Strategy | Entry point |
|---|---|
| `DEFAULT` | `java <args> -jar /home/app/application.jar` (only if the user did not add an `ENTRYPOINT`) |
| `LAMBDA` (JVM) | `java <args> -cp /home/app/libs/*:/home/app/resources:/home/app/application.jar io.micronaut.function.aws.runtime.MicronautLambdaRuntime` |
| `ORACLE_FUNCTION` | Multi-stage with `fnproject/fn-java-fdk:jre17-latest`; entry `com.fnproject.fn.runtime.EntryPoint`, default cmd `io.micronaut.oraclecloud.function.http.HttpFunction::handleRequest` |

User instructions in the DSL are preserved: the task is first created with a `from("placeholder")`, and `setupTaskPostEvaluate` drops the placeholder, regenerates the standard instructions and re-appends the user's instructions.

### Native Dockerfile (`NativeImageDockerfile`)

A multi-stage build that runs `native-image` inside Docker using options derived from the GraalVM plugin's `main` binary:

- Builder stage `graalvm`: `ghcr.io/graalvm/native-image-community:<jdk>-ol<oraclelinux>`; JDK is mapped to a supported version (25, 21, 17).
- For `LAMBDA`: builder is `public.ecr.aws/amazonlinux/amazonlinux:<amazonlinux>`, installs build tools, downloads a GraalVM JDK from `https://download.oracle.com/graalvm`, and the final stage zips `bootstrap` + `func` into `function.zip`.
- Runtime base: `baseImage` if set, else `cgr.dev/chainguard/wolfi-base:latest` (Amazon Linux for Lambda).
- `ORACLE_FUNCTION` uses main class `com.fnproject.fn.runtime.EntryPoint` and `-H:PageSize=64k`; `LAMBDA` uses `micronaut.nativeLambda.lambdaRuntimeClassName` when no main class is set.
- `dockerPrepareContext` copies native-image configuration directories into `config-dirs` because Docker can only see files inside the build context.

### Dockerfile editing

`DockerBuildOptions.editDockerfile { }` registers `Editor` actions (`docker-plugin/src/main/java/io/micronaut/gradle/docker/editor`) applied after generation by `DockerfileEditor.apply`; tweaks are fingerprinted as task input via `getTweaks()`.

## crac-plugin (`io.micronaut.crac`)

`MicronautCRaCPlugin` (`crac-plugin/src/main/java/io/micronaut/gradle/crac/MicronautCRaCPlugin.java`) is inert until `io.micronaut.docker` is applied; it then builds on the `main` Docker image and its `buildLayers` task.

`micronaut.crac` (`CRaCConfiguration`) defaults: `enabled=true`, `baseImage=ubuntu:22.04`, `arch` = host (`aarch64` or `amd64`), `os=linux-glibc`, `javaVersion=25`, `preCheckpointReadinessCommand = curl --output /dev/null --silent --head http://localhost:8080`. Also `platform`, `network`, `finalArgs`, `checkpointScript`, `warmupScript`.

```mermaid
flowchart LR
  layers["buildLayers"]
  scripts["checkpointScripts"]
  cpfile["checkpointDockerfile"]
  cpimg["checkpointBuildImage<br/>(image rootName-path-checkpoint)"]
  create["checkpointCreateContainer<br/>(privileged, binds build/docker/main/cr)"]
  run["checkpointDockerRun"]
  await["checkpointAwaitSuccess<br/>(waits for Snapshotting complete)"]
  rm["checkpointRemoveContainer"]
  final["dockerfileCrac"]
  build["dockerBuildCrac"]
  push["dockerPushCrac"]
  layers --> cpimg
  scripts --> cpimg
  cpfile --> cpimg
  cpimg --> create --> run --> await --> rm
  run --> build
  final --> build --> push
```

- The checkpoint Dockerfile downloads an Azul Zulu CRaC JDK (metadata from `https://api.azul.com/metadata/v1/zulu/packages/`) into `/azul-crac-jdk` (`CRaCCheckpointDockerfile.java:194`).
- `checkpoint.sh` starts the app with the CRaC JDK, waits for the readiness command, runs `warmup.sh`, then `jcmd <pid> JDK.checkpoint`. The checkpoint files land in the bound `cr` directory.
- The final image copies `/azul-crac-jdk` from the checkpoint image and the checkpoint files; `run.sh` restores with `/azul-crac-jdk/bin/java`.
- `dockerBuildCrac` prints a warning that checkpoint files may contain sensitive information.
- Custom `DockerfileCracCheckpoint` / `Dockerfile` files in the project dir replace the generated ones.
