---
title: Runtime flows
summary: Sequence diagrams for downloading a project ZIP from Launch (with analytics), previewing/diffing, mn create-app, and running a code-gen command inside a generated project.
order: 80
sources:
  - starter-api/src/main/java/io/micronaut/starter/api/create/zip/ZipCreateController.java
  - starter-api/src/main/java/io/micronaut/starter/api/create/AbstractCreateController.java
  - starter-api/src/main/java/io/micronaut/starter/api/analytics/GenerationListener.java
  - starter-api/src/main/java/io/micronaut/starter/api/preview/PreviewController.java
  - starter-core/src/main/java/io/micronaut/starter/application/generator/DefaultProjectGenerator.java
  - starter-core/src/main/java/io/micronaut/starter/application/ContextFactory.java
  - starter-core/src/main/java/io/micronaut/starter/diff/FeatureDiffer.java
  - starter-cli/src/main/java/io/micronaut/starter/cli/MicronautStarter.java
  - starter-cli/src/main/java/io/micronaut/starter/cli/command/CreateCommand.java
---

# Runtime flows

## 1. Download a project ZIP from Launch

`GET /create/default/com.example.demo?features=data-jdbc&lang=java&build=gradle_kotlin` (or `GET /demo.zip`).

```mermaid
sequenceDiagram
  participant client as Launch UI or curl
  participant zip as ZipCreateController
  participant gen as DefaultProjectGenerator
  participant cf as ContextFactory
  participant bus as ApplicationEventPublisher
  participant gl as GenerationListener
  participant an as AnalyticsClient
  client->>zip: GET /create/type/name with query params
  zip->>zip: NameUtils.parse name, defaults from Language
  zip->>gen: createGeneratorContext
  gen->>cf: createFeatureContext then createGeneratorContext
  cf-->>gen: GeneratorContext with final features
  zip->>bus: publish ApplicationGeneratingEvent
  bus->>gl: onApplicationGenerated
  gl->>an: POST /analytics/report async
  zip-->>client: 201 Created, Content-Disposition attachment
  zip->>gen: generate into ZipOutputHandler on response stream
  gen->>gen: applyFeatures and render templates
  gen-->>client: ZIP bytes streamed
```

Walkthrough:

1. The controller (on the blocking executor) parses the name and builds `Options`; missing values come from `Language.getDefaults()` and `MicronautJdkVersionConfiguration.DEFAULT_OPTION`. The OS is derived from `User-Agent`.
2. `ContextFactory` resolves feature names, adds default features, processes and validates them. Any `IllegalArgumentException` becomes HTTP 400 before a response is started.
3. An `ApplicationGeneratingEvent` is published. If the Netty shell has `micronaut.http.services.analytics` configured, `GenerationListener` sends the `Generated` summary to `POST /analytics/report`; failures are only logged.
4. The response (201) carries a `Writable`; when the server writes it, `DefaultProjectGenerator.generate` applies features and renders all templates straight into a `ZipOutputHandler` wrapping the output stream. Rendering errors at this point surface as an `IOException` mid-stream.

## 2. Preview and diff

```mermaid
sequenceDiagram
  participant client as Launch UI
  participant pc as PreviewController
  participant dc as DiffController
  participant fd as FeatureDiffer
  participant gen as DefaultProjectGenerator
  client->>pc: GET /preview/type/name
  pc->>gen: generate into MapOutputHandler
  gen-->>pc: map of path to content
  pc-->>client: PreviewDTO JSON
  client->>dc: GET /diff/type/feature/feature
  dc->>gen: createGeneratorContext with one feature
  dc->>fd: produceDiff
  fd->>gen: generate base project with no features
  fd->>gen: generate project with the context
  fd-->>dc: unified diff lines
  dc-->>client: text/plain diff
```

Preview and diff never publish `ApplicationGeneratingEvent`, so they are not reported to analytics. The diff's base project still contains default features; only the explicitly selected ones are removed.

## 3. `mn create-app`

```mermaid
sequenceDiagram
  participant user as Developer shell
  participant main as MicronautStarter
  participant ctx as ApplicationContext
  participant cmd as CreateAppCommand
  participant gen as DefaultProjectGenerator
  participant fs as FileSystemOutputHandler
  user->>main: mn create-app demo -f data-jdbc
  main->>ctx: start, deduceEnvironment false
  main->>main: build CommandLine with MicronautFactory
  main->>main: load micronaut-cli.yml if present
  main->>cmd: execute
  cmd->>gen: generate with Options and selected features
  gen->>fs: write templates under ./demo
  cmd-->>user: Application created at path
```

Without arguments `mn` starts the interactive shell and repeats this per line. `--list-features` short-circuits generation and prints `ListFeatures` output.

## 4. Code generation inside a generated project

1. A generated Micronaut project contains `micronaut-cli.yml` (added by `DefaultProjectGenerator` for the Micronaut framework) recording type, package, language, build, test framework and features.
2. Running `mn` in that directory makes `CodeGenConfig.load` read the file; every `CodeGenCommand` bean is created with the config and kept if `applies()` is true.
3. E.g. `mn create-controller Book` renders `src/main/java/<package>/BookController.java` (and a test) via Rocker; existing files are skipped unless `-f` is given.
4. If the file is in the legacy format, only `update-cli-config` applies, which rewrites it in the current format.
