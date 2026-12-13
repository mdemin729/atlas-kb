---
title: micronaut-starter knowledge base
summary: Micronaut project generator powering the Micronaut Launch REST API (launch.micronaut.io) and the mn CLI, built on a shared feature-based generation engine.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
---

# micronaut-starter knowledge base

micronaut-starter generates new Micronaut applications. A user picks an application type (`default`, `cli`, `function`, `grpc`, `messaging`), a name, a language (Java, Groovy, Kotlin, Python), a build tool (Gradle Groovy/Kotlin DSL, Maven, Pyronaut), a test framework, a JDK version and any number of *features*. The generator then renders a complete project: build files, sources, configuration, tests and wrapper files.

The same engine (`starter-core`, published as `io.micronaut.starter:micronaut-starter-core`) has two front ends. **Micronaut Launch** is a REST API (`starter-api`) at `https://launch.micronaut.io`. It is packaged for Netty (the production Docker/Cloud Run image `micronaut-starter`), Servlet, AWS Lambda, Azure Functions and Google Cloud Functions, and is used by the separate React UI at `micronaut.io/launch`. The **`mn` CLI** (`starter-cli`, Gradle project `micronaut-cli`) creates projects locally and, inside a generated project, offers code-generation commands such as `create-controller`. It is shipped as GraalVM native binaries through GitHub releases, SDKMAN!, Homebrew and Chocolatey.

Main technologies: Java 25, Micronaut 5.2 (DI, HTTP, serde, OpenAPI), Rocker templates compiled at build time, Picocli + JLine, GraalVM native image, Gradle with `buildSrc` convention plugins, Spock tests, GitHub Actions.

## Context

```mermaid
flowchart LR
  dev["Developer"]
  ui["Launch UI (React,<br/>separate repo)"]
  subgraph repo["micronaut-starter"]
    core["starter-core<br/>generator engine"]
    api["starter-api + runtime shells<br/>Launch REST API"]
    cli["micronaut-cli<br/>mn executable"]
  end
  analytics["analytics service"]
  acme["ACME / Let's Encrypt"]
  central["Maven Central"]
  dev --> ui
  ui -->|"HTTP GET"| api
  dev -->|"curl"| api
  dev -->|"mn create-app"| cli
  api --> core
  cli --> core
  api -->|"POST /analytics/report"| analytics
  cli -->|"ACME commands"| acme
  repo -->|"publishes artifacts"| central
```

## Pages

- [Architecture](architecture.md) — C4-style view of micronaut-starter: the shared generator core, the Launch HTTP API with its five runtime shells, the mn CLI, and how Gradle modules map to them.
- [Interfaces](interfaces.md) — Everything crossing the repository boundary: Launch REST endpoints, published Maven artifacts, the mn CLI, deployed services, and consumed analytics/GitHub/ACME services, libraries and configuration.
- [starter-core (generator engine)](components/starter-core.md) — The micronaut-starter-core library: ProjectGenerator, ContextFactory, GeneratorContext, options enums, build model, Rocker templates and output handlers.
- [Feature system](components/feature-system.md) — How Feature beans are discovered, filtered per application type, added by default, resolved, validated and applied to a GeneratorContext; how to add a new feature.
- [starter-api (Launch HTTP API)](components/starter-api.md) — The Micronaut Launch REST API: controllers for application types, features, ZIP creation, preview, diff and select options, plus the analytics event hook and StarterConfiguration.
- [Runtime shells for the Launch API](components/runtime-shells.md) — The five deployable packagings of starter-api (Netty server on Cloud Run with Docker image micronaut-starter, Servlet/Jetty, AWS Lambda, Azure Functions, Google Cloud Functions) and their configuration.
- [starter-cli (mn command line)](components/starter-cli.md) — The mn CLI (Gradle project micronaut-cli): project creation commands, context-sensitive code-generation commands driven by micronaut-cli.yml, interactive shell, ACME helpers and native packaging.
- [Runtime flows](flows.md) — Sequence diagrams for downloading a project ZIP from Launch (with analytics), previewing and diffing, mn create-app, and running a code-gen command inside a generated project.
- [Development, testing and release](development.md) — Building with Gradle and Java 25, buildSrc convention plugins and generated sources, test module layout, GitHub Actions CI, snapshot deployments and the multi-channel release pipeline.
- [Glossary](glossary.md) — Definitions of project-specific terms: Launch, starter, feature, default/one-of/community feature, application type, generator context, output handler, micronaut-cli.yml, Pyronaut, runtime shell.
