---
title: Architecture
summary: Module structure of micronaut-starter (core generator, REST API, CLI, deployment shells), their dependencies, key design decisions and how directories map to them.
order: 10
sources:
  - settings.gradle
  - gradle.properties
  - starter-core/build.gradle
  - starter-api/build.gradle
  - starter-cli/build.gradle
  - starter-web-netty/build.gradle
  - starter-core/src/main/java/io/micronaut/starter/application/generator/DefaultProjectGenerator.java
---

# Architecture

Micronaut Starter generates Micronaut projects (build files, sources, config, tests, CI files). One generator engine (`starter-core`) is wrapped by two front ends: the `mn` command line tool (`starter-cli`) and the Micronaut Launch HTTP API (`starter-api`, deployed through several runtime shells).

## Context view

```mermaid
flowchart LR
    dev["Developer"]
    ui["Micronaut Launch UI (separate repo, React SPA)"]
    curl["curl / IDE plugins"]
    subgraph starter["micronaut-starter"]
        cli["mn CLI (starter-cli)"]
        api["Launch API (starter-api + web shell)"]
        core["Generator engine (starter-core)"]
    end
    gh["GitHub API (github-api-v3, github-oauth)"]
    analytics["analytics service (optional)"]
    maven["Maven Central / Sonatype"]
    dev --> cli
    dev --> ui
    ui -->|"HTTP GET"| api
    curl -->|"HTTP GET"| api
    cli --> core
    api --> core
    core -->|"workflow and secrets calls"| gh
    api -->|"POST /analytics/report"| analytics
    starter -->|"publishes artifacts"| maven
```

The UI is a static SPA in another repository (`README.md`); it only calls the API. The API is stateless and has no database.

## Container / module view

```mermaid
flowchart TD
    core["starter-core: features, templates, generator"]
    api["starter-api: controllers, DTOs, OpenAPI"]
    cli["micronaut-cli (dir starter-cli): picocli commands"]
    cdk["starter-aws-cdk: CDK helper library"]
    netty["starter-web-netty: Netty server, analytics client"]
    servlet["starter-web-servlet: Jetty/WAR shell"]
    lambda["starter-aws-lambda: custom runtime shell"]
    gcp["starter-gcp-function: Cloud Functions shell"]
    azure["starter-azure-function: Azure Functions shell"]
    api --> core
    cli --> core
    cdk --> core
    netty --> api
    servlet --> api
    lambda --> api
    gcp --> api
    azure --> api
```

| Module | Role | Detail page |
|---|---|---|
| `starter-core` | Feature model, `ProjectGenerator`, Rocker templates, option enums, GitHub client | [starter-core](components/starter-core.md) |
| `starter-api` | REST controllers and DTOs that call `ProjectGenerator` | [starter-api](components/starter-api.md) |
| `starter-cli` (project name `micronaut-cli`) | `mn` executable, GraalVM native image, interactive shell | [starter-cli](components/starter-cli.md) |
| `starter-web-netty`, `starter-web-servlet`, `starter-aws-lambda`, `starter-gcp-function`, `starter-azure-function` | Runnable deployments of the API | [deployment-shells](components/deployment-shells.md) |
| `starter-aws-cdk` | Library: `MicronautFunction.create(...)` builds an AWS CDK `Function.Builder` | [deployment-shells](components/deployment-shells.md) |
| `test-*` (`test-core`, `test-features`, `test-buildtool`, `test-cli`, `test-cloud`, `test-aws`, `test-utils`, `test-suite-graal`) | Spock test suites and shared helpers | [development](development.md) |
| `buildSrc` | Convention plugins, Rocker whitespace processor, coordinates source generator | [development](development.md) |

## Key design decisions

- **Feature-as-plugin model.** Every selectable capability is a `Feature` bean (`starter-core/src/main/java/io/micronaut/starter/feature/Feature.java`), discovered through `@Indexed`. A feature decides whether it supports an application type, language, build tool and test framework, may add or exclude other features, then contributes templates/dependencies in an ordered phase (`FeaturePhase`). New functionality is added by adding a bean, not by editing a central switch.
- **Two-phase generation.** `ContextFactory` first resolves the feature set (defaults, language/build/test inference, validators), then `DefaultProjectGenerator.generate` applies features and renders all collected templates through an `OutputHandler` (filesystem for the CLI, zip stream for the API, map for tests/previews).
- **Rocker templates compiled at build time.** Templates live under `starter-core/src/rocker` and are compiled to `src/generated/rocker` (`starter-core/build.gradle`, `rocker { ... }`); this suits GraalVM native image, which both the CLI and the server can use.
- **Front ends share one engine.** The CLI and API both create a `GeneratorContext`; the API publishes `ApplicationGeneratingEvent` so analytics can observe usage without the controllers knowing about it.
- **Thin deployment shells.** The API is a library; each runtime (Netty, servlet WAR, Lambda custom runtime, Google Cloud Function, Azure Function) is a tiny module depending on `starter-api`.
- **Toolchain:** Java 25 (`io.micronaut.internal.starter.published-module.gradle`), Gradle with convention plugins in `buildSrc`, Micronaut `5.2.8` and Micronaut core `5.2.25` (`gradle.properties`).

## Directory layout

| Path | Contents |
|---|---|
| `starter-core/src/main/java/io/micronaut/starter/` | `application`, `feature` (many sub-packages per technology: `aws`, `database`, `email`, `json`, `security`, ...), `build`, `options`, `template`, `io`, `diff`, `analytics`, `client/github/v3` |
| `starter-core/src/rocker` | Rocker template sources |
| `starter-api/src/main/java/io/micronaut/starter/api` | Controllers (`create`, `diff`, `preview`, `options`), DTOs, `analytics` |
| `starter-cli/src/main/java/io/micronaut/starter/cli` | `MicronautStarter`, `command`, `feature` (code-gen commands) |
| `src/main/docs/guide` | AsciiDoc user guide |
| `.github/workflows` | CI and release workflows |
| `chocolatey/` | Windows package definition |
| `docker-compose.yml`, `bootstrap` | Local helpers (not examined in detail) |
