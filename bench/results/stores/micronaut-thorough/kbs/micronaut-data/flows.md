---
title: Flows
summary: Sequence diagrams for the two core scenarios - compile-time repository processing and run-time execution of a repository method through DataIntroductionAdvice.
order: 60
sources:
  - src/main/docs/guide/howItWorks.adoc
  - data-processor/src/main/java/io/micronaut/data/processor/visitors/RepositoryTypeElementVisitor.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/intercept/DataIntroductionAdvice.java
  - data-runtime/src/main/java/io/micronaut/data/runtime/operations/DefaultRepositoryOperationsRegistry.java
---

# Flows

## Compile time: repository interface to precomputed query

```mermaid
sequenceDiagram
    participant javac as Micronaut annotation processing
    participant visitor as RepositoryTypeElementVisitor
    participant matchers as MethodMatcher chain
    participant qb as QueryBuilder (Sql, Jpa, Mongo)
    javac->>visitor: visitClass(repository interface)
    visitor->>visitor: resolve entity via MappedEntityVisitor, set type roles
    loop each abstract method
        visitor->>matchers: match method element
        matchers-->>visitor: MethodMatchInfo (interceptor, criteria query)
        visitor->>qb: build query from criteria
        qb-->>visitor: QueryResult (string and parameter bindings)
        visitor->>visitor: annotate method with DataMethod and query metadata
    end
    Note over visitor: no match raises a compile error
```

1. A repository is annotated (directly or via a stereotype such as `@JdbcRepository`) with `@Repository`; `@RepositoryConfiguration` names the `queryBuilder` and `operations` classes.
2. The visitor may postpone itself to the next round if types are unresolved.
3. For each method the first matching `MethodMatcher` wins; explicit `@Query` goes through `RawQueryMethodMatcher`.
4. The matcher builds a criteria query, which the configured `QueryBuilder` renders (SQL, JPA-QL, Mongo document). Parameter bindings and the `DataInterceptor` class are written as annotation metadata.

## Run time: calling a repository method

```mermaid
sequenceDiagram
    participant app as Application code
    participant advice as DataIntroductionAdvice
    participant resolver as DataInterceptorResolver
    participant interceptor as DataInterceptor (Default*Interceptor)
    participant registry as DefaultRepositoryOperationsRegistry
    participant ops as RepositoryOperations (JDBC, Hibernate, Mongo ...)
    app->>advice: repository.findByName(name)
    advice->>resolver: resolve(key, context, injectionPointDataSourceName)
    resolver-->>advice: DataInterceptor
    advice->>interceptor: intercept(key, context)
    interceptor->>registry: provide(operations type, datasource name)
    registry-->>interceptor: RepositoryOperations bean
    interceptor->>ops: findAll(PreparedQuery)
    ops-->>interceptor: results
    interceptor-->>advice: result or Publisher or CompletionStage
    advice-->>app: converted result
```

- The result type decides the handling: `SYNCHRONOUS` returns directly, `COMPLETION_STAGE` converts and propagates `PropagatedContext`, `PUBLISHER` goes through `InterceptedMethod.handleResult`.
- The datasource used is the one on the `@Repository` injection point if given, otherwise from the repository annotation; `DefaultRepositoryOperationsRegistry.provide` fetches the bean by `Qualifiers.byName`.
- Transactions: `@Transactional` methods are wrapped by advice from `data-tx`, which opens a connection through the matching `ConnectionOperations` (see [Transactions and connections](components/transactions-and-connections.md)). The exact interplay inside each operations class was not traced.
