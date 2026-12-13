---
title: Documentation examples (doc-examples)
summary: What the doc-examples/* projects are - runnable sample apps per backend and language that feed the user guide and double as integration tests - and the multi-tenancy configurations they demonstrate.
order: 70
sources:
  - doc-examples
  - settings.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.data-native-example.gradle
  - doc-examples/jdbc-example-java/build.gradle
  - doc-examples/jdbc-example-java/gradle.properties
  - doc-examples/jdbc-example-java/src/main/java/example/ProductRepository.java
  - doc-examples/jdbc-multitenancy-schema-example-java/src/main/resources/application.yml
  - doc-examples/mongo-multitenancy-discriminator-example-java/src/main/resources/application.yml
  - src/main/docs/guide/dbc/dbcAttributeConverter.adoc
---

# Documentation examples (`doc-examples`)

`doc-examples/*` holds about eighty small Micronaut applications, each included individually in `settings.gradle` under "documentation samples". They are not published artifacts and no other module depends on them. They serve two purposes: the AsciiDoc guide in `src/main/docs/guide` embeds their source, and their own tests prove the documented snippets work against the current modules.

## How the guide uses them

Guide pages pull code with `snippet::` macros that name a class and a project, for example `snippet::example.Quantity[project-base="doc-examples/jdbc-example", source="main"]` in `src/main/docs/guide/dbc/dbcAttributeConverter.adoc`. Source files carry `// tag::name[]` / `// end::name[]` markers (see `ProductRepository` in `doc-examples/jdbc-example-java`) that select the fragment shown. The `project-base` in the macro omits the language suffix of the directory; how that is resolved is handled by the docs tooling and was not examined. Each language flavour (`-java`, `-groovy`, `-kotlin`, `-kotlin-ksp`, `-python`) is a separate project so the guide can show tabs per language. `jdbc-example-java` has a `gradle.properties` containing only `skipDocumentation=true`; what consumes that property was not traced.

## Inventory

| Family (directory prefix) | Backend / topic | Variants present |
|---|---|---|
| `jdbc-example`, `jdbc-example-records` | `@JdbcRepository` CRUD, joins, DTOs, JSON views, ETags, attribute converters, pessimistic locking, upserts; records-based entities | java, groovy, kotlin, python |
| `jdbc-vector-example`, `jdbc-geospatial`, `jdbc-jakarta-data-example` | Vector search, geometry types, Jakarta Data repositories | java, groovy, kotlin (+ python for vector) |
| `jdbc-multitenancy-{datasource,schema,discriminator}-example` | Multi-tenancy over JDBC | java, groovy, kotlin |
| `jdbc-sessionless-transaction-booking` | Oracle sessionless transactions (see `OracleTransactional` in `data-tx`) | java, groovy, kotlin |
| `jdbc-sqlite`, `jdbc-spring-tx-example-java`, `jdbc-spring-template-example` | SQLite, Spring transaction manager, Spring `JdbcTemplate` interop | various |
| `r2dbc-example`, `r2dbc-micrometer-example-java`, `r2dbc-multitenancy-*-example-java`, `jooq-r2dbc-postgres` | R2DBC repositories, metrics, multi-tenancy, jOOQ interop | java (+ groovy, kotlin, python for the base example) |
| `hibernate-example`, `hibernate-reactive-example`, `hibernate-multitenancy-discriminator-example-java`, `hibernate-spring-tx-example-java`, `hibernate-sync-and-reactive-example-java`, `example-hibernate-and-jdbc`, `jdbc-and-r2dbc-example-java`, `data-jpa-metamodel-entities-example-groovy` | JPA/Hibernate, Hibernate Reactive, mixing backends, JPA static metamodel | java, groovy, kotlin, kotlin-ksp, python as applicable |
| `mongo-example`, `mongo-example-records-java`, `mongo-jackson-example-java`, `mongo-reactive-example-kotlin`, `mongo-multitenancy-{database,datasource,discriminator}-example-java` | `@MongoRepository`, records, Jackson codecs, reactive driver, multi-tenancy | java, groovy, kotlin, kotlin-ksp, python |
| `azure-cosmos-example` | `@CosmosRepository` | java, groovy, kotlin, python |
| `coherence-example-java` | Coherence integration | java |

Each project follows the same layout: `src/main/java|groovy|kotlin/example` (entities, repositories, controller, `Application`), `src/main/resources/application.yml`, and `src/test/...` specs (e.g. `BookRepositorySpec`). Variants within one family reuse the same class names so guide snippets line up across languages.

## Build conventions

- Most projects apply `io.micronaut.build.internal.data-native-example` (`buildSrc/src/main/groovy/io.micronaut.build.internal.data-native-example.gradle`), which brings in the Micronaut application and Test Resources plugins and defines a `testExamples` task (depends on `test`). It also adds GraalVM native-image test configuration and, only when the `TESTPILOT_USERNAME` environment variable is set, restricts tests to the `example/oracle` package, forces the `oracle` Micronaut environment and swaps `application.yml` for `application-oracle.yml` if the datasource dialect is not Oracle. Oracle-specific repositories live in `example.oracle` packages (e.g. `jdbc-example-java/src/main/java/example/oracle`) and are guarded with `@Requires(notEnv="oracle")` on the H2 variants.
- Projects depend on the in-repo modules (`projects.micronautDataProcessor`, `projects.micronautDataJdbc`, ...) with `resolutionStrategy.preferProjectModules()`, so examples always compile against the working tree.
- Databases come from Micronaut Test Resources (containers), so running example tests needs Docker, except H2-based ones.

## Multi-tenancy examples

These show the three modes configured by `micronaut.data.multi-tenancy.mode` (see [Model and runtime](model-and-runtime.md)); the tenant is resolved from an HTTP header by enabling `micronaut.multitenancy.tenantresolver.httpheader.enabled`:

| Example | Configuration highlight |
|---|---|
| `jdbc-multitenancy-schema-example-java` | `mode: SCHEMA`, H2 datasource with `schema-generate: CREATE_DROP` and `schema-generate-names: [foo, bar]`, so schemas `foo` and `bar` exist for tenants |
| `jdbc-multitenancy-datasource-example-*` | `mode: DATASOURCE`: one datasource per tenant, resolved by name |
| `jdbc-multitenancy-discriminator-example-*` | `mode: DISCRIMINATOR` with a `@TenantId` property |
| `mongo-multitenancy-database-example-java` | `mode: SCHEMA` (how Mongo maps this mode to databases was not traced), with the `mongo:7.0` test container image pinned |
| `mongo-multitenancy-discriminator-example-java` | `mode: DISCRIMINATOR`, same pinned image (`MongoDB 8` does not start on Linux kernel 6.19+, per the comment in the file) |

The `jdbc-multitenancy-datasource` and `mongo-multitenancy-datasource` `application.yml` contents were not read; their mode follows from the directory names.

## When to touch these

Changing a public annotation or a configuration key usually breaks a guide snippet; search `src/main/docs/guide` for the class name and update the matching example in every language flavour. See [Development](../development.md) for build and CI.
