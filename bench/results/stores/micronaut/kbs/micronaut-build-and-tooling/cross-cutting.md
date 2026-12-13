---
title: Cross-cutting conventions
summary: Conventions shared by the build and tooling repositories - micronaut-build conventions, BOM-driven versions, compile-time generation, binary compatibility, publishing, and agent guidance - plus where authentication appears.
order: 50
sources:
  - micronaut-build/architecture.md
  - micronaut-build/interfaces.md
  - micronaut-platform/architecture.md
  - micronaut-gradle-plugin/architecture.md
  - micronaut-openapi/architecture.md
  - micronaut-json-schema/architecture.md
  - micronaut-sourcegen/architecture.md
  - micronaut-starter/interfaces.md
  - micronaut-test/architecture.md
---

# Cross-cutting conventions

## Shared build conventions

`micronaut-build` supplies the conventions other repositories load through the `io.micronaut.build.internal` plugins: compilation, Micronaut BOM as platform, Checkstyle/Spotless, Develocity, publishing and signing, docs and binary-compatibility checks ([build architecture](../micronaut-build/architecture.md)). Evidence of use:

| Repository | Sign of the convention |
|---|---|
| `micronaut-platform` | `io.micronaut.build.internal.bom`; shared settings plugin 8.2.3 |
| `micronaut-test` | `test-bom` uses `io.micronaut.build.internal.bom` |
| `micronaut-openapi` | `binary-compatibility-check`, `micronaut-openapi-*` convention plugins in `buildSrc` |
| `micronaut-json-schema` | `micronautBuild.binaryCompatibility.enabledAfter(...)`; `config/accepted-api-changes.json` |
| `micronaut-sourcegen`, `micronaut-gradle-plugin`, `micronaut-starter` | convention plugins in `buildSrc`; link to `micronaut-build` is inferred |

Several repositories say their CI workflows are synchronised from `micronaut-project-template` ([platform](../micronaut-platform/architecture.md), [gradle-plugin](../micronaut-gradle-plugin/architecture.md), [json-schema](../micronaut-json-schema/architecture.md)).

## Versions come from BOMs and catalogs

`micronaut-platform` is the single source of aligned versions (`managed-`, `boms-`, `parent-` prefixes in `gradle/libs.versions.toml`). Consumers pick it up as `io.micronaut.platform:micronaut-platform` ([gradle-plugin](../micronaut-gradle-plugin/interfaces.md), [starter](../micronaut-starter/interfaces.md)). `micronaut-build` separately imports `micronaut-core-bom`, `micronaut-test-bom` (`mnTest`) and `micronaut-logging-bom` (`mnLogging`) as catalogs ([build interfaces](../micronaut-build/interfaces.md)). Each part also ships its own BOM (`micronaut-test-bom`, `micronaut-openapi-bom`, `micronaut-json-schema-bom`, `micronaut-sourcegen-bom`).

## Compile-time generation

OpenAPI, JSON Schema, SourceGen and the Micronaut Test `@MicronautTest` bean generation all depend on the Micronaut annotation-processing pipeline (`TypeElementVisitor`) and therefore need the processor on the compiler path, including for test sources in `micronaut-test` ([test architecture](../micronaut-test/architecture.md)). Configuration for these is by processor options, for example `micronaut.openapi.*` and `micronaut.jsonschema.*`, not runtime beans.

## Lazy, configuration-cache-friendly plugins

Both `micronaut-build` and `micronaut-gradle-plugin` prohibit network, Docker or native-image work at configuration time and use the provider API ([build](../micronaut-build/architecture.md), [gradle-plugin](../micronaut-gradle-plugin/architecture.md)).

## Binary compatibility and publishing

`micronaut-build` provides japicmp checks and publishing to Sonatype with signing skipped for `-SNAPSHOT`. Users of the checks in the sources: `micronaut-platform` (catalog checked after 5.0.0), `micronaut-openapi`, `micronaut-json-schema`; `micronaut-sourcegen` disables them for the JDK bytecode module.

## Authentication and secrets

There is no system-wide authentication layer. Secrets appear only by name in the sources:

| Concern | Names | Part |
|---|---|---|
| Publishing and signing | `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GPG_KEY_ID`, `GPG_PASSWORD`, `GPG_FILE` | `micronaut-build`, `micronaut-platform` release workflow |
| Build scans | `GRADLE_ENTERPRISE_ACCESS_KEY`, `DEVELOCITY_ACCESS_KEY` | `micronaut-build`, `micronaut-platform` |
| Launch to GitHub | `GITHUB_OAUTH_APP_CLIENT_ID`, `GITHUB_OAUTH_APP_CLIENT_SECRET` | `micronaut-starter` |
| Launch to analytics | `X-API-KEY` header from `micronaut.http.services.analytics.token` | `micronaut-starter` |
| Oracle discovery | `DB_URL`, `DB_USER`, `DB_PASSWORD`, `jsonSchemaRecords.*` | `micronaut-json-schema` |

## Agent guidance files

Most repositories carry `AGENTS.md` or `.agents/` guidance ([build](../micronaut-build/architecture.md), [gradle-plugin](../micronaut-gradle-plugin/architecture.md), [platform](../micronaut-platform/architecture.md), [sourcegen](../micronaut-sourcegen/architecture.md), [json-schema](../micronaut-json-schema/architecture.md)).

## JDK baseline

The sources state Java 25 for `micronaut-build` 8.2.9 (default `javaVersion`), `micronaut-starter`, `micronaut-platform` and CI of `micronaut-sourcegen` and `micronaut-json-schema`. The platform parent POM keeps a JDK 17 baseline for Maven users ([platform interfaces](../micronaut-platform/interfaces.md)).
