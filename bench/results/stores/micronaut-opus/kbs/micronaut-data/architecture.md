---
title: Architecture
summary: C4-style view of Micronaut Data - compile-time processor, model/runtime core, pluggable JDBC/R2DBC/JPA/MongoDB/Cosmos back ends, tx/connection layers, and how Gradle modules map to them.
order: 10
sources:
  - settings.gradle
  - README.md
  - data-model/build.gradle
  - data-processor/build.gradle
  - data-runtime/build.gradle
  - data-jdbc/build.gradle
  - data-r2dbc/build.gradle
  - data-hibernate-jpa/build.gradle
  - data-mongodb/build.gradle
  - data-azure-cosmos/build.gradle
  - data-tx/build.gradle
  - data-connection/build.gradle
  - data-model/src/main/java/io/micronaut/data/annotation/Repository.java
  - data-model/src/main/java/io/micronaut/data/annotation/RepositoryConfiguration.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/intercept/DataIntroductionAdvice.java
---

# Architecture

Micronaut Data is a **library**, not a service. It is a multi-module Gradle build (`settings.gradle`) that publishes Maven artifacts under the group `io.micronaut.data` (`gradle.properties`). Applications put these artifacts on their compile and annotation-processor classpaths. The README describes the central idea: queries for repository interfaces are worked out **at compile time** by an annotation processor. A thin runtime then runs those queries without reflection or runtime proxies (`README.md`).

## Context view

```mermaid
flowchart LR
    dev["Application developer<br/>writes @Repository interfaces and entities"]
    subgraph app["Micronaut application (JVM)"]
        compiler["javac / kapt / KSP / Groovy compiler<br/>+ Micronaut Data annotation processors"]
        runtime["Micronaut Data runtime<br/>(repository beans)"]
    end
    core["Micronaut Core<br/>(DI, AOP, introspection)"]
    rdbms["Relational databases<br/>H2, MySQL, Postgres, Oracle,<br/>SQL Server, SQLite"]
    mongo["MongoDB"]
    cosmos["Azure Cosmos DB"]
    hib["Hibernate ORM / Hibernate Reactive"]
    spring["Spring Data / Spring TX<br/>(optional compatibility)"]

    dev -->|"source code"| compiler
    compiler -->|"bean definitions with @DataMethod metadata"| runtime
    runtime -->|"uses"| core
    runtime -->|"JDBC / R2DBC"| rdbms
    runtime -->|"JPA"| hib
    hib -->|"JDBC / Vert.x"| rdbms
    runtime -->|"Mongo Java driver"| mongo
    runtime -->|"Azure Cosmos SDK"| cosmos
    runtime -.->|"adapters"| spring
```

The two kinds of user are the **developer**, who declares repositories and entities and runs the build, and the **running application**, which injects the generated repository beans. External systems are only reached through the drivers and SDKs that the application already has: JDBC drivers, R2DBC drivers, the MongoDB driver, the Azure Cosmos SDK, and Hibernate.

## Container / module view

Every unit below is a published JAR; nothing in this repository is deployed on its own. The names are Gradle project directories. With `useStandardizedProjectNames = true` (`settings.gradle:23`) each one is published as `micronaut-<dir>`, for example `micronaut-data-jdbc`.

```mermaid
flowchart TD
    subgraph compile["Compile time"]
        processor["data-processor<br/>RepositoryTypeElementVisitor, MethodMatchers"]
        docproc["data-document-processor<br/>Mongo/Cosmos mappers and matchers"]
        metaproc["data-jpa-metamodel-processor<br/>JPA static metamodel"]
    end
    subgraph core["Core"]
        model["data-model<br/>annotations, repository interfaces,<br/>query builders, operations SPI"]
        runtime["data-runtime<br/>DataIntroductionAdvice, interceptors,<br/>mappers, events, criteria"]
        docmodel["data-document-model<br/>MongoQueryBuilder, CosmosSqlQueryBuilder"]
        conn["data-connection"]
        tx["data-tx"]
    end
    subgraph backends["Back ends"]
        jdbc["data-jdbc"]
        r2dbc["data-r2dbc"]
        hjpa["data-hibernate-jpa"]
        hreact["data-hibernate-reactive"]
        mongodb["data-mongodb"]
        cosmos["data-azure-cosmos"]
    end
    processor --> model
    docproc --> processor
    docproc --> docmodel
    metaproc --> processor
    runtime --> model
    runtime --> tx
    tx --> conn
    jdbc --> runtime
    r2dbc --> runtime
    hjpa --> runtime
    hreact --> hjpa
    mongodb --> runtime
    mongodb --> docmodel
    cosmos --> runtime
    cosmos --> docmodel
```

Not shown in the diagram: `data-jdbc` also depends on `data-tx-jdbc` and `data-connection-jdbc`, and `data-hibernate-jpa` depends on `data-tx-hibernate` and `data-jpa`. The Spring adapters (`data-spring`, `data-spring-jdbc`, `data-spring-jpa`) sit beside the back ends. See [Transactions and connections](components/transactions-and-connections.md).

| Module | Role | Page |
|---|---|---|
| `data-model` | Public annotations (`@Repository`, `@MappedEntity`, `@Query`…), repository interfaces (`CrudRepository`, `PageableRepository`, reactive/async variants), the `RepositoryOperations` SPI, the persistent model and the query builders (`SqlQueryBuilder`, `JpaQueryBuilder`) | [Model and runtime](components/model-and-runtime.md) |
| `data-processor` | Annotation processor that turns repository methods into queries and `@DataMethod` metadata | [Annotation processor](components/annotation-processor.md) |
| `data-document-processor`, `data-document-model` | Processor add-on and query builders for document stores | [Document back ends](components/document-backends.md) |
| `data-jpa-metamodel-processor` | Generates JPA static metamodel classes | [Annotation processor](components/annotation-processor.md) |
| `data-runtime` | Introduction advice, default interceptors, result mapping, entity events, multi-tenancy, configuration | [Model and runtime](components/model-and-runtime.md) |
| `data-connection`, `data-connection-jdbc`, `data-connection-hibernate` | Connection management abstraction and its implementations | [Transactions and connections](components/transactions-and-connections.md) |
| `data-tx`, `data-tx-jdbc`, `data-tx-hibernate` | `@Transactional` support and transaction managers | [Transactions and connections](components/transactions-and-connections.md) |
| `data-jdbc`, `data-r2dbc` | SQL back ends | [SQL back ends](components/sql-backends.md) |
| `data-jpa`, `data-hibernate-jpa`, `data-hibernate-reactive` | JPA back ends | [JPA and Hibernate](components/jpa-hibernate.md) |
| `data-mongodb`, `data-azure-cosmos` | Document back ends | [Document back ends](components/document-backends.md) |
| `data-spring`, `data-spring-jdbc`, `data-spring-jpa` | Spring Data / Spring TX interop | [Transactions and connections](components/transactions-and-connections.md) |
| `data-bom` | BOM covering all modules except benchmarks, examples and `*-tck` (`data-bom/build.gradle`) | [Interfaces](interfaces.md) |
| `data-tck`, `data-document-tck`, `jakarta-data-tck/*` | Shared test suites | [Development](development.md) |

## Key design decisions

### Queries are computed at compile time

`RepositoryTypeElementVisitor` (`data-processor/src/main/java/io/micronaut/data/processor/visitors/RepositoryTypeElementVisitor.java`) visits every type that carries the `@Repository` stereotype. For each abstract method it runs the ordered list of `MethodMatcher`s. The matcher that succeeds produces a query string through the repository's `QueryBuilder`. The query is then written back onto the method as `@Query` and `@DataMethod` annotation metadata. If no matcher can implement the method, **compilation fails** (`ProcessingException` "No possible implementations found"). This is why the README speaks of "type safety" and "no query translation" at run time.

### Runtime = introduction advice plus a per-method interceptor

`@Repository` is meta-annotated with `@Introduction` and `@DefaultScope(Prototype.class)` (`data-model/src/main/java/io/micronaut/data/annotation/Repository.java`). Micronaut therefore generates a bean that implements the interface, and every call goes to `DataIntroductionAdvice`. The advice reads `@DataMethod(interceptor=…)`, resolves a `DataInterceptor` (for example `DefaultFindAllInterceptor`), and passes it the back end's `RepositoryOperations` bean. See [Flows](flows.md).

### One stereotype per back end

Each back end adds a stereotype annotation that carries a `@RepositoryConfiguration`, which selects the compile-time query builder and the runtime operations type:

| Stereotype | `queryBuilder` | `operations` | Source |
|---|---|---|---|
| plain `@Repository` (JPA) | `JpaQueryBuilder` (default) | `RepositoryOperations` → resolved as `PrimaryRepositoryOperations` | `data-model/.../RepositoryConfiguration.java` |
| `@JdbcRepository` | `SqlQueryBuilder` | `JdbcRepositoryOperations` | `data-jdbc/src/main/java/io/micronaut/data/jdbc/annotation/JdbcRepository.java` |
| `@R2dbcRepository` | `SqlQueryBuilder` | `R2dbcRepositoryOperations` | `data-r2dbc/src/main/java/io/micronaut/data/r2dbc/annotation/R2dbcRepository.java` |
| `@MongoRepository` | `MongoQueryBuilder` | `MongoRepositoryOperations` | `data-mongodb/src/main/java/io/micronaut/data/mongodb/annotation/MongoRepository.java` |
| `@CosmosRepository` | `CosmosSqlQueryBuilder` | `CosmosRepositoryOperations` | `data-azure-cosmos/src/main/java/io/micronaut/data/cosmos/annotation/CosmosRepository.java` |

`@MongoRepository` and `@CosmosRepository` are also marked `@DocumentProcessorRequired`. The core processor rejects them unless `data-document-processor` is on the processor path (`RepositoryTypeElementVisitor.java:258`).

### No reflection; GraalVM-friendly

The runtime builds entity models from Micronaut bean introspections (`RuntimeEntityRegistry`, `BeanIntrospector`) and not from reflection. Most modules run `micronaut-graal` as an annotation processor (for example `data-jdbc/build.gradle`), and CI runs native-image test matrices (`.github/workflows/graalvm-latest.yml`).

### One operations bean per data source

Back-end operations are `@EachBean` beans: `DefaultJdbcRepositoryOperations` for each `DataSource`, `HibernateJpaOperations` for each `DataSource`, and `DefaultMongoRepositoryOperations` for each `MongoClient`. A repository picks its data source by name through `@Repository("name")` or the alias members of the stereotypes. The data-source multi-tenancy mode can override that choice for each call (`DataInterceptorResolver`).

### Optional integrations are `compileOnly`

Reactor, RxJava 3, Kotlin coroutines, Jakarta Data, Spring and vendor drivers are mostly `compileOnly` (see the `build.gradle` of each module). The feature turns on only when the application brings the dependency.

## Directory layout

| Path | Contents |
|---|---|
| `data-*/` | Published library modules (see table above) |
| `data-tck/`, `data-document-tck/` | Shared Spock/JUnit specs and entities that back-end tests reuse |
| `jakarta-data-tck/{support,hibernate,jdbc,mongodb}` | Runs the Jakarta Data TCK against the back ends |
| `doc-examples/` | Example projects in Java, Groovy, Kotlin (kapt and KSP) and Python that are embedded in the user guide |
| `benchmarks/` | JMH benchmarks comparing Micronaut Data with Spring Data |
| `test-annotation-processor-java/`, `test-suite-data-jdbc-sqlite/` | Additional test suites included in `settings.gradle` (`test-suite-sqlite/` has a build script but is not included in `settings.gradle`) |
| `buildSrc/src/main/groovy/` | Convention plugins (`io.micronaut.build.internal.data-module`, `data-tck`, `data-example`, …) |
| `src/main/docs/guide/` | Asciidoc user guide (`toc.yml`) |
| `gradle/libs.versions.toml` | Version catalog |
| `.github/workflows/` | CI, release and native-image workflows |
