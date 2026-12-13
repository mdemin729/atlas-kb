---
title: Flows
summary: Sequence diagrams for the main scenarios - a module BOM upgrade landing in the platform, building the parent POM, generating the guide, and the release pipeline.
order: 60
sources:
  - .github/renovate.json
  - .github/workflows/gradle.yml
  - .github/workflows/release.yml
  - .github/workflows/central-sync.yml
  - build.gradle
  - platform/build.gradle.kts
  - buildSrc/src/main/kotlin/io.micronaut.build.internal.maven-pom.gradle.kts
  - MAINTAINING.md
---

# Flows

The repository has no runtime behaviour, so its "flows" are build and release scenarios.

## 1. A Micronaut module release reaches the platform

```mermaid
sequenceDiagram
    participant mod as Module repo (e.g. micronaut-data)
    participant central as Maven Central
    participant renovate as Renovate
    participant repo as micronaut-platform
    participant ci as Java CI (gradle.yml)
    mod->>central: publish io.micronaut.data:micronaut-data-bom 5.2.5
    renovate->>central: detect new micronaut-*-bom version
    renovate->>repo: PR bumping managed-micronaut-data in libs.versions.toml
    repo->>ci: pull_request event
    ci->>ci: ./gradlew check jacocoReport
    Note over ci: checkBom, catalog compatibility vs baseline, migration-impact and guide verification
    alt patch or minor update and all checks pass
        renovate->>repo: automerge the PR
    else major update or failure
        repo->>repo: maintainer review
    end
```

`.github/renovate.json` groups each `io.micronaut*:micronaut-*-bom` package into its own PR, scheduled "at any time" with no hourly limit, and auto-merges patch and minor updates (with `platformAutomerge: false`, Renovate checks the status itself). Commits such as `managed-micronaut-core = "5.2.30"` in the git history are these updates. `MAINTAINING.md` also describes a second updater run by the `micronaut-build` bot (Gradle Use Latest Versions Plugin).

If the new module BOM drops an alias that the previous platform release exposed, catalog compatibility fails until a maintainer adds an accepted regression and a TSV row (see [Platform BOM and catalog](components/platform-bom.md#accepted-regressions)).

## 2. Building the parent POM

```mermaid
sequenceDiagram
    participant gradle as Gradle
    participant conv as maven-pom convention plugin
    participant gen as generatePomFileForParentPublication
    participant rw as rewritePomFile
    participant res as Artifact resolution
    gradle->>conv: afterEvaluate
    conv->>conv: copy parent.* catalog versions into pomProperties
    conv->>conv: tokenReplacements version = project version
    gradle->>gen: run
    gen-->>rw: finalizedBy
    rw->>rw: parse parent/src/pom-template.xml
    rw->>rw: replace version tokens
    rw->>res: resolve micronaut-grpc-bom and micronaut-picocli-bom POMs
    res-->>rw: POM properties
    rw->>rw: append name.version properties and non micronaut.* BOM properties
    rw->>gradle: overwrite build/publications/parent/pom-default.xml
```

Publishing and signing tasks for the `parent` publication depend on `rewritePomFile`, so the rewritten file is what gets published. Details: [Parent POM](components/parent-pom.md).

## 3. Generating the guide

```mermaid
sequenceDiagram
    participant dev as Developer or CI
    participant pg as publishGuide
    participant mdg as generateManagedDependenciesGuide
    participant plat as micronaut-platform generateCatalogAsToml
    participant parentPom as micronaut-parent rewritePomFile
    dev->>pg: ./gradlew docs
    pg->>mdg: dependsOn
    mdg->>plat: dependsOn
    plat-->>mdg: build/version-catalog/libs.versions.toml
    mdg->>parentPom: dependsOn
    parentPom-->>mdg: pom-default.xml
    mdg->>mdg: read root catalog, generated catalog, parent POM and template
    mdg->>mdg: validate sections and template properties, escape cells
    mdg-->>pg: build/generated/docs/managed-dependencies/managedDependencies.adoc
    pg->>pg: render src/main/docs/guide with managedDependenciesGuide include
```

The migration-impact appendix is not generated here: it is committed in `src/main/docs/guide/platform5MigrationImpact.adoc` and only verified by `check`. Refresh it with `./gradlew :micronaut-platform:updatePlatformMigrationImpactAppendix`.

## 4. Release

```mermaid
sequenceDiagram
    participant m as Maintainer
    participant gh as GitHub
    participant rel as release.yml
    participant son as Sonatype / Maven Central
    participant pages as gh-pages
    m->>gh: publish draft release with tag v5.2.10
    gh->>rel: release published
    rel->>rel: vulnerability-audit.sh (CycloneDX SBOM + OSV-Scanner)
    rel->>gh: pre-release sets projectVersion and pushes
    rel->>rel: ./gradlew docs
    rel->>son: ./gradlew publishToMavenCentral --publishing-type=AUTOMATIC
    par after publishing
        rel->>gh: SLSA provenance and artifacts.zip on the release
    and
        rel->>pages: publish guide for the version
    and
        rel->>gh: post-release sets next SNAPSHOT and milestones
    end
```

The vulnerability audit is advisory for `-M`/`-RC` tags and blocking otherwise. A red release run means nothing reached Maven Central; failures after publishing only produce warnings in the run summary. A separate manual workflow, `central-sync.yml` ("Maven Central Sync"), checks out `v<release_version>` and runs `publishToSonatype closeAndReleaseSonatypeStagingRepository`; `README.md` and `MAINTAINING.md` still describe triggering it after the release. Commits titled `[skip ci] Release v5.2.10` are produced by the pre-release step.
