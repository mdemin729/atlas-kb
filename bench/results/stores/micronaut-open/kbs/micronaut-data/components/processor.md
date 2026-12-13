---
title: Annotation processor
summary: How data-processor turns @Repository interfaces into precomputed queries at compile time - visitors, MethodMatcher chain, annotation mappers, and the extra processors.
order: 20
sources:
  - data-processor/src/main/java/io/micronaut/data/processor/visitors/RepositoryTypeElementVisitor.java
  - data-processor/src/main/resources/META-INF/services/io.micronaut.data.processor.visitors.finders.MethodMatcher
  - data-processor/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor
  - data-processor/build.gradle
  - data-jpa-metamodel-processor/build.gradle
---

# Annotation processor (`data-processor`)

## Responsibility

Runs inside the Micronaut annotation-processing pipeline (Java, Groovy, Kotlin KSP) and, for each repository interface, decides how every abstract method will be implemented. Output is annotation metadata on the repository (`@DataMethod`, `@DataMethodQuery`, `@DataMethodQueryParameter` from `io.micronaut.data.intercept.annotation`), not generated Java source for queries.

## Visitors

Registered in `data-processor/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor`:

| Visitor | Purpose |
|---|---|
| `RepositoryTypeElementVisitor` | Main visitor for `@Repository` interfaces; `VisitorKind.ISOLATING`, `TypeElementQuery.onlyClass()` |
| `MappedEntityVisitor` | Builds entity metadata for `@MappedEntity` / JPA `@Entity` classes |
| `EntityEventVisitor` | Entity lifecycle callbacks (`@PrePersist` etc.) |
| `EmbeddableVisitor` | `@Embeddable` types |
| `GenerateJakartaDataMetamodelVisitor` | Jakarta Data static metamodel (`@GenerateJakartaDataMetamodel`) |

## RepositoryTypeElementVisitor behaviour

- Skips interfaces without a declared `Repository` stereotype and avoids duplicate visits (`visitedRepositories`).
- Postpones a repository to the next processing round if it has unresolved interface/superclass types (`ElementPostponedToNextRoundException`).
- Fails with a `ProcessingException` if the repository carries `DocumentProcessorRequired` but `data-document-processor` is not on the processor path (detected through `ClassUtils.isPresent` on `io.micronaut.data.document.processor.mapper.MappedEntityMapper`).
- Maps parameter types to roles (`TypeRole.PAGEABLE`, `SORT`, `LIMIT`, `PAGE`, `SLICE`, `CURSORED_PAGE`, `SPECIFICATION_*`) for Micronaut, Spring Data (`org.springframework.data.domain.*`) and Jakarta Data (`jakarta.data.*`) types; extra roles can be declared on `@RepositoryConfiguration(typeRoles=...)`.
- Resolves the `QueryBuilder` from the repository annotation (`SqlQueryBuilder`, `JpaQueryBuilder`, ...) and configures SQL dialect options.
- Iterates `element.getMethods()` and matches each method against the ordered list of `MethodMatcher`s.

## MethodMatcher chain

Loaded with `SoftServiceLoader` and ordered with `OrderUtil.sort`. Registered order (services file): specification matchers (`FindSpecification`, `CountSpecification`, `DeleteAllSpecification`, `UpdateAllSpecification`, `ExistsSpecification`), `RawQueryMethodMatcher` (`@Query`), `ReservationMethodMatcher`, `ExistsMethodMatcher`, `DeleteMethodMatcher`, `FindMethodMatcher`, `CountMethodMatcher`, `UpdateMethodMatcher`, `UpsertMethodMatcher`, `SaveMethodMatcher`, `VectorSearchMethodMatcher`, `ProcedureMethodMatcher`, `JakartaDataQueryMethodMatcher`. Pattern matchers parse names (`MethodNameParser`) like `findByNameAndAgeGreaterThan` using `Restrictions` and `Projections`. A match yields a `MethodMatchInfo` naming the runtime `DataInterceptor` class and the query.

Extending: a library depending on `micronaut-data-processor` can add `MethodMatcher` entries under `META-INF/services` and be put on the processor path (`src/main/docs/guide/howItWorks.adoc`).

## Annotation mappers

`AnnotationMapper` implementations translate foreign annotations into Micronaut Data ones, so entities need no Micronaut annotations:

- `mappers/jpa/jakarta` and `mappers/jpa/jx` - `jakarta.persistence.*` and `javax.persistence.*` (`@Entity`, `@Table`, `@Column`, `@Id`, relations, lifecycle events).
- `mappers/jta` - `jakarta.transaction` / `javax.transaction` `@Transactional`.
- `mappers/spring` - Spring Data (`@Id`, `@Version`, `@CreatedDate`, `@Transactional`, `Repository`).
- `mappers/jakarta/data` - Jakarta Data repository annotations (`@Find`, `@Insert`, `@Delete`, `@Query`, `@OrderBy`, ...).

## Other pieces

- ANTLR grammar for a JQ-like query language generated into `io.micronaut.data.jq` (`data-processor/build.gradle`; `processor/jq/JQCriteriaBuilderUtils`).
- `processor/model` - `SourcePersistentEntity`, `SourcePersistentProperty`, source-level criteria builders (`SourcePersistentEntityCriteriaBuilder`).
- `data-document-processor` adds document mappers (`MappedEntityMapper`) on top of this module for MongoDB/Cosmos.
- `data-jpa-metamodel-processor` (`JpaMetamodelProcessor`, `JpaMetamodelProcessorVisitor`) is a separate processor for the JPA static metamodel.

See [Flows](../flows.md) for the end-to-end compile and run sequence.
