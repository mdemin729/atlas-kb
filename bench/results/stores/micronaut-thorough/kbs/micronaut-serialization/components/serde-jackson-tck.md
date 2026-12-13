---
title: Jackson TCK (serde-jackson-tck)
summary: Shared Jackson-annotation compatibility suite - Java fixtures plus Spock specs - that runs against Micronaut Serialization and against Jackson Databind; what it contains and who consumes it.
order: 50
sources:
  - serde-jackson-tck/build.gradle.kts
  - serde-jackson-tck/src/main/java
  - serde-jackson-tck/src/main/groovy
---

# Jackson TCK (serde-jackson-tck)

`serde-jackson-tck` is a test-support library, not a runtime module. It packages one set of Jackson-annotation behaviour tests so the same expectations can be run against several implementations. It is consumed through `testImplementation(projects.micronautSerdeJacksonTck)` by `serde-jackson/build.gradle.kts`, `serde-jsonp/build.gradle.kts` and `test-suite-tck-jackson-databind/build.gradle.kts`. The last one runs the suite against Jackson Databind, which is how "behave like Jackson" is verified rather than assumed.

## What is in the module

The specs live in `src/main/groovy`, not in `src/test`, so they are part of the library's main output and consumers get them on their test classpath. The Java files in `src/main/java` are the fixture types the specs compile and serialize.

| Part | Location | Role |
|---|---|---|
| Spock specs | `serde-jackson-tck/src/main/groovy/io/micronaut/serde/jackson/*Spec.groovy` | One spec per Jackson feature: `JsonAliasSpec`, `JsonAutoDetectSpec`, `JsonEnumSpec`, `JsonFilterSpec`, `JsonFormatSpec`, `JsonIgnoreSpec`, `JsonIncludeSpec`, `JsonManagedReferenceSpec`, `JsonMergeSpec`, `JsonNamingSpec`, `JsonPropertyOrderSpec`, `JsonSubtypesSpec`, `JsonTypeInfoSpec`, `JsonUnwrappedSpec`, `JsonValueSpec`, `JsonViewSpec` and others (27 files). `JsonCompileSpec` and `GlobalFeaturesSpec` cover compile-time behaviour and global features. |
| Java fixtures | `serde-jackson-tck/src/main/java/io/micronaut/serde/jackson/**` | Annotated beans, records and enums, grouped by regression area (below). |

### Fixture packages

| Package (under `io.micronaut.serde.jackson`) | What it pins down |
|---|---|
| root: `MyBeanWithUnwrappedAlwaysInclude`, `MyBeanConstructorWithUnwrappedAlwaysInclude` | `@JsonUnwrapped` members combined with `@JsonInclude(ALWAYS)` on the outer type and on only one of the inner types. |
| `builder` (`TestBuildSupertype`, `TestBuildSubtype`, `TestBuildMe`, `TestBuildName`, ...) | `@JsonDeserialize(builder = ...)` with a builder class, including a subtype whose builder extends a supertype's fields. `TestBuildSubtype` imports `tools.jackson.databind.annotation.JsonDeserialize` (Jackson 3 package). |
| `builder.introspected` | A builder-style type that is introspected rather than annotated. |
| `jsonvalue` (`TokenError`) | An enum with `@JsonValue` on `toString()` (OAuth error codes). |
| `maps` (`CustomKey`) | A non-String map key class with `equals`/`hashCode`. |
| `outerinterface` (`ClassCommandBroken`, `RecordCommandBroken`, `...Working`, `...Too`) | A `@Serdeable` interface with `@JsonTypeInfo(use = NAME, property = "type")` whose implementations are nested in the interface itself, with `@JsonTypeName` on the nested classes. The `Broken`/`Working` names mark the variants that failed or passed when the case was added; which currently fails is not stated in the files. |
| `shape` (`EnumObjectShapeBean`) | An enum property annotated `@JsonFormat(shape = OBJECT)` with a `@JsonCreator(mode = DELEGATING)` factory taking a `Map`, so the enum is written as an object and read back from it. |
| `tst` (`MainAggregationVm`, `ClassificationAndStats`, `AfterCareStatsEntry`, ...) | Generic nested types (`List<ClassificationAndStats<AfterCareStatsEntry>>`) declared `@Introspected`, a generic-resolution regression. |

Every package has a `package-info.java`. The Java fixtures are compiled with `annotationProcessor(projects.micronautSerdeProcessor)` and `mn.micronaut.inject.java`, so the fixtures exercise the real [annotation processor](serde-processor.md).

## Build setup

`serde-jackson-tck/build.gradle.kts` applies `groovy`, `java-library` and the `io.micronaut.build.internal.serde-tests` convention plugin. It exposes as `api` dependencies: `serde-api`, `serde-support`, `serde-processor`, `micronaut-inject-java-test`, `micronaut-test-spock`, `jackson-annotations`, `jsonassert` and the JetBrains annotations. Consumers therefore get the processor and the Spock test harness transitively. `mn.jackson.databind` and `micronaut-inject-groovy` are `compileOnly`, which is what lets the same specs run on a Databind classpath in `test-suite-tck-jackson-databind`.

Spotless (Java and Groovy) and `checkstyleMain` are disabled for this module, so the fixtures do not follow the repository's usual formatting rules.

## How to use it

- To add a Jackson-compatibility case, add a fixture under `src/main/java` if one is needed and a Spock spec under `src/main/groovy`; it then runs in every consumer.
- A new behaviour should pass on Jackson Databind first (via `test-suite-tck-jackson-databind`); the spec is the definition of "compatible".
- Related suites: `serde-tck` (used by `serde-yaml` tests, `serde-yaml/build.gradle.kts`) is a different module; the contents of other `*-tck` modules were not read for this page.

See [Development](../development.md) for how tests are run and [Annotation processor](serde-processor.md) for the annotation mapping these specs verify.
