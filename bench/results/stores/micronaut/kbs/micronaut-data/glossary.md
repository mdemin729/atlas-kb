---
title: Glossary
summary: Project-specific terms in Micronaut Data - repository, introduction advice, DataInterceptor, MethodMatcher, PreparedQuery, TCK, dialect, type role.
order: 80
sources:
  - src/main/docs/guide/howItWorks.adoc
  - data-processor/src/main/java/io/micronaut/data/processor/visitors/RepositoryTypeElementVisitor.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/intercept/DataIntroductionAdvice.java
---

# Glossary

| Term | Meaning |
|---|---|
| Repository | Interface annotated with `@Repository` (or a stereotype such as `@JdbcRepository`) whose abstract methods are implemented by the framework. |
| Introduction advice | Micronaut AOP mechanism that supplies method implementations for abstract types; here `DataIntroductionAdvice`. |
| `TypeElementVisitor` | Micronaut compile-time API; `RepositoryTypeElementVisitor` is the main one. |
| `MethodMatcher` / `MethodCandidate` | Processor strategy that recognises a repository method (by name pattern, annotation or parameter types) and produces a `MethodMatchInfo`. |
| `MethodMatchInfo` | Result of matching: the runtime `DataInterceptor` class plus query. |
| `DataInterceptor` | Runtime class that executes a precomputed query (`Default*Interceptor`). |
| `RepositoryOperations` | Backend contract (JDBC, Hibernate, Mongo, ...) used by interceptors. |
| `PreparedQuery` | Runtime object combining the stored query string and bound parameters. |
| `QueryBuilder` | Renders a criteria query into SQL, JPA-QL or a Mongo document. |
| Dialect | SQL flavour (`Dialect` enum) used by `SqlQueryBuilder`. |
| Type role | Marker (`TypeRole`) classifying special parameter/return types such as pageable, sort, page, specification. |
| `@MappedEntity` | Micronaut Data entity annotation; JPA `@Entity` is mapped to it by annotation mappers. |
| Specification | Criteria-based predicate object (`PredicateSpecification`, `QuerySpecification`, ...) passed to repository methods. |
| Cursored page | Keyset-pagination result (`CursoredPage`). |
| TCK | Test Compatibility Kit: shared tests (`data-tck`, `data-document-tck`, Jakarta Data TCK). |
| Test Resources | Micronaut Test Resources: auto-started Testcontainers for tests. |
