---
title: Build logic (buildSrc)
summary: Custom Gradle tasks in buildSrc - RewritePom, the Platform 5 migration-impact appendix generator/verifier, and the managed dependencies guide generator/verifier - with their inputs and failure rules.
order: 50
sources:
  - buildSrc/build.gradle.kts
  - buildSrc/src/main/java/io/micronaut/build/internal/RewritePom.java
  - buildSrc/src/main/kotlin/io.micronaut.build.internal.maven-pom.gradle.kts
  - buildSrc/src/main/kotlin/io/micronaut/build/internal/PomExtension.kt
  - buildSrc/src/main/kotlin/io/micronaut/build/internal/PlatformMigrationImpact.kt
  - buildSrc/src/main/kotlin/io/micronaut/platform/docs/GenerateManagedDependenciesGuide.kt
  - buildSrc/src/main/kotlin/io/micronaut/platform/docs/VerifyManagedDependenciesGuide.kt
  - buildSrc/src/test/kotlin/io/micronaut/build/internal/PlatformMigrationImpactTest.kt
  - buildSrc/src/test/kotlin/io/micronaut/platform/docs/ManagedDependenciesGuideSafetyTest.kt
  - build.gradle
  - platform/build.gradle.kts
---

# Build logic (buildSrc)

`buildSrc/` holds the only real code in the repository: Gradle tasks written in Kotlin and Java. It is compiled with the `kotlin-dsl` plugin for JVM 25 and depends on `io.micronaut.build.internal.publishing` 8.0.1 (micronaut-build) and `org.tomlj:tomlj` 1.1.1 for TOML parsing (`buildSrc/build.gradle.kts`). Tests use `kotlin("test")` on JUnit Platform.

| Type | File | Registered in | Purpose |
|---|---|---|---|
| Convention plugin `io.micronaut.build.internal.maven-pom` | `buildSrc/src/main/kotlin/io.micronaut.build.internal.maven-pom.gradle.kts` | `parent/build.gradle.kts` | Publishes a POM-only `parent` publication rewritten from a template |
| `PomExtension` | `buildSrc/src/main/kotlin/io/micronaut/build/internal/PomExtension.kt` | the convention plugin (`pom { }`) | `tokenReplacements`, `pomProperties`, `includeBomPropertiesStringListProperty`, `catalogPropertyPrefix` |
| `RewritePom` (cacheable) | `buildSrc/src/main/java/io/micronaut/build/internal/RewritePom.java` | task `rewritePomFile` | Template to final POM |
| `UpdatePlatformMigrationImpactAppendix` | `buildSrc/src/main/kotlin/io/micronaut/build/internal/PlatformMigrationImpact.kt:250` | `platform/build.gradle.kts` | Writes the migration appendix |
| `VerifyPlatformMigrationImpactAppendix` | `buildSrc/src/main/kotlin/io/micronaut/build/internal/PlatformMigrationImpact.kt:268` | `platform/build.gradle.kts` | Checks TSV, coverage and staleness |
| `GenerateManagedDependenciesGuide` | `buildSrc/src/main/kotlin/io/micronaut/platform/docs/GenerateManagedDependenciesGuide.kt` | root `build.gradle` | Generates the managed dependency matrix |
| `VerifyManagedDependenciesGuide` | `buildSrc/src/main/kotlin/io/micronaut/platform/docs/VerifyManagedDependenciesGuide.kt` | root `build.gradle` | Validates the generated matrix |

`RewritePom` and the convention plugin are described in [Parent POM](parent-pom.md#build-mechanics).

## Migration impact appendix

`PlatformMigrationImpact` (an `object`) does all the work for both tasks.

### Metadata parsing
`parseMetadata` reads `platform/src/main/migration-impact/platform-5.tsv`, ignoring blank lines and lines starting with `#`. The first line must equal the nine-column header exactly. A row may omit the trailing ninth field. `document` must be `true` or `false`.

### Validation rules (`validateEntries`)
- No duplicate `(acceptedRegressionKind, id)` pairs, except kind `none`.
- `releaseLine`, `id`, `sourceOrReason`, `guidance` must not be blank.
- `surface` ∈ `version-alias`, `library-alias`, `bom-alias`, `parent-property`, `other`.
- `acceptedRegressionKind` ∈ `version`, `library`, `none`.
- `changeType` ∈ `removed`, `temporarily-absent`, `moved-or-renamed`, `version-regression`, `library-regression`, `compatibility-regression`, `deprecated-removal`.
- `document=false` requires `documentationSuppressionReason`; `document=true` forbids it.

### Coverage (`scanAcceptedRegressions` + `validateCoverage`)
The verifier reads `platform/build.gradle.kts` as text and extracts accepted regressions with regular expressions for `accepted(Version|Library)Regressions.add("...")` and `.addAll(...)`. If the number of `accepted...Regressions.add`/`addAll(` calls differs from the number it could parse, the build fails with "Unsupported accepted regression declaration". Then:

- an accepted regression without a TSV row fails ("missing migration-impact metadata");
- a TSV row (kind not `none`) without a matching accepted regression fails ("no longer match accepted regressions").

### Generation
`generateAsciiDoc` keeps rows with `document=true`, sorts by release line, surface and id, and emits an AsciiDoc table under the anchor `[[platform-5-migration-impact]]` with columns Artifact or alias, Surface, Change type, Release line, Source or reason, Guidance. Cells escape `\` and `|`. The verify task compares this text (line endings normalized) with the committed `src/main/docs/guide/platform5MigrationImpact.adoc` and fails with "Generated appendix is stale. Run :micronaut-platform:updatePlatformMigrationImpactAppendix." when they differ.

## Managed dependencies guide

Registered in the root `build.gradle`:

| Input | Source |
|---|---|
| `rootCatalogFile` | `gradle/libs.versions.toml` |
| `generatedCatalogFile` | `:micronaut-platform` `build/version-catalog/libs.versions.toml` (task dependency on `generateCatalogAsToml`) |
| `parentPomFile` | `:micronaut-parent` `build/publications/parent/pom-default.xml` (task dependency on `rewritePomFile`) |
| `parentPomTemplateFile` | `parent/src/pom-template.xml` |
| `releaseVersion` | project version |
| `outputFile` | `build/generated/docs/managed-dependencies/managedDependencies.adoc` |

Every `PublishGuideTask` depends on the generator and receives the output path as the `managedDependenciesGuide` property, which `src/main/docs/guide/managedDependencies.adoc` includes with `include::{managedDependenciesGuide}[]`. `check` depends on `verifyManagedDependenciesGuide`.

### Sections generated
| Section | Rows |
|---|---|
| Platform BOMs | root catalog libraries with alias prefix `boms-` |
| Managed standalone libraries | root catalog libraries with prefix `managed-` |
| Generated catalog coordinates | all libraries and plugins of the generated catalog, categorized as BOM / Library / Plugin |
| Parent POM plugin and property versions | root catalog `parent-*` libraries mapped to the property name actually used for that plugin's `<version>` in the generated POM (fallback `<alias minus parent->.version`), plus any other `*.version` property of the generated POM |

Each row starts with a stable anchor `managed-dependencies-<section>-<category>-<key>` (slugified). Generation fails if a section is empty, if any entry has no version, if anchors repeat, or if the template references a plugin-version property that is neither generated nor documented.

### Safety measures
The generated text is AsciiDoc that gets rendered on a public site, and its inputs (catalog values, POM contents) are treated as untrusted:

- XML is parsed with secure processing, DOCTYPE disallowed, external entities and DTD loading off, XInclude off, and an entity resolver that throws (`ManagedDependenciesGuideSafety.secureDocumentBuilderFactory`).
- Cells escape `|`, `<`, `>`, `{`, `}`, `[`, `]`, newlines, and neutralize AsciiDoc macros (`include::`, `pass:`, `link:`, `image:`, `xref:`, `ifdef::` ...) by encoding the colon; code cells also escape backticks.
- `VerifyManagedDependenciesGuide` re-checks the output: all four `== <section>` headings exist, anchors exist and are unique per section prefix, no `%%` or `${` tokens remain, and no active AsciiDoc macros, `{attribute}` references or `<script` remain.

`buildSrc/src/test/kotlin/io/micronaut/platform/docs/ManagedDependenciesGuideSafetyTest.kt` and `buildSrc/src/test/kotlin/io/micronaut/build/internal/PlatformMigrationImpactTest.kt` hold the unit tests for this logic.
