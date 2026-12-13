---
title: starter-cli (mn command line)
summary: The mn CLI (Gradle project micronaut-cli) - project creation commands, context-sensitive code-generation commands driven by micronaut-cli.yml, interactive shell, ACME helpers and native packaging.
order: 70
sources:
  - starter-cli/build.gradle
  - buildSrc/src/main/groovy/io.micronaut.internal.build.starter-cli-module.gradle
  - starter-cli/src/main/java/io/micronaut/starter/cli/MicronautStarter.java
  - starter-cli/src/main/java/io/micronaut/starter/cli/CodeGenConfig.java
  - starter-cli/src/main/java/io/micronaut/starter/cli/CommonOptionsMixin.java
  - starter-cli/src/main/java/io/micronaut/starter/cli/command/CreateCommand.java
  - starter-cli/src/main/java/io/micronaut/starter/cli/command/CodeGenCommand.java
  - starter-cli/src/main/java/io/micronaut/starter/cli/config/UpdateCliConfigCommand.java
  - starter-cli/src/main/java/io/micronaut/starter/cli/feature/acme/AcmeServerOption.java
  - starter-cli/src/main/java/io/micronaut/starter/cli/feature/server/controller/CreateControllerCommand.java
---

# starter-cli (mn command line)

The directory `starter-cli` is the Gradle project `:micronaut-cli` (renamed in `settings.gradle`). It builds the `mn` executable — as a JVM distribution (`micronaut-cli-<version>.zip`, start script `mn`) and as a GraalVM native image named `mn`. Main class: `io.micronaut.starter.cli.MicronautStarter`. It uses Picocli 4.7.7 (forced to a single version), `picocli-shell-jline3`, `jansi`, `jline`, `acme4j` and depends on `starter-core` (`starter-cli/build.gradle`).

## Startup

`MicronautStarter.main` (`starter-cli/src/main/java/io/micronaut/starter/cli/MicronautStarter.java`):

- **No arguments** → starts `InteractiveShell` (JLine) that re-executes each typed line.
- **Arguments** → `execute(args)` and `System.exit` with the return code.

Each execution starts a fresh Micronaut `ApplicationContext` (`deduceEnvironment(false)`), obtains the `MicronautStarter` command bean and wraps it in a Picocli `CommandLine` with `MicronautFactory` so subcommands are DI beans. Exceptions print the message, plus the stack trace with `-x/--stacktrace`; exit code 1.

## Project creation commands

Always available; registered statically in `@Command(subcommands = ...)`.

| Command | Class | Application type / behaviour |
|---|---|---|
| `create-app NAME` | `CreateAppCommand` | `DEFAULT` |
| `create-cli-app NAME` | `CreateCliCommand` | `CLI` |
| `create-function-app NAME` | `CreateFunctionCommand` | `FUNCTION` |
| `create-grpc-app NAME` | `CreateGrpcCommand` | `GRPC` |
| `create-messaging-app NAME` | `CreateMessagingCommand` | `MESSAGING` |
| `create` | `CreateBuilderCommand` | Guided walk-through for any application type |
| `create-chatbot` | `CreateChatBotBuilderCommand` | Guided walk-through for a chat bot app |
| `create-aws-lambda` | `CreateLambdaBuilderCommand` | Guided walk-through for an AWS Lambda function |

Shared options from `CreateCommand` (`starter-cli/src/main/java/io/micronaut/starter/cli/command/CreateCommand.java`):

| Option | Meaning |
|---|---|
| `-l, --lang` | `Language` |
| `-t, --test` | `TestFramework` |
| `-b, --build` | `BuildTool` |
| `-f, --features` | Comma-separated features; completion candidates come from the matching `AvailableFeatures` bean |
| `--jdk, --java-version` | Target JDK; default `VersionInfo.getJavaVersion()` |
| `-i, --inplace` | Generate into the current directory |
| `--list-features` | Print available features instead of generating |
| `--framework` (hidden) | Defaults to `Options.FRAMEWORK_MICRONAUT` |

`CommonOptionsMixin` adds `-h/--help`, `-V/--version` (from `MicronautVersionProvider`), `-x/--stacktrace`, `-v/--verbose`.

Generation calls `ProjectGenerator.generate(...)` with a `FileSystemOutputHandler`; the command object itself is the `ConsoleOutput`, so feature warnings are shown to the user.

## Code-generation commands (inside a project)

When the current directory contains `micronaut-cli.yml` — written by every generated Micronaut project — `CodeGenConfig.load` parses it (application type, default package, test framework, source language, build tool, features). `MicronautStarter` then instantiates every `CodeGenCommand` bean with that config and registers those whose `applies()` returns true. Thus the visible commands depend on the project's features:

| Command | Typically applies when |
|---|---|
| `create-bean`, `create-job`, `create-test`, `create-client`, `create-command` | General purpose / picocli projects |
| `create-controller`, `create-websocket-server`, `create-websocket-client` | A `ServerFeature` is selected (see `CreateControllerCommand.applies`) |
| `create-repository` | A data feature, e.g. `data-jdbc`, is present |
| `create-grpc-service`, `create-proto-service` | gRPC projects |
| `create-kafka-listener`, `create-kafka-producer`, `create-rabbitmq-listener`, `create-rabbitmq-producer`, `create-nats-listener`, `create-nats-producer`, `create-jms-consumer`, `create-jms-producer`, `create-mqtt-publisher`, `create-mqtt-subscriber` | Corresponding messaging feature |
| `create-acme-account`, `create-key`, `deactivate-acme-account` | ACME / TLS helpers |
| `feature-diff --features ...` | Shows what adding features would change (uses `FeatureDiffer`) |
| `update-cli-config` | `micronaut-cli.yml` is in the legacy format (`config.isLegacy()`) |

The exact `applies()` condition of each command is in its class under `starter-cli/src/main/java/io/micronaut/starter/cli/feature/**` and `command/project/**`. Code-gen commands render Rocker templates through `TemplateRenderer`; existing files are skipped unless `-f/--force` is given.

## ACME helpers

`create-acme-account`, `create-key` and `deactivate-acme-account` use `acme4j`. `AcmeServerOption` lets the user give `-u/--url` or the shortcuts `--lets-encrypt-prod` (`https://acme-v02.api.letsencrypt.org/directory`) and `--lets-encrypt-staging` (`https://acme-staging-v02.api.letsencrypt.org/directory`). These are the only network calls the CLI makes in the code read; project generation is fully offline.

## Packaging and distribution

| Artifact | How it is built |
|---|---|
| JVM distribution `micronaut-cli-<version>.zip` | `./gradlew micronaut-cli:assemble`; includes generated bash completion (`buildCompletion` task) and `LICENSE` |
| `cli.jar` | `copyShadowJar` copies the shadow JAR to `build/libs/cli.jar` |
| Native `mn` | `./gradlew micronaut-cli:nativeCompile` (`-Pmusl` for static musl on Linux); `java.io.tmpdir` is redirected during compilation |
| Man pages | `generateManpageAsciiDoc` + `processManPages`, exposed via the `asciidocPages` configuration for the guide |
| SDKMAN! | `io.sdkman.vendors` plugin, candidate `micronaut`, per-platform ZIP URLs on GitHub releases; `sdkRelease` picks minor vs major release |
| Homebrew / Chocolatey | Updated by the release workflow (`micronaut-projects/homebrew-tap` `Casks/micronaut.rb`; `chocolatey/micronaut.nuspec`) |

Release ZIP names: `mn-linux-amd64-v<ver>.zip`, `mn-darwin-amd64-v<ver>.zip`, `mn-darwin-aarch64-v<ver>.zip`, `mn-win-amd64-v<ver>.zip`. See [Development](../development.md) for the pipeline.
