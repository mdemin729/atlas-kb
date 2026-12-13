---
title: Development
summary: How micronaut-reactor is built, tested, documented and released - Gradle layout, convention plugins, test projects and CI workflows.
order: 50
sources:
  - settings.gradle
  - build.gradle
  - gradle.properties
  - buildSrc/build.gradle
  - .github/workflows/gradle.yml
---
# Development

- **Build:** Gradle with the wrapper (`gradle/wrapper`). The shared Micronaut settings plugin `io.micronaut.build.shared.settings` 8.1.2 is applied in `settings.gradle`. The root project is `reactor-parent`. Build caching is on (`gradle.properties`). Typical commands are `./gradlew build` and `./gradlew test`. These are the standard Gradle commands and are not defined in repo scripts.
- **Convention plugins:** `buildSrc/src/main/groovy/io.micronaut.build.internal.reactor-{base,docs,module,test-suite}.gradle`. Modules apply `reactor-module`.
- **Version catalogs:** `gradle/libs.versions.toml`, plus catalogs imported from micronaut core, tracing, serde, rxjava3 and validation (`settings.gradle`).
- **Tests:** Spock specs in `reactor-http-client` and `tests/*-propagation`. `test-suite`, `test-suite-kotlin`, `test-suite-groovy` and `test-suite-python` hold the documentation snippets as tests (Headline controller and client).
- **Docs:** Asciidoc in `src/main/docs/guide` (introduction, quickStart, contextPropagation, breaks, releaseHistory).
- **CI:** `.github/workflows` has `gradle.yml`, `graalvm-latest.yml`, `graalvm-dev.yml`, `python.yml`, `sonar-pr.yml`, `publish-snapshot.yml`, `release.yml`, `central-sync.yml` and `sonatype.yml`. Their contents were not reviewed.
- **Style:** license header checks via `config/spotless.license.java` and `gradle/license.gradle`.
