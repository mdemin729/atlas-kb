---
title: starter-cli (the mn command)
summary: The picocli-based mn executable: create-* commands, code-generation commands inside a project, interactive shell, native image and distribution channels.
order: 40
sources:
  - starter-cli/build.gradle
  - starter-cli/src/main/java/io/micronaut/starter/cli/MicronautStarter.java
  - starter-cli/src/main/java/io/micronaut/starter/cli/command/CreateCommand.java
  - settings.gradle
---

# starter-cli (the `mn` command)

The directory `starter-cli` is renamed to project `micronaut-cli` in `settings.gradle` (`project(':starter-cli').name = "micronaut-cli"`). Main class `io.micronaut.starter.cli.MicronautStarter`; start script and native image are named `mn` / `application name 'mn'` (`starter-cli/build.gradle`).

## Entry and command wiring

- `main`: with no arguments it starts `InteractiveShell` (JLine); otherwise executes the arguments and exits with the return code.
- Each execution starts an `ApplicationContext` (`deduceEnvironment(false)`) and builds a picocli `CommandLine` with `MicronautFactory` so commands are Micronaut beans.
- Top-level subcommands (`MicronautStarter.java`): `create-app`, `create-chatbot`, `create-cli-app`, `create-function-app`, `create-grpc-app`, `create-messaging-app`, plus builder commands (`CreateBuilderCommand`, `CreateLambdaBuilderCommand`).
- **Context-sensitive commands.** `CodeGenConfig.load` reads project config (`micronaut-cli.yml`, written by the generator); every `CodeGenCommand` bean whose `applies()` is true is added as a subcommand. These are `create-controller`, `create-bean`, `create-job`, `create-test`, `create-client`, `create-repository`, `create-command`, `create-grpc-service`, `create-proto-service`, `create-websocket-server/client`, Kafka/JMS/MQTT/NATS/RabbitMQ producer and listener commands, `create-acme-account`, `create-key`, `deactivate-acme-account`, `feature-diff`, and `update-cli-config`.
- `CreateCommand` options: `-l/--lang`, `-t/--test`, `-b/--build`, `-i/--inplace`, `--list-features`, `--jdk/--java-version`, plus a hidden `--framework`. It builds `Options`, calls `ProjectGenerator.generate` with `FileSystemOutputHandler` and prints "Application created at ...".

## Build and distribution

- GraalVM native image (`graalvmNative`, image name `mn`; `-Pmusl` builds static musl). Snapshot workflows build Linux, macOS and Windows binaries (`.github/workflows/mn-*-snapshot.yml`).
- `sdkman` block publishes to SDKMAN candidate `micronaut` using zips from GitHub Releases (`mn-linux-amd64`, `mn-darwin-aarch64`, `mn-darwin-amd64`, `mn-win-amd64`); credentials come from `GVM_SDKVENDOR_KEY` / `GVM_SDKVENDOR_TOKEN`.
- `chocolatey/` holds the Windows package (`micronaut.nuspec`).
- Man page and shell completion are produced by buildSrc tasks (`GenerateManpageAsciidoc`, `PicocliBuildCompletionTask`).
- `slf4j-nop` is used so the CLI is silent about logging; `starter-api` excludes it.
