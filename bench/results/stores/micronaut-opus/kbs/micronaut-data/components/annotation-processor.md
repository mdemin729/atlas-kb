---
title: Annotation processor
summary: How data-processor turns @Repository interface methods into queries at compile time - visitors, MethodMatcher chain, type roles, dialects, Jakarta Data JQ parsing, and the @DataMethod output.
order: 40
sources:
  - data-processor/build.gradle
  - data-processor/src/main/java/io/micronaut/data/processor/visitors/RepositoryTypeElementVisitor.java
  - data-processor/src/main/resources/META-INF/services/io.micronaut.data.processor.visitors.finders.MethodMatcher
  - data-processor/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor
  - data-processor/src/main/antlr/JQ.g4
  - data-document-processor/src/main/java/io/micronaut/data/document/processor
  - data-jpa-metamodel-processor/src/main/java/io/micronaut/data/processor/jpa/metamodel/JpaMetamodelProcessor.java
  - data-model/src/main/java/io/micronaut/data/intercept/annotation/DataMethod.java
---

# Annotation processor

`data-processor` (published as `micronaut-data-processor`) is the compile-time half of Micronaut Data. Applications add it to `annotationProcessor` (Java), `kapt`/`ksp` (Kotlin), or to the compile classpath for Groovy and Python. It runs as a set of Micronaut `TypeElementVisitor`s inside Micronaut's own `inject-java`/`inject-groovy`/KSP processing, so it is language-neutral: it works on Micronaut's AST abstraction (`ClassElement`, `MethodElement`), not on `javax.lang.model` directly.

## Registered extension points

| Service file (`data-processor/src/main/resources/META-INF/services/`) | Entries |
|---|---|
| `io.micronaut.inject.visitor.TypeElementVisitor` | `RepositoryTypeElementVisitor`, `MappedEntityVisitor`, `EntityEventVisitor`, `EmbeddableVisitor`, `GenerateJakartaDataMetamodelVisitor` |
| `io.micronaut.data.processor.visitors.finders.MethodMatcher` | The 17 matchers listed below |
| `io.micronaut.inject.annotation.AnnotationMapper` | JPA (`mappers/jpa/jakarta`, `mappers/jpa/jx`), JTA (`mappers/jta`), Spring (`mappers/spring`) and Jakarta Data (`mappers/jakarta/data`) annotation mappers |
| `io.micronaut.inject.visitor.PackageElementVisitor` | `GenerateJakartaDataMetamodelVisitor` (registered as both a type and a package visitor; related annotation: `@GenerateJakartaDataMetamodel` in `data-model`) |

The **annotation mappers** are why Micronaut Data understands foreign annotations. `jakarta.persistence.Entity`, `javax.persistence.*`, Spring Data's `@Id`/`@CreatedDate`/`@Transactional` and Jakarta Data's `@Find`/`@Insert`/`@Delete` are all translated at compile time into Micronaut Data's own annotations (`@MappedEntity`, `@Id`, `@DateCreated`, `@io.micronaut.transaction.annotation.Transactional`, …). The runtime only ever sees the Micronaut Data annotations.

## RepositoryTypeElementVisitor

`RepositoryTypeElementVisitor` (`data-processor/src/main/java/io/micronaut/data/processor/visitors/RepositoryTypeElementVisitor.java`) implements `TypeElementVisitor<Repository, Object>`. Its `visitClass` method:

1. Skips repositories it has already visited. If the element is `@DocumentProcessorRequired` and the document processor is missing, it throws a `ProcessingException` (line 258).
2. Postpones the element to the next round when its supertypes are still unresolved (`ElementPostponedToNextRoundException`).
3. Resolves the SQL dialect and its optional target version. The order is `@JdbcRepository(dialect)`, then `@R2dbcRepository(dialect)`, then `@Repository(dialect)`, then `Dialect.ANSI`. The resolved version is recorded in `@SqlQueryConfiguration` (`configureSqlDialectOptions`, lines 332–420).
4. Creates the `QueryBuilder` named in `@RepositoryConfiguration(queryBuilder)`.
5. Collects **type roles**: built-in types (`Pageable`, `Sort`, `Page`, `Slice`, `CursoredPage`, `Limit`, specifications), the Spring Data equivalents, the Jakarta Data equivalents (`jakarta.data.page.PageRequest`, `jakarta.data.Order`, `jakarta.data.restrict.Restriction`, …), and any extra `@TypeRole`s declared on the stereotype (lines 159–200, 277–289).
6. Builds an entity resolver that lazily visits entity classes with `MappedEntityVisitor` and caches them as `SourcePersistentEntity`.
7. Calls `visitRepositoryMethod` for every method.

### Method matching

`visitRepositoryMethod` (line 454) ignores non-abstract and static methods, and methods that already declare `@DataMethod`. For the others it creates a `MethodMatchContext` and asks each `MethodMatcher` in order (sorted with `OrderUtil`) for a `MethodMatch`. The first matcher whose `buildMatchInfo` returns non-null wins. Its `MethodMatchInfo` goes to `processMethodInfo`.

| Matcher (`visitors/finders/…`) | Handles |
|---|---|
| `spec.FindSpecificationMethodMatcher`, `CountSpecification…`, `DeleteAllSpecification…`, `UpdateAllSpecification…`, `ExistsSpecification…` | JPA-criteria style `JpaSpecificationExecutor` methods |
| `RawQueryMethodMatcher` | Methods with an explicit `@Query` |
| `ReservationMethodMatcher` | `@Reservable` reservation methods |
| `ExistsMethodMatcher`, `DeleteMethodMatcher`, `FindMethodMatcher`, `CountMethodMatcher`, `UpdateMethodMatcher`, `UpsertMethodMatcher`, `SaveMethodMatcher` | Name-based finders such as `findByTitleAndAuthor`, `countBy…`, `deleteBy…`, plus the CRUD methods |
| `VectorSearchMethodMatcher` | Vector similarity search methods |
| `ProcedureMethodMatcher` | Stored procedures (`@Procedure`) |
| `JakartaDataQueryMethodMatcher` | Jakarta Data `@Query` strings, parsed with the ANTLR grammar `data-processor/src/main/antlr/JQ.g4` (adapted from Jakarta Query 1.0) through `JQCriteriaBuilderUtils` |

Name-based methods are parsed by `MethodNameParser` into a source-side JPA criteria model (`processor/model/criteria/SourcePersistentEntityCriteriaBuilder` and friends). The model is then rendered by the repository's `QueryBuilder`. The same `QueryBuilder` classes in `data-model` are also used at run time for dynamic criteria. That is why they live in `data-model` and not in the processor.

When nothing matches, the visitor either logs the collected possible failures or reports "No possible implementations found", and compilation fails.

### Output: `@Query` and `@DataMethod`

`processMethodInfo` (line 603) writes the result onto the method's annotation metadata:

- `@Query(value=…)` containing the generated query, plus `countQuery` for pages and `update` for update statements. Raw queries get their parameter placeholders rewritten (`rawQuery`, `rawCountQuery`).
- `@Join` entries for the join paths that were computed.
- `@DataMethod` with `interceptor` (the runtime `DataInterceptor` class, required), `rootEntity`, `resultType`/`resultDataType`, `dto`, `optimisticLock`, `readGeneratedId`, the parameter type roles with their indexes, the return-type role, and the parameter bindings. Member names are constants in `data-model/src/main/java/io/micronaut/data/intercept/annotation/DataMethod.java`.

This metadata is the whole contract between compile time and run time. If it is missing at run time, `DataInterceptorResolver` fails with "Micronaut Data method is missing compilation time query information".

## Document processor

`data-document-processor` is a separate processor that **must** be on the processor path for `@MongoRepository` and `@CosmosRepository`:

| Class | Purpose |
|---|---|
| `document/processor/mapper/MappedEntityMapper`, `MappedIdMapper`, `MappedPropertyMapper`, `MappedRelationMapper`, `EmbeddableMapper`, `MappedEmbeddedIdMapper`, `TransientMapper` | Add serde (`@Serdeable`-style) metadata to entities so that `micronaut-serde` can encode them as BSON or JSON |
| `document/processor/matchers/MongoRawQueryMethodMatcher` | Raw `@MongoFindQuery`/`@MongoAggregateQuery`/… methods |
| `document/processor/matchers/MongoExecutorQueryMethodMatcher` | `MongoQueryExecutor` methods |

The core visitor detects it by checking whether `io.micronaut.data.document.processor.mapper.MappedEntityMapper` is on the classpath (`RepositoryTypeElementVisitor.java:141`).

## JPA metamodel processor

`data-jpa-metamodel-processor` contributes `JpaMetamodelProcessorVisitor`. It uses `JpaMetamodelProcessor` (`data-jpa-metamodel-processor/src/main/java/io/micronaut/data/processor/jpa/metamodel/JpaMetamodelProcessor.java`) to generate JPA static metamodel classes (`Entity_`) with `micronaut-sourcegen`, driven by the processor's `SourcePersistentEntity`. Generation is controlled by the build-time flag `micronaut.data.jpa.metamodel.enabled` (`JPA_METAMODEL_ENABLED_FLAG`, line 56). The output carries `jakarta.persistence.metamodel.StaticMetamodel` and `jakarta.annotation.Generated`.

## Dependencies

From `data-processor/build.gradle`: `api` dependencies are `micronaut-data-model`, `jakarta.persistence-api` and `antlr4-runtime`. `implementation` dependencies are `micronaut-sourcegen-generator` and `micronaut-sourcegen-generator-java`. The ANTLR tool configuration is deliberately removed from `api` so that the parser generator does not leak onto users' classpaths (lines 6–12).

## Non-obvious behaviour

- Entities are resolved **per repository** without postponing. See the comment that references `MappedEntityVisitor#resolveJsonCreatorConflictForRepository` (line 293).
- A method that already declares `@DataMethod` is left alone, so hand-written metadata takes precedence.
- Jakarta Data `Constraint` parameter types get the `SPECIFICATION_CONSTRAINT` role when `jakarta.data.constraint.Constraint` is on the classpath (`getParametersInRole`).
- Tests for the processor live in `data-processor/src/test` (Groovy/Spock), and in `test-annotation-processor-java` for javac-specific behaviour.
