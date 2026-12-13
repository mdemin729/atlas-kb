---
title: Annotation processor
summary: How data-processor turns @Repository interfaces into precomputed queries at compile time - visitors, ordered MethodMatcher chain, method-name grammar, metadata written, annotation mappers and extra processors.
order: 20
sources:
  - data-processor
  - data-processor/src/main/java/io/micronaut/data/processor/visitors/RepositoryTypeElementVisitor.java
  - data-processor/src/main/java/io/micronaut/data/processor/visitors/MappedEntityVisitor.java
  - data-processor/src/main/java/io/micronaut/data/processor/visitors/finders/MethodMatcher.java
  - data-processor/src/main/java/io/micronaut/data/processor/visitors/finders/MethodNameParser.java
  - data-processor/src/main/java/io/micronaut/data/processor/visitors/finders/RawQueryMethodMatcher.java
  - data-processor/src/main/java/io/micronaut/data/processor/visitors/finders/FindMethodMatcher.java
  - data-processor/src/main/java/io/micronaut/data/processor/visitors/finders/SaveMethodMatcher.java
  - data-processor/src/main/java/io/micronaut/data/processor/visitors/finders/AbstractPatternMethodMatcher.java
  - data-processor/src/main/resources/META-INF/services/io.micronaut.data.processor.visitors.finders.MethodMatcher
  - data-processor/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor
  - data-processor/build.gradle
  - data-jpa-metamodel-processor/build.gradle
---

# Annotation processor (`data-processor`)

## Responsibility

Runs inside the Micronaut annotation-processing pipeline (Java, Groovy, Kotlin KSP) and, for each repository interface, decides how every abstract method will be implemented. The output is annotation metadata on the repository methods (`@Query`, `@DataMethod`, `@DataMethodQuery`, `@DataMethodQueryParameter`, `@Join`), not generated Java source for queries. Source generation (via `micronaut-sourcegen`, an `implementation` dependency) is used only for the Jakarta Data static metamodel.

`data-processor` has `api` dependencies on `data-model`, the Jakarta Persistence API and the ANTLR runtime (`data-processor/build.gradle`). Because the processor reuses the same `QueryBuilder` classes as the runtime, queries are rendered once at compile time.

## Visitors

Registered in `data-processor/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor`:

| Visitor | Purpose |
|---|---|
| `RepositoryTypeElementVisitor` | Main visitor for `@Repository` interfaces; `VisitorKind.ISOLATING`, `TypeElementQuery.onlyClass()` |
| `MappedEntityVisitor` | Computes mapping defaults for `@MappedEntity` / JPA `@Entity` classes |
| `EntityEventVisitor` | Entity lifecycle callbacks (`@PrePersist` etc.) |
| `EmbeddableVisitor` | `@Embeddable` types |
| `GenerateJakartaDataMetamodelVisitor` | Jakarta Data static metamodel (`@GenerateJakartaDataMetamodel`); also registered as the module's only `PackageElementVisitor` |

## RepositoryTypeElementVisitor flow

```mermaid
flowchart TD
    visit["visitClass(repository)"] --> docCheck{"DocumentProcessorRequired<br/>and document processor absent?"}
    docCheck -->|"yes"| fail1["ProcessingException"]
    docCheck -->|"no"| unresolved{"unresolved interface<br/>or superclass types?"}
    unresolved -->|"yes (first time)"| postpone["ElementPostponedToNextRoundException"]
    unresolved -->|"no"| prep["configure SQL dialect version<br/>build QueryBuilder<br/>collect type roles"]
    prep --> methods["for each abstract non-static method"]
    methods --> declared{"already has @DataMethod?"}
    declared -->|"yes"| skip["leave as is"]
    declared -->|"no"| chain["first MethodMatcher with a match wins"]
    chain --> annotate["processMethodInfo writes metadata"]
    chain -->|"none matches"| fail2["ProcessingException: No possible implementations found"]
```

- Skips types that do not declare the `Repository` stereotype and tracks `visitedRepositories` to avoid duplicate visits; a failure removes the type from the visited set.
- Fails with a `ProcessingException` if the repository carries `DocumentProcessorRequired` (the Mongo and Cosmos stereotypes) but `io.micronaut.data.document.processor.mapper.MappedEntityMapper` is not on the processor class path (checked once with `ClassUtils.isPresent`).
- **Type roles**: parameter and return types are mapped to roles (`PAGEABLE`, `SORT`, `LIMIT`, `PAGE`, `SLICE`, `CURSORED_PAGE`, `SPECIFICATION_*`) by exact name first, then by assignability. The built-in table covers Micronaut Data, Spring Data (`org.springframework.data.domain.*`, `org.springframework.data.jpa.domain.*Specification`) and Jakarta Data (`jakarta.data.page.*`, `jakarta.data.Order`, `jakarta.data.Sort`, `jakarta.data.Limit`, `jakarta.data.restrict.Restriction`) types, plus `@Is` as constraint role. Extra roles come from `@RepositoryConfiguration(typeRoles=...)`; the JDBC stereotype adds `SqlResultConsumer` and the R2DBC one a transaction-status role.
- **Query builder**: `newQueryBuilder` reads `@RepositoryConfiguration(queryBuilder)`, instantiates it through `BeanIntrospector` (no-arg constructor, or one taking `AnnotationMetadata`), and silently falls back to `JpaQueryBuilder` when anything fails.
- **SQL dialect version**: for `SqlQueryBuilder` repositories, the target version comes from, in order, an explicit `@SqlQueryConfiguration` dialect version, the `version` member of `@JdbcRepository`/`@R2dbcRepository`, the compiler option or system property named by `SqlDialectOptions.versionConfiguration(dialect)`. An accepted version is materialised into `@SqlQueryConfiguration` on the repository so the runtime can rebuild the same builder; an unparsable one only emits a warning.
- **Entities**: entities used by the repository are resolved through `MappedEntityVisitor` (non-self-visiting mode) and cached in `entityMap`.
- **Failures**: a `MatchFailedException` or any other exception becomes a `ProcessingException` on the method (postponement exceptions are rethrown so the round is retried).

### What `processMethodInfo` writes

For a match it annotates the method with:

- `@Query` with the rendered query (and `countQuery` or `update` when the builder produced them); for raw queries, `rawQuery`/`rawCountQuery` with positional placeholders added. A raw query returning a page or cursored page without a `countQuery` fails compilation.
- `@Join` entries recomputed from the query result's join paths (existing `@Join` annotations are replaced only when the builder returned join paths).
- `@DataMethod` with the interceptor class (`interceptor`), root entity, DTO flag, optimistic-lock flag, read-generated-id flag, parameter type roles (`parameters` type-role entries by parameter index), return type role, additional queries (`queries`) and a nested `countQuery` (`DataMethodQuery`) with operation type, result type and `QueryParameterBinding`s.

The runtime's `DataInterceptorResolver` reads exactly these members (see [Model and runtime](model-and-runtime.md)). If no runtime interceptor can be determined the compiler fails with "No possible runtime implementations found".

## MethodMatcher chain

Matchers are loaded with `SoftServiceLoader` from `data-processor/src/main/resources/META-INF/services/io.micronaut.data.processor.visitors.finders.MethodMatcher` and ordered with `OrderUtil.sort`, then tried one by one; the first one that returns a non-null `MethodMatch` whose `buildMatchInfo` is non-null wins. Explicit orders:

| Order | Matcher |
|---|---|
| `-3000` | `JakartaDataQueryMethodMatcher` |
| `-1000` | `RawQueryMethodMatcher` ("should run first" for `@Query`), `ProcedureMethodMatcher` |
| `-500` | `ReservationMethodMatcher` |
| `-200` | the specification matchers (`FindSpecification`, `CountSpecification`, `DeleteAllSpecification`, `UpdateAllSpecification`, `ExistsSpecification`) |
| `-100` | `VectorSearchMethodMatcher` |
| `0` (default) | `ExistsMethodMatcher`, `DeleteMethodMatcher`, `FindMethodMatcher`, `CountMethodMatcher`, `UpdateMethodMatcher`, `UpsertMethodMatcher`, `SaveMethodMatcher` |

Method-name matchers share `AbstractMethodMatcher` and a `MethodNameParser` pipeline of steps (`match`, `tryMatch`, `tryMatchPrefixedNumber`, `tryMatchLast`, `tryMatchLastOccurrencePrefixed`, `takeRest`, `failOnRest`). A trailing `$` lets an author append a disambiguating suffix that is ignored.

| Matcher | Prefixes | Notable parts |
|---|---|---|
| `FindMethodMatcher` | `find`, `list`, `get`, `query`, `retrieve`, `read`, `search` | `All`/`One`, `Top`/`First` + number, `Distinct`, `ForUpdate`, `OrderBy`/`SortBy`, `By` predicate, projection |
| `SaveMethodMatcher` | `save`, `persist`, `store`, `insert` | `All`/`One`, `Returning`; also matches `@Insert`/`@Save` |
| `DeleteMethodMatcher` | `delete`, `remove`, `erase`, `eliminate` | |
| `UpdateMethodMatcher` | `update`, `modify` | |
| `CountMethodMatcher` / `ExistsMethodMatcher` / `UpsertMethodMatcher` | `count` / `exists` / `upsert` | |

Behaviours worth knowing:

- `FindMethodMatcher` upgrades a plain one-result query to the dedicated `FindById` interceptor (sync, async or reactive) when the only restriction is the id, the repository allows implicit queries, the result type is the root entity and there is no `@Where`/`@Join`. `@Find` methods skip name parsing and require a root entity (from `@Find(value)` or the repository's primary entity).
- `SaveMethodMatcher` accepts only void, numeric or entity/iterable-of-entity return types; a `Returning` clause requires an entity return type. Parameters that are all entities select the entity-based save; otherwise it saves from properties (`Person save(@Parameter("name") String name, ...)`).
- `RawQueryMethodMatcher` derives the operation type by scanning the SQL text after stripping comments: `DELETE`, `INSERT`, `REPLACE`, `UPDATE`, optionally with a `RETURNING` clause (`*_RETURNING` operation types); anything else is a `QUERY` unless `@Query(readOnly = false)`, which makes it `UPDATE`. An `UPDATE` statement on a method whose name looks like a delete is treated as `DELETE`. An insert without entity parameters is rewritten to an `executeUpdate` so the row count is returned. A result type that is `@Introspected` but not `@MappedEntity` becomes a DTO projection. Colons escaped with a backslash are kept literal.
- `AbstractPatternMethodMatcher` (regex based) is marked `@Deprecated(forRemoval = true)`; the `MethodNameParser` pipeline replaces it.

Extending: a library depending on `micronaut-data-processor` can register extra `MethodMatcher` implementations under `META-INF/services` and be put on the processor path (`src/main/docs/guide/howItWorks.adoc`).

## Entity mapping (`MappedEntityVisitor`)

`MappedEntityVisitor` runs `computeMappingDefaults` for every persistent property, identity, composite identity and version: it resolves a `DataType` (from `@TypeDef`, a converter, or the Java type; JPA enums default to `INTEGER`/ordinal), records `converterPersistedType` for `AttributeConverter`s, turns an entity-typed property without `@Relation` into `MANY_TO_ONE`, and rejects a converter on a relation. It also writes an `@Indexes` aggregate, synthesises column transformers for generated ETags, validates `@JsonView`/`@JsonSubView` entities, and handles the Jackson `@JsonCreator` conflict: when the creator's arguments are not persistent properties it marks the type `@InstantiateWithDefaultConstructor` if a default constructor exists and there are no read-only properties, otherwise it fails with a message explaining the conflict. The visitor also consults a `micronaut.data.embedded.naming.strategy` compiler option with a `LEGACY` value when computing embedded-property naming.

## Annotation mappers

`AnnotationMapper` implementations (`data-processor/src/main/resources/META-INF/services/io.micronaut.inject.annotation.AnnotationMapper`) translate foreign annotations into Micronaut Data ones, so entities need no Micronaut annotations:

- `mappers/jpa/jakarta` and `mappers/jpa/jx` - `jakarta.persistence.*` and `javax.persistence.*` (`@Entity`, `@Table`, `@Column`, `@Id`, `@Embedded*`, relations, `@Convert`, `@Enumerated`, lifecycle events). The Jakarta set additionally has `StaticMetamodelAnnotationMapper`.
- `mappers/jta` - `jakarta.transaction` / `javax.transaction` `@Transactional` mapped to Micronaut's `@Transactional`.
- `mappers/spring` - Spring Data (`@Id`, `@Version`, `@CreatedDate`, `@LastModifiedDate`, `@Transient`, `@Transactional`, `Repository`).
- `mappers/jakarta/data` - Jakarta Data repository annotations (`@Find`, `@Insert`, `@Delete`, `@Update`, `@Save`, `@By`, `@OrderBy`, `@Select`, ...).

## Other pieces

- ANTLR grammar for a JQ-like query language generated into `io.micronaut.data.jq` (`data-processor/build.gradle`: `generateGrammarSource` with `-package io.micronaut.data.jq`); `processor/jq/JQCriteriaBuilderUtils` is the helper in that package (its internals were not read). The ANTLR tool configuration is removed from `api` so only the runtime is exposed.
- `processor/model` - `SourcePersistentEntity`, `SourcePersistentProperty`, `SourceAssociation`, `SourceEmbedded`; `processor/model/criteria` - source-level criteria builders (`SourcePersistentEntityCriteriaBuilder` and `impl` classes such as `MethodMatchSourcePersistentEntityCriteriaBuilderImpl`) used by the matchers to build a criteria query that a `QueryBuilder` renders.
- `data-document-processor` adds document mappers (`MappedEntityMapper`) on top of this module for MongoDB/Cosmos; its presence on the processor path is detected reflectively.
- `data-jpa-metamodel-processor` (`JpaMetamodelProcessor`, `JpaMetamodelProcessorVisitor`) is a separate processor for the JPA static metamodel.

See [Flows](../flows.md) for the end-to-end compile and run sequence.
