---
title: Glossary
summary: Definitions of Micronaut Data terms - introduction advice, @DataMethod, type role, stereotype, RepositoryOperations, stored/prepared query, dialect, TCK, sessionless transaction and more.
order: 110
sources:
  - data-model/src/main/java/io/micronaut/data/annotation/Repository.java
  - data-model/src/main/java/io/micronaut/data/annotation/TypeRole.java
  - data-model/src/main/java/io/micronaut/data/intercept/annotation/DataMethod.java
  - data-model/src/main/java/io/micronaut/data/model/runtime/StoredQuery.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/multitenancy/MultiTenancyMode.java
  - data-tx/src/main/java/io/micronaut/transaction/annotation/OracleTransactional.java
---

# Glossary

| Term | Meaning in this repository |
|---|---|
| **AoT / compile-time query** | The query string (SQL, JPA-QL, Mongo JSON, Cosmos SQL) is produced by the annotation processor while the application compiles. The runtime never parses method names. See [Annotation processor](components/annotation-processor.md). |
| **Introduction advice** | Micronaut AOP feature that implements an interface or abstract class at compile time and sends every call to an interceptor. `@Repository` is meta-annotated with `@Introduction`. The interceptor is `DataIntroductionAdvice`. |
| **`@DataMethod`** | Internal annotation that the processor adds to each repository method. It names the runtime `DataInterceptor` class and carries the root entity, result type, parameter roles and bindings (`data-model/.../intercept/annotation/DataMethod.java`). |
| **DataInterceptor** | Runtime strategy for one kind of operation, for example `FindAllInterceptor`, `SaveEntityInterceptor` or `DeleteAllInterceptor`. Default implementations live in `data-runtime/.../intercept` (sync, `async`, `reactive`, `criteria`). |
| **RepositoryOperations** | Back-end SPI that interceptors call (`findAll`, `persist`, `update`, `delete`, …). Implementations: `DefaultJdbcRepositoryOperations`, `DefaultR2dbcRepositoryOperations`, `HibernateJpaOperations`, `DefaultMongoRepositoryOperations`, `DefaultReactiveCosmosRepositoryOperations`, and others. |
| **PrimaryRepositoryOperations** | Fallback operations type used when a repository's `@RepositoryConfiguration` does not name one, which is the case for plain JPA `@Repository`. |
| **Stereotype (repository)** | An annotation meta-annotated with `@Repository` and `@RepositoryConfiguration`: `@JdbcRepository`, `@R2dbcRepository`, `@MongoRepository`, `@CosmosRepository`. It selects the query builder and operations type. |
| **Type role** | A parameter or return type with special meaning, such as `pageable`, `sort`, `slice`, `page`, `cursoredPage`, `querylimit`, `entity`, `entities`, `id`, specifications, `tx-status` (R2DBC) or the partition key (Cosmos). It is not treated as a query parameter. Defined by `@TypeRole` and registered in `RepositoryTypeElementVisitor`. |
| **Method matcher** | Processor plug-in (`MethodMatcher`) that recognises one family of repository methods, for example `find…By…`, `count…`, `@Query` raw queries, procedures or vector search. They are loaded from `META-INF/services`. |
| **StoredQuery / PreparedQuery / PagedQuery** | Runtime representations of a compiled query. A `StoredQuery` is built once from annotation metadata. A `PreparedQuery` is that query bound to the arguments of one invocation. A `PagedQuery` is used for implicit queries without a `@Query` (`data-model/.../model/runtime/`). |
| **Specification** | JPA-criteria style predicate/query/update/delete object passed to `JpaSpecificationExecutor` methods. The query is built at run time with `RuntimeCriteriaBuilder` and the runtime `QueryBuilder`. |
| **Dialect** | SQL flavour used for generation and runtime behaviour: `H2`, `MYSQL`, `POSTGRES`, `SQL_SERVER`, `ORACLE`, `SQLITE`, `ANSI`. It can have a target version (since 5.2). |
| **DTO projection** | A repository method that returns a non-entity introspected type. The processor generates a projection query and the runtime maps rows with `DTOMapper` (`@DataMethod(dto = true)`). |
| **Join fetch** | `@Join` on a method that adds joins to the generated query. The SQL back ends map joined rows into an entity graph with `SqlResultEntityTypeMapper`. |
| **Entity events** | Lifecycle callbacks (`PrePersist`, `PostLoad`, …) implemented by `EntityEventListener`s. Built-in listeners handle `@DateCreated`/`@DateUpdated`, UUID ids, `@Version`, `@TenantId` and `@AutoPopulated`. |
| **Multi-tenancy mode** | `DATASOURCE` (data source per tenant), `SCHEMA` (schema per tenant) or `DISCRIMINATOR` (shared table with a `@TenantId` column). Set with `micronaut.data.multi-tenancy.mode`. |
| **Connection management** | The `data-connection` layer (`ConnectionOperations`, `@Connectable`) that binds a JDBC connection, Hibernate session, R2DBC connection or Mongo `ClientSession` to the propagated context. |
| **Sessionless transaction (Oracle)** | Oracle Database feature, exposed through `@OracleTransactional`, that lets a transaction be suspended and resumed on other connections by transaction id. Implemented in `data-tx-jdbc/.../oracle`. |
| **Recoverable transaction** | `@OracleTransactional.Recoverable`: resolves an uncertain commit outcome after a failure (`data-tx/.../recovery`, `OracleTransactionRecoveryResolver`). |
| **Document processor** | `data-document-processor`. It is required for `@MongoRepository`/`@CosmosRepository` and adds serde metadata and Mongo-specific matchers. |
| **TCK** | Technology Compatibility Kit. Here it means the shared test suites `data-tck` and `data-document-tck`, plus the external Jakarta Data TCK run in `jakarta-data-tck/*`. |
| **Jakarta Data / JQ** | Jakarta EE data-repository specification. Micronaut Data maps its annotations and types, and parses Jakarta Query strings with the `JQ.g4` grammar. |
| **Schema generate** | Development/test feature that creates, drops or validates tables at startup (`datasources.<name>.schema-generate`). The values are `CREATE`, `CREATE_DROP`, `VALIDATE` and `NONE`. |
| **Test resources** | Micronaut Test Resources: on-demand Testcontainers databases used by the module test suites. |
