---
title: Publishing and binary compatibility
summary: How Micronaut modules are published (POM metadata, signing, Build/External repos, Nexus staging, Maven Central Publisher API bundle) and how japicmp-based binary compatibility checks find and compare a baseline.
order: 60
sources:
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautPublishingPlugin.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautParentPublishingPlugin.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MavenCentralPublishTask.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/SonatypeConfigurationPlugin.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/compat/MicronautBinaryCompatibilityPlugin.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/compat/FindBaselineTask.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/compat/AcceptedApiChangesRule.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/compat/InternalMicronautTypeRule.java
---

# Publishing and binary compatibility

## Module publishing — `io.micronaut.build.internal.publishing`

`MicronautPublishingPlugin` (`micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautPublishingPlugin.java`) is applied by `base-module` and `bom`.

### Opt-out
Publishing is skipped when the `micronautPublish` property is `false`, or — when the property is absent — when the project name contains `doc` (but not `adoc`) or `example`.

### What it configures
- `maven-publish`; for `java-base` projects, sources and javadoc jars (duplicates excluded). While the build is "in migration" (system property `strictBuild` absent) javadoc failures don't fail the build.
- POM metadata for every Maven publication from root `gradle.properties`: `title` → name, `projectDesc`, `projectUrl`, Apache 2.0 license, SCM `scm:git@github.com:<githubSlug>.git`, developers from comma-separated `developers`. Non-Maven publications throw.
- Repositories: `Build` → `<root>/build/repo` (always), and `External` when system property `io.micronaut.publishing.uri` is set (with optional username/password/allowInsecureProtocol).
- Unless `java-gradle-plugin` is applied, a `maven` publication with artifactId `micronaut-<project>` from the `java` component, with resolved version mapping; and the generated POM is embedded as `META-INF/maven/<group>/<artifactId>/pom.xml` in `jar`/`shadowJar` "so that automated vulnerability scanners are happy".
- A `preReleaseCheck` lifecycle task.
- Signing: `signing.keyId`/`signing.password` from `GPG_KEY_ID`/`GPG_PASSWORD`; key ring `secring.gpg` in the root dir or `~/.gnupg/secring.gpg`. The `signing` plugin is applied only when Sonatype credentials **and** a key ID exist; signing is skipped for `-SNAPSHOT` versions and with `-PskipSigning`; `-Psigning.useGpg` uses the gpg command.
- `InitializeNexusStagingRepository` runs after `Sign` tasks so a signing failure doesn't open an empty staging repository.

Nexus staging itself (`io.github.gradle-nexus.publish-plugin` on the root project) is configured by the settings plugin — see [Settings plugins](settings-plugins.md).

### OSS Index — `SonatypeConfigurationPlugin`
Applies `org.sonatype.gradle.plugins.scan` and sets credentials from `OSS_INDEX_USERNAME`/`OSS_INDEX_PASSWORD` (or system props) if present.

## Root bundle publishing — `io.micronaut.build.internal.parent-publishing`

`MicronautParentPublishingPlugin` must be on the root project (throws otherwise) and does nothing for `-SNAPSHOT` versions. It registers:

| Task | Behaviour |
|---|---|
| `cleanRepo` | Deletes `build/repo` |
| `prepareBundle` (`Tar`, gzip) | Depends on every subproject's `publishAllPublicationsToBuildRepository`, archives `build/repo` to `build/maven-bundle/<root>-maven-bundle-<version>.tar.gz` |
| `publishToMavenCentral` (`MavenCentralPublishTask`) | Uploads the bundle |

`MavenCentralPublishTask` (`micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MavenCentralPublishTask.java:64`) POSTs a multipart `bundle` to `https://central.sonatype.com/api/v1/publisher/upload?publishingType=<USER_MANAGED|AUTOMATIC>` with `Authorization: Bearer base64(username:password)` (credentials from `SONATYPE_USERNAME`/`SONATYPE_PASSWORD`). The response body is the deployment ID; it then polls `POST /api/v1/publisher/status?id=…` every 30 s, up to 100 times, succeeding on `COMPLETE`/`PUBLISHED` and failing on `FAILED`. A non-2xx status response only logs a warning. The default publishing type is `USER_MANAGED` (a human releases in the Central portal); `--publishing-type AUTOMATIC` overrides it.

## Binary compatibility — `io.micronaut.build.internal.binary-compatibility-check`

`MicronautBinaryCompatibilityPlugin` creates `micronautBuild.binaryCompatibility` (`enabled`, `baselineVersion`, `acceptedRegressionsFile` defaulting to root `config/accepted-api-changes.json`). It acts only on projects that also apply the publishing plugin.

```mermaid
flowchart LR
    meta["repo1.maven.org<br/>maven-metadata.xml"]
    find["findBaseline<br/>FindBaselineTask"]
    txt["build/baseline.txt"]
    old["detached config<br/>group:artifact:baseline"]
    jar["jar or shadowJar"]
    japi["japiCmp<br/>JapicmpTask"]
    rules["rules: InternalMicronautTypeRule,<br/>JavaBridgeAndSyntheticRule,<br/>InternalAnnotation*Rule,<br/>AcceptedApiChangesRule"]
    report["binary-compatibility-NAME.html"]

    meta --> find
    find --> txt
    txt --> old
    old --> japi
    jar --> japi
    rules --> japi
    japi --> report
```

### Finding the baseline
`FindBaselineTask` (`micronaut-gradle-plugins/src/main/java/io/micronaut/build/compat/FindBaselineTask.java`) downloads `<baseRepository>/<group path>/<artifactId>/maven-metadata.xml` (base `https://repo1.maven.org/maven2`) through the shared `ExternalURLService` (per-host locking, response cache, retries: `micronaut.build.findBaseline.maxAttempts`, default 4, 2 s doubling backoff). It strips any qualifier from the current version, picks the previous release with `MavenMetadataVersionHelper.findPreviousReleaseFor`, and writes it to `build/baseline.txt`. The task is cacheable with a timestamp input rounded to the hour, so metadata is refetched at most hourly. It is skipped when `baselineVersion` is set explicitly; it fails if no previous version exists.

### Comparing (`japiCmp`)
- New classpath: `runtimeClasspath`; new archive: `shadowJar` if present, else `jar`.
- Old classpath/archive: detached configurations created through Gradle's internal `ProjectInternal.newDetachedResolver()` — a workaround so that a previous version of the *same* project can be resolved. The detached resolver copies the project's repositories just before resolution and registers `BundlingCompatibilityRule`/`BundlingDisambiguationRule` to accept shaded/embedded variants as a normal Java project would.
- The baseline dependency is realised lazily from `findBaseline`'s output; if nothing resolved (e.g. configuration-cache ordering on a fresh checkout) the task fails with a "run the build again" message.
- Rich report rules: errors on `io.micronaut…internal…` types or `@Internal`-annotated members are downgraded to warnings (`InternalMicronautTypeRule`, `InternalAnnotationCollectorRule`/`PostProcessRule`); bridge/synthetic members are handled by `JavaBridgeAndSyntheticRule`; entries in `accepted-api-changes.json` are accepted by `AcceptedApiChangesRule` (the file's contents, not its path, are passed to keep the task relocatable).
- `check` depends on `japiCmp`. If `findBaseline` is disabled and no `baselineVersion` is set, `japiCmp` is skipped rather than failing.

### BOM projects
Instead of `japiCmp`, BOMs get `checkVersionCatalogCompatibility` comparing the generated TOML with the baseline's `@toml` artifact — see [BOM and version catalogs](bom-and-catalogs.md#catalog-compatibility).
