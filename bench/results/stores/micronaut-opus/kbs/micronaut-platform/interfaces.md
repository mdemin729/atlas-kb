---
title: Interfaces
summary: What micronaut-platform publishes (micronaut-platform BOM/catalog, micronaut-parent POM, guide) and what it consumes (72 Micronaut module BOMs, JUnit BOM, managed libraries, Maven plugins, build services).
order: 20
sources:
  - gradle/libs.versions.toml
  - gradle.properties
  - parent/src/pom-template.xml
  - parent/build.gradle.kts
  - platform/build.gradle.kts
  - settings.gradle
  - buildSrc/build.gradle.kts
  - .github/workflows/release.yml
  - .github/workflows/gradle.yml
  - .github/workflows/publish-snapshot.yml
  - .github/workflows/central-sync.yml
  - .github/scripts/vulnerability-audit.sh
provides:
  - kind: package
    name: "io.micronaut.platform:micronaut-platform"
    note: Platform BOM and Gradle version catalog for Micronaut applications
  - kind: package
    name: "io.micronaut.platform:micronaut-parent"
    note: Maven parent POM inheriting micronaut-platform, with plugin management
consumes:
  - kind: package
    name: "io.micronaut:micronaut-core-bom"
  - kind: package
    name: "io.micronaut.acme:micronaut-acme-bom"
  - kind: package
    name: "io.micronaut.aot:micronaut-aot-bom"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-bom"
  - kind: package
    name: "io.micronaut.azure:micronaut-azure-bom"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-bom"
  - kind: package
    name: "io.micronaut.cassandra:micronaut-cassandra-bom"
  - kind: package
    name: "io.micronaut.chatbots:micronaut-chatbots-bom"
  - kind: package
    name: "io.micronaut.coherence:micronaut-coherence-bom"
  - kind: package
    name: "io.micronaut.controlpanel:micronaut-control-panel-bom"
  - kind: package
    name: "io.micronaut.crac:micronaut-crac-bom"
  - kind: package
    name: "io.micronaut.data:micronaut-data-bom"
  - kind: package
    name: "io.micronaut.discovery:micronaut-discovery-client-bom"
  - kind: package
    name: "io.micronaut.eclipsestore:micronaut-eclipsestore-bom"
  - kind: package
    name: "io.micronaut.elasticsearch:micronaut-elasticsearch-bom"
  - kind: package
    name: "io.micronaut.email:micronaut-email-bom"
  - kind: package
    name: "io.micronaut.flyway:micronaut-flyway-bom"
  - kind: package
    name: "io.micronaut.gcp:micronaut-gcp-bom"
  - kind: package
    name: "io.micronaut.graal-languages:micronaut-graal-languages-bom"
  - kind: package
    name: "io.micronaut.graphql:micronaut-graphql-bom"
  - kind: package
    name: "io.micronaut.groovy:micronaut-groovy-bom"
  - kind: package
    name: "io.micronaut.grpc:micronaut-grpc-bom"
    note: Also scanned for properties injected into the parent POM
  - kind: package
    name: "io.micronaut.guice:micronaut-guice-bom"
  - kind: package
    name: "io.micronaut.guides:micronaut-guides-bom"
  - kind: package
    name: "io.micronaut.beanvalidation:micronaut-hibernate-validator-bom"
  - kind: package
    name: "io.micronaut.xml:micronaut-jackson-xml-bom"
  - kind: package
    name: "io.micronaut.el:micronaut-jakarta-el-bom"
  - kind: package
    name: "io.micronaut.jaxrs:micronaut-jaxrs-bom"
  - kind: package
    name: "io.micronaut.jms:micronaut-jms-bom"
  - kind: package
    name: "io.micronaut.jmx:micronaut-jmx-bom"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-bom"
  - kind: package
    name: "io.micronaut.kafka:micronaut-kafka-bom"
  - kind: package
    name: "io.micronaut.kotlin:micronaut-kotlin-bom"
  - kind: package
    name: "io.micronaut.kubernetes:micronaut-kubernetes-bom"
  - kind: package
    name: "io.micronaut.langchain4j:micronaut-langchain4j-bom"
  - kind: package
    name: "io.micronaut.liquibase:micronaut-liquibase-bom"
  - kind: package
    name: "io.micronaut.logging:micronaut-logging-bom"
  - kind: package
    name: "io.micronaut.mcp:micronaut-mcp-bom"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-bom"
  - kind: package
    name: "io.micronaut.mongodb:micronaut-mongo-bom"
  - kind: package
    name: "io.micronaut.mqtt:micronaut-mqtt-bom"
  - kind: package
    name: "io.micronaut.multitenancy:micronaut-multitenancy-bom"
  - kind: package
    name: "io.micronaut.nats:micronaut-nats-bom"
  - kind: package
    name: "io.micronaut.neo4j:micronaut-neo4j-bom"
  - kind: package
    name: "io.micronaut.objectstorage:micronaut-object-storage-bom"
  - kind: package
    name: "io.micronaut.openapi:micronaut-openapi-bom"
  - kind: package
    name: "io.micronaut.opensearch:micronaut-opensearch-bom"
  - kind: package
    name: "io.micronaut.openrewrite:micronaut-openrewrite-bom"
  - kind: package
    name: "io.micronaut.oraclecloud:micronaut-oraclecloud-bom"
  - kind: package
    name: "io.micronaut.picocli:micronaut-picocli-bom"
    note: Also scanned for properties injected into the parent POM
  - kind: package
    name: "io.micronaut.problem:micronaut-problem-json-bom"
  - kind: package
    name: "io.micronaut.projectgen:micronaut-projectgen-bom"
  - kind: package
    name: "io.micronaut.pulsar:micronaut-pulsar-bom"
  - kind: package
    name: "io.micronaut.r2dbc:micronaut-r2dbc-bom"
  - kind: package
    name: "io.micronaut.rabbitmq:micronaut-rabbitmq-bom"
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor-bom"
  - kind: package
    name: "io.micronaut.redis:micronaut-redis-bom"
  - kind: package
    name: "io.micronaut.rss:micronaut-rss-bom"
  - kind: package
    name: "io.micronaut.rxjava3:micronaut-rxjava3-bom"
  - kind: package
    name: "io.micronaut.security:micronaut-security-bom"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-bom"
  - kind: package
    name: "io.micronaut.servlet:micronaut-servlet-bom"
  - kind: package
    name: "io.micronaut.session:micronaut-session-bom"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-bom"
  - kind: package
    name: "io.micronaut.spring:micronaut-spring-bom"
  - kind: package
    name: "io.micronaut.sql:micronaut-sql-bom"
  - kind: package
    name: "io.micronaut.test:micronaut-test-bom"
  - kind: package
    name: "io.micronaut.testresources:micronaut-test-resources-bom"
  - kind: package
    name: "io.micronaut.toml:micronaut-toml-bom"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-bom"
  - kind: package
    name: "io.micronaut.validation:micronaut-validation-bom"
  - kind: package
    name: "io.micronaut.views:micronaut-views-bom"
  - kind: package
    name: "org.junit:junit-bom"
  - kind: package
    name: "io.micronaut.maven:micronaut-maven-plugin"
    note: Version-pinned in the parent POM plugin management
---

# Interfaces

This repository has no runtime: nothing listens on a port or reads a queue. Its boundary is made of **Maven artifacts**. It publishes two artifacts (plus a documentation site) and refers, by coordinates and version, to the BOMs and libraries of many other repositories. "Consumes" therefore means "imported or version-pinned in the published metadata".

The `consumes` frontmatter list has 74 entries, more than the usual limit of about 60. All 72 Micronaut module BOMs are kept because each one is the counterpart of a module repository's published BOM.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.platform:micronaut-platform` | Maven BOM (`<dependencyManagement>`) and Gradle version catalog under the same coordinates. Version 5.2.10 at this commit. Used as `platform(...)`, as a Maven `import` dependency, or as `versionCatalogs { create("mn") { from(...) } }` | `platform/build.gradle.kts`, `gradle.properties` (`projectGroup`), `src/main/docs/guide/introduction.adoc` |
| package | `io.micronaut.platform:micronaut-parent` | `pom` packaging; `<parent>` is `micronaut-platform`; adds properties, plugin management, `graalvm` and `native` profiles | `parent/src/pom-template.xml`, `buildSrc/src/main/kotlin/io.micronaut.build.internal.maven-pom.gradle.kts` |
| other | Platform guide | AsciiDoc guide built by `./gradlew docs`, published to the `gh-pages` branch (`https://micronaut-projects.github.io/micronaut-platform/latest/guide/`, `/snapshot/guide/`) | `.github/workflows/gradle.yml`, `.github/workflows/release.yml`, `README.md` |
| other | GitHub release assets | `artifacts.zip` of the local publication repository and SLSA provenance attached to each release | `.github/workflows/release.yml` |

### Catalog aliases (contract inside the published catalog)
Users refer to catalog aliases such as `mn.micronaut.data.jdbc`. Aliases are derived from this repository's `gradle/libs.versions.toml` (`boms-*`, `managed-*`) and from aliases inlined out of imported module BOMs by the micronaut-build BOM plugin. Removing an alias is a compatibility break; the accepted ones are listed in `platform/build.gradle.kts` and documented in `src/main/docs/guide/platform5MigrationImpact.adoc` (see [Platform BOM and catalog](components/platform-bom.md#accepted-regressions)).

## Consumes

### Imported BOMs (`boms-*` in `gradle/libs.versions.toml`)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-core-bom` | `managed-micronaut-core` 5.2.30 | `gradle/libs.versions.toml:121` |
| package | `io.micronaut.acme:micronaut-acme-bom` | 6.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.aot:micronaut-aot-bom` | 3.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.aws:micronaut-aws-bom` | 5.1.1 | `gradle/libs.versions.toml` |
| package | `io.micronaut.azure:micronaut-azure-bom` | 6.2.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.cache:micronaut-cache-bom` | 6.1.1 | `gradle/libs.versions.toml` |
| package | `io.micronaut.cassandra:micronaut-cassandra-bom` | 7.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.chatbots:micronaut-chatbots-bom` | 2.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.coherence:micronaut-coherence-bom` | 7.0.1 | `gradle/libs.versions.toml` |
| package | `io.micronaut.controlpanel:micronaut-control-panel-bom` | 2.2.1 | `gradle/libs.versions.toml` |
| package | `io.micronaut.crac:micronaut-crac-bom` | 3.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.data:micronaut-data-bom` | 5.2.5 | `gradle/libs.versions.toml` |
| package | `io.micronaut.discovery:micronaut-discovery-client-bom` | 5.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.eclipsestore:micronaut-eclipsestore-bom` | 2.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.elasticsearch:micronaut-elasticsearch-bom` | 6.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.email:micronaut-email-bom` | 3.2.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.flyway:micronaut-flyway-bom` | 8.1.1 | `gradle/libs.versions.toml` |
| package | `io.micronaut.gcp:micronaut-gcp-bom` | 6.2.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.graal-languages:micronaut-graal-languages-bom` | 2.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.graphql:micronaut-graphql-bom` | 5.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.groovy:micronaut-groovy-bom` | 5.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.grpc:micronaut-grpc-bom` | 5.2.0; its POM properties are also copied into the parent POM | `gradle/libs.versions.toml`, `parent/build.gradle.kts` |
| package | `io.micronaut.guice:micronaut-guice-bom` | 2.2.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.guides:micronaut-guides-bom` | 0.3.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.beanvalidation:micronaut-hibernate-validator-bom` | 5.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.xml:micronaut-jackson-xml-bom` | 5.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.el:micronaut-jakarta-el-bom` | 1.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.jaxrs:micronaut-jaxrs-bom` | 5.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.jms:micronaut-jms-bom` | 5.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.jmx:micronaut-jmx-bom` | 5.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.jsonschema:micronaut-json-schema-bom` | 2.3.1 | `gradle/libs.versions.toml` |
| package | `io.micronaut.kafka:micronaut-kafka-bom` | 6.2.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.kotlin:micronaut-kotlin-bom` | 5.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.kubernetes:micronaut-kubernetes-bom` | 9.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.langchain4j:micronaut-langchain4j-bom` | 2.3.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.liquibase:micronaut-liquibase-bom` | 7.2.1 | `gradle/libs.versions.toml` |
| package | `io.micronaut.logging:micronaut-logging-bom` | 2.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.mcp:micronaut-mcp-bom` | 2.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.micrometer:micronaut-micrometer-bom` | 6.1.2 | `gradle/libs.versions.toml` |
| package | `io.micronaut.mongodb:micronaut-mongo-bom` | 6.2.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.mqtt:micronaut-mqtt-bom` | 4.2.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.multitenancy:micronaut-multitenancy-bom` | 6.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.nats:micronaut-nats-bom` | 5.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.neo4j:micronaut-neo4j-bom` | 8.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.objectstorage:micronaut-object-storage-bom` | 3.1.2 | `gradle/libs.versions.toml` |
| package | `io.micronaut.openapi:micronaut-openapi-bom` | 7.3.2 | `gradle/libs.versions.toml` |
| package | `io.micronaut.opensearch:micronaut-opensearch-bom` | 2.1.2 | `gradle/libs.versions.toml` |
| package | `io.micronaut.openrewrite:micronaut-openrewrite-bom` | 1.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.oraclecloud:micronaut-oraclecloud-bom` | 6.1.3 | `gradle/libs.versions.toml` |
| package | `io.micronaut.picocli:micronaut-picocli-bom` | 6.1.0; its POM properties are also copied into the parent POM | `gradle/libs.versions.toml`, `parent/build.gradle.kts` |
| package | `io.micronaut.problem:micronaut-problem-json-bom` | 5.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.projectgen:micronaut-projectgen-bom` | 1.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.pulsar:micronaut-pulsar-bom` | 3.2.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.r2dbc:micronaut-r2dbc-bom` | 7.2.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.rabbitmq:micronaut-rabbitmq-bom` | 5.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.reactor:micronaut-reactor-bom` | 4.3.0; excluded from catalog inlining | `gradle/libs.versions.toml`, `platform/build.gradle.kts` |
| package | `io.micronaut.redis:micronaut-redis-bom` | 7.2.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.rss:micronaut-rss-bom` | 5.2.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.rxjava3:micronaut-rxjava3-bom` | 4.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.security:micronaut-security-bom` | 5.4.4 | `gradle/libs.versions.toml` |
| package | `io.micronaut.serde:micronaut-serde-bom` | 3.2.6 (`managed-micronaut-serialization`) | `gradle/libs.versions.toml` |
| package | `io.micronaut.servlet:micronaut-servlet-bom` | 6.2.3 | `gradle/libs.versions.toml` |
| package | `io.micronaut.session:micronaut-session-bom` | 5.2.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-bom` | 2.2.4 | `gradle/libs.versions.toml` |
| package | `io.micronaut.spring:micronaut-spring-bom` | 6.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.sql:micronaut-sql-bom` | 7.2.1 | `gradle/libs.versions.toml` |
| package | `io.micronaut.test:micronaut-test-bom` | 5.2.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.testresources:micronaut-test-resources-bom` | 4.3.1 | `gradle/libs.versions.toml` |
| package | `io.micronaut.toml:micronaut-toml-bom` | 3.1.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.tracing:micronaut-tracing-bom` | 8.3.0 | `gradle/libs.versions.toml` |
| package | `io.micronaut.validation:micronaut-validation-bom` | 5.2.1 | `gradle/libs.versions.toml` |
| package | `io.micronaut.views:micronaut-views-bom` | 6.3.1 | `gradle/libs.versions.toml` |
| package | `org.junit:junit-bom` | 6.1.3 (`managed-junit5`) | `gradle/libs.versions.toml:187` |

### Managed standalone libraries (table only)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `javax.annotation:javax.annotation-api` | 1.3.2 | `gradle/libs.versions.toml:193` |
| package | `net.java.dev.jna:jna` | 5.19.1 | `gradle/libs.versions.toml` |
| package | `com.google.code.findbugs:jsr305` | 3.0.2 | `gradle/libs.versions.toml` |
| package | `org.projectlombok:lombok` | 1.18.48 | `gradle/libs.versions.toml` |
| package | `org.spockframework:spock-core` | 2.4-groovy-5.0 | `gradle/libs.versions.toml` |
| package | `com.github.spotbugs:spotbugs-annotations` | 4.10.4 | `gradle/libs.versions.toml` |

### Maven plugins pinned by the parent POM (table only, except micronaut-maven-plugin)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.maven:micronaut-maven-plugin` | 5.0.2; also `micronaut-maven-jib-integration` and `micronaut-maven-enforcer-rules` at the same version | `gradle/libs.versions.toml:208`, `parent/src/pom-template.xml` |
| package | `org.graalvm.buildtools:native-maven-plugin` | 1.1.12 (`managed-maven-native-plugin`) | `gradle/libs.versions.toml:225` |
| package | `org.apache.maven.plugins:*` | compiler, surefire, failsafe, shade, jar, resources, install, deploy, enforcer | `gradle/libs.versions.toml:212-222` |
| package | `com.google.cloud.tools:jib-maven-plugin`, `com.google.cloud.functions:function-maven-plugin`, `com.microsoft.azure:azure-functions-maven-plugin`, `com.github.os72:protoc-jar-maven-plugin`, `org.codehaus.mojo:exec-maven-plugin`, `org.codehaus.gmavenplus:gmavenplus-plugin`, `org.zeroturnaround:jrebel-maven-plugin`, `org.openrewrite.maven:rewrite-maven-plugin`, `org.graalvm.python:graalpy-maven-plugin` | Versions in `parent-*` entries | `gradle/libs.versions.toml:207-227` |
| package | `io.micronaut:micronaut-inject-java`, `io.micronaut:micronaut-graal` | Annotation processors at `${micronaut.core.version}` | `parent/src/pom-template.xml:66-71`, `:195-201` |

### Build-time tooling and services (table only)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.build.shared.settings` (Gradle plugin) | 8.2.3; provides `io.micronaut.build.internal.bom`, `io.micronaut.build.internal.parent` | `settings.gradle` |
| package | `io.micronaut.build.internal.publishing:io.micronaut.build.internal.publishing.gradle.plugin` | 8.0.1 | `buildSrc/build.gradle.kts` |
| package | `org.tomlj:tomlj` | 1.1.1, TOML parser for the guide generator | `buildSrc/build.gradle.kts` |
| service | Maven Central / Gradle Plugin Portal | Dependency and plugin resolution | `settings.gradle`, `platform/build.gradle.kts` |
| service | Sonatype (Maven Central publishing, snapshots) | `publishToMavenCentral`, `publishToSonatype`, `closeAndReleaseSonatypeStagingRepository` | `.github/workflows/release.yml`, `publish-snapshot.yml`, `central-sync.yml` |
| service | Develocity `ge.micronaut.io` | Build scans / remote cache | `README.md`, `.github/workflows/gradle.yml` |
| service | SonarCloud | `./gradlew sonar` quality gate | `.github/workflows/gradle.yml` |
| service | `ghcr.io/google/osv-scanner` | Docker image scanning a CycloneDX SBOM before release | `.github/scripts/vulnerability-audit.sh` |
| other | CI secrets (names only) | `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GPG_KEY_ID`, `GPG_PASSWORD`, `GPG_FILE`, `GRADLE_ENTERPRISE_ACCESS_KEY`, `DEVELOCITY_PULL_REQUEST_ACCESS_KEY`, `GH_TOKEN`, `GH_TOKEN_PUBLIC_REPOS_READONLY`, `GH_USERNAME`, `SONAR_TOKEN`, `MICRONAUT_BUILD_EMAIL` | `.github/workflows/*.yml` |
