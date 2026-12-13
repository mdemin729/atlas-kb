---
title: Development, build and release
summary: Gradle build, test-suite subprojects, CI workflow, publishing and docs for micronaut-aws.
order: 80
sources:
  - settings.gradle.kts
  - gradle.properties
  - .github/workflows/gradle.yml
  - README.md
  - aws-bom/build.gradle.kts
---

# Development, build and release

## Build

- Gradle multi-project (`rootProject.name = "aws-parent"`) using the Micronaut shared settings plugin `io.micronaut.build.shared.settings` 8.0.1 and `buildSrc` convention plugin `io.micronaut.build.internal.aws-module`. Version catalogs are imported from micronaut-core and from discovery-client, groovy, mongodb, reactor, serde, servlet, security, views and validation (`settings.gradle.kts`). Typed project accessors are enabled.
- Run everything: `./gradlew check`. CI runs `./gradlew check jacocoReport --no-daemon --continue` on Java 25 with GraalVM (`.github/workflows/gradle.yml`); `.sdkmanrc` pins the local JDK.
- Binary compatibility reports are uploaded as artifacts by CI.

## Test suites

Non-published `test-suite*` projects cover: Groovy and Kotlin compatibility, each SDK v2 HTTP client (`test-suite-groovy-aws-sdk-v2-http-client-{apache4,apache5,crt,netty,urlconnection}`), S3 (`test-suite-s3`), GraalVM native (`test-suite-graal`, `test-suite-graal-logging`), Lambda events with Jackson and serde, function client (Java/Groovy/Kotlin), and the Micronaut HTTP server TCK against the proxy (`test-suite-http-server-tck-function-aws-api-gateway-proxy-{alb,payloadv1,payloadv2}` and `...-api-proxy-test`). Which of them need Docker/Testcontainers was not determined (CI sets `TESTCONTAINERS_RYUK_DISABLED`).

## Release and docs

Pushes to `master` and `N.N.x` branches publish snapshots (`publishToSonatype`) and the AsciiDoc guide (`src/main/docs/guide`) to GitHub Pages. Releases are made by publishing the draft GitHub release with a tag beginning `v` (`README.md`), handled by `release.yml`/`central-sync.yml`. Workflow files are synced from `micronaut-project-template`; don't edit them here. Dependency updates come from `.github/renovate.json`. `aws-bom` publishes a BOM for the modules.

See [Architecture](architecture.md).
