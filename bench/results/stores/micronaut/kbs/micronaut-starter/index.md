---
title: micronaut-starter
summary: Micronaut Starter generates Micronaut projects through the mn CLI and the Micronaut Launch REST API, both built on a shared feature-based generator library.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
---

# micronaut-starter

Micronaut Starter (a.k.a. Micronaut Launch) generates Micronaut applications: build files (Gradle or Maven), sources in Java, Kotlin or Groovy, configuration, tests and CI files, for application types `default`, `cli`, `function`, `grpc` and `messaging`. Users choose language, build tool, test framework, JDK and a set of named features.

The same generator (`starter-core`) is exposed through the `mn` command line tool (`starter-cli`, also a GraalVM native image) and through a stateless HTTP API (`starter-api`) that powers `launch.micronaut.io` and the separate React UI. The API can run on Netty, a servlet container, AWS Lambda, Google Cloud Functions or Azure Functions. `starter-core` is also published as a library, and `starter-aws-cdk` provides a CDK helper.

Technologies: Java 25, Gradle with convention plugins, Micronaut 5.2.x, Rocker templates, picocli, GraalVM native image, Spock tests.

```mermaid
flowchart LR
    user["Developer / UI / curl"] --> cli["mn CLI"]
    user --> api["Launch API"]
    cli --> core["starter-core generator"]
    api --> core
    api -.->|"optional"| analytics["analytics service"]
    core -.-> github["GitHub API"]
```

## Pages

- [Architecture](architecture.md): modules, dependencies, design decisions and directory layout.
- [Interfaces](interfaces.md): REST endpoints, CLI, published package, and consumed services (GitHub, analytics).
- [starter-core](components/starter-core.md): feature model and generation pipeline.
- [starter-api](components/starter-api.md): Launch REST API controllers, defaults, analytics hook.
- [starter-cli](components/starter-cli.md): the `mn` command, subcommands and distribution.
- [Deployment shells](components/deployment-shells.md): Netty, servlet, Lambda, GCP, Azure shells and the AWS CDK helper.
- [Runtime flows](flows.md): sequence diagrams for API zip download and CLI creation.
- [Development](development.md): build, test, CI and release.
- [Glossary](glossary.md): project terms.
