---
title: Runtime flows
summary: Sequence diagrams for downloading a generated project via the Launch API (with analytics) and for creating one with the mn CLI.
order: 60
sources:
  - starter-api/src/main/java/io/micronaut/starter/api/create/AbstractCreateController.java
  - starter-api/src/main/java/io/micronaut/starter/api/create/zip/ZipCreateController.java
  - starter-api/src/main/java/io/micronaut/starter/api/analytics/GenerationListener.java
  - starter-core/src/main/java/io/micronaut/starter/application/generator/DefaultProjectGenerator.java
  - starter-cli/src/main/java/io/micronaut/starter/cli/command/CreateCommand.java
---

# Runtime flows

## Download a project from the API

```mermaid
sequenceDiagram
    participant client as Client (UI or curl)
    participant zip as ZipCreateController
    participant gen as DefaultProjectGenerator
    participant ctx as ContextFactory
    participant lis as GenerationListener
    participant an as analytics service
    client->>zip: GET /create/default/demo?features=...
    zip->>gen: createGeneratorContext(type, project, options, os, features)
    gen->>ctx: createFeatureContext and createGeneratorContext
    ctx-->>gen: GeneratorContext
    zip-)lis: ApplicationGeneratingEvent
    lis-)an: POST /analytics/report (Generated)
    zip-->>client: 201 Writable
    client->>zip: response body is written
    zip->>gen: generate(type, project, ZipOutputHandler, context)
    gen-->>client: zip stream of rendered templates
```

Notes: validation happens before the response is created, so a bad name or unknown feature yields 400. The event is published synchronously but analytics reporting is asynchronous and failures are only logged. The zip itself is produced lazily while the body is written (`Writable.writeTo`), on the blocking executor.

## Create a project with `mn`

```mermaid
sequenceDiagram
    participant user as Developer
    participant main as MicronautStarter
    participant cmd as CreateAppCommand
    participant gen as DefaultProjectGenerator
    participant fs as FileSystemOutputHandler
    user->>main: mn create-app demo --build=gradle
    main->>main: start ApplicationContext and build picocli CommandLine
    main->>cmd: execute
    cmd->>gen: generate(type, project, options, os, features, handler, console)
    gen->>gen: createGeneratorContext, applyFeatures
    gen->>fs: write each rendered template
    cmd-->>user: Application created at path
```

With `--list-features`, `ListFeatures` prints the features available for the type and options instead. Inside an existing project, `CodeGenConfig` (from `micronaut-cli.yml`) decides which code generation commands are added.

## Feature selection internals

1. Names are resolved against `AvailableFeatures` for the type.
2. Default features are added; language, build tool and test framework are inferred.
3. `processSelectedFeatures` lets features add or exclude others.
4. Validators run, then `apply` runs per feature ordered by `FeaturePhase`.
