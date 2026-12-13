---
title: Technology Compatibility Kit (data-tck)
summary: What data-tck contains - shared entities, repositories and abstract Spock specs that JDBC, R2DBC and other backends extend - and how a backend plugs into it.
order: 60
sources:
  - data-tck
  - data-tck/build.gradle
  - data-tck/src/main/groovy/io/micronaut/data/tck/tests/AbstractRepositorySpec.groovy
  - data-tck/src/main/groovy/io/micronaut/data/tck/tests/TestResourcesDatabaseTestPropertyProvider.groovy
  - data-tck/src/main/java/io/micronaut/data/tck/repositories/PersonRepository.java
  - data-jdbc/src/test/groovy/io/micronaut/data/jdbc/h2/H2RepositorySpec.groovy
---

# Technology Compatibility Kit (`data-tck`)

`data-tck` is a library, not a test module: its `src/main` holds the entities, repository interfaces and abstract Spock specifications that every SQL-style backend runs against its own database, so behaviour is checked identically across drivers. It is included in `settings.gradle` under "Test Compatibility Kit" next to `data-document-tck` (document stores) and is kept out of the BOM (`-tck` modules are excluded; see [Architecture](../architecture.md)). Jakarta Data's own TCK runners are separate (`jakarta-data-tck/*`, see [Development](../development.md)).

## Layout

| Path | Contents |
|---|---|
| `data-tck/src/main/java/io/micronaut/data/tck/entities` | Shared domain model (`Person`, `Book`, `Author`, `Genre`, `Company`, `Country`/`CountryRegion`/`City`, `Car`, `Face`/`Nose`, `Meal`/`Food`, `Student`, `BasicTypes`, `ArraysEntity`, `JsonEntity`, id-class and embedded-id entities, DTOs such as `PersonDto`, `BookDto`, ...) |
| `data-tck/src/main/java/io/micronaut/data/tck/jdbc/entities` | SQL-specific entities: `User`/`Role`/`UserRole`, `Employee`, `Project`, `IntervalEntity`, `geo/*` (geometry, hotels, districts) and `upsert/*` entities (composite and embedded conflict keys, auto-populated upserts) |
| `data-tck/src/main/java/io/micronaut/data/tck/repositories` | Repository interfaces, usually extending `CrudRepository` and `PageableRepository`, many with specification support (`JpaSpecificationExecutor`) and with sync, `CompletableFuture`, RxJava and Reactor variants (`PersonRepository`, `PersonAsyncRepository`, `PersonReactiveRepository`, `StreamingPersonRepository`, `BookRepository`, ...) |
| `data-tck/src/main/groovy/io/micronaut/data/tck/tests` | Abstract specs: `AbstractRepositorySpec`, `AbstractAsyncRepositorySpec`, `AbstractReactiveRepositorySpec`, `AbstractStreamingSpec`, `AbstractReactiveStreamingSpec`, `AbstractCriteriaSpec`, `AbstractQuerySpec`, `AbstractPageSpec`, `AbstractCursoredPageSpec`, `AbstractJoinSpec`, `AbstractJoinFetchSpec`, `AbstractEventsSpec`, `AbstractTransactionSpec`, `AbstractConnectableSpec`, `AbstractMultitenancySpec`, `AbstractDiscriminatorMultitenancySpec`, `AbstractJSONSpec`, `AbstractGeoSpec`, `AbstractArraysSpec`, `AbstractUUIDSpec`, `AbstractUpsertSpec`, `AbstractSchemaSpec`, `metamodel/*` |

Repository methods mix derived queries (`countByAgeGreaterThan`, `deleteByNameLike`), `@Query` SQL with named parameters and `@Parameter` renames, and calls with `Pageable`, `Sort` and cursored pageables, so the specs exercise both the compile-time processor and the runtime interceptors.

## Build

`data-tck/build.gradle` applies the internal `data-tck` and `data-tck-module` plugins. The module compiles its repositories with `data-processor` and `data-jpa-metamodel-processor` on the annotation-processor path (so the `Person_`-style metamodel classes exist), exposes (`api`) `data-model`, `data-tx`, Micronaut validation and HTTP client, Reactor, RxJava 3, micronaut-test (Spock and JUnit 5), both JPA APIs and the Jakarta Data API, and depends on `data-jdbc` as `compileOnly`.

## How a backend uses it

1. A backend adds `testImplementation projects.micronautDataTck` (found in `data-jdbc`, `data-r2dbc`, `data-hibernate-jpa`, `data-hibernate-reactive`, `data-processor`, `data-runtime`, the Spring modules and the connection/transaction Hibernate and JDBC modules).
2. For each database it writes a concrete spec that extends an abstract spec and implements the abstract getters (`getPersonRepository()`, `getBookRepository()`, ... in `AbstractRepositorySpec`), usually with a repository declared per database using that backend's stereotype and dialect. Examples: `data-jdbc/src/test/groovy/io/micronaut/data/jdbc/h2/H2RepositorySpec.groovy`, `.../postgres/PostgresRepositorySpec.groovy`, and the R2DBC counterparts under `data-r2dbc/src/test/groovy/io/micronaut/data/r2dbc/`.
3. Database properties come from the `*TestPropertyProvider` traits. The TCK-provided trait `TestResourcesDatabaseTestPropertyProvider` builds `datasources.<name>.*` properties from a `dialect()`: it sets `micronaut.test.resources.scope` and `db-type` (`postgresql`, `h2`, `mssql`, `oracle`, `mysql`), `schema-generate` (default `CREATE`), `dialect`, and `packages` (the spec's package plus `io.micronaut.data.tck.entities` and `io.micronaut.data.tck.jdbc.entities`), so [JDBC's `SchemaGenerator`](backends.md) creates the TCK tables. Tests need Docker through Micronaut Test Resources except for H2.

## Gotchas

- Adding a repository to the TCK means every backend spec that lists the getter must supply it; abstract getters make the compiler enforce this.
- `AbstractRepositorySpec` imports Spock's `@IgnoreIf`, so some shared features are conditionally skipped; how backend-specific exclusions are expressed in each concrete spec was not surveyed.
- Because the TCK is compiled with the processor, a processor change that breaks compilation of a TCK repository fails the build of every backend module that consumes it.
