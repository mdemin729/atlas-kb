---
title: Architecture
summary: C4-style view of micronaut-starter - the shared generator core, the Launch HTTP API with its five runtime shells, the mn CLI, and how Gradle modules map to them.
order: 10
sources:
  - settings.gradle
  - build.gradle
  - gradle.properties
  - starter-core/build.gradle
  - starter-api/build.gradle
  - starter-cli/build.gradle
  - starter-web-netty/build.gradle
  - starter-aws-cdk/build.gradle.kts
  - starter-core/src/main/java/io/micronaut/starter/application/generator/DefaultProjectGenerator.java
---

# Architecture

## What the system is

micronaut-starter is the project generator behind **Micronaut Launch** (`https://launch.micronaut.io`, UI at `https://micronaut.io/launch`) and the **`mn` command-line tool**. Given an application type, a name, a language, a build tool, a test framework, a JDK version and a list of *features*, it renders a complete, buildable Micronaut project (build files, sources, configuration, tests, wrapper files).

One generator engine (`starter-core`) is wrapped by two front ends:

- a REST API (`starter-api`) that is packaged for five runtimes (Netty server, Servlet/Jetty, AWS Lambda, Azure Functions, Google Cloud Functions);
- a Picocli CLI (`starter-cli`, published as `micronaut-cli`, executable `mn`) that also generates code inside existing projects.

## Context view

```mermaid
flowchart LR
  dev["Developer"]
  ui["Micronaut Launch UI<br/>(micronaut-starter-ui, React SPA)"]
  subgraph starter["micronaut-starter"]
    api["Launch API<br/>(starter-api in a runtime shell)"]
    cli["mn CLI<br/>(starter-cli)"]
  end
  analytics["analytics service<br/>(POST /analytics/report)"]
  github["GitHub API v3<br/>api.github.com"]
  acme["ACME server<br/>(Let's Encrypt)"]
  maven["Maven Central / Sonatype"]
  dev -->|"curl / browser"| api
  ui -->|"GET /application-types, /create, /preview"| api
  dev -->|"runs mn create-app ..."| cli
  api -->|"reports generated projects"| analytics
  api -.->|"configured client, no caller in repo"| github
  cli -->|"create-acme-account, create-key"| acme
  starter -->|"published artifacts"| maven
```

The React UI lives in a separate repository (`micronaut-projects/micronaut-starter-ui`, per `README.md`) and only talks to the HTTP API. The analytics service is an external HTTP service addressed by the client id `analytics`; its URL and token come from configuration and are not in the repository (see [Interfaces](interfaces.md)).

## Container / module view

```mermaid
flowchart TD
  subgraph engine["Generator engine"]
    core["starter-core<br/>features, options, build model,<br/>Rocker templates, output handlers"]
  end
  subgraph frontends["Front ends"]
    apiMod["starter-api<br/>controllers, DTOs, analytics hook"]
    cliMod["starter-cli (micronaut-cli)<br/>Picocli commands, interactive shell"]
  end
  subgraph shells["Runtime shells for the API"]
    netty["starter-web-netty<br/>Docker image micronaut-starter"]
    servlet["starter-web-servlet<br/>WAR / Jetty"]
    lambda["starter-aws-lambda<br/>lambda_provided runtime"]
    azure["starter-azure-function<br/>MicronautStarterTrigger"]
    gcf["starter-gcp-function<br/>HttpFunction"]
  end
  cdk["starter-aws-cdk<br/>CDK helpers for generated apps"]
  tests["test-* modules<br/>functional tests of generated projects"]
  apiMod --> core
  cliMod --> core
  cdk --> core
  netty --> apiMod
  servlet --> apiMod
  lambda --> apiMod
  azure --> apiMod
  gcf --> apiMod
  tests --> core
```

| Module (Gradle path) | Kind | Published | Responsibility |
|---|---|---|---|
| `starter-core` | library | yes (`io.micronaut.starter:micronaut-starter-core`) | Generator engine: `ProjectGenerator`, `Feature` hierarchy, options enums, build model (Gradle/Maven), templates. See [starter-core](components/starter-core.md) and [Feature system](components/feature-system.md). |
| `starter-api` | library | yes (applies `published-module`; artifact id not spelled out in the repo, by the build-plugin convention `micronaut-starter-api`) | Micronaut HTTP controllers for listing features, previewing, diffing and downloading ZIPs. See [starter-api](components/starter-api.md). |
| `starter-cli` → project name `micronaut-cli` | application | yes | `mn` CLI, native image built with GraalVM. See [starter-cli](components/starter-cli.md). |
| `starter-aws-cdk` | library | yes (`micronaut-starter-aws-cdk`) | `MicronautFunction` / `MicronautFunctionFile` helpers used by generated CDK infrastructure projects. |
| `starter-web-netty` | application | no (`ext.publish = false`) | Production Launch server; Docker/Cloud Run deployment. |
| `starter-web-servlet`, `starter-aws-lambda`, `starter-azure-function`, `starter-gcp-function` | applications | not determined (no `publish` override seen; they apply only the convention plugin) | Alternative serverless/servlet packagings of the same API. See [Runtime shells](components/runtime-shells.md). |
| `test-core`, `test-features`, `test-buildtool`, `test-cli`, `test-aws`, `test-cloud`, `test-utils`, `test-suite-graal` | tests | no | Generate projects and build/test them; GraalVM native tests. See [Development](development.md). |
| `buildSrc` | build logic | no | Convention plugins and code generators (`CoordinatesSourceGenerator`, version info, picocli docs). |

## Key design decisions

### One engine, many front ends
All generation goes through `ProjectGenerator` (`starter-core/src/main/java/io/micronaut/starter/application/generator/ProjectGenerator.java`). Front ends differ only in how they collect options and which `OutputHandler` they pass: `ZipOutputHandler` for downloads, `MapOutputHandler` for preview/diff, `FileSystemOutputHandler` for the CLI. This keeps API and CLI output byte-for-byte consistent.

### Features are DI beans
Every capability (a database driver, a build plugin, a test framework, the Gradle build itself) is a `@Singleton` implementing `Feature` (`starter-core/src/main/java/io/micronaut/starter/feature/Feature.java`). Micronaut's compile-time DI discovers them; `AvailableFeatures` beans named after each `ApplicationType` (`default`, `cli`, `function`, `grpc`, `messaging`) filter them. Adding a feature is adding a class — no registry to edit.

### Two-phase feature resolution
`FeatureContext.processSelectedFeatures()` lets features add or exclude other features; only after the set is frozen does `GeneratorContext.applyFeatures()` let each feature contribute templates, dependencies, configuration and build plugins. This separates "what is in the project" from "what the files look like". Details in [Feature system](components/feature-system.md).

### Versions of generated dependencies are compiled in
`gradle/templates.versions.toml` is a version catalog for *generated* projects, not for this build. The `generateCoordinateUtils` task (`buildSrc/src/main/groovy/io.micronaut.internal.starter.coordinates.gradle`) turns it into a `StarterCoordinates` class consumed by `DefaultPomDependencyVersionResolver`. The `micronautVersionInfo` task writes `micronaut-versions.properties` read by `VersionInfo`. Result: the generator needs no network access to resolve versions, which also suits GraalVM native images and serverless cold starts.

### Native-image friendly
Templates are Rocker (`com.fizzed:rocker`) compiled to Java at build time (`starter-core/src/rocker` → `src/generated/rocker`), the CLI uses `@TypeHint`/`@ReflectiveAccess`, and there is a `RockerTemplateReflectionFeature` under `starter-core/src/main/java/io/micronaut/starter/graalvm/`. The CLI is shipped as a native `mn` binary for Linux (musl, static), macOS (x64/arm64) and Windows.

### Java 25 baseline
Convention plugins set the toolchain to Java 25 (`buildSrc/src/main/groovy/io.micronaut.internal.starter.convention.gradle`) and `MicronautJdkVersionConfiguration` supports only `JDK_25` for generated projects.

## Directory layout

| Path | Maps to |
|---|---|
| `starter-core/src/main/java/io/micronaut/starter/application` | `ApplicationType`, `ContextFactory`, `Project`, `AvailableFeatures` per type, `generator/` |
| `starter-core/src/main/java/io/micronaut/starter/feature/**` | Feature implementations, grouped by domain (database, aws, build, test, security, ...) |
| `starter-core/src/main/java/io/micronaut/starter/build/{gradle,maven,dependencies}` | Build-file model and dependency coordinates |
| `starter-core/src/main/java/io/micronaut/starter/{template,io,options,diff,util,client}` | Rendering, output handlers, option enums, diffing, helpers, GitHub client |
| `starter-core/src/rocker` | Rocker templates (`*.rocker.raw`) |
| `starter-api/src/main/java/io/micronaut/starter/api/**` | Controllers, DTOs, analytics |
| `starter-cli/src/main/java/io/micronaut/starter/cli/**` | `MicronautStarter`, commands, code-gen features |
| `starter-web-*`, `starter-*-function`, `starter-aws-lambda` | Runtime shells (entry point + config only) |
| `src/main/docs/guide` | Asciidoc user guide published to GitHub Pages |
| `chocolatey/` | Chocolatey package for the Windows CLI |
| `.github/workflows` | CI, snapshot deployments, release pipeline |
