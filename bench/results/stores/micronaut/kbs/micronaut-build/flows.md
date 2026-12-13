---
title: Runtime flows
summary: Sequence diagrams of how the plugins behave inside a consumer build - settings bootstrap, binary-compatibility check, and release publishing.
order: 45
sources:
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautSharedSettingsPlugin.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/compat/MicronautBinaryCompatibilityPlugin.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautPublishingPlugin.java
  - .github/workflows/release.yml
---

# Runtime flows

## 1. Settings bootstrap in a consumer build

```mermaid
sequenceDiagram
    participant g as Gradle
    participant s as MicronautSharedSettingsPlugin
    participant e as MicronautBuildSettingsExtension
    participant d as MicronautDevelocityPlugin
    g->>s: apply(settings)
    s->>e: construct (parse gradle/*.versions.toml)
    e-->>s: micronaut, micronaut-test, micronaut-logging versions
    s->>d: apply (unless develocity.enabled=false)
    d->>d: server develocity.micronaut.io, cache, scan tags
    g->>s: settingsEvaluated
    s->>s: optional rename of projects to micronaut-*
    s->>s: write micronaut-build-version into buildSrc and build-logic gradle.properties
    g->>s: projectsLoaded
    s->>s: set version and group on all projects
    s->>s: apply Nexus publish plugin if Sonatype credentials exist
```

Notes: Develocity is skipped when `projectGroup` does not start with `io.micronaut`. Remote cache push needs `GRADLE_ENTERPRISE_ACCESS_KEY` or `DEVELOCITY_ACCESS_KEY`, otherwise a warning is printed and push stays off.

## 2. `check` with binary compatibility

```mermaid
sequenceDiagram
    participant c as check
    participant f as findBaseline
    participant m as repo1.maven.org
    participant j as japiCmp
    c->>f: dependsOn japiCmp
    f->>m: fetch maven metadata for group and artifact
    m-->>f: released versions
    f->>f: write build/baseline.txt
    j->>j: resolve old jar in detached configuration
    j->>j: compare with runtimeClasspath and jar or shadowJar
    j->>j: apply config/accepted-api-changes.json
    j-->>c: report binary-compatibility-NAME.html
```

`findBaseline` is skipped when `baselineVersion` is set explicitly or compatibility is disabled; `japiCmp` fails with a clear message when no baseline resolved (notably the first configuration-cache run).

## 3. Release

```mermaid
sequenceDiagram
    participant gh as GitHub release
    participant w as release.yml
    participant gr as Gradle
    participant n as Sonatype staging
    gh->>w: release published
    w->>w: pre-release action
    w->>gr: publishToSonatype closeAndReleaseSonatypeStagingRepository
    gr->>gr: sign publications unless SNAPSHOT or skipSigning
    gr->>n: upload, close and release staging repo
    w->>w: post-release action on success
```
