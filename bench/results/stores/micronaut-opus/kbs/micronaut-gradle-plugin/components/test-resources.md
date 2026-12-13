---
title: Test Resources plugins
summary: How io.micronaut.test-resources starts, shares, reuses and stops the Micronaut Test Resources server, injects connection settings into tests and run tasks, and how the consumer plugin shares a server across projects.
order: 60
sources:
  - test-resources-plugin/build.gradle
  - test-resources-plugin/src/main/java/io/micronaut/gradle/testresources/MicronautTestResourcesPlugin.java
  - test-resources-plugin/src/main/java/io/micronaut/gradle/testresources/MicronautTestResourcesConsumerPlugin.java
  - test-resources-plugin/src/main/java/io/micronaut/gradle/testresources/StartTestResourcesService.java
  - test-resources-plugin/src/main/java/io/micronaut/gradle/testresources/ServerConnectionParametersProvider.java
  - test-resources-plugin/src/main/java/io/micronaut/gradle/testresources/TestResourcesConfiguration.java
  - test-resources-plugin/src/main/java/io/micronaut/gradle/testresources/internal/TestResourcesAOT.java
  - test-resources-plugin/src/main/java/io/micronaut/gradle/testresources/internal/TestResourcesGraalVM.java
---

# Test Resources plugins

Micronaut Test Resources provisions external resources (databases, brokers, …, typically via Testcontainers) on demand for tests and `run`. The application talks to a separate **test resources server** process; this module manages that process from Gradle. Most heavy lifting is delegated to `io.micronaut.testresources.buildtools` (`ServerUtils`, `TestResourcesClasspath`, `VersionInfo`) from `micronaut-test-resources-build-tools`.

## `io.micronaut.test-resources`

`MicronautTestResourcesPlugin` applies `java` and `MicronautBasePlugin`, then:

### Extension `micronaut.testResources`

| Property | Default | Notes |
|---|---|---|
| `enabled` | `true` (false during IntelliJ sync, `idea.sync.active`) | Disables start tasks and client deps |
| `version` | `VersionInfo.getVersion()` from build-tools | Must be ≥ that version (`assertMinimalVersion`) |
| `explicitPort` | system property `micronaut.test-resources.server.port` | |
| `inferClasspath` | `true` | Infers server modules from the resolved `runtimeClasspath` via `TestResourcesClasspath.inferTestResourcesClasspath` |
| `additionalModules` | empty | Adds `io.micronaut.testresources:micronaut-test-resources-<module>` |
| `clientTimeout` | 60 s | |
| `sharedServer` | Gradle prop / system prop `shared.test.resources`, env `SHARED_TEST_RESOURCES`, else false | Empty string means true |
| `sharedServerNamespace` | env `SHARED_TEST_RESOURCES_NAMESPACE` | |
| `serverIdleTimeoutMinutes`, `serverSystemProperties`, `serverEnvironment`, `debugServer`, `javaLauncher` (toolchain), `javaExecutable` | — | Passed to the start task |

### Configurations and source set

| Name | Kind | Content |
|---|---|---|
| `testResources` source set | — | Custom resolvers; compileOnly `micronaut-test-resources-server`, implementation `micronaut-test-resources-core` |
| `testResourcesService` | resolvable, extends `micronautBoms` | Server classpath: inferred modules + additional modules + `testResources` runtime classpath |
| `testResourcesClient` | declarable | `micronaut-test-resources-client`; `developmentOnly` and `testRuntimeOnly` extend it |
| `testresourcesSettingsElements` | consumable, usage `micronaut.test.resources` | Publishes the settings directory produced by the start task |

When `io.micronaut.testresources:micronaut-test-resources-server-thin` is in the resolved server graph, the server classpath keeps every library except the fat `micronaut-test-resources-server`; otherwise it is filtered with `TestResourcesClasspath.isDependencyAllowedOnServerClasspath` (`serverClasspath`, recently changed in commit "Use the thin Test Resources server when resolved").

### Tasks

| Task | Purpose |
|---|---|
| `internalStartTestResourcesService` (`StartTestResourcesService`) | Starts or reuses the server; writes connection settings to the settings directory |
| `startTestResourcesService` | User-facing; depends on the internal task. `--block` (`foreground`) keeps it in the foreground |
| `stopTestResourcesService` (`StopTestResourcesService`) | Stops the server identified by the settings directory |

Every `Test` and `JavaExec` task depends on the internal start task, takes the `testResources` runtime classpath as input, and gets a `ServerConnectionParametersProvider`, which reads `test-resources.properties` from the settings directory and emits `-Dmicronaut.test.resources.<key>=<value>` JVM args.

### Locations

- Settings directory: `.micronaut/test-resources/test-resources-settings` in the project dir, or `ServerUtils.getDefaultSharedSettingsPath(namespace)` when `sharedServer` is true.
- Port file: `.micronaut/test-resources/test-resources-port.txt`.
- Stop file: `build/test-resources/<uuid>`; CDS dir: `build/test-resources/cds`.

## Server lifecycle

```mermaid
sequenceDiagram
  participant user as Gradle invocation
  participant start as internalStartTestResourcesService
  participant utils as ServerUtils (build-tools)
  participant server as Test resources server JVM
  participant test as test or run task
  participant hook as BuildSessionLifecycleListener
  user->>start: execute (dependency of test/run)
  start->>start: canReuseExistingServer(settings dir or port file)
  alt server already listening
    start-->>user: skip start
  else no live server
    start->>start: write stop file (true unless standalone)
    start->>utils: startOrConnectToExistingServer(port, settings, token, classpath)
    utils->>server: javaexec in background thread
    server-->>utils: port written to port file
    utils-->>start: settings written (test-resources.properties)
  end
  test->>test: ServerConnectionParametersProvider adds -Dmicronaut.test.resources.*
  test->>server: client resolves resources
  user->>hook: build session completes
  hook->>hook: read stop file
  opt stop file says true
    hook->>utils: stopServer(settings dir)
  end
```

Key points:

- **Standalone mode** = `sharedServer` true, or the only requested task is `startTestResourcesService`. The stop file then contains `false`, so the server survives the build session (`StartTestResourcesService.startService`).
- Otherwise the server lives for one build session, including continuous builds: the listener is attached to the session-level `ListenerManager` via reflection on its private `parent` field (`configureServiceReset`), which is brittle across Gradle versions.
- A random UUID access token is generated per configuration and passed to the server.

## Integrations

- **GraalVM** (`org.graalvm.buildtools.native` applied): `TestResourcesGraalVM.configure` wires the client and start task into native test/run (details not expanded here).
- **AOT** (`io.micronaut.aot` applied): `TestResourcesAOT.configure` makes `optimizedRuntimeClasspath` extend the client configuration and appends `io.micronaut.testresources.core.TestResourcesResolver` to the AOT `service.types` property.
- **IntelliJ**: synthetic run tasks ending in `.main()` get `developmentOnly` added to their classpath.

## `io.micronaut.test-resources-consumer`

`MicronautTestResourcesConsumerPlugin` lets a project use a server owned by another project in the same build:

1. Creates a declarable `testResourcesService` configuration that accepts **only project dependencies** (otherwise `InvalidUserDataException`) and tags them with usage `micronaut.test.resources`.
2. `copyTestResourceServerConfig` copies the producer's `test-resources.properties` into `build/test-resources-server-config`.
3. `Test` tasks and the `run` task (when `java-application` is applied) get a `ServerConnectionParametersProvider` pointing at that directory.
4. When `io.micronaut.component` is applied, `developmentOnly` and `testRuntimeOnly` extend `testResourcesService`.

Samples: `samples/test-resources/multiproject`, `samples/test-resources/isolated-multiproject`, `samples/test-resources/custom-test-resource`, `samples/test-resources/data-mysql`.
