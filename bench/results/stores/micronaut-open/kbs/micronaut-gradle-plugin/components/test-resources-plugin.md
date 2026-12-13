---
title: Test Resources plugin
summary: How io.micronaut.test-resources starts, shares and stops the Micronaut Test Resources server and wires it into test, run, GraalVM and AOT tasks.
order: 40
sources:
  - test-resources-plugin/src/main/java/io/micronaut/gradle/testresources/MicronautTestResourcesPlugin.java
  - test-resources-plugin/build.gradle
---

# Test Resources plugin

## Responsibility

Manages the lifecycle of the Micronaut Test Resources server (a separate JVM process that provisions e.g. containers for databases) and passes its connection parameters to every `Test` and `JavaExec` task. Plugin ids: `io.micronaut.test-resources` (the producer, which owns the server) and `io.micronaut.test-resources-consumer` (`MicronautTestResourcesConsumerPlugin`, for projects sharing a server defined elsewhere in a multi-project build, via the `testresourcesSettingsElements` outgoing configuration with usage `micronaut.test.resources`).

## Structure (`MicronautTestResourcesPlugin`)

| Element | Name |
|---|---|
| Tasks | `startTestResourcesService` (standalone), `internalStartTestResourcesService` (`StartTestResourcesService`), `stopTestResourcesService` |
| Configurations | `testResourcesService` (server classpath), `testResourcesClient`, `testresourcesSettingsElements` |
| Source set | `testResources` (user-provided custom resources) |
| Extension | `micronaut.testResources` (`TestResourcesConfiguration`) |
| Settings dir | `.micronaut/test-resources/test-resources-settings`, or a shared per-user dir when sharing is on |

Defaults: `enabled` is true unless IntelliJ sync is active (`idea.sync.active`); `version` defaults to the version baked into `VersionInfo` (`micronaut-testresources` 4.3.1 in `gradle/libs.versions.toml`); `clientTimeout` 60 s; `inferClasspath` true. The shared-server flag is read from Gradle property or system property `shared.test.resources`, or env `SHARED_TEST_RESOURCES`; the namespace from `SHARED_TEST_RESOURCES_NAMESPACE`; a fixed port from system property `micronaut.test-resources.server.port`.

## Behaviour worth knowing

- **Classpath inference.** The server classpath is computed from the project's resolved `runtimeClasspath` (`TestResourcesClasspath.inferTestResourcesClasspath`) so only the needed `io.micronaut.testresources:micronaut-test-resources-*` modules are loaded; extras via `additionalModules`.
- **Thin vs fat server.** If `micronaut-test-resources-server-thin` is resolved, the thin classpath is used; otherwise the fat `micronaut-test-resources-server` classpath.
- **Access token.** A random UUID is generated per build and handed to the server.
- **Stop at end.** A stop file plus a `BuildSessionLifecycleListener` (reflectively obtained from Gradle internals, `configureServiceReset`) stops the server when the build session ends, unless it is shared/standalone.
- **Version guard.** `assertMinimalVersion` fails the build if the configured test-resources version is older than the plugin's own.
- **Integrations.** `TestResourcesGraalVM` and `TestResourcesAOT` are applied when `org.graalvm.buildtools.native` / `io.micronaut.aot` are present.
- Server connection is passed as JVM arguments through `ServerConnectionParametersProvider`.
